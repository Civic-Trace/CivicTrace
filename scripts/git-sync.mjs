// Brings this computer and GitHub level without losing anything (added Jan. 1, 2027). Used by `npm run update` (scripts/update.mjs)
// and by the automatic push (liveSite in scripts/autopilot.mjs), so both follow the same rules:
//
//   1. Settle a repo that is already stuck: files marked as conflicted ("U public/news.json") with or without a merge in progress.
//      A plain `git pull --autostash` can leave that behind and still exit without an error (the saved local changes didn't
//      fit back on top of the pulled ones), and a later `git add` would then commit the conflict markers as if they were data.
//   2. Save what was collected: commit data/ and public/ (nothing else is committed), refusing any file that still has
//      conflict markers in it.
//   3. Fetch, merge origin/main (never `pull --autostash`), push. A push that lost a race (a job pushed first) is fetched and merged again.
//   4. Say whether npm start needs a restart.
//
// Never done here: reset --hard, clean, stash drop, checkout of a whole tree, or merge --abort while other uncommitted work is
// in the tree. Only the files in REBUILDABLE may be settled by taking GitHub's copy, because each is written again from other
// files by a command that doesn't need anything that exists only on one computer. Every other clash stops with the file named.
//
// Files that are NOT on this list, and why (from the code): data/conflict-lookups.json and data/conflict-reviews.json hold
// lookups and choices that may exist only on the Mac; data/score-coverage.json includes the Big Money Independence count
// that only `npm run bmi:why` on the Mac can write; the rest of data/ is collected or decided by hand.
import {execFile} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

