// Trustworthy's and Ideology's gaps, read the way npm run pacs:lines reads Big Money Independence's: who is short of the minimum for a grade
// (7 decided promises, or 10 checked claims with 3 from fact-checkers; public/six-scores.js TRUSTWORTHY.firm), how short, and
// what each one still has that could close the gap. It reads saved files only: no network, no key, nothing changed.
// Where a person stands in the pipeline decides the next step:
//   review   pledges or vote claims are waiting for a person (data/promise-queue.json, promise-extractions-queue.json, claim-check-queue.json)
//   votes    promises are on the page but still waiting on a vote or an action (status not-tested / no-action): time closes these
//   read     saved speeches, releases, posts or campaign pages Claude hasn't read for pledges yet (npm run promises:ai -- --batch 5 --campaign)
//   collect  campaign website pages the Wayback Machine hasn't sent yet (npm run campaign:collect -- --finish)
//   none     nothing saved is left to read: needs new statements (or the person has no campaign record)
// A person can have several; the first that applies, in that order, is the "next" step.
//   npm run trust:gaps                  who is short on Trustworthy and on Ideology, what's next, with counts
//   npm run trust:gaps -- --ideology    only Ideology (since Dec. 26, 2026: the same read for stances on the issue questions)
//   npm run trust:gaps -- --close       only people within 3 decided promises of a grade
//   npm run trust:gaps -- --who=moore   one person's detail
//   npm run trust:gaps -- --json        the rows, as JSON
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {TRUSTWORTHY} from '../public/six-scores.js';
import {statementCandidates,campaignDocs,collectedDocs} from './question-statements.mjs';
import {IDEOLOGY_FIRM} from '../public/six-scores.js';

const root=fileURLToPath(new URL('../',import.meta.url));
const readIf=f=>{try{return JSON.parse(fs.readFileSync(path.join(root,f),'utf8'));}catch{return null;}};
const F=TRUSTWORTHY.firm;
const num=(s,re)=>{const m=re.exec(String(s||''));return m?Number(m[1]):0;};

// How many campaign pages are still unread for one person's saved campaign text (a campaign with no capture at all doesn't count: there is nothing to read).
export const unreadCampaignPages=c=>(c?.campaigns||[]).reduce((n,x)=>n+(x.unread?.length||0)+(x.more?1:0),0);

// The rows: one per person not graded on Trustworthy.
export function gaps({coverage,promises,promiseQueue,extractQueue,claimQueue,finder,campaignOf,pendingOf}){
  const rows=[];
  for(const p of coverage.people){
    const w=p.scores.word;if(w.graded)continue;
    const decided=num(w.what,/(\d+) decided/),found=num(w.what,/of (\d+) promises? found/)||decided,claims=num(w.what,/(\d+) checked claims?/),fc=num(w.why,/(\d+) (?:from fact-checkers|fact-checked)/)||num(w.why,/, (\d+) from fact-checkers/);
    const mine=promises.people?.[p.id]||[];
    const waitingOnVotes=mine.filter(x=>x.status==='not-tested'||x.status==='no-action').length;
    // Only a queued item the finder drafted a verdict for could become a decided promise; "unclear" and "no vote yet" items are left alone on purpose (unknown is not none), so they are no step for a person.
    const queued=promiseQueue.items.filter(i=>i.person===p.id&&i.kind==='promise'&&['consistent','contradiction','partial'].includes(i.draft?.assessment)).length+extractQueue.items.filter(i=>i.person===p.id).length;
    const claimsQueued=claimQueue.items.filter(i=>i.person===p.id).length;
    const unreadDocs=pendingOf(p.id,finder),unreadPages=unreadCampaignPages(campaignOf(p.id));
    const needPromises=Math.max(0,F.promises-decided),needClaims=Math.max(0,F.claims-claims);
    const next=needPromises>0&&queued>=needPromises||needClaims>0&&claimsQueued>=needClaims?'review'
      :waitingOnVotes>=needPromises&&needPromises>0?'votes'
      :unreadDocs>0?'read':unreadPages>0?'collect':waitingOnVotes>0?'votes':queued>0?'review':'none';
    rows.push({id:p.id,name:p.name,kind:p.kind,decided,found,claims,factChecked:fc,needPromises,needClaims,waitingOnVotes,queued,claimsQueued,unreadDocs,unreadPages,next});
  }
  return rows;
}

