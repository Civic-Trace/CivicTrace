// The Trackers page's About view (#trackers-about, since Nov. 24, 2026): what each tracker follows, drawn from the same
// lists the site counts with (public/trackers.js, public/industries.js), so it never goes out of date. The kinds of data
// a tracker reads, every tracker at a glance, and a panel for each one: its companies and groups, its PACs by FEC ID and
// by name, its named people, the gifts passed on, its own super PACs, and what it leaves out. Shown only; nothing here
// is used in a grade. app.js passes the counts it has on hand (members who took some this cycle, and in their career).
import {COMPANIES,EXECUTIVES,SUPER_PACS,INDUSTRY_LABEL} from './industries.js';

const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// An FEC name in readable case, keeping the abbreviations in capitals.
export const titleCase=n=>String(n||'').toLowerCase().replace(/(^|[\s(/&'-])([a-z])/g,(x,a,b)=>a+b.toUpperCase())
  .replace(/\b(Pac|Llc|Ba|Usa|Us|Ii|Rtx|Ibm|Amd|Ge|Bae|Saic|Caci|Kbr|Bwx|Drs|Bny|Pnc|Rjc|Dmfi|Usi|Cvs|Bio|Gsk|Ema|Sbc|Nswa|Afpmpac|Mpac|Vpac|Qpac|Iti|Bsa|Ici|Lpl|Edj|Fmr|Cme|Axppac|Msvpac|Saipac)\b/g,w=>w.toUpperCase());
// A name pattern in plain words: the alternatives it accepts, without the regular-expression marks.
export function human(re){
  const src=re instanceof RegExp?re.source:String(re);
  const s=src.replace(/\(\?![^)]*\)/g,'').replace(/\\b/g,'').replace(/\^/g,'').replace(/\$$/,'');
  const parts=[];let depth=0,cur='';
  for(const ch of s){if(ch==='(')depth++;if(ch===')')depth--;if(ch==='|'&&depth===0){parts.push(cur);cur='';}else cur+=ch;}
  parts.push(cur);
  return parts.map(p=>p.replace(/\\\.\?/g,'.').replace(/\\\./g,'.').replace(/\[([^\]]*)\]/g,(m,c)=>c[0]||'').replace(/\\s[*+]?/g,' ')
    .replace(/\.\*/g,'…').replace(/\?/g,'').replace(/\\/g,'').replace(/\(([^)]*)\)/g,(m,c)=>'('+c.split('|').join(' / ')+')').replace(/\s+/g,' ').trim()).filter(Boolean);
}
// What each tracker leaves out, and a note where one helps (kept here, beside the panel that shows them).
export const LEFT_OUT={
  aipac:['J Street (approved: it often backs candidates AIPAC works against)','PACs that never say they are about Israel: the Maryland Association for Concerned Citizens PAC and Mid Manhattan PAC','NATPAC 1947 (a real-estate PAC some outside sites list as pro-Israel)','Every individual donor not approved by name, and the named donors\' super PAC money'],
  pharma:['Medical device makers','Drug distributors','Hospitals','Drugstore chains','Health insurers and PBMs (their own tracker)'],
  insurers:['Drugmakers (Big Pharma)','Drugstore chains (CVS Health is in, as the owner of Aetna and Caremark)','Hospitals'],
  oil:['Koch Industries','Coal and mining','Gas utilities'],
  tech:['Telecom and cable companies'],
  crypto:['Crypto companies not on the crypto and AI list'],
  defense:['Commercial-only aerospace','Space launch companies','The rest of GE and Honeywell (only their aerospace PACs count)','Defense trade groups (they have no PACs)'],
  wallstreet:['Community banks and the state bankers associations','Credit unions','Insurance companies'],
  union:['Committees the FEC lists as a union\'s that aren\'t one (checked by hand): the National Apartment Association\'s PAC, the Aerospace and Defense PAC, Fund for a Conservative Future, Vote to Elect Republicans Now PAC, a corn processors\' cooperative, MACPAC, Tidewater PAC and Blue Cross Blue Shield of South Carolina\'s federal programs committee','Firefighter-named PACs that aren\'t unions (several are known scam PACs); the firefighters\' union, the IAFF, is in','The Working Families Party (a party, not a union)','Union members\' own gifts'],
  environment:['Clean-energy companies and their trade groups (American Clean Power and others)','State-only groups (the state leagues of conservation voters), except where they spent on a federal race','"Defund Sierra Club PAC" (against the Sierra Club, despite its name)'],
  peace:['The Pro-Israel Lobby\'s PACs (their own tracker)','Groups without a federal PAC (IfNotNow, the Uncommitted movement, Track AIPAC)','Justice Democrats and other progressive groups whose focus is broader']};
export const NOTES={
  aipac:'The tracker was called AIPAC until November 14, 2026; its links still use "aipac". The named donors are Miriam and Sheldon Adelson and the 20 people who gave United Democracy Project, AIPAC\'s super PAC, $1 million or more in 2021–2026 (FEC). The site states that giving, never a label for their beliefs.',
  pharma:'Split from Health Insurers + PBMs on November 18, 2026: drugmakers and insurers often lobby against each other on drug prices, though both give mostly to the same members (the health committees). PAC checks only: no super PAC of its own, and its people\'s gifts aren\'t read yet.',
  insurers:'The three biggest PBMs belong to insurers (Optum Rx to UnitedHealth, Caremark to CVS Health, Express Scripts to Cigna), so they\'re here. PAC checks only: no super PAC of its own, and its people\'s gifts aren\'t read yet.',
  oil:'PAC checks only: no super PAC of its own, and its people\'s gifts aren\'t read yet.',
  tech:'The AI companies, their executives and the AI super PACs come from the crypto and AI list. Their people\'s gifts are read by the refresh and shown beside the PAC checks.',
  crypto:'The crypto companies, their executives and the crypto super PACs come from the crypto and AI list. Their people\'s gifts are read by the refresh and shown beside the PAC checks.',
  defense:'PAC checks only: no super PAC of its own, and its people\'s gifts aren\'t read yet. Palantir\'s PAC is Big Tech + AI\'s by ID and counts here by name.',
  wallstreet:'PAC checks only: no super PAC of its own, and its people\'s gifts aren\'t read yet.',
  union:'A cause group (since November 28, 2026): shown in its own section, with a gray ● for "took some", and not part of the No lobby money bonus. Its PACs are every committee the FEC lists with a labor organization as its connected organization (public/labor-pacs.js, from npm run trackers:labor), and the bulk-file scripts also count a union committee that\'s newer than that list, by the same FEC label.',
  environment:'A cause group (since November 28, 2026): shown in its own section, with a gray ● for "took some", and not part of the No lobby money bonus. Most of its money is outside spending: the LCV Victory Fund, EDF Action Votes and NRDC Action Votes.',
  peace:'A cause group (since November 28, 2026): shown in its own section, with a gray ● for "took some", and not part of the No lobby money bonus. J Street works mostly by collecting gifts from donors and passing them on to campaigns, which count here as AIPAC\'s do for the Pro-Israel Lobby; its passed-on gifts are read for this cycle.'};
// The hover card on each name in "Tracking Lobby Money" (Jan. 2, 2027, the owner's wording): what the money is, why it could matter,
// and what is counted. Shown only; nothing here is used in a grade. "What critics say" is what critics say, never a finding. Cause groups have no "why" line. Sources for each "why" (read Jan. 2, 2027):
// Pro-Israel: AIPAC on weapons sales and the aid agreement (aipac.org memos); Pharma: PhRMA's 2023 lawsuit against Medicare
// negotiation (Sen. Wyden's statement); Insurers: AHIP on the 2024 Medicare Advantage rate notice (Healthcare Dive);
// Oil: API against the 2022 methane fee (DeSmog, api.org), Harvard study on Exxon (Science, 2023); Tech + AI: the Senate's
// 99-1 vote on the state AI-law ban (Time) and the Data Center Coalition on the Ratepayer Protection Act (E&E News);
// Crypto: the Blockchain Association on the GENIUS Act (Decrypt); Defense: CBO deficit report (cbo.gov/publication/61986),
// Marketplace on defense lobbying; Wall Street: Warren and Sanders letters, Sept. 2025 (Banking Dive).
// Sources for "What critics say about it" (pages opened Jan. 2, 2027). SOURCED = a named critic says it on that page; PARTLY = the page
// supports only part of the bullet; NOT FOUND = no named critic found yet (held for the owner's decision).
// Owner's call, Jan. 2, 2027: the four PARTLY bullets were reworded to what the sources do support (Pharma 2, Tech + AI 2, Crypto 3, Defense 1).
// The heading reads "What critics say, or it says itself": Pro-Israel 2 is AIPAC's own stated position, kept on purpose (owner's call, Jan. 2, 2027).
// Pro-Israel 1 SOURCED: Sen. Sanders and FCNL's Hassan el-Tayyab, "a majority of Senate Democrats now oppose unconditional aid to Israel"
//   (aljazeera.com/news/2026/4/16/senate-vote-on-arms-sale-shows-massive-cracks-in-us-support-for-israel). 2 NOT FOUND as a critic's claim:
//   the position itself is AIPAC's own (aipac.org/press-release/unilateral-recognition-of-palestinian-state, Sept. 21, 2025; aipac.org/memos/american-recognition-palestinian-state, Feb. 2024).
//   3 (now "Spend heavily in primaries against Israel's critics") SOURCED: Rep. Nadler, AIPAC's spending was "not necessary"; NPR's Van Jones, AIPAC "has somehow become the symbol of everything that's wrong with money in politics" (npr.org/2026/08/13/nx-s1-5923565/aipac-israel-primary-elections). Earlier wording had only unnamed House Democrats (axios.com/2024/06/26/democrats-aipac-jamaal-bowman-george-latimer; Rep. Nadler there says only that AIPAC's spending was "not necessary").
// Pharma 1 SOURCED: Revolving Door Project, Ananya Kalahasti (therevolvingdoorproject.org/big-pharma-sues-to-keep-drug-prices-sky-high/); Harvard's Aaron Kesselheim says the suit can delay
//   negotiation (kffhealthnews.org/news/article/column-big-pharma-drug-price-regulation-tactics-medicare-negotiations/). 2 PARTLY: same piece says drugmakers "been trying to keep prices high". 3 SOURCED: Elisabeth Rosenthal, KFF Health News, Humira "patent thicket" (same URL).
// Insurers 1 SOURCED: MedPAC, paid "14% more" than traditional Medicare, about $76B (statnews.com/2026/03/12/medicare-advantage-overpayments-76-billion-dollars-medpac-says/).
//   2 SOURCED: Sen. Blumenthal, insurers "deny care to vulnerable seniors—simply to make more money" (blumenthal.senate.gov, Permanent Subcommittee on Investigations release, Oct. 2024).
//   3 SOURCED: FTC Chair Khan with Commissioners Bedoya and Slaughter, markups "up to 4,000 percent" and favoring their own pharmacies (ftc.gov/system/files/ftc_gov/pdf/Khan-Bedoya-Slaughter-Statement-Pharmacy-Benefit-Managers-Report.pdf).
// Oil 1 SOURCED: Sen. Whitehouse, the industry "has run the biggest and most malevolent propaganda operation the country has ever seen" (dailyclimate.org/democratic-senator-says-fossil-fuel-lobbying-has-silenced-climate-action-in-congress-2673091372.html). 2 SOURCED: Fieldnotes' Julia Kane and EDF's Jacquelyn Kellar-Davis (desmog.com/2026/09/25/oil-api-axpc-trump-epa-effectively-gut-methane-fee-oooobc-rules-affordability-climate-crises/).
//   3 SOURCED: Friends of the Earth's Lukas Shankar-Ross and FACT Coalition's Zorka Milin; $110B over the decade (insideclimatenews.org/news/24032025/congress-oil-industry-tax-breaks/). The Tax Foundation's Alex Muresianu disputes that these are subsidies.
// Tech + AI 1 SOURCED: Sens. Warren, Van Hollen and Blumenthal, Dec. 16, 2025 (warren.senate.gov/newsroom/press-releases/senator-warren-lawmakers-open-investigation-into-big-tech-data-centers-role-in-driving-up-families-utility-costs).
//   2 PARTLY: Sen. Sanders, Congress is "way behind", wants "democratic oversight" (pbs.org/newshour/politics/ocasio-cortez-and-sanders-push-bill-to-impose-ai-data-center-moratorium); jobs and kids not quoted there.
//   3 SOURCED: same Warren, Van Hollen and Blumenthal letter, "American families bankroll the electricity costs of trillion-dollar tech companies" (first URL above).
// Crypto 1 SOURCED: Sen. Warren on the GENIUS Act (decrypt.co/331818/elizabeth-warren-pay-the-price-genius-act); Public Citizen (contact Bartlett Naylor), "a race to the bottom" (citizen.org/article/senate-vote-no-on-musk-crypto-bill/).
//   2 SOURCED: Public Citizen, state registration "allows a race to the bottom, where unscrupulous sponsors would seek the state with most convenient rules" (same letter). 3 PARTLY: same letter, "crypto scams abound", prices "gyrate wildly"; nothing on everyday investors.
// Defense 1 PARTLY: Hartung and Semler (Quincy Institute), budget from $507B to $843B (home.watson.brown.edu/sites/default/files/Research/Profits of War_Hartung and Semler_Costs of War_Quincy FINAL.pdf); Taxpayers for Common Sense's Steve Ellis on contractors' influence
//   (taxpayer.net/?p=86076); nothing there on the deficit. 2 SOURCED: Taxpayers for Common Sense, taxpayer-funded bailouts and about 1,500 program increases, 72% for projects the Pentagon did not request (taxpayer.net/?p=86076). 3 SOURCED: Hartung and Semler, arms makers benefit from aid to Ukraine and Israel (same Quincy report).
// Wall Street 1 SOURCED: Sens. Warren and Sanders, "JPMorgan is rewarding its wealthy shareholders" (bankingdive.com/news/warren-sanders-eslr-lending-dividends-buybacks-bank-ceos-jpmorgan-bofa-citi-goldman/759647/).
//   2 SOURCED: Sens. Warren and Sanders, lower capital requirements lead to "increased dividends, buybacks and bonuses" (Banking Dive, same URL). 3 SOURCED: Sens. Warren, Baldwin and 8 others, May 19, 2025 (warren.senate.gov/newsroom/press-releases/warren-baldwin-lawmakers-challenge-trump-to-close-carried-interest-loophole).
export const LOBBY_TIPS={
  aipac:{what:'Money from AIPAC and PACs set up to support Israel.',critics:["Approve military aid and weapons sales to Israel without conditions on how they're used", 'Oppose recognizing a Palestinian state', "Spend heavily in primaries against Israel's critics"],counts:"PAC checks from AIPAC, NORPAC, DMFI and others, donor gifts they passed on, and gifts from AIPAC's biggest super PAC donors."},
  pharma:{what:'Money from drugmakers and their trade groups.',critics:["Limit Medicare's power to negotiate lower drug prices", 'Fight to keep drug prices high', 'Protect patents and exclusive rights that keep cheaper generics off the market'],counts:'PAC checks from Pfizer, Merck, AbbVie, Lilly, PhRMA, BIO and others.'},
  insurers:{what:'Money from health insurers, the drug middlemen (PBMs) they own, and their trade groups.',critics:["Keep Medicare Advantage payments high, at taxpayers' expense", 'Protect the insurer tools that delay or deny care, like prior authorization', 'Let PBMs keep profiting from the drug prices they negotiate'],counts:'PAC checks from UnitedHealth, CVS Health, Cigna, Elevance, Humana, Blue Cross Blue Shield plans and others.'},
  oil:{what:'Money from drillers, refiners, pipelines and LNG exporters.',critics:['Block climate action through a decades-long propaganda operation', 'Weaken rules that cut emissions and pollution', 'Keep tax breaks and subsidies for fossil fuels'],counts:'PAC checks from ExxonMobil, Chevron, ConocoPhillips, Valero, the American Petroleum Institute and others.'},
  tech:{what:'Money from big tech platforms, chipmakers and AI companies.',critics:['Speed up data center construction, despite the damage to utility bills', 'Speed up AI with few limits, despite its unknown impact on society', "Charge families for data centers' power costs"],counts:'PAC checks from Alphabet, Microsoft, Meta, Amazon, Oracle and others.'},
  crypto:{what:'Money from crypto companies and their trade group.',critics:['Loosen consumer protections on crypto and stablecoins', 'Let stablecoin sponsors pick the state with the easiest rules', 'Leave everyday investors exposed to crypto scams and wild price swings'],counts:'PAC checks from Coinbase and the Blockchain Association. $0 here means no PAC checks to the campaign, not no crypto backing. Most crypto political money runs through super PACs.'},
  defense:{what:'Money from makers of weapons, warships, warplanes and military technology.',critics:['Approve bigger Pentagon budgets', "Get bailouts and program boosts the Pentagon didn't ask for", 'Keep arms flowing to wars abroad'],counts:'PAC checks from Lockheed Martin, RTX, Boeing, Northrop Grumman, Palantir and others.'},
  wallstreet:{what:'Money from big banks, investment firms, exchanges and card companies.',critics:["Loosen the rules on big banks and how they handle customers' money", 'Cut the capital banks must hold, so more goes to shareholder payouts', 'Keep tax breaks that mostly help wealthy investors, like carried interest'],counts:'PAC checks from JPMorgan, Goldman Sachs, BlackRock, Visa, the American Bankers Association and others.'},
  union:{what:"Money from labor unions' PACs.",counts:'PAC checks from unions like AFSCME, SEIU and the Teamsters.'},
  environment:{what:'Money from climate and conservation groups.',counts:"PAC checks from the League of Conservation Voters, Sierra Club, NRDC and others. Most of these groups' money is outside spending, which isn't counted."},
  peace:{what:'Money from J Street and Arab and Muslim American groups.',counts:'PAC checks from JStreetPAC, Emgage, Arab American PAC and others, plus gifts J Street passed on.'}};
// The FEC's names for the committees on file, by ID (from the FEC committee records, Nov. 14, 2026).
export const PAC_NAMES={
  // the cause groups' (Nov. 28, 2026; the union PACs are listed by their label, not by name)
  C00252940:"LEAGUE OF CONSERVATION VOTERS ACTION FUND",C00431601:"OCEANS PAC",C00806893:"JANE FONDA CLIMATE PAC",C00471540:"ENVIRONMENTAL DEFENSE ACTION FUND PAC (EDAF PAC)",
  C00548008:"NRDC ACTION FUND INC PAC",C00135368:"SIERRA CLUB POLITICAL COMMITTEE",C00774497:"BIPARTISAN CLIMATE FUND",C00722348:"NATIONAL WILDLIFE FEDERATION ACTION FUND POLITICAL COMMITTEE",
  C00476697:"NATIONAL WILDLIFE FEDERATION ACTION FUND POLITICAL ACTION COMMITTEE",C00442020:"ENVIRONMENT AMERICA INC. VOTER ACTION (ABBV. 'ENVIRONMENT AMERICA VOTER ACTION')",
  C00141044:"FRIENDS OF THE EARTH ACTION POLITICAL ACTION COMMITTEE",C00735183:"CLIMATE CABINET PAC",C00880237:"CONSERVATIVE CLIMATE ACTION PAC",C00954990:"ADVANCING CLIMATE SOLUTIONS ACTION FUND",
  C00674697:"SUNRISE PAC",C00548461:"CLIMATE HAWKS VOTE POLITICAL ACTION",C00503318:"DEFENDERS OF WILDLIFE ACTION FUND PAC",C00523019:"DEFENDERS OF WILDLIFE ACTION COMMITTEE",
  C00278424:"NEW YORK LEAGUE OF CONSERVATION VOTERS FEDERAL FUND",C00441949:"JSTREETPAC",C00453704:"EMGAGE FEDERAL POLITICAL ACTION COMMITTEE",C00949958:"PALESTINE AMERICAN LEAGUE - PAC",
  C00860254:"MUSLIMS UNITED PAC",C00866772:"ILLINOIS MUSLIM POLITICAL ACTION COMMITTEE",C00396556:"MCARE (MUSLIM COMMUNITY ADVOCATES FOR TIGHTS & EMPOWERMENT) - FEDERAL",
  C00346239:"ARAB AMERICAN POLITICAL ACTION COMMITTEE",
  C00797670:"AMERICAN ISRAEL PUBLIC AFFAIRS COMMITTEE POLITICAL ACTION COMMITTEE",
  C00247403:"NORPAC",
  C00139659:"JOINT ACTION COMMITTEE FOR POLITICAL AFFAIRS",
  C00135541:"TO PROTECT OUR HERITAGE PAC",
  C00710848:"DMFI PAC",
  C00345132:"REPUBLICAN JEWISH COALITION POLITICAL ACTION COMMITTEE (RJC-PAC)",
  C00251876:"AMGEN INC. POLITICAL ACTION COMMITTEE",
  C00536573:"ABBVIE POLITICAL ACTION COMMITTEE",
  C00016683:"PFIZER INC. PAC",
  C00010983:"JOHNSON & JOHNSON POLITICAL ACTION COMMITTEE",
  C00199257:"GENENTECH INC. POLITICAL ACTION COMMITTEE (GENENPAC)",
  C00097485:"MERCK & CO., INC., EMPLOYEES POLITICAL ACTION COMMITTEE (MERCK PAC)",
  C00082792:"ELI LILLY AND COMPANY POLITICAL ACTION COMMITTEE",
  C00468660:"VERTEX PHARMACEUTICALS INCORPORATED POLITICAL ACTION COMMITTEE (VPAC)",
  C00021972:"PHARMACEUTICAL RESEARCH & MANUFACTURERS OF AMERICA BETTER GOVERNMENT COMMITTEE",
  C00199703:"GLAXOSMITHKLINE LLC PAC (GSK PAC)",
  C00355677:"BIOTECHNOLOGY INNOVATION ORGANIZATION PAC (BIO PAC)",
  C00396895:"GILEAD SCIENCES INC HEALTHCARE POLICY PAC",
  C00332395:"VIATRIS INC. POLITICAL ACTION COMMITTEE (VIAPAC)",
  C00420398:"BOEHRINGER INGELHEIM USA CORPORATION POLITICAL ACTION COMMITTEE (BOEHRINGER PAC)",
  C00390351:"BIOGEN INC. POLITICAL ACTION COMMITTEE A.K.A 'BIOGEN PAC'",
  C00424838:"NOVO NORDISK INC. PAC (NOVO NORDISK PAC)",
  C00033969:"NOVARTIS CORPORATION POLITICAL ACTION COMMITTEE",
  C00281162:"BAYER US LLC EMPLOYEE POLITICAL ACTION COMMITTEE (BAYERPAC)",
  C00562264:"REGENERON PHARMACEUTICALS, INC. PAC",
  C00035675:"BRISTOL-MYERS SQUIBB COMPANY POLITICAL ACTION COMMITTEE",
  C00441733:"TAKEDA PHARMACEUTICALS AMERICA INC. POLITICAL ACTION COMMITTEE",
  C00780171:"ORGANON & CO. EMPLOYEE POLITICAL ACTION COMMITTEE",
  C00144345:"SANOFI US SERVICES INC. EMPLOYEES' POLITICAL ACTION COMMITTEE",
  C00084061:"BLUE CROSS BLUE SHIELD OF MICHIGAN PAC",
  C00085316:"THE CIGNA GROUP EMPLOYEE POLITICAL ACTION COMMITTEE",
  C00161141:"GUIDEWELL MUTUAL HOLDING CORPORATION POLITICAL ACTION COMMITTEE (GUIDEWELL PAC)",
  C00194746:"BLUEPAC - BLUE CROSS BLUE SHIELD ASSOCIATION PAC",
  C00197228:"ELEVANCE HEALTH, INC. POLITICAL ACTION COMMITTEE (ELEVANCE HEALTH PAC)",
  C00199711:"HEALTH CARE SERVICE CORPORATION EMPLOYEES' POLITICAL ACTION COMMITTEE",
  C00271007:"HUMANA INC. POLITICAL ACTION COMMITTEE",
  C00274431:"UNITEDHEALTH GROUP INCORPORATED PAC (UNITEDHEALTH GROUP PAC)",
  C00276311:"BLUE CROSS AND BLUE SHIELD OF NEBRASKA PAC",
  C00384818:"CVS HEALTH PAC",
  C00388819:"PHARMACEUTICAL CARE MANAGEMENT ASSOCIATION POLITICAL ACTION COMMITTEE (PCMA PAC)",
  C00397851:"CENTENE CORPORATION POLITICAL ACTION COMMITTEE (CENTENE PAC)",
  C00430256:"MOLINA HEALTHCARE, INC. PAC",
  C00450056:"INDEPENDENCE BLUE CROSS LLC PAC",
  C00457242:"BLUE CROSS BLUE SHIELD OF ALABAMA PAC",
  C00035006:"CHEVRON EMPLOYEES POLITICAL ACTION COMMITTEE - CHEVRON CORPORATION",
  C00513549:"PHILLIPS 66 PAC",
  C00121368:"EXXON MOBIL CORPORATION POLITICAL ACTION COMMITTEE (EXXONMOBIL PAC)",
  C00040394:"THE WILLIAMS COMPANIES, INC. POLITICAL ACTION COMMITTEE",
  C00755454:"US ENERGY PAC (THE PAC OF AMERICAN EXPLORATION & PRODUCTION COUNCIL, INC.)",
  C00551184:"CONTINENTAL RESOURCES, INC. POLITICAL ACTION COMMITTEE",
  C00109546:"VALERO ENERGY CORPORATION POLITICAL ACTION COMMITTEE",
  C00354753:"DEVON ENERGY CORPORATION POLITICAL ACTION COMMITTEE (DEC PAC)",
  C00342766:"HF SINCLAIR CORPORATION POLITICAL ACTION COMMITTEE (DINO PAC)",
  C00246306:"IPAA WILDCATTERS FUND",
  C00035204:"ENERGY MARKETERS OF AMERICA SMALL BUSINESS COMMITTEE PAC (EMA SBC PAC)",
  C00483677:"AMERICAN PETROLEUM INSTITUTE POLITICAL ACTION COMMITTEE (API PAC)",
  C00430157:"CHENIERE ENERGY, INC. PAC",
  C00496307:"MARATHON PETROLEUM CORPORATION EMPLOYEES POLITICAL ACTION COMMITTEE (MPAC)",
  C00112896:"CONOCOPHILLIPS SPIRIT PAC",
  C00429662:"ENBRIDGE (U.S.) INC. POLITICAL ACTION COMMITTEE (ENBRIDGE PAC)",
  C00039503:"SHELL USA, INC. EMPLOYEE POLITICAL AWARENESS COMMITTEE",
  C00525055:"TRANSCANADA USA SERVICES, INC. PAC (TC PAC)",
  C00035691:"HALLIBURTON COMPANY PAC",
  C00431932:"OVINTIV USA INC. PAC",
  C00686287:"PLAINS ALL AMERICAN GP LLC PAC",
  C00083857:"OCCIDENTAL PETROLEUM CORPORATION POLITICAL ACTION COMMITTEE",
  C00116145:"INTERSTATE NATURAL GAS ASSOCIATION OF AMERICA POLITICAL ACTION COMMITTEE",
  C00426569:"WESTERN ENERGY ALLIANCE PAC",
  C00415026:"AMERICAN FUELS AND PETROCHEMICAL MANUFACTURERS ASSOCIATION POLITICAL ACTION COMMITTEE (AFPMPAC)",
  C00736421:"DELEK US HOLDINGS LLC PAC  (AKA DK PAC)",
  C00488080:"NATIONAL STRIPPER WELL ASSOCIATION PAC (NSWA PAC)",
  C00510016:"TARGA RESOURCES CORP. FEDERAL PAC",
  C00721647:"NEXTDECADE CORPORATION POLITICAL ACTION COMMITTEE",
  C00215384:"ONEOK INC. EMPLOYEE POLITICAL ACTION COMMITTEE",
  C00135855:"DIAMONDBACK ENERGY, INC. POLITICAL ACTION COMMITTEE (DIAMONDBACK ENERGY PAC)",
  C00486779:"LIQUID ENERGY PIPELINE ASSOCIATION PAC",
  C00151175:"EQT CORPORATION PAC",
  C00438754:"ENERGY TRANSFER EMPLOYEE MANAGEMENT COMPANY PAC (ENERGY TRANSFER PAC)",
  C00705996:"DIVERSIFIED GAS & OIL CORPORATION PAC",
  C00279224:"APACHE CORPORATION POLITICAL ACTION COMMITTE",
  C00496752:"ENTERPRISE PRODUCTS PARTNERS L.P. POLITICAL ACTION COMMITTEE",
  C00567081:"ENERGY INFRASTRUCTURE COUNCIL POLITICAL ACTION COMMITTEE",
  C00428623:"GOOGLE LLC NETPAC",
  C00227546:"MICROSOFT CORPORATION STAKEHOLDERS VOLUNTARY PAC - MSVPAC",
  C00360354:"AMAZON.COM SERVICES LLC SEPARATE SEGREGATED FUND (AMAZON PAC)",
  C00362707:"CISCO SYSTEMS, INC. FEDERAL PAC",
  C00328369:"TECHNOLOGY NETWORK (TECHNET) FEDERAL PAC",
  C00369751:"DELL TECHNOLOGIES, INC. POLITICAL ACTION COMMITTEE",
  C00125641:"INTEL CORPORATION POLITICAL ACTION COMMITTEE",
  C00339085:"QUALCOMM INCORPORATED POLITICAL ACTION COMMITTEE (QPAC)",
  C00498691:"EMPLOYEES OF PALANTIR TECHNOLOGIES INC. PAC",
  C00419036:"INFORMATION TECHNOLOGY INDUSTRY COUNCIL POLITICAL ACTION COMMITTEE  (ITI PAC)",
  C00375048:"CONSUMER TECHNOLOGY ASSOCIATION PAC",
  C00323048:"ORACLE AMERICA, INC. POLITICAL ACTION COMMITTEE (ORACLE PAC)",
  C00502906:"META PLATFORMS, INC. PAC",
  C00907683:"UBER TECHNOLOGIES, INC. SEPARATE SEGREGATED FUND",
  C00416685:"BSA BUSINESS SOFTWARE ALLIANCE, INC. PAC (BSA PAC)",
  C00804179:"COINBASE, INC. INNOVATION PAC (COINBASE INNOVATION PAC)",
  C00824896:"BLOCKCHAIN ASSOCIATION POLITICAL ACTION COMMITTEE (BA PAC)",
  C00303024:"LOCKHEED MARTIN CORPORATION EMPLOYEES' POLITICAL ACTION COMMITTEE",
  C00097568:"EMPLOYEES OF RTX CORPORATION POLITICAL ACTION COMMITTEE",
  C00078451:"GENERAL DYNAMICS CORPORATION POLITICAL ACTION COMMITTEE (GENERAL DYNAMICS EMPLOYEE PAC)",
  C00088591:"EMPLOYEES OF NORTHROP GRUMMAN CORPORATION PAC",
  C00142711:"THE BOEING COMPANY PAC",
  C00100321:"L3HARRIS TECHNOLOGIES, INC. PAC",
  C00129122:"AEROJET ROCKETDYNE AN L3HARRIS TECHNOLOGIES COMPANY PAC",
  C00281212:"BAE SYSTEMS INC. POLITICAL ACTION COMMITTEE (BAE SYSTEMS USA PAC)",
  C00546234:"LEIDOS INC. POLITICAL ACTION COMMITTEE",
  C00709816:"BOOZ ALLEN HAMILTON INC. PAC (BOOZ ALLEN PAC)",
  C00208983:"MANTECH INTERNATIONAL CORPORATION POLITICAL ACTION COMMITTEE   ( A.K.A 'MANTECH PAC')",
  C00383992:"PERATON CORP. POLITICAL ACTION COMMITTEE (A.K.A. 'PERATON PAC')",
  C00731414:"AMENTUM HOLDINGS, INC. PAC (AMENTUM PAC)",
  C00760710:"V2X, INC. POLITICAL ACTION COMMITTEE",
  C00215285:"GENERAL ATOMICS POLITICAL ACTION COMMITTEE",
  C00123612:"TEXTRON INC. POLITICAL ACTION COMMITTEE",
  C00367995:"SIERRA NEVADA COMPANY, LLC POLITICAL ACTION COMMITTEE",
  C00365502:"BWX TECHNOLOGIES, INC POLITICAL ACTION COMMITTEE",
  C00686709:"KRATOS DEFENSE & SECURITY SOLUTIONS, INC. POLITICAL ACTION COMMITTEE (KRATOS PAC)",
  C00797530:"AEROVIRONMENT, INC PAC",
  C00516864:"AUSTAL USA LLC FEDERAL POLITICAL ACTION COMMITTIEE",
  C00763623:"ANDURIL INDUSTRIES, INC. POLITICAL ACTION COMMITTEE (ANDURIL PAC)",
  C00782532:"SHIELD AI POLITICAL ACTION COMMITTEE (SAIPAC)",
  C00919555:"SARONIC TECHNOLOGIES INC. PAC",
  C00275123:"LEONARDO DRS PAC",
  C00890830:"AMERICAN RHEINMETALL DEFENSE, INC. POLITICAL ACTION COMMITTEE",
  C00437566:"ELBIT SYSTEMS OF AMERICA LLC POLITICAL ACTION COMMITTEE (ELBIT AMERICA PAC)",
  C00024869:"GENERAL ELECTRIC COMPANY AEROSPACE EMPLOYEE POLITICAL ACTION COMMITTEE (GE AEROSPACE PAC)",
  C00004275:"AMERICAN BANKERS ASSOCIATION PAC (BANKPAC)",
  C00008474:"CITIGROUP INC. PAC - FEDERAL (CITI PAC - FEDERAL)",
  C00017558:"THE BANK OF NEW YORK MELLON CORPORATION BIPARTISAN PAC (BNY BIPAC)",
  C00034595:"WELLS FARGO AND COMPANY EMPLOYEE PAC (AKA WELLS FARGO EMPLOYEE PAC)",
  C00035519:"BIPARTISAN VOLUNTARY PUBLIC AFFAIRS COMMITTEE OF THE PNC FINANCIAL SERVICES GROUP, INC. (PNC PAC)",
  C00035535:"CONSUMER BANKERS ASSOCIATION PAC",
  C00040535:"AMERICAN EXPRESS COMPANY POLITICAL ACTION COMMITTEE (AXPPAC)",
  C00072751:"STATE STREET BANK AND TRUST COMPANY VOLUNTARY POLITICAL ACTION COMMITTEE",
  C00076299:"CME GROUP INC. PAC",
  C00104299:"JPMORGAN CHASE & CO. FEDERAL POLITICAL ACTION COMMITTEE",
  C00105981:"INVESTMENT COMPANY INSTITUTE POLITICAL ACTION COMMITTEE (ICI PAC)",
  C00133389:"FUTURES INDUSTRY POLITICAL ACTION COMMITTEE",
  C00186064:"FEDERAL BIPARTISAN VOLUNTARY PUBLIC AFFAIRS COMMITTEE OF THE PNC FINANCIAL SERVICES GROUP, INC. (PNC",
  C00253369:"INVESCO HOLDING COMPANY (US), INC. EMPLOYEE POLITICAL ACTION COMMITTEE",
  C00300178:"WELLS FARGO AND COMPANY EMPLOYEES GOOD GOVERNMENT FEDERAL FUND II",
  C00306894:"MANAGED FUNDS ASSOCIATION POLITICAL ACTION COMMITTEE",
  C00326595:"CAPITAL ONE FINANCIAL CORP. ASSOC. POLITICAL FUND",
  C00327072:"SANTANDER HOLDINGS USA INC. PAC (SANTANDER US PAC)",
  C00337626:"MORGAN STANLEY POLITICAL ACTION COMMITTEE",
  C00350744:"THE GOLDMAN SACHS GROUP, INC. POLITICAL ACTION COMMITTEE",
  C00364778:"BANK OF AMERICA CORPORATION FEDERAL PAC",
  C00365122:"VISA, INC. POLITICAL ACTION COMMITTEE",
  C00366013:"NASDAQ, INC. PAC (NASDAQ PAC)",
  C00380550:"FMR LLC POLITICAL ACTION COMMITTEE - FEDERAL (FIDELITY PAC)",
  C00386524:"TRUIST FINANCIAL CORPORATION FEDERAL PAC",
  C00410266:"THE VANGUARD GROUP COMMITTEE FOR RESPONSIBLE GOVERNMENT",
  C00410274:"MASTERCARD INTERNATIONAL INC. EMPLOYEE PAC (MASTERCARD PAC) OR (MASTERCARD EMPLOYEE PAC)",
  C00410407:"EDJ HOLDING COMPANY, INC. POLITICAL ACTION COMMITTEE (EDWARD JONES PAC)",
  C00431312:"SECURITIES INDUSTRY AND FINANCIAL MARKETS ASSOCIATION POLITICAL ACTION COMMITTEE",
  C00479246:"BLACKROCK FUNDS SERVICES GROUP LLC POLITICAL ACTION COMMITTEE (BLACKROCK PAC)",
  C00486217:"LPL FINANCIAL LLC POLITICAL ACTION COMMITTEE (LPL PAC)",
  C00488882:"U.S. BANCORP FEDERAL POLITICAL ACTION COMMITTEE",
  C00494534:"THE BANK OF NEW YORK MELLON CORPORATION FEDERAL PAC (BNY FEDPAC)",
  C00495002:"AMERICAN INVESTMENT COUNCIL POLITICAL ACTION COMMITTEE",
  C00515148:"NORTHERN TRUST CORPORATION FEDERAL POLITICAL ACTION COMMITTEE (NORTHERN TRUST FEDERAL PAC)",
  C00579540:"ALLY FINANCIAL INC. ADVOCACY POLITICAL ACTION COMMITTEE",
  C00589119:"SYNCHRONY FINANCIAL EMPLOYEES POLITICAL ACTION COMMITTEE (SYNCPAC)",
  C00689091:"THE CARLYLE GROUP INC. PAC (AKA 'CARLYLE PAC')"};

const list=xs=>xs.length<=1?xs.join(''):xs.length===2?xs.join(' and '):`${xs.slice(0,-1).join(', ')} and ${xs.at(-1)}`;
// The companies on the crypto and AI list a tracker reads, and their approved executives.
export const listCompanies=t=>COMPANIES.filter(c=>(t.industries||[]).includes(c.industry));
export const executivesOf=t=>{const cs=new Map(listCompanies(t).map(c=>[c.key,c]));return EXECUTIVES.filter(e=>cs.has(e.company)).map(e=>({...e,companyName:cs.get(e.company).name}));};
const ownCompanies=t=>(t.companies||[]).filter(c=>!/crypto and AI list/.test(c));
// The five kinds of money a tracker can read: which trackers read each, from their own settings.
export function kinds(trackers){
  const names=f=>list(trackers.filter(f).map(t=>t.name)),all=trackers.length;
  return [
    {name:'PAC checks',tag:['yes','Counted'],who:`All ${all} trackers`,what:'Checks from the tracker\'s PACs to a member\'s campaign, refunds taken off.',src:'FEC bulk files: PAC-to-candidate contributions and the committee list, this cycle and every cycle since 1979–80; plus each reviewed profile\'s own PAC lines.'},
    {name:'Gifts passed on',tag:['yes','Counted'],who:names(t=>t.routed?.length),what:'Donors\' gifts a group collects and forwards to a campaign (earmarks).',src:'Each group\'s PAC payments (FEC Schedule B), read with the FEC key.'},
    {name:'Named donors\' own checks',tag:['yes','Counted'],who:names(t=>t.donors?.length),what:'Checks an approved, named person wrote to a member\'s own campaign committee.',src:'FEC itemized receipts (Schedule A), searched by name and state, every cycle since 1980; sitting members only.'},
    {name:'Employees\' and executives\' gifts',tag:['shown','Shown beside'],who:names(t=>t.industries?.length),what:'Gifts from people who list a company on the crypto and AI list as their employer; approved executives named.',src:'FEC itemized receipts by employer, read by the refresh.'},
    {name:'Super PAC spending',tag:['shown','Shown, never counted'],who:names(t=>t.superPacs?.length),what:'Ads and mail a tracker\'s own super PACs paid for or against a candidate. The campaign never takes it.',src:'FEC independent-expenditure files, primaries and generals.'}];
}
const pill=([k,l])=>`<span class="ta-pill ${k}">${esc(l)}</span>`;
const mk=(v,k)=>v?`<span class="ta-mk ${k}">${esc(v)}</span>`:'<span class="ta-mk no">—</span>';
const chips=(xs,mono)=>xs.length?`<div class="ta-chips">${xs.map(x=>`<span class="ta-chip${mono?' m':''}">${esc(x)}</span>`).join('')}</div>`:'<p class="small muted">None.</p>';
const block=(title,body)=>`<div class="ta-block"><h3>${esc(title)}</h3>${body}</div>`;
const fec=id=>`<a href="https://www.fec.gov/data/committee/${esc(id)}/" target="_blank" rel="noopener" class="ta-mono">${esc(id)}</a>`;
const countText=c=>c==null?'Waits':String(c);
// The donor's matching rule in words.
const matchRule=d=>['name',d.employers?.length?`employer (${d.employers.map(titleCase).join(' or ')}), any state`:'',d.states?.length?`state (${d.states.join(', ')})`:'',
  d.cities?.length?`city (${d.cities.map(titleCase).join(', ')})`:'',d.occupations?.length?`occupation (${d.occupations.map(titleCase).join(', ')})`:''].filter(Boolean).join(' + ');

// One tracker's panel. counts: {took, read, career} (null where not on file yet).
export function trackerPanel(t,counts={}){
  const own=ownCompanies(t),lc=listCompanies(t),ex=executivesOf(t),net=n=>SUPER_PACS.find(p=>p.name===n);
  const people=t.donors?.length
    ?`<div class="tablewrap"><table class="ta-table"><thead><tr><th>Donor</th><th>A gift is theirs when it matches</th></tr></thead><tbody>${t.donors.map(d=>`<tr><td>${esc(d.name)}</td><td>${esc(matchRule(d))}</td></tr>`).join('')}</tbody></table></div><p class="small muted">Approved by name. No other donor's name is ever saved.</p>`
    :ex.length?`<div class="tablewrap"><table class="ta-table"><thead><tr><th>Executive</th><th>Role</th><th>Company</th></tr></thead><tbody>${ex.map(e=>`<tr><td>${esc(e.name)}</td><td>${esc(e.role)}</td><td>${esc(e.companyName)}</td></tr>`).join('')}</tbody></table></div><p class="small muted">Approved for naming. Their gifts are shown beside the PAC checks, matched by first and last name and an employer on the company's list.</p>`
    :'<p class="small muted">Nobody is named for this tracker.</p>';
  const pacs=t.kinds?.includes('labor')?`<p class="small"><b class="num">${t.pacIds.length}</b> committees: every one the FEC lists with a labor organization as its connected organization, 2015–2026, less the few that aren't unions (Left out, below). A union committee newer than the list counts too, by the same FEC label.</p>`
    :`<div class="tablewrap"><table class="ta-table"><thead><tr><th>FEC ID</th><th>Committee</th></tr></thead><tbody>${t.pacIds.map(id=>`<tr><td>${fec(id)}</td><td>${esc(titleCase(PAC_NAMES[id]||'Name not on file'))}</td></tr>`).join('')}</tbody></table></div>`;
  const mark=t.cause?'●':'✕',routedNames=(t.routed||[]).map(g=>g==='aipac'?'AIPAC':g==='jstreet'?'J Street':titleCase(PAC_NAMES[g.replace(/^fec:/,'')]||g));
  return `<article class="ta-panel" aria-labelledby="ta-h-${esc(t.key)}">
    <header class="ta-ph"><h2 id="ta-h-${esc(t.key)}"><span aria-hidden="true">${esc(t.emoji||'')}</span> ${esc(t.name)}</h2>${t.card&&t.card!==t.name?`<p class="small muted">On the report card: "${esc(t.card)}"</p>`:''}
      <p>${esc(t.about)}</p>
      <div class="ta-stats"><div><b class="num">${t.pacIds.length}</b><span>PACs by FEC ID</span></div><div><b class="num">${t.patterns.length}</b><span>name patterns</span></div>
        <div><b class="num">${countText(counts.took)}</b><span>${counts.took==null?'members who took some this cycle: after the next npm run corporate:pacs':`of ${counts.read} members took some this cycle`}</span></div>
        <div><b class="num">${countText(counts.career)}</b><span>${counts.career==null?'with checks in their career: after the next npm run corporate:pacs':'with checks in their career'}</span></div></div></header>
    <div class="ta-grid2">
      ${block('Companies',own.length?chips(own):lc.length?'<p class="small muted">The companies on the crypto and AI list (below).</p>':'<p class="small muted">None: it follows groups, not companies.</p>')}
      ${block('Groups and trade associations',chips(t.groups||[]))}
    </div>
    <div class="ta-grid2">
      ${block('PACs on file, by FEC committee ID',pacs)}
      ${block('Also matched by name',`${chips(t.patterns.flatMap(human),true)}<p class="small muted">A committee whose FEC name contains one of these counts too, for PACs not on file yet. Names are compared in capitals, as the FEC writes them.</p>`)}
    </div>
    <div class="ta-grid2">
      ${block(t.donors?.length?'Named donors':'Named people',people)}
      ${block('Gifts passed on',routedNames.length?`${chips(routedNames)}<p class="small muted">What these groups collect from donors and forward to a campaign counts toward the ${mark}. AIPAC's are read for every cycle since 2022; the others' for this cycle.</p>`:'<p class="small muted">Not read for this tracker yet. Its page says "Not updated yet" rather than showing a zero.</p>')}
    </div>
    <div class="ta-grid2">
      ${lc.length?block('Companies whose employees\' gifts are read',chips(lc.map(c=>`${c.name} · ${INDUSTRY_LABEL[c.industry]||c.industry}`))):''}
      ${block('Its own super PACs',t.superPacs?.length?`${chips(t.superPacs.map(n=>{const s=net(n);return s&&s.network&&s.network!==n?`${n} · ${s.network} network`:n;}))}<p class="small muted">Shown under "Spent to help them win" and "Tracking Lobby Money". It never changes the ${mark}: the campaign doesn't take it.</p>`:'<p class="small muted">None.</p>')}
    </div>
    <div class="ta-grid2">
      ${block('Left out',`<ul class="ta-list">${(LEFT_OUT[t.key]||[]).map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`)}
      ${NOTES[t.key]?block('Notes',`<p class="small muted">${esc(NOTES[t.key])}</p>`):''}
    </div>
  </article>`;
}

// The whole view. trackers: TRACKERS; counts: {key: {took, read, career}}; sel: the tracker whose panel is open;
// meta: {through (the bulk files' last check date), read (members read), careerFrom (first cycle year)}.
export function trackerAboutHTML(trackers,counts={},sel=null,meta={}){
  const t=trackers.find(x=>x.key===sel)||trackers[0];
  const K=kinds(trackers);
  const row=x=>{const c=counts[x.key]||{},own=ownCompanies(x).length,lc=listCompanies(x).length,ex=executivesOf(x).length;
    return `<tr><td><button type="button" class="ta-go" data-ab="${esc(x.key)}"><span aria-hidden="true">${esc(x.emoji||'')}</span> ${esc(x.name)}</button></td>
      <td class="r num">${x.pacIds.length}</td><td class="r num">${x.patterns.length}</td><td class="r num">${own}${lc?` + ${lc}`:''}</td><td class="r num">${(x.groups||[]).length}</td>
      <td>${mk(x.routed?.length?`${x.routed.length} groups`:'','yes')}</td>
      <td>${x.donors?.length?mk(`${x.donors.length} donors`,'yes'):ex?mk(`${ex} executives`,'shown'):mk('')}</td>
      <td>${mk(x.industries?.length?'Read':'','shown')}</td><td>${mk(x.superPacs?.length?String(x.superPacs.length):'','shown')}</td>
      <td class="r num">${c.took==null?'Waits':`${c.took} of ${c.read}`}</td><td class="r num">${countText(c.career)}</td></tr>`;};
  const lob=trackers.filter(x=>!x.cause),cg=trackers.filter(x=>x.cause);
  const tab=x=>`<button type="button" class="ta-tab" data-ab="${esc(x.key)}" aria-pressed="${x.key===t.key}"><span aria-hidden="true">${esc(x.emoji||'')}</span> ${esc(x.name)}</button>`;
  return `<p class="intro">${lob.length} lobbies${cg.length?` and ${cg.length} cause group${cg.length===1?'':'s'}`:''}, followed dollar by dollar into every campaign. They show up on each profile's Big Money Independence tab, on Money Taken, on Top Recipients and on the seating charts. Shown, never graded.${cg.length?' Cause groups (gray ●) don\'t affect the No lobby money bonus.':''}</p>
    <section class="ta-sec" aria-labelledby="ta-kinds"><h2 id="ta-kinds">What we count</h2>
      <p class="small muted">Only money the campaign took earns an ✕. Everything else sits beside it.</p>
      <ul class="wc-list">${K.map(k=>`<li class="wc-row">${pill(k.tag)}<div class="wc-main"><b>${esc(k.name)}</b><span class="wc-what">${esc(k.what)}</span></div><div class="wc-who"><strong>${esc(k.who||'None yet')}</strong><span class="ta-src">${esc(k.src)}</span></div></li>`).join('')}</ul></section>
    <section class="ta-sec" aria-labelledby="ta-all"><h2 id="ta-all">All ${trackers.length} at a glance</h2>
      <div class="tablewrap"><table class="ta-table ta-matrix"><thead><tr><th>Tracker</th><th class="r">PACs by ID</th><th class="r">Name patterns</th><th class="r">Companies</th><th class="r">Groups</th><th>Gifts passed on</th><th>Named people</th><th>Employees' gifts</th><th>Own super PACs</th><th class="r">Took some this cycle</th><th class="r">Career</th></tr></thead>
      <tbody>${lob.map(row).join('')}${cg.length?`<tr class="ta-group"><th colspan="11" scope="rowgroup">Cause groups</th></tr>${cg.map(row).join('')}`:''}</tbody></table></div>
      <p class="small muted">Green: counted toward the ✕. Amber: shown beside it. "Companies" adds the companies on the crypto and AI list after a +. "Waits": not in the files on hand yet; it fills in with the next <code>npm run corporate:pacs</code>.</p></section>
    <section class="ta-sec" aria-labelledby="ta-each"><h2 id="ta-each">Each tracker</h2>
      <div class="ta-tabs" role="group" aria-label="Tracker">${lob.map(tab).join('')}${cg.length?`<span class="tr-group-label">Cause groups</span>${cg.map(tab).join('')}`:''}</div>
      <div id="ta-panel">${trackerPanel(t,counts[t.key])}</div></section>
    <footer class="ta-foot small muted">
      <p>"Took some this cycle" counts sitting members of Congress with at least one check${meta.read?`, from the FEC bulk files (${meta.read} members read${meta.through?`, checks through ${esc(meta.through)}`:''})`:''}. "Career" counts members with a check from the tracker's PACs in any cycle since ${esc(meta.careerFrom||'1979–80')}.</p>
      <p>A PAC matches a tracker by its FEC committee ID (each checked by hand against the committee records on file) or by its name as the FEC writes it. No committee counts for two trackers by ID. Andreessen Horowitz counts for both Crypto and Big Tech + AI; Palantir for both Big Defense and Big Tech + AI.</p>
    </footer>`;
}