// file -> the npm script that writes it again from the merged inputs.
export const REBUILDABLE={'public/news.json':'news:build','public/conflicts.json':'conflicts:build'};
const SAVED=['data','public'];
// The tests, before anything goes to main (added Jan. 2, 2027, after a data update broke four tests on main and stopped the
// nightly merges). Returns {ok, failed:[names]}. Skipped (ok) when the folder has no npm test script.
export const defaultCheck=root=>new Promise(done=>{
  let has=false;try{has=!!JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8')).scripts?.test;}catch{}
  if(!has)return done({ok:true,skipped:true,failed:[]});
  execFile(process.platform==='win32'?'npm.cmd':'npm',['test'],{cwd:root,timeout:20*60_000,maxBuffer:512*1024*1024},(error,stdout,stderr)=>{
    const out=String(stdout||'');const failed=[...new Set([...out.matchAll(/^\s*not ok \d+ - (.+?)(?: # .*)?$/gm)].map(m=>m[1]))];
    const n=/^# fail (\d+)/m.exec(out);
    const ok=!error&&n&&Number(n[1])===0;
    done({ok:!!ok,failed:failed.slice(0,8),why:ok?'':(failed.length?'':lastLine(stderr||out)||error?.message||'the tests did not finish')});
  });
});
const sleepMs=ms=>new Promise(z=>setTimeout(z,ms));
const lastLine=s=>String(s||'').trim().split('\n').filter(Boolean).at(-1)||'';
export const offline=err=>/Could not resolve host|unable to access|Failed to connect|Connection (?:timed out|refused|reset)|Network is unreachable|Operation timed out|Temporary failure in name resolution|Could not read from remote|early EOF|RPC failed/i.test(String(err||''));
const lockedIndex=err=>/index\.lock|Unable to create '.*\.lock'|another git process/i.test(String(err||''));

// git in root; retries a few times while another git command (npm start's own push) holds the lock.
export function makeGit(root,{wait=sleepMs,env={}}={}){
  const once=args=>new Promise(done=>execFile('git',args,{cwd:root,timeout:10*60_000,maxBuffer:512*1024*1024,env:{...process.env,GIT_TERMINAL_PROMPT:'0',GIT_EDITOR:'true',GIT_MERGE_AUTOEDIT:'no',...env}},
    (error,stdout,stderr)=>done({ok:!error,error,out:String(stdout||'').trim(),raw:String(stdout||''),err:String(stderr||'').trim()})));
  return async args=>{let r;for(let i=0;i<5;i++){r=await once(args);if(r.ok||!lockedIndex(r.err+r.out))return r;await wait(2000);}return r;};
}
const why=r=>lastLine(r.err||r.out)||String(r.error?.message||'git gave no reason').split('\n')[0];

// Rebuilds one generated file with its npm script. Best effort: the copy taken from GitHub is already a valid file.
export const defaultRebuild=(root,file)=>new Promise(done=>{
  const script=REBUILDABLE[file];if(!script)return done({ok:false,why:'no rebuild command'});
  execFile(process.platform==='win32'?'npm.cmd':'npm',['run','--silent',script],{cwd:root,timeout:30*60_000,maxBuffer:64*1024*1024},(error,stdout,stderr)=>done({ok:!error,why:error?lastLine(stderr||stdout)||error.message:''}));
});

// A lock so `npm run update` and the automatic push never run at the same time. Stale when its process is gone.
function takeLock(gitDir){
  const file=path.join(gitDir,'civictrace-sync.lock');
  for(let i=0;i<2;i++){
    try{const fd=fs.openSync(file,'wx');fs.writeSync(fd,String(process.pid));fs.closeSync(fd);return ()=>{try{fs.unlinkSync(file);}catch{}};}
    catch{
      let pid=0,age=0;try{pid=Number(fs.readFileSync(file,'utf8'))||0;age=Date.now()-fs.statSync(file).mtimeMs;}catch{}
      let alive=false;if(pid){try{process.kill(pid,0);alive=true;}catch(e){alive=e.code==='EPERM';}}
      if(alive&&age<60*60_000)return null;
      try{fs.unlinkSync(file);}catch{}
    }
  }
  return null;
}
const hasMarkers=text=>/^<<<<<<< /m.test(text)&&/^>>>>>>> /m.test(text);
const plural=(n,w)=>`${n} ${w}${n===1?'':'s'}`;

export async function syncWithGitHub(root,{message,remote='origin',branch='main',rebuild=defaultRebuild,check=defaultCheck,wait=sleepMs,env={},log=()=>{}}={}){
  const git=makeGit(root,{wait,env});
  const today=new Date().toISOString().slice(0,10);message=message||`Data update ${today}`;
  const say=[];const stop=(text,extra={})=>({status:'stopped',say:[...say,text],action:'none',...extra});
  const top=await git(['rev-parse','--show-toplevel','--absolute-git-dir']);
  if(!top.ok)return stop(`This isn't a git folder (${why(top)}).`);
  const gitDir=top.out.split('\n')[1];
  const unlock=takeLock(gitDir);
  if(!unlock)return {status:'busy',say:['Another update is already running on this computer; try again in a minute.'],action:'none'};
  try{
    const br=await git(['rev-parse','--abbrev-ref','HEAD']);
    if(!br.ok)return stop(`Couldn't read the branch (${why(br)}).`);
    if(br.out==='HEAD')return stop(`This copy isn't on any branch (detached HEAD). Nothing was changed. Run: git checkout ${branch}`);
    if(br.out!==branch)return stop(`This copy is on the branch "${br.out}", not ${branch}. Nothing was changed. To update, run: git checkout ${branch}`);
    for(const [f,what] of [['rebase-merge','a rebase'],['rebase-apply','a rebase'],['CHERRY_PICK_HEAD','a cherry-pick'],['REVERT_HEAD','a revert']])
      if(fs.existsSync(path.join(gitDir,f)))return stop(`${what[0].toUpperCase()+what.slice(1)} is half done in this folder. Nothing was changed. Finish it or ask Claude; update can't safely go on.`);
    const startHead=(await git(['rev-parse','HEAD'])).out;
    const ref=`${remote}/${branch}`;
    let off=false;

    const f=await git(['fetch','--quiet',remote,branch]);
    if(!f.ok){if(offline(f.err+f.out))off=true;else return stop(`Couldn't fetch from GitHub: ${why(f)}.`);}
    const haveRef=(await git(['rev-parse','--verify','--quiet',ref])).ok;
    const toRebuild=new Set();

    // Takes GitHub's copy of a rebuildable file (or, with no GitHub copy to read, the committed one), and stages it.
    const takeTheirs=async file=>{
      const from=haveRef?ref:'HEAD';
      const s=await git(['show',`${from}:${file}`]);
      if(!s.ok)return false;
      fs.writeFileSync(path.join(root,file),s.raw);
      if(!(await git(['add','--',file])).ok)return false;
      toRebuild.add(file);return true;
    };
    const unmerged=async()=>(await git(['diff','--name-only','--diff-filter=U'])).out.split('\n').filter(Boolean);
    // Settles every conflicted file it may. Returns the ones it may not.
    const settle=async()=>{
      const left=[];
      for(const file of await unmerged()){
        if(REBUILDABLE[file]&&await takeTheirs(file)){say.push(`Settled ${file} by taking GitHub's copy (it is rebuilt from other files).`);continue;}
        left.push(file);
      }
      return left;
    };
    const blocked=(files,where)=>stop(`${where} ${plural(files.length,'file')} clashed and can only be settled by a person: ${files.join(', ')}. Your own version is not lost (it is in your last commit or in git stash list). Ask Claude to settle ${files.length===1?'it':'them'}.`,{blocked:files});

    // 1. Already stuck (conflicted files, with or without a merge in progress).
    for(let i=0;i<3;i++){
      const u=await unmerged();if(!u.length)break;
      const left=await settle();
      if(left.length)return blocked(left,'Git was already stuck:');
      if(fs.existsSync(path.join(gitDir,'MERGE_HEAD'))){
        const c=await git(['merge','--continue']);
        if(!c.ok&&!(await unmerged()).length)return stop(`Couldn't finish the half-done merge: ${why(c)}.`);
      }
    }
    if((await unmerged()).length)return stop('Conflicted files are still there after trying to settle them; ask Claude.');

    // 2. Save what was collected. Refuse a file that still holds conflict markers.
    const existing=SAVED.filter(p=>fs.existsSync(path.join(root,p)));
    const st=await git(['status','--porcelain=v1','-z','-uall','--',...existing]);
    const changed=st.raw.split('\0').filter(Boolean).map(e=>e.slice(3)).filter(Boolean);
    const fresh=Math.max(0,...changed.map(c=>{try{return Date.now()-fs.statSync(path.join(root,c)).mtimeMs;}catch{return 1e9;}}));
    if(changed.length&&fresh<2000)await wait(3000);
    for(const file of changed){
      let text='';try{const full=path.join(root,file);if(fs.statSync(full).size<300*1024*1024)text=fs.readFileSync(full,'utf8');}catch{continue;}
      if(!hasMarkers(text))continue;
      if(REBUILDABLE[file]&&await takeTheirs(file)){say.push(`${file} had conflict markers from an earlier clash; replaced it with GitHub's copy.`);continue;}
      return stop(`${file} has leftover conflict markers (lines starting with <<<<<<<). Nothing was committed. Ask Claude to settle it.`,{blocked:[file]});
    }
    let committed=false;
    if(existing.length){
      await git(['add','--',...existing]);
      const staged=await git(['diff','--cached','--quiet','--',...existing]);
      if(!staged.ok){
        const c=await git(['commit','-m',message,'--',...existing]);
        if(!c.ok&&!/nothing to commit/.test(c.out+c.err))return stop(`Couldn't save your data in a commit: ${why(c)}.`);
        committed=c.ok;
      }
    }
    if(committed)say.push(`Saved your collected data in a commit ("${message}").`);
    if(off)return {status:'offline',say:[...say,`GitHub couldn't be reached (no internet?). ${committed?'Your data is saved here':'Nothing is lost'} and goes up the next time you run this.`],action:'none'};

    // 3. Merge GitHub's newest, then push. A push that lost a race is merged and tried again.
    let pushed=0;
    for(let round=0;round<3;round++){
      const behind=Number((await git(['rev-list','--count',`HEAD..${ref}`])).out)||0;
      if(behind>0){
        const cleanBefore=!(await git(['status','--porcelain','--untracked-files=no'])).out;
        const m=await git(['merge','--no-edit',ref]);
        if(!m.ok){
          const u=await unmerged();
          if(!u.length)return stop(`Couldn't merge GitHub's changes: ${why(m)}. Nothing was changed.`);
          const left=await settle();
          if(left.length){
            if(cleanBefore){await git(['merge','--abort']);return blocked(left,"Merging GitHub's changes stopped (it was undone, nothing lost):");}
            return blocked(left,"Merging GitHub's changes stopped (left as it is because other files here were edited too):");
          }
          const c=await git(['merge','--continue']);
          if(!c.ok)return stop(`Couldn't finish the merge: ${why(c)}.`);
        }
        // Everything the merge brought in must still be readable JSON.
        const came=(await git(['diff','--name-only',startHead,'HEAD'])).out.split('\n').filter(x=>/\.json$/.test(x)&&/^(data|public)\//.test(x)&&!x.startsWith('data/seed/'));
        for(const file of came){
          try{JSON.parse(fs.readFileSync(path.join(root,file),'utf8'));}
          catch(e){if(!fs.existsSync(path.join(root,file)))continue;
            if(REBUILDABLE[file]&&await takeTheirs(file))continue;
            return stop(`After the merge, ${file} isn't valid JSON (${e.message.slice(0,80)}). Nothing was pushed. Ask Claude.`,{blocked:[file]});}
        }
      }
      // Files taken from GitHub are written again from the merged inputs.
      if(toRebuild.size){
        const did=[];
        for(const file of toRebuild){const r=await rebuild(root,file);if(r.ok)did.push(file);else say.push(`Couldn't rebuild ${file} (${r.why}); GitHub's copy stays until the next ${REBUILDABLE[file]?`npm run ${REBUILDABLE[file]}`:'build'}.`);}
        toRebuild.clear();
        if(did.length){
          const a=await git(['add','--',...did]);
          if(a.ok&&!(await git(['diff','--cached','--quiet','--',...did])).ok){const c=await git(['commit','-m',`Rebuilt ${did.join(', ')} after an update`,'--',...did]);if(c.ok)say.push(`Rebuilt ${did.join(' and ')}.`);}
        }
      }
      const ahead=Number((await git(['rev-list','--count',`${ref}..HEAD`])).out)||0;
      if(!ahead)break;
      // Tests first. If they fail, main is left alone: the same commits go to a branch of their own, and stay here too, so
      // nothing is lost and the next run tries again (after a fix reaches main, it merges and the tests pass).
      const t=await check(root);
      if(!t.ok){
        let name=`data-update-${today}`;
        let hp=await git(['push',remote,`HEAD:refs/heads/${name}`]);
        if(!hp.ok&&/rejected|non-fast-forward/i.test(hp.err)){name+=`-${new Date().toISOString().slice(11,16).replace(':','')}`;hp=await git(['push',remote,`HEAD:refs/heads/${name}`]);}
        const list=t.failed?.length?` Failing: ${t.failed.join('; ')}.`:t.why?` (${t.why})`:'';
        const where=hp.ok?`Your data is saved here and on GitHub in the branch ${name}; main was not touched.`:offline(hp.err)?'Your data is saved here; GitHub could not be reached to copy it to a branch. Main was not touched.':`Your data is saved here; copying it to a branch failed (${why(hp)}). Main was not touched.`;
        return {status:'held',say:[...say,`The tests failed after merging, so nothing was sent to main.${list}`,where,'The next npm run update tries again; if main itself is what is broken, it goes through once main is fixed.'],action:'none',branch:hp.ok?name:null,failed:t.failed||[]};
      }
      const p=await git(['push',remote,branch]);
      if(p.ok){pushed+=ahead;break;}
      if(offline(p.err+p.out))return {status:'offline',say:[...say,`GitHub couldn't be reached for the push (no internet?). Everything is saved here and goes up the next time you run this.`],action:'none'};
      if(/rejected|non-fast-forward|fetch first|stale info/i.test(p.err+p.out)&&round<2){
        const f2=await git(['fetch','--quiet',remote,branch]);if(!f2.ok)return stop(`Couldn't fetch again after the push was turned down: ${why(f2)}.`);
        continue;
      }
      return stop(`The push failed: ${why(p)}. Everything is saved here.`);
    }

    // 4. What changed here, and what it needs.
    const now=(await git(['rev-parse','HEAD'])).out;
    const came=now===startHead?[]:(await git(['diff','--name-only',startHead,now])).out.split('\n').filter(Boolean);
    const restart=came.some(x=>/^(scripts|src)\//.test(x)||/^package(-lock)?\.json$/.test(x));
    const installs=came.some(x=>/^package(-lock)?\.json$/.test(x));
    const stashes=(await git(['stash','list'])).out.split('\n').filter(Boolean).length;
    const lines=[...say];
    if(pushed)lines.push(`Pushed ${plural(pushed,'commit')} to GitHub.`);
    lines.push(came.length?`GitHub's changes are in: ${plural(came.length,'file')} updated.`:'Already level with GitHub.');
    if(installs)lines.push('package.json changed: run npm install first.');
    if(stashes)lines.push(`${plural(stashes,'old saved stash')} from earlier updates ${stashes===1?'is':'are'} still in git stash list. I didn't touch ${stashes===1?'it':'them'}.`);
    return {status:'ok',say:lines,pushed,came,action:restart?'restart':came.length?'refresh':'none'};
  }finally{unlock();}
}
