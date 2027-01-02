// Service worker: keeps a copy of the app on the device so it opens without a connection.
// Trip files are NOT handled here: they live in IndexedDB and never touch the network.
//
// VERSION and FILES below are for development. The published site gets both from
// tools/build.mjs: a version that changes whenever the app's content changes, and
// the exact list of files. Phones that already have the app notice the new sw.js,
// download everything again and offer an update.

const VERSION = "dev";
// Each file's SHA-256 as published (its first 16 hex digits), stamped by tools/build.mjs:
// a copy is kept only if it is that very file. Empty while developing.
const SUMS = {};
const SHELL = "timp-shell-" + VERSION;
const DEV = ["localhost", "127.0.0.1", "[::1]"].includes(self.location.hostname);

// Every file the app needs offline. Kept in sync by: node tools/check-precache.mjs --fix
const FILES = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "manifest-basic.webmanifest",
  "css/app.css",
  "css/fonts/inter-latin-ext.woff2",
  "css/fonts/inter-latin.woff2",
  "css/tokens.css",
  "js/context/changes.js",
  "js/context/config.js",
  "js/context/diff.js",
  "js/context/documents.js",
  "js/context/geo.js",
  "js/context/i18n.js",
  "js/context/merge.js",
  "js/context/money.js",
  "js/context/objects.js",
  "js/context/pack.js",
  "js/context/personal.js",
  "js/context/rates.js",
  "js/context/schema.js",
  "js/context/share-api.js",
  "js/context/share.js",
  "js/context/store.js",
  "js/context/story.js",
  "js/context/sun.js",
  "js/context/sync.js",
  "js/context/timeline.js",
  "js/context/util.js",
  "js/context/vectortile.js",
  "js/context/version.js",
  "js/program/choices.js",
  "js/program/days.js",
  "js/program/join.js",
  "js/program/marks.js",
  "js/program/parts.js",
  "js/screens/account.js",
  "js/screens/actions.js",
  "js/screens/acts.js",
  "js/screens/app.js",
  "js/screens/arrive.js",
  "js/screens/assistant.js",
  "js/screens/carry.js",
  "js/screens/clashes.js",
  "js/screens/cloud.js",
  "js/screens/costs.js",
  "js/screens/day-actions.js",
  "js/screens/day-taps.js",
  "js/screens/day.js",
  "js/screens/drawer.js",
  "js/screens/editor.js",
  "js/screens/files.js",
  "js/screens/google.js",
  "js/screens/ground.js",
  "js/screens/history.js",
  "js/screens/hour.js",
  "js/screens/icons.js",
  "js/screens/info.js",
  "js/screens/joining.js",
  "js/screens/lighten.js",
  "js/screens/livemap.js",
  "js/screens/mapsketch.js",
  "js/screens/me.js",
  "js/screens/past.js",
  "js/screens/place-results.js",
  "js/screens/plan-editor.js",
  "js/screens/positions.js",
  "js/screens/publishing.js",
  "js/screens/search-sheet.js",
  "js/screens/session.js",
  "js/screens/sharing.js",
  "js/screens/shell.js",
  "js/screens/sketch.js",
  "js/screens/strip.js",
  "js/screens/sync.js",
  "js/screens/trips.js",
  "js/screens/updates.js",
  "js/trip/areas.js",
  "js/trip/changes.js",
  "js/trip/clashes.js",
  "js/trip/cloud.js",
  "js/trip/diff.js",
  "js/trip/edit.js",
  "js/trip/facts.js",
  "js/trip/geo.js",
  "js/trip/ground.js",
  "js/trip/ids.js",
  "js/trip/journeys.js",
  "js/trip/links/links.js",
  "js/trip/links/sites.js",
  "js/trip/merge.js",
  "js/trip/places/address.js",
  "js/trip/places/around.js",
  "js/trip/places/ask.js",
  "js/trip/places/countries.js",
  "js/trip/places/geocode.js",
  "js/trip/places/gmaps.js",
  "js/trip/places/places.js",
  "js/trip/places/services/at-vienna.js",
  "js/trip/places/services/be.js",
  "js/trip/places/services/ch.js",
  "js/trip/places/services/cz.js",
  "js/trip/places/services/ee.js",
  "js/trip/places/services/es.js",
  "js/trip/places/services/fr.js",
  "js/trip/places/services/gb.js",
  "js/trip/places/services/index.js",
  "js/trip/places/services/jp.js",
  "js/trip/places/services/nl.js",
  "js/trip/places/services/no.js",
  "js/trip/places/services/nominatim.js",
  "js/trip/places/services/photon.js",
  "js/trip/places/services/pl.js",
  "js/trip/private.js",
  "js/trip/publish.js",
  "js/trip/search.js",
  "js/trip/story.js",
  "js/trip/stretches.js",
  "js/trip/sync.js",
  "js/trip/trip.js",
  "js/trip/trips.js",
  "js/trip/weather.js",
  "js/trip/words.js",
  "js/ui/about.js",
  "js/ui/ask.js",
  "js/ui/card.js",
  "js/ui/clock.js",
  "js/ui/draw.js",
  "js/ui/lift.js",
  "js/ui/menu.js",
  "js/ui/message.js",
  "js/ui/motion.js",
  "js/ui/pinch.js",
  "js/ui/sheet.js",
  "js/ui/theme.js",
  "js/ui/tick.js",
  "js/ui/where.js",
  "icons/apple-touch-icon.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-maskable-512.png",
  "icons/icon-maskable.svg",
  "icons/icon.svg",
  "icons/logo-dark.svg",
  "icons/logo.svg",
  "examples/demo-trip.json"
];

