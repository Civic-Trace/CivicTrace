// PROPOSAL, not wired into any score: infers what a group would want on a roll call it never took a position on,
// from its own documented positions on other bills about the same issue. See the proposal for Corporation Compromised.
//
// Rule I-1 (own record on the same issue). A group G is inferred to want Yea (or Nay) on roll call R only when ALL hold:
//   1. R is coded to issues on file (research.json votes[].codes: {issue, yea: 'A'|'B', why}).
//   2. For EVERY issue code on R, G has a stated position (research.json groupPos[].positions, each with a source link)
//      on at least K different bills about that one issue alone (a package with several codes is never evidence), and
//      every one of them puts G on the same side of that issue.
//   3. All of R's codes then point G to the same vote (a bill with provisions on both sides is "mixed": unknown).
//   4. G has no stated position on R or on another vote of the same bill (a stated position always wins).
// No match, a mix, or too little evidence: no inference ("unknown", never a guess). Evidence never crosses
// organizations: only G's own positions count (Chamber and Club for Growth agree on 3 of 7 shared bills).
//   node scripts/infer-positions.mjs            print the leave-one-bill-out accuracy and the coverage
//   node scripts/infer-positions.mjs --write    rewrite research.json groupPos[].inferred for the business funders
//                                               (then run node scripts/build-funders.mjs); weekly, in autopilot
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import {voteBill} from '../public/scoring.js';
import {BUSINESS_FUNDERS} from '../public/influence.js';

export const MIN_BILLS=2;           // different bills on the same issue
export const familyOf=v=>v.measureKey||v.id; // the same bill, however many votes it had
const sideOn=(code,wanted)=>((wanted==='Yea')===(code.yea==='A'))?'A':'B';
const voteFor=(code,side)=>((side==='A')===(code.yea==='A'))?'Yea':'Nay';

// stated: [{g, v (vote), w ('Yea'|'Nay')}]; returns {issue: 'A'|'B'} for a group, leaving out the votes of `skipFamily`.
export function viewsOf(stated,group,{skipFamily=null,k=MIN_BILLS}={}){
  const ev={};
  for(const t of stated){
    // Evidence is a position on a bill about ONE issue. Support for a package (the One Big Beautiful Bill Act: taxes,
    // Medicaid, climate, border) says nothing about each piece: a group can back it for the tax cuts alone.
    if(t.g!==group||familyOf(t.v)===skipFamily||(t.v.codes||[]).length!==1)continue;
    for(const c of t.v.codes||[])(((ev[c.issue]||={})[familyOf(t.v)])||=new Set).add(sideOn(c,t.w));
  }
  const view={};
  for(const [issue,fams] of Object.entries(ev)){
    const sides=new Set([...Object.values(fams)].flatMap(s=>[...s]));
    if(Object.keys(fams).length>=k&&sides.size===1)view[issue]={side:[...sides][0],bills:Object.keys(fams)};
  }
  return view;
}
// One inference: {want: 'Yea'|'Nay'|null, why: 'mixed'|'no codes'|'issue not covered'|...}.
export function inferOne(vote,view){
  const codes=vote.codes||[];
  if(!codes.length)return {want:null,why:'no codes'};
  const wants=codes.map(c=>view[c.issue]?voteFor(c,view[c.issue].side):null);
  if(wants.some(w=>!w))return {want:null,why:'issue not covered'};
  if(new Set(wants).size>1)return {want:null,why:'mixed'};
  return {want:wants[0],why:null,issues:codes.map(c=>({issue:c.issue,side:view[c.issue].side,bills:view[c.issue].bills}))};
}
export function statedOf(research){
  const votes=[...research.votes,...research.hvotes],byId=new Map(votes.map(v=>[v.id,v]));
  const stated=[];
  for(const g of research.groupPos)for(const p of g.positions||[]){const v=byId.get(p.voteId);if(v)stated.push({g:g.key,v,w:p.wanted});}
  return {votes,stated};
}
// Every (group, vote) with no stated position (or stated on the same bill) that Rule I-1 fills in.
export function inferAll(research,{k=MIN_BILLS,groups=null}={}){
  const {votes,stated}=statedOf(research),out=[];
  for(const g of research.groupPos){
    if(groups&&!groups.includes(g.key))continue;
    const view=viewsOf(stated,g.key,{k}),have=new Set(stated.filter(s=>s.g===g.key).map(s=>familyOf(s.v)));
    for(const v of votes){
      if(have.has(familyOf(v)))continue;
      const r=inferOne(v,view);
      if(r.want)out.push({key:g.key,voteId:v.id,wanted:r.want,basis:'inferred',issues:r.issues});
    }
  }
  return out;
}
// Hide each stated position's whole bill, infer it from the rest, compare. {per-group, total}.
export function leaveOneBillOut(research,{k=MIN_BILLS}={}){
  const {stated}=statedOf(research),per={};
  for(const s of stated){
    const o=per[s.g]||={stated:0,inferred:0,right:0,unknown:0,wrong:[]};o.stated++;
    const r=inferOne(s.v,viewsOf(stated,s.g,{skipFamily:familyOf(s.v),k}));
    if(!r.want){o.unknown++;continue;}
    o.inferred++;if(r.want===s.w)o.right++;else o.wrong.push(s.v.id);
  }
  const total=Object.values(per).reduce((t,o)=>({stated:t.stated+o.stated,inferred:t.inferred+o.inferred,right:t.right+o.right,unknown:t.unknown+o.unknown}),{stated:0,inferred:0,right:0,unknown:0});
  return {per,total};
}
// The lower end of a 95% interval for a share (Wilson), so 36 of 36 isn't read as "always right".
export function wilsonLow(right,n){if(!n)return null;const z=1.96,p=right/n,d=1+z*z/n;return (p+z*z/(2*n)-z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n)))/d;}


