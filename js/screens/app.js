import { validateTrip, upgrade, citiesOf, formatBrief, FORMAT } from "../trip/trip.js";
import * as store from "../context/store.js";
import { t, setLang, deviceLang, getLang, LANGS } from "../context/i18n.js";
import { esc, rich, dateParts as calendarParts, todayIn, jsonIn, cutShort, weekdayName, namesShort } from "../context/util.js";
import { partSign } from "./icons.js";
import { loadGoogle, googleNeedsReload } from "./google.js";
// The search for a position loads Google through the screens (js/trip/places/geocode.js).
useGoogleLoader(loadGoogle);
import { versionStore } from "../context/objects.js";
import { REPO_URL, MOVED_TO } from "../context/config.js";
import { openStopEditor, openDayEditor, openExpenseEditor, openMoveDay } from "./editor.js";
import { ask } from "../ui/ask.js";
import { EASE, ms, light, watch, fold, keepPlace } from "../ui/motion.js";
import { draw } from "../ui/draw.js";
import { openSheet, copyText } from "../ui/sheet.js";
import { addStop, updateStop, removeStop, addDay, updateDay, removeDay, swapDays, moveDayStops, moveWarnings, addExpense, updateExpense, removeExpense, ensureIds, chooseOption, addAlternative, moveGroup, renameGroup, leaveGroup, choosePlan, renamePlan } from "../trip/edit.js";
import { tidyGroups } from "../program/choices.js";
import { currencies, currencyName } from "../context/money.js";
import { prepare, saveEdit, inspect, apply, restore, moveMarks, followIds, rejoin, fileName, fileText, separate, joinChanges, isHistory, keepHistory, olderVersions, historyText, historyName } from "../trip/trips.js";
import { newOwner, splitPrivate, onLoad as privateOnLoad, join as joinPrivate, emptySet, withMarks, marksInto, mergePrivate, addPrivate, updatePrivate, removePrivate, atStop, setAtStop, followStops, unlinkStop, followIds as followIdsPrivate } from "../trip/private.js";
import { needsStopIds } from "../trip/ids.js";
import { openFindPositions } from "./positions.js";
import { groupOf, groupsIn, chosenIn, chosenPlan, groupName } from "../program/choices.js";
import { areaAround, useGoogleLoader } from "../trip/places/geocode.js";
import { isChanges, applyChanges, outline, changesBrief } from "../trip/changes.js";
import { diffTrips, counts } from "../trip/diff.js";
import { describe, openHistory } from "./history.js";
import { shortId, canonical, contentOf, isIntact } from "../context/version.js";
import { weatherOf, hasService, linkedApps, passkeys, removePasskey, whoAmI, acceptTerms, session as shareSession, signIn, signOut, serviceApi, deleteFromAccount, leaveTrip, chatRequestId, exportAccount, deleteAccount, lockOnAccount, inviteToken, publicLink, tripHistory, tripMembers } from "../context/share.js";
import { openShareSheet } from "./sharing.js";
import { syncTrip, syncPrivate, syncGroup, withGroup, tickOf, withGroupMark } from "../trip/sync.js";
import { isDone, setDone, setSkipped } from "../program/marks.js";
import { openMenu } from "../ui/menu.js";
import { stopMenuItems, dayMenuItems, tickMenu, showStopAbout, showDayAbout } from "./actions.js";
import { stopFacts, dayFacts } from "../trip/facts.js";
import { openSignUp, openLinkedApps, openDevices, openRecover, openTerms, legalUrl, accountError, recently, openSignInHere, openLinkPhone, openApprove, deviceName } from "./account.js";
import { TERMS } from "../context/share-api.js";
import { partOf, atTime } from "../program/parts.js";
import { closeSearch, searching } from "./search-sheet.js";
import { askRates, loadRates, money, moneyOptions, retryRates, shortDay, tripToday } from "./costs.js";
import { mapSettings, renderInfo } from "./info.js";
import { answerChatApp, keepReadOnlyChanges, makeCopy, openPublic, sayReadOnlyCopies, takeInvite, useAsBase } from "./arrive.js";
import { dateRange, datesOf, renderTrips, seenText, tripMenu } from "./trips.js";
import { $app, $days, $file, $strip, $toast, S, scrollToY, scrollTop, scroller } from "./shell.js";
import { $next, box, busy, canChange, dayCtx, dayLight, drag, dragged, drawerHolds, fitHeadline, float, goToNow, hhmm, isOpen, live, lookOf, markPlans, markTail, moving, pickStop, planOf, planShown, renderDay, reveal, setMapSize, stopCtx, syncLive, watchNext } from "./day.js";

// Where the number of a stop with a position is: a sign, crossed, for one without.
export const NO_POS = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="6.2" stroke="currentColor" stroke-width="1.6"/><path d="M3.6 3.6l8.8 8.8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
export const CHEVRON = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M4 6l4 4 4-4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
export const CLIP = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="5.5" y="4.5" width="13" height="16" rx="2.5" stroke="currentColor" stroke-width="2"/><path d="M9 4.5h6v2.5H9z" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M9 12h6M9 15.5h4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
export const LOCK = '<svg class="lock" viewBox="0 0 16 16" fill="none" aria-hidden="true"><rect x="3.5" y="7" width="9" height="6.5" rx="1.5" fill="currentColor"/><path d="M5.5 7V5.2a2.5 2.5 0 015 0V7" stroke="currentColor" stroke-width="1.6"/></svg>';
// Icons of the signals: the level gives the colour, the kind the icon (design/README.md, W5).
// Done with the group (T2): two ticks, the second a little after the first.
export const CHECK2 = '<svg viewBox="0 0 20 14" fill="none" aria-hidden="true"><path d="M1.5 7.5l3 3L11 3.5M8.5 9l1.5 1.5L16.5 3.5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>';
export const DASH = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M4.5 8h7" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
// The sky of a day (WX1), and the weather as a signal: a cloud with its rain.
const RAIN = '<path d="M4.5 10.5a3 3 0 01.4-6 4 4 0 017.6 1.2 2.4 2.4 0 01-.5 4.8z" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>';
export const WX_ICON = Object.fromEntries(Object.entries({
  sun: '<circle cx="8" cy="8" r="3" stroke="currentColor" stroke-width="1.4"/><path d="M8 1.5v1.8M8 12.7v1.8M1.5 8h1.8M12.7 8h1.8M3.4 3.4l1.3 1.3M11.3 11.3l1.3 1.3M3.4 12.6l1.3-1.3M11.3 4.7l1.3-1.3" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>',
  cloud: RAIN, fog: RAIN + '<path d="M3 13h10" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>',
  rain: RAIN + '<path d="M6 12.5l-.7 1.6M9 12.5l-.7 1.6" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>',
  snow: RAIN + '<path d="M6 13h.01M9 13h.01M7.5 14.6h.01" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  storm: RAIN + '<path d="M8.6 11l-1.4 2.2h1.6l-1.2 2" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>'
}).map(([k, v]) => [k, `<svg viewBox="0 0 16 16" fill="none" aria-hidden="true">${v}</svg>`]));
export const SIG_ICON = {
  weather: WX_ICON.rain,
  shared: '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="5.5" cy="5.5" r="2.3" stroke="currentColor" stroke-width="1.4"/><circle cx="11" cy="6.5" r="1.9" stroke="currentColor" stroke-width="1.4"/><path d="M1.8 13c.6-2.3 2-3.5 3.7-3.5s3.1 1.2 3.7 3.5M9.5 13c.3-1.6 1-2.6 2-2.9" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>',
  link: '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M6.5 9.5l3-3M5 8l-1.3 1.3a2.1 2.1 0 003 3L8 11M11 8l1.3-1.3a2.1 2.1 0 00-3-3L8 5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
  closed: '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><rect x="2" y="3" width="12" height="11" rx="2" stroke="currentColor" stroke-width="1.5"/><path d="M2 6.5h12M5.5 1.5v3M10.5 1.5v3M6.3 9.2l3.4 3.1M9.7 9.2l-3.4 3.1" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
  ticket: '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2 5a1 1 0 011-1h10a1 1 0 011 1v1.5a1.5 1.5 0 000 3V11a1 1 0 01-1 1H3a1 1 0 01-1-1V9.5a1.5 1.5 0 000-3z" stroke="currentColor" stroke-width="1.4"/></svg>',
  choice: '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M8 14.5V9M8 9L3.8 3.8M8 9l4.2-5.2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="3.5" cy="3.2" r="1.5" fill="currentColor"/><circle cx="12.5" cy="3.2" r="1.5" fill="currentColor"/></svg>',
  note: '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="6.3" stroke="currentColor" stroke-width="1.4"/><path d="M8 7.2v4M8 4.8v.1" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  warn: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.8l6.6 11.7H1.4z" fill="currentColor"/><path d="M8 6.2v3.6M8 11.6v.1" stroke="var(--warn-bg)" stroke-width="1.6" stroke-linecap="round"/></svg>'
};
export const ROUTE = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M4 13.5V8.5a3 3 0 013-3h5.5M10 3l2.5 2.5L10 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
// The sign before the trip's title: a pile of trips, "your trips are here" (the owner, 17
// December: small, at the far left; the two arrows after the title went).
// Its size written on it too: drawn right even before the styles (an icon of an app
// without its styles filled the bar, 17 December).
const PILE = '<svg class="pile" width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true"><rect x="3" y="7" width="12" height="10" rx="2.5" stroke="currentColor" stroke-width="1.6"/><path d="M6 4.5h9.5a2 2 0 0 1 2 2V14" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
export const FRAME = '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="10" cy="10" r="2" fill="currentColor"/></svg>';
export const LISTICON = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M5.5 4h8M5.5 8h8M5.5 12h8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="2.5" cy="4" r="1.1" fill="currentColor"/><circle cx="2.5" cy="8" r="1.1" fill="currentColor"/><circle cx="2.5" cy="12" r="1.1" fill="currentColor"/></svg>';
export const MAPICON = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M1.5 3.5l4-1.5 5 2 4-1.5v10l-4 1.5-5-2-4 1.5z M5.5 2v10 M10.5 4v10" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>';
export const INFO = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="6.3" stroke="currentColor" stroke-width="1.4"/><path d="M8 7.2v4M8 4.8v.1" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
export const SEARCH = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="7" cy="7" r="4.8" stroke="currentColor" stroke-width="1.6"/><path d="M10.6 10.6l3.4 3.4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
export const LOCATE = '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M3 9.5L17 3l-6.5 14-1.6-5.9z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>';
export const CLOSE = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';
// The parts of the day (design/README.md, T2): the sun on its arc, rising to setting;
// after it, the moon. One family of signs, drawn here once.
// A time in words (T2): a clock time as it is; a part of the day by its name, sunrise
// and sunset with their real time where the day is; a word that names none, as written.
export function timeText(time, light = dayLight){
  const p = partOf(time);
  if(!p) return String(time ?? "");
  const real = light && (p === "sunrise" || p === "sunset") ? " · " + hhmm(p === "sunrise" ? light.sunrise : light.sunset) : "";
  return t("part_" + p) + real;
}
// The same, drawn: a part of the day with its sign.
export function timeHTML(time, light = dayLight){
  const p = partOf(time);
  return p ? `<span class="tm part">${partSign(p)}<span>${esc(timeText(time, light))}</span></span>` : `<span class="tm">${esc(time)}</span>`;
}

// The weather (design/README.md, WX1–WX7), kept on the phone by place: asked again after
// an hour, trusted 12 hours (WX5). When it arrives, the day is drawn again.
export const wx = new Map(), wxAsked = new Set();   // place → {at, forecast}
export async function wantWeather(place){
  if(!wx.has(place)){ const kept = await store.getKV("wx:" + place).catch(() => null); if(kept){ wx.set(place, kept); renderKeepingFocus(); } }
  const k = wx.get(place);
  if((k && Date.now() - k.at < 3600_000) || wxAsked.has(place) || !hasService() || !S.online) return;
  wxAsked.add(place);
  try{
    const v = {at: Date.now(), forecast: await weatherOf(place)};
    wx.set(place, v);
    store.setKV("wx:" + place, v).catch(() => {});
    renderKeepingFocus();
  }catch(e){}
  setTimeout(() => wxAsked.delete(place), 600_000);
}
// The last forecast of each day, kept for the days gone (WX6).
export function keepWeather(date, w){
  if(canonical(S.wxLog[date] || null) === canonical(w)) return;
  S.wxLog = {...S.wxLog, [date]: w};
  store.setKV("wxlog:" + S.rec.id, S.wxLog).catch(() => {});
}

// Focus rings are for the keyboard. After a tap the app often puts the focus back on
// the button it has just drawn again, or on the first button of a dialog: the browser
// then shows a ring around a button that was only touched. The page says how the last
// interaction came, and the CSS shows rings only after a key.
for(const [type, kind] of [["pointerdown", "pointer"], ["keydown", "key"]]){
  addEventListener(type, () => { if(document.documentElement.dataset.input !== kind) document.documentElement.dataset.input = kind; }, true);
}

export let versions = null;      // every version of every trip on this phone (js/context/objects.js), set at start
let toastTimer = 0;

/* ---------- small helpers ---------- */

let pendingOffer = null;  // a toast with a button waits behind short messages instead of being lost

// A short message at the bottom: four seconds; with an action (Undo, Save the file), ten,
// with its button and a ✕. A short message meanwhile puts it back after itself; once its
// time is over it is gone: what it offered is still there (the history, the card's
// signal). A finger or the focus on it keeps it while there.
const TOAST_MS = 4000, OFFER_MS = 10000;
export function toast(text, action){
  $toast.innerHTML = `<span class="msg">${esc(text)}</span>` + (action
    ? `<button type="button" class="act">${esc(action.label)}</button><button type="button" class="x" aria-label="${esc(t("close"))}">×</button>`
    : "");
  $toast.hidden = false;
  onTop();
  if(action){
    pendingOffer = {text, action};
    $toast.querySelector(".act").onclick = () => { pendingOffer = null; $toast.hidden = true; action.run(); };
    $toast.querySelector(".x").onclick = () => { pendingOffer = null; $toast.hidden = true; };
  }
  toastFor(action ? OFFER_MS : TOAST_MS);
}
// Over an open sheet too: the toast goes to the top layer, above whatever was shown there
// before it (a sheet covers anything that is not).
function onTop(){
  try{ if($toast.matches(":popover-open")) $toast.hidePopover(); $toast.showPopover(); }catch(e){ /* no popovers: under the sheet, as before */ }
}
function toastFor(ms){
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    const offer = pendingOffer, itself = !!$toast.querySelector(".act");
    $toast.hidden = true;
    pendingOffer = null;
    if(offer && !itself) toast(offer.text, offer.action);
  }, ms);
}
for(const [on, keep] of [["pointerenter", true], ["focusin", true], ["pointerleave", false], ["focusout", false]])
  $toast.addEventListener(on, () => { if($toast.hidden) return; if(keep) clearTimeout(toastTimer); else toastFor($toast.querySelector(".act") ? OFFER_MS : TOAST_MS); });

export const trip = () => S.rec && S.rec.trip;
// Each city of the trip gets a colour of the palette in css/app.css (--p0…--p7), in
// the order the cities first appear: the file says nothing about colours.
const PALETTE = 8;
const cityIndex = city => Math.max(0, citiesOf(trip()).indexOf(city || "")) % PALETTE;
export const cityVar = city => `var(--p${cityIndex(city)})`;
// The same colour as a value, for the interactive map, in the theme on screen.
export const cityColor = city => getComputedStyle(document.documentElement).getPropertyValue(`--p${cityIndex(city)}`).trim();
// The same city on the map, which is always light (R11): the light colour in both themes.
export const mapColor = city => getComputedStyle(document.documentElement).getPropertyValue(`--map-p${cityIndex(city)}`).trim();
// The key the interactive map uses: none if Google is turned off on this device;
// otherwise the key saved on this device, which wins over the one in the trip file.
export const tripKey = () => (trip() && trip().googleMapsKey) || "";
export const googleKey = () => S.useGoogle ? (S.deviceKey || tripKey()) : "";

// After the key, the language or the trip changes: if Google's script is already in
// the page with other settings, only a fresh page can apply the new ones.
export function applyMapSettings(){
  if(googleNeedsReload(googleKey())){ location.reload(); return true; }
  return false;
}
// Ticks, skips, a plan and options of my own: on this phone, and for a trip on the
// account in the personal set too, so they reach all my phones (js/trip/private.js).
export function saveState(){
  if(!S.rec) return;
  store.setKV("state:" + S.rec.id, S.state).catch(() => {});
  if(!S.rec.share || S.rec.share.gone) return;
  const priv = withMarks(privOf(), S.state);
  if(canonical(priv) === canonical(privOf())) return;
  S.rec = {...S.rec, priv};
  S.records = S.records.map(r => r.id === S.rec.id ? S.rec : r);
  store.putTrip(S.rec).catch(() => {});
  syncSoon();
}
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

/* ---------- theme ---------- */


// "auto" follows the phone; "light" and "dark" are a choice made on this device.
// The choice is kept in localStorage so js/ui/theme.js can apply it before the page is drawn.
function setTheme(value){
  S.theme = value;
  try{ value === "auto" ? localStorage.removeItem("timp-theme") : localStorage.setItem("timp-theme", value); }catch(e){}
  if(value === "auto") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = value;
  syncThemeColor();
}

// The colour of the phone's status bar follows the theme in use.
function syncThemeColor(){
  document.querySelectorAll('meta[name="theme-color"]').forEach(m => {
    if(!m.dataset.auto) m.dataset.auto = m.getAttribute("content");
    m.setAttribute("content", S.theme === "auto" ? m.dataset.auto : (S.theme === "dark" ? "#0f1113" : "#f7f7f8"));
  });
}

// The interface follows the trip's language, unless one was chosen on this device.
function applyLang(){
  document.documentElement.lang = setLang(S.langPref !== "auto" ? S.langPref : ((trip() && trip().lang) || deviceLang()));
}

/* ---------- loading and switching trips ---------- */

export async function openRecord(rec){
  S.rec = rec || null;
  S.state = {done: {}, skipped: {}, plans: {}};
  if(rec){
    const saved = await store.getKV("state:" + rec.id);
    if(saved && typeof saved === "object") S.state = {done: saved.done || {}, skipped: saved.skipped || {}, plans: saved.plans || {},
      ...(saved.notesOpen ? {notesOpen: true} : {}), ...(saved.found ? {found: saved.found} : {})};
    // What the group did that this phone has and has not taken yet (an app of before kept it
    // apart, and a trip with nothing new is not synced at start): taken now (T5).
    if(rec.group && rec.share && S.account){
      const took = withGroup(rec, rec.group, S.account.handle);
      if(took !== rec && canonical(took) !== canonical(rec)){ rec = took; S.rec = rec; S.records = S.records.map(r => r.id === rec.id ? rec : r); await store.putTrip(rec); }
    }
    S.state = marksInto(S.state, rec.priv);
    S.wxLog = (await store.getKV("wxlog:" + rec.id).catch(() => null)) || {};
    followNewIds();
    saveState();   // the marks of before into the set, once
    await store.setKV("active", rec.id);
    // Something new on the account for it, not fetched yet (SY8): now that it is open.
    if(rec.share && rec.share.id && S.stale.has(rec.share.id) && !rec.share.gone) syncSoon(0, new Set([rec.share.id]));
  }else{
    await store.delKV("active");
  }
  S.openStops.clear();
  S.openCosts.clear();
  applyLang();
  document.title = rec ? rec.trip.title : "Tascavia";
  await loadRates();
}