// Some hosts answer index.html with a redirect to the folder (Cloudflare's static files).
// A redirected answer given to the app's own page is refused by Chrome, and the app would
// not open: the copy keeps only the content.
//
// A version is kept whole or not at all: every file asked with the version in its address
// (a cache on the way may still hold the file of before for the plain one), and checked
// against its sum. A file of another version (a copy kept while the site was being
// published: the new script with the old styles) is asked again; still wrong, the
// install fails and the version of before stays, to be tried again later.
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
async function keep(cache, url){
  for(let tries = 0; ; tries++){
    const ask = SUMS[url] ? `${url}${url.includes("?") ? "&" : "?"}v=${encodeURIComponent(VERSION)}${tries ? "&r=" + Date.now() : ""}` : url;
    const res = await fetch(new Request(ask, {cache: "reload"}));
    if(!res.ok) throw new Error(`${url}: ${res.status}`);
    const body = await res.arrayBuffer();
    if(SUMS[url] && hex(await crypto.subtle.digest("SHA-256", body)).slice(0, 16) !== SUMS[url]){
      if(tries < 2) continue;
      throw new Error(`${url}: not the version ${VERSION}`);
    }
    await cache.put(url, new Response(body, {status: res.status, statusText: res.statusText, headers: res.headers}));
    return;
  }
}

self.addEventListener("install", event => {
  event.waitUntil(caches.open(SHELL).then(cache => Promise.all(FILES.map(url => keep(cache, url)))));
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith("timp-shell-") && k !== SHELL).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", event => {
  if(event.data === "skip-waiting") self.skipWaiting();
});

// Something shared to the app on Android (share_target in manifest.webmanifest): a
// place from Google Maps, an assistant's answer, a .json file. It is kept for the page
// to read once (takeShared in js/screens/app.js), and the app opens.
const SHARED = "timp-share";
async function receiveShare(req){
  const form = await req.formData();
  const field = name => typeof form.get(name) === "string" ? form.get(name) : "";
  const file = form.get("file");
  const shared = {title: field("title"), text: field("text"), url: field("url"),
    file: file && typeof file.text === "function" && file.size < 5e6 ? await file.text() : ""};
  await (await caches.open(SHARED)).put("shared", new Response(JSON.stringify(shared)));
  return Response.redirect(new URL("./?shared=1", self.registration.scope).href, 303);
}

self.addEventListener("fetch", event => {
  const req = event.request;
  const url = new URL(req.url);
  if(req.method === "POST" && url.origin === self.location.origin && url.pathname === new URL(self.registration.scope).pathname + "share"){
    event.respondWith(receiveShare(req));
    return;
  }
  if(req.method !== "GET") return;
  // Map tiles, Google Maps and anything else from other sites go straight to the network.
  if(url.origin !== self.location.origin) return;
  // Pages of the site that are not the app (llms.txt, LICENSE…) are left to the
  // browser, as if there were no service worker: answering them with the app, or
  // failing to, showed an empty page or ERR_CACHE_MISS instead of the text.
  const scope = new URL(self.registration.scope).pathname;
  if(req.mode === "navigate" && url.pathname !== scope && url.pathname !== scope + "index.html") return;

  event.respondWith((async () => {
    const cache = await caches.open(SHELL);
    if(DEV){
      // While developing: always the files on disk, the copy only when the server is off.
      try{ return await fetch(req); }
      catch(e){
        const copy = await cache.match(req.mode === "navigate" ? "index.html" : req, {ignoreSearch: true});
        if(copy) return copy;
        throw e;
      }
    }
    // The app's own page, with or without the ?title=… of a shared place.
    if(req.mode === "navigate") return (await cache.match("index.html")) || fetch(req);
    const hit = await cache.match(req, {ignoreSearch: true});
    return hit || fetch(req);
  })());
});
