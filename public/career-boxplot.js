// The box plot above the Top Recipients ranking (Dec. 24, 2026, approved from the mockup): one horizontal row for Democrats and one
// for Republicans, each member a dot, on one dollar scale. Everyone whose record was read counts, including members who took nothing
// (they sit in a "None" box at the left, since zero can't be on a log scale, and they pull the middle down). An independent counts with
// the party they caucus with, as on the Parties page. Dollars are on a log scale ($100 up to the next power of ten above the biggest
// total). A dot takes the color of the ranking section its member is in. Box = middle half, white line = median, whiskers = furthest
// member within 1.5 box-lengths, bigger dots with a white edge = outliers, dotted line = median of both parties together.
import {boxStats} from './parties.js';
import {clubOf,CLUB_KEYS,CLUB_LABEL} from './career.js';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const bpShort=n=>n>=1e6?`$${(n/1e6).toFixed(2)}M`:n>=1e3?`$${Math.round(n/1e3)}K`:`$${Math.round(n)}`;
// Which side of the plot a member is on: Democrats (and independents who caucus with them) or Republicans; null for anyone else.
export const bpSide=party=>party==='R'?'R':party==='D'||party==='I'?'D':null;
// rows: [{m:{name,party}, total}] (chamberCareer's rows). Returns {D:[[name,total]],R:[...]}.
export function bpGroups(rows){
  const g={D:[],R:[]};
  for(const r of rows||[]){const s=bpSide(r.m?.party);if(s)g[s].push([r.m.name,r.total]);}
  return g;
}
const tick=n=>n>=1e6?`$${n/1e6}M`:`$${n/1e3}K`;
const hash=(i,k)=>Math.abs(Math.sin(i*k+3.3)*43758.5453)%1;
// opts: width (px of the plot), side ('' both, 'D' or 'R'), noun ('House members')
export function careerBoxPlotHTML(rows,{width=900,side='',noun='members'}={}){
  const g=bpGroups(rows),all=[...g.D,...g.R].map(p=>p[1]);if(!all.length)return '';
  const sides=['D','R'].filter(s=>(!side||side===s)&&g[s].length);if(!sides.length)return '';
  const W=Math.max(280,Math.round(width)),phone=W<560,L=12,RT=phone?14:20,ZW=phone?46:64,RH=phone?128:96,AX=34;
  const H=sides.length*RH+AX+8,hiE=Math.max(3,Math.ceil(Math.log10(Math.max(...all)))),loE=2;
  const x0=L+ZW+12,x1=W-RT,X=v=>v<=0?L+ZW/2:x0+(Math.log10(Math.max(v,100))-loE)/(hiE-loE)*(x1-x0);
  const ab=boxStats(all),NAME={D:'Democrats',R:'Republicans'};
  let o=`<svg class="cb-svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Box plots of the money each party's ${esc(noun)} took, on a log scale">`;
  o+=`<rect class="cb-zone" x="${L}" y="${phone?44:0}" width="${ZW}" height="${H-AX-(phone?44:0)}" rx="6"/><text class="cb-ax" x="${L+ZW/2}" y="${H-AX+16}" text-anchor="middle">None</text>`;
  for(let e=3;e<=hiE;e++){const x=X(10**e);o+=`<line class="cb-grid" x1="${x}" x2="${x}" y1="0" y2="${H-AX}"/><text class="cb-ax" x="${x}" y="${H-AX+16}" text-anchor="${e===hiE?'end':'middle'}">${tick(10**e)}</text>`;}
  o+=`<text class="cb-ax cb-note" x="${(x0+x1)/2}" y="${H-6}" text-anchor="middle">each gridline is ten times the one before</text>`;
  sides.forEach((s,ri)=>{
    const pts=g[s],b=boxStats(pts.map(p=>p[1])),cy=ri*RH+(phone?84:56),bh=phone?30:34,none=pts.filter(p=>p[1]<=0).length;
    const stats=`median ${bpShort(b.med)} · middle half ${bpShort(b.q1)}–${bpShort(b.q3)} · ${none} of ${b.n} took none`;
    o+=`<text class="cb-name ${s}" x="${phone?L:x0}" y="${ri*RH+16}">${NAME[s]}</text><text class="cb-stat" x="${phone?L:x0+96}" y="${phone?ri*RH+34:ri*RH+16}">${stats}</text>`;
    pts.forEach(([name,v],i)=>{const out=v>b.hi||v<b.lo,jy=(hash(i,12.9898)-.5)*(phone?34:40),jx=v<=0?(hash(i,78.233)-.5)*(ZW-14):0;
      o+=`<circle class="cb-dot cb-${clubOf(v)}${out?' out':''}" cx="${(X(v)+jx).toFixed(1)}" cy="${(cy+jy).toFixed(1)}" r="${out?5:3.4}" data-tip="${esc(`${name}: ${v>0?bpShort(v):'took none'}`)}" tabindex="0"/>`;});
    o+=`<line class="cb-wh ${s}" x1="${X(b.lo)}" x2="${X(b.hi)}" y1="${cy}" y2="${cy}"/><line class="cb-wh ${s}" x1="${X(b.hi)}" x2="${X(b.hi)}" y1="${cy-9}" y2="${cy+9}"/>${b.lo>0?`<line class="cb-wh ${s}" x1="${X(b.lo)}" x2="${X(b.lo)}" y1="${cy-9}" y2="${cy+9}"/>`:''}`;
    o+=`<rect class="cb-box ${s}" x="${X(b.q1)}" y="${cy-bh/2}" width="${Math.max(3,X(b.q3)-X(b.q1))}" height="${bh}" rx="3" data-tip="${esc(`${NAME[s]}: ${stats}`)}" tabindex="0"/><line class="cb-med" x1="${X(b.med)}" x2="${X(b.med)}" y1="${cy-bh/2}" y2="${cy+bh/2}"/>`;
  });
  const mx=X(ab.med);
  o+=`<line class="cb-all" x1="${mx}" x2="${mx}" y1="0" y2="${H-AX}" data-tip="${esc(`All ${ab.n} ${noun}: median ${bpShort(ab.med)}`)}" tabindex="0"/><text class="cb-allt" x="${Math.min(mx+6,x1-130)}" y="${H-AX-6}">${phone?'All median ':'Median of both '}${bpShort(ab.med)}</text></svg>`;
  const sw=k=>`<span class="cb-sp"><i class="cb-sw cb-${k}"></i>${esc(CLUB_LABEL[k])}</span>`;
  return `<div class="ti-bp cb-wrap"><b class="cb-title">Democrats vs Republicans: how much each took</b>${o}
    <div class="pt-leg cb-leg"><span><b>Line:</b> median. <b>Box:</b> middle half</span><span><b>Whiskers:</b> furthest within 1.5 box-lengths</span><span><b>Dotted:</b> median of all ${ab.n} ${esc(noun)}</span><span><b>Bigger dot, white edge:</b> outlier. <b>Dot:</b> one member, hover for the name</span></div>
    <div class="pt-leg cb-leg"><b>Dot color = its section below:</b>${CLUB_KEYS.map(sw).join('')}</div>
    <p class="small muted cb-foot">Everyone whose record was read is a dot, including members who took nothing (they sit in the None box and pull the middle down). Independents count with the party they caucus with. Dollars are on a log scale so a $250 check and a $5.5M career both show. Taking money isn't proof a vote was bought.</p></div>`;
}
