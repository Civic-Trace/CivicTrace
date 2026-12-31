// Every script the site loads (public/*.js, including the service worker) must at least parse. A typo in one of them
// blanks a whole page, and no other test imports those files (Dec. 31, 2026: a stray quote in app.js did exactly that).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const dir=fileURLToPath(new URL('../public/',import.meta.url));
const files=readdirSync(dir).filter(f=>f.endsWith('.js'));

test('there are page scripts to check',()=>assert.ok(files.length>10));

for(const f of files){
  test(`public/${f} parses`,()=>{
    // --check on stdin, as a module: the page scripts use import/export.
    const r=spawnSync(process.execPath,['--input-type=module','--check'],{input:readFileSync(dir+f),encoding:'utf8'});
    assert.equal(r.status,0,`public/${f} has a syntax error:\n${r.stderr}`);
  });
}
