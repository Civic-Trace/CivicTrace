// Adds a group to the site in one command (since Jan. 1, 2027). Adding one by hand took six steps and one was missed at a time: the
// pilots' union's PAC name was spelled three ways on FEC filings, so its money was uncounted and its card read $0. This does them all,
// and stops where a person has to decide.
//   node scripts/add-group.mjs --key alpa --org "Air Line Pilots Association" --about "One sentence." \
//        --fec-search "Air Line Pilots" --fec-id C00035451 [--match "^Air Line Pilots (Assn|Assoc|Association)"]
//   node scripts/add-group.mjs --key thorn --org "Thorn" --about "..." --fec-search "Thorn" --no-pac
//   add --dry to see what would change without writing.
// What it does:
//   1  checks the key, the name and the one-sentence description (a group without one shows plain on a bill)
//   2  searches the FEC's committee list (FEC_API_KEY from .dev.vars, else the public DEMO_KEY) and stops until you pick the PAC
//      (--fec-id, more than once if it has several) or say it has none (--no-pac); a group with no PAC goes in EXTRA_GROUPS
//   3  writes the group's record (research.json groupPos) with the PAC-name match, then checks that match against every PAC name on
//      the profiles: a name that looks like the group's but doesn't match stops it (--accept-misses after you've looked)
//   4  adds the description where the tooltips read it (public/orgs.js GROUP_ABOUT, or public/bills.js EXTRA_GROUPS)
//   5  works out which party the PAC's money helped (public/group-lean.json), from the FEC's bulk files (downloaded to .local/fec-bulk)
//   6  rebuilds each profile's funders (build-funders) and the month-by-month money history (build-funder-history)
//   7  prints the lines that still need a person: the nonprofit tax-return ID (nonprofits:990 runs on the Mac), and the worker/business
//      side list that scores bills (public/grades.js BILL_GROUPS), which it never edits
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import {lines} from './build-corporate-pacs.mjs';
import {sideOf,leanOf,LEAN_SET} from './build-group-lean.mjs';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const P=f=>path.join(ROOT,f),readJSON=(f,d=null)=>{try{return JSON.parse(fs.readFileSync(P(f),'utf8'));}catch{return d;}};
const BASE=process.env.FEC_BULK_BASE||'https://www.fec.gov/files/bulk-downloads';

