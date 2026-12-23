// Approved interview answers -> the statements the Stance on Mainstream Issues marks and Ideology read (since Dec. 23, 2026, the owner's call).
// data/interview-queue.json (docs/INTERVIEW_FINDER.md) holds the answers the weekly finder found; the owner approves each one.
// An approved answer is copied into data/question-statements.json as a statement tagged to the issue's question (public/mainstream-issues.js),
// on the side the issue names (support = the issue's side, oppose = the other), where it is marked "Interview, <outlet>".
// It is left out (and listed) when
//   - the issue is narrower than, or only close to, its question (bills, why, approx) or has no question (none): a statement on the question can't tell them apart;
//   - the answer is "reported" and its quote isn't marked "quoted": true (the story prints their own words); a paraphrase stays in the queue;
//   - the person already has a statement on that question in the same campaign year (the file allows one per campaign), or the same link.
// Counting, the 3-or-1 points and the later-vote cancellation are unchanged (Scores/01_IDEOLOGY.md). Run before statements:record.
//   npm run interviews:apply          copy, then run npm run statements:record
//   npm run interviews:apply -- --dry-run
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {MAINSTREAM_ISSUES} from '../public/mainstream-issues.js';
import {campaignOf} from './question-statements.mjs';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=f=>JSON.parse(fs.readFileSync(path.join(ROOT,f),'utf8'));
export const FILE='data/question-statements.json';
const ALL=[...MAINSTREAM_ISSUES.liberal,...MAINSTREAM_ISSUES.conservative];
export const whereOf=it=>`Interview, ${it.outlet}`;
// Decide each approved item: {add:[person,question,row]} or {skip:reason}.
export function plan(queue,said){
  const out=[],seen=new Map();
  for(const it of queue.items||[]){
    if(it.status!=='approved')continue;
    const issue=ALL.find(x=>x.label===it.issue);
    if(!issue||issue.none)out.push({it,skip:'no question covers this issue'});
    else if(issue.bills||issue.why||issue.approx)out.push({it,skip:'the issue is narrower than its question'});
    else if(it.kind==='reported'&&it.quoted!==true)out.push({it,skip:'reported without their own quoted words'});
    else{
      const side=it.side==='support'?issue.support:1-issue.support,where=whereOf(it),row=[side,it.quote,it.date,it.url,where],list=said?.[it.person]?.[issue.q]||[];
      const key=`${it.person}|${issue.q}`,year=campaignOf(where,it.date);
      if(list.some(r=>r[3]===it.url))out.push({it,skip:'already copied'});
      else if(list.some(r=>campaignOf(r[4],r[2])===year)||seen.get(key)?.has(year))out.push({it,skip:`already has a statement on this question in the ${year} campaign`});
      else{(seen.get(key)||seen.set(key,new Set()).get(key)).add(year);out.push({it,add:[it.person,issue.q,row]});}
    }
  }
  return out;
}
export function apply(said,decisions){
  for(const d of decisions)if(d.add){const [p,q,row]=d.add;((said[p]||={})[q]||=[]).push(row);said[p][q].sort((a,b)=>String(b[2]).localeCompare(String(a[2])));}
  return said;
}
function main(){
  const dry=process.argv.includes('--dry-run'),said=read(FILE),ds=plan(read('data/interview-queue.json'),said);
  for(const d of ds)console.log(`${d.add?'add ':'skip'} ${d.it.id}${d.skip?': '+d.skip:''}`);
  const n=ds.filter(d=>d.add).length;
  if(n&&!dry)fs.writeFileSync(path.join(ROOT,FILE),JSON.stringify(apply(said,ds),null,1).replace(/\n$/,'')+'\n');
  console.log(`${n} added${dry?' (dry run)':''}, ${ds.length-n} left out.`);
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main();
