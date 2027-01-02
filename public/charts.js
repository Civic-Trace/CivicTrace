import {GRADE_COLOR} from './grades.js';
// Chart builders for the score pages and the profile tabs. List charts (ranked, stacked and diverging bars) are HTML and
// size themselves; plotted charts draw into an element at its current width and are redrawn on resize by the caller.
// Every mark carries a data-tip for the shared hover tip, and every chart has a table view next to it.
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const dayMs=86400000;
export const money=n=>{if(n==null)return '—';const a=Math.abs(n);return (n<0?'−$':'$')+(a>=1e9?(a/1e9).toFixed(a>=1e10?1:2)+'B':a>=1e6?(a/1e6).toFixed(a>=1e7?1:2)+'M':a>=1e3?(a/1e3).toFixed(a>=1e5?0:1)+'K':Math.round(a));};
const when=d=>{const m=/^(\d{4})-(\d{2})(?:-(\d{2}))?/.exec(d||'');return m?`${m[3]?+m[3]+' ':''}${MON[+m[2]-1]} ${m[1]}`:d||'';};
// People and Profit share their colors everywhere: the diverging bars, the tree map and the outside-spending sectors.
export const ALIGN_COLOR={people:'var(--s1)',profit:'var(--s5)',other:'var(--cx-other)'};

