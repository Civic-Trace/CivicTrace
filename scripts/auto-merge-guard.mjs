// Decides whether a claude/** branch may merge by itself (.github/workflows/auto-merge-data.yml).
// Usage: node scripts/auto-merge-guard.mjs <base-ref> <head-ref>   (prints "ok" or the reasons; exit 0 when ok, 1 when not)
// The rules live HERE, on main, so a branch cannot widen its own list. A branch may merge itself only when every changed file is
// a queue, a log or a finding that no score reads (listed below), and, for public/research.json, the only change is new
// "groups" entries on bills (a group's own stand on a bill, scripts/bill-stands.mjs). Any other file (code, a rule, a score input)
// waits for a person. Files that feed a score (question-statements.json, promises*.json, exec-actions.json, exec-order-codes.json ...)
// are deliberately NOT here.
import {execFileSync} from 'node:child_process';

export const ALLOWED=[
  'data/trade-watch-queue.json','public/new-trades.json',          // trade watch (owner's call Dec. 23, 2026)
  'data/interview-queue.json',                                      // interview finder: pending until approved
  'data/coverage-reasons.json','data/coverage-gaps.json',           // coverage audit (owner's call Dec. 31, 2026)
  'data/claim-check-queue.json',                                    // claim checker: nothing counts until approved in the review desk
  'data/scanned-disclosures.json','data/disclosure-gaps.json',      // scanned House disclosure reads: nothing is scored from them
  'data/bill-stands-log.json','data/bill-stands-queue.json',        // bill stands: shown beside a bill, never a vote
  'data/promise-finder-state.json',                                 // promise finder: who was read (a log)
  'data/research-log.json',                                         // news-leads scan: a log of leads, never evidence (owner's call Jan. 2, 2027)
];
export const RESEARCH='public/research.json';

// research.json may only GAIN entries in billIndex[].groups. Returns a reason string, or null when that is all that changed.
export function researchProblem(baseText,headText){
  let b,h;try{b=JSON.parse(baseText);h=JSON.parse(headText);}catch{return `${RESEARCH} is not valid JSON`;}
  const strip=(d)=>{const c=structuredClone(d);for(const x of c.billIndex||[])delete x.groups;return c;};
  if(JSON.stringify(strip(b))!==JSON.stringify(strip(h)))return `${RESEARCH} changed outside billIndex[].groups`;
  const bb=new Map((b.billIndex||[]).map(x=>[x.id,x])),hb=new Map((h.billIndex||[]).map(x=>[x.id,x]));
  for(const [id,x] of bb){
    if(!hb.has(id))return `${RESEARCH}: bill ${id} was removed`;
    const was=x.groups||[],now=hb.get(id).groups||[];
    for(const g of was)if(!now.some(n=>JSON.stringify(n)===JSON.stringify(g)))return `${RESEARCH}: an existing stand on ${id} was changed or removed`;
  }
  return null;
}

export function check({changed,read}){
  const reasons=[];
  if(!changed.length)return {ok:false,reasons:['nothing changed']};
  for(const f of changed){
    if(ALLOWED.includes(f))continue;
    if(f===RESEARCH){const p=researchProblem(read('base',f),read('head',f));if(p)reasons.push(p);continue;}
    reasons.push(`${f} is not on the automatic list`);
  }
  return {ok:!reasons.length,reasons};
}

if(import.meta.url===`file://${process.argv[1]}`){
  const [base,head]=process.argv.slice(2);
  const git=(...a)=>execFileSync('git',a,{encoding:'utf8',maxBuffer:1<<30});
  // Compare with where the branch started (the merge base), not main's tip: main may have moved on since, and the branch must not
  // look like it undid other people's changes.
  const mb=git('merge-base',base,head).trim();
  const changed=git('diff','--name-only',`${mb}..${head}`).split('\n').filter(Boolean);
  const r=check({changed,read:(w,f)=>git('show',`${w==='base'?mb:head}:${f}`)});
  console.log(r.ok?'ok':r.reasons.join('\n'));
  process.exit(r.ok?0:1);
}
