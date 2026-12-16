// The "Top 3 donors" card on the Big Money Independence tab, under "Bundled through groups" (since Dec. 16, 2026).
// Shown only: not part of any grade. Who gave the campaign the most, from records the site already keeps:
//   - Groups that pass gifts on (research.json "bundled"): the gifts from individuals the group collected and handed over,
//     plus the group's own PAC check, counted as one donor.
//   - PAC checks (the PAC lines, as the PACs-by-kind box reads them, without leadership PACs and politicians' committees).
// A donor's checks are added up. A PAC can give $5,000 for each election, so many PACs tie at the limit: a tie takes one
// place and its names are listed (not picked from, which would be arbitrary). Employers aren't ranked yet (the FEC's
// employer lines haven't been read); the card says so rather than leave them out silently.
import {pacKindsFor,short$} from './money-map.js';

const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const full$=n=>'$'+Math.round(n).toLocaleString('en-US');
const num=v=>Number.isFinite(Number(v))?Math.max(0,Number(v)):0;
const PLACES=3;
// Lines that aren't donors in their own right: the donation sites ActBlue and WinRed (they only pass individuals' gifts on),
// joint fundraising committees, and a candidate's own "nominee fund" (FEC committees with no ID on file are caught by name).
const SITES=new Set(['C00401224','C00694323']);
const notDonor=(name,t)=>SITES.has(t?.id)||t?.kind==='joint'||/\bnominee\b/i.test(name);

// opts: the same as moneyMap's (bundled, groups, categories, pacNames, pacType) plus conduits: research.json bundled.conduits
// ({key: [committee IDs]}). Returns null when the campaign has no FEC report yet, else
// {receipts, pacTotal, window, pacRead, tiers: [{a, list: [{name, a, kind, parts, id}]}], donors, leadOut}.
export function topDonors(s,opts={}){
  const c=s?.camp;if(!c||c.missing||!(num(c.receipts)>0))return null;
  const {bundled=null,groups={},conduits={},categories={},pacNames=[],pacType=null}=opts;
  const pk=pacKindsFor(s,{categories,pacNames,pacType,skip:notDonor}),donors=[],seen=new Set();
  // A group that passes gifts on: its routed gifts plus its own PAC check, one donor (and its PAC line is not listed again).
  for(const [k,v] of Object.entries(bundled||{})){
    const routed=num(v?.routed),direct=num(v?.direct),a=routed+direct;if(!(a>0))continue;
    const ids=k.startsWith('fec:')?[k.slice(4)]:(conduits[k]||[]);ids.forEach(i=>seen.add(i));
    donors.push({name:groups[k]||k,a,kind:'Group that passes on gifts',n:num(v?.n),
      parts:[routed>0&&`${full$(routed)} from ${num(v?.n).toLocaleString('en-US')} gifts it passed on`,direct>0&&`${full$(direct)} PAC check`].filter(Boolean).join(' + ')});
  }
  for(const kind of pk.kinds)for(const p of kind.pacs){
    if(p.id&&seen.has(p.id))continue;
    donors.push({name:p.name,a:p.a,kind:kind.label,parts:`${p.n} check${p.n===1?'':'s'}`,id:p.id||null});
  }
  donors.sort((x,y)=>y.a-x.a||x.name.localeCompare(y.name));
  // Places by amount: donors with the same amount share one place.
  const tiers=[];for(const d of donors){const t=tiers.at(-1);if(t&&Math.abs(t.a-d.a)<0.5)t.list.push(d);else tiers.push({a:d.a,list:[d]});}
  return {receipts:num(c.receipts),pacTotal:num(c.pac),window:s.pac?.window||null,pacRead:num(s.pac?.retrieved),pacLines:(s.pac?.rows||[]).length>0,
    tiers:tiers.slice(0,PLACES),donors:donors.length,leadOut:pk.lead};
}

const row=(t,i)=>{
  const one=t.list.length===1,d=t.list[0];
  const name=one?esc(d.name):`${t.list.length} PACs tied`;
  const names=t.list.slice(0,3).map(x=>esc(x.name)).join('; ')+(t.list.length>3?`; and ${t.list.length-3} more`:'');
  const sub=one?`${esc(d.kind)} · ${esc(d.parts)}`:`${full$(t.a)} each: ${names}`;
  return `<li><span class="td-rank">${i+1}</span><span class="td-name"><span class="td-head">${name}</span><span class="td-sub">${sub}</span></span><span class="td-amt num">${full$(t.a)}${one?'':'<small> each</small>'}</span></li>`;
};

export function topDonorsCard(s,opts={}){
  const r=topDonors(s,opts);if(!r)return '';
  const list=r.tiers.length?`<ol class="td-list">${r.tiers.map(row).join('')}</ol>`:'<p class="small muted">No gifts from groups or PACs read yet.</p>';
  const pacNote=r.pacLines?'':'<div class="note"><b>PAC checks not read yet.</b> Only the groups that passed on gifts are ranked until this campaign\'s PAC lines are read. This is a gap in what\'s been read, not a sign there are none.</div>';
  const from=r.window?`From the campaign's FEC reports, ${esc(r.window)}. `:'';
  return `<section class="st2-card td-card" id="top-donors"><header class="st2-ch"><span class="st2-ico" aria-hidden="true">💵</span><div><h3>Top 3 donors</h3><p>Who gave the campaign the most · not part of the grade</p></div></header>
    <dl class="td-tot"><div><dt>Total raised</dt><dd class="num">${short$(r.receipts)}</dd></div><div><dt>From PACs</dt><dd class="num">${short$(r.pacTotal)}</dd></div></dl>
    ${list}${pacNote}
    <p class="ti-from td-wait">Where individual donors work (by employer): not read yet.</p>
    <p class="ti-from">${from}A group that passes on gifts shows the gifts it collected from individuals plus its own PAC check.${r.leadOut>0?` Leadership PACs and politicians' committees (${short$(r.leadOut)}) are left out.`:''}</p>
    <details class="st2-acc"><summary>How this is counted</summary><ul class="st-src">
      <li><b>One line a donor:</b> all its checks added up. A group that passes on gifts counts the gifts it collected from individuals (the same ones listed under Bundled through groups) plus its own PAC check.</li>
      <li><b>Ties:</b> a PAC can give $5,000 for each election, so many PACs end at the same amount. A tie takes one place and the names are listed, never picked from.</li>
      <li><b>Left out:</b> leadership PACs and politicians' committees, as in PACs by kind; ActBlue and WinRed, joint fundraising committees and a candidate's own nominee fund, which pass money on and aren't donors in their own right. Individual donors aren't ranked, and employers aren't read yet.</li>
      <li>Giving shows who funded the campaign. It doesn't show why, or that money changed a vote. It isn't part of the Big Money Independence grade.</li></ul></details></section>`;
}