// The shared hover tip: a mark's data-tip shows on hover and on keyboard focus.
// Sets the pop-up text; an element with data-tip-name gets that name in bold at the start of its tip.
// The lean line "(Mainly gives to Democrats: 80.4% of $5.0M, 2022–2026)" as a bar: {r, d, total, span} or null when there is no split to draw.
export function leanBar(line){
  const t=String(line||'').replace(/^\(|\)$/g,'');
  let m=/^Mainly (?:backs|gives to) (Republicans|Democrats): ([\d.]+)% of (\$[\d.,]+[KM]?)(?:, (.+))?$/.exec(t);
  if(m){const x=Number(m[2]),rep=m[1]==='Republicans';return {r:rep?x:Math.round((100-x)*10)/10,d:rep?Math.round((100-x)*10)/10:x,total:m[3],span:m[4]||''};}
  m=/^Both parties: ([\d.]+)% Republican, ([\d.]+)% Democratic, of (\$[\d.,]+[KM]?)(?:, (.+))?$/.exec(t);
  if(m)return {r:Number(m[1]),d:Number(m[2]),total:m[3],span:m[4]||''};
  return null;
}
// Sets the pop-up text. A card text (public/orgs.js) is drawn as a card: name, kind, a party bar, then titled rows.
// Anything else is plain text, with the name in bold when it has data-tip-name.
// A card row's heading color key: the same heading has the same color on every card.
export const TC_KEY={'What it measures':'m','What it means':'m','What it rates':'m','What it is':'m','Why it matters':'w','Critics say':'w','This campaign':'e','Example':'e','Who':'who','Type':'type','Counts':'who'};
const keyRow=(row,k)=>{if(TC_KEY[k])row.dataset.k=TC_KEY[k];return row;};
import {fillTipText,fillTipNamed} from './tip-text.js';
export function fillTip(tip,el){
  tip.classList.remove('tip-lines','tip-trade','tip-year','tip-wide');
  if(el.dataset.tipYear){
    // A year's hover on the Trackers chart: the year and, when the site made the race calls itself, a tag; then each side's share, its count and its change.
    const d=JSON.parse(el.dataset.tipYear),mk=(tag,cls,x)=>{const e=document.createElement(tag);e.className=cls;if(x!=null)e.textContent=x;return e;};
    const hd=mk('div','nt-hd');hd.append(mk('span','nt-yr',String(d.year)));if(d.calls)hd.append(mk('span','nt-chip warn','Race calls · not official'));else if(d.allCalled)hd.append(mk('span','nt-chip','Every race called'));
    tip.classList.remove('tip-card');tip.classList.add('tip-year');tip.replaceChildren(hd);
    for(const b of d.blocks){const sec=mk('div','nt-sec'),k=mk('div','nt-k');k.append(mk('i',b.side==='backed'?'bk':'op'),b.label);sec.append(k);
      if(b.pct==null){sec.append(mk('div','nt-d',b.note));}
      else{const v=mk('div','nt-v');v.append(mk('b','',`${b.pct}%`));const sp=mk('span','');sp.append(mk('b','nt-c',b.count),` candidate${b.n===1?'':'s'}`);v.append(sp);sec.append(v);
        if(b.change){const c=mk('div','nt-d');if(b.change.delta!=null){const x=mk('b','',`${b.change.dir==='up'?'▲ +':'▼ −'}${Math.abs(b.change.delta)} pt${Math.abs(b.change.delta)===1?'':'s'}`);if(b.change.color)x.style.color=b.change.color;c.append(x,' from ',mk('b','nt-c',`${b.change.from}%`),` in ${b.change.fromYear}`);}else c.append(b.change.text);sec.append(c);}}
      tip.append(sec);}
    if(d.calls)tip.append(mk('div','nt-ft',"Race calls are the site's own, not official results."));
    return;
  }
  if(el.dataset.tipLines){
    // A hover card with colored parts (the over-the-years chart): [[ [text, color?], ... ], ...], one line each.
    tip.classList.remove('tip-card');tip.replaceChildren();
    JSON.parse(el.dataset.tipLines).forEach((line,i)=>{const d=document.createElement('div');if(i===0)d.style.fontWeight='700';else{d.style.paddingLeft='1em';d.style.textIndent='-1em';d.append('• ');}
      for(const [t,c] of line){const sp=document.createElement('span');sp.textContent=t;if(c){sp.style.color=c;sp.style.fontWeight='700';}d.append(sp);}tip.append(d);});
    return;
  }
  if(el.dataset.tipTrade){
    // One trade's hover card: a LATE / ON TIME tag, the full name, the days as the headline, then the facts in rows.
    const d=JSON.parse(el.dataset.tipTrade),mk=(tag,cls,x)=>{const e=document.createElement(tag);e.className=cls;if(x!=null)e.textContent=x;return e;};
    const top=mk('div','nt-top'),hd=mk('div','tc-hd');
    top.append(mk('span',`nt-chip ${d.state}`,d.state==='late'?'Late':'On time'));if(d.ticker)top.append(mk('span','nt-tk',d.ticker));
    hd.append(top,mk('div','tc-nm',d.name));
    const big=mk('div',`nt-big ${d.state}`);big.append(mk('b','',d.days==null?'Never':`${d.days} days`),mk('span','',d.note));
    const rows=mk('div','tc-rows');
    for(const [k,v] of d.rows){if(!v)continue;const r=mk('div','nt-r');r.append(mk('span','nt-k',k),mk('span','nt-v',v));rows.append(r);}
    tip.classList.add('tip-card','tip-trade');tip.replaceChildren(hd,big,rows);return;
  }
  tip.classList.remove('tip-trade');
  const t=el.dataset.tip,n=el.dataset.tipName||(/^([^\n]+?):[ \t]*(?=\n\[)/.exec(el.dataset.tip)||[])[1],rest=n&&t.startsWith(n)?t.slice(n.length):null,body=rest??t;
  const isCard=rest!==null&&/\n• Who: /.test(body);
  if(el.dataset.tipCard){
    // A money map circle's card: bold title with its amount, then What it is, Why it matters and This campaign.
    const d=JSON.parse(el.dataset.tipCard),mk=(tag,cls,x)=>{const e=document.createElement(tag);e.className=cls;e.textContent=x;return e;};
    const head=mk('div','tc-hd',''),rows=mk('div','tc-rows','');head.append(mk('div','tc-nm',d.name),mk('div','tc-kind',d.sub));
    for(const [k,v] of d.rows){const row=mk('div','tc-row','');row.append(mk('div','tc-k',k),mk('div','tc-v',v));keyRow(row,k);rows.append(row);}
    tip.classList.add('tip-card');if(d.wide)tip.classList.add('tip-wide');tip.replaceChildren(head,rows);if(d.foot)tip.append(mk('div','tc-ft',d.foot));return;
  }
  if(el.dataset.tipFact!==undefined){
    // A plain definition (the profile's money boxes) in the same card: bold name, the note under it, then a labeled row.
    const mk=(tag,cls,x)=>{const e=document.createElement(tag);e.className=cls;e.textContent=x;return e;};
    const head=mk('div','tc-hd',''),rows=mk('div','tc-rows',''),row=mk('div','tc-row',''),v=mk('div','tc-v',body.replace(/^:\s*/,''));
    head.append(mk('div','tc-nm',n));if(el.dataset.tipNote)head.append(mk('div','tc-kind',`(${el.dataset.tipNote})`));
    row.append(mk('div','tc-k','What it means'),v);keyRow(row,'What it means');rows.append(row);
    tip.classList.add('tip-card');tip.replaceChildren(head,rows);return;
  }
  tip.classList.toggle('tip-card',isCard);
  if(!isCard){
    if(rest!==null)fillTipNamed(tip,n,rest.replace(/^:\s*/,''));else fillTipText(tip,t);
    return;
  }
  const h=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;};
  const lines=body.replace(/^:\s*/,'').split('\n').filter(l=>l!=='');
  const kind=lines.find(l=>/^\[.*\]$/.test(l)),lean=lines.find(l=>/^\(.*\)$/.test(l));
  const head=h('div','tc-hd');head.append(h('div','tc-nm',n));
  if(kind)head.append(h('div','tc-kind',kind.slice(1,-1)));
  if(lean){
    const b=leanBar(lean),box=h('div','tc-lean');
    if(b){
      const bar=h('div','tc-bar');const r=h('i','r'),d=h('i','d');r.style.width=b.r+'%';d.style.width=b.d+'%';bar.append(r,d);
      const lab=h('div','tc-lt'),big=b.r>=b.d?[b.r,'Republican','r',b.d,'Democratic']:[b.d,'Democratic','d',b.r,'Republican'];
      const L=h('span');const strong=h('b',big[2],`${big[0]}% ${big[1]}`);L.append(strong,h('span','m',` · ${big[3]}% ${big[4]}`));
      lab.append(L);box.append(bar,lab,h('div','tc-lt m2',`of ${b.total}${b.span?` · ${b.span}`:''}`));
    }else{box.classList.add('none');box.append(h('div','tc-bar none'),h('div','tc-lt',null));box.lastChild.append(h('span','m',lean.replace(/^\(|\)$/g,'')));}
    head.append(box);
  }
  const rows=h('div','tc-rows');
  for(let i=0;i<lines.length;i++){const l=lines[i],m=/^• ([^:]+): (.*)$/.exec(l);if(!m)continue;
    const row=h('div','tc-row'),v=h('div','tc-v');keyRow(row,m[1]);row.append(h('div','tc-k',m[1]),v);
    if(m[1]==='Type'&&m[2]!=='Not read yet')for(const x of m[2].split(' · '))v.append(h('span','tc-pill',x[0].toUpperCase()+x.slice(1)));else v.textContent=m[2];
    const bullets=[];
    while(i+1<lines.length){const item=/^\s+- (.*)$/.exec(lines[i+1]);if(!item)break;bullets.push(item[1]);i++;}
    if(bullets.length){const ul=h('ul','tc-bullets');for(const text of bullets)ul.append(h('li','',text));v.append(ul);}
    rows.append(row);}
  tip.replaceChildren(head,rows);
}
// A hover that must not cover what it describes (data-tip-anchor="top"): the card sits above the chart, centered on the column, or below when there is no room above.
export function anchorTip(tip,el){
  const c=el.closest('svg')||el,r=el.getBoundingClientRect(),cr=c.getBoundingClientRect(),w=tip.offsetWidth,h=tip.offsetHeight;
  const x=Math.max(8,Math.min(r.left+r.width/2-w/2,window.innerWidth-w-8)),above=cr.top-h-10;
  tip.style.left=x+'px';tip.style.top=(above>=8?above:Math.min(cr.bottom+10,window.innerHeight-h-8))+'px';
}
// A tall card (the money map's) must stay on the screen: it opens below the pointer, or above it when there is no room below.
function placeCard(tip,x,y,above){
  const h=tip.offsetHeight,room=window.innerHeight-8;
  tip.style.left=Math.max(10,Math.min(x,window.innerWidth-tip.offsetWidth-10))+'px';
  tip.style.top=(y+h>room?Math.max(8,Math.min(above-h-8,room-h)):y)+'px';
}
// A hover-card stop: reachable by keyboard and named by its text. An SVG shape or plain element has no role of its own, and
// aria-label on one with no role is not allowed (axe "aria-prohibited-attr", 196 shapes on 12 profile pages: the money map's
// hit areas, the Ethics Record's dots), so it gets role "group" (img would hide anything inside it from a screen reader); a link or button keeps its own.
export function tipStop(el){
  el.setAttribute('tabindex','0');el.setAttribute('aria-label',el.dataset.tip);
  if(!el.getAttribute('role')&&!/^(A|BUTTON|INPUT|SELECT|SUMMARY|TEXTAREA)$/i.test(el.tagName))el.setAttribute('role','group');
}
export function hoverTips(root){
  const tip=document.querySelector('#tip');if(!tip||!root)return;
  root.querySelectorAll('[data-tip]').forEach(el=>{
    if(el.closest('.pt'))return; // the Parties page draws its own hover card (parties.js); two would stack
    if(el.dataset.tipBound)return;el.dataset.tipBound='1';
    el.addEventListener('mouseenter',()=>{fillTip(tip,el);tip.classList.add('show');if(el.dataset.tipAnchor)anchorTip(tip,el);});
    el.addEventListener('mousemove',e=>{if(el.dataset.tipAnchor){anchorTip(tip,el);return;}if(el.dataset.tipCard){placeCard(tip,e.clientX+12,e.clientY+14,e.clientY);return;}tip.style.left=Math.max(10,Math.min(e.clientX+12,window.innerWidth-370))+'px';tip.style.top=(e.clientY+14)+'px';});
    el.addEventListener('mouseleave',()=>tip.classList.remove('show'));
    tipStop(el);
    el.addEventListener('focus',()=>{const r=el.getBoundingClientRect();fillTip(tip,el);tip.classList.add('show');if(el.dataset.tipCard){placeCard(tip,r.left,Math.max(8,r.bottom+6),r.top);return;}tip.style.left=Math.max(10,Math.min(r.left,window.innerWidth-370))+'px';tip.style.top=(r.bottom+6)+'px';tip.classList.add('show');if(el.dataset.tipAnchor)anchorTip(tip,el);});
    el.addEventListener('blur',()=>tip.classList.remove('show'));
  });
}
export const tableView=(head,rows,summary='Show as a table')=>`<details class="tv"><summary>${esc(summary)}</summary><div class="tablewrap"><table><thead><tr>${head.map(h=>`<th${/^(Amount|Points|Days|%|Count|Total|Kept|Half|Contradicted|People|Profit|Score)/.test(h)?' class="r"':''}>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map((c,i)=>`<td${/^(Amount|Points|Days|%|Count|Total|Kept|Half|Contradicted|People|Profit|Score)/.test(head[i])?' class="r"':''}>${c}</td>`).join('')}</tr>`).join('')||`<tr><td colspan="${head.length}" class="muted">Nothing to show.</td></tr>`}</tbody></table></div></details>`;
const legend=items=>`<div class="legend">${items.map(([c,l,cls])=>`<span><i class="${cls||''}" style="background:${c}"></i>${esc(l)}</span>`).join('')}</div>`;
export {legend};
const who=r=>`<div class="cx-who">${r.href?`<a href="${esc(r.href)}">${esc(r.label)}</a>`:esc(r.label)}${r.sub?`<small>${esc(r.sub)}</small>`:''}</div>`;

