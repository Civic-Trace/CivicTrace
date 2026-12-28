// ZIP and county -> House districts, for the home search (public/geo-lookup.json).
// Source: the Census Bureau's 2020 relationship files between the 119th Congress's districts (the 2024 maps, who serves
// now) and ZIP Code Tabulation Areas / counties (www2.census.gov/geo/docs/maps-data/data/rel2020/cd-sld). The overlap is
// measured in land area, not people, so no share is ever shown; the page only says "most" or "small part".
//   npm run geo:lookup               download the two files and rebuild
//   npm run geo:lookup -- --cached   use the files saved in .local/geo
// A piece under SLIVER square meters (under one hectare) is boundary noise between two maps drawn at different scales,
// and is dropped. A piece under 5% of a ZIP's land but above that is kept and marked "small part": land area undercounts
// dense places, so hiding it could leave out someone's real representative.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const BASE='https://www2.census.gov/geo/docs/maps-data/data/rel2020/cd-sld/';
const FILES={zcta:'tab20_cd11920_zcta520_natl.txt',county:'tab20_cd11920_county20_natl.txt'};
export const SLIVER=10000, SMALL=0.05;
const FIPS={'01':'AL','02':'AK','04':'AZ','05':'AR','06':'CA','08':'CO','09':'CT','10':'DE','11':'DC','12':'FL','13':'GA','15':'HI','16':'ID','17':'IL','18':'IN','19':'IA','20':'KS','21':'KY','22':'LA','23':'ME','24':'MD','25':'MA','26':'MI','27':'MN','28':'MS','29':'MO','30':'MT','31':'NE','32':'NV','33':'NH','34':'NJ','35':'NM','36':'NY','37':'NC','38':'ND','39':'OH','40':'OK','41':'OR','42':'PA','44':'RI','45':'SC','46':'SD','47':'TN','48':'TX','49':'UT','50':'VT','51':'VA','53':'WA','54':'WV','55':'WI','56':'WY','60':'AS','66':'GU','69':'MP','72':'PR','78':'VI'};
// States whose House map for Nov. 2026 is new (checked Dec. 28, 2026 against NCSL/Stateline, Wikipedia's page on the 2025-26
// redistricting, and the trackers at revaddress.com (updated Dec. 23) and policymap.com (updated Dec. 14)). From Jan. 3, 2027
// the page shows only the senators and an address lookup for these, because the 2024 districts in the Census files may no
// longer be theirs. Alabama's lines are the 2023 plan the Supreme Court allowed back, which differ from 2024.
//   Not on the list, on purpose: MO (new map used in the August primary only; voters rejected it Nov. 3 and the general election
//   ran on the 2022 lines), VA (amendment voided May 8; the 2021 map was used), MD (Nov. 3 question changed the standards, drew no map).
export const REDRAWN=['AL','CA','FL','LA','NC','OH','TN','TX','UT'];
// "SSDD" -> "ST<district>": 00 is at large and 98 a delegate's seat, both 0, as the site writes them.
export const seatOf=g=>{const st=FIPS[g.slice(0,2)];if(!st)return null;const d=Number(g.slice(2));return `${st}${d===98||d===0?0:d}`;};

export function parse(text){
  const [head,...lines]=text.replace(/^\uFEFF/,'').split(/\r?\n/).filter(Boolean),cols=head.split('|'),ix=n=>cols.indexOf(n);
  return {ix,rows:lines.map(l=>l.split('|'))};
}
// pieces: [{seat, land}] for one place -> {main:[seats], small:[seats]}
export function classify(pieces){
  const total=pieces.reduce((s,p)=>s+p.land,0);if(!total)return null;
  const kept=pieces.filter(p=>p.land>=SLIVER).sort((a,b)=>b.land-a.land);
  const main=kept.filter(p=>p.land/total>=SMALL).map(p=>p.seat),small=kept.filter(p=>p.land/total<SMALL).map(p=>p.seat);
  return main.length||small.length?{main,small}:null;
}
const enc=c=>c&&[c.main.join(','),c.small.join(',')].join(c.small.length?'|':'').replace(/\|$/,'');

async function get(name,cached){
  const f=path.join(ROOT,'.local','geo',name);
  if(cached&&fs.existsSync(f))return fs.readFileSync(f,'utf8');
  const r=await fetch(BASE+name);if(!r.ok)throw new Error(`${name}: ${r.status}`);
  const t=await r.text();fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,t);return t;
}
export async function build(cached=false){
  const z=parse(await get(FILES.zcta,cached)),c=parse(await get(FILES.county,cached));
  const zi={g:z.ix('GEOID_CD119_20'),z:z.ix('GEOID_ZCTA5_20'),l:z.ix('AREALAND_PART')};
  const byZip=new Map();
  for(const r of z.rows){const zip=r[zi.z],seat=seatOf(r[zi.g]);if(!zip||!seat)continue;(byZip.get(zip)||byZip.set(zip,[]).get(zip)).push({seat,land:Number(r[zi.l])||0});}
  const zips={};for(const [k,v] of [...byZip].sort())(x=>{if(x)zips[k]=enc(x);})(classify(v));
  const ci={g:c.ix('GEOID_CD119_20'),c:c.ix('GEOID_COUNTY_20'),n:c.ix('NAMELSAD_COUNTY_20'),l:c.ix('AREALAND_PART')};
  const byCounty=new Map();
  for(const r of c.rows){const fips=r[ci.c],seat=seatOf(r[ci.g]);if(!fips||!seat)continue;const e=byCounty.get(fips)||byCounty.set(fips,{name:r[ci.n],st:FIPS[fips.slice(0,2)],p:[]}).get(fips);e.p.push({seat,land:Number(r[ci.l])||0});}
  // Counties list every district that reaches them (no "small part"): a county is a place to start, not an answer.
  const counties=[...byCounty.values()].filter(e=>e.st).map(e=>{const x=classify(e.p);return x&&[e.name,e.st,[...x.main,...x.small].join(',')];}).filter(Boolean).sort((a,b)=>a[1].localeCompare(b[1])||a[0].localeCompare(b[0]));
  return {about:'ZIP and county -> House districts, for the home search. From the Census Bureau 2020 relationship files for the 119th Congress (the 2024 maps, who serves now). Overlap is land area, not people. zips: "NY12" one district; "CA32,CA36" several; after "|" a small part (under 5% of the ZIP\'s land). redrawn: states whose map is new for 2027 or unconfirmed. From scripts/build-geo-lookup.mjs (npm run geo:lookup).',
    built:new Date().toISOString().slice(0,10),source:BASE,files:Object.values(FILES),redrawn:REDRAWN,zips,counties};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const out=await build(process.argv.includes('--cached'));
  fs.writeFileSync(path.join(ROOT,'public','geo-lookup.json'),JSON.stringify(out));
  const z=Object.values(out.zips);
  console.log(`${z.length} ZIPs (${z.filter(x=>x.includes(',')||x.includes('|')).length} in more than one district), ${out.counties.length} counties`);
}
