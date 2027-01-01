// Bill stands (since Dec. 29, 2026): which groups (PACs and rating groups) said they support or oppose a bill, in their own words.
// A Claude session (plugins/bill-stands) searches each group's own letters, key-vote alerts, press releases, testimony and scorecards and
// saves what it found; this script checks every one and files the clear-cut ones under the bill's "Who took a side" list
// (public/research.json billIndex[].groups, the list the Legislation tab already draws). Nothing here changes a score.
//
//   node scripts/bill-stands.mjs --targets [--limit 5]   which bills to research next (and the groups to look for), to .local/bill-stands-targets.md
//   node scripts/bill-stands.mjs [file] [--dry-run]       check .local/bill-stands.json, file the clear-cut stands, queue the rest
//   node scripts/bill-stands.mjs --coverage               how many bills have a researched stand, and which groups
//
// Rule 1 (decides itself, no review): a stand is filed when ALL hold: the group is one on file (research.json groupPos, or already on a bill's list, or in public/group-ratings.json); the source is the
//   group's own statement (letter, key-vote alert, press release, testimony, statement, scorecard); the quote (6 to 45 words) or the
//   source's title names this bill, by its number or its title; the date falls in the bill's Congress; the link is https; the group has no
//   other side on this bill, and no saved roll call of the bill where the group's position disagrees.
// Everything else waits in data/bill-stands-queue.json for a person: a coalition letter (the group was only a signer), an unknown group, a
//   date outside the Congress, a quote that doesn't name the bill, a conflict. A bill searched with nothing found is logged as "searched",
//   never as "no groups took a side". Lobbying and donations are association, never a stand: a client that lobbied on a bill is only a
//   name to look for.
import fs from 'node:fs';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {voteBill} from '../public/scoring.js';

const root=fileURLToPath(new URL('../',import.meta.url));
const P=f=>f.startsWith('/')?f:root+f;
import {EXTRA_GROUPS} from '../public/bills.js';
export const RESEARCH='public/research.json',LOG='data/bill-stands-log.json',QUEUE='data/bill-stands-queue.json',INPUT='.local/bill-stands.json',
  REPORT='.local/bill-stands-report.md',TARGETS='.local/bill-stands-targets.md';