// Ranked bars: one row per person, a bar to the value (0-100) colored by grade; "Not graded" rows stay, greyed.
export function rankBars(rows){
  return `<div class="cx-rows">${rows.map(r=>r.value==null
    ?`<div class="cx-row cx-ng">${who(r)}<div class="cx-track"><span class="cx-ngt">Not graded${r.note?` · ${esc(r.note)}`:''}</span></div><div class="cx-val">—</div></div>`
    :`<div class="cx-row">${who(r)}<div class="cx-track"><i class="cx-bar" style="width:${Math.max(1,r.value)}%;background:${r.color}" data-tip="${esc(r.tip||`${r.label}: ${r.value}%`)}"></i></div><div class="cx-val"><b class="${r.cls||''}">${esc(r.display||r.value+'%')}</b>${r.note?`<small>${esc(r.note)}</small>`:''}</div></div>`).join('')}</div>`;
}
// Stacked bars in raw counts or points, on one scale for every row, with a 2px surface gap between segments.
export function stackRows(rows,segs,{unit='',max}={}){
  const top=max||Math.max(1,...rows.map(r=>segs.reduce((t,s)=>t+(r.parts[s.key]||0),0)));
  return `<div class="cx-rows">${rows.map(r=>{const total=segs.reduce((t,s)=>t+(r.parts[s.key]||0),0);
    return `<div class="cx-row${r.grey?' cx-ng':''}">${who(r)}<div class="cx-track"><div class="cx-stack" style="width:${total/top*100}%">${segs.filter(s=>r.parts[s.key]).map(s=>`<i class="${s.cls||''}" style="flex:${r.parts[s.key]};background:${s.color}" data-tip="${esc(`${r.label}: ${r.parts[s.key]} ${s.label.toLowerCase()}${unit}`)}"></i>`).join('')}</div>${!total?`<span class="cx-ngt">${esc(r.empty||'None')}</span>`:''}</div><div class="cx-val">${r.value!=null?`<b class="${r.cls||''}">${esc(r.display||r.value)}</b>`:''}${r.note?`<small>${esc(r.note)}</small>`:''}</div></div>`;}).join('')}</div>`;
}
// Diverging bars centered at 50%: People-leaning to the right, wealthy-and-corporate-leaning to the left.
export function divergingRows(rows,{left='More for the wealthy and corporations',right='More for working people'}={}){
  return `<div class="cx-rows"><div class="cx-row cx-dhead"><div></div><div class="cx-dlabels"><span>← ${esc(left)}</span><span>${esc(right)} →</span></div><div></div></div>${rows.map(r=>{
    if(r.value==null)return `<div class="cx-row cx-ng">${who(r)}<div class="cx-track cx-dtrack"><span class="cx-ngt">Not graded${r.note?` · ${esc(r.note)}`:''}</span></div><div class="cx-val">—</div></div>`;
    const d=r.value-50,w=Math.abs(d)/50*50;
    return `<div class="cx-row">${who(r)}<div class="cx-track cx-dtrack"><i class="cx-dbar ${d>=0?'r':'l'}" style="width:${Math.max(.6,w)}%;${d>=0?'left:50%':'right:50%'};background:${d>=0?ALIGN_COLOR.people:ALIGN_COLOR.profit}" data-tip="${esc(r.tip||`${r.label}: ${r.value}%`)}"></i></div><div class="cx-val"><b class="${r.cls||''}">${r.value}%</b>${r.note?`<small>${esc(r.note)}</small>`:''}</div></div>`;}).join('')}</div>`;
}
// Position by issue: a bar from the center line toward the liberal side (left) or the conservative side (right), the
// same way round as the ideology scale. rows: [{label, sub, lean (-100 all conservative to +100 all liberal) or null,
// value, note, tip, light (statements only), empty}].
export function leanRows(rows){
  return `<div class="cx-rows cx-lean"><div class="cx-row cx-dhead"><div></div><div class="cx-dlabels"><span>← Liberal</span><span>Conservative →</span></div><div></div></div>${rows.map(r=>{
    if(r.lean==null)return `<div class="cx-row cx-ng">${who(r)}<div class="cx-track cx-dtrack"><span class="cx-ngt">${esc(r.empty||'No record yet')}</span></div><div class="cx-val">—</div></div>`;
    const lib=r.lean>0,w=Math.abs(r.lean)/2;
    return `<div class="cx-row">${who(r)}<div class="cx-track cx-dtrack"><i class="cx-dbar ${lib?'l':'r'}${r.light?' cx-light':''}" style="width:${Math.max(.6,w)}%;${lib?'right:50%':'left:50%'};background:${lib?'var(--dem)':'var(--rep)'}" data-tip="${esc(r.tip||r.label)}"></i></div><div class="cx-val"><b>${esc(r.value)}</b>${r.note?`<small>${esc(r.note)}</small>`:''}</div></div>`;}).join('')}</div>`;
}
// Horizontal bars by category (trades by sector), highlighted categories in the accent and the rest grey.
export function categoryBars(rows,{highlightLabel,otherLabel}){
  const max=Math.max(1,...rows.map(r=>r.value));
  return `<div class="cx-rows cx-cat">${rows.map(r=>`<div class="cx-row"><div class="cx-who">${esc(r.label)}</div><div class="cx-track"><i class="cx-bar" style="width:${r.value/max*100}%;background:${r.hi?'var(--s2)':'var(--cx-other)'}" data-tip="${esc(`${r.label}: ${r.value} trade${r.value===1?'':'s'}${r.hi?' · a sector their committees oversee':''}`)}"></i></div><div class="cx-val"><b>${r.value}</b></div></div>`).join('')}</div>${legend([['var(--s2)',highlightLabel],['var(--cx-other)',otherLabel]])}`;
}

// ---------- plotted charts (draw at the element's width) ----------
// role: "img" for a drawing; "group" when the drawing holds stops you can tab to (an img hides what is inside it from a screen reader).
const svgOpen=(W,H,label,role='img')=>`<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="${role}" aria-label="${esc(label)}">`;
const niceMax=v=>{if(v<=0)return 1;const p=10**Math.floor(Math.log10(v)),n=v/p;return (n<=1?1:n<=2?2:n<=5?5:10)*p;};
const t=d=>Date.parse(d+(d.length===7?'-15':''));

// Scatter: each person a dot, x and y on their own scales, grid at the ticks.
export function drawScatter(el,pts,{x,y}){
  if(!el)return;const W=Math.max(300,el.clientWidth),H=Math.min(360,Math.round(W*.62)),mL=46,mR=14,mT=12,mB=40;
  const X=v=>mL+(v-x.min)/(x.max-x.min)*(W-mL-mR),Y=v=>mT+(1-(v-y.min)/(y.max-y.min))*(H-mT-mB);
  let g='';
  for(const v of x.ticks){g+=`<line class="cx-grid" x1="${X(v)}" x2="${X(v)}" y1="${mT}" y2="${H-mB}"></line><text class="cx-tick" x="${X(v)}" y="${H-mB+15}" text-anchor="middle">${v>0?'+':''}${v}</text>`;}
  for(const v of y.ticks){g+=`<line class="cx-grid" x1="${mL}" x2="${W-mR}" y1="${Y(v)}" y2="${Y(v)}"></line><text class="cx-tick" x="${mL-6}" y="${Y(v)+4}" text-anchor="end">${v}%</text>`;}
  g+=`<text class="cx-cap" x="${mL}" y="${H-4}">← ${esc(x.left)}</text><text class="cx-cap" x="${W-mR}" y="${H-4}" text-anchor="end">${esc(x.right)} →</text>`;
  for(const p of pts)g+=`<circle class="cx-dot ${p.cls||''}" cx="${X(p.x).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="5" data-tip="${esc(p.tip)}"></circle>`;
  el.innerHTML=svgOpen(W,H,`${y.label} against ${x.label} for ${pts.length} people`)+g+'</svg>';
  hoverTips(el);
}

