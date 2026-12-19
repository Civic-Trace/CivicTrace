// Scorecards published as PDFs that the monthly reader can't open: the PDF's text is laid out in columns and uses fonts that
// src/pdf.mjs can't map. `pdftotext -layout` (poppler; `brew install poppler` on a Mac) reads them, and the two parsers below turn
// that text into rows. Nothing here guesses: a row that can't be read in full (no grade, no percent, not voting) is left out and
// counted, never filled in. The rows go to .local/ratings-pulled/<group>.json (source "pdf") for scripts/ratings-import.mjs.
//   npm run ratings:pictures            saves the files, then reads these two (NSSF, NETWORK) when pdftotext is installed
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {stateCode,STATES} from './collect-ratings.mjs';
const run=promisify(execFile);
export async function layoutText(file){
  try{const {stdout}=await run('pdftotext',['-layout',file,'-'],{maxBuffer:64e6});return stdout;}catch{return null;}
}
// "Cortez Masto, Catherine" -> "Catherine Cortez Masto"
const flip=n=>{const m=/^(.+?),\s+(.+)$/.exec(n.trim());return m?`${m[2].trim()} ${m[1].trim()}`:n.trim();};

// ---------- NSSF: "2026 Congressional Report Card", Senate (Last, First (R-ST) grade) and House (… (R-ST-12) grade) ----------
// An asterisk after A+ marks the Dean's List (a perfect record): the grade is still A+. "Incomplete" (sworn in late) is no grade.
const NSSF=/(?:^|\s{2,})([\p{Lu}][\p{L}'’.\- “”"]*?,\s+[\p{L}'’.\- “”"]+?)\s+\(([DRI])-([A-Z]{2})(?:-(\d{1,2}|AL))?\)\s+(A\+?\*?|A-|B[+-]?|C[+-]?|D[+-]?|F|Incomplete)(?=\s|$)/gmu;
export function parseNssf(text,{year='2026'}={}){
  const rows=[];let incomplete=0;
  for(const m of String(text||'').matchAll(NSSF)){
    const [,name,party,st,dist,g]=m;
    if(g==='Incomplete'){incomplete++;continue;}
    const house=dist!=null;
    rows.push({name:flip(name),state:st,chamber:house?'H':'S',...(house?{district:dist==='AL'?0:Number(dist)}:{}),party,grade:g.replace('*',''),year});
  }
  return {rows,skipped:incomplete,note:incomplete?`${incomplete} members the group marks "Incomplete" have no grade and are left out`:''};
}

// ---------- NETWORK: "2025 Congressional Voting Record", state headings, rows "Last (P) – + … NN%", two columns a page ----------
// The percent is the share of its scored votes the member voted NETWORK's way. A row with "NV" (did not vote), or whose percent
// the layout lost, has no rating and is left out. Last names only unless the page gives "Last, First" for two members of a state.
const STATE_NAMES=Object.fromEntries(Object.values(STATES).map(n=>[n.toUpperCase(),stateCode(n)]));
export function parseNetwork(text,{year='2025'}={}){
  const rows=[];let unread=0;
  const cols=[null,null];let bound=Infinity,chamber='S';
  const NAME=/([\p{Lu}](?:[\p{L}'’.\-]| (?! ))*?(?:, [\p{L}.'’]+(?: [\p{L}.'’]+)*?)?) \(([DRI])\)/gu;
  const HEAD=new RegExp(`(?:^|\\s)(${Object.keys(STATE_NAMES).map(s=>s.replace(/ /g,'\\s')).join('|')})(?:\\s+\\(CONT\\.\\))?(?=\\s{2,}|\\s*$)`,'g');
  for(const line of String(text||'').split('\n')){
    // The table's header line "1 2 3 … %" says Senate (7 votes) or House (10), and where the second column starts.
    const hs=[...line.matchAll(/\b1\s+2\s+3\s+4\s+5\s+6\s+7(?:\s+8\s+9\s+10)?\s+%/g)];
    if(hs.length){chamber=/10\s+%/.test(hs[0][0])?'H':'S';bound=hs.length>1?(hs[0].index+hs[1].index)/2:Infinity;continue;}
    const toks=[];
    for(const m of line.matchAll(HEAD)){const st=STATE_NAMES[m[1].replace(/\s+/g,' ')];toks.push({x:m.index+m[0].indexOf(m[1]),kind:'state',st:st||'--'});}
    for(const m of line.matchAll(NAME))toks.push({x:m.index+m[0].indexOf(m[1].trim()[0]),kind:'row',m});
    toks.sort((a,b)=>a.x-b.x);
    toks.forEach((t,i)=>{
      const c=t.x<bound?0:1;
      if(t.kind==='state'){cols[c]=t.st;return;}
      const end=i+1<toks.length?toks[i+1].x:line.length,seg=line.slice(t.x,end);
      const [,name,party]=t.m;
      const pct=/(\d{1,3})%/.exec(seg);
      if(!pct||!cols[c]||cols[c]==='--'){if(!/\bNV\b/.test(seg))unread++;return;}
      const v=Number(pct[1]);if(v>100){unread++;return;}
      rows.push({name:flip(name),...(name.includes(',')?{}:{lastOnly:true}),state:cols[c],chamber,party,score:v,year});
    });
  }
  return {rows,skipped:unread,note:unread?`${unread} rows had no percent in the text and are left out`:''};
}
export const PDF_READERS={
  nssf:{parse:parseNssf,year:'2026',source:'https://www.nssf.org/government-relations/report-card/'},
  network:{parse:parseNetwork,year:'2025',source:'https://networklobby.org/news/11526-voting-record/'},
};
