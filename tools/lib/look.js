// In the page, for tools/webkit-look.mjs and tools/iphone-look.mjs: what a script that looks at the app may use.
//   import { apart, example, fingers, focus, glide, hand, say, shot, type, wait } from "/look.js";
const send = (path, body = "") => fetch(path, {method: "POST", body});
export const wait = ms => new Promise(r => setTimeout(r, ms));
/** Something measured, printed in the terminal. */
export const say = (...what) => send("/look/say", what.map(x => typeof x === "string" ? x : JSON.stringify(x)).join(" "));
/** A picture of the screen as it is, <name>.png. */
export const shot = async name => { await wait(350); await send("/look/shot", name); };
const phone = globalThis.webkit?.messageHandlers?.phone;
/** A field as if tapped: on a simulated iPhone its keyboard comes. */
export const focus = async css => phone ? phone.postMessage({focus: css}) : document.querySelector(css).focus();
/** Written on the phone's keyboard, a letter after the other, in the field that has the focus. On a simulated iPhone only. */
export async function type(text){
  if(!phone) throw new Error("no keyboard here: npm run iphone has one");
  await phone.postMessage({type: text});
}
/**
 * Fingers on the glass of a simulated iPhone, for what a page's made-up touches do not do: scroll, hold, zoom, select. Steps one after the other, in
 * the time a hand takes: [ms before it, "down" | "move" | "up" | "cancel", [x, y], …], the points on the screen, a finger each, in the same order all along
 * ("up" needs none, nor "cancel", the phone taking them away). Elsewhere there are no fingers.
 */
export async function fingers(...steps){
  if(!phone) throw new Error("no finger here: npm run iphone has one");
  await phone.postMessage({fingers: steps.map(([ms, phase, ...at]) => [ms, phase, at])});
}
/** The steps of a move of one finger or more, from some points to others, in `ms`. */
export const glide = (from, to, ms) => { const n = Math.max(1, Math.round(ms / 16)); return Array.from({length: n}, (_, i) => [ms / n, "move", ...from.map((p, k) => p.map((v, a) => v + (to[k][a] - v) * (i + 1) / n))]); };
/**
 * The steps of a hand that holds something and takes it elsewhere, from y to y: it trembles, goes slowly at first and at the end, rests, lets go. Not
 * `glide`, off at full speed from perfect stillness: a hand never does, and of ten such holds an iPhone takes three or four to scroll with.
 */
export function hand(x, from, to, {hold = 700, go = 400, rest = 200} = {}){
  const still = (y, ms) => Array.from({length: Math.round(ms / 16)}, (_, i) => [16, "move", [x, y + [0, 1, .4, -.8][i % 4]]]), n = Math.round(go / 16);
  return [[60, "down", [x, from]], ...still(from, hold), ...Array.from({length: n}, (_, i) => { const k = (i + 1) / n; return [16, "move", [x, from + (to - from) * (k < .5 ? 2 * k * k : 1 - 2 * (1 - k) ** 2)]]; }), ...still(to, rest), [20, "up"]];
}
/**
 * How far the screen is from where the page says a box is scrolled (or the window), in px: on an iPhone the two are kept by two programs, and may
 * come apart. 0 elsewhere.
 */
export async function apart(box){
  if(!phone) return 0;
  const {page, boxes} = await phone.postMessage({shown: ""});
  if(box === window) return Math.hypot(page[0] - scrollX, page[1] - scrollY);
  const mine = boxes.filter(([, , w, h]) => Math.abs(w - box.clientWidth) < 2 && Math.abs(h - box.clientHeight) < 2);
  if(!mine.length) throw new Error(`no such box on the screen: ${JSON.stringify(boxes)}`);
  return Math.min(...mine.map(([x, y]) => Math.hypot(x - box.scrollLeft, y - box.scrollTop)));
}
/** The example trip, open on its first day. */
export async function example(){
  for(let i = 0; i < 80 && !document.querySelector(".stop"); i++){ document.querySelector('[data-act="demo"]')?.click(); await wait(250); }
  await wait(600);
  document.querySelector("#toast")?.hidePopover?.();
}

// Run by the page: the script, then the end, whatever happens.
export async function run(script){
  try{ await import(script); }
  catch(e){ await say(`the script failed: ${e && e.message || e}\n${e && e.stack || ""}`); await shot("as-it-failed"); await send("/look/end", "1"); return; }
  await send("/look/end", "0");
}
