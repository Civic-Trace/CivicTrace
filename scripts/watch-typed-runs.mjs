// Loaded in front of every script that package.json runs (since Dec. 30, 2026; each "node --import ./scripts/watch-typed-runs.mjs …"
// there, kept so by test/typed-runs.test.mjs; a node-options line in .npmrc was tried and broke npm install, whose lifecycle
// scripts run in other folders): when a script you
// typed ends in a failure, it's written to data/autopilot-failures.json, the same list the autopilot's failing jobs
// go in, so AUTO_PUSH takes it to GitHub and the daily "fix failing Mac jobs" task reads it. Before, only jobs npm start
// ran by itself were listed, so a crash in a command typed by hand (the "unsettled top-level await" in npm run
// campaign:pacs) was seen by no one. An entry is keyed "typed:<script>" and has typed:true; the next run of the same script
// that ends cleanly takes it off, and one not failing again within 14 days drops off by itself.
// Not a failure: Ctrl+C or a kill (no exit at all, or code 130/143), a script that isn't in scripts/ (npm test's node --test,
// npx), a run by npm start's autopilot, which starts its jobs itself and so has its own list of failures.
// What it writes is cut down by scrub (keys, tokens and your user name are hidden), and nothing here can make a script fail:
// every step is in a try.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {scrub,errorLine} from './failure-log.mjs';

const ROOT=process.env.CIVICTRACE_WATCH_ROOT||path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const FILE=path.join(ROOT,'data','autopilot-failures.json'),KEEP_DAYS=14,NOTE='Autopilot jobs failing on the computer that runs npm start, written by scripts/autopilot.mjs. Empty when every job is working.';

export const entryKey=script=>`typed:${path.basename(script).replace(/\.mjs$/,'')}`;
// The file's new content after a typed run, or null when nothing changes. Pure, so the test can call it.
export function nextFailures(old,{key,failed,entry,now=new Date()}){
  const jobs={...(old?.jobs||{})};
  for(const [k,v] of Object.entries(jobs))if(v?.typed&&now-new Date(v.lastFailedAt||0)>KEEP_DAYS*864e5)delete jobs[k];
  if(!failed){if(!(key in jobs))return Object.keys(jobs).length===Object.keys(old?.jobs||{}).length?null:{note:old?.note||NOTE,jobs,updated:now.toISOString()};delete jobs[key];}
  else{const prev=jobs[key]||{};jobs[key]={...entry,failures:(prev.failures||0)+1,since:prev.since||entry.lastFailedAt};}
  return {note:old?.note||NOTE,jobs,updated:now.toISOString()};
}
function save(next){fs.mkdirSync(path.dirname(FILE),{recursive:true});fs.writeFileSync(FILE,JSON.stringify(next,null,1)+'\n');}
const read=()=>{try{return JSON.parse(fs.readFileSync(FILE,'utf8'));}catch{return null;}};

function watch(){
  const script=process.argv[1]&&(()=>{try{return fs.realpathSync(process.argv[1]);}catch{return null;}})();
  if(!script)return;
  const rel=path.relative(path.join(fs.realpathSync(ROOT),'scripts'),script);
  if(rel.startsWith('..')||path.isAbsolute(rel)||!rel.endsWith('.mjs')||rel==='watch-typed-runs.mjs')return;
  // The last output lines, kept as they go by (stderr and stdout, in order).
  const tail=[];const keep=s=>{try{for(const l of String(s).split('\n'))if(l.trim()){tail.push(l.trimEnd());if(tail.length>80)tail.shift();}}catch{}};
  for(const stream of [process.stdout,process.stderr]){const w=stream.write.bind(stream);stream.write=(chunk,...a)=>{keep(chunk);return w(chunk,...a);};}
  let crash='';
  process.on('uncaughtExceptionMonitor',err=>{try{crash=String(err?.stack||err);}catch{}});
  process.on('exit',code=>{
    try{
      if(code===130||code===143||code===129)return;
      const key=entryKey(script),now=new Date();
      if(!code){const next=nextFailures(read(),{key,failed:false,now});if(next)save(next);return;}
      const text=[crash,...tail].join('\n');
      const error=scrub(errorLine(text)||(code===13?'Exited with code 13: a top-level await never finished (two scripts that import each other and wait for each other to load?)':`Exited with code ${code}${tail.length?`: ${tail.at(-1).trim()}`:''}`)).slice(0,300);
      const args=process.argv.slice(2),npm=process.env.npm_lifecycle_event;
      const entry={what:`${npm?`npm run ${npm}`:`node scripts/${rel}`} (typed by hand)`,typed:true,command:scrub(`${npm?`npm run ${npm}`:`node scripts/${rel}`}${args.length?` ${args.join(' ')}`:''}`),
        lastFailedAt:now.toISOString(),error,step:scrub(['scripts/'+rel,...args].join(' ')),
        log:scrub([crash&&crash.split('\n').slice(0,12).join('\n'),...tail.slice(-40)].filter(Boolean).join('\n')).slice(-6000)||null};
      save(nextFailures(read(),{key,failed:true,entry,now}));
      process.stderr.write(`\nNoted in data/autopilot-failures.json (${key}), so the daily fix task sees this failure. A clean run of the same command takes it off.\n`);
    }catch{}
  });
}
try{watch();}catch{}
