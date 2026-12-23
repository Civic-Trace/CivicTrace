import test from 'node:test';
import assert from 'node:assert/strict';
import worker,{savedPath} from '../src/saved-worker.mjs';
const files={'/_api/profile/moore.json':'{"id":"moore"}','/_api/ticker.json':'[1]'};
const env={ASSETS:{fetch:async r=>{const p=new URL(r.url).pathname;return files[p]?new Response(files[p]):p==='/'?new Response('<html>'):new Response('no',{status:404});}}};
const get=(u,m='GET')=>worker.fetch(new Request('https://x.test'+u,{method:m}),env);
test('maps api questions to saved files, and refuses odd ids',()=>{
  assert.equal(savedPath('/api/ticker',null),'/_api/ticker.json');
  assert.equal(savedPath('/api/profile','moore'),'/_api/profile/moore.json');
  assert.equal(savedPath('/api/profile','../x'),null);assert.equal(savedPath('/api/profile',null),null);
  assert.equal(savedPath('/api/refresh',null),null);assert.equal(savedPath('/api/records','a'),null);
});
test('serves saved answers, 404s the rest, passes pages through, and is read-only',async()=>{
  const a=await get('/api/profile?id=moore');assert.equal(a.status,200);assert.deepEqual(await a.json(),{id:'moore'});
  assert.equal((await get('/api/profile?id=nobody')).status,404);
  assert.equal((await get('/api/records?job=x')).status,404);
  assert.equal((await get('/api/refresh','POST')).status,405);
  assert.equal(await (await get('/')).text(),'<html>');
});

import zlib from 'node:zlib';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {packBig} from '../scripts/pack-big-saved.mjs';
test('an answer over the file limit is stored gzipped, loses nothing, and is served plain or gzipped',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'big-'));
  const big=JSON.stringify({people:Array.from({length:2000},(_,i)=>({id:'p'+i,note:'x'.repeat(50)}))});
  fs.writeFileSync(path.join(dir,'finance-overview.json'),big);fs.writeFileSync(path.join(dir,'ticker.json'),'[1]');
  const {packed,tooBig}=packBig(dir,50000);
  assert.equal(packed.length,1);assert.deepEqual(tooBig,[]);
  assert.ok(!fs.existsSync(path.join(dir,'finance-overview.json'))&&fs.existsSync(path.join(dir,'ticker.json')));
  const gz=fs.readFileSync(path.join(dir,'finance-overview.json.gz'));
  assert.equal(zlib.gunzipSync(gz).toString(),big);
  const e={ASSETS:{fetch:async r=>{const p=new URL(r.url).pathname;return p==='/_api/finance-overview.json.gz'?new Response(gz):new Response('no',{status:404});}}};
  const plain=await worker.fetch(new Request('https://x.test/api/finance-overview'),e);
  assert.equal(plain.status,200);assert.equal(plain.headers.get('Content-Encoding'),null);assert.equal(await plain.text(),big);
  const zipped=await worker.fetch(new Request('https://x.test/api/finance-overview',{headers:{'Accept-Encoding':'gzip, br'}}),e);
  assert.equal(zipped.headers.get('Content-Encoding'),'gzip');assert.equal(zlib.gunzipSync(Buffer.from(await zipped.arrayBuffer())).toString(),big);
  const none=await worker.fetch(new Request('https://x.test/api/bills'),e);assert.equal(none.status,404);
  const hopeless=fs.mkdtempSync(path.join(os.tmpdir(),'big-'));fs.writeFileSync(path.join(hopeless,'a.json'),big);
  assert.equal(packBig(hopeless,100).tooBig.length,1,'still over the limit gzipped: reported, not hidden');
});
