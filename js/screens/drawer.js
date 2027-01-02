// The map's drawer in the day (design/README.md M2–M11, TM3–TM4, TM10–TM12): the day's row, the map under it (the live one, the sketch without a
// connection) and its lip; opened, pulled and shut with a finger, a tap or a key, the stop read staying at its line; the stop chosen, in the list and on
// the map. What the day is made of is js/screens/day.js's. A screen module.

import { $app, S, googleKey, holdPage, releasePage, render, refocus, saveUi, scrollToY, scrollTop } from "./shell.js";
import { CHECK, FRAME, LOCATE, partSign } from "./icons.js";
import { EASE, ms } from "../ui/motion.js";
import { markPins, refit, sketchHTML, sketchPin } from "./sketch.js";
import { createLiveMap, mapBack } from "./livemap.js";
import { PAGE } from "./day-actions.js";
import { barBottom } from "./strip.js";
import { applyMapSettings } from "./google.js";
import { toast } from "../ui/message.js";
import { esc, hhmm } from "../context/util.js";
import { t } from "../context/i18n.js";

export let live = null;          // {key, handle} — the interactive map survives re-renders
// Live when there is a connection, the sketch when not (M6): no choice to make. A phone may say it is connected and have nothing (a hotel's
// Wi-Fi, no data abroad): the map that does not come leaves its place to the sketch too, and takes it back as soon as it can be had.
export function effectiveView(){
  return S.online && !S.noMap ? "live" : "schema";
}
let tryMap = 0;
function mapMissing(){
  if(live) live.handle.destroy();
  live = null;
  S.noMap = true;
  render();
  askForMap();
}
function askForMap(){
  clearTimeout(tryMap);
  const later = () => { tryMap = setTimeout(askForMap, 15000); };
  if(!S.noMap || !S.online) return;   // "online" brings it back by itself (js/screens/app.js)
  if(!S.ui.mapSize || document.visibilityState === "hidden") return later();
  mapBack(googleKey()).then(() => { if(S.noMap){ S.noMap = false; render(); } }, e => { if(e.message !== "webgl") later(); });   // a phone that cannot draw it keeps the sketch
}

// The day as a map (M2–M7): a stage on top of the list, which scrolls under it. The lines
// always (M4); two controls, you and the whole day (M5); a row of zones on a day with
// more than one. Without a connection the sketch, in scale, in the same drawer: the same sizes, moved the same way.
export function mapStage(zs, names, color, view, gone, paint){
  const zoneTitle = z => zs.length > 1 ? names[zs.indexOf(z)] : t("stopsOfDay");
  const chips = at => zs.length > 1 ? `<div class="zchips">${zs.map((z, i) => `<button type="button" class="zchip" data-fit="${i}"${at === undefined ? "" : ` aria-pressed="${i === at}"`}>${esc(zoneTitle(z))}</button>`).join("")}</div>` : "";
  // One of three sizes (TM3), the map inside at its own height: changing size moves a
  // box, not the map, which is resized once at the end, its top kept.
  // Never drawn while the drawer moves (render waits): at its size.
  const h = mapHeight(S.ui.mapSize), stage = (cls, inside) => `<section class="mapstage${cls}" style="--c:${color}" aria-label="${esc(t("dayMap"))}"><div class="mapbox" style="--mh:${h}px">${inside}</div>${mapLip(LIP_H)}</section>`;
  if(view === "live"){
    return stage("", `<div id="live-slot" data-own style="height:${h}px"></div>` +
      // Top left, the whole day framed again (M5); top right, my position.
      `<div class="mctl l"><button type="button" class="mbtn" data-fit="" aria-label="${esc(t("mapAll"))}" title="${esc(t("mapAll"))}">${FRAME}</button></div>` +
      `<div class="mctl" role="group" aria-label="${esc(t("mapControls"))}"><button type="button" class="mbtn" data-locate aria-label="${esc(t("mapMe"))}" title="${esc(t("mapMe"))}">${LOCATE}</button></div>` +
      chips());
  }
  return stage(" sketch", sketchHTML(zs, zoneTitle, chips, gone, paint));
}

