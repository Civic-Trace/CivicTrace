// Trustworthy's gaps, read the way npm run pacs:lines reads Big Money Independence's: who is short of the minimum for a grade
// (7 decided promises, or 10 checked claims with 3 from fact-checkers; public/six-scores.js TRUSTWORTHY.firm), how short, and
// what each one still has that could close the gap. It reads saved files only: no network, no key, nothing changed.
// Where a person stands in the pipeline decides the next step:
//   review   pledges or vote claims are waiting for a person (data/promise-queue.json, promise-extractions-queue.json, claim-check-queue.json)
//   votes    promises are on the page but still waiting on a vote or an action (status not-tested / no-action): time closes these
//   read     saved speeches, releases, posts or campaign pages Claude hasn't read for pledges yet (npm run promises:ai -- --batch 5 --campaign)
//   collect  campaign website pages the Wayback Machine hasn't sent yet (npm run campaign:collect -- --finish)
//   none     nothing saved is left to read: needs new statements (or the person has no campaign record)
// A person can have several; the first that applies, in that order, is the "next" step.
//   npm run trust:gaps                  who is short and what's next, with counts
//   npm run trust:gaps -- --close       only people within 3 decided promises of a grade
//   npm run trust:gaps -- --who=moore   one person's detail
//   npm run trust:gaps -- --json        the rows, as JSON
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {TRUSTWORTHY} from '../public/six-scores.js';
import {pendingDocs,STATE} from './find-promises-ai.mjs';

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
    const queued=promiseQueue.items.filter(i=>i.person===p.id&&i.kind==='promise').length+extractQueue.items.filter(i=>i.person===p.id).length;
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
const load=()=>({coverage:readIf('data/score-coverage.json'),promises:readIf('public/promises.json')||{people:{}},promiseQueue:readIf('data/promise-queue.json')||{items:[]},
  extractQueue:readIf('data/promise-extractions-queue.json')||{items:[]},claimQueue:readIf('data/claim-check-queue.json')||{items:[]},finder:readIf(STATE),
  campaignOf:id=>readIf(`data/campaign-text/${id}.json`),pendingOf:(id,st)=>pendingDocs(id,st,{campaign:true}).length});
const STEP={review:'a person approves what is queued (npm run review:desk)',votes:'wait for the votes and actions the promises are about',
  read:'Claude reads the saved statements (npm run promises:ai -- --batch 5 --campaign)',collect:'finish the campaign pages (npm run campaign:collect -- --finish)',none:'nothing saved is left to read'};

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const args=process.argv.slice(2),who=(args.find(a=>a.startsWith('--who='))||'').slice(6),d=load();
  if(!d.coverage){console.log('data/score-coverage.json is missing: run npm run coverage:scores first.');process.exit(1);}
  const rows=gaps(d),pick=who?rows.filter(r=>r.id===who):args.includes('--close')?rows.filter(r=>r.needPromises<=3&&r.found>=r.decided&&r.decided>0):rows;
  if(args.includes('--json')){console.log(JSON.stringify(pick,null,1));process.exit(0);}
  console.log(`Trustworthy, from data/score-coverage.json built ${d.coverage.built}: ${rows.length} people have no grade yet (a grade needs ${F.promises} decided promises, or ${F.claims} checked claims, ${F.factChecks} from fact-checkers).\n`);
  const by=k=>rows.filter(r=>r.next===k);
  for(const k of Object.keys(STEP))console.log(`  ${String(by(k).length).padStart(4)}  next: ${STEP[k]}`);
  const sorted=[...pick].sort((a,b)=>a.needPromises-b.needPromises||b.found-a.found);
  console.log(`\n${who?'Detail':args.includes('--close')?'Within 3 decided promises of a grade':'Closest to a grade (first 25)'}:`);
  for(const r of (who||args.includes('--close')?sorted:sorted.slice(0,25)))
    console.log(`  ${r.name} (${r.id}): ${r.decided} decided of ${r.found} found, ${r.claims} claims; needs ${r.needPromises} more. Waiting on votes ${r.waitingOnVotes}, queued ${r.queued}+${r.claimsQueued} claims, unread documents ${r.unreadDocs}, unread campaign pages ${r.unreadPages}. Next: ${STEP[r.next]}.`);
}
