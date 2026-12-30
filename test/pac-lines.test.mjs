// scripts/fill-pac-lines.mjs: a full profile's PAC lines for its whole money period, from the FEC's reports and its
// processed PAC contributions (Schedule A, line 11C).
import test from 'node:test';
import assert from 'node:assert/strict';
import {pacLines,thin,cyclesIn,sectorOf,otherAuthorized,mergePac,rawPacRecords,rawReconciles,readFiledReports} from '../scripts/fill-pac-lines.mjs';

const person=()=>({id:'x',fecCmte:'C00000001',camp:{start:'2025-01-01',end:'2026-10-14',pac:100000},pac:{rows:[[0,5000,'lead',0]]}});
const data=()=>({pacNames:['Blue Hen Federal PAC','ACME CORP PAC'],pacIds:[null,'C00000099'],pacCommittees:{C00000099:['ACME CORP PAC','Q','B','C']},members:[person()]});
const rep=(type,start,end,file,amt)=>({report_type:type,report_year:Number(end.slice(0,4)),coverage_start_date:`${start}T00:00:00`,coverage_end_date:`${end}T00:00:00`,file_number:file,other_political_committee_contributions_period:amt});
const reports=[rep('Q1','2026-01-01','2026-03-31',101,20000),rep('Q1','2026-01-01','2026-03-31',100,20000),rep('Q3','2026-07-01','2026-09-30',300,30000),rep('12G','2026-10-01','2026-10-14',400,50000),rep('Q4','2024-10-01','2024-12-31',50,999)];
const rec=(file,name,id,amt,extra={})=>({file_number:file,contributor_name:name,contributor_id:id,contribution_receipt_amount:amt,transaction_id:`${file}-${name}-${amt}`,...extra});

test('the profiles read: PAC money on file and saved lines under 95% of it; the cycles a period touches',()=>{
  assert.ok(thin(person()));
  assert.ok(thin({...person(),pac:{rows:[[0,90000,'lead',0]]}}),'90% is still topped up');
  assert.ok(!thin({...person(),pac:{rows:[[0,96000,'lead',0]]}}));
  assert.ok(!thin({...person(),fecCmte:null}));
  assert.deepEqual(cyclesIn('2025-01-01','2026-10-14'),[2026]);assert.deepEqual(cyclesIn('2024-11-06','2026-10-14'),[2024,2026]);
});
test('each check from the latest version of each report in the period, matched to the saved PACs or added',()=>{
  const d=data(),p=d.members[0];
  const records=[rec(101,'ACME CORP PAC','C00000099',10000),rec(100,'ACME CORP PAC','C00000099',10000),             // the superseded version is skipped
    rec(101,'BLUE HEN FEDERAL PAC',null,10000),rec(300,'NEW UNION PAC','C00000077',25000),rec(300,'MEMO PAC','C00000066',5000,{memo_code:'X'}),
    rec(50,'OLD PAC','C00000055',999)];                                                                                  // outside the period
  const {pac,added,unprocessed}=pacLines(p,reports,records,d,{C00000077:['NEW UNION PAC','Q','','L']});
  assert.deepEqual(pac.filings.map(f=>[f.report,f.filing,f.n]),[['APR Q 2026','101',2],['OCT Q 2026','300',1],['PRE-GENERAL 2026','400',0]]);
  assert.equal(pac.retrieved,45000);assert.equal(pac.subtotal,100000);assert.equal(pac.coverage,45);
  assert.deepEqual(added,[{name:'NEW UNION PAC',id:'C00000077'}]);assert.equal(d.pacIds[2],'C00000077');assert.deepEqual(d.pacCommittees.C00000077[3],'L');
  const byName=Object.fromEntries(pac.rows.map(r=>[d.pacNames[r[0]],r]));
  assert.equal(byName['ACME CORP PAC'][0],1,'matched by FEC ID');assert.equal(byName['Blue Hen Federal PAC'][2],'lead','the sector it has on another profile');
  assert.equal(byName['NEW UNION PAC'][2],'labor','a new PAC\'s sector from its FEC type');
  assert.deepEqual(unprocessed.map(f=>f.report),['PRE-GENERAL 2026']);
  assert.match(pac.gap,/Not processed by the FEC yet.*PRE-GENERAL 2026 report \(\$50,000 from PACs\)/);
  assert.equal(pac.window,'Jan 2026 – Oct 2026');assert.equal(pac.nPacs,3);
  assert.match(pac.filings[0].url,/docquery\.fec\.gov\/cgi-bin\/forms\/C00000001\/101\/sa\/11C/);
});
test('a new PAC\'s sector: leadership and candidate committees are leadership PACs; others by name, else unclassified',()=>{
  const none=new Map();
  assert.equal(sectorOf('SOME PAC',['SOME PAC','Q','D',''],none),'lead');
  assert.equal(sectorOf('NATIONAL ASSOCIATION OF REALTORS PAC',['X','Q','B','T'],none),'realestate');
  assert.equal(sectorOf('XYZ HOLDINGS PAC',['X','Q','B','C'],none),'other');
  assert.equal(sectorOf('CITIZENS FOR GOOD',['X','N','',''],none),'ideo');
});