// The day's row (TM10), fixed under the days: its hours of light; "Map" with a dash under
// it while the map is shut, "List" while it is open; what is done of the program shown. One
// dash for the drawer: the row's, moved down by the drawer's height (--dash), so that open
// it lies on the lip, and it never goes nor comes back. All of it is the map's tab (a button over the
// row): a tap opens the map, and always closes it; pulled down, it opens and follows the
// finger. A day without places: the row, no map.
const SIZES = ["mapClosed", "mapSmall", "mapHalf", "mapMost"];
export function dayRow(light, done, total, places){
  const open = places && S.ui.mapSize > 0;
  const left = `<span class="dr-t">${light ? `<span class="sun" role="img" aria-label="${esc(t("sunTimes", {r: hhmm(light.sunrise), s: hhmm(light.sunset)}))}">${partSign("midday")}${hhmm(light.sunrise)}–${hhmm(light.sunset)}</span>` : ""}</span>`;
  const mid = !places ? `<span></span>` : `<span class="dr-map" aria-hidden="true"><span data-list="${open}">${esc(t(open ? "viewList" : "viewMap"))}</span><span class="ml-bar"></span></span>`;
  const right = `<span class="dr-done"><span class="sr">${esc(t("doneCount", {a: done, b: total}))}</span><span aria-hidden="true">${CHECK}${done}/${total}</span></span>`;
  const tab = places ? `<button type="button" class="dr-tab" data-map data-size="${S.ui.mapSize}" aria-pressed="${open}" aria-label="${esc(t("mapTab", {s: t(SIZES[S.ui.mapSize])}))}"></button>` : "";
  return `<div class="dayrow${open ? " open" : ""}"${open ? ` style="--dash:${stageOf(S.ui.mapSize)}px"` : ""}>${left}${mid}${right}${tab}</div>`;
}
// The map's lip (TM11): a band under the map, never on it, the row's dash on it; dragged, the map
// follows (half, most, smaller, closed). Its touch reaches down over the list, never up over
// the map: a tap there is the list's (passed on), only a drag is the lip's.
function mapLip(h){
  const n = S.ui.mapSize;
  return `<div class="maplip" data-lip${h < LIP_H ? ` style="height:${h}px"` : ""} role="slider" tabindex="0" aria-label="${esc(t("mapSize"))}" aria-valuemin="1" aria-valuemax="3" aria-valuenow="${n}" aria-valuetext="${esc(t(SIZES[n]))}"></div>`;
}
// Three sizes, the same on every day (TM3): about a third, half and most of the screen's
// steady height (Safari's bars coming and going do not change them: 100svh, measured once
// for a width), the largest leaving a stop's row of the list in sight.
const ROW_H = 44, LIP_H = 24;
let steady = {w: 0, h: 0};
function screenH(){
  if(steady.w !== innerWidth){
    const p = document.createElement("div");
    p.style.cssText = "position:fixed;top:0;height:100svh;visibility:hidden;pointer-events:none";
    document.body.appendChild(p);
    steady = {w: innerWidth, h: p.offsetHeight || innerHeight || 700};
    p.remove();
  }
  return steady.h;
}
export function mapHeight(n){
  const h = screenH(), most = Math.max(240, Math.min(Math.round(h * .7), h - barBottom() - ROW_H - LIP_H - 120));
  return [0, Math.min(Math.round(h * .28), most - 120), Math.min(Math.round(h * .45), most - 60), most][n];
}
// The row and the lip say the size now, without drawing the page again.
function markSize(){
  const n = S.ui.mapSize, tab = $app.querySelector(".dr-tab"), lip = $app.querySelector("[data-lip]");
  if(tab){ tab.dataset.size = n; tab.setAttribute("aria-pressed", String(n > 0)); tab.setAttribute("aria-label", t("mapTab", {s: t(SIZES[n])})); }
  markLabel(n > 0);
  if(lip){ lip.setAttribute("aria-valuenow", n); lip.setAttribute("aria-valuetext", t(SIZES[n])); }
}