// Ideology: people short of IDEOLOGY_FIRM (15 questions with a stance, across 5 categories, 2 or more in each). pending: the
// sentences in their saved statements and campaign text that name an issue question they have no stance on yet (an upper
// bound: a sentence that names a topic isn't a stance until a person or the auto-tagger finds one side in it). With every one
// of those taken as a stance, would they reach the minimum?
export function ideologyGaps({coverage,questions,candidatesOf,interviewItems=[]}){
  // Only a question that has a conservative side set (liberal 0 or 1) is placed on the scale; the others never count (public/six-scores.js ideologyFirm).
  const cat=new Map(questions.filter(q=>q.liberal!=null).map(q=>[q.id,q.cat])),M=IDEOLOGY_FIRM,rows=[];
  const cats=ids=>{const n=new Map();for(const q of ids)if(cat.has(q))n.set(cat.get(q),(n.get(cat.get(q))||0)+1);return n;};
  const reach=ids=>{const n=cats(ids);return {q:ids.length,c:[...n.values()].filter(v=>v>=M.perCategory).length};};
  for(const p of coverage.people){
    const i=p.scores.ideology;if(i.graded||!p.stances)continue;
    const have=new Set(p.stances.filter(q=>cat.has(q))),now=reach([...have]);
    const cand=[...new Set(candidatesOf(p.id))].filter(q=>cat.has(q)&&!have.has(q));
    const interviews=interviewItems.filter(x=>x.person===p.id&&x.status!=='rejected').length;
    const all=reach([...have,...cand]);
    const closes=all.q>=M.questions&&all.c>=M.categories;
    rows.push({id:p.id,name:p.name,kind:p.kind,questions:now.q,categories:now.c,needQuestions:Math.max(0,M.questions-now.q),needCategories:Math.max(0,M.categories-now.c),
      candidates:cand.length,interviews,withCandidates:all,next:closes?'tag':cand.length||interviews?'partial':'none'});
  }
  return rows;
}
const ISTEP={tag:'tag the stances in their saved statements (npm run statements:find -- --queue <id>); enough to reach the minimum',
  partial:'tagging what is saved helps but won\'t reach the minimum alone (needs bills, state records, group ratings or interviews too)',none:'nothing saved names an issue they have no stance on'};
export const load=()=>({coverage:readIf('data/score-coverage.json'),promises:readIf('public/promises.json')||{people:{}},promiseQueue:readIf('data/promise-queue.json')||{items:[]},
  extractQueue:readIf('data/promise-extractions-queue.json')||{items:[]},claimQueue:readIf('data/claim-check-queue.json')||{items:[]},
  campaignOf:id=>readIf(`data/campaign-text/${id}.json`)});
const STEP={review:'a person approves what is queued (npm run review:desk)',votes:'wait for the votes and actions the promises are about',
  read:'Claude reads the saved statements (npm run promises:ai -- --batch 5 --campaign)',collect:'finish the campaign pages (npm run campaign:collect -- --finish)',none:'nothing saved is left to read'};

// One line for the morning report (cheap: no sentence search). null when score-coverage.json isn't saved.
export async function morningNote(d=load(),questions=readIf('public/questions.json')?.questions||[]){
  if(!d.coverage)return null;
  if(!d.pendingOf){const {pendingDocs,STATE}=await import('./find-promises-ai.mjs');d.finder=readIf(STATE);d.pendingOf=(id,st)=>pendingDocs(id,st,{campaign:true}).length;}
  const t=gaps(d),close=t.filter(r=>r.decided>0&&r.needPromises<=2),read=close.filter(r=>r.next==='read').length,rev=t.filter(r=>r.next==='review').length;
  const i=ideologyGaps({coverage:d.coverage,questions,candidatesOf:()=>[]}),near=i.filter(r=>r.needQuestions<=3&&r.needCategories<=1).length;
  return `Gaps (npm run trust:gaps): ${t.length} people have no Trustworthy grade, ${close.length} of them within 2 decided promises (${read} with saved statements Claude hasn't read${rev?`, ${rev} with promises waiting for approval`:''}). ${i.length} have no Ideology placement, ${near} of them within 3 questions and 1 category.`;
}

// The people for a promise-finder batch when it is asked to take the closest to a grade first (npm run promises:ai -- --batch 5 --close):
// short of the minimum, with saved statements to read, and not already closed by promises that only wait on votes. Fewest decided
// promises still needed first; of those, the least text to read first. rows: gaps(); chars: {id: characters unread}.
export function closeOrder(rows,chars={}){
  return rows.filter(r=>r.next==='read'&&r.needPromises>0).sort((a,b)=>a.needPromises-b.needPromises||(chars[a.id]??0)-(chars[b.id]??0)).map(r=>r.id);
}

