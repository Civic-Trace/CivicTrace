// Where the PAC figure on a campaign may be too low, decided from the campaign's own FEC totals (Dec. 30, 2026).
// No number or score changes. Used by the Finance tab's funding panel (app.js).
//  - 'transfers': 20% or more of receipts, and at least $100,000, came from other committees the campaign controls (joint
//    fundraising committees among them). PAC checks that went through them are booked as transfers; their PAC share isn't known.
//  - 'party': $250,000 or more is filed as political party committee money, more than the PAC line. Some of it may be PAC checks
//    filed under the party line, which only the campaign's own reports can show.
export const PAC_NOTE={transferShare:0.2,transferMin:100000,partyMin:250000};
export function pacNoteKind(c){
  if(!c||c.missing||!(c.receipts>0))return null;
  const t=Number(c.transfers)||0,p=Number(c.party)||0,pac=Number(c.pac)||0;
  if(t>=PAC_NOTE.transferMin&&t>=PAC_NOTE.transferShare*c.receipts)return 'transfers';
  if(p>=PAC_NOTE.partyMin&&p>=pac)return 'party';
  return null;
}