// The map's drawer (TM4, TM11): the map and its lip as one height, from nothing to the
// largest size, the heading and the list pushed and the stop read kept at its line. A tap,
// a key or a finger moves it the same way; the only jump allowed is the pull of the three
// sizes when the finger lets go, and that one glides too.
export function setMapSize(n, at){
  n = Math.max(0, Math.min(3, n));
  if(n === S.ui.mapSize || moving) return;
  if(!S.ui.mapSize) openDrawer(at);
  settle(n, at || (!n && chosenInSight()) || undefined);
}
// "Map" or "List" in the row: changed as the drawer starts to move, not when it ends, and
// fading in (a change of state, opacity only).
function markLabel(open){
  const el = $app.querySelector(".dayrow .dr-map > span:first-child");
  if(!el || el.dataset.list === String(open)) return;
  el.dataset.list = String(open);
  el.textContent = t(open ? "viewList" : "viewMap");
  if(ms("state")) el.animate([{opacity: 0}, {opacity: 1}], {duration: ms("state"), easing: EASE});
}
const sizeIs = n => { S.ui.mapSize = n; S.ui.mapOpen = n > 0; saveUi(); markSize(); };
const box = () => $app.querySelector(".mapstage .mapbox");
const stageOf = n => n ? mapHeight(n) + LIP_H : 0;
// The drawer at height `t`: the box above, the lip under it (the lip comes first, from 0).
// While it moves, only what shows moves (freeze, below).
let stageAt = 0;
const setStage = (t, at) => frozen ? float(t) : lay(t, at);
function lay(t, at){
  stageAt = t;
  const b = box(), l = $app.querySelector("[data-lip]"), row = $app.querySelector(".dayrow");
  keepReading(() => {
    b.style.setProperty("--mh", Math.max(0, t - LIP_H) + "px");
    // The one dash goes down with the drawer: in the row shut, on the lip open.
    if(row) row.style.setProperty("--dash", t + "px");
    if(l) l.style.height = Math.min(LIP_H, t) + "px";
    // Its shadow and edge come with it: nothing dark under the row while it is thin; the
    // map shows as it grows (a thin strip of it is only a colour, light on a dark page).
    const open = Math.min(1, t / 96), next = b.parentElement.nextElementSibling;
    b.parentElement.style.setProperty("--open", open.toFixed(2));
    if(next) next.style.setProperty("--shut", (1 - open).toFixed(2));
    b.style.setProperty("--seen", Math.max(0, Math.min(1, (t - LIP_H) / 120)).toFixed(2));
  }, at);
}
const stageH = () => { if(frozen) return stageAt; const b = box(), l = $app.querySelector("[data-lip]"); return b ? b.offsetHeight + (l ? l.offsetHeight : 0) : 0; };
// While the drawer moves (a finger, a glide), the page is laid out once, at the largest height
// the motion reaches, and at each frame what shows is moved, not laid out again: the map's box
// up with what is in it down (a window opening), the lip and all under it up, the dash down.
// Moves and a fade, drawn by the phone's graphics chip, set on the elements themselves (a
// variable on the drawer made the browser look again at all of the map at every frame); the
// drawer's top cut at the row (.frozen). Let go, the page is laid out once at the size reached,
// nothing seen moving. On a phone drawing 30 frames a second, none is missed.
let frozen = null;
function freeze(top, t, at){
  const st = $app.querySelector(".mapstage");
  if(frozen || !st) return;
  holdPage("drawer");
  lay(top, at);
  // Where what is under it would be with the drawer laid out at `k`: its room in the page (its
  // height and edge, less its margin over the row; never under nothing) and the gap after it
  // (closing as it shuts, TM11).
  const b = box(), css = getComputedStyle(st), edge = st.offsetHeight - top, gap = parseFloat(css.getPropertyValue("--sp-4")) || 12;
  const room = k => Math.max(0, k + edge + parseFloat(css.marginTop)) - gap * (1 - Math.min(1, k / 96)), under = [];
  for(let e = st.nextElementSibling; e; e = e.nextElementSibling) under.push(e);
  // Opened from a stop, what is under the drawer stays with that stop, not with the drawer.
  const line = readLine() - top, held = at && at.key ? k => heldAt(at, line + k) : null;
  frozen = {top, st, b, held, inner: [...b.children], lip: st.querySelector("[data-lip]"), bar: $app.querySelector(".dayrow .ml-bar"), under, room};
  st.classList.add("frozen");
  float(t);
}
function float(t){
  const h = frozen, d = t - h.top, y = v => `translateY(${v}px)`, under = y(h.held ? h.held(t) - h.held(h.top) : h.room(t) - h.room(h.top));
  stageAt = t;
  h.b.style.transform = h.lip.style.transform = y(d);
  for(const e of h.inner) e.style.transform = y(-d);
  for(const e of h.under) e.style.transform = under;
  // The map fades in its box, not the box: the box stays opaque over the page under it.
  const seen = Math.max(0, Math.min(1, (t - LIP_H) / 120)).toFixed(2);
  for(const e of h.inner) e.style.opacity = seen;
  h.lip.style.setProperty("--open", Math.min(1, t / 96).toFixed(2));
  if(h.bar) h.bar.style.setProperty("--dash", t + "px");
}
function land(t, at){
  const h = frozen;
  frozen = null;
  if(h){
    for(const e of [h.b, h.lip, ...h.inner, ...h.under]) e.style.transform = "";
    for(const e of h.inner) e.style.opacity = "";
    h.lip.style.removeProperty("--open");
    if(h.bar) h.bar.style.removeProperty("--dash");
    h.st.classList.remove("frozen");
  }
  lay(t, at);
}
// The map inside at `h`, its top where it was (the map keeps it, js/screens/livemap.js).
function sizeCanvas(h){
  const slot = document.getElementById("live-slot");
  if(!slot || slot.offsetHeight === h) return;
  slot.style.height = h + "px";
  if(live) live.handle.refresh();
}
// Opened: drawn with the drawer shut (nothing moves). The row's tab is the same element
// before and after: a finger on it keeps its gesture (Safari sends a finger's moves to the
// element it touched, which must stay on the page), the keyboard its focus.
function openDrawer(at){
  const tab = $app.querySelector(".dr-tab");
  if(S.noMap) askForMap();
  keepReading(() => {
    S.ui.mapSize = 1;
    render();
    const fresh = $app.querySelector(".dr-tab");
    if(tab && fresh) fresh.replaceWith(tab);
    markSize();
    // "List" comes in as the drawer starts, as "Map" does as it closes.
    const label = $app.querySelector(".dayrow .dr-map > span:first-child");
    if(label && ms("state")) label.animate([{opacity: 0}, {opacity: 1}], {duration: ms("state"), easing: EASE});
    setStage(0);
  }, at);
}
// To size `n` (0: shut), gliding from where the drawer is. The map inside is resized only
// when it must grow, before the glide, and when it shrinks, after it: never while moving.
export let moving = false;
// While the drawer moves, what is pinned to its bottom (the zones' names) is hidden: it
// would ride up and down over the map, which stays still.
const busy = on => { const b = box(); if(b) b.parentElement.classList.toggle("moving", on); };
async function settle(n, at = reading()){
  moving = true;
  busy(true);
  markLabel(n > 0);
  const slot = document.getElementById("live-slot");
  if(n && slot && slot.offsetHeight < mapHeight(n)) sizeCanvas(mapHeight(n));
  if(n) refit(n);
  const from = stageH(), to = stageOf(n);
  freeze(Math.max(from, to), from, at);
  await glide(from, to, at);
  land(to, at);
  moving = false;
  const again = releasePage("drawer");   // a page drawn again was put off while the drawer moved
  if(!n) S.picked = "";
  if(!n){ keepReading(() => { sizeIs(0); render(); }, at); PAGE.free(); refocus("[data-map]"); return; }
  sizeCanvas(mapHeight(n));
  sizeIs(n);
  busy(false);
  if(again) keepReading(render);
}
function glide(from, to, at){
  const d = Math.round((ms("enter") || 0) * Math.min(1, .45 + Math.abs(to - from) / 500));
  if(!d || from === to){ setStage(to, at); return Promise.resolve(); }
  return new Promise(done => {
    let t0 = 0;
    const step = now => {
      t0 = t0 || now;   // from the first frame: its time can be before this call's
      const k = Math.min(1, (now - t0) / d), e = 1 - Math.pow(1 - k, 3);
      setStage(Math.round(from + (to - from) * e), at);
      if(k < 1) requestAnimationFrame(step); else done();
    };
    requestAnimationFrame(step);
  });
}

