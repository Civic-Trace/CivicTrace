// npm run update (scripts/git-sync.mjs), against real temporary git repos: the two clashes from Jan. 1, 2027 (saved local changes
// that didn't fit back on top of the pulled ones), a true merge conflict, unpushed commits, no internet, another branch.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {syncWithGitHub,REBUILDABLE} from '../scripts/git-sync.mjs';

const tmp=()=>fs.mkdtempSync(path.join(os.tmpdir(),'gs-'));
const g=(cwd,...a)=>{try{return execFileSync('git',a,{cwd,stdio:'pipe'}).toString().trim();}catch(e){return `ERR ${e.stderr}`;}};
const put=(root,f,text)=>{fs.mkdirSync(path.dirname(path.join(root,f)),{recursive:true});fs.writeFileSync(path.join(root,f),text);};
const read=(root,f)=>fs.readFileSync(path.join(root,f),'utf8');
const json=o=>JSON.stringify(o,null,1)+'\n';
const noWait=()=>Promise.resolve();
const okRebuild=async(root,file)=>{const o=JSON.parse(read(root,file));o.rebuilt=true;put(root,file,json(o));return {ok:true};};
const passing=async()=>({ok:true,failed:[]});
const run=(root,o={})=>syncWithGitHub(root,{wait:noWait,rebuild:okRebuild,check:passing,...o});

// A GitHub (bare) and two computers: the Mac (mac) and another clone that plays a session pushing to GitHub (other).
function world(){
  const remote=tmp();g(remote,'init','-q','--bare','-b','main');
  const clone=()=>{const r=tmp();g(r,'init','-q','-b','main');g(r,'config','user.email','t@example.com');g(r,'config','user.name','T');g(r,'remote','add','origin',remote);return r;};
  const mac=clone();
  put(mac,'public/news.json',json({items:['a']}));put(mac,'public/conflicts.json',json({people:['a']}));
  put(mac,'data/conflict-lookups.json',json({looked:['a']}));put(mac,'data/plain.json',json({v:1}));put(mac,'scripts/x.mjs','//1\n');put(mac,'public/app.js','//1\n');
  g(mac,'add','.');g(mac,'commit','-q','-m','start');g(mac,'push','-q','-u','origin','main');
  const other=clone();g(other,'pull','-q','origin','main');g(other,'branch','-q','--set-upstream-to=origin/main','main');
  const push=(f,text,msg)=>{put(other,f,text);g(other,'add','.');g(other,'commit','-q','-m',msg);g(other,'push','-q','origin','main');};
  return {remote,mac,other,push};
}
const noMarkers=(root,f)=>assert.ok(!/^(<<<<<<<|>>>>>>>)/m.test(read(root,f)),`${f} has markers`);
const unmerged=root=>g(root,'diff','--name-only','--diff-filter=U');

test('clash 1: a pull --autostash leaves public/news.json conflicted with no merge in progress; update settles it and pushes',async()=>{
  const {remote,mac,push}=world();
  put(mac,'public/news.json',json({items:['a','mac-item']}));put(mac,'data/plain.json',json({v:2}));
  push('public/news.json',json({items:['a','session-item']}),'News from a session');
  g(mac,'pull','--no-rebase','--no-edit','--autostash');
  assert.equal(unmerged(mac),'public/news.json','this reproduces the stuck state');
  assert.ok(!fs.existsSync(path.join(mac,'.git','MERGE_HEAD')),'and no merge is in progress');
  const r=await run(mac);
  assert.equal(r.status,'ok',r.say.join('|'));
  assert.equal(unmerged(mac),'');noMarkers(mac,'public/news.json');
  assert.deepEqual(JSON.parse(read(mac,'public/news.json')),{items:['a','session-item'],rebuilt:true});
  assert.equal(JSON.parse(read(mac,'data/plain.json')).v,2,'collected data kept');
  assert.equal(g(remote,'show','main:data/plain.json'),json({v:2}).trim(),'and it went up');
  assert.equal(g(mac,'stash','list').split('\n').length,1,'the saved stash is left alone');
  assert.match(r.say.join('\n'),/old saved stash/);
});