// Saves a trip record and makes it the open one. `exported` is the version the
// traveller already has as a file: anything newer is offered for saving.
export async function keepRecord(rec){
  await store.putTrip(rec);
  S.records = S.records.filter(r => r.id !== rec.id).concat(rec);
  if(S.rec && S.rec.id === rec.id){ S.rec = rec; document.title = rec.trip.title; }
  else await openRecord(rec);
  syncSoon();
}

// A trip on the service, as it is here: a file adds nothing to keep it safe.
const synced = rec => !!(rec && rec.share && !rec.share.gone && rec.share.head === rec.trip.version.id && canonical(rec.share.privBase || null) === canonical(rec.priv || null));
export const needsSaving = rec => !!rec && !synced(rec) && (rec.exported !== rec.trip.version.id || !!rec.privUnsaved);

// The private expenses of the open trip, and this phone's owner code, made when needed.
export const privOf = () => (S.rec && S.rec.priv) || null;
function ownerNow(prefer){
  if(!S.owner){ S.owner = prefer || newOwner(); store.setKV("owner", S.owner).catch(() => {}); }
  return S.owner;
}

// A list of changes written by an AI assistant (js/trip/changes.js): applied to the trip it
// names, or to the open one, as one new version, like an edit made on this phone.
async function importChanges(data){
  const rec = data.trip ? S.records.find(r => r.id === data.trip) : S.rec;
  const fail = items => { S.importError = {title: t("changesFailed"), items: items.slice(0, 12), all: items}; render(); scrollToY(0); };
  // Not on this phone (a private window closed, the browser cleared): said as it is; what
  // goes to the assistant asks for the whole trip, which its chat has.
  if(!rec && data.trip){ S.importError = {title: t("changesNoTripTitle"), items: [t("changesNoTripWhy", {id: data.trip})], all: [], ai: t("changesNoTripAi", {id: data.trip}), help: t("changesNoTripHelp")}; render(); scrollToY(0); return; }
  if(!rec) return fail([t("changesNoOpen")]);
  if(readOnly(rec)) return fail([t("readOnlyNoChanges", {t: rec.trip.title})]);
  if(isLocked(rec) && data.changes.some(c => !Object.values(c || {}).some(x => x && x.private))) return fail([lockedText(rec, "lockedNoChanges", {t: rec.trip.title})]);
  // Written for the version the outline showed: when the trip changed since, applied
  // to that version and joined with what came after. A version this phone does not
  // have: tried on the trip as it is.
  const behind = !!data.from && data.from !== rec.trip.version.id;
  const from = behind ? await versions.get(rec.id, data.from) : null;
  const res = applyChanges(from || rec.trip, data, rec.priv || null, S.owner);
  if(!res.ok) return fail(behind && !from ? [t("changesOtherVersion", {v: shortId(data.from)}), ...res.errors] : res.errors);
  if(res.priv && !res.priv.owner) res.priv.owner = ownerNow();
  S.importError = null;
  if(S.rec !== rec) await openRecord(rec);
  if(!from){
    const before = rec.trip;
    await applyEdit(() => ({trip: res.trip, marks: res.moves, priv: res.priv}), "changesApplied", res.counts);
    knowAfterChanges(before, res);
    return;
  }
  const trip = await joinChanges(versions, rec.trip, from, res.trip);
  const priv = emptySet(res.priv) ? null : res.priv;
  const privChanged = canonical(priv) !== canonical(rec.priv || null);
  if(trip === rec.trip && !privChanged) return;
  if(res.moves.length){ S.state = moveMarks(S.state, res.moves); saveState(); }
  const next = {...S.rec, trip, priv, ...(privChanged ? {privUnsaved: true} : {})};
  await keepRecord(next);
  render();
  offerSave(next, trip === rec.trip ? t("privSaved") : t("changesJoined", {...res.counts, f: shortId(data.from), v: shortId(trip.version.id)}));
}

// An assistant's changes that moved stops to other days (MV6): what to know there, said
// once they are applied, with Undo.
function knowAfterChanges(before, res){
  const lines = [];
  for(const m of res.moves || []){
    if(!m.toDate || m.toDate === m.date) continue;
    const d = res.trip.days.find(x => x.date === m.toDate);
    const list = d ? (d.plans ? (d.plans.find(p => p.id === m.toPlan) || {stops: []}).stops : d.stops) : [];
    const s = list.find(x => x.id === m.to);
    if(!s) continue;
    for(const w of moveWarnings(before, s, {date: m.toDate, plan: m.toPlan || null}, {date: m.date, plan: m.plan || null, id: m.from}))
      lines.push(w.kind === "closed" ? (w.date ? t("mwClosedDate", {s: s.title, d: shortDay(m.toDate)}) : t("mwClosed", {s: s.title, d: weekdayName(w.weekday, getLang())}))
        : w.kind === "booked" ? t("mwBooked", {s: s.title, d: shortDay(m.date)}) : w.kind === "time" ? t("mwTime", {s: s.title, when: atTime(w.time), x: w.title}) : t("mwGroup", {s: s.title, g: w.name}));
  }
  if(!lines.length || !S.rec || S.rec.trip === before) return;
  const after = S.rec.trip;
  toast(t("changesKnow", {k: lines.slice(0, 2).join(" ") + (lines.length > 2 ? " +" + (lines.length - 2) : "")}), {label: t("undo"), run: () => undoEdit(before, after, res.moves)});
}

// demo: the example's private expenses are taken without asking.
export async function importText(text, name, {demo = false, said = ""} = {}){
  let data;
  try{ data = JSON.parse(text); }
  catch(e){
    // Copied while the assistant was still writing it: nothing to fix, only to wait.
    if(cutShort(text)){ S.importError = {title: t("jsonCutTitle"), items: [t("jsonCutWhy")]}; render(); scrollToY(0); return; }
    const why = t("notJson") + " " + String(e && e.message || "");
    S.importError = {title: t("importFailed"), items: [why], all: [why]};
    render(); scrollToY(0); return;
  }
  if(isChanges(data)){ await importChanges(data); return; }
  // A trip with its history: its versions kept first (each checked), then the trip as any file.
  if(isHistory(data)) data = (await keepHistory(versions, data)).trip;
  data = upgrade(data);   // a file in the old format is converted, then checked
  // Its stops get ids of their own, and one copied with its id (an assistant that copied
  // a stop) another: the original is the one where the version it was made from has it.
  if(data && typeof data === "object" && !Array.isArray(data)){
    const v = data.version && typeof data.version.id === "string" && typeof data.id === "string" ? await versions.get(data.id, data.version.id).catch(() => null) : null;
    data = ensureIds(data, v).trip;
  }
  const res = validateTrip(data);
  if(!res.ok){ S.importError = {title: t("importFailed"), items: res.errors.slice(0, 12), all: res.errors}; render(); scrollToY(0); return; }
  S.importError = null;
  try{
    // The private expenses travel apart: they never enter a version (js/trip/private.js).
    const {trip: shared, priv: file} = splitPrivate(data);
    const {trip: incoming} = await prepare(shared);
    const theirs = followIdsPrivate(file, incoming);
    const local = S.records.find(r => r.id === incoming.id);
    let pv = demo && theirs ? {action: "mine"} : privateOnLoad(local ? local.priv || null : null, theirs, S.owner);
    const check = pv.action === "ask" ? {label: t("privCheck", {n: theirs.expenses.length}), checked: pv.yes} : null;
    // asked: the merge question had the box for the private expenses.
    let rec, message, offer = false, asked = false, mine = local ? local.priv || null : null;
    if(!local){
      await versions.put(incoming);
      rec = {id: incoming.id, trip: incoming, importedAt: Date.now(), fileName: name || "", exported: incoming.version.id};
      message = said || t("imported", {t: incoming.title});
    }else{
      const x = await inspect(versions, local.trip, incoming);
      // Locked: nothing of this file goes into it (another trip with the same id may go apart).
      if(isLocked(local) && x.kind !== "same" && !x.unrelated){
        S.importError = {title: t("importFailed"), items: [lockedText(local, "lockedNoFile", {t: local.trip.title})]};
        render(); scrollToY(0);
        return;
      }
      asked = x.kind === "diverged" && !x.unrelated;
      const choice = x.kind !== "diverged" ? (x.kind === "newer" ? "take" : "keep")
        : x.unrelated ? await chooseUnrelated(x) : await chooseMerge(x, check);
      if(choice === null) return;   // the traveller cancelled: nothing changes
      if(choice === "separate"){
        // Another trip with the same id: a trip of its own, with its own private expenses.
        const trip = await separate(versions, incoming, new Set(S.records.map(r => r.id)));
        rec = {id: trip.id, trip, importedAt: Date.now(), fileName: name || "", exported: incoming.version.id};
        message = t("recvSeparate", {t: trip.title});
        mine = null;
        if(pv.action !== "none") pv = privateOnLoad(null, theirs, S.owner);
      }else{
        const trip = await apply(versions, x, choice);
        const v = shortId(trip.version.id);
        rec = {...local, trip, importedAt: Date.now(), fileName: name || local.fileName};
        if(x.kind === "same") message = t("recvSame", {v});
        else if(x.kind === "newer"){ rec.exported = trip.version.id; message = t("recvNewer", {t: trip.title, v}); }
        else if(x.kind === "older"){
          // Nothing changes, unless the traveller wants this older file back; its private
          // expenses are older too.
          toast(t("recvOlder", {v}), {label: t("backToFile"), run: () => backToFile(x)});
          return;
        }
        else if(choice === "theirs"){ message = t("recvTheirs", {v}); offer = true; }
        else { const c = counts(diffTrips(local.trip, trip)); message = t("recvMerged", {a: c.added, c: c.changed, r: c.removed, v}); offer = true; }
      }
    }
    // The file's private expenses: taken when they are this phone's, or when the
    // traveller says so (in the merge question, or in one of their own).
    const take = pv.action === "mine" || (pv.action === "ask" && (asked ? check.checked : await askPrivate(theirs, pv.yes)));
    if(take){
      rec.priv = joinPrivate(mine, theirs, ownerNow(theirs.owner));
      message += " " + t("privLoaded", {n: theirs.expenses.length});
    }else if(pv.action === "other") message += " " + t("privOther");
    await keepRecord(rec);
    store.askPersistence();
    if(location.hash) history.replaceState(null, "", location.pathname + location.search);
    render();
    scrollToY(0);
    if(offer) offerSave(rec, message); else toast(message);
  }catch(e){
    S.importError = {title: t("importFailed"), items: [String(e && e.message || e)]};
    render();
  }
}

// Both the file and this phone changed: show what, and ask what to do. `check`: the box
// for the file's private expenses, when there is a question about them.
async function chooseMerge(x, check){
  const answer = await ask({
    check: check || undefined,
    title: t("divTitle"),
    text: [
      {title: t("divInFile"), items: describe(x.theirs, 4)},
      {title: t("divOnPhone"), items: describe(x.mine, 4)},
      x.base ? "" : t("divNoBase")
    ],
    actions: [{id: "cancel", label: t("cancel")}, {id: "theirs", label: t("useFile")}, {id: "merge", label: t("mergeBoth"), kind: "primary"}]
  });
  return answer === "theirs" || answer === "merge" ? answer : null;
}

// The file and the trip on this phone have the same id but no version in common: most
// likely two trips with the same name and first day (a friend's), or the same trip
// written again from scratch, which is joined as before.
async function chooseUnrelated(x){
  const answer = await ask({title: t("unrelTitle"), text: t("unrelText", {t: x.incoming.title}),
    actions: [{id: "cancel", label: t("cancel")}, {id: "merge", label: t("mergeBoth")}, {id: "separate", label: t("keepApart"), kind: "primary"}]});
  return answer === "merge" || answer === "separate" ? answer : null;
}

// A file with private expenses that may not be this traveller's: add them or not.
// `yes`: they are no one's yet (an assistant wrote them), and adding is suggested.
async function askPrivate(priv, yes){
  const n = priv.expenses.length;
  const answer = await ask({title: t("privTitle"), text: t(yes ? "privTextNew" : "privText", {n}),
    actions: [{id: "no", label: t("privSkip")}, {id: "yes", label: t("privTake"), kind: yes ? "primary" : ""}]});
  return answer === "yes";
}

// An older file loaded on purpose: its content comes back as a new version.
async function backToFile(x){
  if(!editable(S.records.find(r => r.id === x.local.id))) return;
  const trip = await apply(versions, x, "back");
  const rec = {...S.records.find(r => r.id === trip.id), trip};
  await keepRecord(rec);
  render();
  offerSave(rec, t("recvBack", {v: shortId(trip.version.id)}));
}

// The history of the open trip, with a way back to any version this phone has.
function showHistory(id){
  const rec = S.records.find(r => r.id === id);
  if(!rec) return;
  // On the account, the service says who made each version, and whether a chat did.
  const onAccount = S.account && rec.share && rec.share.id && !rec.share.gone && !rec.public;
  const who = onAccount ? async () => ({me: S.account.handle, versions: new Map((await tripHistory(rec.share.id)).map(v => [v.id, v]))}) : null;
  // Restoring a shared trip changes it for everyone: the question says who will see it.
  const forAll = async () => { const o = await othersOnTrip(rec); return o === null ? "" : o.length ? t("restoreShared", {who: o.join(", ")}) : t("restoreSharedAnyone"); };
  // The versions this phone has not got come from the account, which keeps them all.
  const fetchVersion = onAccount ? vid => serviceApi().version(rec.share.id, vid) : null;
  openHistory({trip: rec.trip, versions, who, forAll, fetchVersion, onRestore: async vid => {
    if(!editable(rec)) return;
    const {trip} = await restore(versions, rec.trip, vid);
    const next = {...rec, trip};
    await keepRecord(next);
    render();
    offerSave(next, t("restored", {v: shortId(trip.version.id)}));
  }}).catch(err => toast(String(err.message || err)));
}

/* ---------- locked trips ---------- */

// A locked trip stays at its version: no edit, no file or chat taken into it, no
// version brought back, no deleting, until it is unlocked. Ticks and private expenses
// are not the trip's version: they stay free. On the account, the lock is the
// service's (its owner's, for everyone); on this phone only, this phone's.
// A trip opened from someone's page ("Open in Tascavia") is read only, as a locked trip, for
// good: it is theirs. To change it, "Use as a base" makes a copy.
export const isLocked = rec => !!(rec && (rec.locked || rec.public || (rec.share && !rec.share.gone && rec.share.locked)));
// What a locked trip says when something would change it: its own words for a trip of someone else's.
const lockedText = (rec, key, vars) => rec && rec.public ? t("publicNoEdit", {h: rec.public.by}) : t(key, vars);
// Shared with me read only (RO1): to look at; to change it or tick it, a copy of my own.
export const readOnly = (rec = S.rec) => !!(rec && rec.share && !rec.share.gone && rec.share.role === "read");
const editable = (rec = S.rec) => {
  if(readOnly(rec)){ toast(t("readOnlyNoEdit"), {label: t("makeCopy"), run: () => makeCopy(rec.id)}); return false; }
  if(!isLocked(rec)) return true; toast(lockedText(rec, "lockedNoEdit")); return false;
};

async function toggleLock(id){
  const rec = S.records.find(r => r.id === id);
  if(!rec || rec.public) return;
  const locked = isLocked(rec), title = rec.trip.title;
  const yes = await ask({title: t(locked ? "unlockTitle" : "lockTitle"), text: t(locked ? "unlockText" : "lockText", {t: title}),
    actions: [{id: "no", label: t("cancel")}, {id: "yes", label: t(locked ? "unlock" : "lock"), kind: "primary"}]});
  if(yes !== "yes") return;
  let next;
  if(rec.share && rec.share.id && !rec.share.gone && S.account){
    // On the account: the owner's lock, for every phone and person; it needs the service.
    try{ const r = await lockOnAccount(rec.share.id, !locked); next = {...rec, share: {...rec.share, locked: r.locked}}; }
    catch(e){ toast(e && e.status === 0 ? t("removeNeedsNet") : accountError(e)); return; }
  }else next = {...rec, locked: !locked};
  await keepSynced(next);
  render();
  toast(t(locked ? "unlockedDone" : "lockedDone", {t: title}));
}

/* ---------- editing stops ---------- */

// Applies an edit to the open trip: a new version, kept on the phone, then offered
// as a file. `change(trip)` returns {trip, marks?, priv?}: marks move ticks with a
// stop; priv, the private expenses after the edit (no version: privMessage says so).
// A locked trip takes only what leaves its version alone (private expenses).
// `form`: made with a form and Save, so not asked first: on a shared trip, saved for
// everyone says so after, with Undo.
async function applyEdit(change, message, extra = {}, privMessage = "privSaved", {form = false, undo = false} = {}){
  const cur = S.rec.trip, had = privOf();
  const out = change(cur);
  if(readOnly() && !editable()) return;
  if(isLocked(S.rec) && canonical(contentOf(out.trip)) !== canonical(contentOf(cur))){ toast(lockedText(S.rec, "lockedNoEdit")); return; }
  const {trip: next, changed} = await saveEdit(versions, cur, out.trip);
  const priv = out.priv === undefined ? had : emptySet(out.priv) ? null : out.priv;
  const privChanged = canonical(priv) !== canonical(had);
  if(!changed && !privChanged) return;
  if(out.marks && out.marks.length){ S.state = moveMarks(S.state, out.marks); saveState(); }
  const rec = {...S.rec, trip: next, priv, ...(privChanged ? {privUnsaved: true} : {})};
  await keepRecord(rec);
  render();
  // A change for the group made with one tap (T8): said with Undo, not with Save.
  if(undo && changed) toast(t(message, {v: shortId(next.version.id), ...extra}), {label: t("undo"), run: () => undoEdit(cur, next, out.marks)});
  else offerSave(rec, changed ? t(message, {v: shortId(next.version.id), ...extra}) : t(privMessage));
  if(form && changed) othersOnTrip().then(others => {
    if(others === null || S.rec.trip !== next) return;
    toast(others.length ? t("savedForAll", {who: others.join(", ")}) : t("savedForAllAnyone"), {label: t("undo"), run: () => undoEdit(cur, next, out.marks)});
  });
}

// Undo, right after a change saved for everyone: a new version with the content from
// before (as History → Restore), while nothing else changed since. The ticks and the
// private expenses that followed moved stops go back with them.
async function undoEdit(before, after, moves = []){
  if(!S.rec || S.rec.trip.version.id !== after.version.id){ toast(t("undoLate")); return; }
  const back = moves.map(m => ({date: m.toDate || m.date, plan: m.toDate ? m.toPlan : m.plan, from: m.to, to: m.from, toDate: m.date, toPlan: m.plan}));
  await applyEdit(() => ({trip: JSON.parse(JSON.stringify(contentOf(before))), marks: back, priv: followStops(privOf(), back)}), "undone");
}

function currentPlace(){
  const r = route();
  if(r.name !== "day") return {dayIndex: Math.max(0, todayIndex()), planId: null};
  const d = trip().days[r.i];
  const plan = planShown(d);
  return {dayIndex: r.i, planId: plan ? plan.id : null};
}

