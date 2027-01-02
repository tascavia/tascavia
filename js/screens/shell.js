// What every screen shares (the screens' kernel): the app's state (S), the page's elements
// they draw in, and the page's scroll. Nothing here depends on a screen, so any screen may
// use it at once, as it loads.

import { homeOf } from "../context/money.js";
import { dateParts as calendarParts, dayName, todayIn } from "../context/util.js";
import { citiesOf } from "../trip/trip.js";
import * as store from "../context/store.js";
import { t, getLang, setLang, deviceLang } from "../context/i18n.js";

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
  noMap: false,           // connected, they say, but the map does not come: the sketch meanwhile (day.js)
  wxLog: {},              // the last forecast of each day of the open trip (WX6)
  version: "",
  home: homeOf(navigator.language),   // the traveller's own currency
  rates: {},              // exchange rates of the days the trip needs (js/context/money.js)
  owner: "",              // this phone's code for its private expenses, made with the first one
  account: null,          // the sharing service's account on this phone ({id, handle, …}), or null
  sync: "",               // "", "busy", "ok", "partial", "offline", "error": the last sync with the service
  limits: null,           // what the account has and may have, as the service last said (js/screens/cloud.js)
  joinInvites: null,      // the invites to have an account, as last seen (js/screens/joining.js)
  noPlace: null,          // a new trip that found no place in the cloud: {id, why}, until it is seen to
  syncErrors: new Map(),  // trip id → why it did not sync (the others did), until the next sync
  syncedAt: 0,            // when the trips last agreed with the account (kept: said as soon as the app opens)
  syncDir: null,          // while syncing: {up, down}, sending and receiving (SY5)
  maps: null,             // while the offline maps are made: {n, of}, the one on its way and how many (M14)
  stamps: {all: "-", trips: {}},   // the account's stamps as last seen (route stamp, SY4)
  seenAt: new Map(),      // trip (this phone's id) → when it last agreed with the account (kept)
  stale: new Set(),       // the service's ids of trips with something new there, fetched when opened (SY8; kept)
  hidden: new Set(),      // trips of the account taken off this phone only: not downloaded again
  drafts: {},             // what the traveller wrote for an assistant: {new: "…", "edit:<trip id>": "…"}
  openDetails: new Set(), // folded sections opened (data-keep), kept open when the page is drawn again
  picked: "",             // the stop chosen on the map or shown on it (M3), by its key, while the map is open
  openCostRows: new Set(),  // the rows opened in the summary of the costs ("day|2027-05-14", "kind|food")
  openCosts: new Set()    // stops whose cost shows what it makes at home, until the page is closed
};
export const $app = document.getElementById("app");
export const $strip = document.querySelector(".strip");
export const $days = document.getElementById("days");
// The element the page scrolls in: <body> on Android (js/ui/theme.js), the window elsewhere.
export const scroller = document.documentElement.classList.contains("own-scroll") ? document.body : null;
export const scrollTop = () => scroller ? scroller.scrollTop : window.scrollY;
export const scrollToY = y => { if(scroller) scroller.scrollTop = y; else window.scrollTo(0, y); };
/** As far as the page scrolls. */
export const scrollEnd = () => scroller ? scroller.scrollHeight - scroller.clientHeight : document.documentElement.scrollHeight - innerHeight;
export const $file = document.getElementById("file");
export const $toast = document.getElementById("toast");

export const trip = () => S.rec && S.rec.trip;
// Each city of the trip gets a colour of the palette in css/app.css (--p0…--p7), in
// the order the cities first appear, a place no day names the next one: the file says nothing
// about colours.
const PALETTE = 8;
const cityIndex = city => { const all = citiesOf(trip()), i = all.indexOf(city || ""); return (i < 0 ? all.length : i) % PALETTE; };
export const cityVar = city => `var(--p${cityIndex(city)})`;
// The same as a value, for the map, which is always light (R11): the light colour in both themes.
export const mapColor = city => getComputedStyle(document.documentElement).getPropertyValue(`--map-p${cityIndex(city)}`).trim();
// The key the interactive map uses: none if Google is turned off on this device;
// otherwise the key saved on this device, which wins over the one in the trip file.
export const tripKey = () => (trip() && trip().googleMapsKey) || "";
export const googleKey = () => S.useGoogle ? (S.deviceKey || tripKey()) : "";
export const saveUi = () => { store.setKV("ui", S.ui).catch(() => {}); };

