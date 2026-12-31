// In the page, for tools/webkit-look.mjs: what a script that looks at the app may use.
//   import { example, say, shot, wait } from "/look.js";
const send = (path, body = "") => fetch(path, {method: "POST", body});
export const wait = ms => new Promise(r => setTimeout(r, ms));
/** Something measured, printed in the terminal. */
export const say = (...what) => send("/look/say", what.map(x => typeof x === "string" ? x : JSON.stringify(x)).join(" "));
/** A picture of the screen as it is, <name>.png. */
export const shot = async name => { await wait(350); await send("/look/shot", name); };
/** The example trip, open on its first day. */
export async function example(){
  for(let i = 0; i < 80 && !document.querySelector(".stop"); i++){ document.querySelector('[data-act="demo"]')?.click(); await wait(250); }
  await wait(600);
  document.querySelector("#toast")?.hidePopover?.();
}

// Run by the page: the script, then the end, whatever happens.
export async function run(script){
  try{ await import(script); }
  catch(e){ await say(`the script failed: ${e && e.message || e}\n${e && e.stack || ""}`); await send("/look/end", "1"); return; }
  await send("/look/end", "0");
}