// Dragged by the row (shut, it opens) or the lip: the drawer follows the finger, from shut
// to the largest; let go, the next size the finger was going to (down: the one below it,
// so a short pull opens at the first; up: the one above it, or shut).
export let drag = null, dragged = false;
document.addEventListener("pointerdown", e => {
  const el = e.target.closest && e.target.closest(".dr-tab, [data-lip]");
  if(!el || e.button > 0 || moving) return;
  drag = {el, id: e.pointerId, y: e.clientY, last: e.clientY, dir: 0, moved: false};
});
document.addEventListener("pointermove", e => {
  if(!drag || e.pointerId !== drag.id) return;
  if(Math.abs(e.clientY - drag.last) > 2){ drag.dir = Math.sign(e.clientY - drag.last); drag.last = e.clientY; }
  drag.dy = e.clientY - drag.y;
  if(!drag.moved){
    if(Math.abs(drag.dy) < 10) return;
    if(!S.ui.mapSize) openDrawer();
    drag.moved = true;
    drag.t0 = stageH(); drag.base = drag.dy; drag.at = reading();
    busy(true);
    sizeCanvas(mapHeight(3));
    freeze(stageOf(3), drag.t0, drag.at);
  }
  if(!drag.frame) drag.frame = requestAnimationFrame(() => {
    if(!drag) return;
    drag.frame = 0;
    setStage(Math.max(0, Math.min(stageOf(3), drag.t0 + drag.dy - drag.base)), drag.at);
  });
});
function letGo(e){
  if(!drag || e.pointerId !== drag.id) return;
  const d = drag; drag = null;
  if(d.frame) cancelAnimationFrame(d.frame);
  if(!d.moved){ if(e.type === "pointerup" && d.el.matches("[data-lip]")) passTap(d.el, e.clientX, e.clientY); return; }
  dragged = true;
  setTimeout(() => { dragged = false; }, 400);
  const t = stageH(), sizes = [0, 1, 2, 3];
  const n = d.dir > 0 ? sizes.find(k => stageOf(k) >= t - 1) ?? 3
    : d.dir < 0 ? [...sizes].reverse().find(k => stageOf(k) <= t + 1) ?? 0
    : sizes.reduce((b, k) => Math.abs(stageOf(k) - t) < Math.abs(stageOf(b) - t) ? k : b, 0);
  settle(n, d.at);
}
document.addEventListener("pointerup", letGo);
// The phone took the gesture (iOS): the drawer settles where it was going.
document.addEventListener("pointercancel", letGo);
// A tap on the lip's reach over the list is the list's: passed to what is under the finger.
function passTap(lip, x, y){
  const r = lip.getBoundingClientRect();
  if(y <= r.bottom) return;   // on the lip itself: nothing
  lip.style.pointerEvents = "none";
  const under = document.elementFromPoint(x, y);
  lip.style.pointerEvents = "";
  if(under && !lip.contains(under)) under.click();
}
document.addEventListener("keydown", e => {
  if(!e.target.closest || !e.target.closest(".dr-tab, [data-lip]")) return;
  if(e.key === "ArrowDown" || e.key === "ArrowUp"){ e.preventDefault(); setMapSize(S.ui.mapSize + (e.key === "ArrowDown" ? 1 : -1)); }
});