function editorBase(){
  return {trip: trip(), timezone: trip().timezone, googleKey: googleKey()};
}

// The trip with the day a stop goes to, when the form chose a new one after the last.
const withDay = (tr, newDay) => newDay ? addDay(tr, {...newDay, stops: []}) : tr;
const goToDay = date => { const k = trip().days.findIndex(d => d.date === date); if(route().name !== "day" || route().i !== k) location.hash = "#day-" + (k + 1); };

// A new stop: on the day on screen, or today when the trip is under way; with
// newDay, on a new day after the last.
function newStop(prefill, newDay = false){
  if(!editable()) return;
  const here = currentPlace(), ti = todayIndex();
  const dayIndex = route().name === "day" ? here.dayIndex : (ti >= 0 ? ti : 0);
  openStopEditor({...editorBase(), money: moneyOptions(), dayIndex, planId: here.planId, prefill, newDay,
    onSave: ({stop, date, plan, newDay, priv: paid}) => applyEdit(tr => {
      const out = addStop(withDay(tr, newDay), {date, plan}, stop);
      return {trip: out.trip, priv: paid ? setAtStop(privOf(), out.trip, ownerNow(), {date, stop: out.ref.id, title: stop.title}, paid, null) : undefined};
    }, newDay ? "dayAdded" : "stopAdded", newDay ? {n: trip().days.length + 1} : {}, "privAdded", {form: true})
      .then(() => goToDay(date))
      .catch(err => toast(String(err.message || err)))});
}

// The day on screen: its city, title, night and notes, or deleted with its stops (DY1–DY4);
// the private expenses paid there stay, no longer at a stop.
export const stopsOfDay = d => d.plans ? d.plans.flatMap(p => p.stops) : d.stops;
function editDay(){
  if(!editable()) return;
  const tr = trip(), i = currentPlace().dayIndex, d = tr.days[i];
  const ids = stopsOfDay(d).map(s => s.id), priv = privOf();
  const goes = {stops: ids.length, done: Object.keys(S.state.done || {}).filter(k => k.startsWith(d.date + "|")).length,
    priv: priv ? priv.expenses.filter(x => x.date === d.date && ids.includes(x.stop)).length : 0};
  openDayEditor({day: d, number: i + 1, canDelete: tr.days.length > 1, goes,
    cities: [...new Set(tr.days.map(x => x.city).filter(Boolean))], before: i ? tr.days[i - 1].stay : undefined,
    onSave: (set, plans = {}) => applyEdit(tr => ({trip: Object.entries(plans).reduce((t1, [id, name]) => renamePlan(t1, d.date, id, name), updateDay(tr, d.date, set))}), "daySaved", {}, "privSaved", {form: true}).catch(err => toast(String(err.message || err))),
    onDelete: () => applyEdit(tr => ({trip: removeDay(tr, d.date), priv: ids.reduce((p, id) => unlinkStop(p, d.date, id), privOf())}), "dayDeleted")
      .then(() => { location.hash = "#day-" + Math.max(1, Math.min(i + 1, trip().days.length)); })
      .catch(err => toast(String(err.message || err)))});
}

// The day on screen moved (MV1–MV5): swapped with another, or its stops joined to another.
// One version; ticks, skips, private expenses and the plan looked at follow; on a shared
// trip, asked first, saying who will see it (A9).
function moveDay(){
  if(!mayChange()) return;
  const i = currentPlace().dayIndex;
  openMoveDay({trip: trip(), dayIndex: i, onSave: async ({how, to}) => {
    const from = trip().days[i].date, j = trip().days.findIndex(d => d.date === to);
    const swap = how === "swap", n = {a: Math.min(i, j) + 1, b: Math.max(i, j) + 1, m: i + 1, k: j + 1};
    if(!(await sureForAll(t(swap ? "swapAsk" : "joinAsk", n), t("moveDayChange")))) return;
    await applyEdit(tr => {
      const out = swap ? swapDays(tr, from, to) : moveDayStops(tr, from, to);
      return {...out, priv: followStops(privOf(), out.marks)};
    }, swap ? "daysSwapped" : "dayJoined", n);
    if(swap){
      const p = {...S.state.plans}, a = p[from], b = p[to];
      delete p[from]; delete p[to];
      if(b) p[from] = b;
      if(a) p[to] = a;
      S.state = {...S.state, plans: p};
      saveState();
    }
    const k = trip().days.findIndex(d => d.date === to);
    location.hash = "#day-" + (k + 1);
  }});
}

// The stops of the open day without a position, found all at once (js/screens/positions.js),
// checked, and the ticked ones saved as one version; `only`: one stop's (its sign, where
// its number would be). Once some are saved, the line that says what is left goes below
// the stops.
async function findPositions(only = null){
  if(!editable()) return;
  const here = currentPlace(), d = trip().days[here.dayIndex];
  const listIn = t => { const x = t.days.find(y => y.date === d.date); return !x ? [] : here.planId ? ((x.plans || []).find(p => p.id === here.planId) || {stops: []}).stops : x.stops || []; };
  const list = listIn(trip()), missing = list.filter(s => s.lat === undefined && s.id && (!only || s.id === only));
  if(!missing.length) return;
  if(navigator.onLine === false){ toast(t("posFindOffline")); return; }
  const around = list.filter(s => s.lat !== undefined);
  const all = trip().days.flatMap(x => x.plans ? x.plans.flatMap(p => p.stops) : x.stops);
  const res = await openFindPositions({stops: missing.map(s => ({id: s.id, title: s.title, address: s.address})), city: d.city,
    near: areaAround(around) || areaAround(all), around, googleKey: googleKey()});
  if(!res) return;
  if(res.open){ editStop(res.open); return; }
  if(res.found.length) await applyEdit(tr => {
    let out = tr;
    // The trip as it is now (a sync may have come meanwhile): only stops still without one.
    for(const f of res.found){
      const s = listIn(out).find(x => x.id === f.id);
      if(s && s.lat === undefined) out = updateStop(out, {date: d.date, plan: here.planId, id: f.id}, {...s, lat: f.lat, lng: f.lng}).trip;
    }
    return {trip: out};
  }, res.found.length === 1 ? "posSavedOne" : "posSaved", {n: res.found.length});
  S.state.found = {...(S.state.found || {}), [d.date]: true};
  saveState();
  render();
}

/* ---------- alternatives (js/program/choices.js) ---------- */

// The list of the open day (its plan's), as it is in the trip, and where it is.
function hereList(){
  const here = currentPlace(), d = trip().days[here.dayIndex];
  const p = here.planId && d.plans ? d.plans.find(x => x.id === here.planId) : null;
  return {here, d, ref: {date: d.date, plan: here.planId}, list: p ? p.stops : d.stops};
}

// A list after an option left it: a group left with one option is a plain stop again.
function tidyIn(tr, {date, plan}){
  const out = JSON.parse(JSON.stringify(tr)), d = out.days.find(x => x.date === date);
  const p = plan && d.plans ? d.plans.find(x => x.id === plan) : null;
  if(p) p.stops = tidyGroups(p.stops); else if(d.stops) d.stops = tidyGroups(d.stops);
  return out;
}

// Whether ticks can go to the group here (T3): a trip shared with others, which I may change
// (a lock leaves ticks), signed in.
export const groupMarks = () => !!(S.account && S.rec && S.rec.share && S.rec.share.id && S.rec.share.shared && !S.rec.share.gone && S.rec.share.role !== "read" && !readOnly(S.rec));

// Who the group reaches, for the lines of the small menu (T10): the others on the trip, as
// last known (asked once a session per trip, in the background); "" when not known yet.
const othersSeen = new Map();
function othersShort(){
  const sid = S.rec && S.rec.share && S.rec.share.id;
  if(!sid) return "";
  if(!othersSeen.has(sid)){ othersSeen.set(sid, null); othersOnTrip().then(o => { if(o && o.length) othersSeen.set(sid, o); else othersSeen.delete(sid); }); }
  const o = othersSeen.get(sid);
  return o && o.length ? namesShort(o) : "";
}

// What I did with the group: shown at once (the group's marks as they will be), sent at the
// next sync (groupPending). `on`: the mark made, or taken back.
function markWithGroup(kind, key, on){
  S.rec = withGroupMark(S.rec, kind, key, on, S.account.handle, new Date().toISOString());
  S.records = S.records.map(r => r.id === S.rec.id ? S.rec : r);
  store.putTrip(S.rec).catch(() => {});
  syncSoon();
}

// The small menu on a ticked circle (T3, T4): on ✓, "Done with the group" · "Not done"; on
// ✓✓, "Not done by me" · "Not done by the group" (said with Undo: it changes the others').
async function tickMenuAt(btn, id){
  const name = stopTitleOf(id), {title, items} = tickMenu({tick: tickOf(id, S.state, S.rec.group, S.account.handle), who: othersShort()});
  const pick = await openMenu({anchor: btn, title, label: `${title}: ${name}`, items});
  if(!pick) return;
  const sel = `[data-tick="${CSS.escape(id)}"]`;
  if(pick === "group"){ markWithGroup("done", id, true); render(); refocus(sel); return; }
  if(pick === "not-mine"){ S.state = setDone(S.state, id, false); saveState(); render(); refocus(sel); return; }
  if(pick === "not-group"){
    const was = S.rec.group.marks.done[id];
    markWithGroup("done", id, false); render(); refocus(sel);
    toast(t("notDoneGroupMsg", {s: name}), {label: t("undo"), run: () => { markWithGroup("done", id, true); if(was) S.rec.group.marks.done[id] = was; render(); }});
  }
}

// An opened stop's ⋯ (SM7, T9): Edit · Skip (only me · by the group) · Add an alternative · About.
async function stopMenu(btn){
  const key = btn.dataset.stopMore, c = stopCtx.get(key);
  if(!c) return;
  const me = S.account && S.account.handle, shared = groupMarks();
  const groupSkipped = c.skipped && tickOf(key, S.state, S.rec.group, me, "skipped").mark === "group";
  const pick = await openMenu({anchor: btn, title: c.s.title, label: t("actionsOf", {s: c.s.title}),
    items: stopMenuItems({can: c.can, skipped: c.skipped, groupSkipped, shared, who: shared ? othersShort() : ""})});
  if(!pick) return;
  const sel = `[data-stop-more="${CSS.escape(key)}"]`;
  if(pick === "about") return aboutStop(key);
  if(!editable()) return;
  if(pick === "edit") return editStop(c.s.id);
  if(pick === "alt") return addAlternativeHere(c.s.id);
  if(pick === "skip" || pick === "skip-group"){ S.state = setSkipped(S.state, key, true); saveState(); if(pick === "skip-group") markWithGroup("skipped", key, true); }
  if(pick === "unskip"){ S.state = setSkipped(S.state, key, false); saveState(); }
  if(pick === "unskip-group"){
    const was = S.rec.group.marks.skipped[key];
    markWithGroup("skipped", key, false);
    toast(t("notSkippedGroupMsg", {s: c.s.title}), {label: t("undo"), run: () => { markWithGroup("skipped", key, true); if(was) S.rec.group.marks.skipped[key] = was; render(); }});
  }
  render();
  refocus(sel);
}

// The day's ⋯ (SM9): Edit the day · Move the day · All descriptions in full · About this day.
async function dayMenu(btn){
  const c = dayCtx;
  if(!c) return;
  const pick = await openMenu({anchor: btn, title: c.title, label: t("dayActions"),
    items: dayMenuItems({can: {edit: !isLocked(S.rec) && !readOnly(), expand: c.anyText}, expanded: !!S.ui.expandAll})});
  if(pick === "edit-day") return editDay();
  if(pick === "move-day") return moveDay();
  if(pick === "about-day") return aboutDay();
  if(pick === "expand"){
    S.ui.expandAll = !S.ui.expandAll;
    S.openStops.clear();
    saveUi();
    render();
    refocus("[data-day-more]");
  }
}

// The versions of a trip, as History gets them: this phone's, else the account's, checked
// and kept here too; and who made each, when the trip is on the account.
const onAccountOf = rec => !!(S.account && rec.share && rec.share.id && !rec.share.gone && !rec.public);
const authorsOf = rec => onAccountOf(rec) ? async () => new Map((await tripHistory(rec.share.id)).map(v => [v.id, v])) : null;
function versionOf(rec){
  let here = null;
  return async id => {
    here = here || new Set(await versions.ids(rec.trip.id));
    if(here.has(id)) return versions.get(rec.trip.id, id);
    if(!onAccountOf(rec)) return null;
    const v = await serviceApi().version(rec.share.id, id).catch(() => null);
    if(!v || v.id !== rec.trip.id || !v.version || v.version.id !== id || !(await isIntact(v))) return null;
    await versions.put(v);
    here.add(id);
    return v;
  };
}
// The trip's people, for About this stop: only on a trip shared with others.
const membersOf = rec => onAccountOf(rec) && rec.share.shared ? () => tripMembers(rec.share.id) : null;

function aboutStop(key){
  const c = stopCtx.get(key), rec = S.rec, me = S.account && S.account.handle;
  if(!c) return;
  showStopAbout({title: c.s.title, sub: [shortDay(c.day.date), c.s.time ? timeText(c.s.time) : ""].filter(Boolean).join(" · "),
    facts: stopFacts({key, stop: c.s, state: S.state, group: rec.group, me}), cost: c.cost,
    trip: rec.trip, version: versionOf(rec), stopId: c.s.id, authors: authorsOf(rec), me, members: membersOf(rec)});
}

function aboutDay(){
  const c = dayCtx, rec = S.rec, me = S.account && S.account.handle;
  if(!c) return;
  showDayAbout({title: c.title, sub: c.sub, facts: dayFacts({items: c.items, state: S.state, group: rec.group, me}), weather: c.weather, light: c.light,
    shared: !!(rec.share && rec.share.shared), trip: rec.trip, version: versionOf(rec), date: c.d.date, authors: authorsOf(rec), me});
}

// A stop's name by its key in the ticks (the day's date, the plan, the stop).
function stopTitleOf(key){
  const el = $app.querySelector(`[data-tick="${CSS.escape(key)}"]`), st = el && el.closest(".stop"), n = st && st.querySelector(".tt .tap, .tt");
  return n ? n.textContent.trim() : "";
}

// Whoever else will see a change of the trip's programme: null when nobody else has the
// trip; [] when they cannot be known now (offline, slow).
async function othersOnTrip(rec = S.rec){
  const sh = rec.share;
  if(!sh || !sh.id || sh.gone) return null;
  try{
    const members = await Promise.race([tripMembers(sh.id), new Promise((_, no) => setTimeout(() => no(new Error("slow")), 4000))]);
    const me = S.account && S.account.handle;
    const others = members.map(m => m.handle).filter(h => h && h !== me);
    return others.length ? others : null;
  }catch(e){ return []; }
}

// A change everyone with the trip will see, made with one tap: on a shared trip it is
// asked first, saying what changes and who will see it. A trip of this phone only: never.
async function sureForAll(title, change){
  const others = await othersOnTrip();
  if(others === null) return true;
  const text = [change, others.length ? t("altConfirmShared", {who: others.join(", ")}) : t("altConfirmSharedAnyone")];
  return (await ask({title, text, actions: [{id: "no", label: t("cancel")}, {id: "yes", label: t("altForAll"), kind: "primary"}]})) === "yes";
}

// Whether the trip's programme can be changed here: locked, or shared to read only, says why.
function mayChange(){
  if(!editable()) return false;
  if(!canChange()){ toast(t("altReadOnly")); return false; }
  return true;
}

// Mine, with whoever goes there too among those who show it (G2): "You and ugo".
export const youMark = (with_ = []) => `<span class="you">${S.account ? `<i aria-hidden="true">${esc(S.account.handle.slice(0, 1).toUpperCase())}</i>` : ""}${esc(!with_.length ? t("altMine") : with_.length === 1 ? t("altMineWith", {h: with_[0]}) : t("altMineWithN", {n: with_.length}))}</span>`;
// Names in a narrow place (G7): two, then "+N"; circles: three, then "+N"; all of them said.
export const whoCircles = hs => !hs.length ? "" : `<span class="who" role="img" aria-label="${esc(hs.join(", "))}">${hs.slice(0, 3).map(h => `<i>${esc(h.slice(0, 1).toUpperCase())}</i>`).join("")}${hs.length > 3 ? `<i class="more">+${hs.length - 3}</i>` : ""}</span>`;
// Who goes to each option of a group, of those who show where they go: their own, or the group's.
export function goersIn(options, groups){
  const out = new Map();
  for(const p of (S.rec && S.rec.group && S.rec.group.shown) || []){
    const o = options.find(x => x.id && p.chosen[x.id]) || groups;
    if(o) out.set(o, [...(out.get(o) || []), p.handle]);
  }
  return out;
}
export const optionLabel = s => s ? [s.title, s.time ? timeText(s.time) : ""].filter(Boolean).join(", ") : t("altNone");

// Looking, then choosing (G3, P1–P2, T8). A tap on an option's circle, or on a plan, shows
// the day with it here, nothing saved or sent; "Choose" says where it goes: a trip of mine
// only, the trip; read only or locked, only for me at once; shared, the small menu at its
// side: Only for me · For the group (who it reaches under it), a tap outside cancelling.
// The group's own again: my choice goes.
function lookAt(change){
  const {d} = hereList();
  const was = lookOf(d) || {plan: null, opt: null};
  S.look = {rec: S.rec.id, date: d.date, ...was, ...change};
  render();
}
// Where a choice goes: "all", "me", or null (cancelled, or not allowed). `anchor`: the
// "Choose" tapped, where the small menu opens; `name`: what is chosen, on top of it.
async function reachOf(anchor, name){
  if(!canChange()) return "me";
  const sid = S.rec.share && S.rec.share.id, known = sid && othersSeen.get(sid);
  const others = known && known.length ? known : await othersOnTrip();
  if(others === null) return mayChange() ? "all" : null;
  if(others.length && sid) othersSeen.set(sid, others);
  const r = await openMenu({anchor, title: name, label: t("altWhere", {s: name}),
    items: [{id: "me", label: t("altOnlyMe")}, {id: "all", label: t("altForGroup"), note: others.length ? namesShort(others) : ""}]});
  return r === "me" || r === "all" ? r : null;
}

async function chooseHere(id, anchor){
  const {ref, list} = hereList();
  const s = list.find(x => x.id === id), g = groupOf(s);
  if(!g) return;
  const options = groupsIn(list).get(g) || [], was = chosenIn(options);
  const mine = options.find(x => S.state.chosen && S.state.chosen[x.id] && x !== was) || null;
  if(s === was){ if(mine) setMine(options, null); return true; }
  if(s === mine) return true;
  const reach = await reachOf(anchor, `${g}: ${s.title}`);
  if(reach === "all"){
    setMine(options, null);
    await applyEdit(tr => ({trip: chooseOption(tr, {...ref, id})}), "altChosenMsg", {g, s: s.title}, undefined, {undo: true});
  }else if(reach === "me"){
    setMine(options, s);
    toast(t(canChange() ? "altMineMsg" : "altMineReadOnly", {g, s: s.title}), {label: t("undo"), run: () => setMine(options, mine)});
  }
  return !!reach;
}

