// Runs scripts/build-portraits.py (the portrait cut-outs) from the upkeep, which only starts Node scripts. It uses the
// Python set up for it (README, Portraits: .local/pv with mediapipe). Without that, it says so and fails, so the upkeep
// shows a reminder instead of silently skipping.
//   node scripts/build-portraits.mjs [--only id,id] [--refresh]
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const py=['.local/pv/bin/python','.local/pv/Scripts/python.exe'].map(p=>path.join(ROOT,p)).find(p=>fs.existsSync(p));
if(!py){console.error('Portraits not built: set up the Python first (README, Portraits: python3 -m venv .local/pv && .local/pv/bin/pip install mediapipe==0.10.35 pillow opencv-python-headless numpy).');process.exit(1);}
const r=spawnSync(py,[path.join(ROOT,'scripts','build-portraits.py'),...process.argv.slice(2)],{cwd:ROOT,stdio:'inherit'});
process.exit(r.status??1);
