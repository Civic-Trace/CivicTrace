// Shared by scripts/autopilot.mjs and scripts/watch-typed-runs.mjs (kept apart so a typed command doesn't load the whole autopilot).
// Keys, tokens and passwords never leave the Mac: the values of .dev.vars' secrets, api_key=… in a link, a Bearer token
// and a home folder's user name are hidden before a log goes into data/autopilot-failures.json.
export function scrub(s,env=process.env){
  let t=String(s||'');
  for(const [k,v] of Object.entries(env))if(/KEY|TOKEN|SECRET|PASSWORD|PASS\b/i.test(k)&&v&&String(v).length>=6)t=t.split(String(v)).join('[hidden]');
  return t.replace(/((?:api[_-]?key|apikey|token|key|access_token|secret)=)[^&\s"']+/gi,'$1[hidden]')
    .replace(/(Bearer\s+)[\w.\-~+\/]+=*/gi,'$1[hidden]').replace(/(x-api-key["']?\s*[:=]\s*["']?)[^\s"',}]+/gi,'$1[hidden]')
    .replace(/\/(Users|home)\/[^\/\s]+/g,'~');
}
// Why a step failed: the error itself when it crashed ("TypeError: fetch failed"), not the lines Node prints after it
// (its stack, the source line and the "Node.js v26.7.0" it ends with), with its cause when it has one (a network error's
// "getaddrinfo ENOTFOUND www.fec.gov"); otherwise its last line that says something. Node also prints an error as
// "[TypeError: fetch failed] {", "DOMException [TimeoutError]: …" or "UnhandledPromiseRejection: …", each followed by
// its properties and a closing "}": a lone "}" was all a job's reminder showed until Dec. 9, 2026.
const ERR=/^\[?((?:\w*(?:Error|Exception|Rejection))(?:\s\[\w+\])?: .+?)(?:\]\s*\{?)?$/;
export function errorLine(s){
  const lines=String(s||'').split('\n').map(l=>l.trimEnd()).filter(l=>l.trim());
  const err=lines.map(l=>ERR.exec(l.trim())?.[1]).filter(Boolean).at(-1);
  const cause=lines.map(l=>/^\s*\[?cause\]?: (?:\w*(?:Error|Exception)(?:\s\[\w+\])?: )?(.+?)[ {]*$/.exec(l)?.[1]).filter(Boolean).at(-1);
  const why=/The promise rejected with the reason "(.*)"\.?\]?$/.exec(err||'');if(why)return `Unhandled rejection: ${why[1]}`;
  if(err)return err.trim()+(cause&&!err.includes(cause)?` (${cause})`:'');
  return (lines.filter(l=>!/^(Node\.js v\d|\s+at |\s*\^+\s*$|file:\/\/|node:internal\/)/.test(l)&&!/^\s*[{}\[\](),]+\s*$/.test(l)&&!/^\s+[\w$\[\]]+: /.test(l)).at(-1)||'').trim();
}
