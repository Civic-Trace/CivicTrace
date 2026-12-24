// The roll calls on the bills the Legislation tab lists that aren't saved key votes (since Dec. 24, 2026): the party split
// and every lawmaker's Yea or Nay, read from the official House Clerk files and Voteview's Senate files (no key). It is
// display only: the tab's vote cards read public/law-votes.json, and nothing here is in public/research.json "votes" or
// "hvotes", so none of it counts toward any score. A bill that passed by voice vote or unanimous consent has no roll call
// to read; the tab says so.
//   node scripts/build-law-votes.mjs           read the roll calls not in public/law-votes.json yet
//   node scripts/build-law-votes.mjs --all     read them all again
// Needs the bill index (npm run bills:index), which the daily "bills" job rebuilds first. A published roll call doesn't
// change, so each is read once.
import fs from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {requestSource,voteURL,normalizeVote,castOf} from '../src/sources.mjs';
import {voteviewFiles,voteviewSenateVote} from '../src/voteview.mjs';
import {readIndex} from './scan-legislation.mjs';

const root=new URL('../',import.meta.url);
const OUT=new URL('public/law-votes.json',root);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));

// The roll calls the research already saves as key votes, as "H:2025:23" and "S:119:1:323".
export function savedKeys(research){
  return new Set([...(research.hvotes||[]).map(v=>`H:${v.year}:${Number(v.roll)}`),
    ...(research.votes||[]).map(v=>`S:${v.congress}:${v.session}:${v.number}`)]);
}
const keyOf=(v,b)=>v.ch==='H'?`H:${String(v.date).slice(0,4)}:${Number(v.roll)}`:`S:${v.c||b.c}:${v.session}:${Number(v.roll)}`;

// Every listed bill's roll calls that aren't saved key votes: [{bill, ch, roll, date, session, c, key}].
export function wantedRolls(research,indexBills){
  const have=savedKeys(research),by=new Map(indexBills.map(b=>[b.id,b])),out=[],seen=new Set();
  const titles=new Map((research.billIndex||[]).map(e=>[e.id,e.title]));
  const ids=new Set((research.billIndex||[]).flatMap(e=>[e.id,...(e.versions||[])]));
  for(const id of ids){
    const b=by.get(id);if(!b)continue;
    for(const v of b.votes||[]){
      const key=keyOf(v,b);if(have.has(key)||seen.has(key))continue;seen.add(key);
      out.push({bill:b.id,title:String(titles.get(id)||'').replace(/\s*\(.*$/,''),ch:v.ch,roll:Number(v.roll),date:v.date,session:v.session,c:v.c||b.c,key});
    }
  }
  return out;
}
// Where a chamber passed a listed bill by voice vote or unanimous consent, so there is no roll call to read:
// {billId: [{ch, date}]}, from the bill index's floor steps (passing or agreeing with no roll call number).
export function voiceSteps(research,indexBills){
  const by=new Map(indexBills.map(b=>[b.id,b])),out={};
  for(const e of research.billIndex||[]){
    const b=by.get(e.id);if(!b)continue;
    const list=(b.steps||[]).filter(s=>(s.what==='passed'||s.what==='agreed')&&(s.ch==='H'||s.ch==='S')&&!s.roll).map(s=>({ch:s.ch,date:s.date}));
    if(list.length)out[e.id]=list;
  }
  return out;
}
const only=pos=>Object.fromEntries(Object.entries(pos||{}).map(([k,v])=>[k,castOf(v)]).filter(([,v])=>v==='Yea'||v==='Nay'));
const total=(byParty,w)=>Object.values(byParty).reduce((t,p)=>t+(p[w]||0),0);
// One roll call's record in the shape the tab's vote cards read (public/app.js voteBlock, public/bills.js billFamilies).
export function record(w,n){
  const base={lawBill:w.bill,date:n.date,short:w.title||n.title,question:n.question,
    result:`${n.result||''} ${total(n.byParty,'Yea')}-${total(n.byParty,'Nay')}`.trim(),pos:only(n.positions),party:n.byParty,source:n.source};
  return w.ch==='H'?{id:`h-${w.c}-${w.session}-${w.roll}`,...base,year:Number(String(n.date).slice(0,4)),roll:w.roll}
    :{id:`${w.c}-${w.session}-${w.roll}`,...base,congress:w.c,session:Number(w.session),number:w.roll};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const read=async f=>JSON.parse(await fs.readFile(f,'utf8'));
  const research=await read(new URL('public/research.json',root)),config=await read(new URL('data/config.json',root));
  let saved={votes:[],hvotes:[]};try{saved=await read(OUT);}catch{}
  const people=config.people.filter(p=>p.bioguide);
  const congresses=[...new Set((research.billIndex||[]).map(e=>Number(String(e.id).split('-')[0])).filter(Boolean))].sort();
  const idx=readIndex(new URL('.',root).pathname,congresses);
  if(!idx.bills.length){console.log('The bill index isn\'t here yet (npm run bills:index). Nothing was read.');process.exit(1);}
  const all=process.argv.includes('--all');
  const have=new Set(all?[]:[...saved.votes,...saved.hvotes].map(v=>v.id));
  const rolls=wantedRolls(research,idx.bills).filter(w=>!have.has(record(w,{date:w.date,byParty:{},positions:{}}).id));
  console.log(`${rolls.length} roll call${rolls.length===1?'':'s'} to read.`);
  const files=new Map(),out={votes:all?[]:saved.votes,hvotes:all?[]:saved.hvotes},problems=[];
  for(const w of rolls){
    try{
      let n;
      if(w.ch==='H'){
        const args={chamber:'H',year:Number(String(w.date).slice(0,4)),number:w.roll};
        n=normalizeVote(await requestSource(voteURL(args),{},{json:false}),args,people);await sleep(250);
      }else{
        const args={chamber:'S',congress:w.c,session:Number(w.session),number:w.roll};
        if(!files.has(w.c))files.set(w.c,await voteviewFiles(w.c));
        n=voteviewSenateVote(files.get(w.c),args,people,voteURL(args));
      }
      if(n.date&&w.date&&Math.abs(Date.parse(n.date)-Date.parse(w.date))>864e5)throw new Error(`the file dates it ${n.date}, the index ${w.date}`);
      (w.ch==='H'?out.hvotes:out.votes).push(record(w,n));
    }catch(e){problems.push({bill:w.bill,ch:w.ch,roll:w.roll,date:w.date,why:e.message});}
  }
  for(const l of [out.votes,out.hvotes])l.sort((a,b)=>String(b.date).localeCompare(String(a.date))||String(a.id).localeCompare(String(b.id)));
  const doc={about:'Roll calls on bills the Legislation tab lists that are not saved key votes: the result, each party\'s split and each lawmaker\'s Yea or Nay. Shown on the tab only; never counted toward any score. Sources: the House Clerk\'s roll call files and Voteview\'s Senate files (scripts/build-law-votes.mjs).',
    built:new Date().toISOString().slice(0,10),voice:voiceSteps(research,idx.bills),unread:problems,...out};
  await fs.writeFile(OUT,JSON.stringify(doc)+'\n');
  console.log(`${out.votes.length} Senate and ${out.hvotes.length} House roll calls saved.${problems.length?`\nNot read (${problems.length}):\n  ${problems.map(x=>`${x.ch} roll ${x.roll} (${x.bill}): ${x.why}`).join('\n  ')}`:''}`);
}
