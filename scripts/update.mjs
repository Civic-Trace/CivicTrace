// npm run update: one step to bring this computer and GitHub level (scripts/git-sync.mjs has the rules).
// Saves the collected data, pulls GitHub's changes, settles clashes in files that are rebuilt from other files,
// pushes, and says whether npm start needs a restart. Run it in Window 2.
import {syncWithGitHub} from './git-sync.mjs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const r=await syncWithGitHub(root);
for(const l of r.say)console.log(l);
console.log('');
if(r.status==='ok')console.log(r.action==='restart'?'DONE. Restart npm start in Window 1 (scripts or src changed).':r.action==='refresh'?'DONE. npm start does not need a restart; refresh the browser.':'DONE. Nothing to restart.');
else if(r.status==='offline')console.log('SAVED, NOT PUSHED. No internet; run npm run update again when you are back online.');
else if(r.status==='held')console.log('HELD. Your data is safe, and main was left alone because the tests failed. Tell Claude what is above.');
else if(r.status==='busy')console.log('WAITING. Another update is running.');
else console.log('STOPPED. Nothing was thrown away. Tell Claude what is above.');
// Always 0 for a result it explains: the typed-run watcher would note a stop as a failing job in data/autopilot-failures.json.