// Campaign websites: what the saved files here show. The Wayback Machine's slow or refused pages (HTTP 429) are listed in a
// campaign's "unread" only once a run finishes and its file is saved; a run still going on the owner's computer, or one not
// pushed yet, is not seen here, so a count of 0 would be "unknown", never "none".
export function campaignState(files){
  const built=files.map(c=>c.built).filter(Boolean).sort().at(-1)||null;
  return {people:files.length,withUnread:files.filter(c=>unreadCampaignPages(c)>0).length,built};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const args=process.argv.slice(2),who=(args.find(a=>a.startsWith('--who='))||'').slice(6),d=load(),onlyIdeology=args.includes('--ideology');
  if(!d.coverage){console.log('data/score-coverage.json is missing: run npm run coverage:scores first.');process.exit(1);}
  // find-promises-ai.mjs is loaded here, not at the top, because it loads this file for --close.
  const {pendingDocs,STATE}=await import('./find-promises-ai.mjs');d.finder=readIf(STATE);d.pendingOf=(id,st)=>pendingDocs(id,st,{campaign:true}).length;
  const rows=gaps(d),pick=who?rows.filter(r=>r.id===who):args.includes('--close')?rows.filter(r=>r.needPromises<=3&&r.found>=r.decided&&r.decided>0):rows;
  if(args.includes('--json')){console.log(JSON.stringify(onlyIdeology?ideologyRows():pick,null,1));process.exit(0);}
  function ideologyRows(){
    const q=readIf('public/questions.json').questions,searches=readIf('data/question-search.json')||{};
    const cache=new Map(),candidatesOf=id=>{if(!cache.has(id)){const docs=[...campaignDocs(readIf(`data/campaign-text/${id}.json`)),...collectedDocs(readIf(`data/collected-statements/${id}.json`))];
      cache.set(id,statementCandidates(docs,searches).flatMap(c=>c.questions));}return cache.get(id);};
    return ideologyGaps({coverage:d.coverage,questions:q,candidatesOf,interviewItems:readIf('data/interview-queue.json')?.items||[]});
  }
  const files=fs.readdirSync(path.join(root,'data/campaign-text')).map(f=>readIf(`data/campaign-text/${f}`)).filter(Boolean),cs=campaignState(files);
  if(!onlyIdeology){
    console.log(`Trustworthy, from data/score-coverage.json built ${d.coverage.built}: ${rows.length} people have no grade yet (a grade needs ${F.promises} decided promises, or ${F.claims} checked claims, ${F.factChecks} from fact-checkers).\n`);
    const by=k=>rows.filter(r=>r.next===k);
    for(const k of Object.keys(STEP).filter(k=>k!=='collect'))console.log(`  ${String(by(k).length).padStart(4)}  next: ${STEP[k]}`);
    console.log(`\nCampaign websites: ${cs.people} people saved here (last built ${cs.built||'unknown'}); ${cs.withUnread} have pages the Wayback Machine hadn't sent when the file was saved. A run still going on the Mac isn't seen here, so a campaign showing none unread may only be one not finished yet.`);
    const sorted=[...pick].sort((a,b)=>a.needPromises-b.needPromises||b.found-a.found);
    console.log(`\n${who?'Detail':args.includes('--close')?'Within 3 decided promises of a grade':'Closest to a grade (first 25)'}:`);
    for(const r of (who||args.includes('--close')?sorted:sorted.slice(0,25)))
      console.log(`  ${r.name} (${r.id}): ${r.decided} decided of ${r.found} found, ${r.claims} claims; needs ${r.needPromises} more. Waiting on votes ${r.waitingOnVotes}, queued ${r.queued}+${r.claimsQueued} claims, unread documents ${r.unreadDocs}, unread campaign pages ${r.unreadPages}. Next: ${STEP[r.next]}.`);
  }
  if(onlyIdeology||!who){
    const ir=ideologyRows(),M=IDEOLOGY_FIRM,by=k=>ir.filter(r=>r.next===k);
    console.log(`\nIdeology: ${ir.length} people have no placement yet (a placement needs ${M.questions} questions with a stance across ${M.categories} categories, ${M.perCategory} or more in each).\n`);
    for(const k of Object.keys(ISTEP))console.log(`  ${String(by(k).length).padStart(4)}  ${ISTEP[k]}`);
    console.log('\nCandidates are sentences naming an issue question, an upper bound: a person still has to find one side in each.');
    const top=[...ir].sort((a,b)=>(a.next==='tag'?0:1)-(b.next==='tag'?0:1)||a.needQuestions-b.needQuestions||b.candidates-a.candidates).slice(0,10);
    console.log('\nClosest first (10):');
    for(const r of top)console.log(`  ${r.name} (${r.id}): ${r.questions} questions, ${r.categories} categories; needs ${r.needQuestions} more questions, ${r.needCategories} more categories. ${r.candidates} candidate questions in saved text (would reach ${r.withCandidates.q} questions, ${r.withCandidates.c} categories), ${r.interviews} interview answers waiting.`);
  }
}