// The data for one trade's hover card (see fillTip). A name the filing cut off mid-word ("Class C Common Sto") is finished; anything else is shown as filed.
const fullName=n=>String(n||'').replace(/\bSto(c)?$/,'Stock').replace(/\bCom$/,'Common').replace(/\bCommo$/,'Common');
const tradeTip=(r,deadline)=>{const late=!!r.late,never=!!r.missing,gap=never?null:r.days-deadline;
  const own=r.owner&&!/^self$/i.test(r.owner)?r.owner:'',kind=r.type?String(r.type).replace(/^./,c=>c.toUpperCase()):'';
  return JSON.stringify({state:late?'late':'ok',ticker:r.ticker||'',name:fullName(r.company||r.asset||r.ticker||'Trade'),days:never?null:r.days,
    note:never?'no disclosure on record':late?`to disclose · ${gap} past the ${deadline}-day deadline`:`to disclose · ${-gap} before the ${deadline}-day deadline`,
    rows:[['Traded',when(r.traded)],['Disclosed',(r.disclosed||r.filed)?when(r.disclosed||r.filed):never?'Never':''],['Type',[kind,own].filter(Boolean).join(' · ')],['Amount',r.amount||'']]});};
// Filing delay: one dot per trade at its days from trade to disclosure, with a line at the deadline.
export function drawDelay(el,trades,deadline){
  if(!el)return;const W=Math.max(300,el.clientWidth),mL=10,mR=14,H=96,base=58;
  const pts=trades.filter(r=>r.days!=null||r.missing);
  const maxD=niceMax(Math.max(deadline*1.6,...pts.map(r=>r.days||0)));
  const X=v=>mL+v/maxD*(W-mL-mR);
  let g=`<line class="cx-axis" x1="${mL}" x2="${W-mR}" y1="${base}" y2="${base}"></line>`;
  for(let v=0;v<=maxD;v+=maxD/4)g+=`<text class="cx-tick" x="${X(v)}" y="${base+16}" text-anchor="${v===0?'start':v===maxD?'end':'middle'}">${Math.round(v)} days</text>`;
  g+=`<line class="cx-deadline" x1="${X(deadline)}" x2="${X(deadline)}" y1="8" y2="${base+2}"></line><text class="cx-tick" x="${X(deadline)+4}" y="16">${deadline}-day deadline</text>`;
  const lanes={};
  for(const r of pts){const d=r.missing?maxD:r.days,k=Math.round(X(d)/9);lanes[k]=(lanes[k]||0)+1;
    g+=`<circle class="cx-dot ${r.late?'late':'ontime'}" cx="${X(d).toFixed(1)}" cy="${base-8-(lanes[k]-1)*9}" r="4" data-tip="${esc(`${r.company||r.asset||r.ticker||'Trade'} · traded ${when(r.traded)} · ${r.missing?'never disclosed':`disclosed after ${r.days} days`}${r.late?' (late)':''}`)}" data-tip-trade="${esc(tradeTip(r,deadline))}"></circle>`;}
  g+=`<text class="cx-cap" x="${mL}" y="${H-4}">Days from trade to disclosure</text>`;
  el.innerHTML=svgOpen(W,H,`Filing delay for ${pts.length} trades; ${pts.filter(r=>r.late).length} after the ${deadline}-day deadline`)+g+'</svg>';
  hoverTips(el);
}

// Trades and votes on one time axis: buys above the line, sells below, related votes and hearings as ticks on the
// line; flagged trades carry a ring.
export function drawTradeTimeline(el,trades,events){
  if(!el)return;const W=Math.max(300,el.clientWidth),mL=10,mR=10,H=130,mid=62;
  const dates=[...trades.map(r=>r.traded),...events.map(e=>e.date)].filter(Boolean).map(t);
  if(!dates.length){el.innerHTML='';return;}
  const a=Math.min(...dates)-20*dayMs,b=Math.max(...dates)+20*dayMs,X=v=>mL+(v-a)/(b-a)*(W-mL-mR);
  let g=`<line class="cx-axis" x1="${mL}" x2="${W-mR}" y1="${mid}" y2="${mid}"></line><text class="cx-cap" x="${mL}" y="12">Buys</text><text class="cx-cap" x="${mL}" y="${H-24}">Sells</text>`;
  for(let y=new Date(a).getUTCFullYear();y<=new Date(b).getUTCFullYear();y++){const v=Date.UTC(y,0,1);if(v>a&&v<b){const near=X(v)>W-40;g+=`<line class="cx-grid" x1="${X(v)}" x2="${X(v)}" y1="18" y2="${H-30}"></line><text class="cx-tick" x="${X(v)+(near?-3:3)}" y="${H-8}" text-anchor="${near?'end':'start'}">${y}</text>`;}}
  for(const e of events)g+=`<rect class="cx-event" x="${X(t(e.date))-1.5}" y="${mid-9}" width="3" height="18" data-tip="${esc(`${when(e.date)} · ${e.label}`)}"></rect>`;
  const used={};
  for(const r of trades){const x=X(t(r.traded)),up=r.type!=='sale',k=`${up}${Math.round(x/10)}`;used[k]=(used[k]||0)+1;const y=up?mid-16-(used[k]-1)*11:mid+16+(used[k]-1)*11;
    g+=`<circle class="cx-dot ${up?'buy':'sell'}${r.flag?' flagged':''}" cx="${x.toFixed(1)}" cy="${y}" r="5.5" data-tip="${esc(`${when(r.traded)} · ${up?'Bought':'Sold'} ${r.company||r.asset||r.ticker||''} ${r.amount||''}${r.flag?` · Flagged: ${r.flag}`:''}`)}"></circle>`;}
  el.innerHTML=svgOpen(W,H,`${trades.length} trades and ${events.length} related votes or hearings on one timeline`)+g+'</svg>';
  hoverTips(el);
}

// Ethics cases on a year axis: each case a bar over the years it spans (a dot for a single date), colored by status.
export function drawCaseTimeline(el,cases,colors){
  if(!el)return;const W=Math.max(300,el.clientWidth),mL=10,mR=10,row=34,top=8;
  const ok=cases.filter(c=>c.from);if(!ok.length){el.innerHTML='';return;}
  const a=Math.min(...ok.map(c=>c.from))-.3,b=Math.max(...ok.map(c=>c.to||c.from))+1.3,X=v=>mL+(v-a)/(b-a)*(W-mL-mR);
  const H=top+ok.length*row+26;let g='';
  for(let y=Math.ceil(a);y<=Math.floor(b);y++)g+=`<line class="cx-grid" x1="${X(y)}" x2="${X(y)}" y1="${top}" y2="${H-22}"></line>${(y-Math.ceil(a))%(W<520?3:2)===0?`<text class="cx-tick" x="${X(y)}" y="${H-8}" text-anchor="middle">${y}</text>`:''}`;
  ok.forEach((c,i)=>{const y=top+i*row+row/2+6,x0=X(c.from),x1=X((c.to||c.from)+1)-2,col=colors[c.status]||'var(--cx-other)',max=Math.floor((W-mL-mR)/6.2);
    g+=`<text class="cx-lab" x="${x0<W/2?x0:Math.max(mL,x1)}" y="${y-9}" text-anchor="${x0<W/2?'start':'end'}">${esc(c.label.length>max?c.label.slice(0,max-1)+'…':c.label)}</text>`;
    g+=c.to&&c.to>c.from?`<rect x="${x0}" y="${y-5}" width="${Math.max(6,x1-x0)}" height="10" rx="4" style="fill:${col}" data-tip="${esc(`${c.label} · ${c.statusLabel} · ${c.when}`)}"></rect>`:`<circle cx="${x0+4}" cy="${y}" r="5" style="fill:${col}" data-tip="${esc(`${c.label} · ${c.statusLabel} · ${c.when}`)}"></circle>`;});
  el.innerHTML=svgOpen(W,H,`${ok.length} ethics entries on a timeline`)+g+'</svg>';
  hoverTips(el);
}

