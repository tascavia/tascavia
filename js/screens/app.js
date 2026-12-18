import { upgrade, FORMAT } from "../trip/trip.js";
import * as store from "../context/store.js";
import { t, setLang, deviceLang, LANGS } from "../context/i18n.js";
import { esc, jsonIn } from "../context/util.js";
import { loadGoogle, googleNeedsReload } from "./google.js";
// The search for a position loads Google through the screens (js/trip/places/geocode.js).
useGoogleLoader(loadGoogle);
import { versionStore } from "../context/objects.js";
import { EASE, ms, light, watch, fold } from "../ui/motion.js";
import { draw } from "../ui/draw.js";
import { prepare, moveMarks, followIds, rejoin } from "../trip/trips.js";
import { followStops, followIds as followIdsPrivate } from "../trip/private.js";
import { needsStopIds } from "../trip/ids.js";
import { useGoogleLoader } from "../trip/places/geocode.js";
import { canonical, contentOf } from "../context/version.js";
import { hasService, session as shareSession, chatRequestId, inviteToken, publicLink } from "../context/share.js";
import { openShareSheet } from "./sharing.js";
import { openSignUp } from "./account.js";
import { closeSearch } from "./search-sheet.js";
import { askRates, retryRates } from "./costs.js";
import { renderInfo } from "./info.js";
import { answerChatApp, makeCopy, openPublic, takeInvite, useAsBase } from "./arrive.js";
import { renderTrips, tripMenu } from "./trips.js";
import { $app, $file, S, scrollToY, scrollTop } from "./shell.js";
import { $next, box, busy, drawerHolds, fitHeadline, goToNow, live, markPlans, markTail, renderDay, reveal, syncLive, watchNext } from "./day.js";
import { howToMove, installed, renderWelcome } from "./me.js";
import { checkStamps, keepSynced, showSync, syncNow, syncing, unsent } from "./sync.js";
import { accountActions, accountRecover, accountSignIn, putBackOnAccount, renderMe, signedInAs } from "./me.js";
import { aiEditMessage, aiMessage, aiMessageFull, copyErrors, copyForAi, openAssistant, pasteTrip, setDraft } from "./assistant.js";
import { renderStrip } from "./strip.js";
import { editable, importText, newStop, openRecord, readOnly, showHistory, toggleLock } from "./session.js";
import { editExpense, releaseRoom } from "./day-actions.js";
import { loadDemo, removeRecord, saveFile } from "./files.js";
import { googleKey, route, saveUi, trip } from "./shell.js";
import { toast } from "../ui/message.js";
import { dayTap, toggleStop } from "./day-taps.js";

// Focus rings are for the keyboard. After a tap the app often puts the focus back on
// the button it has just drawn again, or on the first button of a dialog: the browser
// then shows a ring around a button that was only touched. The page says how the last
// interaction came, and the CSS shows rings only after a key.
for(const [type, kind] of [["pointerdown", "pointer"], ["keydown", "key"]]){
  addEventListener(type, () => { if(document.documentElement.dataset.input !== kind) document.documentElement.dataset.input = kind; }, true);
}

export let versions = null;      // every version of every trip on this phone (js/context/objects.js), set at start

// After the key, the language or the trip changes: if Google's script is already in
// the page with other settings, only a fresh page can apply the new ones.
export function applyMapSettings(){
  if(googleNeedsReload(googleKey())){ location.reload(); return true; }
  return false;
}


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
export function applyLang(){
  document.documentElement.lang = setLang(S.langPref !== "auto" ? S.langPref : ((trip() && trip().lang) || deviceLang()));
}

/* ---------- loading and switching trips ---------- */

export function render(){
  // A finger dragging the map's drawer: the page is drawn again once it lets go (the
  // element it touched must stay, TM10); the drawer moving: once it is still.
  if(drawerHolds()) return;
  releaseRoom();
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
  // Each screen's taps, then the actions any page has (a [data-act] button).
  if(dayTap(e) || costsTap(e) || meTap(e)) return;
  const act = e.target.closest("[data-act]");
  if(act) runAct(act);
});

// A tap on what the trip cost (its view, its money, an expense): true when it was one.
function costsTap(e){
  for(const [attr, field] of [["data-cost-view", "costView"], ["data-cost-cur", "costCur"]]){
    const b = e.target.closest(`[${attr}]`);
    if(!b) continue;
    S.ui[field] = b.getAttribute(attr);
    saveUi();
    render();
    refocus(`[${attr}="${CSS.escape(b.getAttribute(attr))}"]`);
    return true;
  }
  if(e.target.closest("[data-expense-add]")){ editExpense(null); return true; }
  const expense = e.target.closest("[data-expense]");
  if(expense){ editExpense(expense.dataset.expense); return true; }
  const own = e.target.closest("[data-private-expense]");
  if(own){ editExpense(own.dataset.privateExpense, true); return true; }
  return false;
}

// A tap on You (a row, the theme, the map, the language, the account's actions): true when it was one.
function meTap(e){
  const meRowBtn = e.target.closest("[data-me-row]");
  if(meRowBtn){
    // Opened and closed in place, in one motion (TM6).
    const k = meRowBtn.dataset.meRow, rows = () => $app.querySelector(`[data-me-row="${k}"]`).closest(".srows"), h0 = rows().offsetHeight;
    S.meRow = S.meRow === k ? null : k;
    render();
    refocus(`[data-me-row="${k}"]`);
    fold(rows(), h0);
    return true;
  }
  const themeBtn = e.target.closest("[data-theme-choice]");
  if(themeBtn){
    setTheme(themeBtn.dataset.themeChoice);
    render();
    refocus(`[data-theme-choice="${themeBtn.dataset.themeChoice}"]`);
    return true;
  }
  const provider = e.target.closest("[data-provider]");
  if(provider){
    S.useGoogle = provider.dataset.provider === "google";
    store.setKV("useGoogle", S.useGoogle).catch(() => {}).then(() => {
      if(applyMapSettings()) return true;
      render();
      refocus(`[data-provider="${provider.dataset.provider}"]`);
    });
    return true;
  }
  const langBtn = e.target.closest("[data-lang]");
  if(langBtn){
    S.langPref = langBtn.dataset.lang;
    (S.langPref === "auto" ? store.delKV("lang") : store.setKV("lang", S.langPref)).catch(() => {});
    applyLang();
    if(applyMapSettings()) return true;
    render();
    refocus(`[data-lang="${CSS.escape(S.langPref)}"]`);
    return true;
  }
  const meBtn = e.target.closest("#app [data-me]");
  if(meBtn){
    // A sheet opens once its data is here: the button waits with it, tapped once.
    if(meBtn.disabled) return true;
    meBtn.disabled = true;
    accountActions(meBtn.dataset.me).finally(() => { meBtn.disabled = false; });
    return true;
  }
  return false;
}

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

// Safari's own pinch: the app does not zoom, the map does (it handles its touches itself).
document.addEventListener("gesturestart", e => e.preventDefault());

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
export async function takeText(text, name){
  const json = jsonIn(text);
  if(json.startsWith("{")){ await importText(json, name); return; }
  if(!trip()){ toast(t("shareNeedsTrip")); return; }
  // The Maps app often repeats the link inside the text: keep each piece once.
  newStop([...new Set(String(text).split("\n").map(s => s.trim()).filter(Boolean))].join("\n"));
}

// The Paste button: the sheet first, then Paste in it reads what was copied into the
// field, where the traveller sees it before going on. The phone asks for permission
// (or shows its own Paste bubble) only then, on a tap meant for it.
export function pasteAnything(){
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
