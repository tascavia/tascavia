import { upgrade, FORMAT } from "../trip/trip.js";
import { readVersion, setupUpdates, updateState } from "./updates.js";
import * as store from "../context/store.js";
import { t, LANGS } from "../context/i18n.js";
import { esc } from "../context/util.js";
import { loadGoogle, applyMapSettings } from "./google.js";
// The search for a position loads Google through the screens (js/trip/places/geocode.js).
useGoogleLoader(loadGoogle);
import { versionStore } from "../context/objects.js";
import { EASE, ms, light, watch, fold } from "../ui/motion.js";
import { draw } from "../ui/draw.js";
import { prepare, followIds, rejoin } from "../trip/trips.js";
import { moveMarks } from "../program/marks.js";
import { followStops, followIds as followIdsPrivate } from "../trip/private.js";
import { needsStopIds } from "../trip/ids.js";
import { useGoogleLoader } from "../trip/places/geocode.js";
import { canonical } from "../context/version.js";
import { hasService, session as shareSession, chatRequestId, inviteToken, joinCode, publicLink } from "../context/share.js";
import { closeSearch } from "./search-sheet.js";
import { askRates, retryRates } from "./costs.js";
import { infoTap, renderInfo } from "./info.js";
import { answerChatApp, openPublic, takeInvite, useAsBase } from "./arrive.js";
import { takeJoin } from "./joining.js";
import { limitsOnYou, loadShown } from "./cloud.js";
import { renderTrips } from "./trips.js";
import { $app, $file, S, scrollToY, scrollTop, render, renderKeepingFocus, refocus, versions, setVersions, onRender } from "./shell.js";
import { $next, drawerHolds, fitHeadline, goToNow, live, markPlans, markTail, renderDay, reveal, syncLive, watchNext } from "./day.js";
import { groundSoon } from "./sketch.js";
import { renderWelcome } from "./me.js";
import { checkStamps, showSync, syncNow, syncing } from "./sync.js";
import { renderMe } from "./me.js";
import { setDraft } from "./assistant.js";
import { renderStrip } from "./strip.js";
import { editable, importText, openRecord, readOnly } from "./session.js";
import { PAGE, releaseRoom, roomIsHeld } from "./day-actions.js";
import { nameOf, route, saveUi, trip } from "./shell.js";
import { toast } from "../ui/message.js";
import { dayTap, toggleStop } from "./day-taps.js";
import { meTap, syncThemeColor } from "./me.js";
import { costsTap } from "./costs.js";
import { takeSharedPlace } from "./arrive.js";
import { runAct } from "./acts.js";

// Focus rings are for the keyboard. After a tap the app often puts the focus back on
// the button it has just drawn again, or on the first button of a dialog: the browser
// then shows a ring around a button that was only touched. The page says how the last
// interaction came, and the CSS shows rings only after a key.
for(const [type, kind] of [["pointerdown", "pointer"], ["keydown", "key"]]){
  addEventListener(type, () => { if(document.documentElement.dataset.input !== kind) document.documentElement.dataset.input = kind; }, true);
}


// After the key, the language or the trip changes: if Google's script is already in
// the page with other settings, only a fresh page can apply the new ones.



/* ---------- drawing the page ---------- */

// The bar, the page, what is laid over it (the map, the line's tail): one that fails stops neither
// the others nor what comes after the drawing: at the start, updates and sync (W7).
const alone = (part, failed = () => {}) => { try{ part(); }catch(e){ console.error(e); failed(e); } };

// A page that cannot be drawn says so in its place: what was there is another page's. Of a day,
// its stops in plain words, straight from the trip: on the way they are what is needed.
function cannotDraw(r, e){
  if(live) live.handle.el.remove();
  const d = r.name === "day" ? trip().days[r.i] : null, ready = updateState().waiting;
  $app.innerHTML = `<div class="errbox" role="alert"><b>${esc(t("pageFailed"))}</b><p>${esc(t("pageFailedText"))}</p><ul><li>${esc(String(e && e.message || e))}</li></ul>` +
    `<div class="actions"><button type="button" class="btn small" data-act="${ready ? "update-now" : "update-look"}">${esc(t(ready ? "reload" : "updateLook"))}</button></div></div>` +
    (d ? (d.plans || [d]).map(p => `<h2 class="plain-t">${esc(p.name || d.title || d.city || nameOf(d.date))}</h2><ol class="plain">` + (p.stops || []).map(s =>
      `<li><b>${esc([s.time, s.title].filter(Boolean).join(" · "))}</b>${s.address ? `<small>${esc(s.address)}</small>` : ""}</li>`).join("") + `</ol>`).join("") : "");
}

