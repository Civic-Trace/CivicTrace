// The Parties page (#parties, since Dec. 24, 2026): Democrats and Republicans side by side on who they are (gender, age, race), their
// money (net worth, PAC money, stocks, trades) and the average of each of the six scores. The numbers are worked out by
// scripts/party-compare.mjs into public/party-compare.json; partiesHTML is pure so the tests can run it, renderParties mounts it.
// An independent counts with the party they caucus with. A score average counts only people with a grade and says how many that
// is (unknown is not zero); net worth, stocks and trades count only people whose disclosures were read, and say how many that is.
// Race is the Congressional Research Service's published count (the site holds none of its own and never infers it).
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const money=n=>{if(n==null)return '—';const a=Math.abs(n);return a>=1e9?`$${(a/1e9).toFixed(1)}B`:a>=1e6?`$${(a/1e6).toFixed(1)}M`:a>=1e3?`$${Math.round(a/1e3)}K`:`$${Math.round(a)}`;};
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
const sec=t=>`<tr class="pt-sec"><th colspan="3">${esc(t)}</th></tr>`;
const big=(v,small='')=>`<b>${v}</b>${small?` <span>${small}</span>`:''}`;
// A histogram of one party's spread (public/party-compare.json dist), bars on a scale shared by both parties so they compare.
// Skew: a long tail on the right (+) or the left (−); near 0 is even.
const skewWords=(sk,lo,hi)=>sk==null?'':Math.abs(sk)<.3?'fairly even':sk>0?`a longer tail toward ${hi}`:`a longer tail toward ${lo}`;
// A smooth line through the tops of the bars (Catmull-Rom turned into Bezier curves), in a 100 x 100 box with 0 at the bottom.
export function linePath(bins,mx){
  if(!mx||bins.length<2)return '';
  const P=bins.map((c,i)=>[100*(i+.5)/bins.length,100-100*c/mx]),f=n=>n.toFixed(2);
  let d=`M${f(P[0][0])},${f(P[0][1])}`;
  for(let i=0;i<P.length-1;i++){
    const p0=P[i-1]||P[i],p1=P[i],p2=P[i+1],p3=P[i+2]||P[i+1];
    const c1=[p1[0]+(p2[0]-p0[0])/6,p1[1]+(p2[1]-p0[1])/6],c2=[p2[0]-(p3[0]-p1[0])/6,p2[1]-(p3[1]-p1[1])/6];
    const cl=y=>Math.min(100,Math.max(0,y));
    d+=` C${f(c1[0])},${f(cl(c1[1]))} ${f(c2[0])},${f(cl(c2[1]))} ${f(p2[0])},${f(p2[1])}`;
  }
  return d;
}
export function histHTML(d,mx,cls,o){
  const n=d.bins.length,total=d.bins.reduce((t,x)=>t+x,0);
  const bars=d.bins.map((c,i)=>{const a=d.lo+i*d.step,b=a+d.step;return `<span class="pt-hs" title="${o.fmt(a)} to ${o.fmt(b)}: ${c}"><i class="pt-hb ${cls}" style="height:${mx?Math.round(100*c/mx):0}%"></i></span>`;}).join('');
  const line=`<svg class="pt-hline ${cls}" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="${linePath(d.bins,mx)}"/></svg>`;
  const med=d.median!=null?d.median:null;
  const sk=d.skew==null?'':` · skew ${d.skew>0?'+':d.skew<0?'−':''}${Math.abs(d.skew)}, ${skewWords(d.skew,o.loWord,o.hiWord)}`;
  return `<div class="pt-hist"><div class="pt-hbars" role="img" aria-label="${esc(o.label)}: ${total} people${med!=null?`, median ${o.fmt(med)}`:''}">${bars}${line}${med!=null?`<u class="pt-med" style="left:${Math.min(100,Math.max(0,100*(med-d.lo)/(d.hi-d.lo)))}%"></u>`:''}</div>
  <div class="pt-haxis">${o.ticks.map(t=>`<span style="left:${100*(t-d.lo)/(d.hi-d.lo)}%">${o.fmt(t)}</span>`).join('')}</div>
  <p class="pt-hcap">${total} people${med!=null?` · median ${o.fmt(med)}`:''}${sk}</p></div>`;
}
// Bars with a label under each (net worth bands, stock counts, months). line: draws the smooth line across the tops too.
export function catHTML(d,mx,cls,o){
  const total=d.bins.reduce((t,x)=>t+x,0);
  const bars=d.bins.map((c,i)=>`<span class="pt-hs" title="${esc(d.labels[i])}: ${c}"><i class="pt-hb ${cls}" style="height:${mx?Math.round(100*c/mx):0}%"></i></span>`).join('');
  const line=o.line?`<svg class="pt-hline ${cls}" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="${linePath(d.bins,mx)}"/></svg>`:'';
  const labs=d.labels.map((l,i)=>`<span class="pt-cl" style="width:${100/d.labels.length}%">${esc(o.short?o.short(l,i):l)}</span>`).join('');
  const vals=d.bins.map(c=>`<span class="pt-cv" style="width:${100/d.bins.length}%">${c}</span>`).join('');
  const avg=o.avgLine&&d.avg!=null&&mx?`<u class="pt-avg" style="bottom:${Math.min(100,100*d.avg/mx).toFixed(1)}%"><em>avg ${d.avg}/mo</em></u>`:'';
  return `<div class="pt-hist"><div class="pt-hbars" role="img" aria-label="${esc(o.label)}: ${total} in all${d.avg!=null&&o.avgLine?`, average ${d.avg} a month`:''}">${bars}${line}${avg}</div><div class="pt-clabs">${labs}</div>${o.counts?`<div class="pt-clabs pt-cvals">${vals}</div>`:''}<p class="pt-hcap">${o.cap?o.cap(d):`${total} in all`}</p></div>`;
}
const distRow=(title,D,R,o)=>{
  const mx=Math.max(...D.bins,...R.bins);
  if(o.cats)return `<tr class="pt-dist"><td colspan="3"><details><summary>${esc(title)}</summary><div class="pt-hcols"><div class="pt-d">${catHTML(D,mx,'d',o)}</div><div class="pt-r">${catHTML(R,mx,'r',o)}</div></div><p class="pt-hnote">${esc(o.note)}</p></details></td></tr>`;
  return `<tr class="pt-dist"><td colspan="3"><details><summary>${esc(title)}</summary><div class="pt-hcols"><div class="pt-d">${histHTML(D,mx,'d',o)}</div><div class="pt-r">${histHTML(R,mx,'r',o)}</div></div><p class="pt-hnote">${esc(o.note)}</p></details></td></tr>`;
};
const IDEO={label:'Ideology spread',fmt:v=>`${v>0?'+':v<0?'−':''}${Math.abs(Math.round(v))}`,ticks:[-100,-50,0,50,100],loWord:'the left',hiWord:'the right',note:'Each bar is 10 points of the −100 to +100 scale, counting only people with an Ideology position; the line is the median. Bars share one height scale. Ideology is a position, not a grade.'};
const SCORE=(label,note)=>({label:`${label} spread`,fmt:v=>String(Math.round(v)),ticks:[0,25,50,75,100],loWord:'low scores',hiWord:'high scores',note});
const SCORE_NOTE='Each bar is 5 points of the 0 to 100 score, counting only people with a grade (others are unknown, not zero); the line across the tops smooths the bars and the dashed line is the median. Bars share one height scale.';
const NW={cats:true,line:true,label:'Net worth spread',counts:true,short:l=>l.replace('Under ','<').replace('$100K–$1M','$100K–1M').replace('$1M–$10M','$1M–10M'),
  cap:d=>`${d.n} read${d.top?.length?` · richest: ${esc(d.top.map(t=>`${t.name} (${money(t.mid)})`).join(', '))}`:''}`,
  note:'How many members fall in each band, by the midpoint of the range on their disclosure. Bands grow tenfold, so a few very rich members stay visible instead of vanishing. Members with no readable disclosure, or a range with no upper limit, are left out.'};