// The plan looked at, for the day: only for me (my marks) or for everyone (the trip).
async function choosePlanHere(pid, anchor){
  const {d} = hereList();
  const p = d.plans && d.plans.find(x => x.id === pid), goes = chosenPlan(d), mine = planOf(d);
  if(!p) return false;
  const setPlan = id => { const plans = {...S.state.plans}; if(id) plans[d.date] = id; else delete plans[d.date]; S.state = {...S.state, plans}; saveState(); };
  if(p === goes){ setPlan(null); toast(t("planGoesWith", {p: p.name})); return true; }
  const reach = await reachOf(anchor, p.name);
  if(reach === "all"){
    setPlan(null);
    await applyEdit(tr => ({trip: choosePlan(tr, d.date, pid)}), "planChosenMsg", {p: p.name}, undefined, {undo: true});
  }else if(reach === "me"){
    setPlan(pid);
    toast(t("planChosenMineMsg", {p: p.name}), {label: t("undo"), run: () => { setPlan(mine === goes ? null : mine.id); render(); }});
  }
  return !!reach;
}
// "Choose" on what is looked at: done, the look ends (cancelled, it stays). `sel`: what
// was looked at, kept where it was on the screen, the focus on it.
let choosing = Promise.resolve();
function chooseLooked(fn, id, sel, anchor){
  const back = keepPlace(() => cardOf(sel), PAGE);
  choosing = choosing.then(async () => {
    try{ if(await fn(id, anchor)) S.look = null; }
    catch(e){ toast(String(e && e.message || e)); }
    render();
    back();
    if(sel) refocus(sel);
  });
}
// The page's scroll, for what keeps its place on the screen (js/ui/motion.js, keepPlace).
// Keeping a place (TM12) near the bottom: a group closing there would make the page shorter
// than the place needs, and the browser would pull it down. The page keeps the height it
// needs while this day is shown; another page or day lets it go.
let roomHeld = null;
const PAGE = {top: () => scrollTop(), to: y => {
  const max = scroller ? scroller.scrollHeight - scroller.clientHeight : document.documentElement.scrollHeight - innerHeight;
  if(y > max + 0.5){ $app.style.minHeight = Math.ceil($app.offsetHeight + y - max) + "px"; roomHeld = location.hash; }
  scrollToY(y);
}};
// The card of what `sel` finds on the page: the stop, or the day's item it is in.
const cardOf = sel => { const e = sel && $app.querySelector(sel); return e ? e.closest(".stop, .stops > li") || e : null; };

// My option of a group, or none (the group's): in my marks, never in the trip.
function setMine(options, s){
  const chosen = {...S.state.chosen};
  for(const o of options) delete chosen[o.id];
  if(s) chosen[s.id] = 1;
  S.state = {...S.state, chosen};
  saveState();
  render();
}

// "Add an alternative" to a stop: the stop form, with its day, time and kind, in its
// group (or a new one, named from the time and kind: Lunch, Dinner, Alternatives).
function addAlternativeHere(id){
  if(!mayChange()) return;
  const {here, ref, list} = hereList();
  const s = list.find(x => x.id === id);
  if(!s) return;
  const groups = groupsIn(list), g = groupOf(s);
  const group = g || groupName(s, {lunch: t("altLunch"), dinner: t("altDinner"), other: t("altOther")}, list);
  const others = g && groups.has(g) ? groups.get(g).filter(x => x !== s).map(x => x.title) : [];
  openStopEditor({...editorBase(), money: moneyOptions(), dayIndex: here.dayIndex, planId: here.planId,
    template: {time: s.time, type: s.type}, alternative: {group, fixed: groups.has(g), of: s.title, others},
    onSave: ({stop, date, plan, newDay, priv: paid, group: name}) => applyEdit(tr => {
      // Moved to another day in the form: a plain new stop there.
      const same = !newDay && date === ref.date && (plan || null) === (ref.plan || null);
      const out = same ? addAlternative(tr, {...ref, id}, stop, name) : addStop(withDay(tr, newDay), {date, plan}, stop);
      return {trip: out.trip, priv: paid ? setAtStop(privOf(), out.trip, ownerNow(), {date, stop: out.ref.id, title: stop.title}, paid, null) : undefined};
    }, "altAdded", {g: groupOf(s) || name || group, s: stop.title}, "privAdded", {form: true}).catch(err => toast(String(err.message || err)))});
}

function editStop(stopId){
  if(!editable()) return;
  const here = currentPlace();
  const d = trip().days[here.dayIndex];
  const list = d.plans ? d.plans.find(p => p.id === here.planId).stops : d.stops;
  const stop = list.find(s => s.id === stopId);
  if(!stop) return;
  const ref = {date: d.date, plan: here.planId, id: stop.id};
  // What the traveller paid there for themselves: the form shows the first one.
  const paid = atStop(privOf(), d.date, stop.id)[0] || null;
  // An option of a group: the group's name can be changed in the form, for all of them.
  const g = groupOf(stop), mates = g ? groupsIn(list).get(g) : null;
  openStopEditor({...editorBase(), money: moneyOptions(), dayIndex: here.dayIndex, planId: here.planId, stop,
    privateCost: paid && {cost: paid.cost, currency: paid.currency},
    group: mates ? {name: g, others: mates.filter(x => x !== stop).map(x => x.title)} : undefined,
    onSave: async ({stop: next, date, plan, newDay, priv: cost, group: name}) => {
      // An option of a group moved to another day or plan: only it (it leaves the group),
      // or the whole group?
      const moved = date !== ref.date || (plan || null) !== (ref.plan || null);
      const options = g && moved ? groupsIn(list).get(g) : null;
      const rename = mates && name && name !== g ? name : null;
      if(rename && !moved && list.some(x => groupOf(x) === rename)){ toast(t("groupTaken", {g: rename})); return; }
      let how = "one";
      if(options){
        how = await ask({title: t("altMoveTitle", {s: stop.title, g}), text: t("altMoveText"),
          actions: [{id: "cancel", label: t("cancel")}, {id: "one", label: t("altMoveOne")}, {id: "all", label: t("altMoveAll"), kind: "primary"}]});
        if(how !== "one" && how !== "all") return;
      }
      await applyEdit(tr => {
        if(how === "all"){
          const there = updateStop(tr, ref, next).trip;
          const grouped = moveGroup(withDay(there, newDay), ref, g, {date, plan});
          const out = rename ? renameGroup(grouped, {date, plan}, g, rename) : grouped;
          const marks = options.map(o => ({date: ref.date, plan: ref.plan, from: o.id, to: o.id, toDate: date, toPlan: plan}));
          const priv = setAtStop(followStops(privOf(), marks), out, cost ? ownerNow() : "", {date, stop: ref.id, title: next.title}, cost, paid && paid.id);
          return {trip: out, marks, priv};
        }
        const leaving = options ? leaveGroup(next) : next;
        const out = updateStop(withDay(tr, newDay), ref, leaving, {date, plan});
        const kept = options ? tidyIn(out.trip, ref) : out.trip;
        // Not moved: the name, if changed, for the whole group (moved alone, it leaves it).
        const trip1 = rename && !options ? renameGroup(kept, ref, g, rename) : kept;
        const marks = [{date: ref.date, plan: ref.plan, from: ref.id, to: out.ref.id, toDate: date, toPlan: plan}];
        const priv = setAtStop(followStops(privOf(), marks), trip1, cost ? ownerNow() : "", {date, stop: out.ref.id, title: next.title}, cost, paid && paid.id);
        return {trip: trip1, marks, priv};
      }, "stopSaved", {}, "privSaved", {form: true}).catch(err => toast(String(err.message || err)));
    },
    // What was paid there privately stays, under its own name.
    onDelete: () => applyEdit(tr => ({trip: removeStop(tr, ref), priv: unlinkStop(privOf(), ref.date, ref.id)}), "stopDeleted").catch(err => toast(String(err.message || err)))});
}

// An expense outside the stops, of the trip or private: a new one, or the one with
// this id. Changing which it is moves it from one list to the other.
function editExpense(id, isPrivate = false){
  if(!isPrivate && !editable()) return;
  const tr = trip(), list = isPrivate ? (privOf() ? privOf().expenses : []) : (tr.expenses || []);
  const x = id ? list.find(e => e.id === id) : null;
  if(id && !x) return;
  const fail = err => toast(String(err.message || err));
  const at = x && x.stop && tr.days.find(d => d.date === x.date);
  const stop = at && stopsOfDay(at).find(s => s.id === x.stop);
  openExpenseEditor({expense: x, private: isPrivate, money: moneyOptions(), tripCurrency: tr.currency || "", today: tripToday(),
    days: tr.days.map(d => d.date), stopTitle: stop ? stop.title : "",
    onSave: (e, toPrivate) => applyEdit(cur => {
      let next = cur, priv = privOf();
      const {stop, ...shared} = e;
      if(x && isPrivate === toPrivate){
        if(toPrivate) priv = updatePrivate(priv, cur, x.id, e); else next = updateExpense(cur, x.id, shared);
      }else{
        if(x){ if(isPrivate) priv = removePrivate(priv, cur, x.id); else next = removeExpense(cur, x.id); }
        if(toPrivate) priv = addPrivate(priv, next, ownerNow(), e).priv; else next = addExpense(next, shared).trip;
      }
      return {trip: next, priv};
    }, x ? "expenseSaved" : "expenseAdded", {}, x ? "privSaved" : "privAdded").catch(fail),
    onDelete: () => applyEdit(cur => isPrivate ? {trip: cur, priv: removePrivate(privOf(), cur, x.id)} : {trip: removeExpense(cur, x.id)},
      "expenseDeleted", {}, "privDeleted").catch(fail)});
}

/* ---------- the trip as a file ---------- */