// Tree map: tile area is the amount; squarified so tiles stay close to square. Labels only where they fit.
export function squarify(items,x,y,w,h){
  const out=[],total=items.reduce((t,i)=>t+i.value,0);if(!total)return out;
  const scale=w*h/total;let rest=items.map(i=>({...i,area:i.value*scale}));
  while(rest.length){
    const short=Math.min(w,h);let row=[rest[0]],worst=Infinity;
    for(let k=1;k<=rest.length;k++){const r=rest.slice(0,k),s=r.reduce((t,i)=>t+i.area,0),mx=Math.max(...r.map(i=>i.area)),mn=Math.min(...r.map(i=>i.area));
      const wv=Math.max(short*short*mx/(s*s),s*s/(short*short*mn));if(wv<=worst){worst=wv;row=r;}else break;}
    const s=row.reduce((t,i)=>t+i.area,0);
    if(w>=h){const cw=s/h;let yy=y;for(const i of row){const ch=i.area/cw;out.push({...i,x,y:yy,w:cw,h:ch});yy+=ch;}x+=cw;w-=cw;}
    else{const ch=s/w;let xx=x;for(const i of row){const cw=i.area/ch;out.push({...i,x:xx,y,w:cw,h:ch});xx+=cw;}y+=ch;h-=ch;}
    rest=rest.slice(row.length);
  }
  return out;
}
export function drawTreemap(el,tiles){
  if(!el)return;const W=Math.max(300,el.clientWidth),H=Math.round(Math.min(420,Math.max(240,W*.5)));
  const laid=squarify(tiles.filter(x=>x.value>0).sort((a,b)=>b.value-a.value),0,0,W,H);
  el.style.height=H+'px';
  el.innerHTML=`<div class="cx-tm" style="width:${W}px;height:${H}px">${laid.map(r=>{const fits=r.w>86&&r.h>40;
    return `<div class="cx-tile ${r.align}" style="left:${r.x+1}px;top:${r.y+1}px;width:${Math.max(0,r.w-2)}px;height:${Math.max(0,r.h-2)}px;background:${ALIGN_COLOR[r.align]}" data-tip="${esc(`${r.label}: ${money(r.value)} · ${r.alignLabel}${r.catLabel?` · ${r.catLabel}`:''}${r.about?`. ${r.about}`:''}`)}">${fits?`<span>${esc(r.label)}</span><b>${money(r.value)}</b>`:''}</div>`;}).join('')}</div>`;
  hoverTips(el);
}

// Small multiples: one row per donor, monthly amounts as a 2px line with a 10% wash, on a shared month axis and each
// row's own scale (labelled), with decision markers and flagged windows.
export function drawMonthly(el,rows,months,markers){
  if(!el)return;const W=Math.max(300,el.clientWidth),mL=Math.min(190,Math.round(W*.32)),mR=58,rowH=44,top=6;
  const n=months.length,X=i=>mL+(n<2?0:i/(n-1)*(W-mL-mR)),xm=m=>{const i=months.indexOf(m.slice(0,7));return i<0?null:X(i);};
  const H=top+rows.length*rowH+30;let g='';
  months.forEach((m,i)=>{if(m.endsWith('-01')||i===0)g+=`<line class="cx-grid" x1="${X(i)}" x2="${X(i)}" y1="${top}" y2="${H-26}"></line><text class="cx-tick" x="${X(i)}" y="${H-10}" text-anchor="${i===0?'start':'middle'}">${m.endsWith('-01')?m.slice(0,4):MON[+m.slice(5,7)-1]+' '+m.slice(2,4)}</text>`;});
  rows.forEach((r,k)=>{
    const y0=top+k*rowH,base=y0+rowH-10,max=Math.max(1,...months.map(m=>r.series[m]||0)),Y=v=>base-v/max*(rowH-18);
    for(const f of r.flags||[]){const a=xm(f.from)??X(0),b=xm(f.to)??X(n-1);g+=`<rect class="cx-flagwin" x="${a}" y="${y0+2}" width="${Math.max(3,b-a)}" height="${rowH-10}" data-tip="${esc(f.tip)}"></rect>`;}
    const d=months.map((m,i)=>`${i?'L':'M'}${X(i).toFixed(1)} ${Y(r.series[m]||0).toFixed(1)}`).join('');
    g+=`<path class="cx-wash" d="${d}L${X(n-1)} ${base}L${X(0)} ${base}Z"></path><path class="cx-line" d="${d}"></path><line class="cx-axis" x1="${mL}" x2="${W-mR}" y1="${base}" y2="${base}"></line>`;
    g+=`<text class="cx-lab" x="${mL-8}" y="${y0+rowH/2}" text-anchor="end">${esc(r.label.length>28?r.label.slice(0,27)+'…':r.label)}</text><text class="cx-tick" x="${W-mR+6}" y="${y0+14}">${money(max)}</text>`;
    // Each month's hover area, kept inside the plot so the first and last months don't spill past the edges.
    const half=Math.max(3,(W-mL-mR)/n/2);
    months.forEach((m,i)=>{const v=r.series[m]||0,a=Math.max(mL-3,X(i)-half),b=Math.min(W-mR+3,X(i)+half);g+=`<rect class="cx-hit" x="${a}" y="${y0}" width="${Math.max(6,b-a)}" height="${rowH-8}" data-tip="${esc(`${r.label} · ${MON[+m.slice(5,7)-1]} ${m.slice(0,4)}: ${money(v)}`)}"></rect>`;});
    // Votes are triangles under the row; trades in the donor's company are diamonds at the top.
    for(const mk of r.markers||[]){const x=xm(mk.date);if(x==null)continue;g+=`<path class="cx-mark ${mk.kind}" d="${mk.kind==='trade'?`M${x} ${y0+1}l4.5 4.5l-4.5 4.5l-4.5-4.5z`:`M${x} ${base+1}l-4 6h8z`}" data-tip="${esc(`${when(mk.date)} · ${mk.label}`)}"></path>`;}
  });
  for(const mk of markers||[]){const x=xm(mk.date);if(x==null)continue;g+=`<line class="cx-vline ${mk.kind}" x1="${x}" x2="${x}" y1="${top}" y2="${H-26}" data-tip="${esc(`${when(mk.date)} · ${mk.label}`)}"></line>`;}
  el.innerHTML=svgOpen(W,H,`Monthly money from ${rows.length} donors`)+g+'</svg>';
  hoverTips(el);
}

