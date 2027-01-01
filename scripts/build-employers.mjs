// Each sitting member's top employers this cycle: where the people who gave to their campaign work, from the FEC's
// bulk file of itemized gifts from individuals (gifts over $200; every gift line has the employer the donor typed).
// Reads (no API key; streamed, so the 2.7 GB file is never held in memory):
//   cm<yy>.zip      each committee's registration, with the candidate it is the principal or authorized committee of
//   indiv<yy>.zip   every itemized gift from an individual (itcont.txt), downloaded into .local/fec-bulk/
// Counts, for each member's own campaign committees: gifts (types 15 and 15E, from individuals, memo lines left out)
// minus refunds (22Y), by employer. Joint fundraising committees aren't counted (a gift to them isn't the member's).
// Employer names are cleaned (scripts/employers.mjs): "GOOGLE", "Google LLC" and "Alphabet Inc" are one; "RETIRED",
// "SELF-EMPLOYED", "NONE", "NOT EMPLOYED" and the like are set aside and counted apart as "no employer", never as an
// employer. A name is merged only by that clean-up or the short alias list, never by being similar.
// Writes public/employer-donors.json. A member not listed hasn't been read (unknown, not none).
//   npm run employers:build                     the current cycle
//   npm run employers:build -- --cycle=2024     another cycle
//   npm run employers:build -- --only=ossoff,hickenlooper   just these members (still reads the whole file)
//   FEC_BULK_BASE=<url> npm run ...             a mirror of https://www.fec.gov/files/bulk-downloads
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import {spawn} from 'node:child_process';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {fileURLToPath} from 'node:url';
import {committeeKind,membersByCandidate,careerIds,lines} from './build-corporate-pacs.mjs';
import {employerOf,TOP,identifiesDonor} from './employers.mjs';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const BASE=process.env.FEC_BULK_BASE||'https://www.fec.gov/files/bulk-downloads';
const WEEK=7*86400000;

// Fetch a url into a file, streamed (the gifts file is over 2 GB). A connection that drops partway ("terminated", reset,
// timeout) is not the end: the bytes already saved are kept in name.part and the download asks the server to carry on from there
// (a Range request), up to RETRIES times in a row without progress. A server that ignores Range starts the file again.
// Since Jan. 1, 2027: the whole 2.7 GB was thrown away and the job failed with "terminated" when the connection dropped once.
export const RETRIES=5;
export async function fetchToFile(url,file,{fetchFn=fetch,retries=RETRIES,wait=ms=>new Promise(r=>setTimeout(r,ms)),log=console.log}={}){
  const part=file+'.part';let fails=0;
  for(;;){
    const have=fs.existsSync(part)?fs.statSync(part).size:0;
    try{
      const r=await fetchFn(url,have?{headers:{Range:`bytes=${have}-`}}:{});
      if(r.status===416){fs.renameSync(part,file);return file;}
      if(!r.ok||!r.body)throw new Error(`Download failed (HTTP ${r.status}) for ${url}`);
      const resumed=have>0&&r.status===206;
      await pipeline(Readable.fromWeb(r.body),fs.createWriteStream(part,{flags:resumed?'a':'w'}));
      fs.renameSync(part,file);return file;
    }catch(e){
      if(/HTTP 4\d\d/.test(e.message))throw e;
      const now=fs.existsSync(part)?fs.statSync(part).size:0;
      fails=now>have?1:fails+1;
      if(fails>retries)throw e;
      log(`  download interrupted (${e.cause?.code||e.message}) at ${(now/1e6).toFixed(0)} MB; carrying on from there (try ${fails} of ${retries})…`);
      await wait(Math.min(30000,2000*fails));
    }
  }
}
async function download(name,cycle,dir,refresh=false){
  const file=path.join(dir,name);
  if(fs.existsSync(file)&&(refresh||Date.now()-fs.statSync(file).mtimeMs>WEEK))fs.rmSync(file);
  if(!fs.existsSync(file)){
    const url=`${BASE}/${cycle}/${name}`;
    console.log(`Downloading ${url}…`);
    // A leftover .part from a run that was killed is from an older file if it's over a week old: start again.
    const part=file+'.part';
    if(fs.existsSync(part)&&Date.now()-fs.statSync(part).mtimeMs>86400000)fs.rmSync(part);
    await fetchToFile(url,file);
  }
  return file;
}

// One itcont.txt line -> {cmte, amount, employer, date} for a gift from an individual (or minus a refund), else null.
// Columns: 0 committee, 5 transaction type, 6 entity type, 11 employer, 13 date, 14 amount, 18 memo code.
export function giftLine(line){
  const c=String(line).split('|');if(c.length<15)return null;
  const tp=c[5],ind=c[6]==='IND';if(!ind||String(c[18]||'').toUpperCase()==='X')return null;
  const amt=Number(c[14]);if(!Number.isFinite(amt))return null;
  if(tp==='15'||tp==='15E')return {cmte:c[0],amount:amt,employer:c[11]||'',date:c[13]||''};
  if(tp==='22Y')return {cmte:c[0],amount:-Math.abs(amt),employer:c[11]||'',date:c[13]||''};
  return null;
}
const iso=dt=>/^\d{8}$/.test(dt||'')?`${dt.slice(4)}-${dt.slice(0,2)}-${dt.slice(2,4)}`:'';