function download(file){
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url; a.download = file.name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

// Chrome on Android offers the share sheet but refuses .json files in it
// (NotAllowedError: the type is not on its list). Once refused, download directly.
let shareRefused = false;

// Hands a file over: the share sheet where the phone has one and takes the file
// (WhatsApp, Drive, Files…), a download otherwise. false if the traveller closed the
// sheet or it could not be done (said already).
async function handOver(file, title){
  try{
    if(!shareRefused && navigator.canShare && navigator.canShare({files: [file]})){
      try{
        await navigator.share({files: [file], title});
      }catch(e){
        if(e && e.name === "AbortError") return false;   // the traveller closed the share sheet
        shareRefused = true;
        download(file);
      }
    }else{
      download(file);
    }
    return true;
  }catch(e){
    toast(t("fileFailed"));
    return false;
  }
}

// A trip as a file, handed over; the version marked as saved. With private expenses,
// the traveller says first whether they go in the file: kept for themselves, left out
// for someone else.
// One question when there is something to choose, a box each: the private expenses (for
// oneself, never for someone else), the versions before it that this phone has (for
// another phone or address without an account). Nothing ticked at first: only what the
// traveller ticks goes in. `history`: always with it (moving to a new address).
export async function saveFile(rec, {history: always = false} = {}){
  const older = await olderVersions(versions, rec.trip), n = rec.priv ? rec.priv.expenses.length : 0;
  const withPriv = n ? {label: t("saveWithPriv", {n}), checked: false} : null;
  const withHistory = older.length && !always ? {label: t("saveWithHistory", {n: older.length}), checked: false} : null;
  const boxes = [withPriv, withHistory].filter(Boolean);
  if(boxes.length && await ask({title: t("saveFile"), text: t("saveAsk"), check: boxes,
    actions: [{id: "cancel", label: t("cancel")}, {id: "save", label: t("save"), kind: "primary"}]}) !== "save") return;
  const priv = withPriv && withPriv.checked ? rec.priv : null;
  const history = older.length > 0 && (always || !!(withHistory && withHistory.checked));
  const file = history ? new File([historyText(rec.trip, priv, older)], historyName(rec.trip), {type: "application/json"})
    : new File([fileText(rec.trip, priv)], fileName(rec.trip), {type: "application/json"});
  if(!(await handOver(file, rec.trip.title))) return;
  const done = {...rec, exported: rec.trip.version.id, ...(priv ? {privUnsaved: false} : {})};
  await keepRecord(done);
  render();
  toast(t("fileSaved", {f: file.name}));
}

function offerSave(rec, message){
  toast(message, {label: t("saveFile"), run: () => saveFile(S.records.find(r => r.id === rec.id) || rec)});
}

async function loadDemo(){
  try{
    const r = await fetch("examples/demo-trip.json");
    if(!r.ok) throw new Error(String(r.status));
    await importText(await r.text(), "demo-trip.json", {demo: true});
  }catch(e){
    S.importError = {title: t("importFailed"), items: [String(e && e.message || e)]};
    render();
  }
}

async function removeRecord(id){
  const rec = S.records.find(r => r.id === id);
  if(!rec) return;
  // Someone else's trip, read only, can always go from this phone.
  if(isLocked(rec) && !rec.public){ toast(t("lockedNoDelete")); return; }
  const onAccount = !!(rec.share && rec.share.id && !rec.share.gone && S.account);
  let message = "removed";
  if(!onAccount){
    const answer = await ask({title: t("removeTripTitle"), text: t("removeConfirm", {t: rec.trip.title}),
      actions: [{id: "no", label: t("cancel")}, {id: "yes", label: t("remove"), kind: "danger"}]});
    if(answer !== "yes") return;
  }else{
    // On the account: from this phone only, or from the account (the owner), or out of
    // the sharing (someone it was shared with).
    const own = rec.share.role === "owner";
    const answer = await ask({title: t("removeTripTitle"), text: t(own ? "removeSyncedText" : "removeSharedText", {t: rec.trip.title}),
      actions: [{id: "no", label: t("cancel")}, {id: "here", label: t("removeHere")}, {id: "all", label: t(own ? "removeEverywhere" : "leaveShare"), kind: "danger"}]});
    if(answer !== "here" && answer !== "all") return;
    // From the account, for everyone, for good: once more, with the trip's name written.
    if(answer === "all" && own){
      const sure = await ask({title: t("removeForeverTitle"), text: t("removeForeverText", {t: rec.trip.title}),
        type: {label: t("removeForeverLabel"), expected: rec.trip.title},
        actions: [{id: "no", label: t("cancel")}, {id: "yes", label: t("removeForever"), kind: "danger", needsType: true}]});
      if(sure !== "yes") return;
    }
    if(answer === "all"){
      try{ own ? await deleteFromAccount(rec.share.id) : await leaveTrip(rec.share.id, S.account.id); }
      catch(e){ toast(e && e.status === 0 ? t("removeNeedsNet") : accountError(e)); return; }
      message = own ? "removedEverywhere" : "leftShare";
    }else{
      S.hidden.add(rec.share.id);
      await store.setKV("share:hidden", [...S.hidden]);
      message = "removedHere";
    }
  }
  await store.deleteTrip(id);
  await store.delKV("state:" + id);
  await versions.drop(id);
  S.records = S.records.filter(r => r.id !== id);
  if(S.rec && S.rec.id === id) await openRecord(S.records[S.records.length - 1] || null);
  if(!S.rec && location.hash) history.replaceState(null, "", location.pathname + location.search);
  render();
  toast(t(message));
}

/* ---------- rendering ---------- */

function renderStrip(r){
  drawMeButton(r);
  if(!trip()){ $strip.hidden = true; return; }
  $strip.hidden = false;
  const lang = getLang(), ti = todayIndex();
  // The trip is the title: a tap opens the list of trips (R12: a sign for what leads
  // elsewhere). Its dates under it.
  const tr = trip(), first = tr.days[0], last = tr.days[tr.days.length - 1];
  const title = document.getElementById("trip-title");
  title.innerHTML = `${PILE}<span class="tt2"><b>${esc(tr.title)}</b>${first ? `<small>${esc(dateRange(tr, lang))}</small>` : ""}</span>`;
  title.setAttribute("aria-label", t("tripsOf", {s: tr.title}));
  if(r.name === "trips") title.setAttribute("aria-current", "page"); else title.removeAttribute("aria-current");
  // Search, on every page of a trip (S1).
  const sb = document.getElementById("search-btn");
  sb.hidden = false;
  if(!searching()){
    sb.innerHTML = SEARCH;
    sb.setAttribute("aria-label", t("search"));
    sb.title = t("search");
    sb.setAttribute("aria-expanded", "false");
  }
  // The map opens from the day's row (TM10), on the day itself: the row of days
  // has the whole width.
  $days.setAttribute("aria-label", t("tripDays"));
  // The days as a calendar (TM10): the weekday and the calendar's day, the month written
  // where it changes; the day of the trip is in the day's row. A published page with its
  // dates hidden: the day of the trip, as before.
  const cal = !(S.rec && S.rec.public && S.rec.public.dates === "hidden");
  const month = iso => new Intl.DateTimeFormat(lang, {month: "short", timeZone: "UTC"}).format(new Date(iso + "T12:00:00Z")).replace(".", "");
  $days.innerHTML = `<a class="dchip info" href="#info"${r.name === "info" ? ' aria-current="page"' : ""}><span class="w">${esc(t("info"))}</span><span class="n">${INFO}</span></a>` + tr.days.map((d, i) => {
    const dp = dateParts(d.date, lang), cur = r.name === "day" && r.i === i;
    const m = cal && (i === 0 || d.date.slice(0, 7) !== tr.days[i - 1].date.slice(0, 7)) ? `<span class="dmonth" aria-hidden="true">${esc(month(d.date))}</span>` : "";
    return m + `<a class="dchip${i === ti ? " today" : ""}" href="#day-${i + 1}" style="--c:${cityVar(d.city)}"${cur ? ' aria-current="page"' : ""} aria-label="${esc(t("day"))} ${i + 1}, ${esc(dp.long)}${i === ti ? ", " + esc(t("today")) : ""}"><span class="w">${esc(i === ti ? t("today") : dp.dow)}</span><span class="n">${cal ? +d.date.slice(8, 10) : i + 1}</span></a>`;
  }).join("");
  const active = $days.querySelector('[aria-current="page"]');
  if(active) $days.scrollLeft = active.offsetLeft - ($days.clientWidth - active.offsetWidth) / 2;
  markStrip();
}

// The circle at the top right: who you are (your initial; a photo, one day), and the
// way to the account and the settings. On a page without the bar of days (welcome, You
// without a trip) it floats in the same place.
const PERSON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8.5" r="3.6"/><path d="M4.8 19.5c1.3-3.3 4-5 7.2-5s5.9 1.7 7.2 5"/></svg>';
function drawMeButton(r){
  const b = document.getElementById("me-btn");
  const u = hasService() && S.account;
  b.innerHTML = u ? `<span>${esc(u.handle.slice(0, 1).toUpperCase())}</span><i class="sdir" aria-hidden="true"></i>` : PERSON;
  b.classList.toggle("signed", !!u);
  // On You, the circle is the way back (no Back link: the bar is there, or nothing else is).
  const here = r.name === "me";
  b.href = here ? "#" : "#me";
  b.dataset.label = here ? t("back") : t("meTitle") + (u ? " · @" + u.handle : "");
  b.dataset.tip = here ? t("back") : t("meTitle");
  b.setAttribute("aria-label", b.dataset.label);
  b.title = b.dataset.tip;
  b.classList.toggle("on", here);
  // Without the bar it goes on the page itself, top right.
  const float = !trip();
  b.classList.toggle("float", float);
  if(float && b.parentElement !== document.body) document.body.appendChild(b);
  if(!float && b.parentElement === document.body) document.querySelector(".strip .tbar").appendChild(b);
  showSync();
}

// The bar of days: an edge once the page has scrolled under it, and a fade on each side
// of the list of days where there is more to scroll (css/app.css, .strip).
// Where the bar ends on the screen: under an iPhone's notch, the notch is above it.
export const barBottom = () => $strip.getBoundingClientRect().bottom;

function markStrip(){
  $strip.classList.toggle("scrolled", scrollTop() > 4);
  // The map stays right under the bar (M2).
  document.documentElement.style.setProperty("--strip-h", $strip.offsetHeight + "px");
  const max = $days.scrollWidth - $days.clientWidth;
  $days.classList.toggle("more-l", $days.scrollLeft > 2);
  $days.classList.toggle("more-r", $days.scrollLeft < max - 2);
}
let stripFrame = 0;
const onScroll = () => { if(!stripFrame) stripFrame = requestAnimationFrame(() => { stripFrame = 0; markStrip(); }); };
(scroller || window).addEventListener("scroll", onScroll, {passive: true});
window.addEventListener("resize", onScroll, {passive: true});
$days.addEventListener("scroll", onScroll, {passive: true});
// A finger dragging the map's drawer can end on the days: no other day for that (TM11).
$days.addEventListener("click", e => { if(moving || dragged || drag){ e.preventDefault(); e.stopPropagation(); } }, true);

export function errorBox(){
  const e = S.importError;
  if(!e) return "";
  const more = e.all && e.all.length > e.items.length ? `<li>${esc(t("moreProblems", {n: e.all.length - e.items.length}))}</li>` : "";
  return `<div class="errbox" role="alert"><b>${esc(e.title)}</b><ul>${e.items.map(x => `<li>${esc(x)}</li>`).join("")}${more}</ul>` +
    (e.all ? `<p class="aihelp">${esc(e.help || t("aiHelp"))}</p><div class="actions"><button type="button" class="btn small" data-act="copy-errors">${esc(t("copyForAi"))}</button></div>` : "") + `</div>`;
}

// How to have a trip written by an AI assistant: a short message to copy and fill in,
// then Paste a trip. On the first screen, and folded on the Trips page.
// The message points to llms.txt in the project's repository: chat assistants open
// github.com pages more readily than a small site (tools/check-llms.mjs keeps it up to
// date). For an assistant that opens no link at all, the second button copies the
// format itself (formatBrief), about forty lines.
const llmsUrl = () => REPO_URL ? `${REPO_URL}/blob/main/llms.txt` : new URL("llms.txt", document.baseURI).href;
// The request the traveller wrote in the app, as the last line; without one, the part in
// brackets to fill in, in the chat.
const tripLine = () => t("aiTripLine", {x: (S.drafts.new || "").trim() || t("aiTripPh")});
const aiMessage = () => t("aiPrompt", {url: llmsUrl()}) + "\n" + tripLine();
// The long part first, the line to fill in last: pasted in a chat, the cursor is already there.
const aiMessageFull = () => formatBrief() + "\n\n" + t("aiPromptFull") + "\n" + tripLine();

// The row that opens it (Trips, Welcome: TR5), and the sheet: a new trip, or a change to
// the one open. Two numbered actions, no paragraph of steps (R8); copying keeps the sheet
// open (the person goes to the chat and comes back); Paste closes it.
export const assistantRow = () => `<nav class="me-list" aria-label="${esc(t("aiSheetTitle"))}"><button type="button" data-act="assistant">${esc(t("planWithAi"))}</button></nav>`;
function openAssistant(){
  const canEdit = !!S.rec && !S.rec.public;
  // Both panes are in the sheet, one over the other, the other one unseen: the sheet keeps
  // the taller's height and does not jump when one changes to the other.
  const pane = (edit, key) => `<div class="ai-pane${edit ? " off" : ""}" data-pane="${edit ? "edit" : "new"}"${edit ? " inert" : ""}>` +
    (edit ? requestBox("ai-edit", key, t("aiEditLabel"), t("aiEditHint")) : requestBox("ai-new", key, t("aiTripLabel"), t("aiTripHint"))) +
    `<div class="steps2"><button type="button" class="btn primary" data-act="${edit ? "copy-edit" : "copy-prompt"}" data-stay><i>1</i>${esc(t("aiCopy"))}</button>` +
    `<p class="foot">${esc(t("aiWhere"))}</p><button type="button" class="btn" data-act="paste-any"><i>2</i>${esc(t("aiPasteAnswer"))}</button></div>` +
    `<p class="foot">${edit ? "" : `${esc(t("aiNoLinks"))} <button type="button" class="tbtn" data-act="copy-prompt-full" data-stay>${esc(t("copyPromptFull"))}</button>`}</p></div>`;
  const dlg = openSheet({title: t("aiSheetTitle"), cls: "assistant", body: (canEdit ? `<div class="seg" role="group" aria-label="${esc(t("aiSheetTitle"))}">` +
      `<button type="button" data-ai-mode="new" aria-pressed="true">${esc(t("aiModeNew"))}</button>` +
      `<button type="button" data-ai-mode="edit" aria-pressed="false">${esc(t("aiModeEdit"))}</button></div>` : "") +
    `<div class="ai-panes">${pane(false, "new")}${canEdit ? pane(true, "edit:" + S.rec.id) : ""}</div>` +
    (hasService() ? `<p class="foot">${esc(t("aiLinkChat"))}</p>` : "")});
  dlg.addEventListener("input", e => {
    if(!e.target.matches("[data-draft]")) return;
    setDraft(e.target.dataset.draft, e.target.value);
    e.target.closest(".ask-box").querySelector("[data-act='clear-draft']").hidden = !e.target.value;
  });
  dlg.addEventListener("click", e => {
    const m = e.target.closest("[data-ai-mode]");
    if(m){
      for(const b of dlg.querySelectorAll("[data-ai-mode]")) b.setAttribute("aria-pressed", String(b === m));
      for(const x of dlg.querySelectorAll("[data-pane]")){ const off = x.dataset.pane !== m.dataset.aiMode; x.classList.toggle("off", off); x.inert = off; }
      return;
    }
    const act = e.target.closest("[data-act]");
    if(!act) return;
    if(!act.hasAttribute("data-stay")) dlg.close();
    runAct(act);
  });
}

// How to have the open trip changed by an AI assistant: the message carries how to
// write changes and an outline of the trip (js/trip/changes.js), so it needs no link; the
// assistant answers with only the changes, which come back through Paste a trip as one
// new version. Few tokens either way.
// The version of the app, for an assistant that read the format guide (llms.txt) earlier
// in the chat: a newer one tells it to read the guide again. Only on a published copy.
const appVersion = () => (/^\d+\.\d+\.\d+/.exec(S.version) || [""])[0];
const versionLine = () => appVersion() ? "\n\n" + t("aiVersion", {v: appVersion(), url: llmsUrl()}) : "";
const aiEditMessage = () => changesBrief() + "\n\n" + outline(S.rec.trip, privOf(), S.state) + versionLine() + "\n\n" + t("aiEditPrompt") +
  "\n" + t("aiEditLine", {x: (S.drafts["edit:" + S.rec.id] || "").trim() || t("aiEditPh")});

// What the traveller writes for an assistant stays on the phone (a draft per new trip,
// one per trip to change), until they clear it.
let draftTimer = 0;
function setDraft(key, value){
  if(value) S.drafts[key] = value; else delete S.drafts[key];
  clearTimeout(draftTimer);
  draftTimer = setTimeout(() => store.setKV("drafts", S.drafts).catch(() => {}), 400);
}
// The box where the request is written: the hint shows while it is empty; Clear beside its
// label, only when there is something to clear.
const requestBox = (id, key, label, hint) => `<div class="field ask-box"><div class="lrow"><label for="${id}">${esc(label)}</label>` +
  `<button type="button" class="btn small" data-act="clear-draft" data-key="${esc(key)}" data-stay${S.drafts[key] ? "" : " hidden"}>${esc(t("clearDraft"))}</button></div>` +
  `<textarea id="${id}" rows="3" data-draft="${esc(key)}" placeholder="${esc(hint)}">${esc(S.drafts[key] || "")}</textarea></div>`;

// Copies a message for an assistant. Without a clipboard a short one is shown to copy
// by hand; a long one (a whole trip) cannot be, so the file is the way instead.
async function copyForAi(text, done){
  if(await copyText(text)) return toast(done);
  if(text.length > 4000) return toast(t("copyTooLong"));
  await ask({title: t("copyByHand"), text: text.split("\n").filter(Boolean), actions: [{id: "ok", label: t("close")}]});
}

// The problems of a refused file, worded for the assistant that wrote it.
function messageForAi(){
  const e = S.importError;
  return e.ai ? e.ai + versionLine() : t("aiFixPrompt") + versionLine() + "\n\n" + e.all.map(x => "- " + x).join("\n");
}

function copyErrors(){
  if(S.importError && S.importError.all) copyForAi(messageForAi(), t("copiedForAi"));
}

// A trip pasted as text, as a chat assistant gives it: no file to save on the phone.
// `any`: opened by the Paste button at the bottom, so it takes a place too (takeText
// decides what it is).
function pasteTrip(any = false){
  const d = openSheet({id: "paste-title", title: t(any ? "paste" : "pasteTrip"), form: true, body: `
    <p class="foot">${esc(t(any ? "pasteAnyHelp" : "pasteHelp"))}</p>
    <textarea id="paste-text" rows="8" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${esc(any ? t("pasteAnyPh") : '{"format": "travel-in-my-pocket/2", …}')}"></textarea>
    <p class="errbox" data-error role="alert" hidden></p>
    <div class="sheet-actions">
      <button type="button" class="btn small" data-paste>${esc(t("paste"))}</button>
      <span class="grow"></span>
      <button type="button" class="btn" data-close>${esc(t("cancel"))}</button>
      <button type="submit" class="btn primary">${esc(t(any ? "pasteGo" : "pasteLoad"))}</button>
    </div>`});
  const area = d.querySelector("#paste-text");
  d.onclick = async e => {
    if(e.target.closest("[data-paste]")){
      try{ area.value = await navigator.clipboard.readText(); }
      catch(err){ area.focus(); }
    }
  };
  d.querySelector("form").onsubmit = async e => {
    e.preventDefault();
    if(!area.value.trim()){
      const box = d.querySelector("[data-error]");
      box.textContent = t("pasteEmpty");
      box.hidden = false;
      return;
    }
    d.close();
    try{ if(any) await takeText(area.value, "pasted.json"); else await importText(jsonIn(area.value), "pasted.json"); }
    catch(err){ S.importError = {title: t("importFailed"), items: [String(err && err.message || err)]}; render(); }
  };
  // From the Paste button the next tap is Paste in the sheet: no keyboard over it.
  if(!any) area.focus();
}

// Installed, or open in a browser tab; and which phone, only to say its steps first.
const installed = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const phoneOs = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1) ? "ios"
  : /Android/.test(navigator.userAgent) ? "android" : "";
// Adding Tascavia to the Home Screen (WL5, YO3): this phone's steps; the other phone's folded.
function installSteps(){
  const os = phoneOs(), step = k => `<li>${rich(t(k))}</li>`;
  const mine = os === "ios" ? ["installIos"] : os === "android" ? ["installAndroid"] : ["installIos", "installAndroid"];
  const other = os === "ios" ? "installAndroid" : os === "android" ? "installIos" : "";
  return `<ol class="steps">${mine.map(step).join("")}${step("installOnce")}</ol>` +
    (other ? `<details class="others"><summary class="tbtn quiet">${esc(t("otherPhones"))}</summary><ol class="steps">${step(other)}</ol></details>` : "");
}

function langPicker(){
  const options = [["auto", t("langAuto")], ...Object.entries(LANGS)];
  return `<div class="seg" role="group" aria-label="${esc(t("language"))}">${options.map(([id, name]) =>
    `<button type="button" data-lang="${esc(id)}" aria-pressed="${S.langPref === id}">${esc(name)}</button>`).join("")}</div>`;
}

function themePicker(){
  const options = [["auto", t("themeAuto")], ["light", t("themeLight")], ["dark", t("themeDark")]];
  return `<div class="seg" role="group" aria-label="${esc(t("theme"))}">${options.map(([id, name]) =>
    `<button type="button" data-theme-choice="${id}" aria-pressed="${S.theme === id}">${esc(name)}</button>`).join("")}</div>`;
}

// The traveller's own currency: what costs are converted into.
function homePicker(){
  const lang = getLang();
  const common = ["EUR", "USD", "GBP", "CHF", "JPY"];
  const all = [...new Set([S.home, ...common, ...currencies()])];
  const opt = c => `<option value="${c}"${c === S.home ? " selected" : ""}>${esc(c + " · " + currencyName(c, lang))}</option>`;
  return `<div class="field">
    <select id="home-cur" aria-label="${esc(t("homeCurrency"))}">${all.map(opt).join("")}</select>
    <p class="foot">${esc(t("homeCurrencyHelp"))}</p></div>`;
}

// Welcome, for whoever comes first (WL1–WL5): your AI is your travel agent; the account in
// sight; the rest in a quiet row; the Home Screen's steps only when not installed.
// The copy left at the old address (MO1): where the app went, at the top of Trips and
// Welcome, with how to move.
const movedHost = () => new URL(MOVED_TO).host;
export const movedCard = () => !MOVED_TO ? "" : `<section class="moved" aria-labelledby="moved-h"><h2 id="moved-h">${esc(t("movedTitle", {u: movedHost()}))}</h2>
  <p>${esc(t("movedText"))}</p><div class="acts"><a class="btn primary" href="${esc(MOVED_TO)}/" target="_blank" rel="noopener">${esc(t("movedOpen", {u: movedHost()}))}</a>
  <button type="button" class="tbtn" data-act="how-to-move">${esc(t("movedHow"))}</button></div></section>`;

// How to move (MO2), as this phone is: with an account, the new app approved from here;
// each trip that is only here, saved as a file to load there.
function howToMove(){
  const u = movedHost(), lang = getLang();
  const only = S.records.filter(r => !r.public && !(r.share && r.share.id && !r.share.gone));
  const dlg = openSheet({id: "move-title", title: t("moveTitle", {u}), body: `
    ${S.account ? `<div data-move-account><h3 class="trip-group">${esc(t("moveAccount", {h: S.account.handle}))}</h3>
      <ol class="steps"><li>${esc(t("moveStep1", {u}))}</li><li>${esc(t("moveStep2"))}</li><li>${esc(t("moveStep3"))}</li></ol>
      <button type="button" class="btn primary" data-approve>${esc(t("moveApprove"))}</button></div>` : ""}
    ${only.length ? `<h3 class="trip-group">${esc(t("moveOnlyHere"))}</h3>
      ${only.map(r => `<div class="chat"><span class="who"><b>${esc(r.trip.title)}</b><small>${esc(datesOf(r, lang))}</small></span><button type="button" class="tbtn" data-save="${esc(r.id)}">${esc(t("saveHistory"))}</button></div>`).join("")}
      <p class="foot">${esc(t("moveLoadThere", {u}))}</p>` : ""}
    ${!S.account && !only.length ? `<p class="foot">${esc(t("moveNothing", {u}))}</p>` : ""}`});
  dlg.addEventListener("click", e => {
    // Approved: said here, where the person is looking, with what is left to do there.
    if(e.target.closest("[data-approve]")) return openApprove({toast, onDone(){
      const box = dlg.querySelector("[data-move-account]");
      if(box) box.outerHTML = `<div class="moved-done" role="status"><h3>${esc(t("moveDoneHead"))}</h3><p>${esc(t("moveDoneText", {u}))}</p>
        <a class="btn primary" href="${esc(MOVED_TO)}/" target="_blank" rel="noopener">${esc(t("movedOpen", {u}))}</a></div>`;
    }});
    const save = e.target.closest("[data-save]"), rec = save && S.records.find(r => r.id === save.dataset.save);
    if(rec) saveFile(rec, {history: true});
  });
}

function renderWelcome(){
  return `<section class="welcome">${movedCard()}
    <div class="brand"><img class="on-light" src="icons/logo.svg" width="198" height="56" alt="Tascavia"><img class="on-dark" src="icons/logo-dark.svg" width="198" height="56" alt="Tascavia"></div>
    <div class="say"><h1>${esc(t("welcomeHead"))}</h1><p>${esc(t("welcomeLine"))}</p></div>
    ${errorBox()}
    <button type="button" class="btn primary big" data-act="assistant">${esc(t("planWithAi"))}</button>
    ${S.account ? syncLine() : hasService() ? `<div class="two"><button type="button" class="btn" data-act="signup">${esc(t("signUp"))}</button><button type="button" class="btn" data-act="signin">${esc(t("signIn"))}</button></div>` : ""}
    <div class="already"><button type="button" class="tbtn" data-act="demo">${esc(t("seeExample"))}</button><span aria-hidden="true">·</span><button type="button" class="tbtn" data-act="pick">${esc(t("loadFile"))}</button><span aria-hidden="true">·</span><button type="button" class="tbtn" data-act="paste">${esc(t("pasteTripShort"))}</button></div>
    ${installed() ? "" : `<section class="install"><h2>${esc(t("installTitle"))}</h2>${installSteps()}</section>`}
    ${store.isPersistent() ? "" : `<p class="foot">${esc(t("storageWarn"))}</p>`}
  </section>`;
}

// The account with the sharing service, on You (and on the welcome screen, for a new
// phone, to sign in), only when this copy of the app has one (js/context/config.js). Without an
// account the app is exactly as before.
function accountSection(){
  if(!hasService()) return "";
  const u = S.account;
  if(!u) return `<section class="acct" aria-label="${esc(t("account"))}"><span class="av" aria-hidden="true">${PERSON}</span>` +
    `<span class="who"><b>${esc(t("account"))}</b><small>${esc(t("accountShort"))}</small></span>` +
    `<span class="acts"><button type="button" class="btn small" data-act="signin">${esc(t("signIn"))}</button><button type="button" class="btn small primary" data-act="signup">${esc(t("signUp"))}</button></span></section>`;
  const since = new Intl.DateTimeFormat(getLang(), {day: "numeric", month: "long", year: "numeric"}).format(new Date(u.since));
  // Your AI first, with the chats linked; the passkeys counted (AI1): asked once, again
  // after their sheets close.
  const v = S.acctValues, val = x => x ? `<span class="val">${esc(x)}</span>` : "";
  if(v === undefined){
    S.acctValues = null;
    Promise.all([linkedApps(), passkeys()]).then(([apps, keys]) => { S.acctValues = {ai: apps.map(a => a.client), keys: keys.length}; if(route().name === "me") render(); }, () => {});
  }
  // Synced, and Sync, inside the account's box: where the trips are with it.
  return `<section class="acct me" aria-label="${esc(t("account"))}"><span class="av" aria-hidden="true">${esc(u.handle.slice(0, 1).toUpperCase())}</span>` +
    `<span class="who"><b>@${esc(u.handle)}</b><small>${esc(t("accountSince", {d: since}))}</small></span>${syncLine()}</section>` +
    `<nav class="me-list" aria-label="${esc(t("account"))}">
      <button type="button" data-me="chats">${esc(t("chatsTitle"))}${val(v && v.ai.join(", "))}</button>
      <button type="button" data-me="devices">${esc(t("devicesTitle"))}${val(v && (v.keys === 1 ? t("passkeysOne") : t("passkeysMany", {n: v.keys})))}</button>
      <button type="button" data-me="export">${esc(t("exportData"))}</button>
      <button type="button" data-me="signout">${esc(t("signOut"))}</button>
      <button type="button" class="danger" data-me="delete">${esc(t("deleteAccount"))}</button>
    </nav>`;
}

