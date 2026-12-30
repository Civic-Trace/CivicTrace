import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pacNoteKind} from '../public/pac-note.js';

test('the PAC note: transfers version (Scalise), party version (Fleischmann), and neither for an ordinary campaign',()=>{
  assert.equal(pacNoteKind({receipts:11350268.21,transfers:9137330.72,pac:222500,party:0}),'transfers');
  assert.equal(pacNoteKind({receipts:2807691.02,transfers:0,pac:193750,party:638250}),'party');
  assert.equal(pacNoteKind({receipts:1000000,transfers:50000,pac:300000,party:9000}),null,'small transfers: no note');
  assert.equal(pacNoteKind({receipts:300000,transfers:90000,pac:10000,party:0}),null,'under $100,000: no note');
  assert.equal(pacNoteKind({receipts:2000000,transfers:0,pac:700000,party:300000}),null,'party money below the PAC line: no note');
  assert.equal(pacNoteKind({missing:true,receipts:null}),null);
});
test('it is shown from the funding panel, and changes no number',()=>{
  const app=fs.readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/\$\{pacNote\(s\)\}/);assert.match(app,/PAC money may be incomplete/);
});
