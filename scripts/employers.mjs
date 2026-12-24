// Cleaning up the employer a donor typed on a gift (FEC itemized gifts), so the same company counts once and a
// non-answer is never counted as an employer. Merging is by the clean-up below and the ALIASES list only: two names
// are never merged for being similar.
import {createHash} from 'node:crypto';
export const TOP=10;

// What people write when they have no employer to give. Set aside (counted apart), never ranked.
const NONE=new Set(['NONE','N/A','NA','N A','NOT EMPLOYED','UNEMPLOYED','RETIRED','RETIREE','SELF','SELF EMPLOYED','SELFEMPLOYED','SELF-EMPLOYED','HOMEMAKER','HOME MAKER','HOUSEWIFE','STUDENT','DISABLED','NOT APPLICABLE','REQUESTED','INFORMATION REQUESTED','INFO REQUESTED','INFORMATION REQUESTED PER BEST EFFORTS','BEST EFFORTS','REFUSED','UNKNOWN','NONE NONE','NOT EMPLOYED NOT EMPLOYED','RETIRED RETIRED','SELF EMPLOYED SELF EMPLOYED','ATTORNEY','CONSULTANT','PHYSICIAN','INVESTOR','OWNER','FREELANCE','INDEPENDENT','INDEPENDENT CONTRACTOR','VOLUNTEER','HOUSEWIFE','NOT WORKING','WIDOW','ARTIST','WRITER','SELF-EMPLOYED','NO EMPLOYER','ENTREPRENEUR','BUSINESS OWNER','BUSINESSMAN','BUSINESSWOMAN','CEO','FOUNDER','PRIVATE INVESTOR','REAL ESTATE','REAL ESTATE INVESTOR','INVESTMENTS','INVESTMENT']);
// Company-name endings that don't make a different company.
const ENDINGS=/\b(INCORPORATED|INC|LLC|L L C|LLP|LP|L P|PLLC|PC|P C|CORP|CORPORATION|COMPANY|CO|LTD|LIMITED|PLC|NA|N A|USA|US|PBC)\b/g;
// The few large companies that people write several ways (checked against the FEC's own spellings). Key: the cleaned name.
const ALIASES={
  'GOOGLE':'Google','GOOGLE LLC':'Google','GOOGLE INC':'Google','ALPHABET':'Google','ALPHABET INC':'Google',
  'META':'Meta','META PLATFORMS':'Meta','FACEBOOK':'Meta',
  'AMAZON':'Amazon','AMAZON COM':'Amazon','AMAZON WEB SERVICES':'Amazon',
  'MICROSOFT':'Microsoft','MICROSOFT CORPORATION':'Microsoft','APPLE':'Apple','APPLE COMPUTER':'Apple',
  'DELTA AIR LINES':'Delta Air Lines','DELTA AIRLINES':'Delta Air Lines',
  'OPENAI':'OpenAI','OPEN AI':'OpenAI','BLACKROCK':'BlackRock','ANTHROPIC':'Anthropic',
  'US GOVERNMENT':'U.S. Government','UNITED STATES GOVERNMENT':'U.S. Government','FEDERAL GOVERNMENT':'U.S. Government','U S GOVERNMENT':'U.S. Government',
};
const clean=s=>String(s||'').toUpperCase().replace(/&/g,' AND ').replace(/[.,'’"`()\/\\#;:!*]/g,' ').replace(/-/g,' ').replace(/\s+/g,' ').trim();
const titleCase=s=>s.toLowerCase().replace(/\b([a-z])/g,m=>m.toUpperCase()).replace(/\bAnd\b/g,'and').replace(/\bOf\b/g,'of').replace(/\bLlc\b/g,'LLC').replace(/\bLlp\b/g,'LLP').replace(/\bUs\b/g,'US').replace(/\bPc\b/g,'PC');

// The employer on a gift: {key, label}, or null when there's none to count. key: what counts as one employer;
// label: how it's shown (the alias, else the cleaned name in title case).
export function employerOf(raw){
  const c=clean(raw);if(!c||c.length<2||NONE.has(c)||/^[0-9 ]+$/.test(c))return null;
  const alias=ALIASES[c];if(alias)return {key:alias.toUpperCase(),label:alias};
  const base=c.replace(ENDINGS,' ').replace(/\s+/g,' ').trim().replace(/ AND$/,'');
  if(!base||NONE.has(base))return null;
  const a2=ALIASES[base];if(a2)return {key:a2.toUpperCase(),label:a2};
  return {key:base,label:titleCase(base).split(' ').map((w,i)=>/^[A-Za-z]{2,4}$/.test(w)&&!/[aeiouyAEIOUY]/.test(w)?w.toUpperCase():w).join(' ')};
}

// Privacy rule (data-source terms review, Dec. 23, 2026): the employer is free text the donor typed, and some self-employed
// donors type their own name or home address. The FEC bars using contributor names and addresses for solicitation or any
// commercial purpose (52 U.S.C. 30111(a)(4)), so an employer with only one or two gifts behind it is not shown when it is a
// street address, or when it was reviewed as a private person's name (data/employer-withheld.json holds only one-way hashes,
// so the names stay out of this public repo). Those dollars stay in the member's total (unknown is not none). A name check
// alone can't tell "Quinn Emanuel" (a law firm) from a person, so new names are reviewed, not guessed.
import fs from 'node:fs';
const STREET=/\b\d{1,5}\s+[A-Za-z0-9.]+(\s+[A-Za-z0-9.]+){0,2}\s+(ST|STREET|AVE|AVENUE|RD|ROAD|BLVD|BOULEVARD|DR|DRIVE|LN|LANE|WAY|CT|COURT|PL|PLACE|HWY|HIGHWAY|CIR|CIRCLE|TER|TERRACE)\b/i;
export const hashLabel=l=>createHash('sha256').update(clean(l)).digest('hex');
let WITHHELD=null;
const withheld=()=>WITHHELD||(WITHHELD=new Set(JSON.parse(fs.readFileSync(new URL('../data/employer-withheld.json',import.meta.url),'utf8')).hashes));
export const identifiesDonor=(label,gifts,extra=null)=>gifts<=2&&(STREET.test(String(label||''))||withheld().has(hashLabel(label))||(extra?extra.has(hashLabel(label)):false));