export const DIRECT=['letter','key-vote-alert','press-release','testimony','statement','scorecard'];
export const INDIRECT=['coalition-letter'];
export const SIDES=['support','oppose'];
export const QUOTE_WORDS=[6,45],WHY_MAX=240,RECHECK_DAYS=90;
const BILL_ID=/^(\d{3})-(hr|s|hjres|sjres|hconres|sconres|hres|sres)-(\d+)$/;
const LABEL={hr:'H.R.',s:'S.',hjres:'H.J.Res.',sjres:'S.J.Res.',hres:'H.Res.',sres:'S.Res.',hconres:'H.Con.Res.',sconres:'S.Con.Res.'};
const words=s=>String(s||'').trim().split(/\s+/).filter(Boolean).length;
export const norm=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9]+/g,' ').trim();
// "H.R. 1", "HR 1", "H.R.1" all become hr1; "H.R. 11" is not "H.R. 1".
export function numberForm(ref){const m=norm(ref).replace(/ /g,'').match(/^(hr|s|hjres|sjres|hconres|sconres|hres|sres)(\d+)$/);return m?m[1]+m[2]:null;}
export function congressYears(c){const a=1789+2*(c-1);return [`${a}-01-01`,`${a+1}-12-31`];}
const today=()=>new Date().toISOString().slice(0,10);
const validDate=d=>/^\d{4}-\d{2}-\d{2}$/.test(d||'')&&!Number.isNaN(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
function httpsUrl(u){try{const x=new URL(u);return x.protocol==='https:'&&!x.username&&!x.password?x.href:null;}catch{return null;}}

// Does this bill's name or number appear where it must (the quote or the source's title)? ref is how the source writes it.
const numberRx=(t,n)=>new RegExp(`(?<![a-z])${[...t].join('[\\W_]*')}[\\W_]*${n}(?!\\d|,\\d)`,'i');
export function namesBill(stand,entry){
  const [,,t,n]=BILL_ID.exec(stand.bill)||[],want=t+n,ref=norm(stand.ref);
  if(!ref)return false;
  const raw=`${stand.quote||''} ${stand.title||''}`,asNumber=numberForm(stand.ref);
  if(asNumber)return asNumber===want&&numberRx(t,n).test(raw);
  const titles=[entry?.title,...(entry?.short||[])].filter(Boolean).map(norm).filter(x=>x.length>=8);
  return titles.some(x=>x===ref||x.includes(ref)||ref.includes(x))&&(' '+norm(raw)+' ').includes(' '+ref+' ');
}

// One stand: {ok:true,entry} to file, or {ok:false,why,hold:true} to queue. ctx: {research,entries(Map id->billIndex entry),groups(Map key->groupPos),families}
export function checkStand(s,ctx,now=today()){
  const no=why=>({ok:false,why});
  const m=BILL_ID.exec(s.bill||'');if(!m)return no('the bill id is not written like 119-hr-1');
  const entry=ctx.entries.get(s.bill);if(!entry)return no('the bill is not in the bill index');
  const g=ctx.groups.get(s.group);if(!g)return no(`"${s.group}" is not a group on file (research.json groupPos): a person decides whether to add it`);
  if(!SIDES.includes(s.side))return no('side must be support or oppose (a mixed or unclear view is not filed)');
  if(INDIRECT.includes(s.kind))return no('a coalition letter: the group may only be one of many signers; a person confirms the group signed and chose this side');
  if(!DIRECT.includes(s.kind))return no(`kind "${s.kind}" is not the group's own statement`);
  const u=httpsUrl(s.url);if(!u)return no('the link is not an https address');
  if(!validDate(s.date))return no('the date is not written YYYY-MM-DD');
  if(s.date>now)return no('the date is in the future');
  const [lo,hi]=congressYears(Number(m[1]));
  if(s.date<lo||s.date>hi)return no(`the date is outside the ${m[1]}th Congress (${lo.slice(0,4)}-${hi.slice(0,4)}): it may be about another bill with the same number`);
  const qw=words(s.quote);
  if(s.kind!=='scorecard'||s.quote){if(qw<QUOTE_WORDS[0]||qw>QUOTE_WORDS[1])return no(`the quote is ${qw} words; it must be ${QUOTE_WORDS[0]} to ${QUOTE_WORDS[1]}, word for word`);}
  else return no('a scorecard stand needs the quote or the line that shows the key vote');
  if(!s.why||s.why.length>WHY_MAX)return no(`"why" is missing or over ${WHY_MAX} characters (one sentence in our words)`);
  if(!s.title)return no('the source has no title');
  if(!namesBill(s,entry))return no('neither the quote nor the source title names this bill (by number or title): it may be about a different bill');
  for(const e of entry.groups||[]){
    if(e.group!==s.group)continue;
    return e.pos===s.side?{ok:false,dup:true,why:'already on this bill\'s list'}:no(`conflict: the list already has ${s.group} as ${e.pos} on this bill`);
  }
  for(const v of ctx.families.get(s.bill)||[]){
    const q=(g.positions||[]).find(p=>p.voteId===v.id);
    if(q&&(q.wanted==='Yea'||q.wanted==='Nay')&&(q.wanted==='Yea'?'support':'oppose')!==s.side)return no(`conflict: ${s.group}'s saved position on roll call ${v.id} is ${q.wanted}`);
  }
  return {ok:true,entry:{group:s.group,pos:s.side,why:s.why,quote:s.quote,kind:s.kind,src:{t:s.title,u},date:s.date}};
}

export function context(research,extra={}){
  const entries=new Map((research.billIndex||[]).map(b=>[b.id,b])),groups=new Map((research.groupPos||[]).map(g=>[g.key,g]));
  // Groups already on a bill's list without a roll-call record (the ACLU, for one) are groups on file too.
  for(const b of research.billIndex||[])for(const e of b.groups||[])if(!groups.has(e.group))groups.set(e.group,{key:e.group,positions:[]});
  for(const k of Object.keys(extra))if(!groups.has(k))groups.set(k,{key:k,positions:[]});
  const families=new Map(),keyOf=new Map();
  for(const b of research.billIndex||[])for(const k of [b.id,...(b.versions||[])])keyOf.set(k,b.id);
  for(const v of [...(research.votes||[]),...(research.hvotes||[])]){const k=keyOf.get(v.lawBill||voteBill(v));if(k)(families.get(k)||families.set(k,[]).get(k)).push(v);}
  return {research,entries,groups,families};
}

// Check a whole file. Returns {filed:[{bill,entry}], held:[{stand,why}], dups, searched:[{bill,found}], bad}.
export function run(input,research,now=today(),extra={}){
  const ctx=context(research,extra),filed=[],held=[],dups=[],seenKey=new Set();
  const stands=Array.isArray(input?.stands)?input.stands:[];
  for(const s of stands){
    const k=`${s.bill}|${s.group}`;
    const r=checkStand(s,ctx,now);
    if(r.ok&&seenKey.has(k)){held.push({stand:s,why:`two stands for ${s.group} on ${s.bill} in one run: a person picks`});continue;}
    if(r.ok){seenKey.add(k);filed.push({bill:s.bill,entry:r.entry});ctx.entries.get(s.bill).groups=[...(ctx.entries.get(s.bill).groups||[]),r.entry];}
    else if(r.dup)dups.push(s);
    else held.push({stand:s,why:r.why});
  }
  const searched=(Array.isArray(input?.searched)?input.searched:[]).filter(b=>ctx.entries.has(b)).map(b=>({bill:b,found:filed.filter(f=>f.bill===b).length}));
  return {filed,held,dups,searched,ctx};
}

export function readJSON(f,d){try{return JSON.parse(fs.readFileSync(P(f),'utf8'));}catch{return d;}}

// Which bills to research next, and the groups to look for on each. Lobbying clients are names to look for, never sides.
export function targets(research,influence,log,{limit=5,now=today()}={}){
  const ctx=context(research),inf=influence?.bills||{},out=[];
  const recent=b=>{const c=log?.checked?.[b];return c&&(Date.parse(now)-Date.parse(c.date))/864e5<RECHECK_DAYS;};
  const scored=new Set((research.bills||[]).map(b=>b.id));
  for(const b of research.billIndex||[]){
    if(recent(b.id))continue;
    const votes=(ctx.families.get(b.id)||[]).length,lobby=inf[b.id]?.lobbying?.reports||0,nGroups=(b.groups||[]).length;
    if(!votes&&!lobby&&!scored.has(b.id))continue;                   // bills nobody follows are not researched
    const tier=(scored.has(b.id)||votes)?1:2;
    out.push({id:b.id,title:b.title,status:b.status||null,tier,votes,lobbyReports:lobby,have:(b.groups||[]).map(g=>g.group),
      priority:tier*1e6-nGroups*1e4-Math.min(lobby,9999)});
  }
  out.sort((a,b)=>a.priority-b.priority||a.id.localeCompare(b.id));
  return out.slice(0,limit).map(t=>{
    const g=[...ctx.groups.keys()],took=new Set([...t.have,...[...ctx.groups.values()].filter(x=>(x.positions||[]).some(p=>(ctx.families.get(t.id)||[]).some(v=>v.id===p.voteId))).map(x=>x.key)]);
    const names=(inf[t.id]?.lobbying?.top||[]).slice(0,10).map(c=>`${c.name} (${c.reports} reports)`);
    return {...t,lookFor:g.filter(k=>!took.has(k)),alsoLobbied:names};
  });
}

export function coverage(research){
  const bills=research.billIndex||[],per={};let withAny=0,total=0;
  for(const b of bills)if((b.groups||[]).length){withAny++;for(const g of b.groups){per[g.group]=(per[g.group]||0)+1;total++;}}
  return {bills:bills.length,withAny,stands:total,per};
}

const fmtT=ts=>ts.map((t,i)=>`${i+1}. **${t.id}** ${t.title} (${t.status||'status not read'}; ${t.votes} saved roll call${t.votes===1?'':'s'}; ${t.lobbyReports} lobbying reports)\n   - Already filed: ${t.have.join(', ')||'none'}\n   - Groups to look for (a group's own page for THIS bill): ${t.lookFor.join(', ')}\n   - Also lobbied on it, names only (lobbying is not a side): ${t.alsoLobbied.join('; ')||'not read yet'}`).join('\n');
export function report(r,input){
  const L=[`# Bill stands, ${input?.run||today()}`,'',`Checked ${(input?.stands||[]).length} stand(s): ${r.filed.length} filed automatically, ${r.held.length} waiting for a person, ${r.dups.length} already on file.`];
  if(r.filed.length){L.push('','## Filed');for(const f of r.filed)L.push(`- ${f.bill}: ${f.entry.group} ${f.entry.pos}s it (${f.entry.kind}, ${f.entry.date}) ${f.entry.src.u}`);}
  if(r.held.length){L.push('','## Waiting for a person');for(const h of r.held)L.push(`- ${h.stand.bill} / ${h.stand.group}: ${h.why}`);}
  if(r.searched.length){L.push('','## Searched');for(const s of r.searched)L.push(`- ${s.bill}: ${s.found} stand(s) filed. Nothing found means "not found in what was searched", never "no group took a side".`);}
  L.push('','Nothing here changes a score.');
  return L.join('\n');
}

function main(){
  const a=process.argv.slice(2),flag=f=>a.includes(f),research=readJSON(RESEARCH);
  if(flag('--coverage')){const c=coverage(research);console.log(`${c.withAny} of ${c.bills} bills have a researched stand (${c.stands} stands).`);console.log(Object.entries(c.per).sort((x,y)=>y[1]-x[1]).map(([k,v])=>`  ${k.padEnd(10)} ${v}`).join('\n'));return;}
  const log=readJSON(LOG,{about:'Which bills were searched for group stands, and when. Searched with nothing found is not "no group took a side".',checked:{}});
  if(flag('--targets')){
    const i=a.indexOf('--limit'),limit=i>=0?Number(a[i+1])||5:5,ts=targets(research,readJSON('public/bill-influence.json',{}),log,{limit});
    const text=`# Bills to research next (${today()})\n\n${fmtT(ts)}\n`;fs.mkdirSync(P('.local'),{recursive:true});fs.writeFileSync(P(TARGETS),text);console.log(text);return;
  }
  const file=a.find(x=>!x.startsWith('--'))||INPUT,input=readJSON(file,null);
  if(!input){console.log(`No file at ${file}: nothing checked.`);process.exitCode=1;return;}
  const r=run(input,readJSON(RESEARCH),today(),{...(readJSON('public/group-ratings.json',{}).groups||{}),...EXTRA_GROUPS}),text=report(r,input);console.log(text);
  if(flag('--dry-run'))return;
  fs.mkdirSync(P('.local'),{recursive:true});fs.writeFileSync(P(REPORT),text);
  const fresh=readJSON(RESEARCH),fe=new Map(fresh.billIndex.map(b=>[b.id,b]));
  for(const f of r.filed)(fe.get(f.bill).groups||=[]).push(f.entry);
  if(r.filed.length)fs.writeFileSync(P(RESEARCH),JSON.stringify(fresh,null,2));
  const now=today();
  for(const s of r.searched)log.checked[s.bill]={date:now,found:s.found};
  for(const f of r.filed)log.checked[f.bill]={date:now,found:(log.checked[f.bill]?.date===now?log.checked[f.bill].found:0)||r.filed.filter(x=>x.bill===f.bill).length};
  fs.writeFileSync(P(LOG),JSON.stringify(log,null,1)+'\n');
  const q=readJSON(QUEUE,{about:'Group stands the checks would not file by themselves. A person decides; nothing here counts until it is filed.',items:[]}),have=new Set(q.items.map(i=>`${i.stand.bill}|${i.stand.group}|${i.stand.url}`));
  for(const h of r.held){const k=`${h.stand.bill}|${h.stand.group}|${h.stand.url}`;if(!have.has(k))q.items.push({stand:h.stand,why:h.why,found:now});}
  fs.writeFileSync(P(QUEUE),JSON.stringify(q,null,1)+'\n');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main();