test('an amended report whose processed rows still carry the earlier version\'s number is read once',()=>{
  const d=data(),p=d.members[0];
  const reps=[rep('Q2','2026-04-01','2026-06-30',200,40000),rep('Q2','2026-04-01','2026-06-30',250,40000)];
  const records=[rec(200,'ACME CORP PAC','C00000099',25000,{report_type:'Q2',report_year:2026}),rec(200,'BLUE HEN FEDERAL PAC',null,15000,{report_type:'Q2',report_year:2026}),
    rec(199,'ACME CORP PAC','C00000099',25000,{report_type:'Q2',report_year:2026})];                 // an older version not in the list
  const {pac,unprocessed}=pacLines(p,reps,records,d);
  assert.deepEqual(pac.filings.map(f=>[f.report,f.filing,f.n,f.retrieved]),[['JUL Q 2026','200',2,40000]]);
  assert.equal(unprocessed.length,0);assert.match(pac.filings[0].url,/\/200\/sa\/11C/);
});

test('a candidate\'s other authorized committees are read too (Moore: C00954974 holds $270,600 of the $1,185,198)',()=>{
  const list=[{committee_id:'C00954974',designation:'P',cycles:[2026]},{committee_id:'C00720375',designation:'A',cycles:[2020,2026]},
    {committee_id:'C00903518',designation:'A',cycles:[2026]},{committee_id:'C00111111',designation:'D',cycles:[2026]},{committee_id:'C00222222',designation:'A',cycles:[2020]}];
  assert.deepEqual(otherAuthorized(list,'C00720375',[2026]),['C00954974','C00903518'],'not the one already read, a leadership PAC, or one with no report in the period\'s cycles');
  assert.deepEqual(otherAuthorized(undefined,'C1',[2026]),[]);
  const d=data(),p=d.members[0];
  const a=pacLines(p,reports,[rec(101,'ACME CORP PAC','C00000099',10000)],d,{}),
    b=pacLines({...p,fecCmte:'C00000002'},[rep('Q3','2026-07-01','2026-09-30',700,30000)],[rec(700,'ACME CORP PAC','C00000099',30000)],d,{});
  const m=mergePac([{pac:a.pac,cmte:'C00000001'},{pac:b.pac,cmte:'C00000002'}]);
  assert.equal(m.retrieved,40000);assert.equal(m.subtotal,a.pac.subtotal+30000);
  assert.deepEqual(m.rows.map(r=>[r[1],m.filings[r[3]].cmte]),[[10000,'C00000001'],[30000,'C00000002']],'each check stays with its own committee\'s report');
  assert.deepEqual(m.byCat,[['other',40000]].map(([k,v])=>[m.byCat[0][0],v]));
  assert.match(m.gap,/2 authorized committees: C00000001, C00000002/);
  assert.equal(mergePac([{pac:a.pac,cmte:'C00000001'}]),a.pac,'one committee: unchanged');
});