// Trips with something this phone has not sent yet: a version, ticks, private expenses.
export const unsent = r => !r.public && !(r.share && r.share.gone) && (!r.share || !r.share.id
  || r.share.head !== r.trip.version.id
  // Read only, not looked at since 5.3: its changes or marks of before become a copy (RO4).
  || (r.share.role === "read" && !r.share.roKept)
  || canonical(r.priv || null) !== canonical(r.share.privBase || null)
  || !!(r.share.groupPending && ["done", "skipped"].some(k => Object.keys(r.share.groupPending[k] || {}).length)));

// When the last sync went through, in words: the time today, else the day too.
function syncedWhen(at){
  const d = new Date(at), today = new Date().toDateString() === d.toDateString();
  const time = new Intl.DateTimeFormat(getLang(), {hour: "2-digit", minute: "2-digit", hourCycle: "h23"}).format(d);
  return today ? t("syncedToday", {t: time}) : t("syncedOn", {t: new Intl.DateTimeFormat(getLang(), {day: "numeric", month: "short"}).format(d) + ", " + time});
}

// Where the trips are with the account (SY1–SY3), from the moment the app opens: syncing,
// synced (and when), waiting (offline, or changes to send), or not working. kind: busy,
// ok, wait, err, idle (not synced yet since the app opened).
function syncState(){
  if(!hasService() || !S.account) return null;
  const when = S.syncedAt ? syncedWhen(S.syncedAt) : t("syncNever"), waiting = S.records.some(unsent);
  if(S.sync === "busy"){
    const d = S.syncDir || {}, dir = d.up && d.down ? "both" : d.down ? "down" : d.up ? "up" : "";
    return {kind: "busy", dir, text: t(dir === "up" ? "syncSending" : dir === "down" ? "syncReceiving" : "syncBusy")};
  }
  if(!S.online) return {kind: "wait", text: waiting ? t("syncOfflineWaiting") : `${t("syncOffline")} · ${when}`};
  if(S.sync === "error") return {kind: "err", text: `${t("syncError")} · ${when}`};
  if(S.sync === "partial") return {kind: "err", text: t("syncPartial", {n: S.syncErrors.size})};
  // Online, a change goes within seconds (syncSoon): said as on its way.
  if(waiting) return {kind: "busy", dir: "up", text: t("syncWaiting")};
  if(S.sync === "ok") return {kind: "ok", text: when};
  return {kind: "idle", text: when};
}

// The circle at the top right says it (SY1): a sign on it, the words for screen readers
// and on a long look (title); You and Trips say it in words.
function showSync(){
  const b = document.getElementById("me-btn"), st = syncState();
  if(!b) return;
  if(st) b.dataset.sync = st.kind; else delete b.dataset.sync;
  if(st && st.dir) b.dataset.dir = st.dir; else delete b.dataset.dir;
  // On You it is the way back, and You says it in words.
  const said = st && !b.classList.contains("on") ? " · " + st.text : "";
  if(b.dataset.label) b.setAttribute("aria-label", b.dataset.label + said);
  if(b.dataset.tip) b.title = b.dataset.tip + said;
  document.querySelectorAll("[data-sync-text]").forEach(x => { x.querySelector(".stx").textContent = st ? st.text : ""; x.dataset.kind = st ? st.kind : ""; x.dataset.dir = (st && st.dir) || ""; });
  // Each trip's card on Trips: when it last agreed with the account.
  document.querySelectorAll("[data-seen]").forEach(x => { const r = S.records.find(y => y.id === x.dataset.seen); if(r){ x.textContent = seenText(r); x.hidden = !x.textContent; } });
  document.querySelectorAll('[data-act="sync"]').forEach(x => { x.disabled = S.sync === "busy"; });
}

function forgetSynced(){
  S.syncedAt = 0; S.seenAt = new Map(); S.stamps = {all: "-", trips: {}}; S.stale = new Set();
  for(const k of ["syncedAt", "seen", "stamps", "stale"]) store.delKV("share:" + k).catch(() => {});
}

// When the trips last agreed with the account, kept on the phone: at once after a sync,
// at most once a minute after a check that found nothing (a check every 20 seconds).
let seenKept = 0;
function keepSeen(now = false){
  if(!now && Date.now() - seenKept < 60000) return;
  seenKept = Date.now();
  store.setKV("share:syncedAt", S.syncedAt).catch(() => {});
  store.setKV("share:seen", Object.fromEntries(S.seenAt)).catch(() => {});
  store.setKV("share:stamps", S.stamps).catch(() => {});
  store.setKV("share:stale", [...S.stale]).catch(() => {});
}

// Has anything arrived? (SY4) Asked every 20 seconds while the app is open and in sight,
// and at once when it comes back: the stamp of all the trips; the same, a few bytes, and
// the trips agree with the account; another, the trips whose stamp moved are synced (and
// those with something to send). A trip new on the account, or gone from it: all.
const CHECK_EVERY = 20000;
let checking = false;
async function checkStamps(){
  if(!hasService() || !S.account || !S.online || syncing || checking || document.visibilityState !== "visible") return;
  checking = true;
  try{
    const known = S.stamps, st = await serviceApi().stamp(known.all);
    // The terms, once a session, as after a sync (the app may open with a check only).
    if(!termsAsked){ termsAsked = true; checkTerms(); }
    if(!st.trips){
      const now = Date.now();
      for(const r of S.records) if(r.share && r.share.id && !r.share.gone && !unsent(r) && !S.stale.has(r.share.id)) S.seenAt.set(r.id, now);
      if(S.sync !== "partial" && S.sync !== "error") { S.sync = "ok"; S.syncedAt = now; }
      keepSeen();
      showSync();
      if(S.records.some(unsent)) syncSoon(0);
      return;
    }
    S.stamps = st;
    if(known.all === "-"){ syncNow("all"); return; }
    // Fetched now: the open trip, and a trip new on the account (to show it); the others
    // wait, marked, until they are opened (SY8): the check stays light.
    const ids = Object.keys(st.trips), was = known.trips || {};
    const changed = ids.filter(id => was[id] !== st.trips[id]), open = S.rec && S.rec.share && S.rec.share.id;
    const now = new Set(changed.filter(id => id === open || !(id in was)));
    for(const id of changed) if(!now.has(id)) S.stale.add(id);
    keepSeen(true);
    if(now.size || S.records.some(unsent)) syncNow(now);
    else showSync();
  }catch(e){
    if(e && e.status === 401) { S.account = null; render(); }
  }finally{ checking = false; }
}
setInterval(checkStamps, CHECK_EVERY);

// On Trips and You, signed in: whether the trips agree with the account, and Sync now.
function syncLine(){
  const st = syncState();
  if(!st) return "";
  return `<section class="sync-line"><small role="status" data-sync-text data-kind="${esc(st.kind)}" data-dir="${esc(st.dir || "")}"><span class="sdot" aria-hidden="true"></span><span class="stx">${esc(st.text)}</span></small>` +
    `<span class="acts"><button type="button" class="btn small" data-act="sync"${S.sync === "busy" ? " disabled" : ""}>${esc(t("syncNow"))}</button>` +
    (S.hidden.size ? `<button type="button" class="btn small" data-act="unhide">${esc(t("hiddenBack", {n: S.hidden.size}))}</button>` : "") + `</span></section>`;
}

// You (YO1–YO4): the account, then this phone's settings as rows with their value (the
// open one kept across redraws), then the app, small.
const meRow = (k, label, value, body) => `<div class="srow"><button type="button" class="dhead${value ? " set" : ""}" data-me-row="${k}" aria-expanded="${S.meRow === k}" aria-controls="me-${k}"><span>${esc(label)}</span><span class="v">${esc(value || "")}</span></button>` +
  `<div class="dbody" id="me-${k}"${S.meRow === k ? "" : " hidden"}>${body}</div></div>`;
function renderMe(){
  const lang = S.langPref === "auto" ? `${t("langAuto")} · ${LANGS[getLang()]}` : LANGS[S.langPref];
  const theme = t({auto: "themeAuto", light: "themeLight", dark: "themeDark"}[S.theme] || "themeAuto");
  // No title to see: the account's box says whose it is (the title stays for screen readers).
  return `
  <h1 class="sr-only">${esc(t("meTitle"))}</h1>
  ${errorBox()}
  ${accountSection()}
  <h2 class="part">${esc(t("settings"))}</h2>
  <div class="srows">
    ${meRow("lang", t("language"), lang, langPicker())}
    ${meRow("theme", t("theme"), theme, themePicker())}
    ${meRow("home", t("homeCurrency"), S.home, homePicker())}
    ${meRow("map", t("mapProvider"), S.useGoogle ? "Google Maps" : "OpenStreetMap", mapSettings())}
    ${installed() ? "" : meRow("install", t("installTitle"), "", installSteps())}
  </div>
  <section class="sec about"><p class="foot">Tascavia${S.version ? " · " + esc(t("version", {v: S.version})) : ""}${REPO_URL ? ` · <a href="${esc(REPO_URL)}" target="_blank" rel="noopener">GitHub ↗</a>` : ""}</p>
    <p class="foot">${esc(t("wxCredit"))}</p>
    ${hasService() ? `<p class="foot"><a href="${esc(legalUrl("privacy"))}" target="_blank" rel="noopener">${esc(t("legalPrivacy"))}</a> · <a href="${esc(legalUrl("terms"))}" target="_blank" rel="noopener">${esc(t("legalTerms"))}</a></p>` : ""}
    ${store.isPersistent() ? "" : `<p class="foot">${esc(t("storageWarn"))}</p>`}
  </section>`;
}

/* ---------- sync with the sharing service ---------- */

// Trips go to the service and come from it (js/trip/sync.js): those of this phone, those of
// the same account made on another phone, those shared with this account. One sync at
// a time; one asked for meanwhile runs after it.
// What a sync goes through (SY6): "all" (the app opened, Sync now, the connection back),
// "unsent" (after a change here: only the trips with something to send), or a set of
// the service's trip ids (their stamp moved: something arrived). Asked while one runs:
// the next one goes through all that was asked.
export let syncing = null, syncAgain = null, syncTimer = 0, soonScope = null;
const joinScope = (a, b) => !a ? b : !b ? a : a === "all" || b === "all" ? "all" : a === "unsent" ? b : b === "unsent" ? a : new Set([...a, ...b]);
export const syncSoon = (ms = 1500, scope = "unsent") => { soonScope = joinScope(soonScope, scope); clearTimeout(syncTimer); syncTimer = setTimeout(() => { const sc = soonScope; soonScope = null; syncNow(sc); }, ms); };

export async function keepSynced(next, from){
  // Marked here while it synced: joined with what came, and sent at the next sync.
  if(from && S.rec && S.rec.id === next.id && S.rec.priv !== from.priv){ next = {...next, priv: mergePrivate(from.priv, S.rec.priv, next.priv)}; syncSoon(); }
  // Ticked for the group meanwhile: kept to send (sending one twice changes nothing).
  const pend = S.rec && S.rec.id === next.id && S.rec.share && S.rec.share.groupPending;
  if(from && pend && pend !== (from.share && from.share.groupPending)){ next = {...next, share: {...next.share, groupPending: pend}}; syncSoon(); }
  await store.putTrip(next);
  S.records = S.records.map(r => r.id === next.id ? next : r);
  if(S.rec && S.rec.id === next.id){ S.rec = next; S.state = marksInto(S.state, next.priv); followNewIds(); }
}

// The open trip came with its stops' ids of their own (converted on another phone, or on
// the service): ticks and skips saved under the ids of before follow (js/trip/ids.js).
function followNewIds(){
  const next = followIds(S.state, S.rec.trip);
  if(next !== S.state){ S.state = next; saveState(); }
}

export function syncNow(scope = "all"){
  if(!hasService() || !S.account || !S.online) return Promise.resolve();
  if(syncing){ syncAgain = joinScope(syncAgain, scope); return syncing; }
  S.sync = "busy";
  // Which way (SY5): up when this phone has something to send; down once the service has
  // something this phone has not, or when the stamps said so.
  const inScope = rec => scope === "all" || (scope === "unsent" ? unsent(rec) : !!(rec.share && scope.has(rec.share.id)) || unsent(rec));
  S.syncDir = {up: S.records.some(r => inScope(r) && unsent(r)), down: scope instanceof Set};
  showSync();
  syncing = (async () => {
    // What the screen shows of the trips: a new version, ticks come from another phone or
    // the group (their marks), what I may do with it (made read only or able to change it,
    // locked or unlocked) redraws it.
    const shownNow = () => canonical(S.records.map(r => [r.id, r.trip.version.id, r.share && r.share.head, r.share && r.share.role || null, !!(r.share && r.share.locked), r.priv && r.priv.marks || null, r.group || null]));
    const before = shownNow(), openWas = S.rec && S.rec.trip.version.id, openId = S.rec && S.rec.id;
    try{
      const api = serviceApi(), remote = await api.list(), arrived = new Set();
      for(const r of remote){
        if(S.hidden.has(r.id) || S.records.some(x => x.share && x.share.id === r.id)) continue;
        const trip = await api.version(r.id, r.head);
        const here = S.records.find(x => x.id === trip.id);
        // The same trip, on this phone already (from a file): linked, then joined below.
        if(here && !here.share){ await keepSynced({...here, share: {id: r.id, role: r.role}}); arrived.add(here.id); continue; }
        if(here) continue;   // another trip with the same id: it stays on the service
        await versions.put(trip);
        const rec = {id: trip.id, trip, importedAt: Date.now(), fileName: "", exported: trip.version.id, share: {id: r.id, role: r.role, head: r.head}};
        await store.putTrip(rec);
        S.records.push(rec);
        arrived.add(rec.id);
      }
      // One trip that does not go (refused, or the service failing on it) does not stop
      // the others: it says why on its card, and is tried again at the next sync.
      const errors = scope === "all" ? new Map() : new Map([...S.syncErrors].filter(([id]) => !S.records.some(r => r.id === id && inScope(r))));
      // A trip that just came from the account goes through the rest too (its group, my set).
      const todo = S.records.filter(rec => !(rec.share && rec.share.gone) && !rec.public && (inScope(rec) || arrived.has(rec.id)));
      if(todo.some(rec => { const x = remote.find(r => rec.share && r.id === rec.share.id); return x && x.head !== rec.share.head; })){ S.syncDir = {...S.syncDir, down: true}; showSync(); }
      const one = async rec => {
        const remoteOf = remote.find(r => rec.share && r.id === rec.share.id) || null;
        // Deleted from the account on another phone, or no longer shared with this
        // account: the copy here stays, on this phone only, and is not sent again.
        if(rec.share && rec.share.id && !remoteOf){ await keepSynced({...rec, share: {...rec.share, gone: true}}); return; }
        try{
          let next = rec;
          if(remoteOf && remoteOf.locked){
            // Locked by its owner: the account's version, taken if newer; nothing sent.
            // Changes made here before the lock wait, said on the card, until it is unlocked.
            if(remoteOf.head !== rec.trip.version.id){
              const x = await inspect(versions, rec.trip, await api.version(remoteOf.id, remoteOf.head));
              if(x.kind === "newer") next = {...rec, trip: await apply(versions, x, "take"), share: {...rec.share, head: remoteOf.head}};
              else if(x.kind !== "same") errors.set(rec.id, t("lockedWaiting"));
            }
          }else next = await syncTrip(versions, await keepReadOnlyChanges(rec, remoteOf, api), remoteOf, api);
          // The group first: its ticks become mine, which then go with the personal set.
          next = await syncGroup(next, remoteOf, api, S.account && S.account.handle);
          next = await syncPrivate(next, api);
          if(remoteOf && !!remoteOf.locked !== !!(next.share && next.share.locked)) next = {...next, share: {...next.share, locked: !!remoteOf.locked}};
          // Shared with someone (theirs, or mine with people in it): the group's boxes (G1).
          const shared = !!remoteOf && (remoteOf.role !== "owner" || remoteOf.visibility !== "private");
          if(remoteOf && shared !== !!(next.share && next.share.shared)) next = {...next, share: {...next.share, shared}};
          // Its page, if its owner published it: said on the card, kept for the Share sheet.
          if(remoteOf && canonical(remoteOf.publication || null) !== canonical((next.share && next.share.publication) || null)) next = {...next, share: {...next.share, publication: remoteOf.publication || null}};
          if(next !== rec) await keepSynced(next, rec);
          if(!errors.has(rec.id)) S.seenAt.set(rec.id, Date.now());
        }catch(e){
          if(!e || e.status === 0 || e.status === 401) throw e;   // offline, or signed out: all of it waits
          errors.set(rec.id, String(e.message || e).slice(0, 160));
        }
      };
      // Four at a time: a sync of many trips no longer waits for each in turn.
      for(let i = 0; i < todo.length; i += 4) await Promise.all(todo.slice(i, i + 4).map(one));
      // What the stamps are now, this phone's own changes in them: the next check finds
      // only what others send (one call, a few hundred bytes).
      try{
        const fresh = await api.stamp("-"), done = new Set(todo.map(r => r.share && r.share.id).filter(Boolean));
        for(const id of Object.keys(fresh.trips || {})) if(!done.has(id) && S.stamps.trips && S.stamps.trips[id] && S.stamps.trips[id] !== fresh.trips[id]) S.stale.add(id);
        for(const id of done) S.stale.delete(id);
        S.stamps = fresh;
      }catch(e){}
      S.syncErrors = errors;
      // A new phone: nothing open yet, the trips just arrived: one is opened, so they show.
      if(!S.rec && S.records.length) await openRecord(S.records[S.records.length - 1]);
      S.sync = errors.size ? "partial" : "ok";
      S.syncedAt = Date.now();
      keepSeen(true);
      // The open trip changed by someone else (another phone, a person, a chat): said once.
      if(S.rec && S.rec.id === openId && openWas && S.rec.trip.version.id !== openWas) toast(t("tripArrived", {t: S.rec.trip.title}));
      if(!termsAsked){ termsAsked = true; checkTerms(); }
      sayReadOnlyCopies();
    }catch(e){
      S.sync = e && e.status === 0 ? "offline" : "error";
      if(e && e.status === 401){ S.account = null; }
    }finally{
      syncing = null;
      showSync();
      const after = shownNow();
      if(after !== before || route().name === "trips" || !document.querySelector(".stop, .tripcard")) renderKeepingFocus();
      S.syncDir = null;
      if(syncAgain){ const again = syncAgain; syncAgain = null; syncSoon(500, again); }
    }
  })();
  return syncing;
}

// The account as the service has it, asked once a session, at the first sync: the terms
// it accepted (changed, or never asked: the sheet to read and accept them), then a phone
// added to it with a code. Not over another sheet: then next time.
let termsAsked = false;
async function checkTerms(){
  try{
    const user = await whoAmI();
    S.account = user;
    // Over a sheet, or a question already: asked at the next check instead (not at the
    // next start: a phone added would go unsaid for a day).
    if(document.querySelector("dialog[open]")){ termsAsked = false; return; }
    if(user.terms !== TERMS) return openTerms({onAccept: async () => { S.account = await acceptTerms(); toast(t("termsThanks")); }});
    if(user.linked) await askLinked(user.linked);
  }catch(e){ termsAsked = false; }   // offline or failing: the next check asks again
}

