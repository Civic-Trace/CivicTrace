// The Parties page's numbers (#parties): Democrats and Republicans side by side on who they are (gender, age, race), their money
// (net worth, PAC money, stocks, trades) and the average of each of the six scores. Writes public/party-compare.json.
//   node scripts/party-compare.mjs
// Who is counted: everyone in Congress now, including the members who lost in November and serve until Jan. 3, 2027 (the
// lostSeats lists in public/house.json and senate.json). An independent counts with the party they caucus with
// (data/member-bio.json). Lost-seat members have no scores or money on the site, so they count only in the demographics.
// Unknown is not none: a score average counts only people with a grade and says how many that is; net worth, stocks and trades
// count only people whose disclosures were read, and say how many that is. Race comes from data/party-race.json (a published
// count; the site never infers race). Gender and age: data/member-bio.json. Big Money Independence is worked out on the
// computer that runs npm start, so it stays unknown here.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export const OUT='public/party-compare.json';
export const SCORES=['ideology','word','showsup','unbought','aboveboard','peoplefirst'];
const mean=a=>a.length?a.reduce((t,x)=>t+x,0)/a.length:null;
const median=a=>{if(!a.length)return null;const s=[...a].sort((x,y)=>x-y),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2;};
// Histogram counts per bin over [lo,hi) (the top edge counts in the last bin), and the skew (third standardized moment) of the values.
export const hist=(vals,lo,hi,step)=>{const n=Math.ceil((hi-lo)/step),c=Array(n).fill(0);for(const v of vals){let i=Math.floor((v-lo)/step);if(i<0)i=0;if(i>=n)i=n-1;c[i]++;}return c;};
export const skew=a=>{if(a.length<3)return null;const m=mean(a),sd=Math.sqrt(mean(a.map(x=>(x-m)**2)));return sd?Math.round(mean(a.map(x=>((x-m)/sd)**3))*100)/100:0;};
// The q-th quantile (0 to 1) of a list, by linear interpolation.
export const QQ_PROBS=[.05,.1,.15,.2,.25,.3,.35,.4,.45,.5,.55,.6,.65,.7,.75,.8,.85,.9,.95,.98];
export const quantile=(a,q)=>{if(!a.length)return null;const s=[...a].sort((x,y)=>x-y),i=(s.length-1)*q,lo=Math.floor(i),hi=Math.min(lo+1,s.length-1);return s[lo]+(s[hi]-s[lo])*(i-lo);};
const r1=x=>x==null?null:Math.round(x*10)/10;
// Net worth on a log-like scale (midpoint of the disclosed range), and how many individual stocks a member lists.
export const NW_EDGES=[-Infinity,100000,1000000,10000000],NW_LABELS=['Under $100K','$100K–$1M','$1M–$10M','$10M+'];
export const ST_EDGES=[0,1,11,51],ST_LABELS=['None','1–10','11–50','51+'];
const isStock=x=>x?.code==='ST'||/^Corporate Securities Stock/.test(x?.type||'');
// The party a member counts under: D or R; an independent counts with their caucus, and with none that is D or R they are left out.
export function groupOf(person,bio){
  if(person.party==='D'||person.party==='R')return person.party;
  const c=bio?.[person.bioguide]?.[2];return c==='D'||c==='R'?c:null;
}
// inputs: {house,senate,bio,coverage,campaign:{id:snap},corpPacs,netWorth:{id:snap},trades:{id:snap},race,today,year}
export function partyCompare(inp){
  const {house,senate,bio={},coverage=[],campaign={},corpPacs={},netWorth={},trades={},race,today}=inp;
  const people0=[
    ...(house.members||[]).map(m=>({...m,chamber:'H'})),...(house.lostSeats||[]).map(m=>({...m,chamber:'H',lost:true,id:`lost-${m.bioguide}`})),
    ...(senate.senators||[]).map(m=>({...m,chamber:'S'})),...(senate.lostSeats||[]).map(m=>({...m,chamber:'S',lost:true,id:`lost-${m.bioguide}`}))];
  // inp.chamber 'H' or 'S' counts only that chamber (the Parties page's chamber filter); race is published for all of Congress only.
  const people=inp.chamber?people0.filter(p=>p.chamber===inp.chamber):people0;
  const cov=Object.fromEntries(coverage.map(p=>[p.id,p]));
  // Big Money Independence grades, saved from the computer that runs npm start (scripts/bmi-scores.mjs); none until that has run.
  for(const [id,pct] of Object.entries(inp.bmi?.scores||{}))if(cov[id])cov[id]={...cov[id],scores:{...cov[id].scores,unbought:{graded:pct!=null,value:pct}}};
  const campOf=p=>[p.id,p.fecCand,...(p.fecCandPast||[])].map(k=>campaign[k]).find(Boolean)||null;
  const out={parties:{},left:[]};
  const yearStart=`${today.slice(0,4)}-01-01`;
  for(const g of ['D','R']){
    const ps=people.filter(p=>groupOf(p,bio)===g);
    const o={members:ps.length,house:ps.filter(p=>p.chamber==='H').length,senate:ps.filter(p=>p.chamber==='S').length,
      independents:ps.filter(p=>p.party!==g).map(p=>p.name),lostSeats:ps.filter(p=>p.lost).length};
    const bi=ps.map(p=>bio[p.bioguide]).filter(Boolean);
    const ages=bi.map(b=>(new Date(today)-new Date(b[1]))/31557600000);
    o.gender={women:bi.filter(b=>b[0]==='F').length,men:bi.filter(b=>b[0]==='M').length,unknown:ps.length-bi.length};
    o.age={mean:r1(mean(ages)),median:r1(median(ages)),n:ages.length};
    o.dist={age:{lo:20,hi:100,step:5,bins:hist(ages,20,100,5),skew:skew(ages)}};
    o.scores={};
    for(const k of SCORES){
      const rows=ps.map(p=>cov[p.id]?.scores?.[k]).filter(Boolean);
      const vals=rows.filter(x=>x.graded===true&&x.value!=null).map(x=>x.value);
      o.scores[k]={avg:r1(mean(vals)),graded:vals.length,of:rows.length};
      if(k==='ideology')o.dist.ideology={lo:-100,hi:100,step:10,bins:hist(vals,-100,100,10),skew:skew(vals),median:r1(median(vals)),n:vals.length,min:vals.length?Math.min(...vals):null,max:vals.length?Math.max(...vals):null};
      else if(['showsup','aboveboard','peoplefirst','unbought'].includes(k)&&vals.length>=1)o.dist[k]={lo:0,hi:100,step:5,bins:hist(vals,0,100,5),skew:skew(vals),median:r1(median(vals)),n:vals.length,q:[.1,.25,.5,.75,.9].map(f=>r1(quantile(vals,f))),pts:ps.filter(p=>{const x=cov[p.id]?.scores?.[k];return x&&x.graded===true&&x.value!=null;}).map(p=>[p.name,cov[p.id].scores[k].value]).sort((a,b)=>a[1]-b[1])};
    }
    const pac=ps.map(p=>campOf(p)?.pac).filter(v=>v!=null),corp=ps.map(p=>corpPacs[p.id]?.[0]).filter(v=>v!=null);
    o.pac={total:Math.round(pac.reduce((t,x)=>t+x,0)),avg:Math.round(mean(pac)||0),n:pac.length};
    o.corporatePac={total:Math.round(corp.reduce((t,x)=>t+x,0)),avg:Math.round(mean(corp)||0),n:corp.length};
    const mids=[],rich=[];let open=0,unread=0;const stocks=[];
    for(const p of ps){
      if(p.lost)continue;
      const n=netWorth[p.id];
      if(!n||n.unreadable){unread++;continue;}
      if(n.low==null||n.high==null)open++;else{mids.push((n.low+n.high)/2);rich.push([p.name,(n.low+n.high)/2]);}
      stocks.push((n.assets||[]).filter(isStock).length);
    }
    o.netWorth={n:mids.length,median:Math.round(median(mids)||0)||null,avg:Math.round(mean(mids)||0)||null,unread,open};
    o.dist.netWorth={labels:NW_LABELS,bins:NW_EDGES.map((lo,i)=>mids.filter(v=>v>=lo&&v<(NW_EDGES[i+1]??Infinity)).length),n:mids.length,
      qq:QQ_PROBS.map(f=>Math.round(quantile(mids,f)||0)),
      top:rich.sort((a,b)=>b[1]-a[1]).slice(0,3).map(([name,mid])=>({name,mid:Math.round(mid)}))};
    o.dist.stocks={labels:ST_LABELS,bins:ST_EDGES.map((lo,i)=>stocks.filter(v=>v>=lo&&v<(ST_EDGES[i+1]??Infinity)).length),n:stocks.length};
    const owners=stocks.filter(x=>x>0);
    o.stocks={read:stocks.length,owners:owners.length,holdings:stocks.reduce((t,x)=>t+x,0),perOwner:r1(mean(owners))};
    let traders=0,count=0,buys=0,sales=0,checked=0;
    for(const p of ps){const t=trades[p.id];if(!t)continue;checked++;const rr=(t.rows||[]).filter(x=>x.traded>=yearStart);if(rr.length)traders++;count+=rr.length;buys+=rr.filter(x=>x.type==='purchase').length;sales+=rr.filter(x=>x.type==='sale').length;}
    const months=Array(12).fill(0),byMonth=Array.from({length:12},()=>({}));
    for(const p of ps)for(const x of trades[p.id]?.rows||[])if(x.traded>=yearStart&&x.traded.slice(0,4)===today.slice(0,4)){const m=Number(x.traded.slice(5,7))-1;months[m]++;byMonth[m][p.name]=(byMonth[m][p.name]||0)+1;}
    const peak=months.indexOf(Math.max(...months)),peakTop=Object.entries(byMonth[peak]).sort((a,b)=>b[1]-a[1])[0];
    o.trades={checked,traders,count,buys,sales,since:yearStart};
    o.dist.trades={labels:['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],bins:months,n:count,avg:(()=>{const cur=Number(today.slice(5,7))-1;return cur>0?r1(months.slice(0,cur).reduce((t,x)=>t+x,0)/cur):null;})(),avg_note:'mean of the completed months this year',peak:count&&peakTop?{month:peak,count:months[peak],name:peakTop[0],by:peakTop[1]}:null};
    out.parties[g]=o;
  }
  out.left=people.filter(p=>!groupOf(p,bio)).map(p=>p.name);
  // Race: CRS counts by group, with White as everyone not in a listed group.
  const rc=inp.chamber?(race?.chambers?.[inp.chamber]?{...race,...race.chambers[inp.chamber],groups:Object.fromEntries(Object.entries(race.chambers[inp.chamber].groups).map(([k,v])=>[k,{...race.groups[k],...v}]))}:null):race;
  if(rc){
    out.race={source:rc.source,url:rc.url,asOf:rc.asOf,note:rc.note,parties:{}};
    for(const g of ['D','R']){
      const listed=Object.entries(rc.groups).map(([k,v])=>({key:k,label:v.label,count:v[g]}));
      const white=rc.members[g]-listed.reduce((t,x)=>t+x.count,0);
      out.race.parties[g]={total:rc.members[g],slices:[{key:'white',label:'White / Caucasian',count:white},...listed]};
    }
  }
  return out;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const read=f=>JSON.parse(fs.readFileSync(path.join(ROOT,f),'utf8')),readIf=f=>{try{return read(f);}catch{return null;}};
  const jl=f=>fs.readFileSync(path.join(ROOT,'data/seed',f),'utf8').split('\n').filter(Boolean).map(l=>JSON.parse(l));
  const snaps=files=>Object.fromEntries(files.flatMap(jl).filter(r=>r.snapshot).map(r=>[r.subject,r.snapshot]));
  const today=new Date().toISOString().slice(0,10);
  const input={house:read('public/house.json'),senate:read('public/senate.json'),bio:read('data/member-bio.json').people,
    coverage:read('data/score-coverage.json').people,bmi:readIf('data/bmi-scores.json'),campaign:snaps(['campaign.jsonl']),corpPacs:read('public/corporate-pacs.json').people,
    netWorth:snaps(['net-worth-house.jsonl','net-worth-senate.jsonl']),trades:snaps(['trades-house.jsonl','trades-senate.jsonl']),race:read('data/party-race.json'),today};
  const res=partyCompare(input);
  // The same numbers for the House alone and the Senate alone (the page's chamber filter).
  res.byChamber=Object.fromEntries(['H','S'].map(c=>{const r=partyCompare({...input,chamber:c});return [c,{parties:r.parties,left:r.left,race:r.race||null}];}));
  const bio=read('data/member-bio.json'),cov=read('data/score-coverage.json'),pacs=read('public/corporate-pacs.json');
  fs.writeFileSync(path.join(ROOT,OUT),JSON.stringify({built:today,sources:{bio:bio.built,scores:cov.built,corporatePacs:pacs.through,members:read('public/house.json').checked,bmiScores:readIf('data/bmi-scores.json')?.built||null,bmi:(b=>b?{ready:b.ready,members:b.members,waiting:b.waiting,built:b.built}:null)(readIf('data/bmi-coverage.json'))},...res})+'\n');
  for(const g of ['D','R'])console.log(g,res.parties[g].members,'members;',res.parties[g].gender,'age',res.parties[g].age.mean);
}
