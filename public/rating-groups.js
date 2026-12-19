// The Rating Groups page (#rating-groups, a tab beside Trackers; mockup approved Dec. 19, 2026): every interest group whose
// scorecard the site follows (public/group-ratings.json), in columns by lean (Liberal, Nonpartisan, Conservative) and rows by
// the issue the group rates. Shown only: no grade uses it. Unknown is not none: a group whose scorecard hasn't been read
// shows as "not read yet", never as a group with a clean or empty record.
// ratingGroupsModel and ratingGroupsHTML are pure so the tests can run them; renderRatingGroups mounts the page.
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const LEANS=[['liberal','Liberal'],['none','Nonpartisan'],['conservative','Conservative']];
export const ISSUE_ORDER=['Overall','Taxes & spending','Labor','Guns','Abortion','Environment','Civil rights','Immigration','Seniors','Family & religion','Money in politics','Animal welfare','Crypto & tech','Israel, Palestine & Iran','Policing','Marijuana','Bipartisanship'];
const leanKey=l=>l==='liberal'||l==='conservative'?l:'none';
export function ratingGroupsModel(file){
  const groups=Object.entries(file?.groups||{}).map(([key,g])=>({key,org:g.org,issue:g.issue,lean:leanKey(g.lean),url:g.url||'',year:g.year??null,
    read:!!g.rated,matched:g.matched||0,rated:g.rated||0,status:g.status||(g.rated?'read':'unread')}));
  const issues=[...ISSUE_ORDER.filter(i=>groups.some(g=>g.issue===i)),...[...new Set(groups.map(g=>g.issue))].filter(i=>!ISSUE_ORDER.includes(i)).sort()];
  const count=Object.fromEntries(LEANS.map(([k])=>[k,groups.filter(g=>g.lean===k).length]));
  return {groups,issues,count,total:groups.length,read:groups.filter(g=>g.read).length,
    cell:(issue,lean)=>groups.filter(g=>g.issue===issue&&g.lean===lean).sort((a,b)=>b.read-a.read||b.matched-a.matched||a.org.localeCompare(b.org))};
}
// The group's name carries data-rating, so the same hover card as on the politician pages (public/orgs.js: its lean from where its money goes,
// and who it is and what its scorecard rates) opens on it: app.js paintLean fills it in after the page is drawn.
const chip=g=>`<span class="rg-chip${g.read?'':' off'}"><i aria-hidden="true"></i><span data-rating="${esc(g.key)}">${esc(g.org)}</span> <em>${g.read?g.matched:'not read yet'}</em></span>`;
export function ratingGroupsHTML(file){
  const m=ratingGroupsModel(file);
  const rows=m.issues.map(i=>`<div class="rg-issue">${esc(i)}</div>`+LEANS.map(([k,w])=>{const l=m.cell(i,k);
    return `<div class="rg-cell${l.length?'':' empty'}" data-lean="${w}">${l.length?l.map(chip).join(''):'<span class="rg-empty" aria-label="none on the list">—</span>'}</div>`;}).join('')).join('');
  return `<section class="section"><div class="kicker">Rating Groups</div><h1>Who rates Congress, and from where</h1>
    <p class="intro rg-note">The ${m.total} interest groups whose scorecards the site follows, by where they lean and what issue they rate. Shown beside the Ideology tab, never part of a grade. Ratings are read for ${m.read} of them so far.</p>
    <div class="rg-key"><span><i class="on"></i>Ratings read; the number is how many members we matched</span><span><i class="offk"></i>On the list, scorecard not read yet</span></div>
    <div class="rg-grid"><div class="rg-hd"></div>${LEANS.map(([k,w])=>`<div class="rg-hd ${k}">${w} <small>${m.count[k]} group${m.count[k]===1?'':'s'}</small></div>`).join('')}${rows}</div>
    <p class="small muted" style="margin-top:10px">Hover or tap a group's name for who it is, what it rates and where its money goes (the same card as on the politician pages). A group's lean is how it describes itself or is widely classed, not our judgment.</p></section>`;
}
export function renderRatingGroups(app,file){
  document.title='Rating Groups · CivicTrace';
  app.innerHTML=ratingGroupsHTML(file);
}
