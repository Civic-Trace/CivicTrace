// Independent-expenditure rows in the FEC bulk file that name a candidate but carry no candidate ID (3,924 general-election
// support/oppose rows in the 2026 file, Dec. 30, 2026). A blank ID is filled in only when the row's office, state, district
// and full name (last, first, middle, suffix) fit exactly one candidate ID that other rows of the same race carry under that
// exact name; otherwise the row stays blank and is counted as unmatched (no match) or ambiguous (more than one ID).
export const raceKey=b=>b.can_office==='S'?`S-${b.can_office_state}`:b.can_office==='H'?`H-${b.can_office_state}-${String(Number(b.can_office_dis)||0).padStart(2,'0')}`:b.can_office==='P'?'P':null;
export const nameKey=s=>String(s||'').toUpperCase().replace(/[^A-Z, ]/g,' ').replace(/\s+/g,' ').replace(/\s*,\s*/g,', ').trim();
export function fillBlankCandidates(bulk,{canon=id=>id}={}){
  const idx=new Map();
  for(const b of bulk){if(!b.cand_id)continue;const r=raceKey(b);if(!r)continue;const k=`${r}|${nameKey(b.cand_name)}`;(idx.get(k)||idx.set(k,new Set()).get(k)).add(canon(b.cand_id));}
  const stats={blank:0,matched:0,unmatched:0,ambiguous:0,matchedAmount:0,unmatchedAmount:0,ambiguousAmount:0,unmatchedRows:[]};
  const rows=bulk.map(b=>{
    if(b.cand_id||b.ele_type!=='G'||!['S','O'].includes(b.sup_opp))return b;
    const r=raceKey(b);if(!r)return b;stats.blank++;
    const amt=Number(b.exp_amo)||0,ids=idx.get(`${r}|${nameKey(b.cand_name)}`);
    if(ids?.size===1){stats.matched++;stats.matchedAmount+=amt;return {...b,cand_id:[...ids][0],cand_by:'name'};}
    if(ids?.size>1){stats.ambiguous++;stats.ambiguousAmount+=amt;}else{stats.unmatched++;stats.unmatchedAmount+=amt;stats.unmatchedRows.push(b);}
    return b;});
  return {rows,stats};
}
