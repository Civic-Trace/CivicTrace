// Each sitting member's gender, birth date and the party they caucus with, by Bioguide ID, from the public
// congress-legislators file (unitedstates.github.io/congress-legislators). Written to data/member-bio.json for the Parties
// page (scripts/party-compare.mjs). Keeps the old file when the download fails. No key needed.
//   node scripts/member-bio.mjs [saved-copy.json]
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export const OUT='data/member-bio.json',URL_='https://unitedstates.github.io/congress-legislators/legislators-current.json';
export const about="Each sitting member's gender, birth date and the party they caucus with (independents' caucus), by Bioguide ID, from the public congress-legislators file. Written by scripts/member-bio.mjs. Read by scripts/party-compare.mjs; used only for the Parties page.";
// legislators-current.json -> {bioguide: [gender, birthday, caucus letter or '']}
export function bioFrom(list){
  const people={};
  for(const x of list||[]){
    const id=x?.id?.bioguide,b=x?.bio,t=(x?.terms||[]).at(-1);
    if(!id||!b?.gender||!b?.birthday)continue;
    people[id]=[b.gender,b.birthday,String(t?.caucus||'').slice(0,1)];
  }
  return people;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    const list=process.argv[2]?JSON.parse(fs.readFileSync(process.argv[2],'utf8')):await (async()=>{const r=await fetch(URL_,{signal:AbortSignal.timeout(60000)});if(!r.ok)throw new Error(`HTTP ${r.status}`);return r.json();})();
    const people=bioFrom(list);
    if(Object.keys(people).length<400)throw new Error(`only ${Object.keys(people).length} members read`);
    fs.writeFileSync(path.join(ROOT,OUT),JSON.stringify({about,built:new Date().toISOString().slice(0,10),source:URL_,people})+'\n');
    console.log(`${Object.keys(people).length} members.`);
  }catch(e){console.error(`member-bio: ${e.message}; kept the old file.`);}
}