// A phone added to the account with a code (LK4): asked once on each of its other
// devices; not on the phone added, nor on the one that approved it.
const seenLink = linked => store.setKV("linkSeen", linked.at).catch(() => {});
async function askLinked(linked){
  if(await store.getKV("linkSeen").catch(() => null) === linked.at) return;
  await seenLink(linked);
  if(linked.by === navigator.userAgent.slice(0, 200)) return;
  const when = new Intl.DateTimeFormat(getLang(), {day: "numeric", month: "short", hour: "2-digit", minute: "2-digit"}).format(new Date(linked.at));
  const answer = await ask({title: t("linkedQ"), text: t("linkedText", {d: deviceName(linked.device) || t("deviceUnknown"), w: when, b: deviceName(linked.by) || t("deviceUnknown")}),
    actions: [{id: "remove", label: t("linkedRemove"), kind: "danger"}, {id: "mine", label: t("linkedMine"), kind: "primary"}]});
  if(answer !== "remove") return;
  try{ if(await recently(() => removePasskey(linked.passkey))) toast(t("linkedRemoved")); }
  catch(e){ toast(accountError(e)); }
}

// What the account's buttons on You lead to.
async function accountActions(what){
  if(!S.account) return;
  const again = dlg => dlg && dlg.addEventListener("close", () => { S.acctValues = undefined; if(route().name === "me") render(); });
  if(what === "devices") again(await openDevices({toast, save: handOver, handle: S.account.handle}));
  else if(what === "chats") again(await openLinkedApps(toast));
  else if(what === "export") exportMyData();
  else if(what === "signout"){ await signOut(); S.account = null; S.sync = ""; forgetSynced(); termsAsked = false; render(); toast(t("signedOut")); }
  else if(what === "delete") removeAccount();
}

// A copy of everything the service keeps about the account, as a file to keep.
async function exportMyData(){
  try{
    const data = await exportAccount();
    const day = new Date().toISOString().slice(0, 10);
    const file = new File([JSON.stringify(data, null, 2)], `tascavia-account-${S.account.handle}-${day}.json`, {type: "application/json"});
    if(await handOver(file, t("exportData"))) toast(t("exportDone"));
  }catch(e){ toast(accountError(e)); }
}

// The account deleted for good: the handle written again, then a passkey of it used now.
// The trips on this phone stay, as this phone's only.
async function removeAccount(){
  const handle = S.account.handle;
  const sure = await ask({title: t("deleteAccountTitle"), text: t("deleteAccountText"), type: {label: t("deleteAccountLabel"), expected: handle},
    actions: [{id: "no", label: t("cancel")}, {id: "yes", label: t("deleteAccount"), kind: "danger", needsType: true}]});
  if(sure !== "yes") return;
  try{ if(!(await deleteAccount(handle))) return; }
  catch(e){ toast(accountError(e)); return; }
  for(const rec of S.records.filter(r => r.share)){ const {share, ...rest} = rec; await keepSynced(rest); }
  S.account = null; S.sync = ""; S.syncErrors = new Map(); S.hidden.clear(); forgetSynced();
  await store.delKV("share:hidden").catch(() => {});
  render();
  toast(t("accountDeleted"));
}

// A trip no longer on the account (deleted on another phone, no longer shared): on
// request it goes on the account again, as the owner's, at the next sync.
async function putBackOnAccount(id){
  const rec = S.records.find(r => r.id === id);
  if(!rec || !rec.share || !rec.share.gone) return;
  const {share, ...rest} = rec;
  await keepSynced(rest);
  render();
  await syncNow();
  toast(t(S.syncErrors.has(id) ? "syncPartial" : "putBack", {n: S.syncErrors.size}));
}

// Signed in on this phone, however: the account shown, said, and synced.
function signedInAs(user, said){
  S.account = user;
  render();
  toast(said);
  syncNow();
}

// No passkey of the account on this phone (or the prompt closed): the other ways in (LK5).
export async function accountSignIn(){
  try{
    const user = await signIn();
    if(user) return signedInAs(user, t("welcomeBack", {h: user.handle}));
    openSignInHere({onLink: accountLink, onRetry: accountSignIn, onRecover: accountRecover});
  }catch(e){ toast(accountError(e)); }
}

// This phone added from one already signed in, with a code (LK1-LK3). Not asked about itself.
function accountLink(){
  openLinkPhone({onDone: user => { if(user.linked) seenLink(user.linked); signedInAs(user, t("linkedWelcome", {h: user.handle})); }});
}

// Every passkey lost: a recovery code and a new passkey on this phone. Resolves when the
// form is closed, signed in or not.
export function accountRecover(){
  return new Promise(done => openRecover({onClose: done, onDone: user => signedInAs(user, t("recoveredDone", {h: user.handle}))}));
}

/* ---------- a published trip, from its page ---------- */

export function render(){
  // A finger dragging the map's drawer: the page is drawn again once it lets go (the
  // element it touched must stay, TM10); the drawer moving: once it is still.
  if(drawerHolds()) return;
  if(roomHeld !== null && roomHeld !== location.hash){ $app.style.minHeight = ""; roomHeld = null; }
  const r = route();
  renderStrip(r);
  // While the page is rebuilt the interactive map is out of it, and the page is shorter
  // by its height: a browser that lays the page out in that moment pulls the scroll up
  // (a tap on ⋯ or Edit under an open map jumped by the map's height). The page keeps
  // its height until the map is back.
  const y = scrollTop();
  $app.style.minHeight = $app.offsetHeight + "px";
  if(live) live.handle.el.remove(); // keep the map alive while the page is rebuilt
  let wanted = null, bar = "";
  if(r.name === "welcome") $app.innerHTML = renderWelcome();
  else if(r.name === "me") draw($app, renderMe());   // the UI framework's drawing (layer 4)
  else if(r.name === "trips") $app.innerHTML = renderTrips();
  else if(r.name === "info") $app.innerHTML = renderInfo();
  else { const out = renderDay(r.i); $app.innerHTML = out.html; wanted = out.wanted; bar = out.bar; }
  $next.innerHTML = bar;
  watchNext();
  syncLive(wanted);
  markTail();
  markPlans(true);
  fitHeadline();
  $app.style.minHeight = "";
  if(scrollTop() !== y) scrollToY(y);
  askRates();
}

// The page drawn again by itself (rates arrived): what had the focus keeps it.
export function renderKeepingFocus(){
  const a = document.activeElement;
  let sel = null;
  if(a && a !== document.body && $app.contains(a)){
    if(a.id) sel = "#" + CSS.escape(a.id);
    else{
      const attr = a.getAttributeNames().find(n => n.startsWith("data-"));
      if(attr) sel = `[${attr}="${CSS.escape(a.getAttribute(attr))}"]`;
    }
  }
  // Typing in a box: the caret stays where it was.
  const caret = a && typeof a.selectionStart === "number" ? [a.selectionStart, a.selectionEnd] : null;
  render();
  if(sel) refocus(sel);
  const b = sel && document.querySelector(sel);
  if(b && caret && typeof b.setSelectionRange === "function") try{ b.setSelectionRange(caret[0], caret[1]); }catch(e){}
}

/* ---------- events ---------- */

// What changes a trip or marks it, of the taps on a day: none on a trip shared read only.
const CHANGES_IT = "[data-tick],[data-add-stop],[data-add-paste],[data-expense-add],[data-expense],[data-private-expense],[data-look-choose],[data-plan-choose],[data-find-pos],[data-draft]";

export function refocus(selector){
  const el = document.querySelector(selector);
  if(el) el.focus({preventScroll: true});
}

$app.addEventListener("input", e => {
  if(e.target.matches && e.target.matches("[data-trips-search]")){ S.tripSearch = e.target.value; renderKeepingFocus(); return; }
  const box = e.target.closest && e.target.closest("[data-draft]");
  if(!box) return;
  setDraft(box.dataset.draft, box.value);
});
// Folded sections the traveller opened stay open when the page is drawn again.
$app.addEventListener("toggle", e => {
  const d = e.target;
  if(!d.dataset || !d.dataset.keep) return;
  if(d.open) S.openDetails.add(d.dataset.keep); else S.openDetails.delete(d.dataset.keep);
}, true);

$app.addEventListener("click", e => {
  // Read only (RO1): nothing that would change it, or tick it; said, with a copy to make.
  if(readOnly() && e.target.closest(CHANGES_IT)){ editable(); return; }
  // On the map, a stop's number shows its pin (M3).
  const num = S.ui.mapSize > 0 && live && e.target.closest(".stops .nb[data-pin]");
  if(num){ live.handle.focus(+num.dataset.pin); pickStop(+num.dataset.pin); return; }
  const group = e.target.closest("[data-group]");
  if(group){
    const k = group.dataset.group;
    // Closed while one of its options is looked at: back to the one chosen.
    const looked = S.look && S.look.opt && group.closest(".group.open");
    if(looked) S.look = {...S.look, opt: null};
    if(S.openGroups.has(k)) S.openGroups.delete(k); else if(!looked) S.openGroups.add(k);
    // Opened and closed in place, in one motion (TM6). The group keeps its top on the
    // screen, also when closing it moves it in the day (an option looked at, at another
    // time, had it at that option's place): the page scrolls by as much (TM12).
    const card = () => { const b = $app.querySelector(`[data-group="${CSS.escape(k)}"]`); return b && b.closest(".stops > li"); };
    const was = card(), h0 = was ? was.offsetHeight : 0, back = keepPlace(card, PAGE);
    render();
    back();
    refocus(`[data-group="${CSS.escape(k)}"]`);
    if(h0) fold(card(), h0);
    return;
  }
  const choose = e.target.closest("[data-choose]");
  if(choose){ const sel = `[data-choose="${CSS.escape(choose.dataset.choose)}"]`, back = keepPlace(() => cardOf(sel), PAGE); lookAt({opt: choose.dataset.choose}); back(); refocus(sel); return; }
  const lookChoose = e.target.closest("[data-look-choose]");
  if(lookChoose){ const id = lookChoose.dataset.lookChoose; chooseLooked(chooseHere, id, `[data-choose="${CSS.escape(id)}"]`, lookChoose); return; }
  const planAll = e.target.closest("[data-plan-choose]");
  if(planAll){ chooseLooked(choosePlanHere, planAll.dataset.planChoose, null, planAll); return; }
  const tick = e.target.closest("[data-tick]");
  if(tick){
    const id = tick.dataset.tick;
    // Ticked, on a trip shared with others where I may change it: its small menu (T3).
    if(isDone(S.state, id) && groupMarks()){ tickMenuAt(tick, id); return; }
    S.state = setDone(S.state, id, !isDone(S.state, id));
    saveState();
    render();
    refocus(`[data-tick="${CSS.escape(id)}"]`);
    // Ticked: the whole circle pops and a ring goes out of it (TM7).
    const now = S.state.done[id] && ms("enter") && $app.querySelector(`[data-tick="${CSS.escape(id)}"]`);
    if(now){
      now.animate([{transform: "scale(.7)"}, {transform: "scale(1.18)", offset: .55}, {transform: "scale(1)"}], {duration: ms("enter"), easing: EASE});
      now.classList.add("ring");
      setTimeout(() => now.classList.remove("ring"), ms("enter"));
    }
    return;
  }
  const rate = e.target.closest("[data-cost-rate]");
  if(rate){
    const id = rate.dataset.costRate;
    if(S.openCosts.has(id)) S.openCosts.delete(id); else S.openCosts.add(id);
    // Opened and closed in place, in one motion (TM6).
    const line = () => $app.querySelector(`[data-cost-rate="${CSS.escape(id)}"]`).closest(".costrow"), h0 = line().offsetHeight;
    render();
    refocus(`[data-cost-rate="${CSS.escape(id)}"]`);
    fold(line(), h0);
    return;
  }
  const tap = e.target.closest("[data-open]");
  if(tap){ toggleStop(tap.dataset.open); return; }
  // Adding: a new stop, or what a chat wrote (the last row of a day, R3).
  if(e.target.closest("[data-add-stop]")){ newStop(); return; }
  if(e.target.closest("[data-add-paste]")){ pasteAnything(); return; }
  // A tap anywhere on a stop's card opens or closes it, like its name (R1), but not on
  // a link, a button or what the opened card shows.
  const card = !e.target.closest("a, button, input, select, label, .xpand, .opts") && e.target.closest(".stop");
  if(card){ const b = card.querySelector("[data-open]"); if(b && getSelection().isCollapsed) toggleStop(b.dataset.open); return; }
  for(const [attr, field] of [["data-cost-view", "costView"], ["data-cost-cur", "costCur"]]){
    const b = e.target.closest(`[${attr}]`);
    if(!b) continue;
    S.ui[field] = b.getAttribute(attr);
    saveUi();
    render();
    refocus(`[${attr}="${CSS.escape(b.getAttribute(attr))}"]`);
    return;
  }
  if(e.target.closest("[data-expense-add]")){ editExpense(null); return; }
  const expense = e.target.closest("[data-expense]");
  if(expense){ editExpense(expense.dataset.expense); return; }
  const own = e.target.closest("[data-private-expense]");
  if(own){ editExpense(own.dataset.privateExpense, true); return; }
  const stopMore = e.target.closest("[data-stop-more]");
  if(stopMore){ stopMenu(stopMore); return; }
  const dayMore = e.target.closest("[data-day-more]");
  if(dayMore){ dayMenu(dayMore); return; }
  const meRowBtn = e.target.closest("[data-me-row]");
  if(meRowBtn){
    // Opened and closed in place, in one motion (TM6).
    const k = meRowBtn.dataset.meRow, rows = () => $app.querySelector(`[data-me-row="${k}"]`).closest(".srows"), h0 = rows().offsetHeight;
    S.meRow = S.meRow === k ? null : k;
    render();
    refocus(`[data-me-row="${k}"]`);
    fold(rows(), h0);
    return;
  }
  const themeBtn = e.target.closest("[data-theme-choice]");
  if(themeBtn){
    setTheme(themeBtn.dataset.themeChoice);
    render();
    refocus(`[data-theme-choice="${themeBtn.dataset.themeChoice}"]`);
    return;
  }
  const provider = e.target.closest("[data-provider]");
  if(provider){
    S.useGoogle = provider.dataset.provider === "google";
    store.setKV("useGoogle", S.useGoogle).catch(() => {}).then(() => {
      if(applyMapSettings()) return;
      render();
      refocus(`[data-provider="${provider.dataset.provider}"]`);
    });
    return;
  }
  const langBtn = e.target.closest("[data-lang]");
  if(langBtn){
    S.langPref = langBtn.dataset.lang;
    (S.langPref === "auto" ? store.delKV("lang") : store.setKV("lang", S.langPref)).catch(() => {});
    applyLang();
    if(applyMapSettings()) return;
    render();
    refocus(`[data-lang="${CSS.escape(S.langPref)}"]`);
    return;
  }
  if(e.target.closest("[data-notes]")){
    S.state.notesOpen = !S.state.notesOpen;
    if(!S.state.notesOpen) delete S.state.notesOpen;
    saveState();
    // Opened and closed in place, in one motion (TM6).
    const h0 = $app.querySelector(".dayline").offsetHeight;
    render();
    refocus("[data-notes]");
    fold($app.querySelector(".dayline"), h0);
    return;
  }
  const findPos = e.target.closest("[data-find-pos]");
  if(findPos){ findPositions(findPos.dataset.findPos || null); return; }
  if(e.target.closest("[data-map]")){
    // A tap opens, and always closes (TM10); a drag was handled as it went.
    if(!dragged) setMapSize(S.ui.mapSize ? 0 : 1);
    return;
  }
  // The lines between the stops on both maps: shown or hidden, remembered.
  if(e.target.closest("[data-route]")){
    S.ui.route = !S.ui.route;
    saveUi();
    render();
    refocus("[data-route]");
    return;
  }
  const view = e.target.closest("[data-view]");
  if(view){
    S.ui.mapView = view.dataset.view;
    saveUi();
    render();
    refocus(`[data-view="${view.dataset.view}"]`);
    return;
  }
  const fit = e.target.closest("[data-fit]");
  if(fit){ if(live) live.handle.fit(fit.dataset.fit === "" ? null : +fit.dataset.fit); return; }
  if(e.target.closest("[data-locate]")){ if(live) live.handle.locate(); return; }
  const plan = e.target.closest("[data-plan]");
  if(plan){
    const r = route();
    if(r.name !== "day") return;
    const mine = planOf(trip().days[r.i]);
    lookAt({plan: plan.dataset.plan === mine.id ? null : plan.dataset.plan, opt: null});
    refocus(`[data-plan="${CSS.escape(plan.dataset.plan)}"]`);
    return;
  }
  const meBtn = e.target.closest("#app [data-me]");
  if(meBtn){
    // A sheet opens once its data is here: the button waits with it, tapped once.
    if(meBtn.disabled) return;
    meBtn.disabled = true;
    accountActions(meBtn.dataset.me).finally(() => { meBtn.disabled = false; });
    return;
  }
  const act = e.target.closest("[data-act]");
  if(act) runAct(act);
});

// What a [data-act] button does, on the page or in a sheet (the trip's, the assistant's).
export function runAct(act){
  const a = act.dataset.act;
  if(a === "pick"){ $file.value = ""; $file.click(); }
  else if(a === "paste") pasteTrip();
  else if(a === "paste-any") pasteAnything();
  else if(a === "assistant") openAssistant();
  else if(a === "trip-menu") tripMenu(act.dataset.id);
  else if(a === "copy-errors") copyErrors();
  else if(a === "copy-prompt") copyForAi(aiMessage(), t((S.drafts.new || "").trim() ? "copiedReady" : "copiedPrompt"));
  else if(a === "copy-prompt-full") copyForAi(aiMessageFull(), t((S.drafts.new || "").trim() ? "copiedReady" : "copiedPrompt"));
  else if(a === "copy-edit" && S.rec) copyForAi(aiEditMessage(), t((S.drafts["edit:" + S.rec.id] || "").trim() ? "copiedReady" : "copiedEdit"));
  else if(a === "clear-draft"){
    setDraft(act.dataset.key, "");
    const box = document.querySelector(`[data-draft="${CSS.escape(act.dataset.key)}"]`);
    if(box){ box.value = ""; box.focus(); }
    act.hidden = true;
  }
  else if(a === "demo") loadDemo();
  else if(a === "signup") openSignUp({onDone: user => signedInAs(user, t("welcome", {h: user.handle})), onSignIn: accountSignIn, onRecover: accountRecover});
  else if(a === "sync") syncNow();
  else if(a === "unhide"){ S.hidden.clear(); store.delKV("share:hidden").catch(() => {}); render(); syncNow(); }
  else if(a === "reup") putBackOnAccount(act.dataset.id);
  else if(a === "lock") toggleLock(act.dataset.id);
  else if(a === "make-copy"){ document.querySelectorAll("dialog.tripmenu[open]").forEach(d => d.close()); makeCopy(act.dataset.id); }
  else if(a === "base-copy"){
    const rec = S.records.find(r => r.id === act.dataset.id);
    if(rec && rec.public) useAsBase(rec.public.page, {trip: contentOf(rec.trip), by: rec.public.by, dates: rec.public.dates});
  }
  else if(a === "share-trip"){
    const rec = S.records.find(r => r.id === act.dataset.id);
    if(rec && rec.share && !act.disabled){
      act.disabled = true;
      openShareSheet({rec, toast, onPublication: async publication => {
        const now = S.records.find(r => r.id === rec.id);
        if(now && now.share){ await keepSynced({...now, share: {...now.share, publication}}); render(); }
      }}).finally(() => { act.disabled = false; });
    }
  }
  else if(a === "signin") accountSignIn();
  else if(a === "me") location.hash = "#me";
  else if(a === "remove") removeRecord(act.dataset.id);
  else if(a === "save"){ const rec = S.records.find(r => r.id === act.dataset.id); if(rec) saveFile(rec); }
  else if(a === "how-to-move") howToMove();
  else if(a === "history") showHistory(act.dataset.id);
  else if(a === "open"){
    // The trip, on today if it is under way (TR1): the open one is only shown again.
    const rec = S.records.find(r => r.id === act.dataset.id);
    const show = () => { history.replaceState(null, "", location.pathname + location.search); if(applyMapSettings()) return; render(); scrollToY(0); };
    if(rec && S.rec && S.rec.id === rec.id) show();
    else if(rec) openRecord(rec).then(show);
  }
}

