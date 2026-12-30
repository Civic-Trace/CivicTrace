// Finds scripts that can't start, without running any of them (since Dec. 30, 2026; test/script-imports.test.mjs runs it in npm test).
// It reads each file in scripts/ and src/ as text (never imports one, so no job runs and nothing touches the network) and reports:
//   · an import of a file that isn't there;
//   · a named import the other file doesn't export (Node: "does not provide an export named …");
//   · a file with a top-level await that imports a file which imports it back (so it waits on itself, and Node ends with
//     "Warning: Detected unsettled top-level await" and exit code 13, which is how npm run campaign:pacs failed on Dec. 29).
// Names are matched by pattern, so a file it can't read the exports of (export * from …) is skipped for the named-import check.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const SKIP_DIRS=new Set(['node_modules','.git','.local','.wrangler']);
const walk=(dir,out=[])=>{for(const e of fs.readdirSync(dir,{withFileTypes:true})){if(SKIP_DIRS.has(e.name))continue;const f=path.join(dir,e.name);if(e.isDirectory())walk(f,out);else if(/\.mjs$/.test(e.name))out.push(f);}return out;};
const stripComments=s=>s.replace(/\/\*[\s\S]*?\*\//g,m=>m.replace(/[^\n]/g,' ')).split('\n').map(l=>/^\s*\/\//.test(l)?'':l).join('\n');

export function parseModule(src){
  const code=stripComments(src),imports=[],topAwait=[];
  const stat=/(?:^|[;\n}])\s*(import|export)\s+(?:(type\s+)?([\w$*{}\s,]+?)\s+from\s+)?(['"])(\.{1,2}\/[^'"]+)\4/g;
  for(let m;(m=stat.exec(code));){
    if(m[1]==='import'&&!m[3]&&!m[2]){imports.push({spec:m[5],kind:'side-effect',names:[]});continue;}
    if(!m[3])continue;
    const clause=m[3].trim(),names=[];let star=false;
    if(/^\*\s*$/.test(clause)&&m[1]==='export')star=true;
    const brace=/\{([^}]*)\}/.exec(clause);
    if(brace)for(const part of brace[1].split(',')){const n=part.trim().split(/\s+as\s+/)[0].trim();if(n)names.push(n);}
    const def=/^([\w$]+)\s*(?:,|$)/.exec(clause.replace(/^\*\s+as\s+[\w$]+$/,''));
    imports.push({spec:m[5],kind:m[1]==='export'?(star?'export-star':'re-export'):'static',names,defaultImport:m[1]==='import'&&!!def&&!/^\*/.test(clause)});
  }
  const dyn=/\bimport\(\s*(['"])(\.{1,2}\/[^'"]+)\1\s*\)/g;
  for(let m;(m=dyn.exec(code));)imports.push({spec:m[2],kind:'dynamic',names:[]});
  code.split('\n').forEach((l,i)=>{if(/^(?:(?:const|let|var)\s+[^=;(]*=\s*)?await\b/.test(l)||/^for\s+await\b/.test(l))topAwait.push(i+1);});
  // What it exports.
  const exp=new Set();let star=false,hasDefault=false;
  for(let m,r=/\bexport\s+(?:async\s+)?(?:function\*?|class|const|let|var)\s+([\w$]+)/g;(m=r.exec(code));)exp.add(m[1]);
  // export const A=1, B=2: the names after a comma on the same line.
  for(let m,r=/\bexport\s+(?:const|let|var)\s+[\w$]+\s*=(.*)/g;(m=r.exec(code));)for(let n,q=/,\s*([A-Za-z_$][\w$]*)\s*=(?!=)/g;(n=q.exec(m[1]));)exp.add(n[1]);
  for(let m,r=/\bexport\s+(?:const|let|var)\s+\{([^}]*)\}/g;(m=r.exec(code));)for(const p of m[1].split(','))exp.add(p.split(':').pop().trim());
  for(let m,r=/\bexport\s+(?:const|let|var)\s+\[([^\]]*)\]/g;(m=r.exec(code));)for(const p of m[1].split(','))exp.add(p.trim());
  for(let m,r=/\bexport\s*\{([^}]*)\}(?:\s*from\s*['"][^'"]+['"])?/g;(m=r.exec(code));)for(const p of m[1].split(',')){const n=p.trim().split(/\s+as\s+/).pop().trim();if(n)exp.add(n);}
  if(/\bexport\s+default\b/.test(code)||/\bexport\s*\{[^}]*\bas\s+default\b/.test(code))hasDefault=true;
  if(/\bexport\s*\*\s*(?:as\s+[\w$]+\s*)?from\b/.test(code))star=true;
  return {imports,topAwait,exports:exp,star,hasDefault};
}

const resolve=(from,spec)=>{const f=path.resolve(path.dirname(from),spec);return fs.existsSync(f)&&fs.statSync(f).isFile()?f:null;};

// Every problem found under root, each {file, line?, problem}.
// Does this file await at its top level? esbuild (a dev dependency) says exactly, by refusing top-level await in a CommonJS
// build; where it isn't installed, a line that starts with await (or const x=await) at column 0 stands in for it.
async function topLevelAwait(src,fallback){
  let esbuild;try{esbuild=await import('esbuild-wasm');}catch{return fallback[0]||null;}
  if(!/\bawait\b/.test(src))return null;
  try{await esbuild.transform(src,{format:'cjs',loader:'js',logLevel:'silent'});return null;}
  catch(e){const err=(e.errors||[]).find(x=>/Top-level await/i.test(x.text));return err?(err.location?.line||1):(fallback[0]||null);}
}

export async function scanScripts(root=ROOT,{dirs=['scripts','src']}={}){
  const files=dirs.flatMap(d=>fs.existsSync(path.join(root,d))?walk(path.join(root,d)):[]),mods=new Map(),problems=[],rel=f=>path.relative(root,f);
  const get=f=>{if(!mods.has(f))mods.set(f,/\.m?js$/.test(f)?parseModule(fs.readFileSync(f,'utf8')):null);return mods.get(f);};
  const edges=new Map();
  for(const f of files){
    const m=get(f);edges.set(f,new Set());
    const tla=await topLevelAwait(fs.readFileSync(f,'utf8'),m.topAwait);m.topAwait=tla?[tla]:[];
    for(const imp of m.imports){
      const target=resolve(f,imp.spec);
      if(!target){problems.push({file:rel(f),problem:`imports ${imp.spec}, which isn't there`});continue;}
      edges.get(f).add(target);
      if((imp.kind==='static'||imp.kind==='re-export')&&/\.m?js$/.test(target)){
        const t=get(target);
        if(t&&!t.star){for(const n of imp.names)if(n!=='default'&&!t.exports.has(n))problems.push({file:rel(f),problem:`imports {${n}} from ${imp.spec}, which doesn't export it`});
          if(imp.defaultImport&&!t.hasDefault)problems.push({file:rel(f),problem:`imports the default of ${imp.spec}, which has none`});}
      }
    }
  }
  // A top-level await that waits on an import which (through plain imports) loads the awaiting file back can never finish.
  // Only the awaiting file's own import() calls count: the same call inside a function another file runs later is no loop at
  // load, and an import() under "is this the file being run?" in two files that can't both be the one run (trust-gaps and
  // find-promises-ai) can't wait on each other.
  const staticEdges=new Map(files.map(f=>[f,new Set(get(f).imports.filter(i=>i.kind!=='dynamic').map(i=>resolve(f,i.spec)).filter(Boolean))]));
  const reaches=(from,goal)=>{const seen=new Set([from]),todo=[from];while(todo.length){const v=todo.pop();if(v===goal)return true;for(const w of staticEdges.get(v)||[])if(!seen.has(w)){seen.add(w);todo.push(w);}}return false;};
  for(const f of files){
    const m=get(f);if(!m.topAwait.length)continue;
    for(const imp of m.imports.filter(i=>i.kind==='dynamic')){
      const t=resolve(f,imp.spec);
      if(t&&staticEdges.has(t)&&reaches(t,f))problems.push({file:rel(f),line:m.topAwait[0],problem:`awaits at the top level (line ${m.topAwait[0]}) while import('${imp.spec}') loads it back, since that file imports this one: Node stops with "unsettled top-level await" (exit code 13)`});
    }
  }
  return problems;
}

if(process.argv[1]&&import.meta.url===new URL(`file://${fs.realpathSync(process.argv[1])}`).href){
  const p=await scanScripts();
  if(!p.length)console.log('Every script can find what it imports, and none waits on an import loop.');
  else{for(const x of p)console.log(`${x.file}${x.line?`:${x.line}`:''}: ${x.problem}`);process.exitCode=1;}
  process.exit(process.exitCode||0);
}