// ---- Rule I-2: the same idea on the finer alignment questions (public/question-meta.json), and with documented views ----
// A vote's questions: [[question, side the bill takes]] from its bill's coding. A group's side on a question comes from
// its stated positions on bills about that question alone (a package, coded to several, is never evidence) and from
// its documented views (data/group-views.json "views"), all on one side.
export function questionIndex(meta){
  const bq={};
  for(const [q,m] of Object.entries(meta.questions))for(const [b,v] of Object.entries(m))if(Array.isArray(v))(bq[b]||=[]).push([q,v[0]]);
  return bq;
}
export const questionsOf=(v,bq)=>{const b=voteBill(v);return (b&&bq[b])||[];};
export function questionViews(stated,views,bq,group,{skipFamily=null}={}){
  const ev={};
  for(const t of stated){
    if(t.g!==group||familyOf(t.v)===skipFamily)continue;
    const qs=questionsOf(t.v,bq);if(qs.length!==1)continue;
    const [q,side]=qs[0];(((ev[q]||={})[familyOf(t.v)])||=new Set).add(t.w==='Yea'?side:1-side);
  }
  for(const w of views||[])if(w.group===group)(((ev[w.question]||={})['doc:'+w.src.u])||=new Set).add(w.side);
  const view={};
  for(const [q,docs] of Object.entries(ev)){const sides=new Set([...Object.values(docs)].flatMap(x=>[...x]));if(sides.size===1)view[q]={side:[...sides][0],n:Object.keys(docs).length};}
  return view;
}
export function inferByQuestion(vote,view,bq){
  const qs=questionsOf(vote,bq);
  if(!qs.length)return {want:null,why:'no question coded'};
  const wants=qs.map(([q,side])=>view[q]?(view[q].side===side?'Yea':'Nay'):null);
  if(wants.some(w=>!w))return {want:null,why:'question not covered'};
  if(new Set(wants).size>1)return {want:null,why:'mixed'};
  return {want:wants[0],why:null,questions:qs.map(([q])=>q)};
}
export function inferAllByQuestion(research,meta,{views=[],extra=[],groups=null}={}){
  const bq=questionIndex(meta),{votes,stated}=statedOf(research),byId=new Map(votes.map(v=>[v.id,v]));
  for(const e of extra){const v=byId.get(e.voteId);if(v)stated.push({g:e.group,v,w:e.wanted});}
  const out=[];
  for(const g of research.groupPos){
    if(groups&&!groups.includes(g.key))continue;
    const view=questionViews(stated,views,bq,g.key),have=new Set(stated.filter(s=>s.g===g.key).map(s=>familyOf(s.v)));
    for(const v of votes){if(have.has(familyOf(v)))continue;const r=inferByQuestion(v,view,bq);if(r.want)out.push({key:g.key,voteId:v.id,wanted:r.want,basis:'inferred',questions:r.questions});}
  }
  return out;
}
export function leaveOneBillOutByQuestion(research,meta,{views=[],extra=[]}={}){
  const bq=questionIndex(meta),{votes,stated}=statedOf(research),byId=new Map(votes.map(v=>[v.id,v]));
  for(const e of extra){const v=byId.get(e.voteId);if(v)stated.push({g:e.group,v,w:e.wanted});}
  const per={};
  for(const s of stated){
    const o=per[s.g]||={stated:0,inferred:0,right:0,unknown:0,wrong:[]};o.stated++;
    const r=inferByQuestion(s.v,questionViews(stated,views,bq,s.g,{skipFamily:familyOf(s.v)}),bq);
    if(!r.want){o.unknown++;continue;}o.inferred++;if(r.want===s.w)o.right++;else o.wrong.push(s.v.id);
  }
  const total=Object.values(per).reduce((t,o)=>({stated:t.stated+o.stated,inferred:t.inferred+o.inferred,right:t.right+o.right,unknown:t.unknown+o.unknown}),{stated:0,inferred:0,right:0,unknown:0});
  return {per,total};
}