// Holding a stop's number shows it on the day's map: the map opens if it is closed and
// the pin comes to the middle, with its card. Only a hold: a tap or a scroll that
// starts on the number does nothing. While the finger is down nothing on the page can
// be selected: a long press would otherwise select the words near the number, and
// leave them selected once the map is open.
let hold = null;
const $root = document.documentElement;
const clearSelection = () => { try{ const sel = getSelection(); if(sel && sel.rangeCount) sel.removeAllRanges(); }catch(e){} };
function endHold(){
  if(!hold) return;
  clearTimeout(hold.timer);
  const fired = hold.fired;
  hold = null;
  // Only the click that comes as the finger lifts is the hold's: not a later one.
  if(fired) setTimeout(() => { held = false; }, 350);
  // The phone may still select or open its menu as the finger lifts: wait a moment.
  setTimeout(() => { $root.classList.remove("holding"); if(fired) clearSelection(); }, fired ? 400 : 0);
}
$app.addEventListener("pointerdown", e => {
  // The number, or the stop's name: held, the stop on the map.
  const title = e.target.closest(".stops .tt .tap");
  const nb = e.target.closest("[data-pin]") || (title && title.closest(".stop").querySelector(".nb[data-pin]"));
  endHold();
  if(!nb || (e.pointerType === "mouse" && e.button !== 0)) return;
  $root.classList.add("holding");
  hold = {x: e.clientX, y: e.clientY, fired: false};
  hold.timer = setTimeout(() => { if(!hold) return; hold.fired = true; held = true; clearSelection(); showOnMap(+nb.dataset.pin); }, 450);
});
// The tap that ends a hold does not also open or close the stop.
let held = false;
$app.addEventListener("click", e => { if(held){ held = false; e.stopImmediatePropagation(); e.preventDefault(); } }, true);
// Safari's own pinch: the app does not zoom, the map does (it handles its touches itself).
document.addEventListener("gesturestart", e => e.preventDefault());
document.addEventListener("pointermove", e => { if(hold && !hold.fired && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 10) endHold(); });
for(const type of ["pointerup", "pointercancel"]) document.addEventListener(type, endHold);
// The phone's own menu for a long press (copy, select) would open on top of the map.
document.addEventListener("contextmenu", e => { if($root.classList.contains("holding")) e.preventDefault(); });
document.addEventListener("selectionchange", () => { if(hold && hold.fired) clearSelection(); });

function showOnMap(idx){
  try{ if(navigator.vibrate) navigator.vibrate(12); }catch(e){}
  if(!S.ui.mapSize) setMapSize(2);
  const box = document.querySelector(".mapstage");
  if(!box) return;
  pickStop(idx);
  if(live && document.getElementById("live-slot")) live.handle.focus(idx);
  // The sketch: its badge for that stop pulses.
  else box.querySelectorAll(".badge").forEach(b => {
    if(!String(b.dataset.idx || "").split(" ").includes(String(idx))) return;
    b.classList.remove("hit"); void b.getBoundingClientRect(); b.classList.add("hit");
  });
}

// A stop opened or closed (TM6): what it has to say unfolds from its title, and folds back
// before the list is drawn again.
function toggleStop(id){
  const card = () => { const b = $app.querySelector(`[data-open="${CSS.escape(id)}"]`); return b && b.closest(".stop"); };
  const was = card(), h0 = was ? was.offsetHeight : 0, d0 = was && was.querySelector(".desc");
  const ink0 = d0 ? getComputedStyle(d0).color : "";
  S.openStops.set(id, !isOpen(id));
  render();
  refocus(`[data-open="${CSS.escape(id)}"]`);
  // One motion from its height before to its height now, opened or closed (TM6): the card
  // is drawn as it ends and clipped meanwhile, so nothing comes back after it; the
  // description, at the same place in both, changes colour along.
  const c = h0 && card();
  if(!fold(c, h0) || light()) return;
  const d1 = c.querySelector(".desc");
  if(d1 && ink0) d1.animate([{color: ink0}, {color: getComputedStyle(d1).color}], {duration: ms("expand"), easing: EASE});
}

// The description is a button for the keyboard too.
$app.addEventListener("keydown", e => {
  if(e.key !== "Enter" && e.key !== " ") return;
  const tap = e.target.closest && e.target.closest("[data-open]");
  if(!tap || e.target !== tap) return;
  e.preventDefault();
  toggleStop(tap.dataset.open);
});

$app.addEventListener("submit", e => {
  const form = e.target.closest('[data-form="key"]');
  if(!form) return;
  e.preventDefault();
  S.deviceKey = form.elements.gkey.value.trim();
  (S.deviceKey ? store.setKV("googleKey", S.deviceKey) : store.delKV("googleKey")).then(() => {
    if(applyMapSettings()) return;
    render();
    toast(t("saved"));
  });
});

// What the trip cost, folded at the end of Info: open or closed, remembered; unfolded and
// folded in one motion (TM6), the page under it following.
$app.addEventListener("click", e => {
  const sum = e.target.closest && e.target.closest("[data-costs] > summary");
  if(!sum || !ms("expand")) return;
  e.preventDefault();
  const costs = () => $app.querySelector("[data-costs]"), h0 = costs().offsetHeight;
  S.ui.costsOpen = !S.ui.costsOpen;
  saveUi();
  render();
  refocus("[data-costs] > summary");
  fold(costs(), h0);
}, true);
// The other phone's steps (YO3), unfolded in one motion (TM6), their line going with it.
$app.addEventListener("click", e => {
  const sum = e.target.closest && e.target.closest(".others > summary");
  if(!sum) return;
  e.preventDefault();
  const more = sum.parentElement, h0 = more.offsetHeight;
  more.open = true;
  fold(more, h0);
});
$app.addEventListener("toggle", e => {
  if(!e.target.matches || !e.target.matches("[data-costs]") || S.ui.costsOpen === e.target.open) return;
  S.ui.costsOpen = e.target.open;
  saveUi();
  render();
}, true);

$app.addEventListener("change", e => {
  if(e.target.matches && e.target.matches("[data-trips-sort]")){ S.ui.tripSort = e.target.value; saveUi(); render(); refocus("[data-trips-sort]"); return; }
  if(e.target.id !== "home-cur") return;
  S.home = e.target.value;
  store.setKV("home", S.home).catch(() => {});
  S.openCosts.clear();
  render();
  refocus("#home-cur");
});

$file.addEventListener("change", async () => {
  const f = $file.files && $file.files[0];
  if(!f) return;
  try{
    await importText(await f.text(), f.name);
  }catch(e){
    S.importError = {title: t("importFailed"), items: [String(e && e.message || e)]};
    render();
  }
});

window.addEventListener("hashchange", () => {
  const chat = chatRequestId(location.hash);
  if(chat){ answerChatApp(chat); return; }
  const invite = inviteToken(location.hash);
  if(invite){ takeInvite(invite); return; }
  const pageLink = publicLink(location.hash);
  if(pageLink){ (pageLink.kind === "base" ? useAsBase : openPublic)(pageLink.page); return; }
  closeSearch(false);
  S.importError = null;
  const to = route(), from = lastRoute;
  lastRoute = to;
  // What was looked at lasts while on its day (G3).
  if(S.look && !(to.name === "day" && trip() && trip().days[to.i] && trip().days[to.i].date === S.look.date)) S.look = null;
  render();
  if(!reveal() && !goToNow()) scrollToY(0);
  // The phone's own back gesture already showed the page coming (Chrome, Safari): not twice.
  if(!uaSlid) slideIn(from, to);
  uaSlid = false;
});
let uaSlid = false;
addEventListener("popstate", e => { uaSlid = !!e.hasUAVisualTransition; });
// Where the pages are (TM8): Trips above the days, Info at their left, You at their right,
// the days in a row. Going there, the page comes from that side (the next day from the
// right, the one before from the left); back to a day, from the other one. The page never
// gets wider meanwhile (#app clips it, overflow-x).
let lastRoute = null;
const PLACES = {trips: [0, -1], info: [-1, 0], me: [1, 0]};
function slideIn(from, to){
  if(!from || !ms("enter")) return;
  const there = PLACES[to.name], back = PLACES[from.name];
  const [x, y] = from.name === "day" && to.name === "day" ? [Math.sign(to.i - from.i), 0]
    : from.name === to.name ? [0, 0] : there || (back ? back.map(k => -k) : [0, 0]);
  if(!x && !y) return;
  watch();
  // Light (few frames): the page only fades in, in place.
  const from_ = light() ? {opacity: 0} : {opacity: 0, transform: `translate(${x * 28}%, ${y * 40}px)`};
  for(const el of $app.children) el.animate([from_, {opacity: 1, transform: "none"}], {duration: ms(light() ? "state" : "enter"), easing: EASE});
}
// A tap outside the app's content (the strip of days, the + button) closes the menu.
// The path is the one at the time of the tap: the page may have been redrawn since.
window.addEventListener("resize", () => { markTail(); fitHeadline(); });
window.addEventListener("online", () => { S.online = true; retryRates(); render(); setTimeout(checkStamps, 200); });
// Back in the app after a while, on the day itself: the list goes to now again (R14).
let hiddenAt = 0;
document.addEventListener("visibilitychange", () => {
  if(document.visibilityState === "hidden"){ hiddenAt = Date.now(); return; }
  checkStamps();
  if(hiddenAt && Date.now() - hiddenAt > 5 * 60000){ render(); goToNow(); }
});
window.addEventListener("offline", () => { S.online = false; render(); });

/* ---------- offline support ---------- */

function setupServiceWorker(){
  if(!("serviceWorker" in navigator)) return;
  const hadController = !!navigator.serviceWorker.controller;
  const offer = sw => toast(t("updateReady"), {label: t("reload"), run: () => sw.postMessage("skip-waiting")});
  navigator.serviceWorker.register("sw.js").then(reg => {
    if(reg.waiting && hadController) offer(reg.waiting);
    reg.addEventListener("updatefound", () => {
      const sw = reg.installing;
      if(sw) sw.addEventListener("statechange", () => { if(sw.state === "installed" && hadController) offer(sw); });
    });
    if(!hadController) navigator.serviceWorker.ready.then(() => toast(t("offlineReady")));
    // The browser looks for a new version when the app opens. An app left open in the
    // background is checked again when it comes back, and once an hour while open.
    const check = () => { reg.update().catch(() => {}); };
    document.addEventListener("visibilitychange", () => { if(document.visibilityState === "visible") check(); });
    setInterval(check, 60 * 60 * 1000);
  }).catch(() => {});
  let reloading = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if(reloading || !hadController) return;
    reloading = true;
    location.reload();
  });
}

async function readVersion(){
  try{
    const keys = await caches.keys();
    const k = keys.filter(x => x.startsWith("timp-shell-")).sort().pop();
    if(k) S.version = k.slice("timp-shell-".length);
  }catch(e){}
}

// Android: what is shared to the app (share_target in manifest.webmanifest) is kept by
// the service worker and the app opens with ?shared=1; older installs still send it as
// ?title=…&text=…&url=…. An AI assistant's answer or a .json file with a trip or a list
// of changes is loaded as if pasted; a place shared from Google Maps opens the stop
// form, filled in.
async function takeSharedPlace(){
  const q = new URLSearchParams(location.search);
  let parts = ["title", "text", "url"].map(k => q.get(k)).filter(Boolean);
  if(q.get("shared") === "1"){
    try{
      const box = await caches.open("timp-share");
      const res = await box.match("shared");
      await box.delete("shared");
      const got = res ? await res.json() : {};
      parts = [got.title, got.text, got.url, got.file].filter(x => typeof x === "string" && x.trim());
    }catch(e){ parts = []; }
  }
  if(!parts.length && q.get("shared") !== "1") return;
  history.replaceState(null, "", location.pathname + location.hash);
  if(!parts.length) return;
  takeText(parts.join("\n"), "shared.json");
}

// What was shared or pasted, wherever it came from: JSON (a trip, or an assistant's
// changes, even with text around it) is loaded; anything else is a place, and opens
// the stop form filled in. The share menu on Android and the Paste button everywhere
// end here, so they behave the same.
async function takeText(text, name){
  const json = jsonIn(text);
  if(json.startsWith("{")){ await importText(json, name); return; }
  if(!trip()){ toast(t("shareNeedsTrip")); return; }
  // The Maps app often repeats the link inside the text: keep each piece once.
  newStop([...new Set(String(text).split("\n").map(s => s.trim()).filter(Boolean))].join("\n"));
}

// The Paste button: the sheet first, then Paste in it reads what was copied into the
// field, where the traveller sees it before going on. The phone asks for permission
// (or shows its own Paste bubble) only then, on a tap meant for it.
function pasteAnything(){
  pasteTrip(true);
}

/* ---------- start ---------- */

export async function start(){
  versions = versionStore(await store.backend(), {upgrade});
  // 2.0 and 2.1 kept each version as a full copy: move them into pieces, once.
  const legacy = await store.legacyVersions();
  if(legacy.length){
    for(const trip of legacy) await versions.put(trip);
    await store.clearLegacyVersions();
  }
  const [records, activeId, ui, key, lang, useGoogle, home, owner] = await Promise.all([store.listTrips(), store.getKV("active"), store.getKV("ui"), store.getKV("googleKey"), store.getKV("lang"), store.getKV("useGoogle"), store.getKV("home"), store.getKV("owner")]);
  if(typeof home === "string" && /^[A-Z]{3}$/.test(home)) S.home = home;
  if(typeof owner === "string") S.owner = owner;
  if(hasService()){
    S.account = ((await shareSession()) || {}).user || null;
    const hidden = await store.getKV("share:hidden");
    if(Array.isArray(hidden)) S.hidden = new Set(hidden);
    const at = await store.getKV("share:syncedAt"), seen = await store.getKV("share:seen"), st = await store.getKV("share:stamps"), stale = await store.getKV("share:stale");
    if(st && typeof st.all === "string" && st.trips && typeof st.trips === "object") S.stamps = st;
    if(Array.isArray(stale)) S.stale = new Set(stale);
    if(typeof at === "number") S.syncedAt = at;
    if(seen && typeof seen === "object") S.seenAt = new Map(Object.entries(seen).filter(([, v]) => typeof v === "number"));
  }
  {
    const drafts = await store.getKV("drafts");
    if(drafts && typeof drafts === "object") S.drafts = drafts;
  }
  if(useGoogle === false) S.useGoogle = false;
  if(typeof lang === "string" && LANGS[lang]) S.langPref = lang;
  S.records = (records || []).sort((a, b) => a.importedAt - b.importedAt);
  // Trips saved before versions existed, in format 1, or with stop ids of before: ids
  // of their own, a version, format 2. A converted trip is a new version made from the
  // old one, the same one every phone makes; ticks and the private expenses paid at a
  // stop follow. A trip on the account is converted by the sharing service, once for
  // everyone, and comes back newer: they follow then (followNewIds). Unless this phone
  // has changes not sent yet, made by the app of before (the service refuses ids of
  // before on a converted trip): converted here, so they can go; a join the app of before
  // made with the converted trip, made again first (rejoin).
  for(const rec of S.records){
    if(rec.public) continue;
    const onAccount = !!(rec.share && rec.share.id && !rec.share.gone);
    const unsent = onAccount && rec.share.head !== (rec.trip.version && rec.trip.version.id);
    const start = unsent && rec.trip.version ? await rejoin(versions, rec.trip) : rec.trip;
    const old = !start.version || start.format !== FORMAT || (needsStopIds(start) && (!onAccount || unsent));
    const {trip: ready, renamed} = old ? await prepare(start) : {trip: start, renamed: []};
    const saved = await store.getKV("state:" + rec.id);
    if(saved && typeof saved === "object"){
      const state = followIds(moveMarks({done: {}, skipped: {}, plans: {}, ...saved}, renamed), ready);
      if(canonical(state) !== canonical({done: {}, skipped: {}, plans: {}, ...saved})) await store.setKV("state:" + rec.id, state);
    }
    const priv = rec.priv ? followIdsPrivate(followStops(rec.priv, renamed), ready) : rec.priv;
    if(!old && priv === rec.priv && start === rec.trip) continue;
    Object.assign(rec, {trip: ready, priv, ...(old || start !== rec.trip ? {exported: ready.version.id} : {})});
    await store.putTrip(rec);
    await versions.put(ready);
  }
  if(ui && typeof ui === "object") S.ui = {mapOpen: !!ui.mapOpen, mapSize: [0, 1, 2, 3].includes(ui.mapSize) ? ui.mapSize : ui.mapOpen ? (ui.mapBig ? 3 : 2) : 0, mapView: ui.mapView === "schema" ? "schema" : "live", expandAll: !!ui.expandAll, route: ui.route !== false,
    costsOpen: !!ui.costsOpen, costView: ui.costView === "receipt" ? "receipt" : "sum", costCur: typeof ui.costCur === "string" ? ui.costCur : "", tripSort: ["date", "name", "recent"].includes(ui.tripSort) ? ui.tripSort : "date"};
  if(typeof key === "string") S.deviceKey = key;
  syncThemeColor();
  await openRecord(S.records.find(r => r.id === activeId) || S.records[S.records.length - 1] || null);
  await readVersion();
  const chat = chatRequestId(location.hash), invite = inviteToken(location.hash), pageLink = publicLink(location.hash);
  if(chat || invite || pageLink) history.replaceState(null, "", location.pathname + location.search);
  render();
  lastRoute = route();
  goToNow();
  setupServiceWorker();
  takeSharedPlace();
  if(chat) answerChatApp(chat);
  if(invite) takeInvite(invite);
  if(pageLink) (pageLink.kind === "base" ? useAsBase : openPublic)(pageLink.page);
  // Known stamps: only what changed for the open trip comes (SY8); a first time, everything.
  if(S.stamps.all === "-") syncNow(); else { S.sync = "busy"; showSync(); checkStamps().finally(() => { if(S.sync === "busy" && !syncing) { S.sync = "ok"; showSync(); } }); }
}

start().catch(e => {
  $app.innerHTML = `<div class="errbox" role="alert"><b>Tascavia</b><ul><li>${esc(String(e && e.message || e))}</li></ul></div>`;
});
