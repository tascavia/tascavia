// What every screen shares (the screens' kernel): the app's state (S), the page's elements
// they draw in, and the page's scroll. Nothing here depends on a screen, so any screen may
// use it at once, as it loads.

import { fileName } from "../trip/trips.js";
import { homeOf } from "../context/money.js";
import { money } from "./costs.js";
import { busy, live, route, syncing, toast, trip } from "./app.js";

export const S = {
  records: [],            // [{id, trip, importedAt, fileName, exported, priv, privUnsaved}]
                          // priv: the traveller's private expenses (js/trip/private.js), outside the versions
  rec: null,              // the open one
  state: {done: {}, skipped: {}, plans: {}},
  ui: {mapOpen: false, mapSize: 0, mapView: "live", expandAll: false, route: true, costsOpen: false, costView: "sum", costCur: "", tripSort: "date"},
  tripSearch: "",         // what the traveller looks for among their trips (Trips page)
  langPref: "auto",       // "auto" follows the trip, or a language chosen on this device
  theme: document.documentElement.dataset.theme || "auto",   // set early by js/ui/theme.js
  openStops: new Map(),   // descriptions opened or closed one by one, until the page is closed
  openGroups: new Set(),  // groups of alternatives opened ("date|plan|name"), until the page is closed
  look: null,             // a plan or an option looked at here (G3): {rec, date, plan, opt}; never saved
  deviceKey: "",
  useGoogle: true,        // false: always OpenStreetMap, even with a key (saves Google map loads)
  importError: null,      // {title, items, all}: items shown, all copied for an assistant
  online: navigator.onLine !== false,
  wxLog: {},              // the last forecast of each day of the open trip (WX6)
  version: "",
  home: homeOf(navigator.language),   // the traveller's own currency
  rates: {},              // exchange rates of the days the trip needs (js/context/money.js)
  owner: "",              // this phone's code for its private expenses, made with the first one
  account: null,          // the sharing service's account on this phone ({id, handle, …}), or null
  sync: "",               // "", "busy", "ok", "partial", "offline", "error": the last sync with the service
  syncErrors: new Map(),  // trip id → why it did not sync (the others did), until the next sync
  syncedAt: 0,            // when the trips last agreed with the account (kept: said as soon as the app opens)
  syncDir: null,          // while syncing: {up, down}, sending and receiving (SY5)
  stamps: {all: "-", trips: {}},   // the account's stamps as last seen (route stamp, SY4)
  seenAt: new Map(),      // trip (this phone's id) → when it last agreed with the account (kept)
  stale: new Set(),       // the service's ids of trips with something new there, fetched when opened (SY8; kept)
  hidden: new Set(),      // trips of the account taken off this phone only: not downloaded again
  drafts: {},             // what the traveller wrote for an assistant: {new: "…", "edit:<trip id>": "…"}
  openDetails: new Set(), // folded sections opened (data-keep), kept open when the page is drawn again
  openCosts: new Set()    // stops whose cost shows what it makes at home, until the page is closed
};
export const $app = document.getElementById("app");
export const $strip = document.querySelector(".strip");
export const $days = document.getElementById("days");
// The element the page scrolls in: <body> on Android (js/ui/theme.js), the window elsewhere.
export const scroller = document.documentElement.classList.contains("own-scroll") ? document.body : null;
export const scrollTop = () => scroller ? scroller.scrollTop : window.scrollY;
export const scrollToY = y => { if(scroller) scroller.scrollTop = y; else window.scrollTo(0, y); };
export const $file = document.getElementById("file");
export const $toast = document.getElementById("toast");
