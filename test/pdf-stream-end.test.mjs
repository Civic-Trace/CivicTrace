// A compressed PDF stream whose last byte is itself 10 or 13 (a line ending's value) must still be read: cutting every
// line-ending byte off the end cut into the data and lost the page. Found Jan. 2, 2027 on Lucy McBath's 3,013-trade report:
// 2 of its 334 pages (18 trades) came out empty.
import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import {pdfText} from '../src/pdf.mjs';
import {housePtrTrades} from '../src/feeds.mjs';

// A one-page PDF whose content stream (compressed) is followed by `eol` before "endstream".
function pdfWith(content,eol,lengthInDict=true){
  const z=zlib.deflateSync(Buffer.from(content,'latin1'));
  const head=Buffer.from(`%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n3 0 obj << /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >> endobj\n4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n5 0 obj << /Filter /FlateDecode ${lengthInDict?`/Length ${z.length}`:'/Length 6 0 R'} >>\nstream\n`,'latin1');
  return {bytes:new Uint8Array(Buffer.concat([head,z,Buffer.from(`${eol}endstream endobj\ntrailer << /Root 1 0 R >>\n%%EOF`,'latin1')])),last:z.at(-1)};
}
// Vary a comment until the compressed stream's last byte is the wanted one.
function findContent(lastByte){
  for(let i=0;i<20000;i++){
    const c=`BT /F1 10 Tf 1 0 0 1 10 700 Tm (P 03/14/2022 03/31/2022 $1,001 - $15,000) Tj ET\n% ${'x'.repeat(i%251)}${i}`;
    if(zlib.deflateSync(Buffer.from(c,'latin1')).at(-1)===lastByte)return c;
  }
  throw new Error('no content found');
}
for(const [name,byte] of [['LF',10],['CR',13]])
  for(const eol of ['\n','\r\n'])
    for(const len of [true,false])
      test(`a stream ending in ${name} data is read (${JSON.stringify(eol)} before endstream, length ${len?'written':'indirect'})`,async()=>{
        const {bytes,last}=pdfWith(findContent(byte),eol,len);
        assert.equal(last,byte);
        const text=await pdfText(bytes);
        assert.match(text,/03\/14\/2022 03\/31\/2022/);
        assert.equal(housePtrTrades(text).length,1);
      });
