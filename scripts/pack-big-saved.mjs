// Cloudflare takes up to 25 MiB per file. A saved answer over the limit (finance-overview.json passed it on Dec. 23, 2026)
// is stored gzipped as <name>.json.gz instead, with nothing left out; src/saved-worker.mjs unpacks it when asked.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
export const LIMIT=25*1024*1024;
// Walks dir; returns {packed:[files turned into .gz], tooBig:[files still over the limit]}.
export function packBig(dir,limit=LIMIT){
  const packed=[],tooBig=[];
  (function walk(d){for(const e of fs.readdirSync(d,{withFileTypes:true})){
    const p=path.join(d,e.name);
    if(e.isDirectory()){walk(p);continue;}
    if(fs.statSync(p).size<=limit)continue;
    if(p.endsWith('.json')){
      const gz=zlib.gzipSync(fs.readFileSync(p),{level:9});
      if(gz.length<=limit){fs.writeFileSync(p+'.gz',gz);fs.rmSync(p);packed.push(p);continue;}
    }
    tooBig.push(p);
  }})(dir);
  return {packed,tooBig};
}
