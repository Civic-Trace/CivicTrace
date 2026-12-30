// The kinds to add to public/corporate-pacs.json for members whose campaign committee became a PAC (data/campaign-period-pacs.json,
// scripts/campaign-period-pacs.mjs): only for a member the bulk files show nothing for. Its own file so scripts/build-corporate-pacs.mjs
// can import it without importing campaign-period-pacs.mjs, which imports build-corporate-pacs.mjs (a loop that left Node waiting forever).
export function withCampaignPeriod(kinds,file){
  const out={...kinds};
  for(const [id,m] of Object.entries(file?.members||{})){if(!Object.values(out[id]||{}).some(a=>a>0)&&Object.keys(m.kinds||{}).length)out[id]=m.kinds;}
  return out;
}
// Which of those members' kinds came from the filed campaign-period reports rather than the bulk files: {id: {start, end}}, so the
// profile can say where the boxes come from. kinds is withCampaignPeriod's result.
export function campaignPeriodSources(kinds,file){
  const out={};
  for(const [id,m] of Object.entries(file?.members||{}))if(kinds?.[id]&&Object.keys(m.kinds||{}).length&&JSON.stringify(kinds[id])===JSON.stringify(m.kinds))out[id]={start:m.start,end:m.end};
  return out;
}
