import test from 'node:test';
import assert from 'node:assert/strict';
import {viewsOf,inferOne,inferAll,leaveOneBillOut} from '../scripts/infer-positions.mjs';

const vote=(id,codes,measureKey=id)=>({id,measureKey,codes,short:id});
const research=pos=>({votes:[vote('a',[{issue:'labor',yea:'A'}]),vote('b',[{issue:'labor',yea:'A'}]),vote('pkg',[{issue:'labor',yea:'A'},{issue:'taxes',yea:'B'}]),vote('mix',[{issue:'labor',yea:'A'},{issue:'taxes',yea:'A'}]),vote('c',[{issue:'labor',yea:'B'}])],hvotes:[],
  groupPos:[{key:'g',org:'G',positions:pos}]});

test('a group is inferred to want the same side of an issue on another bill', () => {
  const r=research([{voteId:'a',wanted:'Nay'}]);
  const got=inferAll(r,{k:1});
  assert.deepEqual(got.filter(x=>x.voteId==='b').map(x=>x.wanted),['Nay']);
  assert.deepEqual(got.filter(x=>x.voteId==='c').map(x=>x.wanted),['Yea']); // the coded side flips with the vote
});
test('a stated position always wins and is never replaced', () => {
  const r=research([{voteId:'a',wanted:'Nay'},{voteId:'b',wanted:'Yea'}]);
  assert.equal(inferAll(r,{k:1}).some(x=>x.voteId==='a'||x.voteId==='b'),false);
});
test('a package (several issue codes) is never evidence, and an uncovered or mixed bill stays unknown', () => {
  const r=research([{voteId:'pkg',wanted:'Yea'}]);
  assert.equal(inferAll(r,{k:1}).length,0);
  const {stated}={stated:[{g:'g',v:r.votes[0],w:'Nay'}]};
  const view=viewsOf(stated,'g',{k:1});
  assert.equal(inferOne(r.votes[2],view).want,null);              // taxes not covered
  assert.equal(inferOne(r.votes[3],view).want,null);
});
test('two bills that disagree give no view', () => {
  const r=research([{voteId:'a',wanted:'Nay'},{voteId:'b',wanted:'Yea'}]);
  assert.deepEqual(viewsOf([{g:'g',v:r.votes[0],w:'Nay'},{g:'g',v:r.votes[1],w:'Yea'}],'g',{k:1}),{});
});
test('leave-one-bill-out recovers each hidden position when the group is consistent', () => {
  const r=research([{voteId:'a',wanted:'Nay'},{voteId:'b',wanted:'Nay'},{voteId:'c',wanted:'Yea'}]);
  const {per}=leaveOneBillOut(r,{k:1});
  assert.equal(per.g.stated,3);assert.equal(per.g.inferred,3);assert.equal(per.g.right,3);assert.deepEqual(per.g.wrong,[]);
});
