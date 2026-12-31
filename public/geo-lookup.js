// Find your politicians by ZIP or county (Dec. 28, 2026). The data is public/geo-lookup.json (scripts/build-geo-lookup.mjs,
// the Census Bureau's ZIP/county-to-district files for the 2024 maps). Rules the page keeps:
//  - A ZIP or county in more than one district never gets one representative picked for it: every district is listed,
//    with a link to an address lookup. The senators are always certain.
//  - No percentages: the overlap is land area, which undercounts dense places. A district under 5% of a ZIP's land is
//    "a small part", not left out.
//  - From Jan. 3, 2027 the 2024 districts may not be anyone's: in the states whose map changed (or can't be confirmed)
//    only the senators and the address lookup are shown; elsewhere the new members (house-seats.json) take over.
export const SWITCH_AT='2027-01-03T05:00:00Z';   // midnight Jan. 3, 2027 in New York
export const ADDRESS_LOOKUP='https://www.house.gov/representatives/find-your-representative';
const STATE_NAMES={AL:'Alabama',AK:'Alaska',AZ:'Arizona',AR:'Arkansas',CA:'California',CO:'Colorado',CT:'Connecticut',DE:'Delaware',DC:'the District of Columbia',FL:'Florida',GA:'Georgia',HI:'Hawaii',ID:'Idaho',IL:'Illinois',IN:'Indiana',IA:'Iowa',KS:'Kansas',KY:'Kentucky',LA:'Louisiana',ME:'Maine',MD:'Maryland',MA:'Massachusetts',MI:'Michigan',MN:'Minnesota',MS:'Mississippi',MO:'Missouri',MT:'Montana',NE:'Nebraska',NV:'Nevada',NH:'New Hampshire',NJ:'New Jersey',NM:'New Mexico',NY:'New York',NC:'North Carolina',ND:'North Dakota',OH:'Ohio',OK:'Oklahoma',OR:'Oregon',PA:'Pennsylvania',RI:'Rhode Island',SC:'South Carolina',SD:'South Dakota',TN:'Tennessee',TX:'Texas',UT:'Utah',VT:'Vermont',VA:'Virginia',WA:'Washington',WV:'West Virginia',WI:'Wisconsin',WY:'Wyoming',AS:'American Samoa',GU:'Guam',MP:'the Northern Mariana Islands',PR:'Puerto Rico',VI:'the U.S. Virgin Islands'};
export const stateName=st=>STATE_NAMES[st]||st;
const NAME_TO_ST=Object.fromEntries(Object.entries(STATE_NAMES).map(([k,v])=>[v.replace(/^the /,'').toLowerCase(),k]));
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9 ]+/g,' ').replace(/\s+/g,' ').trim();
const SUFFIX=/\b(county|parish|borough|census area|municipality|city and borough|city)\b/;
const seatParts=c=>{const m=/^([A-Z]{2})(\d+)$/.exec(c);return m?{st:m[1],d:Number(m[2])}:null;};
const split=v=>{const [a='',b='']=String(v).split('|');return {main:a?a.split(','):[],small:b?b.split(','):[]};};
export const afterSwitch=(now=new Date())=>now>=new Date(SWITCH_AT);

// What kind of search is this? {kind:'zip',zip} | {kind:'county',name,st?} | null
export function parseGeoQuery(q){
  const raw=String(q||'').trim();
  const z=/^(\d{5})(?:-\d{4})?$/.exec(raw);if(z)return {kind:'zip',zip:z[1]};
  if(/^\d{1,4}$/.test(raw)||/^\d{5,}/.test(raw))return /^\d{1,4}$/.test(raw)?{kind:'zip-partial'}:null;
  let n=norm(raw),st=null;
  // "Harris County, TX" / "Harris County Texas": a state name or abbreviation after the county.
  const m=/^(.*?\b(?:county|parish|borough|census area|municipality|city and borough|city))\s*(?:,|\s)\s*([a-z ]+)$/.exec(n);
  if(m){const tail=m[2].trim(),abbr=tail.toUpperCase();st=NAME_TO_ST[tail]||(STATE_NAMES[abbr]?abbr:null);if(st)n=m[1];}
  // An independent city ("Richmond city, VA") only with its state: "city" alone is too common in a name search.
  if(!SUFFIX.test(n)||(/\bcity$/.test(n)&&!/\b(county|parish|borough|area|municipality|city and borough)$/.test(n)&&!st))return null;
  return {kind:'county',name:n,st};
}

