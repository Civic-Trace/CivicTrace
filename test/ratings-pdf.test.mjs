import test from 'node:test';
import assert from 'node:assert/strict';
import {parseNssf,parseNetwork} from '../scripts/ratings-pdf.mjs';
import {sniff,findFileLink,stageOne,waiting} from '../scripts/ratings-pictures.mjs';

test('NSSF text: names flipped, A+* kept as A+, Incomplete skipped, at-large district is 0',()=>{
  const r=parseNssf('Murkowski, Lisa (R-AK) C\nPadilla, Alex (D-CA) F\nYoung, Don (R-AK-AL) A+*\nSmith, Pat (R-TX-05) Incomplete\n');
  const by=n=>r.rows.find(x=>x.name===n);
  assert.equal(r.rows.length,3);
  assert.equal(by('Lisa Murkowski').grade,'C');assert.equal(by('Alex Padilla').grade,'F');
  assert.equal(by('Don Young').grade,'A+');assert.equal(by('Don Young').district,0);
});
test('NETWORK text: a state heading on the same line as a name is not part of the name',()=>{
  const t=[
    '  ALASKA                                          NEBRASKA',
    '  1 2 3 4 5 6 7 8 9 10 %      1 2 3 4 5 6 7 8 9 10 %',
    '  ALASKA     Takano (D)   + + + + + + + + + +  100%',
  ].join('\n');
  const r=parseNetwork(t);
  assert.ok(r.rows.every(x=>!/[A-Z]{3,}/.test(x.name)),JSON.stringify(r.rows));
});
test('picture files: sniffed by their first bytes, and a web page is never taken for a file',()=>{
  assert.equal(sniff(new TextEncoder().encode('%PDF-1.7 ...')),'pdf');
  assert.equal(sniff(new TextEncoder().encode('<!doctype html><html>')),'page');
});
test('findFileLink resolves a relative download link against the page',()=>{
  const u=findFileLink('<a href="/download/?wpdmdl=1">x</a>',/href="([^"]*wpdmdl=\d+[^"]*)"/,'https://ex.org/a/b');
  assert.equal(u,'https://ex.org/download/?wpdmdl=1');
});
test('stageOne records a web page answer as not-a-file',async()=>{
  const fetchFn=async()=>({bytes:new TextEncoder().encode('<html>wall</html>'),url:'https://ex.org/x.pdf',status:200});
  const out=await stageOne('defenders',{url:'https://ex.org/x.pdf'},{fetchFn});
  assert.equal(out.status,'not-a-file');
  assert.equal(waiting([out]).length,0);
});
