// The trust pages (since Dec. 16, 2026): About, What the grades are not, Corrections, Privacy, Terms and Contact.
// Routes #about, #disclaimer, #corrections, #privacy, #terms, #contact (public/app.js calls renderTrust). Plain wording, drafted for a
// lawyer's review before launch; this is not legal advice. Numbers that change are read from public/legal-checks.json, not typed here.
export const CONTACT_EMAIL='maktrnka@gmail.com';
export const REPLY_DAYS=5;
export const LAST_UPDATED='Dec. 15, 2026';
export const TRUST_KEYS=['about','disclaimer','corrections','privacy','terms','contact'];
const TABS=[['about','About'],['disclaimer','What the grades are not'],['corrections','Corrections'],['privacy','Privacy'],['terms','Terms'],['contact','Contact']];
const mail=(subject)=>`<a href="mailto:${CONTACT_EMAIL}${subject?`?subject=${encodeURIComponent(subject)}`:''}">${CONTACT_EMAIL}</a>`;
const head=(on,eyebrow,title,lede)=>`<section class="hero tp-hero"><div class="asof">${eyebrow}</div><h1>${title}</h1><p class="lede">${lede}</p>
  <nav class="tp-nav" aria-label="About CivicTrace">${TABS.map(([k,t])=>`<a href="#${k}"${k===on?' class="on" aria-current="page"':''}>${t}</a>`).join('')}</nav></section>`;
