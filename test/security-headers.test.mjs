import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const headers=fs.readFileSync('public/_headers','utf8');
const csp=headers.match(/Content-Security-Policy: (.*)/)?.[1]||'';
test('the site sends a content security policy that allows only its own scripts and blocks framing',()=>{
  assert.match(csp,/default-src 'self'/);
  assert.match(csp,/script-src 'self'(;|$)/,'scripts must be same-site only, no unsafe-inline');
  assert.match(csp,/frame-ancestors 'none'/);
  assert.match(csp,/object-src 'none'/);
  assert.match(headers,/X-Content-Type-Options: nosniff/);
  assert.match(headers,/Referrer-Policy: /);
});
test('no page or script uses an inline script or an inline event attribute, which the policy would block',()=>{
  const files=['public/index.html',...fs.readdirSync('public').filter(f=>f.endsWith('.js')).map(f=>'public/'+f)];
  for(const f of files){
    const s=fs.readFileSync(f,'utf8');
    assert.doesNotMatch(s,/<script(?![^>]*\bsrc=)[^>]*>/,`${f} has an inline <script>`);
    assert.doesNotMatch(s,/<[a-z][^>]*\son(error|load|click|change|input|submit)=["']/i,`${f} has an inline event attribute`);
  }
});
test('robots.txt keeps search engines out of the data endpoints',()=>{
  const r=fs.readFileSync('public/robots.txt','utf8');
  assert.match(r,/Disallow: \/api\//);
});