export function todayIndex(){
  if(!trip()) return -1;
  const today = todayIn(trip().timezone);
  return trip().days.findIndex(d => d.date === today);
}

export function route(){
  const h = location.hash.slice(1);
  // You: the account and the settings, with or without a trip.
  if(h === "me") return {name: "me"};
  if(!trip()) return {name: "welcome"};
  if(h === "trips") return {name: "trips"};
  if(h === "info") return {name: "info"};
  const m = h.match(/^day-(\d{1,3})$/);
  if(m && +m[1] >= 1 && +m[1] <= trip().days.length) return {name: "day", i: +m[1] - 1};
  const ti = todayIndex();
  return {name: "day", i: ti >= 0 ? ti : 0};
}

// A day's date as the app says it. Someone else's trip published without its dates
// carries them moved to 2001: it says the day of the week and "Day N", never that date.
export function dateParts(iso, lang){
  const p = calendarParts(iso, lang);
  const rec = S.rec;
  if(!(rec && rec.public && rec.public.dates === "hidden")) return p;
  const i = rec.trip.days.findIndex(d => d.date === iso);
  const weekday = new Intl.DateTimeFormat(lang, {weekday: "long", timeZone: "UTC"}).format(new Date(iso + "T12:00:00Z"));
  return {...p, long: weekday.charAt(0).toUpperCase() + weekday.slice(1), short: i >= 0 ? `${t("day")} ${i + 1}` : p.dow};
}

/** A day of the open trip, called as the row of days shows it (TM10): "Fri 14". */
export const nameOf = date => dayName(date, trip().days.map(d => d.date), getLang());

/** Whether days are called by the calendar: not on a published page with its dates hidden (TM10). */
export const byCalendar = () => !(S.rec && S.rec.public && S.rec.public.dates === "hidden");

/* ---------- theme ---------- */

// The page drawn again, by the app's router (js/screens/app.js), which says it here as it
// starts: any screen asks for it without depending on the router.
let drawPage = () => {}, drawKeeping = () => {};
export function onRender(page, keeping){ drawPage = page; drawKeeping = keeping; }
export const render = () => { if(holders.size) late = true; else drawPage(); };
export const renderKeepingFocus = () => drawKeeping();

// A part of the page moved by a finger, or going on by itself, holds the page: nothing is drawn again meanwhile, since the element the finger touched must
// stay (Safari sends a finger's moves to it alone): the map's drawer (TM10), the offline map (M13), a stop carried (DR1). What was to be drawn waits, and is drawn once, by
// who lets go last, its own way.
const holders = new Set();
let late = false;
export const holdPage = who => { holders.add(who); };
export const pageHeld = () => holders.size > 0;
/** Let go by `who`; true: a drawing was waiting, and is theirs to do now. */
export function releasePage(who){
  holders.delete(who);
  if(holders.size || !late) return false;
  late = false;
  return true;
}

// The focus back on what was tapped, once the page is drawn again (without scrolling to it).
export function refocus(selector){
  const el = document.querySelector(selector);
  if(el) el.focus({preventScroll: true});
}

// Every version of every trip on this phone (js/context/objects.js), set at start.
export let versions = null;
export const setVersions = v => { versions = v; };

// The interface follows the trip's language, unless one was chosen on this device.
export function applyLang(){
  document.documentElement.lang = setLang(S.langPref !== "auto" ? S.langPref : ((trip() && trip().lang) || deviceLang()));
}
