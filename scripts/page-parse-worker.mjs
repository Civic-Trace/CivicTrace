// Reads a saved page's text and links for collect-campaign-text.mjs in its own thread, so one page that takes the text
// patterns forever (a huge or broken page) can be given up on instead of freezing the whole run.
import {parentPort} from 'node:worker_threads';
import {pageText,issueLinks} from './collect-campaign-text.mjs';
const fns={pageText,issueLinks};
parentPort.on('message',({fn,args})=>{
  try{parentPort.postMessage({result:fns[fn](...args)});}
  catch(e){parentPort.postMessage({result:null,error:String(e?.message||e)});}
});
