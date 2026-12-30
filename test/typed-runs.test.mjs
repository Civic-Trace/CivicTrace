// A command typed by hand that fails is written to data/autopilot-failures.json (scripts/watch-typed-runs.mjs), where the
// daily "fix failing Mac jobs" task reads it. Each case starts a real node process on a script in a temporary folder:
// no job runs, and nothing touches the network.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {nextFailures,entryKey} from '../scripts/watch-typed-runs.mjs';

const WATCH=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..','scripts','watch-typed-runs.mjs');
const REPO=path.resolve(path.dirname(WATCH),'..');
const FILE=root=>path.join(root,'data','autopilot-failures.json');
const jobs=root=>{try{return JSON.parse(fs.readFileSync(FILE(root),'utf8')).jobs;}catch{return null;}};
const make=files=>{const root=fs.mkdtempSync(path.join(os.tmpdir(),'typed-'));fs.mkdirSync(path.join(root,'scripts'));for(const [f,s] of Object.entries(files))fs.writeFileSync(path.join(root,'scripts',f),s);return root;};
const run=(root,script,args=[],env={})=>spawnSync(process.execPath,['--import',WATCH,path.join(root,'scripts',script),...args],{cwd:root,encoding:'utf8',env:{...process.env,CIVICTRACE_WATCH_ROOT:root,npm_lifecycle_event:'demo:run',...env}});

test('a crash is written with its error, the command and the step, and a clean run takes it off', ()=>{
  const root=make({'boom.mjs':"console.log('Reading…');\nthrow new TypeError('fetch failed');\n"});
  const r=run(root,'boom.mjs',['--all']);
  assert.notEqual(r.status,0);assert.match(r.stderr,/Noted in data\/autopilot-failures\.json/);
  const e=jobs(root)['typed:boom'];
  assert.equal(e.typed,true);assert.equal(e.failures,1);assert.equal(e.error,'TypeError: fetch failed');
  assert.equal(e.command,'npm run demo:run --all');assert.equal(e.step,'scripts/boom.mjs --all');assert.match(e.what,/npm run demo:run \(typed by hand\)/);
  assert.match(e.log,/Reading…/);assert.ok(e.since&&e.lastFailedAt);
  assert.equal(run(root,'boom.mjs').status!==0,true);assert.equal(jobs(root)['typed:boom'].failures,2,'a second failure counts');
  fs.writeFileSync(path.join(root,'scripts','boom.mjs'),"console.log('fine');\n");
  assert.equal(run(root,'boom.mjs').status,0);assert.deepEqual(jobs(root),{},'cleared by a clean run');
});

test('the Dec. 29 crash (an unsettled top-level await, exit code 13) is written with its meaning', ()=>{
  const root=make({'a.mjs':"if(process.argv[1]){const m=await import('./b.mjs');console.log(m);}\n",'b.mjs':"import './a.mjs';\nexport const x=1;\n"});
  assert.equal(run(root,'a.mjs').status,13);
  assert.match(jobs(root)['typed:a'].error,/Exited with code 13: a top-level await never finished/);
});

test('a script that prints a message and exits 1 is written with the message', ()=>{
  const root=make({'need.mjs':"console.log('FEC_API_KEY is needed (in .dev.vars).');process.exit(1);\n"});
  run(root,'need.mjs');assert.equal(jobs(root)['typed:need'].error,'FEC_API_KEY is needed (in .dev.vars).');
});