// The checks (exported for the tests).
export const validKey=k=>/^[a-z][a-z0-9]{1,14}$/.test(k||'');
export function validAbout(a){
  const s=String(a||'').trim();
  if(s.length<40)return 'the description is under 40 characters: say what the group is and what it does';
  if(!/[.!?]$/.test(s))return 'the description should end with a period';
  if(/\bthe FEC\b.*\bPAC\b.*\bfor it\b/i.test(s))return 'leave out the PAC note: the script adds it';
  return null;
}
const esc=s=>String(s).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
// The default PAC-name match: the name's first three words, at the start.
export const defaultMatch=org=>'^'+String(org).replace(/^the\s+/i,'').split(/\s+/).slice(0,3).map(esc).join('\\s+');
const words=s=>String(s).toLowerCase().replace(/[^a-z0-9 ]/g,' ').split(/\s+/).filter(Boolean);
// PAC names on the profiles that look like the group's (they share its first two words) but the match misses, the alpa trap.
export function nearMisses(org,match,pacNames){
  const w=words(String(org).replace(/^the\s+/i,'')).slice(0,2),re=new RegExp(match,'i');
  return [...new Set(pacNames.filter(n=>{const x=words(n);return w.length&&w.every((t,i)=>x[i]===t||x.slice(0,3).includes(t))&&!re.test(n);}))];
}
// What the match counts on the profiles: {rows, dollars, people}.
export function matched(data,match,ids=[]){
  const names=data.pacNames||[],re=new RegExp(match,'i'),idx=new Set(names.map((n,i)=>re.test(n)?i:-1).filter(i=>i>=0)),people=new Set();let rows=0,dollars=0;
  for(const p of [...(data.members||[]),...(data.cands||[]),...(data.featured||[])])for(const x of p.pac?.rows||[])if(idx.has(x[0])){rows++;dollars+=x[1]||0;people.add(p.id);}
  return {rows,dollars,people:people.size};
}
// Adds the group's line right after an object's opening line in a source file ("export const NAME={").
export function insertAfter(src,opening,line){
  const i=src.indexOf(opening);if(i<0)throw new Error(`"${opening}" not found`);
  const j=src.indexOf('\n',i)+1;return src.slice(0,j)+line+'\n'+src.slice(j);
}
const q=s=>"'"+String(s).replace(/\\/g,'\\\\').replace(/'/g,"\\'")+"'";
export const NO_PAC_NOTE="The FEC list shows no PAC for it.";
export function groupRecord({key,org,ids,match,notFound}){
  return {key,org,committees:[],scorecards:[],status:'done',notFound,dropped:[],nPositions:0,fecIds:ids,pacMatch:[match],positions:[]};
}

async function fecSearch(term){
  const key=process.env.FEC_API_KEY||'DEMO_KEY',r=await fetch(`https://api.open.fec.gov/v1/names/committees/?q=${encodeURIComponent(term)}&api_key=${key}`);
  if(!r.ok)throw new Error(`FEC search answered ${r.status}`);return (await r.json()).results||[];
}
async function ensureBulk(dir,yy){
  fs.mkdirSync(dir,{recursive:true});
  for(const f of [`cn${yy}.zip`,`pas2${yy}.zip`]){
    const out=path.join(dir,f);if(fs.existsSync(out)&&fs.statSync(out).size>1e5)continue;
    const r=await fetch(`${BASE}/20${yy}/${f}`);if(!r.ok)throw new Error(`${f}: ${r.status}`);fs.writeFileSync(out,Buffer.from(await r.arrayBuffer()));
  }
}
// R and D dollars for the committee ids, over the last three cycles, the same way build-group-lean reads them.
export async function leanFor(ids,dir,cycle=2026){
  const set=new Set(ids),yys=[cycle-4,cycle-2,cycle].map(c=>String(c).slice(2));let R=0,D=0;const used=[];
  for(const yy of yys){
    await ensureBulk(dir,yy);used.push(`20${yy}`);const party=new Map();
    for await(const l of lines(path.join(dir,`cn${yy}.zip`),'cn.txt')){const f=l.split('|');party.set(f[0],f[2]);}
    for await(const l of lines(path.join(dir,`pas2${yy}.zip`),'itpas2.txt')){
      const f=l.split('|');if(!set.has(f[0]))continue;const tp=f[5],amount=Number(f[14])||0;
      const side=['24K','24E','24Z'].includes(tp)?sideOf(party.get(f[16]),true):tp==='24A'&&/^G/.test(f[3]||'')?sideOf(party.get(f[16]),false):null;
      if(side==='R')R+=amount;else if(side==='D')D+=amount;
    }
  }
  return {R:Math.round(R),D:Math.round(D),used};
}

async function main(){
  const a=process.argv.slice(2),flag=f=>a.includes(f),val=f=>{const i=a.indexOf(f);return i>=0?a[i+1]:null;},all=f=>a.flatMap((x,i)=>x===f?[a[i+1]]:[]);
  const key=val('--key'),org=val('--org'),about=val('--about'),dry=flag('--dry'),stop=m=>{console.log(`STOPPED: ${m}`);process.exitCode=1;};
  if(!validKey(key))return stop('--key must be lower case letters and digits, 2 to 15 characters, starting with a letter');
  if(!org)return stop('--org (the group\'s name) is missing');
  const bad=validAbout(about);if(bad)return stop(bad);
  const research=readJSON('public/research.json');
  const taken=new Set([...(research.groupPos||[]).map(g=>g.key)]);
  const bills=await import(pathToFileURL(P('public/bills.js')).href),orgs=await import(pathToFileURL(P('public/orgs.js')).href);
  if(taken.has(key)||bills.EXTRA_GROUPS[key]||orgs.GROUP_ABOUT[key])return stop(`"${key}" is already a group on the site`);
  const ids=all('--fec-id'),noPac=flag('--no-pac'),term=val('--fec-search')||org;
  let found=[];try{found=await fecSearch(term);}catch(e){console.log(`(FEC search failed: ${e.message})`);}
  console.log(`FEC committees matching "${term}":\n${found.length?found.map(c=>`  ${c.id}  ${c.name}${c.is_active?'':'  (inactive)'}`).join('\n'):'  none'}`);
  if(!ids.length&&!noPac)return stop(found.length?'pick the group\'s PAC with --fec-id <id> (from the list above), or pass --no-pac if none of these is its own':'the FEC list has nothing under that name: pass --no-pac if you are sure it has no PAC, or try --fec-search with another name');
  if(ids.length&&noPac)return stop('--fec-id and --no-pac together');
  for(const id of ids)if(!/^C\d{8}$/.test(id))return stop(`"${id}" is not a committee id (C followed by 8 digits)`);
  const fecIds=ids.map(id=>({id,name:found.find(c=>c.id===id)?.name||id}));
  const steps=[];
  if(noPac){
    steps.push(`EXTRA_GROUPS: ${key} (no PAC; its card will say "${NO_PAC_NOTE}")`);
    if(!dry){const f=P('public/bills.js');fs.writeFileSync(f,insertAfter(fs.readFileSync(f,'utf8'),'export const EXTRA_GROUPS={',`  ${key}:{org:${q(org)},about:${q(`${about.trim()} ${NO_PAC_NOTE}`)}},`));}
  }else{
    const match=val('--match')||defaultMatch(org);
    try{new RegExp(match,'i');}catch{return stop('--match is not a valid pattern');}
    const misses=nearMisses(org,match,research.pacNames||[]),m=matched(research,match,ids);
    console.log(`PAC-name match ${match}: ${m.rows} rows, $${m.dollars.toLocaleString('en-US')} across ${m.people} profiled people.`);
    if(misses.length&&!flag('--accept-misses'))return stop(`these PAC names on the profiles look like the group's but the match misses them:\n  ${misses.join('\n  ')}\nwiden --match to take them in (or pass --accept-misses if they are another group's)`);
    steps.push(`groupPos: ${key} with ${fecIds.map(f=>f.id).join(', ')}; ${m.rows} rows counted`);
    steps.push(`GROUP_ABOUT: ${key}`);
    if(!dry){
      research.groupPos.push(groupRecord({key,org,ids:fecIds,match,notFound:`Only its statements on bills were collected, from its own pages; no saved roll call was checked. The FEC lists ${fecIds.length===1?'one PAC':'PACs'} for it: ${fecIds.map(f=>f.name).join('; ')}.`}));
      fs.writeFileSync(P('public/research.json'),JSON.stringify(research,null,2)+'\n');
      const f=P('public/orgs.js');fs.writeFileSync(f,insertAfter(fs.readFileSync(f,'utf8'),'export const GROUP_ABOUT={',`  ${key}:${q(about.trim())},`));
      const dir=process.env.FEC_BULK_DIR||P('.local/fec-bulk'),cycle=Number(readJSON('data/config.json',{}).cycle)||2026,L=await leanFor(fecIds.map(f=>f.id),dir,cycle);
      const lean=readJSON('public/group-lean.json');lean.groups[key]={...leanOf(L.R,L.D,LEAN_SET[key]),R:L.R,D:L.D};
      fs.writeFileSync(P('public/group-lean.json'),JSON.stringify(lean,null,1)+'\n');
      steps.push(`group-lean: ${lean.groups[key].lean||'no money'} (R $${L.R.toLocaleString('en-US')}, D $${L.D.toLocaleString('en-US')})`);
      for(const s of [['scripts/build-funders.mjs'],['scripts/build-funder-history.mjs']]){const r=spawnSync('node',s,{cwd:ROOT,encoding:'utf8'});steps.push(`${s[0]}: ${r.status===0?'done':'FAILED: '+(r.stderr||'').slice(0,200)}`);}
    }
  }
  console.log(`\n${dry?'Would do':'Done'}:\n${steps.map(s=>'  - '+s).join('\n')}\n\nStill for a person:\n  - nonprofit tax return: look up the group's 501(c)(4), (5) or (6) EIN (ProPublica Nonprofit Explorer), add it to data/nonprofit-eins.json, then run npm run nonprofits:990 on the Mac. A charity (501(c)(3)) has no political arm and is left out.\n  - bill scoring sides: a worker or business group that should count toward a bill's mark goes in public/grades.js BILL_GROUPS, which changes scores, so it needs the owner's approval.\n  - then: npm test, and look at a bill the group is on in a browser (hover the name).`);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error(e.message);process.exit(1);});
