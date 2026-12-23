// The red dots for updated numbers (public/changes.js has the rules): the People menu, the profile's score card and tab, and
// a strip and dot on the figure itself. Seen state is per browser (localStorage), as for the new-grades dot.
import {activeChanges,menuDot,tabChanges,isUnseen,digestText,chipText,FIGURES} from './changes.js';
const KEY='pl-change-seen';
const getSeen=()=>{try{return JSON.parse(localStorage.getItem(KEY)||'{}')||{};}catch{return {};}};
const putSeen=(k,at)=>{if(!at)return;try{const s=getSeen();if(!s[k]||at>s[k]){s[k]=at;localStorage.setItem(KEY,JSON.stringify(s));}}catch{}};
const today=()=>new Date().toLocaleDateString('en-CA');
let FILE=null;const load=()=>FILE||=fetch('/changes.json',{cache:'no-cache'}).then(r=>r.ok?r.json():null).catch(()=>null);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const dot=label=>{const d=document.createElement('span');d.className='nav-dot';d.setAttribute('role','img');d.setAttribute('aria-label',label);return d;};
function setDot(el,on,label){
  if(!el)return;let host=el.querySelector(':scope > .has-dot.chg-dot');
  if(on&&!host){host=document.createElement('span');host.className='has-dot chg-dot';host.append(...el.childNodes);host.append(dot(label));el.append(host);}
  else if(!on&&host){host.querySelector('.nav-dot')?.remove();el.replaceChildren(...host.childNodes);}
}
let visit=null;
// Called on every route change. page: the route or profile id; tab: the profile's tab; isProfile: page is a person.
export async function changeDots(page,tab,isProfile){
  const file=await load(),act=activeChanges(file,today()),seen=getSeen();
  visit={page,tab,isProfile,act,items:[],tabs:new Map(),digests:[],stamp:Math.random()};
  const v=visit,nav=document.querySelector('#nav a[data-route="home"]');
  const dotOn=menuDot(act,seen);
  if(page==='home'){
    v.digests=act.digests.filter(d=>isUnseen(d.at,seen['nav:people']));
    const all=[...act.people,...act.digests].reduce((m,e)=>e.at>m?e.at:m,'');putSeen('nav:people',all);setDot(nav,false);
  }else setDot(nav,dotOn,'Numbers updated');
  if(isProfile){
    for(const t of new Set(Object.values(FIGURES).map(f=>f.tab))){
      const ch=tabChanges(act,page,t,seen);if(!ch.length)continue;
      if(tab===t){v.items.push(...ch);putSeen(`tab:${page}:${t}`,ch.reduce((m,e)=>e.at>m?e.at:m,''));}
      else v.tabs.set(t,ch);
    }
  }
  decorate();
}
// Idempotent: runs again as the page draws (the profile tabs fill in after the route runs).
export function decorate(){
  const v=visit;if(!v)return;const app=document.getElementById('app');if(!app)return;
  if(v.page==='home'&&v.digests.length&&!app.querySelector('.chg-note'))
    app.insertAdjacentHTML('afterbegin',`<div class="cv-new chg-note" role="status">${v.digests.map(d=>`<div><b>${esc(digestText(d))}</b></div>`).join('')}</div>`);
  if(!v.isProfile)return;
  const tabs=document.getElementById('tabs');
  if(tabs)for(const b of tabs.querySelectorAll('button[data-tab]'))setDot(b,v.tabs.has(b.dataset.tab),'Numbers updated');
  for(const g of app.querySelectorAll('.hc-gt')){
    const label=g.querySelector('.hc-gl')?.textContent.trim(),f=Object.entries(FIGURES).find(([,x])=>x.tab==='showsup'&&label==='Effectiveness');
    const on=!!f&&v.tabs.has('showsup'),ex=g.querySelector('.chg-card');
    if(on&&!ex){
      const e=[...v.tabs.get('showsup')].sort((a,b)=>a.at<b.at?1:-1)[0];
      g.classList.add('chg');g.insertAdjacentHTML('beforeend',`<span class="chg-card"><span class="chg-pill">${chipText(e)}</span><span class="chg-was">${esc('was '+e.from)}</span></span>`);
    }else if(!on&&ex){ex.remove();g.classList.remove('chg');}
  }
  if(v.items.length){
    const parts=app.querySelector('.st2-parts');
    if(parts&&!app.querySelector('.chg-strip'))
      parts.insertAdjacentHTML('beforebegin',`<div class="chg-strip" role="status">${v.items.map(e=>`<div><span class="chg-pill">${chipText(e)}</span><b>${esc(FIGURES[e.key].label)}</b> <s>${esc(e.from)}</s> <span aria-hidden="true">→</span><span class="sr-only">now</span> ${esc(e.to)}</div>`).join('')}</div>`);
    for(const d of app.querySelectorAll('.st2-part'))
      for(const e of v.items)if(d.querySelector('.st2-part-n')?.textContent.trim().startsWith(FIGURES[e.key].pane))d.classList.add('chg-part');
  }
}
