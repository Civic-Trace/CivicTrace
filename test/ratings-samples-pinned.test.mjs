import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {FRESH_SAMPLES,SAVED} from '../scripts/scrub-keys.mjs';

const read=f=>fs.readFileSync(new URL(`../${f}`,import.meta.url),'utf8');

// On Jan. 2, 2027 the monthly probe overwrote the pages the reader tests pin (ProgressivePunch cut at 150 KB, Heritage's
// Collins 31 to 26) and four tests on main failed. The probe and the browser write to their own folder now.
test('the probe and the browser never write into the folder the reader tests read',()=>{
  assert.equal(FRESH_SAMPLES,'data/ratings-fresh/');
  assert.ok(SAVED.includes('data/ratings-fresh'),'the key scrub covers the fresh pages');
  for(const f of ['scripts/ratings-probe.mjs','scripts/ratings-browse.mjs']){
    const code=read(f).split('\n').filter(l=>!/^\s*\/\//.test(l)).join('\n');
    assert.match(code,/FRESH_SAMPLES/,`${f} saves into FRESH_SAMPLES`);
    assert.doesNotMatch(code,/ratings-samples/,`${f} doesn't name the pinned folder`);
  }
});

test('every page a reader test reads is saved in the pinned folder',()=>{
  const tests=fs.readdirSync(new URL('./',import.meta.url)).filter(f=>f.endsWith('.test.mjs'));
  const wanted=new Set();
  for(const t of tests)for(const m of read(`test/${t}`).matchAll(/sample\(\s*['"`]([\w.-]+\.(?:html|json|txt))['"`]/g))wanted.add(m[1]);
  assert.ok(wanted.size>=10,`${wanted.size} pages named`);
  for(const f of wanted)assert.ok(fs.existsSync(new URL(`../data/ratings-samples/${f}`,import.meta.url)),f);
});
