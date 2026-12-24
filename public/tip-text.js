// A plain hover text drawn as a card: "Title: first fact · next fact · next fact" becomes a bold title with one line per fact.
// A short text with no " · " and no title stays one line. The same card on every chart, in the Parties page and in the profile.
// The numbers and dates a reader looks for are bold: money (and a range, "or more"), percents, "N days", dates, late / never.
const KEY=/(\$[\d.,]+[KMB]?(?:\s*(?:to|–|-)\s*\$?[\d.,]+[KMB]?)?(?: or more)?|\d[\d,.]*%|\d+ days?|\d{1,2} [A-Z][a-z]{2} \d{4}|\b(?:bought|sold|exchanged)\b(?: [A-Z]{1,5}\b)?|\b(?:late|never|nothing)\b)/g;
// A party or a person leading a fact is bold and followed by a colon ("Democrats 38" -> "Democrats: 38"); the number keeps its style.
const WHO=/^((?:Democrats?|Republicans?|Independents?|Democratic|Republican)(?=:| [\d$−–-])|[A-Z][\w.'’-]+(?: [A-Z][\w.'’-]+)+(?: \([DRI]\))?(?=:))(:?)(?= |$)/;
function bold(el,text){
  const w=WHO.exec(text);
  if(w){const b=document.createElement('b');b.className='tt-who';b.textContent=w[1]+':';el.append(b);text=text.slice(w[0].length);}
  let i=0;for(const m of text.matchAll(KEY)){if(m.index>i)el.append(text.slice(i,m.index));const b=document.createElement('b');b.textContent=m[0];el.append(b);i=m.index+m[0].length;}
  if(i<text.length)el.append(text.slice(i));return el;}
export function fillTipText(box,text){
  const mk=(cls,x)=>{const e=document.createElement('div');e.className=cls;e.textContent=x;return e;};
  const parts=String(text).split(' · ').map(s=>s.trim()).filter(Boolean);
  if(!parts.length){box.textContent=text;return;}
  const m=/^(.{1,60}?): (.+)$/.exec(parts[0]);
  const title=m?m[1]:parts.length>1?parts[0]:null,lines=m?[m[2],...parts.slice(1)]:parts.length>1?parts.slice(1):parts;
  box.classList.add('tip-lines');box.classList.remove('tip-card');box.replaceChildren();
  if(title)box.append(mk('tt-t',title));
  for(const l of lines)box.append(bold(mk('tt-l',''),l));
}
// A name with a description (an organization on the page): the name as the title, the description under it.
export function fillTipNamed(box,name,text){
  const mk=(cls,x)=>{const e=document.createElement('div');e.className=cls;e.textContent=x;return e;};
  box.classList.add('tip-lines');box.classList.remove('tip-card');box.replaceChildren(mk('tt-t',name));
  const l=mk('tt-l','');bold(l,text);box.append(l);
}
