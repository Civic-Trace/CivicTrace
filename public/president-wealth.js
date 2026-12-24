// A president's Wealth boxes (net worth, stocks owned, stock trades), from his OGE reports: the stock and debt lines of the
// annual report (public/exec-holdings.json) and the trade reports (public/exec-trades.json). Members' boxes come from the
// refresh service; a president's files are on the site, so these show without it (since Dec. 24, 2026). Shown only: no score
// formula reads this file. Each box: {value, note, wait} where wait marks a box that can't give a number yet.
const m1=n=>{const a=Math.abs(n);return `$${a>=1e9?(a/1e9).toFixed(1)+'B':a>=1e6?(a/1e6).toFixed(1)+'M':a>=1e3?Math.round(a/1e3)+'K':Math.round(a)}`;};
const full=n=>'$'+Math.round(n).toLocaleString('en-US');
export function presidentWealth(p,tradesFile=null){
  const h=p?.execHoldings,t=tradesFile?.people?.[p?.id]||null;
  const none=(why)=>({value:'Not read yet',note:why,wait:true});
  if(!h&&!t)return {net:none('his OGE report isn\'t read yet'),stocks:none('his OGE report isn\'t read yet'),trades:none('his trade reports aren\'t read yet'),year:null};
  const year=/^(\d{4})/.exec(h?.report||'')?.[1]||null,src=h?.source||null;
  // Stocks owned: each individual-stock line at the low end of its range (a floor), plus the Trump Media stake on his Part 2.
  const stockLow=h?(h.valueAtLeast||0)+(h.partTwoStock?.valueAtLeast||0):null;
  const stocks=h?{value:`At least ${m1(stockLow)}`,title:`At least ${full(stockLow)}: ${h.stocks} stock lines at the low end of their ranges${h.partTwoStock?` plus ${h.partTwoStock.name} (over $50,000,000)`:''}`,
    note:`${h.stocks} stock lines${year?` · ${year} annual report`:''}`,url:src}:none('his OGE report isn\'t read yet');
  // Net worth, as the members' is: assets minus debts, each as a range. His debts include loans listed "Over $50,000,000" (no top
  // number) and his business interests on the report's attached schedule aren't read, so no honest range exists: the parts are shown.
  const n=h?.netWorthParts;let net;
  if(!n)net=none('his OGE report isn\'t read yet');
  else{
    const assets=(n.assetsLow||0)+(h.partTwoStock?.valueAtLeast||0);
    net={value:'Can\'t tell',wait:true,title:`Assets read: at least ${full(assets)} (securities and funds in Part 6, and Trump Media). Debts: at least ${full(n.debtsLow)}; ${n.debtsOpen} have no top number ("Over $50,000,000"). His business interests on the attached schedule aren't read.`,
      note:`assets read ≥ ${m1(assets)} · debts ≥ ${m1(n.debtsLow)}, ${n.debtsOpen} with no top number`,url:src};
  }
  // Stock trades: every trade on his OGE reports, counted once (Disclosed Capitol's summary of the 278-T and annual reports).
  const tr=t?{value:t.trades.toLocaleString('en-US'),title:`${t.buys.toLocaleString('en-US')} buys and ${t.sells.toLocaleString('en-US')} sells since ${t.first}, each trade counted once`,
    note:`since ${t.first} · last filed ${t.lastFiled}`}:none('his trade reports aren\'t read yet');
  return {net,stocks,trades:tr,year};
}
