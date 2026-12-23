// The red dots for updated numbers (public/changes.js has the rules): the menu, a profile's score cards, facts and tabs, and a
// strip and dot on the figure itself. Seen state is per browser (localStorage), as for the new-grades dot.
import {activeChanges,menuDots,pageChanges,pageNotes,tabChanges,newestAt,chipText,FIGURES,NAV_PAGES} from './changes.js';
const KEY='pl-change-seen';
const getSeen=()=>{try{return JSON.parse(localStorage.getItem(KEY)||'{}')||{};}catch{return {};}};
const putSeen=(k,at)=>{if(!at)return;try{const s=getSeen();if(!s[k]||at>s[k]){s[k]=at;localStorage.setItem(KEY,JSON.stringify(s));}}catch{}};
const today=()=>new Date().toLocaleDateString('en-CA');
let FILE=null;const load=()=>FILE||=fetch('/changes.json',{cache:'no-cache'}).then(r=>r.ok?r.json():null).catch(()=>null);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const dot=label=>{const d=document.createElement('span');d.className='nav-dot';d.setAttribute('role','img');d.setAttribute('aria-label',label);return d;};
function setDot(el,on,label){
  if(!el)return;let host=el.querySelector(':scope > .has-dot.chg-dot');
  if(on&&!host&&el.querySelector('.has-dot'))return; // the new-grades dot is already there
  if(on&&!host){host=document.createElement('span');host.className='chg-dot';host.append(...el.childNodes);host.append(dot(label));el.append(host);}
  else if(!on&&host){host.querySelector('.nav-dot')?.remove();el.replaceChildren(...host.childNodes);}
}
let visit=null,lastKey='',lastAt=0;
// Called on every route change. profile: the person's id when it's a profile page; tab: the profile's tab.
export async function changeDots(profile,tab){
  // The route can run twice for one visit (a tab opened, a hash set again): the second run keeps what the first one showed.
  const key=`${profile}|${tab}|${location.hash}`,again=key===lastKey&&Date.now()-lastAt<8000;lastKey=key;lastAt=Date.now();
  if(again&&visit){decorate();return;}
  const file=await load(),act=activeChanges(file,today()),seen=getSeen();
  const active=document.querySelector('#nav a.active'),nav=profile?null:(NAV_PAGES.includes(active?.dataset.route)?active.dataset.route:null);
  const v=visit={profile,tab,act,items:[],tabs:new Map(),notes:[]};
  if(nav){v.notes=pageNotes(act,nav,seen);putSeen('nav:'+nav,newestAt(pageChanges(act,nav)));}
  const dots=menuDots(act,{...getSeen()});
  for(const p of NAV_PAGES)setDot(document.querySelector(`#nav a[data-route="${p}"]`),dots[p]&&p!==nav,'Numbers updated');
  if(profile){
    for(const t of new Set(Object.values(FIGURES).map(f=>f.tab).filter(Boolean))){
      const ch=tabChanges(act,profile,t,seen);if(!ch.length)continue;
      if(tab===t){v.items.push(...ch);putSeen(`tab:${profile}:${t}`,newestAt(ch));}
      else v.tabs.set(t,ch);
    }
  }
  decorate();
}
// Idempotent: runs again as the page draws (the profile tabs fill in after the route runs).
export function decorate(){
  const v=visit;if(!v)return;const app=document.getElementById('app');if(!app)return;
  // One dot per menu item: the new-grades dot (Rankings) already says something changed.
  for(const a of document.querySelectorAll('#nav a'))if(a.querySelector('.has-dot'))setDot(a,false);
  if(v.notes.length&&!app.querySelector('.chg-note'))
    app.insertAdjacentHTML('afterbegin',`<div class="cv-new chg-note" role="status">${v.notes.map(t=>`<div><b>${esc(t)}</b></div>`).join('')}</div>`);
  if(!v.profile)return;
  const tabs=document.getElementById('tabs');
  if(tabs)for(const b of tabs.querySelectorAll('button[data-tab]'))setDot(b,v.tabs.has(b.dataset.tab),'Numbers updated');
  // The overview's score cards: a dot, "Updated" and the old figure, from the newest unseen change on that card's score.
  const unseenCard=label=>[...v.tabs.values()].flat().filter(e=>FIGURES[e.key].card===label).sort((a,b)=>a.at<b.at?1:-1)[0];
  for(const g of app.querySelectorAll('.hc-gt')){
    const e=unseenCard(g.querySelector('.hc-gl')?.textContent.trim()),ex=g.querySelector('.chg-card');
    if(e&&!ex){g.classList.add('chg');g.insertAdjacentHTML('beforeend',`<span class="chg-card"><span class="chg-pill">${chipText(e)}</span><span class="chg-was">was ${esc(e.from)}</span></span>`);}
    else if(!e&&ex){ex.remove();g.classList.remove('chg');}
  }
  // The overview's campaign boxes.
  for(const f of app.querySelectorAll('.profile-fact')){
    const label=f.querySelector('span')?.textContent.trim(),e=v.items.find(i=>FIGURES[i.key].fact===label);
    if(e&&!f.classList.contains('chg-fact')){f.classList.add('chg-fact');f.insertAdjacentHTML('beforeend',`<span class="chg-was" title="${esc(chipText(e))}">${esc(chipText(e))} · was ${esc(e.from)}</span>`);}
  }
  const strip=v.items.filter(e=>!FIGURES[e.key].fact);
  if(strip.length&&!app.querySelector('.chg-strip')){
    const html=`<div class="chg-strip" role="status">${strip.map(e=>`<div><span class="chg-pill">${chipText(e)}</span><b>${esc(FIGURES[e.key].label)}</b> <s>${esc(e.from)}</s> <span aria-hidden="true">→</span><span class="sr-only">now</span> ${esc(e.to)}</div>`).join('')}</div>`;
    const anchor=app.querySelector('.st2-parts')||app.querySelector('#pane>*:first-child');
    if(anchor)anchor.insertAdjacentHTML('beforebegin',html);
  }
  for(const d of app.querySelectorAll('.st2-part'))
    for(const e of v.items)if(FIGURES[e.key].pane&&d.querySelector('.st2-part-n')?.textContent.trim().startsWith(FIGURES[e.key].pane))d.classList.add('chg-part');
}