// Outside spending for and against, each bar split into sectors and colored by alignment.
export function sectorSpendBars(by,label,{fw='For',aw='Against'}={}){
  const tot=s=>s.reduce((t,x)=>t+x.amount,0),F=tot(by.for),A=tot(by.against),max=Math.max(F,A,1);
  const bar=(side,name,total)=>`<div class="cx-row"><div class="cx-who">${esc(name)}<small>${money(total)}</small></div><div class="cx-track"><div class="cx-stack" style="width:${total/max*100}%">${side.map(x=>`<i style="flex:${x.amount};background:${ALIGN_COLOR[x.align]}" data-tip="${esc(`${name}: ${label(x.cat)} ${money(x.amount)}`)}"></i>`).join('')}</div></div><div class="cx-val"></div></div>`;
  return `<div class="cx-rows cx-sector">${bar(by.for,fw,F)}${bar(by.against,aw,A)}</div>`;
}

// ---------- Their own money over time (public/wealth-timeline.js), on the Big Money Independence tab ----------
// One band a year from tl.from to tl.to, the year under its band ('16 when the bands are narrow).
function yearBands(tl,W,mL,mR){
  const n=tl.to-tl.from+1,band=(W-mL-mR)/n,cx=y=>mL+band*(y-tl.from+.5);
  return {band,cx,labels:H=>tl.years.map(({year})=>band<34&&(year-tl.from)%2?'':`<text class="cx-tick" x="${cx(year).toFixed(1)}" y="${H-6}" text-anchor="middle">${band<44?"'"+String(year).slice(2):year}</text>`).join('')};
}
// A bar with 4px rounded ends: a floating range (both ends) or a column from the baseline (top end only).
function roundBar(x,w,yt,yb,fill,floating){
  const h=yb-yt;if(!(h>0.5))return '';const r=Math.min(4,w/2,h/2);
  if(floating)return `<rect x="${x.toFixed(1)}" y="${yt.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="${r}" style="fill:${fill}"></rect>`;
  return `<path d="M${x.toFixed(1)},${yb.toFixed(1)} L${x.toFixed(1)},${(yt+r).toFixed(1)} Q${x.toFixed(1)},${yt.toFixed(1)} ${(x+r).toFixed(1)},${yt.toFixed(1)} L${(x+w-r).toFixed(1)},${yt.toFixed(1)} Q${(x+w).toFixed(1)},${yt.toFixed(1)} ${(x+w).toFixed(1)},${(yt+r).toFixed(1)} L${(x+w).toFixed(1)},${yb.toFixed(1)} Z" style="fill:${fill}"></path>`;
}
// A round step (1, 2, 2.5 or 5 times a power of ten) at least v.
const niceStep=v=>{if(v<=0)return 1;const p=10**Math.floor(Math.log10(v)),n=v/p;return (n<=1?1:n<=2?2:n<=2.5?2.5:n<=5?5:10)*p;};
// The top of an axis in five round steps that holds v: $2.05M → $2.5M, $186K → $250K.
const fiveSteps=v=>niceStep(v/5)*5;
// Ticks from lo to hi in steps of a round size, about five of them.
function moneyTicks(lo,hi){const step=niceStep(Math.max(Math.abs(lo),hi)/5||1),out=[];for(let v=Math.floor(lo/step)*step;v<hi+step*.999;v+=step)out.push(Math.round(v));return out;}
const rangeTip=(lo,hi)=>lo==null&&hi==null?'can\'t be bounded from the form':hi==null?`${money(lo)} or more`:lo==null?`${money(hi)} or less`:`${money(lo)} to ${money(hi)}`;
const yearHit=(x,band,top,bot,tip)=>`<rect class="cx-hit" x="${(x-band/2).toFixed(1)}" y="${top}" width="${band.toFixed(1)}" height="${bot-top}" data-tip="${esc(tip)}"></rect>`;

