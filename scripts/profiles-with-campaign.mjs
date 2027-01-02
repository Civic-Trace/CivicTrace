// Who has a campaign on file, for the builds that add up a member's money over time (build-money-periods.mjs and
// build-donor-periods.mjs). A full profile and a member-elect carry their campaign totals in public/research.json and
// public/members-elect.json. A basic profile (most of the site) has none there: its totals are the refresh's saved
// "campaign" record, which is data/seed/campaign.jsonl (the profile's own 2025–26 figures). Until Jan. 2, 2027 these builds
// read only the first two, so every basic profile (401 people) showed "Not read yet" under the time switch. Returns
// Map(id -> {id, camp: {receipts, cmteId}}); a person with no campaign figure above $0 is left out (unknown stays unknown).
import fs from 'node:fs';

// data/seed/campaign.jsonl -> Map(subject -> snapshot). Later lines win. A missing or unreadable file gives an empty map.
export function readSeedCampaign(file){
  const m=new Map();
  let text='';try{text=fs.readFileSync(file,'utf8');}catch{return m;}
  for(const l of text.split('\n')){if(!l)continue;let o;try{o=JSON.parse(l);}catch{continue;}if(o?.subject&&o.snapshot)m.set(o.subject,o.snapshot);}
  return m;
}
// research: public/research.json; elect: public/members-elect.json; seed: readSeedCampaign(); ids: every person id on the site
// (senate.json, house.json, members-elect.json). A seed record counts only under a person id in ids: the file also holds a few
// rows saved under an FEC candidate ID, which are not a person.
export function profilesWithCampaign({research,elect,seed,ids}){
  const out=new Map(),has=p=>Number(p?.camp?.receipts)>0;
  for(const p of [...(research?.members||[]),...(research?.cands||[]),...(elect?.members||[])])if(has(p)&&!out.has(p.id))out.set(p.id,p);
  for(const [id,s] of seed||[]){
    if(out.has(id)||(ids&&!ids.has(id))||!(Number(s?.receipts)>0))continue;
    out.set(id,{id,camp:{receipts:Number(s.receipts),cmteId:s.committee||s.id||null}});
  }
  return out;
}
// Every person id the site shows: senate.json, house.json and members-elect.json (read: file name under public/ -> parsed JSON).
export function siteIds(read){
  return new Set([...(read('senate.json').senators||[]),...(read('house.json').members||[]),...(read('members-elect.json').members||[])].map(p=>p.id));
}
