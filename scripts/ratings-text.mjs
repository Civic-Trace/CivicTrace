// Scorecards whose text was copied out of the group's PDF (the owner pastes or uploads it when a site turns scripts away): ADA's
// 2023 Voting Record and HRC's 119th Congressional Scorecard. Each is one line a member, so they are read by their own text,
// with no guessing. Writes .local/ratings-pulled/<group>.json for scripts/ratings-import.mjs.
//   node scripts/ratings-text.mjs ada path/to/text.txt
//   node scripts/ratings-text.mjs hrc path/to/text.txt
import fs from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {stateCode} from './collect-ratings.mjs';
const run=promisify(execFile);

const root=new URL('../',import.meta.url);
const STATES=['ALABAMA','ALASKA','ARIZONA','ARKANSAS','CALIFORNIA','COLORADO','CONNECTICUT','DELAWARE','FLORIDA','GEORGIA','HAWAII','IDAHO','ILLINOIS','INDIANA','IOWA','KANSAS','KENTUCKY','LOUISIANA','MAINE','MARYLAND','MASSACHUSETTS','MICHIGAN','MINNESOTA','MISSISSIPPI','MISSOURI','MONTANA','NEBRASKA','NEVADA','NEW HAMPSHIRE','NEW JERSEY','NEW MEXICO','NEW YORK','NORTH CAROLINA','NORTH DAKOTA','OHIO','OKLAHOMA','OREGON','PENNSYLVANIA','RHODE ISLAND','SOUTH CAROLINA','SOUTH DAKOTA','TENNESSEE','TEXAS','UTAH','VERMONT','VIRGINIA','WASHINGTON','WEST VIRGINIA','WISCONSIN','WYOMING','DISTRICT OF COLUMBIA','PUERTO RICO','GUAM','AMERICAN SAMOA','U.S. VIRGIN ISLANDS','NORTHERN MARIANA ISLANDS'];
const stateOf=line=>{const t=line.trim().toUpperCase().replace(/\s*\(CONT\.?\)$/,'');return STATES.includes(t)?stateCode(t.toLowerCase().replace(/\b\w/g,c=>c.toUpperCase())):null;};
// A small-caps heading comes out of the PDF with stray or missing letters ("KANASAS"): one letter off still counts, on names of 5 letters or more.
const off1=(a,b)=>{if(Math.abs(a.length-b.length)>1)return false;let i=0;while(i<a.length&&a[i]===b[i])i++;return a.slice(i+1)===b.slice(i+1)||a.slice(i)===b.slice(i+1)||a.slice(i+1)===b.slice(i);};
const stateNear=h=>stateOf(h)||(h.length>=5?stateOf(STATES.find(n=>n.length>=5&&off1(h,n))||''):null);
// ADA lists "district Last [First] P votes… NN%" (the House) or "Last [First] P votes… NN%" (the Senate) under each state heading, the
// House first. The first name is printed after the last name, so it is dropped: the match goes on chamber, state and district.
export function parseAda(text,{year='2023'}={}){
  const rows=[],seen=new Set();let chamber='H',state=null,skipped=0;
  const ROW=/^\s*(?:(\d{1,2}|AL)\s+)?([A-Za-zÀ-ÿ'’.\- ]+?)\s+([DRI])-?\s+(?:\S+\s+)*?(\d{1,3})%\s*$/;
  for(const line of String(text||'').split('\n')){
    const st=stateOf(line.replace(/^\s+|\s+$/g,'').replace(/^(.)(.*)$/,(m,a,b)=>a.toUpperCase()+b.toLowerCase()).replace(/\b\w/g,c=>c.toUpperCase()));
    if(st&&!/\d/.test(line)&&line.trim().split(/\s+/).length<=3&&!ROW.test(line)){if(seen.has(st))chamber='S';seen.add(st);state=st;continue;}
    const m=ROW.exec(line);if(!m||!state)continue;
    const district=m[1];if(chamber==='H'&&!district){skipped++;continue;}
    const parts=m[2].trim().split(/\s+/),last=parts.length>1?parts.slice(0,-1).join(' '):parts[0];
    rows.push({name:last,...(parts.length>1?{alt:parts.join(' ')}:{}),lastOnly:true,state,chamber,party:m[3],...(chamber==='H'?{district:district==='AL'?0:Number(district)}:{}),score:Number(m[4]),year});
  }
  return {rows,skipped};
}
// HRC: "Last, First (P) 119th 118th 117th" lines, the House ones with the district in front (that is what tells the chambers apart), under an ALL CAPS state heading. "N/A" is no score.
export function parseHrc(text,{year='119th Congress'}={}){
  const rows=[];let state=null;
  // A footnote number may sit between the name and the party ("Schumer, Charles 1 (D)", "Welch, Peter6 (D)").
  const ROW=/^\s*(?:(\d{1,2}|AL)\s+)?([^()\d][^()]*?,\s*[^()\d]+?)\s*\d{0,2}\s+\(([DRI])\)\s+(\d{1,3}|N\/A)\b/;
  // A name with a footnote mark can put its party and scores on the next line.
  const joined=String(text||'').replace(/(,[^\n()]*?)[ \t]*\n[ \t]*(\([DRI]\))/g,'$1 $2');
  for(const line of joined.split('\n')){
    const st=stateOf(line);if(st&&!/\d/.test(line)){state=st;continue;}
    const m=ROW.exec(line);if(!m||!state||m[4]==='N/A')continue;
    const chamber=m[1]?'H':'S';
    const [last,first]=m[2].split(/,\s*/);
    rows.push({name:`${first.trim()} ${last.trim()}`,state,chamber,party:m[3],...(chamber==='H'?{district:m[1]==='AL'?0:Number(m[1])}:{}),score:Number(m[4]),year});
  }
  return {rows,skipped:0};
}
// NRLC's House scorecard (118th Congress): "district Last, First  X X X O …  86%" under an ALL CAPS state heading. A member who was not in
// office has I marks and no percent, and is left out. The Senate scorecard is a separate PDF.
export function parseNrlcHouse(text,{year='118th Congress'}={}){
  const rows=[];let state=null,skipped=0;
  const ROW=/^\s*(\d{1,2}|AL)\s+([^,\d][^,]*?,\s*.+?)\s+(?:(?:X|O|NV|P|I|S)\s+){3,8}(\d{1,3})%\s*$/;
  for(const line of String(text||'').split('\n')){
    const st=stateOf(line);if(st&&!/\d/.test(line)){state=st;continue;}
    const m=ROW.exec(line);if(!m||!state){if(state&&/^\s*(\d{1,2}|AL)\s+\S+,/.test(line))skipped++;continue;}
    const [last,...rest]=m[2].split(/,\s*/);
    rows.push({name:`${rest.join(' ').trim()} ${last.trim()}`.replace(/\s+/g,' '),state,chamber:'H',district:m[1]==='AL'?0:Number(m[1]),score:Number(m[3]),year});
  }
  return {rows,skipped};
}
// NEA's 119th report card (2025): a letter grade per member. "ST  Name  G" for the Senate, "ST  ST##  Name  G" for the House.
export function parseNea(text,{year='119th Congress'}={}){
  const rows=[];let chamber='S',skipped=0;
  for(const line of String(text||'').split('\n')){
    if(/U\.S\. House/.test(line)){chamber='H';continue;}
    const m=chamber==='S'?/^\s*([A-Z]{2,3})\s+(\S.*?)\s+([A-DF])\s*$/.exec(line):/^\s*([A-Z]{2})\s+[A-Z]{2}(\d{2})\s+(\S.*?)\s+([A-DF])\s*$/.exec(line);
    if(!m){if(/^\s*[A-Z]{2}\s+\S/.test(line)&&!/State\s/.test(line))skipped++;continue;}
    const st=m[1]==='NES'?'NE':m[1];
    rows.push(chamber==='S'?{name:m[2].trim(),state:st,chamber,grade:m[3],year}:{name:m[3].trim(),state:st,chamber,district:Number(m[2]),grade:m[4],year});
  }
  return {rows,skipped};
}
// Foreign Policy for America's 118th Congress scorecard: "[district] Last, First  P  marks…  score  lifetime" under a small-caps state
// heading, in a Senate part then a House part. The score is a percent; the last number is the lifetime score.
export function parseFp4a(text,{year='118th Congress'}={}){
  const rows=[];let state=null,chamber=null,skipped=0;
  for(const line of String(text||'').split('\n')){
    if(/SENATE SCORECARD/.test(line)){chamber='S';continue;}
    if(/HOUSE SCORECARD/.test(line)){chamber='H';continue;}
    const head=line.trim().split(/\s{3,}|▼/)[0].replace(/[\s’']+/g,''),st=/^[A-Z]+$/.test(head)?stateNear(head):null;if(st){state=st;continue;}
    if(!chamber||!state)continue;
    const m=/^\s*(?:(\d{1,2}|AL)\s+)?([^,\d✔▼*]+?)\*?,\s*([^\d✔▼]+?)\*?\s{2,}([DRI])\b.*?(\d{1,3})\s+(\d{1,3})\s*$/.exec(line);
    if(!m){if(/^\s*(?:\d{1,2}|AL)?\s*[A-Z][\p{L}'’.\- ]+,\s/u.test(line)&&/[DRI]\s/.test(line))skipped++;continue;}
    const r={name:`${m[3].replace(/\*/g,'').trim()} ${m[2].replace(/\*/g,'').trim()}`,state,chamber,party:m[4],score:Number(m[5]),lifetime:Number(m[6]),year};
    if(chamber==='H'){if(m[1]===undefined)continue;r.district=m[1]==='AL'?0:Number(m[1]);}
    rows.push(r);
  }
  return {rows,skipped};
}
export const TEXT_READERS={
  nea:{parse:parseNea,year:'119th Congress',url:'https://educationvotes.nea.org/'},
  fp4a:{parse:parseFp4a,year:'118th Congress',url:'https://fp4a.org/scorecard/'},
  nrlc:{parse:parseNrlcHouse,year:'118th Congress',url:'https://nrlc.org/wp-content/uploads/2026/09/118th-House-Scorecard.pdf'},
  ada:{parse:parseAda,year:'2023',url:'https://adaction.org/voting-records/'},
  hrc:{parse:parseHrc,year:'119th Congress',url:'https://www.hrc.org/resources/congressional-scorecard'},
};
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [key,file]=process.argv.slice(2),rd=TEXT_READERS[key];
  if(!rd||!file){console.log('usage: node scripts/ratings-text.mjs ada|hrc path/to/text.txt');process.exit(1);}
  // A PDF is turned into text first: -layout keeps the columns of ADA and NRLC; HRC's table reads in order only with -raw.
  const text=/\.pdf$/i.test(file)?(await run('pdftotext',[key==='hrc'?'-raw':'-layout',file,'-'],{maxBuffer:64e6})).stdout:await fs.readFile(file,'utf8');
  const {rows,skipped}=rd.parse(text,{year:rd.year});
  console.log(`${key}: ${rows.length} rows (${rows.filter(r=>r.chamber==='S').length} Senate, ${rows.filter(r=>r.chamber==='H').length} House), ${skipped} lines skipped`);
  await fs.mkdir(new URL('.local/ratings-pulled/',root),{recursive:true});
  await fs.writeFile(new URL(`.local/ratings-pulled/${key}.json`,root),JSON.stringify({group:key,year:rd.year,source:'pdf',url:rd.url,rows},null,1)+'\n');
}