// Net worth by year: each annual report's range, lowest to highest possible. An open-ended top runs to the top of the
// chart with an arrow; a report filed on paper is an empty dashed box; a year without a report is left blank.
export function drawNetWorthYears(el,tl){
  if(!el)return;const W=Math.max(280,el.clientWidth),H=W<420?200:230,mL=48,mR=8,top=14,bot=H-24;
  const vals=tl.years.map(y=>y.worth).filter(w=>w&&!w.unreadable).flatMap(w=>[w.low,w.high]).filter(Number.isFinite);
  const ticks=moneyTicks(Math.min(0,...vals),Math.max(1,...vals)),yMin=ticks[0],yMax=ticks.at(-1);
  const Y=v=>bot-(v-yMin)/(yMax-yMin)*(bot-top),{band,cx,labels}=yearBands(tl,W,mL,mR),bw=Math.min(22,band*.5);
  let g='';
  for(const v of ticks)g+=`<line class="${v===0?'cx-axis':'cx-grid'}" x1="${mL}" x2="${W-mR}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"></line><text class="cx-tick" x="${mL-7}" y="${(Y(v)+4).toFixed(1)}" text-anchor="end">${v?money(v):'$0'}</text>`;
  // Runs of years whose report gives a lowest value draw as one shaded band. Between two reports that both give a top the band
  // is solid; where a report has no upper limit ("or more") the band fades out toward the top of the chart, since its height isn't
  // a value. The dashed middle line joins only reports that give both ends: a middle can't be worked out without a top, and it's
  // our estimate, never shown as a reported value. A paper or missing report breaks the band and keeps its own marker.
  const hasLow=w=>w&&!w.unreadable&&Number.isFinite(w.low),both=w=>hasLow(w)&&Number.isFinite(w.high),runs=[];let run=[];
  for(const y of tl.years){if(hasLow(y.worth))run.push(y);else{if(run.length)runs.push(run);run=[];}}if(run.length)runs.push(run);
  const inBand=new Set(runs.filter(r=>r.length>1).flat().map(y=>y.year)),P=(x,v)=>`${x.toFixed(1)},${Y(v).toFixed(1)}`,PT=x=>`${x.toFixed(1)},${top}`;
  for(const r of runs){
    for(let i=0;i+1<r.length;i++){const p=r[i],q=r[i+1],x1=cx(p.year),x2=cx(q.year),open=p.worth.high==null||q.worth.high==null;
      const t1=p.worth.high==null?PT(x1):P(x1,p.worth.high),t2=q.worth.high==null?PT(x2):P(x2,q.worth.high);
      g+=`<path class="cx-band" ${open?'style="fill:url(#wt-bandfade);fill-opacity:1"':''} d="M${t1} L${t2} L${P(x2,q.worth.low)} L${P(x1,p.worth.low)} Z"></path>`;
      if(!open)g+=`<line class="cx-edge" x1="${x1.toFixed(1)}" y1="${Y(p.worth.high).toFixed(1)}" x2="${x2.toFixed(1)}" y2="${Y(q.worth.high).toFixed(1)}"></line>`;
      g+=`<line class="cx-edge" x1="${x1.toFixed(1)}" y1="${Y(p.worth.low).toFixed(1)}" x2="${x2.toFixed(1)}" y2="${Y(q.worth.low).toFixed(1)}"></line>`;
      if(both(p.worth)&&both(q.worth))g+=`<line class="cx-mid" x1="${x1.toFixed(1)}" y1="${Y((p.worth.low+p.worth.high)/2).toFixed(1)}" x2="${x2.toFixed(1)}" y2="${Y((q.worth.low+q.worth.high)/2).toFixed(1)}"></line>`;
    }
  }
  for(const {year,worth:w} of tl.years){const x=cx(year);
    if(!w){g+=yearHit(x,band,top,bot,`${year}: no annual report on file`);continue;}
    if(w.unreadable){const a=Y(yMin+(yMax-yMin)*.35),b=Y(yMin+(yMax-yMin)*.08);
      g+=`<rect x="${(x-bw/2).toFixed(1)}" y="${a.toFixed(1)}" width="${bw.toFixed(1)}" height="${(b-a).toFixed(1)}" rx="4" class="cx-gapbox"></rect><text class="cx-tick" x="${x.toFixed(1)}" y="${(a-6).toFixed(1)}" text-anchor="middle">paper</text>`;
      g+=yearHit(x,band,top,bot,`${year} annual report: filed on paper, so it can't be read automatically. Left blank, not guessed.`);continue;}
    if(w.low==null&&w.high==null){g+=yearHit(x,band,top,bot,`${year} annual report: its net worth can't be bounded from the form`);continue;}
    if(inBand.has(year)){
      if(both(w))g+=`<circle class="cx-mid-dot" cx="${x.toFixed(1)}" cy="${Y((w.low+w.high)/2).toFixed(1)}" r="4"></circle>`;
      else g+=`<circle class="cx-low-dot" cx="${x.toFixed(1)}" cy="${Y(w.low).toFixed(1)}" r="3"></circle><path class="cx-open" d="M${(x-5).toFixed(1)},${(top+9).toFixed(1)} L${x.toFixed(1)},${(top+3).toFixed(1)} L${(x+5).toFixed(1)},${(top+9).toFixed(1)}"></path>`;
    }else{
      // A lone report: its own bar. An open-ended top fades out toward the top of the chart: its height isn't a value.
      const yt=w.high==null?top:Y(w.high),yb=w.low==null?Y(yMin):Y(w.low);
      g+=roundBar(x-bw/2,bw,yt,yb,w.high==null?'url(#wt-fade)':'var(--s1)',true);
      if(w.high==null)g+=`<path class="cx-open" d="M${(x-5).toFixed(1)},${(yt+10).toFixed(1)} L${x.toFixed(1)},${(yt+4).toFixed(1)} L${(x+5).toFixed(1)},${(yt+10).toFixed(1)}"></path>`;
    }
    g+=yearHit(x,band,top,bot,`${year} annual report · net worth ${rangeTip(w.low,w.high)}${w.filed?` · filed ${when(w.filed)}`:''}`);
  }
  const last=tl.latest;if(last&&last.high!=null&&last.low!=null&&W>=360)g+=`<text class="cx-lab" x="${(cx(last.year)+bw/2).toFixed(1)}" y="${(Y(last.high)-7).toFixed(1)}" text-anchor="end">${money(last.low)}–${money(last.high)}</text>`;
  const fade=`<defs><linearGradient id="wt-bandfade" gradientUnits="userSpaceOnUse" x1="0" y1="${bot}" x2="0" y2="${top}"><stop offset="0" style="stop-color:var(--s1);stop-opacity:.24"></stop><stop offset=".5" style="stop-color:var(--s1);stop-opacity:.15"></stop><stop offset="1" style="stop-color:var(--s1);stop-opacity:.02"></stop></linearGradient><linearGradient id="wt-fade" x1="0" y1="1" x2="0" y2="0"><stop offset="0" style="stop-color:var(--s1)"></stop><stop offset=".55" style="stop-color:var(--s1);stop-opacity:.75"></stop><stop offset="1" style="stop-color:var(--s1);stop-opacity:.08"></stop></linearGradient></defs>`;
  el.innerHTML=svgOpen(W,H,`Net worth by year, ${tl.from} to ${tl.to}: each annual report's range, with the middle of each range as our estimate`)+fade+g+labels(H)+'</svg>';
  hoverTips(el);
}
// Stocks held (left axis) and bought and sold each year (right axis): the line is the middle of the individual stocks'
// added-up ranges on each annual report; the columns add up the middle of each trade's range. Both axes start at $0.
export function drawStocksTrades(el,tl){
  if(!el)return;const W=Math.max(280,el.clientWidth),H=W<420?200:230,mL=48,mR=48,top=14,bot=H-24;
  const sv=tl.years.map(y=>y.worth?.stocks?.value).filter(Number.isFinite),tv=tl.years.flatMap(y=>[y.bought.mid,y.sold.mid]);
  const sMax=fiveSteps(Math.max(10000,...sv)),tMax=fiveSteps(Math.max(10000,...tv)),Y=v=>bot-v/sMax*(bot-top),Y2=v=>bot-v/tMax*(bot-top);
  const {band,cx,labels}=yearBands(tl,W,mL,mR),cw=Math.max(3,Math.min(12,band*.22));
  let g='';
  for(let k=0;k<=5;k++){const y=bot-k/5*(bot-top);
    g+=`<line class="${k?'cx-grid':'cx-axis'}" x1="${mL}" x2="${W-mR}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}"></line><text class="cx-tick" x="${mL-7}" y="${(y+4).toFixed(1)}" text-anchor="end">${k?money(sMax*k/5):'$0'}</text><text class="cx-tick" x="${W-mR+7}" y="${(y+4).toFixed(1)}">${k?money(tMax*k/5):'$0'}</text>`;}
  for(const y of tl.years){const x=cx(y.year);g+=roundBar(x-cw-1,cw,Y2(y.bought.mid),bot,'var(--s3)',false)+roundBar(x+1,cw,Y2(y.sold.mid),bot,'var(--s2)',false);}
  // The stocks line, broken where a year's value isn't known.
  let seg=[];const segs=[];for(const y of tl.years){const v=y.worth?.stocks?.value;if(!Number.isFinite(v)){if(seg.length)segs.push(seg);seg=[];continue;}seg.push([cx(y.year),Y(v)]);}if(seg.length)segs.push(seg);
  for(const s of segs){if(s.length>1)g+=`<polyline class="cx-line" points="${s.map(p=>p.map(n=>n.toFixed(1)).join(',')).join(' ')}"></polyline>`;for(const [x,y] of s)g+=`<circle class="cx-dot held" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.5"></circle>`;}
  const part=(t,verb)=>t.n?`${verb} about ${money(t.mid)} in ${t.n} trade${t.n===1?'':'s'}${t.n>t.unread?` (${rangeTip(t.low,t.high)})`:''}${t.unread?`, ${t.unread} with an amount that can't be read`:''}`:`${verb} nothing reported`;
  for(const y of tl.years){const w=y.worth,st=w?.stocks;
    const held=!w?'no annual report on file':w.unreadable?'annual report filed on paper':st==null?'stocks held can\'t be read from the report':st.count===0?'no individual stocks':`stocks held about ${money(st.value)}${st.open?' or more':''}${st.count?` (${st.count} stock${st.count===1?'':'s'})`:''}`;
    g+=yearHit(cx(y.year),band,top,bot,`${y.year} · ${held} · ${part(y.bought,'bought')} · ${part(y.sold,'sold')}${y.other?` · ${y.other} exchange${y.other===1?'':'s'}`:''}`);}
  el.innerHTML=svgOpen(W,H,`Value of individual stocks held by year, with the amounts bought and sold each year, ${tl.from} to ${tl.to}`)+g+labels(H)+'</svg>';
  hoverTips(el);
}
// Each trade on the date it was made: buys above the line, sells below, an exchange on it; bigger dots for bigger
// amounts; a ring in the critical color for one reported late or never.
export function drawTradeStrip(el,tl){
  if(!el)return;const W=Math.max(280,el.clientWidth),mL=48,mR=10,R=[4,6,8.5];
  if(!tl.trades.length){el.innerHTML='<p class="small muted">No trades in the reports read so far.</p>';return;}
  const a=Date.UTC(tl.from,0,1),b=Date.UTC(tl.to+1,0,1),X=d=>mL+(Date.parse(d)-a)/(b-a)*(W-mL-mR),step=W<520?8:9;
  const used={},pos=tl.trades.map(r=>{const x=X(r.traded),k=r.side+Math.round(x/(step+3));used[k]=(used[k]||0)+1;return {r,x,n:used[k]-1};});
  const deep=Math.min(8,Math.max(1,...Object.values(used))),mid=24+deep*step+6,H=mid*2+22;
  let g='';
  for(let y=tl.from;y<=tl.to+1;y++){const x=X(`${y}-01-01`);g+=`<line class="cx-grid" x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="4" y2="${H-22}"></line>`;}
  const band=(W-mL-mR)/(tl.to-tl.from+1);
  for(let y=tl.from;y<=tl.to;y++)if(!(band<34&&(y-tl.from)%2))g+=`<text class="cx-tick" x="${X(`${y}-07-02`).toFixed(1)}" y="${H-6}" text-anchor="middle">${band<44?"'"+String(y).slice(2):y}</text>`;
  g+=`<line class="cx-axis" x1="${mL}" x2="${W-mR}" y1="${mid}" y2="${mid}"></line><text class="cx-cap" x="${mL-8}" y="${mid-14}" text-anchor="end">Buys</text><text class="cx-cap" x="${mL-8}" y="${mid+22}" text-anchor="end">Sells</text>`;
  for(const {r,x,n} of pos){const rad=R[r.size??0],off=10+Math.min(n,8)*step+rad;
    const y=r.side==='buy'?mid-off:r.side==='sell'?mid+off:mid,cls=r.side==='buy'?'buy':r.side==='sell'?'sell':'ontime';
    const amt=r.range?(r.range[1]==null?`over ${money(r.range[0]-1)}`:`$${r.range[0].toLocaleString('en-US')}–$${r.range[1].toLocaleString('en-US')}`):'amount not readable';
    const tip=`${when(r.traded)} · ${r.side==='buy'?'bought':r.side==='sell'?'sold':'exchanged'} ${r.name} · ${amt}${r.owner&&!/^self$/i.test(r.owner)?` · ${r.owner}`:''} · ${r.never?'never reported (late)':r.days!=null?`reported after ${r.days} days${r.late?' (late)':''}`:'report date unknown'}`;
    g+=`<circle class="cx-dot ${cls}${r.late?' late-ring':''}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${rad}" data-tip="${esc(tip)}"></circle>`;}
  el.innerHTML=svgOpen(W,H,`${tl.trades.length} stock trades by date, ${tl.from} to ${tl.to}: buys above the line, sells below`)+g+'</svg>';
  hoverTips(el);
}

