#!/usr/bin/env node
// The services that know addresses (js/trip/places/services/): each said whole, its hosts
// allowed to the page (index.html, connect-src), its line in docs/address-services.md.
//
//   node tools/check-places.mjs            the check (in npm run check)
//   node tools/check-places.mjs --fix      writes the page's hosts and the list
//   node tools/check-places.mjs --live     asks each real service for its sample address
//   node tools/check-places.mjs --record   the same, its answers kept for the tests
import { readFileSync, writeFileSync } from "node:fs";
import { SERVICES } from "../js/trip/places/services/index.js";
import { readAddress, isAddress } from "../js/trip/places/address.js";
import { km } from "../js/context/geo.js";

const at = path => new URL("../" + path, import.meta.url), read = path => readFileSync(at(path), "utf8");
const ANSWERS = "test/address-services.json", DOC = "docs/address-services.md";
const args = process.argv.slice(2), problems = [];

if(args.includes("--live") || args.includes("--record")){
  const kept = {};
  await Promise.all(SERVICES.map(async s => {
    kept[s.id] = {};
    const get = async url => {
      const res = await fetch(url, {headers: {"User-Agent": "tascavia-check-places (https://github.com/tascavia/tascavia)", Origin: "https://tascavia.com"}, signal: AbortSignal.timeout(15000)});
      if(!res.ok) throw new Error("answers " + res.status);
      if(!res.headers.get("access-control-allow-origin")) throw new Error("no longer open to a page (CORS)");
      return kept[s.id][url] = await res.json();
    };
    try{
      const a = readAddress(s.sample.address), hit = (await s.find(a, get, {here: s.sample, lang: "en"}))[0];
      if(!hit) throw new Error("does not find " + s.sample.address);
      const m = Math.round(km(hit, s.sample) * 1000);
      if(m > 100) throw new Error(`${s.sample.address}: ${m} m from where it was`);
      console.log(`${s.id}: OK (${m} m, ${isAddress(a, hit) ? "the address" : "its area"})`);
    }catch(e){ problems.push(`${s.id}: ${e.message}`); }
  }));
  if(args.includes("--record")){
    // One that did not answer now keeps what it said the last time.
    let before = {};
    try{ before = JSON.parse(read(ANSWERS)); }catch(e){}
    const failed = id => problems.some(p => p.startsWith(id + ":"));
    writeFileSync(at(ANSWERS), JSON.stringify(Object.fromEntries(SERVICES.map(s => [s.id, failed(s.id) ? before[s.id] || {} : kept[s.id]])), null, 1) + "\n");
  }
} else {
  for(const s of SERVICES){
    const bad = [!/^[a-z][a-z-]+$/.test(s.id || "") && "id", !s.name && "name", typeof s.find !== "function" && "find", !(s.hosts || []).length && "hosts", !(s.sample && s.sample.address) && "sample",
      s.country && !(Array.isArray(s.area) && s.area.length === 4) && "area", s.postcodes && !s.country && "country"].filter(Boolean);
    if(bad.length) problems.push(`js/trip/places/services: ${s.id || "?"} does not say its ${bad.join(", ")}`);
    if((s.hosts || []).some(h => !/^https:\/\/[\w.-]+$/.test(h))) problems.push(`${s.id}: hosts are https addresses, without a path`);
  }
  if(new Set(SERVICES.map(s => s.id)).size < SERVICES.length) problems.push("two services with one id");

  // The page may call these, and no address of a service gone.
  const html = read("index.html"), hosts = [...new Set(SERVICES.flatMap(s => s.hosts))].sort();
  const csp = /(connect-src 'self' data: blob: [^;]*?)( https:\/\/api\.frankfurter\.dev)/, tiles = "connect-src 'self' data: blob: https://tiles.openfreemap.org https://tile.openstreetmap.org";
  const page = html.replace(csp, (_, _before, after) => `${tiles} ${hosts.join(" ")}${after}`);
  const list = SERVICES.map(s => `| ${s.country ? new Intl.DisplayNames(["en"], {type: "region"}).of(s.country) + (s.postcodes ? ", a region of it" : "") : "Everywhere"} | ${s.name} | ${s.hosts.map(h => "`" + h.slice(8) + "`").join(", ")} |`).join("\n");
  const doc = read(DOC), docNow = doc.replace(/(<!-- services -->\n)[\s\S]*?(\n<!-- \/services -->)/, `$1| Where | Whose | Called at |\n|---|---|---|\n${list}$2`);
  if(args.includes("--fix")){ writeFileSync(at("index.html"), page); writeFileSync(at(DOC), docNow); }
  else {
    if(page !== html) problems.push("index.html: connect-src is not the services' hosts: node tools/check-places.mjs --fix");
    if(docNow !== doc) problems.push(`${DOC} is not the services' list: node tools/check-places.mjs --fix`);
  }
}
if(problems.length){ console.error(problems.join("\n")); process.exit(1); }
console.log(`places: OK (${SERVICES.length} services)`);
