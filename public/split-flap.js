// The split-flap reveal (approved Dec. 15, 2026, from the mockup: "build it"). When a profile opens, the numbers on the
// six score tiles and on the Net worth / Stocks held / Stock trades boxes flip like an old airport departures board and
// land on the real value.
//   - The real value is in the page the whole time, in a visually hidden span, so screen readers, find-in-page and copy
//     read it; the flaps are aria-hidden decoration.
//   - Only a figure flips: a grade letter, a +/− sign, digits. "Not graded yet", "Provisional", "Not read yet", "None" and
//     the like stay plain text, so an unread record never looks like it has a number.
//   - A device that asks for reduced motion gets no animation. A row below the screen waits until it is on screen.
//   - It runs once per opening of a profile (app.js): switching tabs and coming back to Overview doesn't replay it.
export const FLAP={step:62,delay:250,tileGap:90,charGap:2,base:7,tileGrow:2};
// What a character may flip through on its way to the real one. null: it never flips (a "$", a "~", an "M", a ".").
export const flipSet=(ch,letters)=>/\d/.test(ch)?'0123456789':/[+−-]/.test(ch)?' +−':letters&&/[A-F]/.test(ch)?'ABCDF':null;
// Whether a piece of text is a figure worth flipping: a grade (A+, D−), a signed lean (−97), a percent (34.7%), or any
// text with a digit (a dollar range, a count).
export const isFigure=(text,kind)=>kind==='tile'?/^(?:[A-F][+−]?|[+−-]?\d+|\d+(?:\.\d+)?%)$/.test(text.trim()):/\d/.test(text);
// The run of characters one cell flips through, ending on `ch`: n flips drawn from its set.
export function runFor(ch,set,n){const at=set.indexOf(ch);return Array.from({length:n},(_,k)=>set[(((at-(n-1-k))%set.length)+set.length*50)%set.length]);}

const reduced=()=>typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;

function build(el,tileIdx,kind,o){
  const letters=kind==='tile';
  const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);const nodes=[];
  for(let n;(n=walker.nextNode());)if(n.nodeValue.trim())nodes.push(n);
  if(!nodes.length)return [];
  const runs=[];let idx=0;
  const sr=document.createElement('span');sr.className='sf-sr';sr.textContent=el.textContent;
  for(const node of nodes){
    const frag=document.createDocumentFragment();
    for(const ch of node.nodeValue){
      const set=flipSet(ch,letters);
      const cell=document.createElement('span');cell.className='sf-cell'+(set?'':' sf-static');cell.setAttribute('aria-hidden','true');
      cell.innerHTML=`<span class="sf-sizer"></span><span class="sf-half sf-up"></span><span class="sf-half sf-down"></span><span class="sf-half sf-leaf-up"></span><span class="sf-half sf-leaf-down"></span>`;
      cell.querySelector('.sf-sizer').textContent=ch;
      for(const h of cell.querySelectorAll('.sf-half'))h.textContent=ch;
      frag.append(cell);
      if(set){
        const n=o.base+tileIdx*o.tileGrow+idx*o.charGap+Math.floor(Math.random()*3);
        runs.push({cell,seq:runFor(ch,set,n)});idx++;
      }
    }
    node.replaceWith(frag);
  }
  el.prepend(sr);
  el.classList.add('sf-on');
  // When every flap in this figure has landed, drop the layers and the hidden copy: each card keeps just its one character,
  // so the figure reads, selects and copies as the plain value again.
  let left=runs.length;
  const settle=()=>{if(--left>0)return;sr.remove();for(const c of el.querySelectorAll('.sf-cell')){const ch=c.querySelector('.sf-sizer').textContent;c.textContent=ch;c.removeAttribute('aria-hidden');}};
  for(const r of runs)r.settle=settle;
  if(!runs.length){sr.remove();for(const c of el.querySelectorAll('.sf-cell'))c.removeAttribute('aria-hidden');}
  return runs;
}

function play({cell,seq,settle},delay,step){
  const [up,down,leafUp,leafDown]=cell.querySelectorAll('.sf-half');
  let cur=seq[0];up.textContent=down.textContent=cur;leafUp.style.visibility=leafDown.style.visibility='hidden';
  let k=1;
  const tick=()=>{
    if(k>=seq.length){cell.classList.add('sf-done');settle?.();return;}
    const next=seq[k++];
    up.textContent=next;leafUp.textContent=cur;down.textContent=cur;leafDown.textContent=next;
    leafUp.style.visibility=leafDown.style.visibility='visible';
    leafUp.animate([{transform:'rotateX(0deg)'},{transform:'rotateX(-90deg)'}],{duration:step/2,easing:'ease-in',fill:'forwards'});
    leafDown.animate([{transform:'rotateX(90deg)'},{transform:'rotateX(0deg)'}],{duration:step/2,delay:step/2,easing:'ease-out',fill:'forwards'})
      .onfinish=()=>{down.textContent=next;leafUp.style.visibility=leafDown.style.visibility='hidden';cur=next;tick();};
  };
  setTimeout(tick,delay);
}

// Flip the figures inside `root`. kind 'tile': the score tiles' .hc-gv figures; kind 'wealth': the .pw-v values.
export function splitFlap(root,kind='tile',opts={}){
  if(!root||reduced()||typeof IntersectionObserver==='undefined')return;
  const o={...FLAP,...opts};
  const sel=kind==='tile'?'.hc-gv > b:not(.hc-prov), .hc-gv > span:not(.hc-ng)':'.pw-v';
  const items=[...root.querySelectorAll(sel)].filter(el=>!el.classList.contains('sf-on')&&isFigure(el.textContent,kind));
  if(!items.length)return;
  const group=el=>el.closest(kind==='tile'?'.hc-gt':'.profile-fact');
  const groups=[...new Set(items.map(group))];
  const plans=items.map(el=>({el,tile:groups.indexOf(group(el))}));
  const start=()=>{for(const {el,tile} of plans){const runs=build(el,tile,kind,o);for(const r of runs)play(r,o.delay+tile*o.tileGap,o.step);}};
  // Wait until the row is on screen (a phone shows the tiles below the header), then flip.
  const io=new IntersectionObserver(es=>{if(es.some(e=>e.isIntersecting)){io.disconnect();start();}},{threshold:.4});
  io.observe(root);
}