// A pie: slices [{label, total, share (0-100), color}] clockwise from the top, largest first as given, each with a hover
// tip; a 2px surface gap between slices. One slice of everything is a whole circle. Returns the SVG.
export function pieSVG(slices,{size=200,label='Pie chart',tip=s=>`${s.label}: ${money(s.total)} · ${s.share}%`}={}){
  const r=size/2-2,c=size/2,sum=slices.reduce((t,s)=>t+s.total,0);
  if(!(sum>0))return '';
  const pt=a=>`${(c+r*Math.sin(a)).toFixed(2)},${(c-r*Math.cos(a)).toFixed(2)}`;
  let a=0,g='';
  for(const s of slices){
    const sweep=s.total/sum*2*Math.PI;if(sweep<=0)continue;
    const attrs=`class="cx-slice" style="fill:${s.color}" data-tip="${esc(tip(s))}"`;
    g+=sweep>=2*Math.PI-1e-6?`<circle cx="${c}" cy="${c}" r="${r}" ${attrs}></circle>`
      :`<path d="M${c},${c} L${pt(a)} A${r},${r} 0 ${sweep>Math.PI?1:0} 1 ${pt(a+sweep)} Z" ${attrs}></path>`;
    a+=sweep;
  }
  return `<svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="${esc(label)}">${g}</svg>`;
}

// Big Money Independence over time (Nov. 27, 2026; bars since Dec. 23, 2026): one bar a two-year cycle, that cycle alone, 0 to
// 100%. Each bar wears the grade's color (the letter is in each tip and the table view), with a slim gap between bars. A
// provisional cycle is an open bar outlined in its grade's color; a cycle without a score is a dashed stub on the baseline.
// The cycles in the period picked above sit on a lighter band, and each cycle's column is a button that picks it.
// pts: [{cycle, pct, grade, provisional, why}], oldest first. (public/money-map-motion.js grows the bars in.)
// A grade step's color by its key (Ap, A, Am … F: GRADE_COLOR in public/grades.js).
export const gradeFill=g=>(GRADE_COLOR[g]||'var(--muted)');
export function drawScoreCycles(el,pts,{selected=[],name='Score'}={}){
  if(!el||!pts?.length)return;
  const W=Math.max(260,el.clientWidth),H=W<380?180:200,mL=40,mR=12,top=16,bot=H-26;
  const band=(W-mL-mR)/pts.length,cx=i=>mL+band*(i+.5),Y=v=>bot-Math.max(0,Math.min(100,v))/100*(bot-top);
  const short=cy=>band<54?`'${String(cy-1).slice(2)}–${String(cy).slice(2)}`:`${cy-1}–${String(cy).slice(2)}`;
  let g='';
  pts.forEach((p,i)=>{if(selected.includes(p.cycle))g+=`<rect class="cx-sel" x="${(cx(i)-band/2).toFixed(1)}" y="${top-8}" width="${band.toFixed(1)}" height="${bot-top+8}" rx="6"></rect>`;});
  for(const v of [0,20,40,60,80,100])g+=`<line class="${v?'cx-grid':'cx-axis'}" x1="${mL}" x2="${W-mR}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"></line><text class="cx-tick" x="${mL-7}" y="${(Y(v)+4).toFixed(1)}" text-anchor="end">${v}%</text>`;
  const gap=Math.max(10,Math.min(20,band*.14)),bw=Math.max(4,band-gap),lastScored=pts.map(p=>p.pct!=null).lastIndexOf(true);
  pts.forEach((p,i)=>{const x=(cx(i)-bw/2).toFixed(1);
    if(p.pct==null){g+=`<rect class="sc-none-bar" x="${x}" y="${bot-4}" width="${bw.toFixed(1)}" height="4" rx="2"></rect>`;return;}
    const y=Y(p.pct),h=Math.max(1,bot-y).toFixed(1);
    g+=p.provisional?`<rect class="sc-bar sc-bar-prov" x="${x}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${h}" rx="4" style="stroke:${gradeFill(p.grade)}"></rect>`
      :`<rect class="sc-bar" x="${x}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${h}" rx="4" style="fill:${gradeFill(p.grade)}"></rect>`;
    if(i===lastScored||(selected.length===1&&selected[0]===p.cycle))g+=`<text class="cx-lab" x="${cx(i).toFixed(1)}" y="${(y-7).toFixed(1)}" text-anchor="middle">${p.pct.toFixed(1)}%</text>`;
  });
  pts.forEach((p,i)=>{const tip=p.pct==null?`${p.cycle-1}–${p.cycle}: not graded yet${p.why?` (${p.why})`:''}`:`${p.cycle-1}–${p.cycle}: ${name} ${p.pct.toFixed(1)}%${p.provisional?', provisional, no grade':` · Grade ${p.grade}`}`;
    g+=`<rect class="cx-hit sc-hit" x="${(cx(i)-band/2).toFixed(1)}" y="${top-8}" width="${band.toFixed(1)}" height="${bot-top+8}" data-tip="${esc(tip+' · Show this cycle')}" data-cycle="${p.cycle}" role="button" tabindex="0" aria-label="${esc(tip)}. Show this cycle"></rect>`;
    g+=`<text class="cx-tick" x="${cx(i).toFixed(1)}" y="${H-6}" text-anchor="middle">${short(p.cycle)}</text>`;});
  el.innerHTML=svgOpen(W,H,`${name} by two-year cycle, ${pts[0].cycle-1} to ${pts.at(-1).cycle}`,'group')+g+'</svg>';
  hoverTips(el);
}
