// The app's layers, from the bottom: a shared context (versions, joins, changes, sharing,
// sync, the foundations), a program in time (days, items, choices), the trip, the UI
// framework, the screens. A file may use only its own layer and those under it, and the
// first three never touch the page. What crosses today is listed in tools/layers-debt.json:
// a new crossing fails, and so does one listed but gone (the list only shrinks).
//
//   node tools/check-layers.mjs           the check (in npm run check)
//   node tools/check-layers.mjs --report  every crossing, listed or not
import { readFileSync, readdirSync } from "node:fs";

const ROOT = new URL("..", import.meta.url).pathname;
export const LAYERS = {
  context: ["version", "objects", "share-api", "share", "store", "i18n", "money", "rates", "sun", "util", "config"],
  program: ["choices", "parts"],
  // The trip's join, its differences, the changes an AI writes, the personal set and the
  // sync are the trip's as written today; made generic, they go down to the context
  // (design: the contract a domain gives the context).
  trip: ["trip", "ids", "edit", "trips", "merge", "diff", "story", "facts", "changes", "private", "sync", "publish", "places", "gmaps", "geocode", "search", "weather", "geo"],
  ui: ["draw", "motion", "menu", "about", "sheet", "ask", "theme"],
  screens: ["app", "actions", "editor", "history", "account", "sharing", "publishing", "search-sheet", "positions", "livemap", "google", "icons", "mapsketch"]
};
const RANK = {context: 1, program: 2, trip: 3, ui: 4, screens: 5};
const layerOf = Object.fromEntries(Object.entries(LAYERS).flatMap(([l, fs]) => fs.map(f => [f, l])));
// The code without its comments: a word in a comment is not a use.
const code = src => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");

export function crossings(){
  const files = readdirSync(ROOT + "js").filter(f => f.endsWith(".js")).map(f => f.slice(0, -3));
  const out = [], unknown = files.filter(f => !layerOf[f]);
  for(const f of files.filter(f => layerOf[f])){
    const src = code(readFileSync(`${ROOT}js/${f}.js`, "utf8"));
    for(const m of src.matchAll(/from\s+["']\.\/([\w-]+)\.js["']|import\(\s*(?:new URL\()?["']\.\/([\w-]+)\.js["']/g)){
      const to = m[1] || m[2];
      if(layerOf[to] && RANK[layerOf[to]] > RANK[layerOf[f]]) out.push(`${f} → ${to} (${layerOf[f]} uses ${layerOf[to]})`);
    }
    if(RANK[layerOf[f]] <= 3 && /\b(document|window)\.|\binnerHTML\b|\bquerySelector/.test(src)) out.push(`${f} uses the page (${layerOf[f]})`);
  }
  return {out: [...new Set(out)].sort(), unknown};
}

if(import.meta.url === `file://${process.argv[1]}`){
  const {out, unknown} = crossings(), debt = JSON.parse(readFileSync(ROOT + "tools/layers-debt.json", "utf8"));
  if(process.argv.includes("--report")){ console.log(out.join("\n")); process.exit(0); }
  const fresh = out.filter(x => !debt.includes(x)), gone = debt.filter(x => !out.includes(x));
  const bad = [...unknown.map(f => `js/${f}.js: in no layer (tools/check-layers.mjs)`), ...fresh.map(x => `new: ${x}`), ...gone.map(x => `gone, take it off tools/layers-debt.json: ${x}`)];
  if(bad.length){ console.error("layers:\n  " + bad.join("\n  ")); process.exit(1); }
  console.log(`layers: OK (${debt.length} crossings still to undo)`);
}