test('clash 2: public/conflicts.json conflicted the same way, while other collected data is waiting',async()=>{
  const {remote,mac,push}=world();
  put(mac,'public/conflicts.json',json({people:['a','mac']}));put(mac,'data/conflict-lookups.json',json({looked:['a','mac-lookup']}));
  push('public/conflicts.json',json({people:['a','remote']}),'Conflicts from a session');
  g(mac,'pull','--no-rebase','--no-edit','--autostash');
  assert.equal(unmerged(mac),'public/conflicts.json');
  const r=await run(mac);
  assert.equal(r.status,'ok',r.say.join('|'));
  assert.equal(unmerged(mac),'');noMarkers(mac,'public/conflicts.json');
  assert.deepEqual(JSON.parse(read(mac,'data/conflict-lookups.json')).looked,['a','mac-lookup'],'the lookups that exist only here are kept');
  assert.ok(g(remote,'show','main:data/conflict-lookups.json').includes('mac-lookup'),'and pushed');
});

test('a stuck file that cannot be rebuilt stops and names the file, and throws nothing away',async()=>{
  const {mac,push}=world();
  put(mac,'data/conflict-lookups.json',json({looked:['mac-only']}));
  push('data/conflict-lookups.json',json({looked:['remote']}),'Lookups from a session');
  g(mac,'pull','--no-rebase','--no-edit','--autostash');
  assert.equal(unmerged(mac),'data/conflict-lookups.json');
  const before=read(mac,'data/conflict-lookups.json');
  const r=await run(mac);
  assert.equal(r.status,'stopped');assert.match(r.say.join('\n'),/data\/conflict-lookups\.json/);
  assert.equal(read(mac,'data/conflict-lookups.json'),before,'the file is untouched');
  assert.match(g(mac,'stash','show','-p','stash@{0}'),/mac-only/,'and the local version is still in the stash');
});

test('a true merge conflict: news.json changed on both sides is settled; a lookup file changed on both sides stops and is undone',async()=>{
  let w=world();
  put(w.mac,'public/news.json',json({items:['a','mac']}));g(w.mac,'add','.');g(w.mac,'commit','-q','-m','mac news');
  w.push('public/news.json',json({items:['a','remote']}),'remote news');
  let r=await run(w.mac);
  assert.equal(r.status,'ok',r.say.join('|'));noMarkers(w.mac,'public/news.json');
  assert.equal(JSON.parse(read(w.mac,'public/news.json')).items[1],'remote');
  assert.equal(g(w.mac,'status','--porcelain'),'');
  assert.equal(g(w.remote,'rev-parse','main'),g(w.mac,'rev-parse','HEAD'),'pushed');

  w=world();
  put(w.mac,'data/conflict-lookups.json',json({looked:['mac']}));
  w.push('data/conflict-lookups.json',json({looked:['remote']}),'remote lookups');
  r=await run(w.mac);
  assert.equal(r.status,'stopped');assert.match(r.say.join('\n'),/data\/conflict-lookups\.json/);
  assert.ok(!fs.existsSync(path.join(w.mac,'.git','MERGE_HEAD')),'the merge was undone');
  assert.equal(JSON.parse(read(w.mac,'data/conflict-lookups.json')).looked[0],'mac','my data is intact');
  assert.equal(g(w.mac,'log','-1','--format=%s'),`Data update ${new Date().toISOString().slice(0,10)}`,'and saved in a commit');
});

test('unpushed commits go up, and collected files in data/ and public/ are committed; other edited files are not',async()=>{
  const {remote,mac}=world();
  put(mac,'scripts/x.mjs','//2\n');g(mac,'add','.');g(mac,'commit','-q','-m','a code commit not pushed');
  put(mac,'data/new-file.json',json({n:1}));put(mac,'scripts/x.mjs','//3 uncommitted edit\n');put(mac,'notes.txt','not data');
  const r=await run(mac);
  assert.equal(r.status,'ok',r.say.join('|'));
  assert.equal(g(remote,'show','main:scripts/x.mjs'),'//2');
  assert.ok(g(remote,'show','main:data/new-file.json').includes('"n"'));
  assert.equal(read(mac,'scripts/x.mjs'),'//3 uncommitted edit\n','a hand edit is left as it was');
  assert.match(g(mac,'status','--porcelain'),/notes\.txt/);
  assert.equal(r.pushed,2);
});