// Since Dec. 30, 2026: a report the FEC hasn't processed is read from the filed report itself, when its checks add up to the report's PAC total.
const sa=(id,name,date,amt,cid,memo='')=>{const f=Array(45).fill('');f[0]='SA11C';f[1]='C00000001';f[2]=id;f[6]=name;f[19]=date;f[20]=amt;f[25]=cid;f[42]=memo;return f.join('\x1c');};
const filed=['HDR\x1cFEC\x1c8.5','F3A\x1cC00000001',sa('T1','ACME CORP PAC','20260901','3500.00','C00000099'),sa('T2','ActBlue','20260901','3500.00','C00401224','X'),
  sa('T3','Lapeer County Democratic Party','20260909','-400.00',''),sa('T4','NEW UNION PAC','20260905','500.00','C00000077'),'SA11AI\x1cC00000001\x1cI1\x1c\x1c\x1c\x1c\x1c\x1c\x1c\x1c\x1c\x1c\x1c\x1c\x1c\x1c\x1c\x1c\x1c\x1c\x1c20260901\x1c99999.00'].join('\r\n');
test('the checks in a filed report: line 11C rows only, memo rows marked, dates and amounts read',()=>{
  const rows=rawPacRecords(filed,{file_number:300,report_type:'Q3',report_year:2026});
  assert.equal(rows.length,4);assert.equal(rows[0].contribution_receipt_date,'2026-09-01');assert.equal(rows[0].contributor_id,'C00000099');
  assert.equal(rows[1].memo_code,'X');assert.equal(rows[2].contribution_receipt_amount,-400);assert.equal(rows[2].contributor_id,null);
  assert.equal(rawPacRecords(sa('T','X','not a date','1','C00000001'),{}),null,'a layout it does not know is not read');
});
test('a filed report is used only when its checks add up to its PAC total (memo rows left out)',async()=>{
  const rows=rawPacRecords(filed,{file_number:300,report_type:'Q3',report_year:2026});
  assert.ok(rawReconciles(rows,3600));assert.ok(!rawReconciles(rows,7100),'counting the memo row would not match');assert.ok(!rawReconciles(null,0));
  const rep={file_number:300,report_type:'Q3',report_year:2026};
  const good=await readFiledReports([{filing:'300',report:'OCT Q 2026',subtotal:3600}],()=>rep,async()=>filed);
  assert.equal(good.records.length,4);assert.deepEqual([...good.files],['300']);
  const bad=await readFiledReports([{filing:'300',report:'OCT Q 2026',subtotal:9999}],()=>rep,async()=>filed);
  assert.equal(bad.records.length,0);assert.match(bad.notes[0],/didn't add up/);
  const down=await readFiledReports([{filing:'300',report:'OCT Q 2026',subtotal:3600}],()=>rep,async()=>{throw new Error('HTTP 503');});
  assert.equal(down.records.length,0);assert.match(down.notes[0],/couldn't be read/);
});
test('a report read from the filed copy is itemized, flagged, and no longer waiting',()=>{
  const d=data(),p=d.members[0],rep=rep_=>rep_;
  const rs=[{report_type:'Q3',report_year:2026,coverage_start_date:'2026-07-01',coverage_end_date:'2026-09-30',file_number:300,other_political_committee_contributions_period:3600}];
  const first=pacLines(p,rs,[],d);assert.equal(first.unprocessed.length,1);
  const rows=rawPacRecords(filed,rs[0]);
  const {pac,unprocessed}=pacLines(p,rs,rows,d,{},new Set(['300']));
  assert.equal(unprocessed.length,0);assert.equal(pac.retrieved,3600);assert.equal(pac.filings[0].raw,true);assert.match(pac.gap,/filed report itself/);
});

// Since Dec. 30, 2026: PAC money by type for members whose campaign committee became a PAC (scripts/campaign-period-pacs.mjs).
import {campaignPeriod,formOf,isCampaignForm,summaryPac,latestReports,withCampaignPeriod} from '../scripts/campaign-period-pacs.mjs';
const filing=(form,total,rows)=>{const hdr=Array(60).fill('');hdr[0]=form;hdr[36]=String(total);return ['HDR\x1cFEC\x1c8.5',hdr.join('\x1c'),...rows].join('\r\n');};
const R=(file,type,s,e,y)=>({file_number:file,report_type:type,report_year:y,coverage_start_date:s,coverage_end_date:e});
test('a report\'s form and PAC total are read from the filed report; reports are kept once, newest version',()=>{
  const t=filing('F3N',3500,[sa('1','ACME CORP PAC','20250301','3500.00','C00000099')]);
  assert.equal(formOf(t),'F3N');assert.ok(isCampaignForm('F3N')&&isCampaignForm('F3A'));assert.ok(!isCampaignForm('F3XN'));assert.equal(summaryPac(t),3500);
  assert.deepEqual(latestReports([R(1,'Q1','2025-01-01','2025-03-31',2025),R(3,'Q1','2025-01-01','2025-03-31',2025),R(2,'Q2','2025-04-01','2025-06-30',2025),R(9,'Q4','2024-10-01','2024-12-31',2024)],'2025-01-01').map(r=>r.file_number),[3,2]);
});
test('the campaign period ends with the first PAC report, counts each report\'s checks by the giver\'s kind, and needs every report to add up',async()=>{
  const files={1:filing('F3N',4000,[sa('a','ACME CORP PAC','20250301','3500.00','C00000099'),sa('b','ActBlue','20250301','3500.00','C00401224','X'),sa('c','A friend','20250302','500.00','')]),
    2:filing('F3N',1000,[sa('d','NEW UNION PAC','20250501','1000.00','C00000077')]),
    3:filing('F3XN',50000,[sa('e','ACME CORP PAC','20260101','50000.00','C00000099')])};
  const reps=[R(1,'Q1','2025-01-01','2025-03-31',2025),R(2,'Q2','2025-04-01','2025-06-30',2025),R(3,'Q1','2026-01-01','2026-03-31',2026)];
  const kindOf=id=>({C00000099:'corporate',C00000077:'labor'})[id];
  const x=await campaignPeriod('C00000001',reps,async f=>files[f],kindOf,'2025-01-01');
  assert.ok(x.ok);assert.equal(x.end,'2025-06-30');assert.equal(x.retrieved,5000);assert.equal(x.subtotal,5000);assert.equal(x.nChecks,3);
  assert.deepEqual(x.kinds,{corporate:3500,other:500,labor:1000},'the memo row left out; no committee ID is "other"');
  assert.equal(x.switchedAfter.start,'2026-01-01');
  const bad=await campaignPeriod('C00000001',reps,async f=>f===2?filing('F3N',9999,[sa('d','NEW UNION PAC','20250501','1000.00','C00000077')]):files[f],kindOf,'2025-01-01');
  assert.ok(!bad.ok);assert.match(bad.why,/add up/);
  const odd=await campaignPeriod('C00000001',[reps[0],reps[2],R(4,'Q2','2026-04-01','2026-06-30',2026)],async f=>f===4?files[1]:files[f],kindOf,'2025-01-01');
  assert.ok(!odd.ok);assert.match(odd.why,/unclear/);
});
test('the bulk files\' kinds are kept; a member they show nothing for gets the campaign-period kinds',()=>{
  const k=withCampaignPeriod({a:{corporate:5},b:{}},{members:{a:{kinds:{trade:9}},b:{kinds:{trade:9}},c:{kinds:{labor:2}},d:{kinds:{}}}});
  assert.deepEqual(k,{a:{corporate:5},b:{trade:9},c:{labor:2}});
});

// Since Dec. 30, 2026: the script itself, started as a process. Its import of scripts/build-corporate-pacs.mjs once looped back through
// that file's own import of it, and Node exited "unsettled top-level await" before reading anyone, which no test of its functions caught.
import {spawnSync} from 'node:child_process';
test('npm run campaign:pacs starts: its imports load and it gets past them',()=>{
  const r=spawnSync(process.execPath,['scripts/campaign-period-pacs.mjs','--check-import'],{encoding:'utf8',env:{...process.env,FEC_API_KEY:'dummy'},timeout:60000});
  assert.equal(r.status,0,`${r.stdout}${r.stderr}`);assert.match(r.stdout,/ready/);
  const imp=spawnSync(process.execPath,['-e',"import('./scripts/build-corporate-pacs.mjs').then(()=>console.log('ok'))"],{encoding:'utf8',timeout:60000});
  assert.match(imp.stdout,/ok/,'the bulk build loads too');
});