const STK={cats:true,line:true,label:'Stocks held',counts:true,cap:d=>`${d.n} read`,note:'Individual stocks listed on each member\'s latest annual disclosure (funds and bonds are not counted). Members whose disclosure is not read yet are left out.'};
const MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
const TRD={cats:true,line:true,avgLine:true,label:'Trades by month',short:l=>l.slice(0,1),
  cap:d=>d.peak?`${d.n} in all · busiest: ${MONTHS[d.peak.month]} (${d.peak.count}${d.peak.by>=d.peak.count/2?`, ${d.peak.by} by ${esc(d.peak.name)}`:''})`:`${d.n} in all`,
  note:'Official trade reports so far this year, by the date of the trade (stocks, bonds and funds together). A tall bar can be one member\'s long list, so the busiest month names who is behind it. The dotted line is the average of the completed months, and the current month is partial.'};
const AGE={label:'Age spread',fmt:v=>String(Math.round(v)),ticks:[30,50,70,90],loWord:'younger',hiWord:'older',note:'Each bar is 5 years of age, as of the build date. Bars share one height scale.'};
export function pieHTML(party,name){
  const p=party,tot=p.total;let acc=0;const stops=[];
  for(const s of p.slices){const c=COLORS[s.key]||'#888';stops.push(`${c} ${(acc/tot*360).toFixed(2)}deg ${((acc+s.count)/tot*360).toFixed(2)}deg`);acc+=s.count;}
  return `<div class="pt-pie"><div class="pt-disc" role="img" aria-label="${esc(name)} racial makeup" style="background:conic-gradient(${stops.join(',')})"></div><ul>${
    p.slices.map(s=>`<li><i style="background:${COLORS[s.key]||'#888'}"></i><span><u>${esc(s.label)}</u><s>${esc(SHORT[s.key]||s.label)}</s></span><b>${pct(s.count,tot)}</b><em>${s.count}</em></li>`).join('')}</ul></div>`;
}
export function partiesHTML(d){
  if(!d?.parties?.D||!d?.parties?.R)return `<section class="section"><div class="page-eyebrow">PARTIES</div><h1>Democrats vs. Republicans</h1><p class="intro">The numbers for this page haven't been built yet.</p></section>`;
  const D=d.parties.D,R=d.parties.R,rows=[];
  rows.push(sec('Demographics'));
  const gd=D.gender.women+D.gender.men,gr=R.gender.women+R.gender.men;
  rows.push(row('Women','Gender from the public congress-legislators file',big(D.gender.women,`(${pct(D.gender.women,gd)})`),big(R.gender.women,`(${pct(R.gender.women,gr)})`),[D.gender.women/gd,R.gender.women/gr]));
  rows.push(row('Men','',big(D.gender.men,`(${pct(D.gender.men,gd)})`),big(R.gender.men,`(${pct(R.gender.men,gr)})`),[D.gender.men/gd,R.gender.men/gr]));
  rows.push(row('Average age',`Median ${D.age.median} vs ${R.age.median}. From birth dates, as of ${esc(d.built)}`,big(D.age.mean,'years'),big(R.age.mean,'years')));
  if(D.dist?.age&&R.dist?.age)rows.push(distRow('Show how ages are spread',D.dist.age,R.dist.age,AGE));
  if(d.race){
    const rp=d.race.parties,sl=g=>rp[g].slices;
    const nums=g=>`<ul class="pt-rnums">${sl(g).map(x=>`<li><span>${esc(x.label)}</span><b>${pct(x.count,rp[g].total)}</b><em>${x.count}</em></li>`).join('')}</ul>`;
    rows.push(`<tr class="pt-racerow"><th scope="row">Racial makeup<small>${esc(d.race.source)}, as of ${esc(d.race.asOf)}. <a href="${esc(d.race.url)}" target="_blank" rel="noopener">Source</a>. The site holds no race data and never infers it from names or photos. ${esc(d.race.note)}</small></th><td class="pt-d">${nums('D')}</td><td class="pt-r">${nums('R')}</td></tr>`);
    rows.push(`<tr class="pt-dist"><td colspan="3"><details><summary>Show racial makeup as pie charts</summary><div class="pt-hcols"><div class="pt-d">${pieHTML(rp.D,'Democrats')}</div><div class="pt-r">${pieHTML(rp.R,'Republicans')}</div></div></details></td></tr>`);
  }
  rows.push(sec('Money'));
  rows.push(row('Net worth, typical member (median)',`Midpoint of each member's disclosed range. Read for ${D.netWorth.n} Democrats and ${R.netWorth.n} Republicans`,big(money(D.netWorth.median)),big(money(R.netWorth.median)),[D.netWorth.median,R.netWorth.median]));
  rows.push(row('Net worth, average','A few very rich members pull this up, which is why the median leads',big(money(D.netWorth.avg)),big(money(R.netWorth.avg)),[D.netWorth.avg,R.netWorth.avg]));
  if(D.dist?.netWorth&&R.dist?.netWorth)rows.push(distRow('Show how net worth is spread',D.dist.netWorth,R.dist.netWorth,NW));
  rows.push(row('PAC money raised this cycle',`All PACs, FEC committee summaries; ${D.pac.n} Democrats and ${R.pac.n} Republicans on file`,big(money(D.pac.total),`(${money(D.pac.avg)} each)`),big(money(R.pac.total),`(${money(R.pac.avg)} each)`),[D.pac.avg,R.pac.avg]));
  rows.push(row('…of it, corporate PACs','FEC bulk files',big(money(D.corporatePac.total),`(${money(D.corporatePac.avg)} each)`),big(money(R.corporatePac.total),`(${money(R.corporatePac.avg)} each)`),[D.corporatePac.avg,R.corporatePac.avg]));
  rows.push(row('Members who own individual stocks',"From each member's latest annual disclosure",big(D.stocks.owners,`of ${D.stocks.read} read (${pct(D.stocks.owners,D.stocks.read)})`),big(R.stocks.owners,`of ${R.stocks.read} read (${pct(R.stocks.owners,R.stocks.read)})`),[D.stocks.owners/(D.stocks.read||1),R.stocks.owners/(R.stocks.read||1)]));
  rows.push(row('Stock holdings listed','',big(num(D.stocks.holdings),`(${D.stocks.perOwner??'—'} per owner)`),big(num(R.stocks.holdings),`(${R.stocks.perOwner??'—'} per owner)`)));
  if(D.dist?.stocks&&R.dist?.stocks)rows.push(distRow('Show how many stocks members hold',D.dist.stocks,R.dist.stocks,STK));
  rows.push(row(`Members who traded in ${esc(D.trades.since.slice(0,4))}`,`Official trade reports since Jan. 1`,big(D.trades.traders,`of ${D.trades.checked}`),big(R.trades.traders,`of ${R.trades.checked}`)));
  rows.push(row(`Trades reported in ${esc(D.trades.since.slice(0,4))}`,"Stocks, bonds and funds together; the filing doesn't always say which",big(num(D.trades.count),`(${D.trades.buys} buys, ${D.trades.sales} sales)`),big(num(R.trades.count),`(${R.trades.buys} buys, ${R.trades.sales} sales)`),[D.trades.count,R.trades.count]));
  if(D.dist?.trades&&R.dist?.trades)rows.push(distRow('Show trades month by month',D.dist.trades,R.dist.trades,TRD));
  rows.push(sec('Average scores'));
  for(const [k,label,note] of SCORE_ROWS){
    const cell=s=>{
      if(!s||s.avg==null)return `<b class="pt-unk">Unknown</b> <span>${s&&s.of?`${s.graded} of ${s.of} graded`:'no one graded yet'}</span>`;
      const v=k==='ideology'?`${s.avg>0?'+':s.avg<0?'−':''}${Math.abs(Math.round(s.avg))}`:Math.round(s.avg);
      return `<b>${v}</b> <span>${s.graded} of ${s.of} graded</span>${s.graded<FEW?' <em>few graded</em>':''}`;
    };
    const a=D.scores[k],b=R.scores[k];
    rows.push(row(label,note,cell(a),cell(b),k!=='ideology'&&a?.avg!=null&&b?.avg!=null?[a.avg,b.avg]:null));
    if(k==='ideology'&&D.dist?.ideology&&R.dist?.ideology)rows.push(distRow('Show how ideology is spread',D.dist.ideology,R.dist.ideology,IDEO));
    else if(D.dist?.[k]&&R.dist?.[k])rows.push(distRow(`Show how ${label} is spread`,D.dist[k],R.dist[k],SCORE(label,SCORE_NOTE)));
  }
  const ind=[...D.independents,...R.independents];
  return `<section class="section pt">
  <div class="page-eyebrow">PARTIES</div><h1>Democrats vs. Republicans, by the numbers</h1>
  <p class="intro">The two parties side by side on who they are, how they're funded and how they trade, and how the six scores average out. These describe groups of people; nothing here is a grade for a party.</p>
  <p class="pt-who"><span><b>Counted:</b> everyone in Congress now, including ${D.lostSeats+R.lostSeats} members who lost in November and serve until Jan. 3, 2027.</span>${ind.length?`<span><b>Independents</b> count with the party they caucus with: ${esc(D.independents.join(' and '))}${D.independents.length&&R.independents.length?' with the Democrats; ':D.independents.length?' with the Democrats.':''}${R.independents.length?`${esc(R.independents.join(' and '))} with the Republicans.`:''}</span>`:''}</p>
  <div class="tablewrap pt-wrap"><table class="pt-table"><colgroup><col class="pt-c0"><col><col></colgroup>
  <thead><tr><th></th><th class="pt-d">Democrats<small>${D.members} members · ${D.house} House, ${D.senate} Senate</small></th><th class="pt-r">Republicans<small>${R.members} members · ${R.house} House, ${R.senate} Senate</small></th></tr></thead>
  <tbody>${rows.join('')}</tbody></table></div>
  <div class="pt-note"><b>How to read the blanks.</b> A score average counts only people who have a grade; "34 of 263 graded" means the other ${263-34} are still unknown, not zero. Net worth and stocks come from disclosures read so far (${D.netWorth.unread} Democrats and ${R.netWorth.unread} Republicans are not read yet, and ${D.netWorth.open} and ${R.netWorth.open} more filed ranges with no upper limit). The members who lost in November have no scores or money on the site, so they count only in the demographics.
  <ul><li><b>Big Money Independence</b> shows as unknown: it is worked out on the computer that runs the app, not here.</li><li>Net worth leaves out a home that earns no income, and each filing is a range, so these are midpoints.</li></ul>
  <span class="pt-asof">Built ${esc(d.built)}. Scores as of ${esc(d.sources?.scores||'')}, corporate PACs through ${esc(d.sources?.corporatePacs||'')}.</span></div>
  </section>`;
}
export async function renderParties(app){
  document.title='Democrats vs. Republicans · CivicTrace';
  document.body.dataset.page='parties';
  app.innerHTML='<section class="section"><p class="intro">Loading…</p></section>';
  const d=await fetch('/party-compare.json',{cache:'no-cache'}).then(r=>r.ok?r.json():null).catch(()=>null);
  app.innerHTML=partiesHTML(d);
}