test('no internet: the data is saved in a commit and nothing is lost',async()=>{
  const {mac}=world();
  g(mac,'remote','set-url','origin','https://github.invalid/x/y.git');
  put(mac,'data/plain.json',json({v:9}));
  const r=await run(mac);
  assert.equal(r.status,'offline',r.say.join('|'));
  assert.equal(g(mac,'status','--porcelain'),'');
  assert.match(g(mac,'log','-1','--format=%s'),/^Data update/);
});

test('a branch other than main: nothing is touched',async()=>{
  const {mac}=world();g(mac,'checkout','-q','-b','feature');put(mac,'data/plain.json',json({v:5}));
  const r=await run(mac);
  assert.equal(r.status,'stopped');assert.match(r.say.join('\n'),/"feature"/);
  assert.match(g(mac,'status','--porcelain'),/M data\/plain\.json/);
  assert.equal(g(mac,'log','--oneline').split('\n').length,1);
});

test('a generated file that still holds conflict markers (committed by an earlier bad add) is replaced, and any other file stops',async()=>{
  let w=world();
  put(w.mac,'public/news.json','<<<<<<< HEAD\n{}\n=======\n{"x":1}\n>>>>>>> abc\n');
  let r=await run(w.mac);assert.equal(r.status,'ok',r.say.join('|'));noMarkers(w.mac,'public/news.json');JSON.parse(read(w.mac,'public/news.json'));
  w=world();put(w.mac,'data/plain.json','<<<<<<< HEAD\n{}\n=======\n{"x":1}\n>>>>>>> abc\n');
  r=await run(w.mac);assert.equal(r.status,'stopped');assert.match(r.say.join('\n'),/data\/plain\.json/);
  assert.equal(g(w.mac,'log','--oneline').split('\n').length,1,'no commit was made');
});

test('what it says about restarting: scripts/src changes need a restart, public/data changes a refresh, nothing a shrug',async()=>{
  let w=world();w.push('scripts/x.mjs','//new\n','code');
  assert.equal((await run(w.mac)).action,'restart');
  w=world();w.push('public/app.js','//new\n','page');
  assert.equal((await run(w.mac)).action,'refresh');
  w=world();
  const r=await run(w.mac);assert.equal(r.action,'none');assert.equal(r.status,'ok');
});

test('a second run while one is going waits instead of colliding; a dead run\'s lock is ignored',async()=>{
  const {mac}=world();
  const lock=path.join(mac,'.git','civictrace-sync.lock');
  fs.writeFileSync(lock,String(process.pid));
  assert.equal((await run(mac)).status,'busy');
  fs.writeFileSync(lock,'999999');
  assert.equal((await run(mac)).status,'ok');
  assert.ok(!fs.existsSync(lock),'the lock is released');
});

test('only files rebuilt from other files may be settled by taking GitHub\'s copy',()=>{
  assert.deepEqual(Object.keys(REBUILDABLE).sort(),['public/conflicts.json','public/news.json']);
  const pkg=JSON.parse(fs.readFileSync(new URL('../package.json',import.meta.url),'utf8'));
  for(const s of Object.values(REBUILDABLE))assert.ok(pkg.scripts[s],`npm run ${s} exists`);
  assert.match(pkg.scripts.update,/scripts\/update\.mjs$/);
});

test('tests run before anything goes to main: a failure sends the data to its own branch, leaves main alone, and keeps everything here',async()=>{
  const {remote,mac}=world();
  const mainBefore=g(remote,'rev-parse','main');
  put(mac,'data/plain.json',json({v:77}));
  const failing=async()=>({ok:false,failed:['some test','another test']});
  let r=await run(mac,{check:failing});
  assert.equal(r.status,'held',r.say.join('|'));
  assert.match(r.say.join('\n'),/some test; another test/);
  assert.equal(g(remote,'rev-parse','main'),mainBefore,'main is untouched');
  assert.equal(g(remote,'show',`${r.branch}:data/plain.json`),json({v:77}).trim(),'the data is on its own branch');
  assert.equal(g(mac,'status','--porcelain'),'','nothing left half done here');
  assert.equal(JSON.parse(read(mac,'data/plain.json')).v,77);
  // Next run, once the tests pass (a fix reached main): the same data goes to main.
  r=await run(mac);
  assert.equal(r.status,'ok',r.say.join('|'));
  assert.ok(g(remote,'show','main:data/plain.json').includes('77'));
  // The checks are not run when there is nothing to push
  let called=0;r=await run(mac,{check:async()=>{called++;return {ok:true};}});assert.equal(called,0);
});
