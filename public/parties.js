// The Parties page (#parties, since Dec. 24, 2026): Democrats and Republicans side by side on who they are (gender, age, race), their
// money (net worth, PAC money, stocks, trades) and the average of each of the six scores. The numbers are worked out by
// scripts/party-compare.mjs into public/party-compare.json; partiesHTML is pure so the tests can run it, renderParties mounts it.
// An independent counts with the party they caucus with. A score average counts only people with a grade and says how many that
// is (unknown is not zero); net worth, stocks and trades count only people whose disclosures were read, and say how many that is.
// Race is the Congressional Research Service's published count (the site holds none of its own and never infers it).
import {gradeMark,gradeKey,GRADE_COLOR} from './grades.js';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const money=n=>{if(n==null)return '—';const a=Math.abs(n);return (n<0?'−':'')+(a>=1e9?`$${(a/1e9).toFixed(1)}B`:a>=1e6?`$${(a/1e6).toFixed(1)}M`:a>=1e3?`$${Math.round(a/1e3)}K`:`$${Math.round(a)}`);};
const pct=(a,b)=>b?`${Math.round(100*a/b)}%`:'—';
const num=n=>Number(n).toLocaleString('en-US');
export const SCORE_ROWS=[['ideology','Ideology','Left −100 to right +100. A position, not a grade.'],['word','Trustworthy',''],['showsup','Effectiveness',''],['unbought','Big Money Independence',''],['aboveboard','Ethics Record',''],['peoplefirst','Working Families First','']];
// Below this many graded people, an average is marked "few graded".
export const FEW=40;
const COLORS={white:'#e6b450',black:'#5bdfa3',hispanic:'#b48cff',asian:'#ff8c5a',native:'#9aa3b2'};
const SHORT={white:'White',black:'Black',hispanic:'Hispanic',asian:'Asian/PI',native:'Native'};
const bar=(v,mx,c)=>mx>0&&v>0?`<i class="pt-bar ${c}" style="width:${Math.max(1,Math.round(100*v/mx))}%"></i>`:'';
// One row: label (with a small note), a Democrat cell and a Republican cell. bar: [dem value, rep value] draws proportional bars.
function row(label,note,d,r,b){
  const mx=b?Math.max(b[0],b[1]):0;
  return `<tr><th scope="row">${esc(label)}${note?`<small>${note}</small>`:''}</th><td class="pt-d">${d}${b?bar(b[0],mx,'d'):''}</td><td class="pt-r">${r}${b?bar(b[1],mx,'r'):''}</td></tr>`;
}
// An icon in front of each section title, the same emoji style the site uses for issue categories (public/issue-icons.js).
const SEC_ICON={Demographics:'👥',Money:'💰','Average scores':'📊'};
const sec=t=>`<tr class="pt-sec"><th colspan="3"><span class="pt-sec-ic" aria-hidden="true">${SEC_ICON[t]||''}</span>${esc(t)}</th></tr>`;
const big=(v,small='')=>`<b>${v}</b>${small?` <span>${small}</span>`:''}`;
// ---- The open/close graphs under the rows. Each row has the shape that fits its data (public/party-compare.json "dist"); Democrats are
// blue and Republicans red (the site's --dem and --rep), grays for bands. Every graph is plain HTML or SVG with a title on each mark.
const NAME={D:'Democrats',R:'Republicans'},VAR={D:'var(--dem)',R:'var(--rep)'};
const fmtS=v=>`${v>0?'+':v<0?'−':''}${Math.abs(Math.round(v))}`;
// A smooth curve (Catmull-Rom turned into Bezier curves) through points [[x,y],...].
export function curve(P){
  if(P.length<2)return '';
  const f=n=>n.toFixed(1);let d=`M${f(P[0][0])},${f(P[0][1])}`;
  for(let i=0;i<P.length-1;i++){
    const p0=P[i-1]||P[i],p1=P[i],p2=P[i+1],p3=P[i+2]||P[i+1];
    d+=` C${f(p1[0]+(p2[0]-p0[0])/6)},${f(p1[1]+(p2[1]-p0[1])/6)} ${f(p2[0]-(p3[0]-p1[0])/6)},${f(p2[1]-(p3[1]-p1[1])/6)} ${f(p2[0])},${f(p2[1])}`;
  }
  return d;
}
// A hover tooltip: data-tip holds the words (shown by attachTips below); no native title, which is slow and can't be styled.
const tip=t=>`data-tip="${esc(t)}"`;
const sh=(n,t)=>t?` (${Math.round(100*n/t)}%)`:'';
const distRow=(title,body,note)=>`<tr class="pt-dist"><td colspan="3"><details><summary>${esc(title)}</summary>${body}${note?`<p class="pt-hnote">${esc(note)}</p>`:''}</details></td></tr>`;
const legend=items=>`<div class="pt-leg">${items.map(([c,l])=>`<span><i style="background:${c}"></i>${esc(l)}</span>`).join('')}</div>`;
// Ideology: both parties as areas on one axis, so the gap between them shows. Medians dashed; the empty middle boxed.
export function ideologyGraph(D,R){
  const W=900,H=260,L=20,B=40,mx=Math.max(...D.bins,...R.bins);
  const x=v=>L+(v+100)/200*(W-2*L),y=c=>H-B-c/mx*(H-B-30),base=y(0);
  let o=`<svg viewBox="0 0 ${W} ${H}" class="pt-sv" role="img" aria-label="Ideology of each party on one axis from −100 to +100">`;
  for(const [g,d] of [['D',D],['R',R]]){
    const pts=[[x(-100),base],...d.bins.map((c,i)=>[x(-100+i*10+5),y(c)]),[x(100),base]],path=curve(pts);
    o+=`<path d="${path} L${x(100)},${base} L${x(-100)},${base} Z" style="fill:${VAR[g]}" opacity=".28"/><path d="${path}" fill="none" style="stroke:${VAR[g]}" stroke-width="2.2"/>`;
    o+=`<line x1="${x(d.median)}" x2="${x(d.median)}" y1="${base}" y2="${base-150}" style="stroke:${VAR[g]}" stroke-dasharray="4 4"/><text x="${x(d.median)+6}" y="${base-142}" style="fill:${VAR[g]}" font-size="13" font-weight="700">median ${fmtS(d.median)}</text>`;
  }
  const a=D.max,b=R.min;
  if(a!=null&&b!=null&&a<b)o+=`<rect x="${x(a)}" y="${base-110}" width="${x(b)-x(a)}" height="110" fill="none" stroke="var(--ink-2)" stroke-dasharray="3 3"/><text x="${(x(a)+x(b))/2}" y="${base-118}" text-anchor="middle" fill="var(--ink)" font-size="12.5" font-weight="700">nobody between ${fmtS(a)} and ${fmtS(b)}</text>`;
  for(const t of [-100,-50,0,50,100])o+=`<text x="${x(t)}" y="${H-14}" text-anchor="middle" fill="var(--muted)" font-size="12">${fmtS(t)}</text>`;
  o+=`<line x1="${L}" x2="${W-L}" y1="${base}" y2="${base}" stroke="var(--line-2)"/>`;
  const bw=(W-2*L)/D.bins.length;
  o+=D.bins.map((c,i)=>{const lo=-100+i*10;return `<rect class="pt-hit" x="${(L+i*bw).toFixed(1)}" y="0" width="${bw.toFixed(1)}" height="${H-B}" ${tip(`${fmtS(lo)} to ${fmtS(lo+10)}: Democrats ${c} (${Math.round(100*c/D.n)}%) · Republicans ${R.bins[i]} (${Math.round(100*R.bins[i]/R.n)}%)`)}/>`;}).join('')+'</svg>';
  return o+legend([[VAR.D,`Democrats (${D.n} with a position)`],[VAR.R,`Republicans (${R.n})`]]);
}
// Age: a population pyramid, age bands down the middle, Democrats left and Republicans right.
export function agePyramid(D,R,D2,R2){
  const mx=Math.max(...D.bins,...R.bins);let rows='';
  for(let i=D.bins.length-1;i>=0;i--){
    const lo=D.lo+i*D.step;if(lo<30||lo>=95)continue;
    const w=c=>`${Math.round(100*c/mx)}%`;
    const nD=D.bins.reduce((a,b)=>a+b,0),nR=R.bins.reduce((a,b)=>a+b,0);
    rows+=`<div class="pt-pr" tabindex="0" ${tip(`Ages ${lo}–${lo+4}: Democrats ${D.bins[i]}${sh(D.bins[i],nD)} · Republicans ${R.bins[i]}${sh(R.bins[i],nR)}`)}><span class="pt-pl"><b>${D.bins[i]||''}</b><i style="width:${w(D.bins[i])};background:var(--dem)"></i></span><em>${lo}–${lo+4}</em><span class="pt-pl r"><i style="width:${w(R.bins[i])};background:var(--rep)"></i><b>${R.bins[i]||''}</b></span></div>`;
  }
  return `<div class="pt-pyr"><div class="pt-pr pt-ph"><span style="color:var(--dem)">Democrats · average ${D2.mean}</span><em></em><span style="color:var(--rep)">Republicans · average ${R2.mean}</span></div>${rows}</div>`;
}
// Net worth: each party as one 100% bar split by wealth band, with the richest members named.
const NWCOL=['#4a4f5a','#6b7280','#a3a9b5','#f2f2f2'];
// Q-Q plot of net worth: each dot pairs the same rank in both parties (the 5th richest-percentile of Democrats against Republicans'),
// both axes on a log scale. On the dashed line the parties match; above it, Republicans are richer at that rank.
export const QQ_PROBS=[.05,.1,.15,.2,.25,.3,.35,.4,.45,.5,.55,.6,.65,.7,.75,.8,.85,.9,.95,.98];
export function netWorthQQ(D,R){
  if(!D.qq||!R.qq||D.qq.length!==R.qq.length)return '';
  const W=420,H=420,L=52,B=40,T=12,RM=14,LO=3,HI=8.5,FLOOR=1e3;
  const lg=v=>Math.log10(Math.max(v,FLOOR)),x=v=>L+(lg(v)-LO)/(HI-LO)*(W-L-RM),y=v=>H-B-(lg(v)-LO)/(HI-LO)*(H-B-T);
  let o=`<svg class="pt-qq" viewBox="0 0 ${W} ${H}" role="img" aria-label="Q-Q plot of net worth, Democrats against Republicans">`;
  for(const e of [3,4,5,6,7,8]){const v=10**e,lab=money(v);
    o+=`<line x1="${x(v)}" x2="${x(v)}" y1="${T}" y2="${H-B}" stroke="var(--line)"/><line x1="${L}" x2="${W-RM}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${x(v)}" y="${H-B+16}" text-anchor="middle" font-size="11" fill="var(--ink-2)">${lab}</text><text x="${L-6}" y="${y(v)+4}" text-anchor="end" font-size="11" fill="var(--ink-2)">${lab}</text>`;}
  o+=`<line x1="${x(10**LO)}" y1="${y(10**LO)}" x2="${x(10**HI)}" y2="${y(10**HI)}" stroke="var(--ink-2)" stroke-dasharray="5 4"/>`;
  o+=`<text x="${(W+L)/2}" y="${H-6}" text-anchor="middle" font-size="12" fill="${VAR.D}">Democrats' net worth at that rank</text><text transform="rotate(-90 12 ${(H-B+T)/2})" x="12" y="${(H-B+T)/2}" text-anchor="middle" font-size="12" fill="${VAR.R}">Republicans'</text>`;
  o+=D.qq.map((dv,i)=>{const rv=R.qq[i],pc=Math.round(QQ_PROBS[i]*100);
    return `<circle cx="${x(dv).toFixed(1)}" cy="${y(rv).toFixed(1)}" r="5" fill="var(--ink)" stroke="var(--surface)" stroke-width="2" tabindex="0" ${tip(`The ${pc}th percentile (${pc}% of members have less): Democrats ${money(dv)} · Republicans ${money(rv)}`)}/>`;}).join('');
  return o+'</svg>';
}
export function netWorthBars(D,R){
  let o='';
  for(const [g,d] of [['D',D],['R',R]]){
    const t=d.bins.reduce((a,b)=>a+b,0)||1;
    o+=`<div class="pt-sr"><span class="pt-sn" style="color:${VAR[g]}">${NAME[g]}</span><div class="pt-sbar">${d.bins.map((c,i)=>`<div class="pt-sg" style="width:${(100*c/t).toFixed(1)}%;background:${NWCOL[i]};color:${i>1?'#111':'#fff'}" tabindex="0" ${tip(`${NAME[g]} · ${d.labels[i]}: ${c} of ${d.n} members read${sh(c,d.n)}`)}><b>${Math.round(100*c/t)}%</b><small>${c}</small></div>`).join('')}</div></div>`;
    if(d.top?.length)o+=`<p class="pt-top">Richest: ${esc(d.top.map(x=>`${x.name} (${money(x.mid)})`).join(', '))}</p>`;
  }
  return o+legend(D.labels.map((l,i)=>[NWCOL[i],l]))+(D.qq&&R.qq?`<h3 class="pt-qqh">Rank for rank: the same spot in each party</h3>${netWorthQQ(D,R)}<p class="pt-qqn">Each dot compares the same rank in both parties, from the 5th to the 98th percentile. On the dashed line the two parties match; above it Republicans are richer at that rank, below it Democrats are. Both scales grow tenfold per gridline, and members at zero or in debt (negative net worth) sit on the bottom edge, and the hover shows the real figure.</p>`:'');
}
// Stocks held: one square per member, darker for bigger portfolios.
const SHADE=[.14,.4,.7,1];
export function stockWaffle(D,R){
  const one=(g,d)=>`<div><h3 style="color:${VAR[g]}">${NAME[g]} <small>${d.n} members read</small></h3><div class="pt-wf">${d.bins.map((c,i)=>Array.from({length:c},()=>`<i style="background:${VAR[g]};opacity:${SHADE[i]}" ${tip(`${NAME[g]} · ${d.labels[i]==='None'?'no stocks':d.labels[i]+' stocks'}: ${c} of ${d.n} members read${sh(c,d.n)}`)}></i>`).join('')).join('')}</div></div>`;
  return `<div class="pt-wf2">${one('D',D)}${one('R',R)}</div>`+legend(D.labels.map((l,i)=>['var(--ink-2)',l==='None'?'No stocks':l]).map(([c,l],i)=>[`color-mix(in srgb, var(--ink-2) ${Math.round(SHADE[i]*100)}%, transparent)`,l]));
}
// Trades by month: both parties on one chart and scale, each average dotted; the current month is partial (dashed segment).
const MON='JFMAMJJASOND';
export function tradesChart(D,R){
  const W=900,H=280,L=40,RM=78,B=40,mx=Math.max(...D.bins,...R.bins)*1.1||1;
  const x=i=>L+i*(W-L-RM)/11,y=v=>H-B-v/mx*(H-B-20);
  let o=`<svg viewBox="0 0 ${W} ${H}" class="pt-sv" role="img" aria-label="Trades by month for each party, with each average">`;
  const step=mx>120?50:20;
  for(let t=0;t<=mx;t+=step)o+=`<line x1="${L}" x2="${W-RM}" y1="${y(t)}" y2="${y(t)}" stroke="var(--line)"/><text x="${L-8}" y="${y(t)+4}" text-anchor="end" fill="var(--muted)" font-size="12">${t}</text>`;
  for(const [g,d] of [['D',D],['R',R]]){
    const n=d.bins.length-1,done=d.bins.slice(0,n);
    if(d.avg!=null)o+=`<line x1="${L}" x2="${W-RM}" y1="${y(d.avg)}" y2="${y(d.avg)}" style="stroke:${VAR[g]}" stroke-dasharray="2 5" stroke-width="2" opacity=".9"/><text x="${W-RM+6}" y="${y(d.avg)+4}" style="fill:${VAR[g]}" font-size="12" font-weight="700">avg ${d.avg}</text>`;
    o+=`<path d="${curve(done.map((v,i)=>[x(i),y(v)]))}" fill="none" style="stroke:${VAR[g]}" stroke-width="2.5"/><path d="M${x(n-1)},${y(d.bins[n-1])} L${x(n)},${y(d.bins[n])}" style="stroke:${VAR[g]}" stroke-width="2.5" stroke-dasharray="3 4" fill="none"/>`;
    o+=d.bins.map((v,i)=>`<circle cx="${x(i)}" cy="${y(v)}" r="3.5" style="stroke:${VAR[g]}" fill="var(--surface)" stroke-width="2"/>`).join('');
  }
  const cw=(W-L-RM)/11;
  for(let i=0;i<12;i++)o+=`<rect class="pt-hit" x="${(x(i)-cw/2).toFixed(1)}" y="0" width="${cw.toFixed(1)}" height="${H-B}" ${tip(`${MONTHS[i]}${i===D.bins.length-1?' (so far)':''}: Democrats ${D.bins[i]} · Republicans ${R.bins[i]} (monthly average ${D.avg??'—'} and ${R.avg??'—'})`)}/>`;
  const pk=D.peak;if(pk&&pk.count>=(R.peak?.count||0))o+=`<text x="${x(pk.month)-8}" y="${y(pk.count)-4}" text-anchor="end" fill="var(--ink)" font-size="12">${MONTHS[pk.month].slice(0,3)}: ${pk.count}</text>`;
  else if(R.peak)o+=`<text x="${x(R.peak.month)-8}" y="${y(R.peak.count)-6}" text-anchor="end" fill="var(--ink)" font-size="12">${MONTHS[R.peak.month].slice(0,3)}: ${R.peak.count}</text>`;
  for(let i=0;i<12;i++)o+=`<text x="${x(i)}" y="${H-14}" text-anchor="middle" fill="var(--muted)" font-size="12">${MON[i]}</text>`;
  return o+'</svg>'+legend([[VAR.D,'Democrats'],[VAR.R,'Republicans']])+`<p class="pt-hcap">Dotted lines are each party's average of the completed months. ${[D,R].map((d,i)=>d.peak?`${NAME[i?'R':'D']}' busiest month: ${MONTHS[d.peak.month]} (${d.peak.count}${d.peak.by>=d.peak.count/2?`, ${d.peak.by} by ${esc(d.peak.name)}`:''})`:'').filter(Boolean).join('. ')}.</p>`;
}
// A score: range bars on one 0 to 100 axis: thin line = the middle 80% of graded members, thick bar = the middle half, white tick = median.
// Box plots, standing up (0 at the bottom, 100 at the top), one per party on a shared scale: box = middle half, line = median,
// whiskers = the furthest members within 1.5 box-heights of the box, rings beyond them = outliers; every graded member is a dot
// (hover for the name). Dots are spread sideways by a fixed rule so a rebuild draws the same picture.
const qnt=(a,f)=>{const i=(a.length-1)*f,lo=Math.floor(i),hi=Math.min(lo+1,a.length-1);return a[lo]+(a[hi]-a[lo])*(i-lo);};
export function boxStats(vals){
  const v=[...vals].sort((a,b)=>a-b);if(!v.length)return null;
  const q1=qnt(v,.25),med=qnt(v,.5),q3=qnt(v,.75),fence=1.5*(q3-q1),lo=v.find(x=>x>=q1-fence),hi=[...v].reverse().find(x=>x<=q3+fence);
  return {q1,med,q3,lo,hi,n:v.length};
}
export function boxPlots(D,R,{unit='graded'}={}){
  const W=460,H=400,L=44,T=14,B=34,y=v=>H-B-v/100*(H-B-T),cx={D:L+(W-L)*.27,R:L+(W-L)*.73},bw=64;
  let o=`<svg class="pt-bp" viewBox="0 0 ${W} ${H}" role="img" aria-label="Box plots, Democrats and Republicans">`;
  for(const t of [0,25,50,75,100])o+=`<line x1="${L}" x2="${W-8}" y1="${y(t)}" y2="${y(t)}" stroke="var(--line)"/><text x="${L-8}" y="${y(t)+4}" text-anchor="end" font-size="11" fill="var(--ink-2)">${t}</text>`;
  // All graded members of both parties together: one dotted line across the plot at their median.
  const all=[...(D.pts||[]),...(R.pts||[])].map(p=>p[1]),ab=boxStats(all);
  if(ab)o+=`<line x1="${L}" x2="${W-8}" y1="${y(ab.med)}" y2="${y(ab.med)}" stroke="var(--ink-2)" stroke-width="2" stroke-dasharray="2 5" stroke-linecap="round" tabindex="0" ${tip(`All of Congress (${ab.n} graded): median ${Math.round(ab.med*10)/10}, middle half ${Math.round(ab.q1)}–${Math.round(ab.q3)}`)}/><text x="${W-10}" y="${y(ab.med)-6}" text-anchor="end" font-size="11" fill="var(--ink)" stroke="var(--surface)" stroke-width="4" paint-order="stroke">Congress median ${Math.round(ab.med)}</text>`;
  for(const [g,d] of [['D',D],['R',R]]){
    const pts=d.pts||[],b=boxStats(pts.map(p=>p[1]));if(!b)continue;const x=cx[g],c=VAR[g];
    // A dot takes its own grade's color on the site (A+ teal-green through yellow and orange to F red); its party is the box and the label.
    o+=pts.map(([name,v],i)=>{const out=v<b.lo||v>b.hi,jit=(((i*37)%17)/16-.5)*(bw+56),gc=GRADE_COLOR[gradeKey(v)]||c;
      return `<circle class="${out?'pt-out':'pt-dot'}" cx="${(x+jit).toFixed(1)}" cy="${y(v).toFixed(1)}" r="${out?5:3.5}" fill="${out?'transparent':gc}" fill-opacity="${out?1:.45}" stroke="${gc}" stroke-width="${out?2.5:0}" stroke-opacity=".75" pointer-events="all" tabindex="0" ${tip(`${name}: ${Math.round(v*10)/10}, grade ${gradeMark(v)}${out?' (outlier)':''}`)}/>`;}).join('');
    o+=`<line x1="${x}" x2="${x}" y1="${y(b.hi)}" y2="${y(b.lo)}" stroke="${c}" stroke-width="2"/><line x1="${x-14}" x2="${x+14}" y1="${y(b.hi)}" y2="${y(b.hi)}" stroke="${c}" stroke-width="2"/><line x1="${x-14}" x2="${x+14}" y1="${y(b.lo)}" y2="${y(b.lo)}" stroke="${c}" stroke-width="2"/>`;
    o+=`<rect x="${x-bw/2}" y="${y(b.q3)}" width="${bw}" height="${Math.max(2,y(b.q1)-y(b.q3))}" rx="3" fill="${c}" fill-opacity=".12" pointer-events="stroke" stroke="${c}" stroke-width="2" tabindex="0" ${tip(`${NAME[g]}: median ${Math.round(b.med)} · middle half ${Math.round(b.q1)}–${Math.round(b.q3)} · typical range ${Math.round(b.lo)}–${Math.round(b.hi)} (${b.n} ${unit})`)}/><line x1="${x-bw/2}" x2="${x+bw/2}" y1="${y(b.med)}" y2="${y(b.med)}" stroke="var(--ink)" stroke-width="3" pointer-events="none"/>`;
    o+=`<text x="${x}" y="${H-10}" text-anchor="middle" font-size="13" font-weight="700" fill="${c}">${NAME[g]}</text>`;
  }
  return o+'</svg>'+legend([['var(--ink)','Line: median. Box: middle half'],['var(--ink-2)','Whiskers: furthest member within 1.5 box-heights'],['var(--ink-2)','Dotted line: median of all graded members of Congress'],['transparent','Ring: outlier. Dot: one member, colored by their grade'],...[['A+','Ap'],['A','A'],['B','B'],['C','C'],['D','D'],['F','F']].map(([l,k])=>[GRADE_COLOR[k],l])]);
}
const MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
// Race: donuts, with the biggest share (White) in the middle.
export function donutHTML(party,name){
  const tot=party.total;let acc=0;const st=[];
  for(const s of party.slices){st.push(`${COLORS[s.key]||'#888'} ${(acc/tot*360).toFixed(1)}deg ${((acc+s.count)/tot*360).toFixed(1)}deg`);acc+=s.count;}
  const w=party.slices[0];
  return `<div class="pt-dn"><div class="pt-ring" role="img" aria-label="${esc(name)} racial makeup" data-donut="${esc(JSON.stringify(party.slices.map(x=>[`${name} · ${x.label}: ${x.count} of ${tot} (${Math.round(100*x.count/tot)}%)`,x.count/tot])))}" style="background:conic-gradient(${st.join(',')})"><div><b>${pct(w.count,tot)}</b><small>${esc(SHORT[w.key]||w.label)}</small></div></div></div>`;
}
const SCORE_NOTE='Each dot is one member; hover for the name. Only people with a grade are drawn (the rest are unknown, not zero).';
// The chamber filter: both chambers, or the House alone, or the Senate alone (public/party-compare.json's byChamber).
export const CHAMBERS=[['both','Both chambers'],['H','House'],['S','Senate']];
export function partiesHTML(d,chamber='both'){
  const one=chamber!=='both'&&d?.byChamber?.[chamber]?chamber:null;
  const full=d;
  if(one)d={...d,parties:d.byChamber[one].parties,race:null,left:d.byChamber[one].left};
  if(!d?.parties?.D||!d?.parties?.R)return `<section class="section"><div class="page-eyebrow">PARTIES</div><h1>Democrats vs. Republicans</h1><p class="intro">The numbers for this page haven't been built yet.</p></section>`;
  const D=d.parties.D,R=d.parties.R,rows=[];
  rows.push(sec('Demographics'));
  const gd=D.gender.women+D.gender.men,gr=R.gender.women+R.gender.men;
  rows.push(row('Women','Gender from the public congress-legislators file',big(D.gender.women,`(${pct(D.gender.women,gd)})`),big(R.gender.women,`(${pct(R.gender.women,gr)})`),[D.gender.women/gd,R.gender.women/gr]));
  rows.push(row('Men','',big(D.gender.men,`(${pct(D.gender.men,gd)})`),big(R.gender.men,`(${pct(R.gender.men,gr)})`),[D.gender.men/gd,R.gender.men/gr]));
  rows.push(row('Average age',`Median ${D.age.median} vs ${R.age.median}. From birth dates, as of ${esc(d.built)}`,big(D.age.mean,'years'),big(R.age.mean,'years')));
  if(D.dist?.age&&R.dist?.age)rows.push(distRow('Show how ages are spread',agePyramid(D.dist.age,R.dist.age,D.age,R.age),'Each bar is 5 years of age, as of the build date. Bars share one scale.'));
  if(one)rows.push(row('Racial makeup','The Congressional Research Service publishes race counts for all of Congress, not by chamber, so this is unknown for one chamber. Switch to Both chambers to see it',`<b class="pt-unk">Unknown</b>`,`<b class="pt-unk">Unknown</b>`));
  if(d.race){
    const rp=d.race.parties,sl=g=>rp[g].slices;
    const nums=g=>`<ul class="pt-rnums">${sl(g).map(x=>`<li><span>${esc(x.label)}</span><b>${pct(x.count,rp[g].total)}</b><em>${x.count}</em></li>`).join('')}</ul>`;
    rows.push(`<tr class="pt-racerow"><th scope="row">Racial makeup<small>${esc(d.race.source)}, as of ${esc(d.race.asOf)}. <a href="${esc(d.race.url)}" target="_blank" rel="noopener">Source</a>. The site holds no race data and never infers it from names or photos. ${esc(d.race.note)}</small></th><td class="pt-d">${nums('D')}</td><td class="pt-r">${nums('R')}</td></tr>`);
    rows.push(`<tr class="pt-dist"><td colspan="3"><details><summary>Show racial makeup as donut charts</summary><div class="pt-hcols"><div class="pt-d">${donutHTML(rp.D,'Democrats')}</div><div class="pt-r">${donutHTML(rp.R,'Republicans')}</div></div>${legend(rp.D.slices.map(x=>[COLORS[x.key],x.label]))}</details></td></tr>`);
  }
  rows.push(sec('Money'));
  rows.push(row('Net worth, typical member (median)',`Midpoint of each member's disclosed range. Read for ${D.netWorth.n} Democrats and ${R.netWorth.n} Republicans`,big(money(D.netWorth.median)),big(money(R.netWorth.median)),[D.netWorth.median,R.netWorth.median]));
  rows.push(row('Net worth, average','A few very rich members pull this up, which is why the median leads',big(money(D.netWorth.avg)),big(money(R.netWorth.avg)),[D.netWorth.avg,R.netWorth.avg]));
  if(D.dist?.netWorth&&R.dist?.netWorth)rows.push(distRow('Show how net worth is spread',netWorthBars(D.dist.netWorth,R.dist.netWorth),'Share of members in each wealth band, by the midpoint of the range on their disclosure. Bands grow tenfold. Members with no readable disclosure, or a range with no upper limit, are left out.'));
  rows.push(row('PAC money raised this cycle',`All PACs, FEC committee summaries; ${D.pac.n} Democrats and ${R.pac.n} Republicans on file`,big(money(D.pac.total),`(${money(D.pac.avg)} each)`),big(money(R.pac.total),`(${money(R.pac.avg)} each)`),[D.pac.avg,R.pac.avg]));
  rows.push(row('Corporate PAC money','Part of the PAC money above: the share given by corporate PACs. FEC bulk files',big(money(D.corporatePac.total),`(${money(D.corporatePac.avg)} each)`),big(money(R.corporatePac.total),`(${money(R.corporatePac.avg)} each)`),[D.corporatePac.avg,R.corporatePac.avg]));
  rows.push(row('Members who own individual stocks',"From each member's latest annual disclosure",big(D.stocks.owners,`of ${D.stocks.read} read (${pct(D.stocks.owners,D.stocks.read)})`),big(R.stocks.owners,`of ${R.stocks.read} read (${pct(R.stocks.owners,R.stocks.read)})`),[D.stocks.owners/(D.stocks.read||1),R.stocks.owners/(R.stocks.read||1)]));
  rows.push(row('Stock holdings listed','',big(num(D.stocks.holdings),`(${D.stocks.perOwner??'—'} per owner)`),big(num(R.stocks.holdings),`(${R.stocks.perOwner??'—'} per owner)`)));
  if(D.dist?.stocks&&R.dist?.stocks)rows.push(distRow('Show how many stocks members hold',stockWaffle(D.dist.stocks,R.dist.stocks),"One square per member whose disclosure was read; darker means more individual stocks on the latest annual disclosure (funds and bonds are not counted)."));
  rows.push(row(`Members who traded in ${esc(D.trades.since.slice(0,4))}`,`Official trade reports since Jan. 1`,big(D.trades.traders,`of ${D.trades.checked}`),big(R.trades.traders,`of ${R.trades.checked}`)));
  rows.push(row(`Trades reported in ${esc(D.trades.since.slice(0,4))}`,"Stocks, bonds and funds together; the filing doesn't always say which",big(num(D.trades.count),`(${D.trades.buys} buys, ${D.trades.sales} sales)`),big(num(R.trades.count),`(${R.trades.buys} buys, ${R.trades.sales} sales)`),[D.trades.count,R.trades.count]));
  if(D.dist?.trades&&R.dist?.trades)rows.push(distRow('Show trades month by month',tradesChart(D.dist.trades,R.dist.trades),'Official trade reports so far this year by the date of the trade (stocks, bonds and funds together). A tall point can be one member\'s long list.'));
  rows.push(sec('Average scores'));
  for(const [k,label,note] of SCORE_ROWS){
    const cell=s=>{
      if(!s||s.avg==null)return k==='unbought'?`<b class="pt-unk">Unknown</b> <span>not saved to the site's files yet</span>`:`<b class="pt-unk">Unknown</b> <span>${s&&s.of?`${s.graded} of ${s.of} graded`:'no one graded yet'}</span>`;
      const v=k==='ideology'?`${s.avg>0?'+':s.avg<0?'−':''}${Math.abs(Math.round(s.avg))}`:Math.round(s.avg);
      return `<b>${v}</b> <span>${s.graded} of ${s.of} graded</span>${s.graded<FEW?' <em>few graded</em>':''}`;
    };
    const a=D.scores[k],b=R.scores[k],bm=d.sources?.bmi;
    const note2=k==='unbought'&&bm&&a?.avg==null?`Worked out on the computer that runs the app from its saved disclosures, so it can't be averaged here. ${bm.ready} of ${bm.members} members have what it needs (counted ${esc(bm.built)})`:note;
    rows.push(row(label,note2,cell(a),cell(b),k!=='ideology'&&a?.avg!=null&&b?.avg!=null?[a.avg,b.avg]:null));
    if(k==='ideology'&&D.dist?.ideology&&R.dist?.ideology)rows.push(distRow('Show how ideology is spread',ideologyGraph(D.dist.ideology,R.dist.ideology),'Both parties on the −100 to +100 scale, counting only members with an Ideology position. Dashed lines are medians. Ideology is a position, not a grade.'));
    else if(D.dist?.[k]&&R.dist?.[k])rows.push(distRow(`Show how ${label} is spread`,boxPlots(D.dist[k],R.dist[k]),SCORE_NOTE));
  }
  const ind=[...D.independents,...R.independents];
  return `<section class="section pt">
  <div class="page-eyebrow">PARTIES</div><h1>Democrats vs. Republicans, by the numbers</h1>
  <p class="intro">The two parties side by side on who they are, how they're funded and how they trade, and how the six scores average out. These describe groups of people; nothing here is a grade for a party.</p>
  <p class="pt-who"><span><b>Counted:</b> everyone in Congress now, including ${D.lostSeats+R.lostSeats} members who lost in November and serve until Jan. 3, 2027.</span>${ind.length?`<span><b>Independents</b> count with the party they caucus with: ${esc(D.independents.join(' and '))}${D.independents.length&&R.independents.length?' with the Democrats; ':D.independents.length?' with the Democrats.':''}${R.independents.length?`${esc(R.independents.join(' and '))} with the Republicans.`:''}</span>`:''}</p>
  ${full?.byChamber?`<div class="pt-filter" role="radiogroup" aria-label="Chambers"><span>Show</span>${CHAMBERS.map(([k,l])=>`<button type="button" role="radio" data-chamber="${k}" aria-checked="${(one||'both')===k}">${l}</button>`).join('')}</div>`:''}
  <div class="tablewrap pt-wrap"><table class="pt-table"><colgroup><col class="pt-c0"><col><col></colgroup>
  <thead><tr><th></th><th class="pt-d">Democrats<small>${one?`${D.members} ${one==='H'?'House':'Senate'} members`:`${D.members} members · ${D.house} House, ${D.senate} Senate`}</small></th><th class="pt-r">Republicans<small>${one?`${R.members} ${one==='H'?'House':'Senate'} members`:`${R.members} members · ${R.house} House, ${R.senate} Senate`}</small></th></tr></thead>
  <tbody>${rows.join('')}</tbody></table></div>
  <div class="pt-note"><b>How to read the blanks.</b> A score average counts only people who have a grade; "34 of 263 graded" means the other ${263-34} are still unknown, not zero. Net worth and stocks come from disclosures read so far (${D.netWorth.unread} Democrats and ${R.netWorth.unread} Republicans are not read yet, and ${D.netWorth.open} and ${R.netWorth.open} more filed ranges with no upper limit). The members who lost in November have no scores or money on the site, so they count only in the demographics.
  <ul><li><b>Big Money Independence</b> shows as unknown: it is worked out on the computer that runs the app, and its scores are not saved to the site's files yet.</li><li>Net worth leaves out a home that earns no income, and each filing is a range, so these are midpoints.</li></ul>
  <span class="pt-asof">Built ${esc(d.built)}. Scores as of ${esc(d.sources?.scores||'')}, corporate PACs through ${esc(d.sources?.corporatePacs||'')}.</span></div>
  </section>`;
}
// Hover (and focus, and tap) tooltips for the graphs: any element with data-tip, and a donut by the angle of the pointer.
export function attachTips(root){
  const box=document.createElement('div');box.className='pt-tip';box.setAttribute('role','tooltip');box.hidden=true;root.appendChild(box);
  const put=(t,x,y)=>{box.textContent=t;box.hidden=false;const w=box.offsetWidth,h=box.offsetHeight;box.style.left=`${Math.max(8,Math.min(x+14,innerWidth-w-8))}px`;box.style.top=`${y+18+h>innerHeight?Math.max(8,y-h-12):y+18}px`;};
  const textAt=(el,e)=>{
    const d=el.closest?.('[data-donut]');
    if(d){const r=d.getBoundingClientRect(),a=((Math.atan2(e.clientY-(r.top+r.height/2),e.clientX-(r.left+r.width/2))*180/Math.PI+90)%360+360)%360/360;let acc=0;for(const [t,f] of JSON.parse(d.dataset.donut)){acc+=f;if(a<=acc+1e-9)return t;}return null;}
    return el.closest?.('[data-tip]')?.dataset.tip||null;
  };
  const move=e=>{const t=textAt(e.target,e);if(t)put(t,e.clientX,e.clientY);else box.hidden=true;};
  root.addEventListener('pointermove',move);root.addEventListener('pointerdown',move);
  root.addEventListener('pointerleave',()=>{box.hidden=true;});
  root.addEventListener('focusin',e=>{const el=e.target.closest?.('[data-tip]');if(el){const r=el.getBoundingClientRect();put(el.dataset.tip,r.left+r.width/2,r.top+r.height/2);}});
  root.addEventListener('focusout',()=>{box.hidden=true;});
  document.addEventListener('keydown',e=>{if(e.key==='Escape')box.hidden=true;});
  return box;
}
export async function renderParties(app){
  document.title='Democrats vs. Republicans · CivicTrace';
  document.body.dataset.page='parties';
  app.innerHTML='<section class="section"><p class="intro">Loading…</p></section>';
  const d=await fetch('/party-compare.json',{cache:'no-cache'}).then(r=>r.ok?r.json():null).catch(()=>null);
  const draw=chamber=>{
    app.innerHTML=partiesHTML(d,chamber);
    const sec=app.querySelector('.pt');if(!sec)return;
    attachTips(sec);
    sec.querySelectorAll('[data-chamber]').forEach(b=>b.addEventListener('click',()=>{const y=scrollY;draw(b.dataset.chamber);scrollTo(0,y);app.querySelector(`[data-chamber="${b.dataset.chamber}"]`)?.focus({preventScroll:true});}));
  };
  draw('both');
}
