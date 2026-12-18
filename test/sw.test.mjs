// The service worker keeps a version whole or not at all (sw.js, keep): each file asked
// with the version in its address and checked against the sum the build stamped. Run in a
// small stand-in for the worker's world: fetch, caches, self.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import vm from "node:vm";
import { stampSw } from "../tools/lib/app-files.mjs";

const SOURCE = readFileSync(new URL("../sw.js", import.meta.url), "utf8");
const sum = s => createHash("sha256").update(s).digest("hex").slice(0, 16);
const SITE = {"index.html": "<html>page</html>", "css/app.css": "body{color:red}", "js/screens/app.js": "console.log(1)"};
const FILES = ["./", "css/app.css", "js/screens/app.js"];
const SUMS = {"./": sum(SITE["index.html"]), "css/app.css": sum(SITE["css/app.css"]), "js/screens/app.js": sum(SITE["js/screens/app.js"])};

// Installs the worker against a site whose answers `serve(url, n)` gives (n: how many times
// that file was asked); returns what was kept, what was asked, or why it failed.
async function install(serve){
  const handlers = {}, kept = new Map(), asked = [], count = {};
  const ctx = vm.createContext({
    self: {location: {hostname: "tascavia.com"}, addEventListener: (t, f) => { handlers[t] = f; }, registration: {scope: "https://tascavia.com/"}},
    caches: {open: async () => ({put: async (url, res) => kept.set(url, await res.text())}), keys: async () => [], delete: async () => true},
    fetch: async req => {
      const url = new URL(req.url, "https://tascavia.com/"), path = url.pathname.slice(1) || "index.html";
      asked.push(url.pathname.slice(1) + url.search); count[path] = (count[path] || 0) + 1;
      const body = serve(path, count[path]);
      return body === null ? new Response("", {status: 404}) : new Response(body);
    },
    Request: class { constructor(url){ this.url = new URL(url, "https://tascavia.com/").href; } },
    Response, URL, crypto: globalThis.crypto, encodeURIComponent, Date, console
  });
  vm.runInContext(stampSw(SOURCE, "5.9.0+abc", FILES, SUMS), ctx);
  let done;
  handlers.install({waitUntil: p => { done = p; }});
  try{ await done; return {kept, asked}; }catch(e){ return {error: e.message, kept, asked}; }
}

test("the service worker keeps every file of a version, asked with the version in its address", async () => {
  const {kept, asked, error} = await install(path => SITE[path]);
  assert.equal(error, undefined);
  assert.deepEqual([...kept.keys()].sort(), FILES.slice().sort());
  assert.equal(kept.get("css/app.css"), SITE["css/app.css"]);
  assert.ok(asked.every(a => a.includes("v=5.9.0%2Babc")), asked.join(", "));
});

test("a file of another version (the old styles with the new script) is asked again; right then, kept", async () => {
  const {kept, error} = await install((path, n) => path === "css/app.css" && n === 1 ? "body{color:blue}" : SITE[path]);
  assert.equal(error, undefined);
  assert.equal(kept.get("css/app.css"), SITE["css/app.css"]);
});

test("a file that stays of another version fails the install: the version of before stays", async () => {
  const {error, asked} = await install(path => path === "css/app.css" ? "body{color:blue}" : SITE[path]);
  assert.match(error, /css\/app\.css: not the version 5\.9\.0\+abc/);
  assert.equal(asked.filter(a => a.startsWith("css/app.css")).length, 3, "asked three times");
});
