// The app's layers, from the bottom, each a folder of js/: a shared context (versions,
// sharing, the foundations), a program in time (days, items, choices), the trip (with its
// join, differences, changes, personal set and sync as written today), the UI framework,
// the screens. A file may use only its own layer and those under it, and the first three
// never touch the page. What crosses today is listed in tools/layers-debt.json:
// a new crossing fails, and so does one listed but gone (the list only shrinks).
//
//   node tools/check-layers.mjs           the check (in npm run check)
//   node tools/check-layers.mjs --report  every crossing, listed or not
import { readFileSync, readdirSync } from "node:fs";
import { posix } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
// A module's layer is its folder under js/ (js/trip/places/ is the trip's).
export const LAYERS = ["context", "program", "trip", "ui", "screens"];
const RANK = Object.fromEntries(LAYERS.map((l, i) => [l, i + 1]));
const layerOf = path => { const top = path.split("/")[1]; return path.startsWith("js/") && RANK[top] && path.split("/").length > 2 ? top : null; };
// The code without its comments: a word in a comment is not a use.
const code = src => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
const modules = (dir = "js") => readdirSync(ROOT + dir, {withFileTypes: true}).flatMap(e => e.isDirectory() ? modules(`${dir}/${e.name}`) : e.name.endsWith(".js") ? [`${dir}/${e.name}`] : []);

export function crossings(){
  const files = modules(), out = [], unknown = files.filter(f => !layerOf(f));
  for(const f of files.filter(layerOf)){
    const src = code(readFileSync(ROOT + f, "utf8")), from = layerOf(f), name = f.slice(3, -3);
    for(const m of src.matchAll(/from\s+["'](\.\.?\/[\w./-]+\.js)["']|import\(\s*(?:new URL\()?["'](\.\.?\/[\w./-]+\.js)["']/g)){
      const target = posix.normalize(posix.join(posix.dirname(f), m[1] || m[2])), to = layerOf(target);
      if(to && RANK[to] > RANK[from]) out.push(`${name} → ${target.slice(3, -3)} (${from} uses ${to})`);
    }
    if(RANK[from] <= 3 && /\b(document|window)\.|\binnerHTML\b|\bquerySelector/.test(src)) out.push(`${name} uses the page (${from})`);
  }
  return {out: [...new Set(out)].sort(), unknown};
}

if(import.meta.url === `file://${process.argv[1]}`){
  const {out, unknown} = crossings(), debt = JSON.parse(readFileSync(ROOT + "tools/layers-debt.json", "utf8"));
  if(process.argv.includes("--report")){ console.log(out.join("\n")); process.exit(0); }
  const fresh = out.filter(x => !debt.includes(x)), gone = debt.filter(x => !out.includes(x));
  const bad = [...unknown.map(f => `${f}: in no layer (a module goes in js/<layer>/: ${LAYERS.join(", ")})`), ...fresh.map(x => `new: ${x}`), ...gone.map(x => `gone, take it off tools/layers-debt.json: ${x}`)];
  if(bad.length){ console.error("layers:\n  " + bad.join("\n  ")); process.exit(1); }
  console.log(`layers: OK (${debt.length} crossings still to undo)`);
}