// ctx: {data (geo-lookup.json), house(st,d) -> {id,name,party}|null, lost(st,d) -> {name,party}|null, senators(st) -> [{id,name,party}],
//       seats (house-seats.json "seats" or null), now}
export function resolve(query,ctx){
  const q=parseGeoQuery(query);if(!q)return null;
  if(q.kind==='zip-partial')return {kind:'hint',text:'Type all five digits of a ZIP code.'};
  const now=ctx.now||new Date(),after=afterSwitch(now);
  if(q.kind==='zip'){
    const v=ctx.data.zips[q.zip];
    if(!v)return {kind:'notfound',text:`No district on file for ZIP ${q.zip}. Some ZIPs (a single building, a PO box) have no area of their own: search your county, or use the address lookup.`,lookup:true};
    const {main,small}=split(v),all=main.concat(small),st=seatParts(all[0]).st;
    return build({title:`ZIP ${q.zip} · ${stateName(st)}`,seats:all.map(c=>({code:c,small:small.includes(c)})),multi:all.length>1,what:'ZIP',st,ctx,after});
  }
  const full=q.name;
  const hits=ctx.data.counties.filter(([n,s])=>(!q.st||s===q.st)&&norm(n)===full);
  if(!hits.length)return {kind:'notfound',text:'No county by that name. Try the full name, like "Harris County".'};
  if(hits.length>1)return {kind:'pick',title:`${hits.length} states have a ${hits[0][0]}. Which one?`,states:hits.map(h=>({st:h[1],name:stateName(h[1]).replace(/^the /,''),query:`${h[0]}, ${h[1]}`}))};
  const [name,st,v]=hits[0],codes=v.split(',');
  return build({title:`${name}, ${st}`,seats:codes.map(c=>({code:c,small:false})),multi:codes.length>1,what:'county',st,ctx,after});
}

function build({title,seats,multi,what,st,ctx,after}){
  const redrawn=ctx.data.redrawn.includes(st),people=[],notes=[];
  const senate=(ctx.senators(st)||[]).map(s=>({role:'Senate',id:s.id,name:s.name,party:s.party,sub:`Senate · ${stateName(st).replace(/^the /,'')}`}));
  if(after&&redrawn){
    notes.push(`Starting Jan. 3, 2027 the House districts in ${stateName(st).replace(/^the /,'')} may have changed, so this page doesn't name a representative. The senators are certain. For your House member, look up your street address.`);
    return {kind:'result',title,people:senate,notes,lookup:true,multi:false};
  }
  for(const s of seats){
    const p=seatParts(s.code),key=`${p.st}-${p.d}`,place=p.d?`${p.st}-${p.d}`:(p.st==='DC'||['AS','GU','MP','PR','VI'].includes(p.st)?`${p.st} delegate`:`${p.st} at large`);
    const how=multi?(s.small?`a small part of this ${what}`:(what==='ZIP'?(seats.indexOf(s)===0?'covers the largest part of this ZIP':'covers part of this ZIP'):`reaches this ${what}`)):'';
    let who=null;
    if(after){const x=ctx.seats?.[key];who=x?.id?{id:x.id,name:x.name,party:x.party}:null;
      if(!who){people.push({role:'House',name:x?.pending?'Seat not called yet':'New member not on the site yet',sub:`House · ${place}${how?` · ${how}`:''}`});continue;}}
    else{who=ctx.house(p.st,p.d);
      if(!who){const l=ctx.lost(p.st,p.d);if(l){people.push({role:'House',name:l.name,party:l.party,sub:`House · ${place} · serves until Jan. 3, 2027 (not returning, no profile)${how?` · ${how}`:''}`});continue;}
        people.push({role:'House',name:'Seat not on the site',sub:`House · ${place}`});continue;}}
    people.push({role:'House',id:who.id,name:who.name,party:who.party,sub:`House · ${place}${how?` · ${how}`:''}`});
  }
  people.push(...senate);
  if(multi)notes.push(`This ${what} is split between ${seats.length} House districts, so ${what==='ZIP'?'a ZIP':'a county'} alone can't say which is yours. Look up your street address to be sure.`);
  if(!after&&redrawn)notes.push(`Showing who serves now. The ${stateName(st).replace(/^the /,'')} map changed or can't be confirmed for 2027; from Jan. 3, 2027 this page shows only the senators and the address lookup.`);
  else if(!after)notes.push('Showing who serves now. New members take office Jan. 3, 2027.');
  return {kind:'result',title,people,notes,lookup:multi||redrawn,multi};
}
