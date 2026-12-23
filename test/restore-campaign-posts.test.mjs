import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {addBackPosts} from '../scripts/restore-campaign-posts.mjs';
import {mergePosts} from '../scripts/collect-campaign-text.mjs';

const post=(n,d='2026-09-01')=>({date:d,source:'bluesky',url:`https://bsky.app/p/${n}`,text:`post ${n}`});

test('posts are merged by link and none is dropped',()=>{
  const m=mergePosts([post(1,'2026-09-02'),post(2,'2026-09-01')],[post(2,'2026-09-01'),post(3,'2026-10-01')]);
  assert.deepEqual(m.map(p=>p.url.slice(-1)),['2','1','3']);
  assert.deepEqual(mergePosts([post(1)],[]).length,1,'an empty database leaves the saved posts');
  assert.deepEqual(mergePosts(undefined,undefined),[]);
});

test('addBackPosts puts back only missing posts of the same year and leaves the rest alone',()=>{
  const file={person:'x',built:'now',campaigns:[{year:2026,posts:[post(1)],pages:[{text:'kept'}]},{year:2024,pages:[]}]};
  const old={campaigns:[{year:2026,posts:[post(1),post(2)]},{year:2024,posts:[post(3)]},{year:2020,posts:[post(4)]}]};
  const {added,orphans}=addBackPosts(file,[old]);
  assert.equal(added,2);assert.equal(orphans,1,'2020 has no campaign now');
  assert.deepEqual(file.campaigns[0].posts.map(p=>p.url.slice(-1)),['1','2']);
  assert.deepEqual(file.campaigns[1].posts.map(p=>p.url.slice(-1)),['3']);
  assert.deepEqual(file.campaigns[0].pages,[{text:'kept'}],'pages untouched');
  assert.equal(addBackPosts(file,[old]).added,0,'a second run adds nothing');
});

test('the restore script works on a folder with uncommitted changes and keeps them',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'restore-'));
  const git=(...a)=>execFileSync('git',['-c','user.email=t@t','-c','user.name=t',...a],{cwd:dir});
  git('init','-q');fs.mkdirSync(path.join(dir,'data/campaign-text'),{recursive:true});
  const f=path.join(dir,'data/campaign-text/ager.json'),w=o=>fs.writeFileSync(f,JSON.stringify(o,null,1)+'\n');
  w({person:'ager',built:'d1',campaigns:[{year:2026,posts:[post(1),post(2)],pages:[{text:'a'}]}]});git('add','.');git('commit','-qm','one');
  w({person:'ager',built:'d2',campaigns:[{year:2026,posts:[],pages:[{text:'a'}]}]});git('add','.');git('commit','-qm','two, posts lost');
  // an uncommitted change on top, as on a computer in the middle of a run
  w({person:'ager',built:'d3',campaigns:[{year:2026,posts:[post(9)],pages:[{text:'a'},{text:'new page'}]}]});
  const script=new URL('../scripts/restore-campaign-posts.mjs',import.meta.url).pathname;
  const run=(...a)=>execFileSync('node',['--no-warnings',script,...a],{cwd:dir,env:{...process.env,RESTORE_ROOT:dir}}).toString();
  assert.match(run('--dry-run'),/2 posts would come back/);
  assert.equal(JSON.parse(fs.readFileSync(f,'utf8')).campaigns[0].posts.length,1,'a dry run changes nothing');
  run();
  const after=JSON.parse(fs.readFileSync(f,'utf8'));
  assert.equal(after.built,'d3','the uncommitted change is kept');
  assert.equal(after.campaigns[0].pages.length,2,'the uncommitted page is kept');
  assert.deepEqual(after.campaigns[0].posts.map(p=>p.url.slice(-1)).sort(),['1','2','9']);
  assert.match(run(),/0 posts put back/);
});
