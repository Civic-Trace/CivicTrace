// Puts back campaign-season Bluesky and Threads posts that a run of collect-campaign-text.mjs dropped (Dec. 23, 2026: a run
// replaced the saved posts of a few people with what the database held, which was nothing). It reads every saved version of
// data/campaign-text/<id>.json in this repo's git history and adds back any post (by link, in the same election year) that
// the file in your working folder no longer has. It changes only the "posts" lists, only adds, and leaves everything else in
// the files as it is, uncommitted changes included, so it is safe to run after a pull and before committing.
//   node scripts/restore-campaign-posts.mjs              put the posts back
//   node scripts/restore-campaign-posts.mjs --dry-run    only say what would come back
//   node scripts/restore-campaign-posts.mjs --only ager,andrews
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {mergePosts} from './collect-campaign-text.mjs';

const root=process.env.RESTORE_ROOT||fileURLToPath(new URL('../',import.meta.url));
const DIR='data/campaign-text';

// The campaigns of `file` (a parsed campaign-text file) with the posts of `old` (the same file as saved earlier) added back,
// by link and year. Returns {file, added: how many posts came back, orphans: posts of a year the file has no campaign for}.
export function addBackPosts(file,olds){
  const have=new Map();// year -> Set of urls already in the file
  for(const c of file.campaigns||[]){const s=have.get(c.year)||new Set();for(const p of c.posts||[])s.add(p.url);have.set(c.year,s);}
  const back=new Map();// year -> Map url -> post
  for(const old of olds)for(const c of old.campaigns||[])for(const p of c.posts||[]){
    if(!p?.url||have.get(c.year)?.has(p.url))continue;
    const m=back.get(c.year)||new Map();m.set(p.url,p);back.set(c.year,m);}
  let added=0,orphans=0;
  for(const [year,m] of back){
    // The campaign of that year that carries the posts: the first one (a person with two sites has two campaigns a year).
    const target=(file.campaigns||[]).find(c=>c.year===year);
    if(!target){orphans+=m.size;continue;}
    target.posts=mergePosts(target.posts||[],[...m.values()]);added+=m.size;
  }
  return {file,added,orphans};
}

const git=(...a)=>execFileSync('git',a,{cwd:root,maxBuffer:1<<30}).toString();
// Every saved version of one file: one git call for all of them.
function savedVersions(revs,file){
  const out=execFileSync('git',['cat-file','--batch'],{cwd:root,maxBuffer:1<<30,input:revs.map(r=>`${r}:${file}`).join('\n')+'\n'});
  const found=[];let i=0;
  while(i<out.length){
    const nl=out.indexOf(10,i);if(nl<0)break;const head=out.toString('utf8',i,nl);i=nl+1;
    if(/ missing$/.test(head))continue;
    const size=Number(head.split(' ')[2]);if(!Number.isFinite(size))break;
    try{found.push(JSON.parse(out.toString('utf8',i,i+size)));}catch{}
    i+=size+1;
  }
  return found;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const dry=process.argv.includes('--dry-run'),oi=process.argv.indexOf('--only'),only=oi>=0?new Set(process.argv[oi+1].split(',')):null;
  const revs=git('rev-list','--all','--',DIR).trim().split('\n').filter(Boolean);
  console.log(`Looking through ${revs.length} saved versions of ${DIR}/ …`);
  let files=0,total=0,orph=0;
  for(const f of fs.readdirSync(path.join(root,DIR)).filter(f=>f.endsWith('.json'))){
    const id=f.slice(0,-5);if(only&&!only.has(id))continue;
    const file=JSON.parse(fs.readFileSync(path.join(root,DIR,f),'utf8'));const olds=[];
    olds.push(...savedVersions(revs,`${DIR}/${f}`));
    const {added,orphans}=addBackPosts(file,olds);orph+=orphans;
    if(added){files++;total+=added;console.log(`  ${id.padEnd(16)} ${added} post${added===1?'':'s'} ${dry?'would come':'came'} back`);if(!dry)fs.writeFileSync(path.join(root,DIR,f),JSON.stringify(file,null,1)+'\n');}
  }
  console.log(`\n${total} post${total===1?'':'s'} ${dry?'would be put':'put'} back in ${files} file${files===1?'':'s'}.${orph?` ${orph} more belong to an election year the file has no campaign for now, so they were left out.`:''}`);
  if(total&&!dry)console.log('Check with git diff --stat -- data/campaign-text, then commit and push data/campaign-text/.');
}