function renderPage(){
  // A finger dragging the map's drawer: the page is drawn again once it lets go (the
  // element it touched must stay, TM10); the drawer moving: once it is still.
  if(drawerHolds()) return;
  releaseRoom();
  const r = route();
  alone(() => renderStrip(r));
  // While the page is rebuilt the interactive map is out of it, and the page is shorter
  // by its height: a browser that lays the page out in that moment pulls the scroll up
  // (a tap on ⋯ or Edit under an open map jumped by the map's height). The page keeps
  // its height until the map is back.
  // A place kept near the end of a short day keeps the room it was given (PAGE), also while
  // something folds.
  const y = scrollTop(), room = roomIsHeld() ? $app.style.minHeight : "";
  $app.style.minHeight = $app.offsetHeight + "px";
  // Another page is built anew: the interactive map leaves it first, kept alive. The day is
  // drawn in place (draw): the map stays in its slot (data-own).
  if(live && r.name !== "day") live.handle.el.remove();
  let wanted = null, bar = "";
  alone(() => {
    if(r.name === "welcome") $app.innerHTML = renderWelcome();
    else if(r.name === "me") draw($app, renderMe());   // the UI framework's drawing (layer 4)
    else if(r.name === "trips") $app.innerHTML = renderTrips();
    else if(r.name === "info") $app.innerHTML = renderInfo();
    else { const out = renderDay(r.i); draw($app, out.html); wanted = out.wanted; bar = out.bar; }
  }, e => cannotDraw(r, e));
  $next.innerHTML = bar;
  alone(() => { watchNext(); syncLive(wanted); groundSoon(); markTail(); markPlans(true); fitHeadline(); });
  $app.style.minHeight = room;
  if(scrollTop() !== y) roomIsHeld() ? PAGE.to(y) : scrollToY(y);
  askRates();
}

// The page drawn again by itself (rates arrived): what had the focus keeps it.
function renderKeeping(){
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
onRender(renderPage, renderKeeping);

/* ---------- events ---------- */

// What changes a trip or marks it, of the taps on a day: none on a trip shared read only.
const CHANGES_IT = "[data-tick],[data-add-stop],[data-add-plan],[data-add-paste],[data-expense-add],[data-expense],[data-private-expense],[data-look-choose],[data-plan-choose],[data-find-pos],[data-draft]";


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
  if(dayTap(e) || infoTap(e) || costsTap(e) || meTap(e)) return;
  const act = e.target.closest("[data-act]");
  if(act) runAct(act);
});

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
  const join = joinCode(location.hash);
  if(join){ takeJoin(join); return; }
  const pageLink = publicLink(location.hash);
  if(pageLink){ (pageLink.kind === "base" ? useAsBase : openPublic)(pageLink.page); return; }
  closeSearch(false);
  S.importError = null;
  const to = route(), from = lastRoute;
  lastRoute = to;
  if(to.name === "me") limitsOnYou();
  // What was looked at lasts while on its day (G3).
  if(S.look && !(to.name === "day" && trip() && trip().days[to.i] && trip().days[to.i].date === S.look.date)) S.look = null;
  // So does the stop chosen on the map (M3): its key begins with its date.
  if(S.picked && !(to.name === "day" && trip() && trip().days[to.i] && S.picked.startsWith(trip().days[to.i].date + "|"))) S.picked = "";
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
  // The day is drawn in place (the same elements): a slide still going is replaced, not added to.
  for(const el of $app.children){
    for(const a of el.getAnimations()) a.cancel();
    el.animate([from_, {opacity: 1, transform: "none"}], {duration: ms(light() ? "state" : "enter"), easing: EASE});
  }
}
// A tap outside the app's content (the strip of days, the + button) closes the menu.
// The path is the one at the time of the tap: the page may have been redrawn since.
window.addEventListener("resize", () => { markTail(); fitHeadline(); });
window.addEventListener("online", () => { S.online = true; S.noMap = false; retryRates(); render(); setTimeout(checkStamps, 200); });
// Back in the app after a while, on the day itself: the list goes to now again (R14).
let hiddenAt = 0;
document.addEventListener("visibilitychange", () => {
  if(document.visibilityState === "hidden"){ hiddenAt = Date.now(); return; }
  // Lost or found while the phone was asleep: nobody may have said so.
  if(S.online !== (navigator.onLine !== false)) window.dispatchEvent(new Event(S.online ? "offline" : "online"));
  checkStamps();
  if(hiddenAt && Date.now() - hiddenAt > 5 * 60000){ render(); goToNow(); }
});
window.addEventListener("offline", () => { S.online = false; render(); });

/* ---------- the start ---------- */

export async function start(){
  setVersions(versionStore(await store.backend(), {upgrade}));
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
    await loadShown();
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
  const chat = chatRequestId(location.hash), invite = inviteToken(location.hash), join = joinCode(location.hash), pageLink = publicLink(location.hash);
  if(chat || invite || join || pageLink) history.replaceState(null, "", location.pathname + location.search);
  render();
  lastRoute = route();
  goToNow();
  takeSharedPlace();
  if(chat) answerChatApp(chat);
  if(invite) takeInvite(invite);
  if(join) takeJoin(join);
  if(pageLink) (pageLink.kind === "base" ? useAsBase : openPublic)(pageLink.page);
  // Known stamps: only what changed for the open trip comes (SY8); a first time, everything.
  if(S.stamps.all === "-") syncNow(); else { S.sync = "busy"; showSync(); checkStamps().finally(() => { if(S.sync === "busy" && !syncing) { S.sync = "ok"; showSync(); } }); }
}

start().catch(e => {
  $app.innerHTML = `<div class="errbox" role="alert"><b>Tascavia</b><ul><li>${esc(String(e && e.message || e))}</li></ul></div>`;
}).then(setupUpdates);   // started or not: a new version may be what puts it right