const esc=x=>String(x).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const draft='<p class="small muted">This page is a plain-language draft, not legal advice.</p>';
const PAGES={
about:()=>({title:'About',html:head('about','About','About CivicTrace','What this site is, where every number comes from, and what it will not claim.')+`
<section class="section prose tp-body"><h2>What it does</h2>
<p>CivicTrace grades every member of Congress, and those about to join it, on six scores: Ideology, Trustworthy, Effectiveness, Big Money Independence, Ethics Record and Working Families First. Each is worked out from public records and statements, and each grade links to the record it came from.</p>
<div class="tp-grid"><div class="card"><h3>Public records only</h3><p class="small">FEC filings, House and Senate roll calls, Congress.gov, ethics committee reports, court records and linked reporting.</p></div>
<div class="card"><h3>No sponsors</h3><p class="small">No affiliation with any campaign, party or PAC. Nothing here is a voting recommendation.</p></div>
<div class="card"><h3>Evidence first</h3><p class="small">A grade needs a minimum of evidence. Below it a number shows as provisional, with no letter and no ranking.</p></div></div>
<h2>Who runs it</h2><p>CivicTrace is run by its owner, who answers every correction personally. Write to ${mail()}. It was called Public Ledger before launch.</p>
<h2>How a grade is built</h2><p>Each score has a written method. A record that has not been read yet shows as <b>unknown</b> or <b>waiting</b>, never as a clean record. <a href="#method">Full methodology</a> · <a href="#method-log">Change log</a></p>
<div class="tp-foot"><a href="#disclaimer">What the grades are not</a><a href="#corrections">Report a mistake</a></div></section>`}),
disclaimer:()=>({title:'What the grades are not',html:head('disclaimer','Please read','What the grades are not','The short version, in plain English.')+`
<section class="section prose tp-body"><div class="tp-box"><b>This is not legal advice, financial advice or a voting recommendation.</b> It is a reading of public records by an automated process with human review, and it can be wrong.</div>
<h2>Five things a grade does not mean</h2><ol>
<li><b>Money is not proof of a vote.</b> A donation shown next to a vote does not mean one caused the other.</li>
<li><b>"Allegedly" is not a finding.</b> An unresolved allegation or open investigation is labeled that way and counts for less than a confirmed finding. A case closed without a finding is shown as closed.</li>
<li><b>Not graded is not zero.</b> It means too little evidence so far. Provisional numbers carry no letter.</li>
<li><b>Same name is not same person.</b> Matching a person to a record is the hardest step. The site guards against namesakes, but it can still get one wrong. <a href="#corrections">Tell us</a> and it is fixed.</li>
<li><b>Dated, not live.</b> Each figure shows its as-of date. Filings are amended, and a record can change after we read it.</li></ol>
${draft}</section>`}),
corrections:()=>({title:'Corrections and right of reply',html:head('corrections','Right of reply','Corrections and right of reply','If a record is wrong, or is about someone else, tell us. This is how it gets fixed.')+`
<section class="section prose tp-body"><h2>Who can ask</h2><p>Anyone: a member of Congress or their staff, a candidate, a namesake, or a reader.</p>
<h2>How</h2><p>Email ${mail('Correction')} with the person's page, the record in question, and what is wrong. A link or document helps.</p>
<h2>What happens</h2><div class="tp-grid">
<div class="card"><h3>1. Reply</h3><p class="small">You hear back within ${REPLY_DAYS} business days.</p></div>
<div class="card"><h3>2. Check</h3><p class="small">The record is re-read against its source. A record that looks like a wrong match is taken out of the grade while it is checked.</p></div>
<div class="card"><h3>3. Fix or reply</h3><p class="small">A fix is logged in the public <a href="#method-log">change log</a>. If the record stays, your reply can be shown beside it.</p></div></div>
<h2>What we do not change</h2><p>We do not remove a correctly read public record because it is unflattering. We do correct it, or add context, when it is wrong or incomplete.</p>
<div class="tp-ex" id="tp-why"></div>${draft}</section>`,after:async el=>{try{const d=await fetch('/legal-checks.json').then(r=>r.json());const p=Object.values(d.people||{});const n=p.length,c=p.filter(x=>x&&x.cases&&x.cases.length).length;
  el.innerHTML=`<b>Why this matters.</b> The latest legal-record check (${d.built}) covered ${n.toLocaleString()} people and found at least one case for ${c.toLocaleString()} of them. Each was matched by name, age, committee and treasurer rules. A wrong match is the worst error this site can make.`;}catch{el.remove();}},afterSel:'#tp-why'}),
privacy:()=>({title:'Privacy',html:head('privacy','Privacy','Privacy','What the site does and does not collect.')+`
<section class="section prose tp-body"><div class="tp-box"><b>Short version:</b> there are no accounts and no sign-in, and the site has no analytics, advertising or tracking cookies.</div>
<h2>What stays in your browser</h2><p>My alignment saves your priorities in your own browser (local storage). They are never sent to the site. The "new" dots remember what you last saw the same way. Clearing the site's data in your browser removes both.</p>
<h2>What other companies see</h2><ul class="list"><li><b>Nobody else loads on our pages.</b> Fonts, photos and data all come from this site, not from Google or any other third party. Links to sources open the source's own site, which has its own privacy rules.</li>
<li><b>Hosting.</b> The site runs on Cloudflare. Like any host, it keeps standard request logs (the page requested and the visitor's IP address) for as long as Cloudflare's service keeps them.</li></ul>
<h2>What we do not do</h2><p>We set no tracking cookies, and we do not sell or share visitor data. If you email a correction, we use your message and address only to answer it.</p>
<p class="small muted">Checked against the site's code on Dec. 15, 2026.</p>${draft}</section>`}),
terms:()=>({title:'Terms of use',html:head('terms','Terms','Terms of use','Plain-language rules for using the site and its data.')+`
<section class="section prose tp-body"><ol>
<li><b>Free to use with credit and a link.</b> You may quote and share CivicTrace's grades, scores, charts and written analysis, free of charge, if you credit CivicTrace and link to the page you used.</li>
<li><b>Records from other sources keep their own rules.</b> The grades sit on public records that other people publish, and some carry legal limits that stay with you if you copy them out of the site. Information about individual donors taken from FEC reports may not be sold or used to solicit money or for any commercial purpose (52 U.S.C. §30111(a)(4)). Members' financial disclosure reports, including their stock trades, may not be used for any commercial purpose other than by news and communications media, for credit ratings, or to solicit money (5 U.S.C. §13107(c)). Each linked source has its own terms; check them before you reuse its records.</li>
<li><b>No warranty.</b> The site is provided as is. Records can be incomplete, late or wrong.</li>
<li><b>Not advice.</b> See <a href="#disclaimer">what the grades are not</a>.</li>
<li><b>Be kind to the site.</b> No automated requests that slow it down for others.</li>
<li><b>Changes.</b> These terms may change, and the date below will change with them.</li></ol>
<h2 id="credits">Credits</h2>
<ul class="list">
<li><b>LegiScan</b> state bill data, licensed <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>. Source: <a href="https://legiscan.com/" target="_blank" rel="noopener">LegiScan</a>.</li>
<li><b>Open States</b> state legislators and votes (public-domain data), from <a href="https://openstates.org/" target="_blank" rel="noopener">Open States</a>.</li>
<li><b>GDELT Project</b> news links, from <a href="https://www.gdeltproject.org/" target="_blank" rel="noopener">the GDELT Project</a>.</li>
<li><b>Lobbying filings</b> from <a href="https://lda.gov/" target="_blank" rel="noopener">LDA.gov</a>, read on the dates shown on each figure. The Senate Office of Public Records cannot vouch for the data or for any analysis made from it after it was retrieved from LDA.gov.</li>
<li><b>President's stock trades:</b> Data: Disclosed Capitol, <a href="https://github.com/disclosedcapitol/executive-branch-trades" target="_blank" rel="noopener">executive-branch-trades</a>, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>; changes are described on the Ethics tab.</li>
<li><b>Nonprofit filings</b> from <a href="https://projects.propublica.org/nonprofits/" target="_blank" rel="noopener">ProPublica's Nonprofit Explorer</a> and the IRS.</li>
<li><b>State and territory flags</b> on the person cards are from <a href="https://commons.wikimedia.org/" target="_blank" rel="noopener">Wikimedia Commons</a>. They are in the public domain, except the Mississippi flag (2020), which its designers released for free use.</li>
<li><b>Member IDs and committees</b> from <a href="https://github.com/unitedstates/congress-legislators" target="_blank" rel="noopener">congress-legislators</a>; official portraits from <a href="https://github.com/unitedstates/images" target="_blank" rel="noopener">unitedstates/images</a>.</li>
<li><b>Also read from</b> the FEC, Congress.gov, GovInfo, the House Clerk, the Senate, SEC EDGAR, USAspending, SAM.gov, the Federal Register and court records via CourtListener.</li></ul>
<div id="tp-photos"></div>
<p>Last updated ${LAST_UPDATED}. Questions: ${mail()}.</p>${draft}</section>`,after:async el=>{try{
  const d=(await fetch('/portraits/index.json').then(r=>r.json())).people||{};
  const names=window.PORTRAIT_NAMES||(()=>id=>id);
  const rows=Object.entries(d).filter(([,v])=>v&&v.credit&&!/^Official (congressional|presidential) portrait \(public domain/.test(v.credit)&&!/^Photo supplied by the site's editor/.test(v.credit)).map(([id,v])=>`<li><b>${esc(names(id))}</b>: ${esc(v.credit)}</li>`);
  el.innerHTML=`<h2 id="photo-credits">Photo credits</h2><p>Official congressional portraits are in the public domain (via <a href="https://github.com/unitedstates/images" target="_blank" rel="noopener">unitedstates/images</a>). Other photos, with background removed for this site:</p><ul class="list">${rows.join('')}</ul><p class="small">Photos supplied by the site's editor are used with the editor's permission. Cut-out versions of Creative Commons photos are shared under the same license as the original.</p>`;}catch{el.remove();}},afterSel:'#tp-photos'}),
contact:()=>({title:'Contact',html:head('contact','Contact','Contact','One address for corrections, press and everything else.')+`
<section class="section prose tp-body"><div class="tp-grid"><div class="card"><h3>Corrections</h3><p>${mail('Correction')}</p><p class="small">Put the person's name in the subject. You will hear back within ${REPLY_DAYS} business days. <a href="#corrections">How it works</a></p></div>
<div class="card"><h3>Press and everything else</h3><p>${mail()}</p></div></div></section>`})};
export function renderTrust(app,key){
  const p=PAGES[key]();document.title=`${p.title} · CivicTrace`;app.innerHTML=p.html;
  if(p.after&&app.querySelector(p.afterSel))p.after(app.querySelector(p.afterSel));
}