// Add one gift to a member's tally: by employer, with the gifts counted, and the part with no usable employer.
export function addGift(tally,g){
  const e=employerOf(g.employer);
  tally.total+=g.amount;tally.gifts+=g.amount>0?1:0;
  if(!e){tally.none+=g.amount;return;}
  const o=tally.by.get(e.key)||{amount:0,gifts:0,spell:new Map()};
  o.amount+=g.amount;if(g.amount>0)o.gifts++;
  o.spell.set(e.label,(o.spell.get(e.label)||0)+Math.abs(g.amount));tally.by.set(e.key,o);
}
export const newTally=()=>({total:0,gifts:0,none:0,by:new Map()});
// The result for one member: their top employers (largest first), each [label, dollars, gifts], the dollars read, and the
// part with no employer on the gift.
export function summarize(t,top=TOP){
  const all=[...t.by.values()].filter(o=>o.amount>0).map(o=>{const label=[...o.spell.entries()].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))[0][0];return [label,Math.round(o.amount*100)/100,o.gifts];})
    .sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
  const rows=all.filter(r=>!identifiesDonor(r[0],r[2])).slice(0,top);
  return {total:Math.round(t.total*100)/100,gifts:t.gifts,none:Math.round(t.none*100)/100,top:rows};
}

async function main(args){
  const cycle=Number((args.find(a=>a.startsWith('--cycle='))||'').slice(8))||2026,yy=String(cycle).slice(2);
  const only=((args.find(a=>a.startsWith('--only='))||'').slice(7)).split(',').filter(Boolean);
  const dir=path.join(ROOT,'.local','fec-bulk');fs.mkdirSync(dir,{recursive:true});
  const read=f=>JSON.parse(fs.readFileSync(path.join(ROOT,'public',f),'utf8'));
  const research=read('research.json'),elect=read('members-elect.json');
  // Their other candidate IDs too (tracker-history's linked): a House member running for the Senate raises this cycle's money under a new
  // Senate ID (Carter, Moulton and Hunt in 2026), and a House ID alone found none of it, so they were left out of this file.
  const byCand=careerIds(membersByCandidate(read('senate.json'),read('house.json'),[...(elect.members||[]),...(research.cands||[])]),read('tracker-history.json').linked).both;
  const cm=await download(`cm${yy}.zip`,cycle,dir),ind=await download(`indiv${yy}.zip`,cycle,dir);
  // The committees that are a member's own campaign (principal or authorized).
  const cmteMember=new Map();
  for await(const line of lines(cm,'cm.txt')){const k=committeeKind(line);if(!k||!k[3])continue;const m=byCand.get(k[3]);if(m&&(!only.length||only.includes(m)))cmteMember.set(k[0],m);}
  console.log(`${cmteMember.size} campaign committees for ${new Set(cmteMember.values()).size} members. Reading the gifts file…`);
  const tallies=new Map();let n=0,used=0,through='';const today=new Date().toISOString().slice(0,10);
  for await(const line of lines(ind,'itcont.txt')){
    if(++n%5000000===0)console.log(`  ${(n/1e6).toFixed(0)}M lines, ${used.toLocaleString('en-US')} gifts to members' committees`);
    const m=cmteMember.get(line.slice(0,9));if(!m)continue;
    const g=giftLine(line);if(!g)continue;
    used++;const t=tallies.get(m)||newTally();tallies.set(m,t);addGift(t,g);
    const d=iso(g.date);if(d>through&&d<=today)through=d;
  }
  let prev={};try{prev=JSON.parse(fs.readFileSync(path.join(ROOT,'public','employer-donors.json'),'utf8')).people||{};}catch{}
  const people=only.length?{...prev}:{};
  for(const [id,t] of [...tallies.entries()].sort())people[id]=summarize(t);
  const out={about:"Each sitting member's top employers this cycle: where the people who gave to their own campaign work, from the FEC's itemized gifts from individuals (over $200). See scripts/build-employers.mjs. A member not listed hasn't been read.",
    built:new Date().toISOString().slice(0,10),cycle,through,people};
  fs.writeFileSync(path.join(ROOT,'public','employer-donors.json'),JSON.stringify(out)+'\n');
  console.log(`Wrote public/employer-donors.json: ${Object.keys(people).length} members, gifts through ${through}; ${n.toLocaleString('en-US')} lines read.`);
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main(process.argv.slice(2)).catch(e=>{console.error(e.message);process.exit(1);});