// The stop read first stays at its line while what is above the list changes: the map
// larger or smaller, List | Map (M10). Read first is the first stop not hidden under the
// map, or under the bar without it; measured before `change`, put back after it.
// The drawer's line is inside its edge: at nothing it is the row's bottom, as without it.
export function readLine(){
  const st = $app.querySelector(".mapstage"), el = st || $app.querySelector(".dayrow");
  return el ? el.getBoundingClientRect().bottom - (st ? st.offsetHeight - st.clientHeight : 0) : barBottom();
}
// The stop read first and how far under the line it is. A motion of the drawer takes it once,
// as it starts, and puts it back there at every frame: measured again at each, a phone's
// rounding of every scroll would add up.
// Opened from a stop (M3), that one instead, where it is on the screen: `{key, y}`; it moves only
// if the map would cover it, just under it then.
function reading(){
  const from = readLine(), all = [...$app.querySelectorAll(".stops > li")];
  const i = scrollTop() > 0 ? all.findIndex(li => li.getBoundingClientRect().bottom > from + 1) : -1;
  return {i, gap: i >= 0 ? all[i].getBoundingClientRect().top - from : 0};
}
const UNDER = 8;   // between the map's edge and a stop just under it
const heldAt = (at, line) => Math.max(line + UNDER, at.y);
const cardOfKey = key => $app.querySelector(`.stops .stop[data-key="${CSS.escape(key)}"]`);
export function keepReading(change, at = reading()){
  change();
  const el = at.key ? cardOfKey(at.key) : at.i >= 0 && $app.querySelectorAll(".stops > li")[at.i];
  if(!el) return;
  const y = Math.max(0, scrollTop() + el.getBoundingClientRect().top - (at.key ? heldAt(at, readLine()) : readLine() + at.gap));
  // Near the end of a short day there may be no page left to scroll: it is given what it needs.
  if(at.key) PAGE.to(y); else scrollToY(y);
}