// The inferred sides for the business funders, from research.json and the documented views.
export function inferredFor(research,meta,views){
  const out=inferAllByQuestion(research,meta,{views,groups:BUSINESS_FUNDERS}),by={};
  for(const i of out)(by[i.key]||=[]).push({voteId:i.voteId,wanted:i.wanted,questions:i.questions});
  return by;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const file=new URL('../public/research.json',import.meta.url),read=f=>JSON.parse(fs.readFileSync(new URL(f,import.meta.url),'utf8'));
  const research=JSON.parse(fs.readFileSync(file,'utf8')),meta=read('../public/question-meta.json'),views=read('../data/group-views.json').views;
  if(process.argv.includes('--write')){
    const by=inferredFor(research,meta,views);let n=0;
    for(const g of research.groupPos){if(!BUSINESS_FUNDERS.includes(g.key))continue;const list=by[g.key]||[];if(list.length)g.inferred=list;else delete g.inferred;n+=list.length;}
    fs.writeFileSync(file,JSON.stringify(research,null,2));
    console.log(`Wrote ${n} inferred sides for ${Object.keys(by).length} business funders. Now run node scripts/build-funders.mjs.`);
  }else{
    const t=leaveOneBillOutByQuestion(research,meta,{views});
    console.log(`Hidden-position test: ${t.total.stated} stated positions hidden, ${t.total.inferred} inferred, ${t.total.right} right`+(t.total.inferred?` (95% lower bound ${(wilsonLow(t.total.right,t.total.inferred)*100).toFixed(0)}%)`:''));
    for(const [g,o] of Object.entries(t.per))if(o.inferred)console.log(`  ${g.padEnd(10)} stated ${o.stated}, inferred ${o.inferred}, right ${o.right}${o.wrong.length?`, WRONG on ${o.wrong.join(', ')}`:''}`);
  }
}
