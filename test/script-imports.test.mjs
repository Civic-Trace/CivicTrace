// Scripts that can't start are found without running any of them (scripts/check-script-imports.mjs).
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {scanScripts,parseModule} from '../scripts/check-script-imports.mjs';

const tree=files=>{const root=fs.mkdtempSync(path.join(os.tmpdir(),'imports-'));for(const [f,s] of Object.entries(files)){fs.mkdirSync(path.dirname(path.join(root,f)),{recursive:true});fs.writeFileSync(path.join(root,f),s);}return root;};

test('every script in this repo can find what it imports and none waits on itself', async()=>{
  const problems=await scanScripts();
  assert.deepEqual(problems,[],problems.map(p=>`${p.file}${p.line?':'+p.line:''}: ${p.problem}`).join('\n'));
});

test('the Dec. 29 failure: a top-level await that imports a file which imports it back is found', async()=>{
  const root=tree({
    'scripts/a.mjs':"import fs from 'node:fs';\nif(process.argv[1]){\n  const {x}=await import('./b.mjs');\n  console.log(x);\n}\nexport const withIt=v=>v;\n",
    'scripts/b.mjs':"import {withIt} from './a.mjs';\nexport const x=withIt(1);\n"});
  const p=await scanScripts(root);
  assert.equal(p.length,1);
  assert.equal(p[0].file,path.join('scripts','a.mjs'));assert.equal(p[0].line,3);assert.match(p[0].problem,/unsettled top-level await/);
});

test('the same import() inside a function, or with no way back, is not a loop', async()=>{
  const root=tree({
    'scripts/a.mjs':"export async function later(){const {x}=await import('./b.mjs');return x;}\n",
    'scripts/b.mjs':"import {later} from './a.mjs';\nexport const x=later;\n",
    'scripts/c.mjs':"const {x}=await import('./d.mjs');\nconsole.log(x);\n",
    'scripts/d.mjs':"export const x=1;\n"});
  assert.deepEqual(await scanScripts(root),[]);
});

test('an import of a missing file, a missing name or a missing default is found', async()=>{
  const root=tree({
    'scripts/a.mjs':"import {nope} from './b.mjs';\nimport b from './b.mjs';\nimport './gone.mjs';\nimport {fine,alsoFine,third} from './b.mjs';\n",
    'scripts/b.mjs':"export const fine=1, alsoFine=2;\nexport function third(){}\n"});
  const p=(await scanScripts(root)).map(x=>x.problem);
  assert.equal(p.length,3);
  assert.ok(p.some(x=>/\{nope\}/.test(x)));assert.ok(p.some(x=>/default/.test(x)));assert.ok(p.some(x=>/gone\.mjs/.test(x)));
});

test('exports are read in each form the scripts use, and commented-out imports are ignored', ()=>{
  const m=parseModule("// import {zzz} from './nowhere.mjs';\nexport const A=1,B=2;\nexport async function f(){}\nexport {g as h,k};\nexport default 1;\n");
  assert.deepEqual([...m.exports].sort(),['A','B','f','h','k']);assert.equal(m.hasDefault,true);assert.equal(m.imports.length,0);
});