// The stop chosen (M3), on its card and on its pin: remembered, so that it stays when the day is
// drawn again (its description opened, a tick, a sync), until another is, the map is shut or
// the day changes.
function markPicked(key){
  S.picked = key;
  $app.querySelectorAll(".stops .picked").forEach(c => c.classList.toggle("picked", c.dataset.key === key));
  const card = key && cardOfKey(key);
  if(card) card.classList.add("picked");
  markPins();
}
// The stop chosen, if it is on the screen: shut, the map leaves it where it is.
const chosenInSight = () => { const c = S.picked && cardOfKey(S.picked), y = c ? c.getBoundingClientRect().top : -1; return c && y >= readLine() - 1 && y < innerHeight ? {key: S.picked, y} : null; };
export const pickedPin = () => { const c = S.picked && cardOfKey(S.picked), nb = c && c.querySelector(".nb[data-pin]"); return nb ? +nb.dataset.pin : null; };
// Chosen on the map: its card comes up just under it.
export function pickStop(idx){
  const nb = $app.querySelector(`.stops .nb[data-pin="${idx}"]`), card = nb && nb.closest(".stop");
  if(!card) return;
  markPicked(card.dataset.key);
  scrollToY(Math.max(0, scrollTop() + card.getBoundingClientRect().top - readLine() - UNDER));
}
// Chosen in the list, to see it on the map. The card stays where it is on the screen (TM12): the
// map, if shut, opens at the size that lets it (half the screen, else a third), and the card
// moves only if it would still be covered.
export function stopOnMap(idx){
  const nb = $app.querySelector(`.stops .nb[data-pin="${idx}"]`), card = nb && nb.closest(".stop");
  if(!card) return;
  const at = {key: card.dataset.key, y: card.getBoundingClientRect().top};
  markPicked(at.key);
  if(!S.ui.mapSize) setMapSize(at.y >= readLine() + stageOf(2) + UNDER ? 2 : 1, at);
  else keepReading(() => {}, at);
  if(live && document.getElementById("live-slot")) live.handle.focus(idx);
  sketchPin(idx);
}

export function syncLive(wanted){
  const slot = document.getElementById("live-slot");
  markPins();
  // Closed, the map is kept as it is, and nothing is drawn on it until it shows again.
  if(!wanted || !slot) return;
  // A key that changed in another way (a trip loaded, an update) is caught here.
  if(applyMapSettings()) return;
  // One map for the page (M11): made again only for another kind (Google's key, the
  // language of its names); with Google each one made is a billed load.
  if(!live || live.key !== wanted.map){
    if(live) live.handle.destroy();
    live = {key: wanted.map, handle: createLiveMap({googleKey: googleKey(), onNotice: k => toast(t(k)), onPick: pickStop, onMissing: mapMissing, seen: () => { const b = box(); return b ? mapHeight(Math.max(1, S.ui.mapSize)) : 0; }})};
  }
  slot.appendChild(live.handle.el);
  live.handle.refresh();
  if(live.drawn !== wanted.draw){
    live.handle.show({zones: wanted.zones, color: wanted.color, paint: wanted.paint}, {frame: live.framed !== wanted.frame});
    live.drawn = wanted.draw;
    live.framed = wanted.frame;
  }
  live.handle.setMarks(wanted.gone);
  live.handle.choose(pickedPin());
  live.handle.setRoute(true);
}
