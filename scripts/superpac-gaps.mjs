// The gap check (approved 2026-12-23): who spent on House and Senate races in each election since 2018 and is on no tracker's
// list of super PACs? A tracker only counts the super PACs it knows (public/trackers.js superPacs / superPacIds), so one missing
// from a list is a hole nobody sees on the page. This reads the FEC's independent-expenditure file for every election (the same
// files the Super PACs page's tracker cards use) and writes data/superpac-gaps.json: every filer (registered super PACs and
// others, such as the C9 filers that aren't committees) that spent in a House or Senate race and is on no list, flagged when
//   name    its name has a word that points to a tracker (any size, so a small Pro-Peace super PAC isn't lost), or
//   big     it spent GAP_FLOOR or more and no tracker matches (a name to look at).
// It only reports: a filer is added to a tracker's list by hand (or by a rule the owner approves), never by this script.
//   npm run superpacs:gaps                every election (files kept in .local/fec-bulk/)
//   npm run superpacs:gaps -- 2018 2020   only those elections
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {readIeRecords,latestVersions,download} from './build-super-pac-races.mjs';
import {TRACKERS,isOwnSuperPac} from '../public/trackers.js';
import {ELECTIONS} from './build-midterm-trackers.mjs';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const BASE=process.env.FEC_BULK_BASE||'https://www.fec.gov/files/bulk-downloads';
export const GAP_FLOOR=50000;
// Words in a filer's name that point to a tracker. A word matches whole; one ending in * matches any word that starts with
// it (INSUR* is INSURANCE and INSURERS). Leads only: a name match is looked at, never added by itself, because the same
// words sit in the names of the other side (Patients for Affordable Drugs is against Big Pharma, Bend the Arc is not the
// Pro-Israel Lobby, the American Conservative Union is not a union).
export const GAP_WORDS={
  aipac:['ISRAEL*','JEWISH','ZIONIST*','AIPAC','JEWS'],
  peace:['PEACE*','PALESTIN*','ARAB','MUSLIM*','ISLAMIC','J STREET','JSTREET*','TWO-STATE','EMGAGE','CEASEFIRE'],
  union:['UNION','UNIONS','LABOR','WORKERS','AFL-CIO','SEIU','TEAMSTERS','AFSCME','NURSES','TEACHERS','BUILDING TRADES','WORKING FAMILIES'],
  environment:['CLIMATE','ENVIRONMENT*','CONSERVATION','CLEAN ENERGY','CLEAN AIR','LCV','SIERRA','EARTHJUSTICE','GREENPEACE'],
  crypto:['CRYPTO*','BLOCKCHAIN','BITCOIN','DIGITAL ASSET*','FAIRSHAKE','WEB3'],
  tech:['AI','ARTIFICIAL INTELLIGENCE','TECH','LEADING THE FUTURE'],
  pharma:['PHARMA*','DRUG','DRUGS','BIOTECH*'],insurers:['INSUR*','HEALTH PLANS','PHARMACY BENEFIT*'],
  oil:['OIL','PETROLEUM','ENERGY','GAS','COAL','FOSSIL'],defense:['DEFENSE','AEROSPACE','MILITARY'],
  wallstreet:['BANK*','BANKERS','FINANCIAL','SECURITIES','INVESTMENT*','WALL STREET','HEDGE']};
const wordRe=w=>new RegExp(`(^|[ -])${w.replace(/\*$/,'').replace(/[-.*+?^${}()|[\]\\]/g,'\\$&')}${w.endsWith('*')?'':'( |$)'}`);
const LEAD_RES=Object.entries(GAP_WORDS).map(([k,ws])=>[k,ws.map(wordRe)]);
// Which trackers a filer's name points to.
export function nameLeads(name){
  const n=String(name||'').toUpperCase().replace(/[^A-Z0-9 -]+/g,' ').replace(/\s+/g,' ').trim();
  return LEAD_RES.filter(([,rs])=>rs.some(r=>r.test(n))).map(([k])=>k);
}
const knownFiler=(id,name)=>TRACKERS.some(t=>(t.superPacs?.length||t.superPacIds?.length)&&isOwnSuperPac(t,{id,name}));
// The election's records -> every filer that spent on a House or Senate candidate and is on no list:
// [{id, name, total, for, against, candidates, leads: [tracker keys], flag: 'name' | 'big' | null}], most money first.
export function gapsFor(records,{floor=GAP_FLOOR}={}){
  const by=new Map();
  for(const r of latestVersions(records)){
    if(!/^[HS]/.test(r.cand_id||''))continue;
    const amt=Number(r.exp_amo)||0,id=r.spe_id,x=by.get(id)||{id,name:r.spe_nam,total:0,for:0,against:0,cands:new Set()};
    x.total+=amt;if(r.sup_opp==='O')x.against+=amt;else x.for+=amt;x.cands.add(r.cand_id);by.set(id,x);
  }
  return [...by.values()].filter(x=>x.total>0&&!knownFiler(x.id,x.name)).map(x=>{
    const leads=nameLeads(x.name),flag=leads.length?'name':x.total>=floor?'big':null;
    return {id:x.id,name:x.name,total:Math.round(x.total),for:Math.round(x.for),against:Math.round(x.against),candidates:x.cands.size,leads,flag};
  }).filter(x=>x.flag).sort((a,b)=>b.total-a.total);
}
async function main(){
  const arg=process.argv.slice(2).filter(a=>/^\d{4}$/.test(a)).map(Number),years=arg.length?arg:ELECTIONS.slice().reverse();
  const dir=path.join(ROOT,'.local','fec-bulk');fs.mkdirSync(dir,{recursive:true});
  const out=path.join(ROOT,'data','superpac-gaps.json');
  const prior=fs.existsSync(out)?JSON.parse(fs.readFileSync(out,'utf8')):{years:{}};
  for(const y of years){
    const f=await download(path.join(dir,`independent_expenditure_${y}.csv`),`${BASE}/${y}/independent_expenditure_${y}.csv`,process.argv.includes('--refresh'));
    prior.years[y]=gapsFor(await readIeRecords(f));
    console.log(`${y}: ${prior.years[y].length} filers to look at (${prior.years[y].filter(x=>x.flag==='name').length} by name)`);
  }
  prior.built=new Date().toISOString().slice(0,10);
  prior.about=`Filers of independent expenditures in House and Senate races, since 2018, that are on no tracker's list of super PACs and either have a name that points to a tracker (any size) or spent ${GAP_FLOOR.toLocaleString('en-US')} or more. Leads to look at: nothing here is counted. Written by npm run superpacs:gaps (scripts/superpac-gaps.mjs).`;
  fs.writeFileSync(out,JSON.stringify(prior));
}
if(process.argv[1]===fileURLToPath(import.meta.url))main();