test('Ctrl+C and kills are not failures, and neither is a script outside scripts/', ()=>{
  const root=make({'stop.mjs':"process.exit(130);\n"});
  run(root,'stop.mjs');assert.equal(jobs(root),null,'exit 130 (Ctrl+C) writes nothing');
  fs.writeFileSync(path.join(root,'elsewhere.mjs'),"throw new Error('x');\n");
  spawnSync(process.execPath,['--import',WATCH,path.join(root,'elsewhere.mjs')],{cwd:root,env:{...process.env,CIVICTRACE_WATCH_ROOT:root}});
  assert.equal(jobs(root),null,'only files in scripts/ are watched');
  fs.mkdirSync(path.join(root,'data'));
  fs.writeFileSync(FILE(root),JSON.stringify({note:'n',jobs:{'typed:stop':{typed:true,lastFailedAt:new Date().toISOString(),failures:1}}}));
  run(root,'stop.mjs');assert.equal(jobs(root)['typed:stop'].failures,1,'a Ctrl+C does not clear an earlier failure either');
});

test('keys, tokens and the user name never reach the file', ()=>{
  const root=make({'leak.mjs':"console.error('Error: request https://api.example.gov/x?api_key=abcdef123456&y=1 refused with Bearer tok.en-123456 from /Users/maktrnka/Documents/GitHub/CivicTrace and key SECRETVALUE99');process.exit(1);\n"});
  run(root,'leak.mjs',[],{FEC_API_KEY:'SECRETVALUE99'});
  const text=fs.readFileSync(FILE(root),'utf8');
  for(const bad of ['abcdef123456','tok.en-123456','SECRETVALUE99','maktrnka'])assert.ok(!text.includes(bad),`${bad} must not be saved`);
  assert.match(text,/\[hidden\]/);
});

test('autopilot jobs and typed entries share the file: each is left alone by the other', async()=>{
  const {writeFailures}=await import('../scripts/autopilot.mjs');
  const root=make({});fs.mkdirSync(path.join(root,'data'));
  fs.writeFileSync(FILE(root),JSON.stringify({note:'n',jobs:{'typed:boom':{what:'npm run x (typed by hand)',typed:true,failures:1,lastFailedAt:'2026-12-30T00:00:00.000Z'}}}));
  writeFailures(root,{attendance:{failures:2,failedAt:'2026-12-30T01:00:00.000Z',since:'2026-12-29T01:00:00.000Z',error:'boom'}},{});
  assert.deepEqual(Object.keys(jobs(root)).sort(),['attendance','typed:boom'],'the autopilot rewrite keeps the typed entry');
  writeFailures(root,{},{});assert.deepEqual(Object.keys(jobs(root)),['typed:boom'],'and the typed entry stays when every autopilot job works');
});

test('an entry that did not fail again for 14 days drops off; a clean run for a script with no entry writes nothing', ()=>{
  const old={note:'n',jobs:{'typed:old':{typed:true,lastFailedAt:'2026-12-01T00:00:00.000Z',failures:1},attendance:{failures:1,lastFailedAt:'2026-12-01T00:00:00.000Z'}}};
  const next=nextFailures(old,{key:'typed:new',failed:true,entry:{typed:true,lastFailedAt:'2026-12-30T00:00:00.000Z'},now:new Date('2026-12-30T00:00:00Z')});
  assert.deepEqual(Object.keys(next.jobs).sort(),['attendance','typed:new'],'the old typed one goes, the autopilot job stays');
  assert.equal(nextFailures({note:'n',jobs:{}},{key:'typed:x',failed:false}),null);
  assert.equal(entryKey('/a/b/campaign-period-pacs.mjs'),'typed:campaign-period-pacs');
});

test('every package.json script that runs a file in scripts/ loads the watcher, so a new one can\'t be missed', ()=>{
  const pkg=JSON.parse(fs.readFileSync(path.join(REPO,'package.json'),'utf8')),missing=[];
  for(const [name,cmd] of Object.entries(pkg.scripts))if(/^node\b.*\bscripts\/[\w.\/-]+\.mjs/.test(cmd)&&!/--import \.\/scripts\/watch-typed-runs\.mjs/.test(cmd)&&!name.startsWith('test'))missing.push(name);
  assert.deepEqual(missing,[],`add "--import ./scripts/watch-typed-runs.mjs" after "node" in: ${missing.join(', ')}`);
});
