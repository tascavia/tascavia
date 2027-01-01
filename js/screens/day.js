// The day (design/README.md R1–R15, M1–M11, TM6–TM12, SM7–SM10): its head, the line of
// the day, its stops and their groups of alternatives, the map's drawer above them (the
// sketch offline, the live map otherwise), the next stop's bar, search results revealed in
// it. A screen module: it draws and reads the app's state (js/screens/app.js).

import { $app, $strip, S, scrollToY, scrollTop, scroller, refocus, render, renderKeepingFocus } from "./shell.js";
import { AHEAD, dayWeather, localHours, outdoors, placeOf, stopWeather } from "../trip/weather.js";
import { km } from "../context/geo.js";
import { CHECK, DOTS, PLUS, TYPE_COLORS, icon, kindColor, partSign, signHTML } from "./icons.js";
import { tickHTML } from "../ui/tick.js";
import { cardHTML, sideHTML } from "../ui/card.js";
import { EASE, glideTo, ms } from "../ui/motion.js";
import { TRAVEL, TYPES, placeQuery, mapQuery, stayOf } from "../trip/trip.js";
import { painter, zoneSVG } from "./mapsketch.js";
import { atStop } from "../trip/private.js";
import { chosenIn, chosenPlan, groupOf, groupsIn, programOf, withMine } from "../program/choices.js";
import { clockOf } from "../context/sun.js";
import { lightOf, spentIn, stretchAt, stretchesOf, zoneNames } from "../trip/stretches.js";
import { journeysOf } from "../trip/journeys.js";
import { closeSearch, openSearch, searching } from "./search-sheet.js";
import { closedOn, localLang, regionOf } from "../trip/places/places.js";
import { pagesOf } from "../trip/links/links.js";
import { costCurrency, costItems, costRow, costShort, dayTotal, money, tripToday } from "./costs.js";
import { createLiveMap, mapBack } from "./livemap.js";
import { wayText } from "./hour.js";
import { groundHere, groundMissing, makeGround } from "./ground.js";
import { dirUrl, esc, hhmm, mapsUrl, namesShort, rich, weekdayName } from "../context/util.js";
import { getLang, t } from "../context/i18n.js";
import { tickOf } from "../program/marks.js";
import { clockMinutes, lasting, partOf, partsOfDay } from "../program/parts.js";
import { nextOf } from "../program/days.js";
import { zonesOf } from "../trip/geo.js";
import { fitZone, groundKey } from "../trip/ground.js";
import { searchTrip } from "../trip/search.js";

import { toast } from "../ui/message.js";
import { CLIP, CLOSE, FRAME, INFO, LOCATE, NO_POS, ROUTE, SEARCH, SIG_ICON, WX_ICON } from "./icons.js";
import { byCalendar, cityVar, dateParts, googleKey, mapColor, nameOf, route, saveUi, todayIndex, trip } from "./shell.js";
import { saveState } from "./session.js";
import { PAGE, goersIn, groupMarks, optionLabel, whoCircles, youMark } from "./day-actions.js";
import { isLocked, privOf, readOnly } from "./session.js";
import { barBottom } from "./strip.js";
import { canonical } from "../context/version.js";
import { hasService, weatherOf } from "../context/share.js";
import * as store from "../context/store.js";
import { applyMapSettings } from "./google.js";

let dayLight = null;   // sunrise and sunset of the day drawn (renderDay)
// An id for aria-controls from a stop's or a group's key: the same at each drawing, so
// the page drawn again keeps its elements (js/ui/draw.js matches them by id).
const idOf = (prefix, key) => prefix + "-" + String(key).replace(/[^\w-]/g, "_");
export let live = null;          // {key, handle} — the interactive map survives re-renders
// The opened stops drawn, by key, and the day drawn: what their menus and About need (SM7–SM10).
export const stopCtx = new Map();
export let dayCtx = null;
// Live when there is a connection, the sketch when not (M6): no choice to make. A phone may say it is connected and have nothing (a hotel's
// Wi-Fi, no data abroad): the map that does not come leaves its place to the sketch too, and takes it back as soon as it can be had.
function effectiveView(){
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
function mapStage(zs, names, color, view, gone, paint){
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
  // A zone at a time, as large as the drawer, its pins as large as on the map, and on down to the drawer's largest: pulled, it shows more of the
  // ground and changes nothing else, as the map does (refit, once let go). Of more zones their names, as on the map.
  const key = zs.map(groundKey).join("|");
  if(sketch.key !== key) Object.assign(sketch, {key, zone: 0});
  sketch.zones = zs;
  sketch.draw = n => zoneSVG(zs[sketch.zone], zoneTitle(zs[sketch.zone]), gone, true, paint, sketchBox(n, zs[sketch.zone]), groundHere(zs[sketch.zone], zs.length > 1));
  return stage(" sketch", `<div class="sketchbox" data-size="${S.ui.mapSize}" style="height:${mapHeight(3)}px">${sketch.draw(S.ui.mapSize)}</div><p class="off">${esc(t(groundMissing(zs[sketch.zone], zs.length > 1) ? "offlineMapNone" : "offlineMap"))}</p>${chips(sketch.zone)}`);
}
// The sketch on the page: its zones, the one shown, and how it is drawn for a size of the drawer.
const sketch = {key: "", zone: 0, zones: [], draw: null};
const sketchBox = (n, z, many = sketch.zones.length > 1) => ({w: Math.min(innerWidth, 672), h: mapHeight(n), full: mapHeight(3), top: 30, under: many ? 44 : 0, least: z && z.pts.length < 2 ? 1.6 : .6});
// Drawn for another size, or another zone. Of the same zone the ground and the lines go from the scale they had to the new one; the pins only
// move from where they were to where they go, never larger or smaller on the way.
function refit(n, zone = sketch.zone){
  const b = $app.querySelector(".sketchbox");
  if(!b || (+b.dataset.size === n && zone === sketch.zone)) return;
  const z = sketch.zones[zone], same = zone === sketch.zone, was = fitZone(z, sketchBox(+b.dataset.size, z)), now = fitZone(z, sketchBox(n, z));
  const pins = () => new Map([...b.querySelectorAll("[data-k]")].map(e => { const r = e.getBoundingClientRect(); return [e.dataset.k, [e, r.left + r.width / 2, r.top + r.height / 2]]; })), old = pins();
  sketch.zone = zone;
  b.innerHTML = sketch.draw(n); b.dataset.size = n;
  markPins();
  $app.querySelector(".sketch .off").textContent = t(groundMissing(z, sketch.zones.length > 1) ? "offlineMapNone" : "offlineMap");
  for(const c of $app.querySelectorAll(".mapstage.sketch .zchip")) c.setAttribute("aria-pressed", String(+c.dataset.fit === zone));
  const all = b.querySelector(".all"), time = ms("enter");
  if(!time) return;
  const k = was.k / now.k, [x0, y0] = was.at(was.xy[0]), [x1, y1] = now.at(now.xy[0]);
  if(!same) return void b.firstElementChild.animate([{opacity: 0}, {opacity: 1}], {duration: ms("state"), easing: EASE});
  const how = {duration: time, easing: EASE};
  all.animate([{transform: `translate(${x0 - k * x1}px,${y0 - k * y1}px) scale(${k})`}, {transform: "none"}], how);
  for(const e of b.querySelectorAll(".ground text, .leads")) e.animate([{opacity: 0}, {opacity: 1}], how);   // named and joined anew for each size
  for(const [key, [e, x, y]] of pins()) if(old.has(key)) e.animate([{transform: `translate(${old.get(key)[1] - x}px,${old.get(key)[2] - y}px)`}, {transform: "none"}], how);
}
/** A zone of the sketch, its name tapped; false when it is the map that is there. */
export function sketchTo(zone){
  if(!$app.querySelector(".sketchbox")) return false;
  if(zone !== null) refit(S.ui.mapSize, zone);
  return true;
}
// The pin of the stop chosen, larger, as on the map.
function markPins(){
  const i = pickedPin();
  for(const p of $app.querySelectorAll(".sketchbox .badge")) p.classList.toggle("sel", i !== null && p.dataset.idx.split(" ").includes(String(i)));
}
/** A tap on the sketch: the stop of the nearest pin under the finger (of two visits to a place, the one after the other). */
export function tapSketch(x, y){
  const near = [...$app.querySelectorAll(".sketchbox .badge")].map(p => { const r = p.getBoundingClientRect(); return [p, Math.hypot(Math.max(0, Math.abs(x - r.left - r.width / 2) - r.width / 2 + 10), y - r.top - r.height / 2)]; }).sort((a, b) => a[1] - b[1])[0];
  if(!near || near[1] > 28) return;
  const all = near[0].dataset.idx.split(" ").map(Number), now = all.indexOf(pickedPin());
  pickStop(all[(now + 1) % all.length]);
}
// What is under the sketch is made while there is a connection, once the page is still (M12), for the three sizes of the drawer.
let groundTimer = 0;
export function groundSoon(){
  clearTimeout(groundTimer);
  groundTimer = setTimeout(() => makeGround((z, many) => [1, 2, 3].map(n => sketchBox(n, z, many))), 1500);
}

// The day's row (TM10), fixed under the days: its hours of light; "Map" with a dash under
// it while the map is shut, "List" while it is open; what is done of the program shown. One
// dash for the drawer: the row's, moved down by the drawer's height (--dash), so that open
// it lies on the lip, and it never goes nor comes back. All of it is the map's tab (a button over the
// row): a tap opens the map, and always closes it; pulled down, it opens and follows the
// finger. A day without places: the row, no map.
const SIZES = ["mapClosed", "mapSmall", "mapHalf", "mapMost"];
function dayRow(light, done, total, places){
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
function mapHeight(n){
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
export const box = () => $app.querySelector(".mapstage .mapbox");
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
export const stageH = () => { if(frozen) return stageAt; const b = box(), l = $app.querySelector("[data-lip]"); return b ? b.offsetHeight + (l ? l.offsetHeight : 0) : 0; };
// While the drawer moves (a finger, a glide), the page is laid out once, at the largest height
// the motion reaches, and at each frame what shows is moved, not laid out again: the map's box
// up with what is in it down (a window opening), the lip and all under it up, the dash down.
// Moves and a fade, drawn by the phone's graphics chip, set on the elements themselves (a
// variable on the drawer made the browser look again at all of the map at every frame); the
// drawer's top cut at the row (.frozen). Let go, the page is laid out once at the size reached,
// nothing seen moving. On a phone drawing 30 frames a second, none is missed.
export let frozen = null;
function freeze(top, t, at){
  const st = $app.querySelector(".mapstage");
  if(frozen || !st) return;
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
export function float(t){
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
export function land(t, at){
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
export let moving = false, renderAfter = false;
// A page drawn again while the drawer moves (a finger on it, or gliding) waits for it to
// be still, then is drawn once (TM10).
export function drawerHolds(){ if((drag && drag.moved) || frozen){ renderAfter = true; return true; } return false; }
// While the drawer moves, what is pinned to its bottom (the zones' names) is hidden: it
// would ride up and down over the map, which stays still.
export const busy = on => { const b = box(); if(b) b.parentElement.classList.toggle("moving", on); };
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
  const again = renderAfter;   // a page drawn again was put off while the drawer moved
  renderAfter = false;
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
function readLine(){
  const st = $app.querySelector(".mapstage"), el = st || $app.querySelector(".dayrow");
  return el ? el.getBoundingClientRect().bottom - (st ? st.offsetHeight - st.clientHeight : 0) : barBottom();
}
// The stop read first and how far under the line it is. A motion of the drawer takes it once,
// as it starts, and puts it back there at every frame: measured again at each, a phone's
// rounding of every scroll would add up.
// Opened from a stop (M3), that one instead, where it is on the screen: `{key, y}`; it moves only
// if the map would cover it, just under it then.
export function reading(){
  const from = readLine(), all = [...$app.querySelectorAll(".stops > li")];
  const i = scrollTop() > 0 ? all.findIndex(li => li.getBoundingClientRect().bottom > from + 1) : -1;
  return {i, gap: i >= 0 ? all[i].getBoundingClientRect().top - from : 0};
}
const UNDER = 8;   // between the map's edge and a stop just under it
const heldAt = (at, line) => Math.max(line + UNDER, at.y);
const cardOfKey = key => $app.querySelector(`.stops .stop[data-key="${CSS.escape(key)}"]`);
function keepReading(change, at = reading()){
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
export function markPicked(key){
  S.picked = key;
  $app.querySelectorAll(".stops .picked").forEach(c => c.classList.toggle("picked", c.dataset.key === key));
  const card = key && cardOfKey(key);
  if(card) card.classList.add("picked");
  markPins();
}
// The stop chosen, if it is on the screen: shut, the map leaves it where it is.
const chosenInSight = () => { const c = S.picked && cardOfKey(S.picked), y = c ? c.getBoundingClientRect().top : -1; return c && y >= readLine() - 1 && y < innerHeight ? {key: S.picked, y} : null; };
const pickedPin = () => { const c = S.picked && cardOfKey(S.picked), nb = c && c.querySelector(".nb[data-pin]"); return nb ? +nb.dataset.pin : null; };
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
  const zone = sketch.zones.findIndex(z => z.pts.some(p => p.items.some(it => it.idx === idx)));
  if(zone >= 0) sketchTo(zone);
}

export const stopKey = (day, planId, s, i) => `${day.date}|${planId || ""}|${s.id || "#" + i}`;

export const isOpen = id => S.openStops.has(id) ? S.openStops.get(id) : S.ui.expandAll;

// The sign of a value of TRAVEL or TYPES, with its name. Values the app does not know (a newer
// file) get none.
const chip = (of, value) => (of === "travel" ? TRAVEL : TYPES).includes(value) ? signHTML(of, value, 16, esc(t(of + "_" + value))) : "";

// Where the traveller comes from to reach the stop at `k` of a day's list: the stop
// before it that has a place and is not skipped; for the first one, where the night
// before was spent (the day before's stay, when it is a place), or else the last place
// of the day before. "" when there is none: directions then start from the phone.
function comingFrom(dayIndex, list, k, skipped){
  for(let j = k - 1; j >= 0; j--){ if(skipped(j)) continue; const q = placeQuery(list[j]); if(q) return q; }
  const prev = trip().days[dayIndex - 1];
  if(!prev) return "";
  if(prev.stay && typeof prev.stay === "object") return prev.stay.address || prev.stay.name;
  const plan = planShown(prev);
  const before = programOf(mineIn(plan ? plan.stops : prev.stops));
  for(let j = before.length - 1; j >= 0; j--){
    const key = stopKey(prev, plan ? plan.id : null, before[j], j);
    if(!S.state.done[key] && S.state.skipped[key]) continue;
    const q = placeQuery(before[j]);
    if(q) return q;
  }
  return "";
}

// The plan a day is shown with: the one looked at on this phone, else the trip's chosen one.
export const planOf = d => d.plans ? (d.plans.find(p => p.id === S.state.plans[d.date]) || chosenPlan(d)) : null;
// What is looked at here (G3): a plan or an option shown in the day, on this phone only and
// until another day; never saved, never sent; "Choose" makes it the day's.
export const lookOf = d => S.look && S.rec && S.look.rec === S.rec.id && S.look.date === d.date ? S.look : null;
export const planShown = d => d.plans ? (lookOf(d) && d.plans.find(p => p.id === lookOf(d).plan)) || planOf(d) : null;
// A list of the day as I see it: with the options I chose only for me (js/program/choices.js).
// The day's options as I go (mine, or the group's), and, given the day, the one looked at
// in place of its group's: `looking`, and the one it stands in for `going`.
export const mineIn = (stops, d) => {
  const mine = withMine(stops, new Set(Object.keys(S.state.chosen || {})));
  const lk = d && lookOf(d), o = lk && lk.opt && mine.find(s => s.id === lk.opt);
  if(!o || o.chosen === true) return mine;
  const g = groupOf(o);
  return mine.map(s => groupOf(s) !== g ? s : s === o ? {...s, chosen: true, looking: true} : s.chosen === true ? {...s, chosen: false, going: true} : s);
};
// Still to choose: an option looked at is no choice yet.
const undecided = options => { const c = chosenIn(options); return !c || (!!c.looking && !options.some(o => o.going)); };

// Whether the open trip can be changed here: not locked, not someone else's page, not
// shared with this account to read only.
/** A stop without a position still to look for: not one left so on this phone (W3), unless `all`. */
export const isUnplaced = (s, all = false) => s.lat === undefined && !!s.id && (all || !(S.state.unplaced && S.state.unplaced[s.id]));
export const canChange = () => !isLocked(S.rec) && !(S.rec.share && !S.rec.share.gone && S.rec.share.role === "read");

// The day's stops (design/README.md: R1, R2, R12–R15, W5, M1). `list`: what the day goes
// through (programOf in js/program/choices.js), which the numbers, the route and the map follow;
// `all`: every stop of the list, the options of each group too; `now`: where the day is,
// when it is today (nowOf). A group is drawn once, where its first option is: with a
// choice, the chosen option and "+N" for the others; opened, or with no choice yet, its
// options as a choice to make. `stretches`: the cities it goes through, each a terminus on the
// line, which takes its colour from there; at its end, where one sleeps.
function stopsHTML(day, planId, list, parts, all, now, stretches, hoursOf, ways){
  const dayIndex = trip().days.indexOf(day);
  const skippedAt = j => { const k = stopKey(day, planId, list[j], j); return !S.state.done[k] && !!S.state.skipped[k]; };
  const change = canChange(), ro = readOnly();
  // Looking at a plan I do not go with (G3): its stops are not ticked nor skipped.
  const quiet = planShown(day) !== planOf(day);
  // i: its place in `list` (-1 for an option the day does not go to); opt.slot: the
  // place it would take, for Directions, the line and the weather.
  const stopEl = (s, i, opt = {}, tag = "li") => {
    const id = stopKey(day, planId, s, i);
    const isDone = !!S.state.done[id], isSkipped = !isDone && !!S.state.skipped[id];
    const isNext = i >= 0 && i === now.next;
    // The next stop of today is open, unless the traveller closed it (R14).
    // An option looked at stays as it was: opened by a tap, like any stop (TM12).
    const open = S.openStops.has(id) ? S.openStops.get(id) : (S.ui.expandAll || isNext);
    const compact = now.today && isDone && !open;
    const past = now.today && i >= 0 && (now.next < 0 || i < now.next);
    const slot = i >= 0 ? i : opt.slot;
    const q = placeQuery(s);
    const paid = atStop(privOf(), day.date, s.id);
    const hasCost = typeof s.cost === "number" || paid.length > 0;
    const mid = idOf("more", id);
    // The rail: the stop's number, the same sign as on the map (M1); a crossed sign for a
    // stop without a position, which finds it (P1).
    // An option: an empty circle; the one in the day (chosen or looked at) its number (P1).
    const rail = opt.choose !== undefined
      ? `<button type="button" class="rd${opt.num >= 0 ? " nb" : ""}" role="radio" aria-checked="${opt.choose}" data-choose="${esc(s.id)}" aria-label="${esc(t("altLook", {s: s.title}))}"${opt.num >= 0 ? ` style="--pf:${kindColor(s.type)}">${opt.num + 1}` : ">"}</button>`
      : s.lat !== undefined && i >= 0
      ? `<button type="button" class="nb" data-pin="${i}" style="--pf:${kindColor(s.type)}" aria-label="${esc(t("stopNumber", {n: i + 1}) + ": " + t("showOnMap"))}">${i + 1}</button>`
      : s.lat === undefined && change && s.id ? `<button type="button" class="nopos-sign" data-find-pos="${esc(s.id)}" aria-label="${esc(t("noPosFind", {s: s.title}))}" title="${esc(t("noPosTag"))}">${NO_POS}</button>`
      : s.lat === undefined ? `<span class="nopos-sign" role="img" aria-label="${esc(t("noPosTag"))}">${NO_POS}</span>` : `<span class="nb blank" aria-hidden="true"></span>`;
    // Above the name: when, what one does there, after dark, how you get there, what it costs (R13).
    const kind = compact ? "" : chip("type", s.type);
    const night = parts && i >= 0 && parts[i] === "night" && !["sunset", "evening", "night"].includes(partOf(s.time)) ? `<span class="nightmark" role="img" aria-label="${esc(t("afterDark"))}" title="${esc(t("afterDark"))}">${icon("moon", 13)}</span>` : "";
    // An option's mark ("✓ Chosen", "Only you") on this line, which an option always has:
    // looking at another adds or takes away no line (TM12).
    const when = s.time || kind || night || s.travel || (hasCost && !compact) || opt.choose !== undefined
      ? `<p class="when">${open && s.id && !ro ? timeChip(s, id) : s.time ? timeHTML(s.time) : ""}${kind}${night}${chip("travel", s.travel)}${hasCost && !compact ? `<span class="cost">${esc(costShort(s, paid))}</span>` : ""}${opt.mark || ""}</p>` : "";
    const name = `<h2 class="tt"><button type="button" class="tap" data-open="${esc(id)}" aria-expanded="${open}" aria-controls="${mid}">${esc(s.title)}</button></h2>`;
    const lang = s.local ? localLang(s.local, regionOf(s, trip().timezone)) : "";
    const local = s.local && !compact ? `<p class="local"${lang ? ` lang="${lang}"` : ""}>${esc(s.local)}</p>` : "";
    const sigs = compact ? [] : signalsOf(s, day, isDone || isSkipped, hoursOf(s, slot), wayOf(s, ways));
    // Closed: its signals in a few words (W5); the description in one line.
    const closedPart = open || compact ? "" :
      (s.text ? `<p class="desc clamp">${rich(s.text)}</p>` : "") +
      (sigs.length ? `<p class="sigline">${sigs.map(sigHTML).join("")}</p>` : "");
    // Opened: every signal first, its page, the description, the cost; then going there, out of the
    // app (↗). Changing it is in its ⋯, under the circle (SM7).
    let more = "";
    if(open){
      const {pages} = pagesOf(s, {city: day.city, timezone: trip().timezone, ended: isDone || isSkipped});
      const go = [
        q || s.link ? `<a class="maplink" href="${esc(s.link || mapsUrl(mapQuery(s)))}" target="_blank" rel="noopener">${esc(t("mapLink"))}</a>` : "",
        q ? `<a class="maplink" href="${esc(dirUrl(q, comingFrom(dayIndex, list, slot, skippedAt)))}" target="_blank" rel="noopener">${esc(t("routeLink"))}</a>` : ""
      ].filter(Boolean);
      // Its pages after what it has to say, in rows alike (LN1).
      const rows = [...sigs.map(x => `<p class="sigrow ${x.level}">${SIG_ICON[x.kind]}<span>${esc(x.text)}</span>${x.act || ""}</p>`), ...pages.map(pageRow)];
      more = `<div class="xpand" id="${mid}">` +
        (rows.length ? `<div class="sigs">${rows.join("")}</div>` : "") +
        (s.text ? `<p class="desc">${rich(s.text)}</p>` : "") +
        (hasCost ? costRow(s, id, day.date, paid) : "") +
        (go.length ? `<div class="go" role="group" aria-label="${esc(t("goZone"))}">${go.join("")}</div>` : "") +
        `</div>`;
    }
    // Done or skipped with the group: ✓✓, who made it under the name when not me (T2).
    const me = S.account && S.account.handle, tk = tickOf(id, S.state, S.rec.group, me, isSkipped ? "skipped" : "done"), two = isDone && tk.mark === "group";
    // An option: who goes there, of those who show it (G2, G7). Who did a stop with the
    // group is not said under its name (the card keeps to the trip): the screen reader hears it.
    const by = opt.goers || "", doneBy = tk.by || "";
    const tick = opt.choose !== undefined || ro ? "" : tickHTML({key: id, state: isSkipped ? "skipped" : two ? "group" : isDone ? "done" : "none", disabled: quiet, menu: groupMarks() && isDone,
      label: `${two ? t("doneGroupLabel") : t(isDone ? "markUndone" : "markDone")}: ${s.title}${doneBy ? t("tickBy", {h: doneBy}) : ""}`});
    const cls = ["stop", isDone && "done", isSkipped && "skipped", open && "open", isNext && "next", compact && "compact", past && "past", hasCost && "has-cost", opt.group && "in-group", S.picked === id && S.ui.mapSize > 0 && "picked"].filter(Boolean).join(" ");
    // Opened: its ⋯ under the circle, for what it holds (SM7): kept for the tap.
    let dots = "";
    if(open){
      stopCtx.set(id, {s, day, pin: i, can: {map: s.lat !== undefined && i >= 0, edit: !ro && !!s.id, skip: !ro && !isDone && !quiet && opt.choose === undefined, alt: !!(s.id && change && !opt.group), out: !!(s.id && change && !ro && opt.group)}, skipped: isSkipped,
        cost: typeof s.cost === "number" ? money(s.cost, costCurrency(s)) : ""});
      dots = `<button type="button" class="more-at" data-stop-more="${esc(id)}" aria-haspopup="menu" aria-expanded="false" aria-label="${esc(t("actionsOf", {s: s.title}))}">${DOTS}</button>`;
    }
    return cardHTML({tag, cls, key: id, attrs: (s.id ? ` data-sid="${esc(s.id)}"` : "") + (tag === "li" ? lineAt(slot) : ""), rail, body: `${opt.act ? `<div class="ttline"><div>${when}${name}</div>${opt.act}</div>` : when + name}${by ? `<p class="by">${esc(by)}</p>` : ""}${local}${closedPart}${more}`, side: sideHTML(tick, dots)});
  };
  // The mark of now, on the line, before the next stop (R14).
  const nowMark = () => {
    const s = list[now.next], text = now.wait !== null ? t("nowNext", {t: hhmm(now.min), s: s.title, d: lasting(now.wait)}) : t("nowNextNoTime", {t: hhmm(now.min), s: s.title});
    return `<li class="now"><span class="nrail" aria-hidden="true"><i></i></span><span class="nt">${esc(text)}</span></li>`;
  };
  // The line (LD1): a terminus where a city begins, its colour from there on.
  const lineAt = k => stretches.length > 1 ? ` style="--c:${cityVar(stretchAt(stretches, k).city)}"` : "";
  let termini = 0;
  const terminiTo = k => { let o = ""; for(; termini < stretches.length && stretches[termini].from <= k; termini++) o += terminusHTML(stretches, termini, now); return o; };
  const groups = groupsIn(all), drawn = new Set();
  let html = terminiTo(0);
  for(const s of all){
    const g = groupOf(s);
    if(!groups.has(g)){
      const i = list.indexOf(s);
      if(i < 0) continue;
      html += terminiTo(i);
      if(i === now.next) html += nowMark();
      html += stopEl(s, i);
      continue;
    }
    if(drawn.has(g)) continue;
    const options = groups.get(g), chosen = chosenIn(options), others = options.filter(o => o !== chosen);
    // Chosen: the group sits where the day goes to it, its number's place (an option at
    // another time would put it out of order); still to choose, where its first option is.
    if(chosen && s !== chosen) continue;
    drawn.add(g);
    // Chosen only for me (P3): marked, the group's named.
    const theirs = options.find(o => o.theirs);
    // Who goes where, of those who show it (G2, G7).
    // Who follows the group goes to the group's option: the trip's, never the one looked at here.
    const groupGoes = theirs || options.find(o => o.going && !o.mine) || (chosen && !chosen.mine && !chosen.looking ? chosen : null);
    const goers = goersIn(options, groupGoes), at_ = o => goers.get(o) || [];
    const mark = o => o.looking ? ""
      : o.going ? `<span class="gtag">${CHECK}${esc(t("altChosen"))}</span>` : o.mine ? youMark(at_(o)) : o.theirs ? `<span class="gtag">${esc(t("altTheirs"))}</span>` : "";
    const elsewhere = groupGoes && !theirs ? options.filter(o => o !== groupGoes).flatMap(at_) : [];
    const key = `${day.date}|${planId || ""}|${g}`, opened = S.openGroups.has(key) || options.some(o => o.looking);
    // Where the group sits in the day: the chosen option's place, or the next stop's.
    const at = all.indexOf(s), nx = list.findIndex(x => all.indexOf(x) > at), slot = chosen ? list.indexOf(chosen) : nx < 0 ? list.length : nx;
    const gid = idOf("grp", key), line = lineAt(chosen ? slot : slot - 1);
    // Behind now, like the stops before the next one: its line dotted (R14).
    const behind = now.today && (now.next < 0 || slot < now.next) ? " past" : "";
    // Its options, a choice to make, each a stop of its own: a tap opens it like any stop,
    // only its circle chooses it (P1, R1), asking first on a shared trip (A9).
    const options_ = `<div class="opts" id="${gid}" role="radiogroup" aria-label="${esc(g)}">` + options.map(o =>
      stopEl(o, -1, {group: g, slot, choose: o === chosen, num: o === chosen && o.lat !== undefined ? slot : -1, mark: mark(o), goers: at_(o).length && !o.mine ? t(at_(o).length === 1 ? "altGoes" : "altGo", {who: at_(o).join(", ")}) : "",
        act: o.looking && !ro ? `<button type="button" class="btn small primary" data-look-choose="${esc(o.id)}">${esc(t("altChoose"))}</button>` : ""}, "div")).join("") + `</div>` + (change ? `<button type="button" class="addopt" data-alt-add="${esc(options[0].id)}">${esc(t("altAdd"))}</button>` : "");
    // Still to choose, its head is the same looked at or not, but for its last word: as tall, so
    // nothing under it moves (TM12).
    const unset = undecided(options), head = end => `<p class="gh${unset ? " unset" : ""}"><b>${esc(g)}</b><span>${unset ? esc(t("altOptions", {n: options.length})) + groupRange(options) : esc(t("altChooseOne"))}</span>${end}</p>`;
    if(chosen) html += terminiTo(slot);
    if(chosen && slot === now.next) html += nowMark();
    if(!chosen){
      // No choice yet: dashed, like everything not there yet (R15); the route and the
      // costs leave it out until one is chosen.
      html += `<li class="group pending${behind}" data-key="${esc("group|" + key)}"${line}>${head(sigHTML({level: "warn", kind: "choice", text: t("altPendingSig")}))}${options_}</li>`;
    }else if(opened){
      html += `<li class="group open${behind}" data-key="${esc("group|" + key)}"${line}>${head(`<button type="button" class="gclose" data-group="${esc(key)}" aria-expanded="true" aria-controls="${gid}">${esc(t("close"))}</button>`)}${options_}</li>`;
    }else{
      html += `<li class="group${slot === now.next ? " next" : ""}${behind}" data-key="${esc("group|" + key)}"${line}><p class="gh"><b>${esc(g)}</b>${mark(chosen)}</p>${stopEl(chosen, slot, {group: g, chosen: true}, "div")}` +
        (chosen.mine ? `<p class="theirs">${esc(t("altTheirsLine", {s: theirs ? optionLabel(theirs) : t("altPendingSig")}))}${theirs && at_(theirs).length ? " · " + esc(namesShort(at_(theirs))) : ""}</p>` : "") +
        (elsewhere.length ? `<p class="theirs">${esc(t("groupElsewhere", {who: namesShort(elsewhere)}))}</p>` : "") +
        `<button type="button" class="alts-line" data-group="${esc(key)}" aria-expanded="false" aria-label="${esc(t("altOthers", {s: others.map(o => o.title).join(", ")}))}"><span class="plus" aria-hidden="true">+${others.length}</span><span class="names" aria-hidden="true">${esc(others.map(o => o.title).join(" · "))}</span></button></li>`;
    }
  }
  return `<ol class="stops${now.today ? " today" : ""}" style="--c:${cityVar(stretches.at(-1).city)}">${html}${terminiTo(list.length)}${nightHTML(day, comingFrom(dayIndex, list, list.length, skippedAt))}</ol>`;
}
// A terminus: the city the line enters, and its weather (WX1), once for each city.
function terminusHTML(stretches, k, now){
  const x = stretches[k], before = stretches[k - 1], sky = stretches.findIndex(y => y.city === x.city) === k ? skyHTML(x) : "";
  // A place nothing names: how far it is.
  const name = x.city || (before && before.at && x.at ? t("kmAway", {d: Math.round(km(before.at, x.at))}) : "");
  if(!name && !sky) return "";
  return `<li class="terminus${k ? " change" : ""}${now.today && (now.next < 0 || x.from < now.next) ? " past" : ""}" data-key="${esc("city|" + k)}" style="--c:${cityVar(x.city)}${k ? ";--was:" + cityVar(before.city) : ""}"><div class="rail"><span class="ring"></span></div><b>${esc(name)}</b>${sky}</li>`;
}
const skyHTML = ({sky, was}) => sky ? `<span class="wx" role="img" aria-label="${esc(t("wxHead", {k: t("wx_" + sky.kind), a: sky.min, b: sky.max}))}">${WX_ICON[sky.kind]}${sky.min}–${sky.max}°</span>`
  : was ? `<span class="wx was" role="img" aria-label="${esc(t("wxWas", {b: was.max, k: t("wx_" + was.kind).toLowerCase()}))}">${WX_ICON[was.kind] || ""}${was.max}°</span>` : "";
// Where one sleeps, at the end of the line: the next day starts from there. A card like the
// others, opened by a tap: its note, its address, going there (`from`: the day's last place);
// a night without a place ("Night train") has nothing to open.
function nightHTML(day, from){
  const stay = stayOf(day.stay), id = `${day.date}|night`, mid = idOf("more", id);
  if(!stay) return "";
  const place = typeof day.stay === "object", open = place && isOpen(id), q = stay.address || stay.name;
  const name = place ? `<button type="button" class="tap" data-open="${esc(id)}" aria-expanded="${open}" aria-controls="${mid}">${esc(stay.name)}</button>` : esc(stay.name);
  const more = !open ? stay.note ? `<p class="desc clamp">${rich(stay.note)}</p>` : ""
    : `<div class="xpand" id="${mid}">${stay.note ? `<p class="desc">${rich(stay.note)}</p>` : ""}${stay.address ? `<p class="local">${esc(stay.address)}</p>` : ""}` +
      `<div class="go" role="group" aria-label="${esc(t("goZone"))}"><a class="maplink" href="${esc(mapsUrl(q))}" target="_blank" rel="noopener">${esc(t("mapLink"))}</a><a class="maplink" href="${esc(dirUrl(q, from))}" target="_blank" rel="noopener">${esc(t("routeLink"))}</a></div></div>`;
  const dots = open && !isLocked(S.rec) && !readOnly() ? `<button type="button" class="more-at" data-night-more aria-haspopup="menu" aria-expanded="false" aria-label="${esc(t("actionsOf", {s: stay.name}))}">${DOTS}</button>` : "";
  return cardHTML({cls: "night" + (open ? " open" : ""), key: id, rail: `<span class="nb" style="--pf:${TYPE_COLORS.hotel}" aria-hidden="true">${icon("hotel", 14)}</span>`,
    body: `<p class="when"><span class="tm">${esc(t("night"))}</span></p><h2 class="tt">${name}</h2>${more}`, side: sideHTML("", dots)});
}

// What a stop has to say, the most important first (W5): closed that day, booking
// needed, the weather outdoors (WX2), booking advised, the trip's own label (W4), booked. Nothing once it is done or
// skipped (W3).
// A booking still to make takes there, when the stop has its page (LN3).
function bookAct(s){
  const {book} = pagesOf(s);
  return book ? `<a class="sigact" href="${esc(book.url)}" target="_blank" rel="noopener" aria-label="${esc(t("bookOn", {s: book.name}))}">${esc(t("sigBook"))}</a>` : "";
}
// How one gets to a stop from the one before, when it cannot be or there is little time (WT1–WT4).
function wayOf(s, ways){
  const leg = ways && ways.legs.get(s);
  if(!leg) return null;
  const {no, text, short} = wayText(leg, ways.wrong.has(s));
  return {level: no ? "warn" : "info", kind: "time", text, short, act: s.id ? `<button type="button" class="sigact" data-edit="${esc(s.id)}">${esc(t("editStop"))}</button>` : ""};
}
function signalsOf(s, day, ended, hours, way){
  if(ended) return [];
  const out = [];
  const closed = closedOn(s, day.date);
  if(closed) out.push({level: "warn", kind: "closed", text: closed.date ? t("closedDate") : t("closedWeekday", {d: weekdayName(closed.weekday, getLang())}),
    act: s.id && canChange() ? `<button type="button" class="sigact" data-edit="${esc(s.id)}">${esc(t("sigMove"))}</button>` : ""});
  if(way && way.level === "warn") out.push(way);
  if(s.booking === "required") out.push({level: "warn", kind: "ticket", text: t("bookingRequired"), short: t("bookingToDo"), act: bookAct(s)});
  const w = hours && stopWeather(hours, day.date, s, dayLight);
  if(w) out.push({level: w.kind === "heat" || w.kind === "cold" ? "info" : "warn", kind: "weather", text: t("wx_" + w.kind + "At", {t: hhmm(w.at)})});
  if(way && way.level === "info") out.push(way);
  if(s.booking === "advised") out.push({level: "info", kind: "ticket", text: t("bookingAdvised"), act: bookAct(s)});
  // Booked, and a label that says it already ("Booked, 12:06"; "Prenotata"): once (W2).
  const booked = s.booking === "booked", said = booked && !!s.tag && s.tag.toLowerCase().startsWith(t("booked").toLowerCase().slice(0, -1));
  if(s.tag) out.push(said ? {level: "ok", kind: "ticket", text: s.tag} : {level: "info", kind: "note", text: s.tag});
  if(booked && !said) out.push({level: "ok", kind: "ticket", text: t("booked")});
  return out;
}
// A page the stop leads to (LN1): called by its site; its action, at the right as in every row,
// opens it.
const pageRow = p => `<p class="sigrow info">${SIG_ICON.link}<span>${esc(p.name)}</span><a class="sigact" href="${esc(p.url)}" target="_blank" rel="noopener" aria-label="${esc(t(p.search ? "reviewsOn" : "pageOn", {s: p.name}))}">${esc(t(p.search ? "sigSearch" : "sigOpen"))}</a></p>`;
const sigHTML = x => `<span class="sig ${x.level}">${SIG_ICON[x.kind]}<span>${esc(x.short || x.text)}</span></span>`;

// What a group of options may cost, when every option says it in the same currency.
function groupRange(options){
  const priced = options.every(o => typeof o.cost === "number") && new Set(options.map(costCurrency)).size === 1;
  if(!priced) return "";
  const by = [...options].sort((a, b) => a.cost - b.cost);
  return " · " + (by[0].cost === by.at(-1).cost ? costShort(by[0], []) : `${costShort(by[0], [])}–${costShort(by.at(-1), [])}`);
}

// Where today is (R14): the next stop to do (js/program/days.js), the time now, on the trip's
// clock, and how long until it, `wait`: only to an hour, a part of the day has none (null).
// Stops left behind stay as they are (V6).
function nowOf(day, planId, list){
  const today = trip().days.indexOf(day) === todayIndex();
  if(!today) return {today: false, next: -1, min: null, wait: null};
  const min = clockOf(new Date(), trip().timezone);
  const ended = j => { const k = stopKey(day, planId, list[j], j); return !!(S.state.done[k] || S.state.skipped[k]); };
  const next = nextOf(list, min, ended, dayLight), at = next < 0 ? null : clockMinutes(list[next].time);
  return {today: true, next, min, wait: at !== null && at >= min ? at - min : null};
}

// Welcome's headline on one line in every language (WL1): smaller when it is longer.
export function fitHeadline(){
  const h = document.querySelector(".welcome .say h1");
  if(!h) return;
  h.style.fontSize = "";
  // Text does not shrink in proportion everywhere (Safari): measured again until it fits.
  for(let i = 0; i < 4 && h.scrollWidth > h.clientWidth; i++)
    h.style.fontSize = Math.floor(parseFloat(getComputedStyle(h).fontSize) * h.clientWidth / h.scrollWidth * 0.98 * 10) / 10 + "px";
}

// The day's line ends at the last stop's sign (R15): a group last in the day ends it at
// its last option's circle, or at its chosen stop's number, measured once drawn.
// The day's plans in one row (G3): the one shown in sight, a fade where the row goes on.
export function markPlans(center){
  const sg = $app.querySelector(".plans .seg");
  if(!sg) return;
  const on = sg.querySelector('[aria-pressed="true"]'), max = sg.scrollWidth - sg.clientWidth;
  if(center && on && max > 0) sg.scrollLeft = on.offsetLeft - (sg.clientWidth - on.offsetWidth) / 2;
  sg.classList.toggle("more-l", sg.scrollLeft > 2);
  sg.classList.toggle("more-r", sg.scrollLeft < max - 2);
}
document.addEventListener("scroll", e => { if(e.target.matches && e.target.matches(".plans .seg")) markPlans(false); }, true);
// The day's line in a group that ends the day stops at its last sign: measured from the
// group's top, not from its bottom, so it stays at the sign while the group opens or closes
// (its height moving meanwhile, clipped: the line grows with it, never past the sign).
export function markTail(){
  for(const g of document.querySelectorAll(".stops > .group:last-child")){
    const signs = g.querySelectorAll(".stop .nb, .stop .nopos-sign, .stop .rd");
    const last = signs[signs.length - 1];
    if(!last) continue;
    const box = g.getBoundingClientRect(), r = last.getBoundingClientRect();
    g.style.setProperty("--reach", Math.max(0, Math.round(r.top + r.height / 2 - box.top)) + "px");
  }
}

// Returns the page and, when the interactive map is showing, what it must display.
export function renderDay(i){
  const tr = trip(), d = tr.days[i], lang = getLang();
  const color = cityVar(d.city);
  const plan = planShown(d);
  // Every stop of the list (options too), and what the day goes through (js/program/choices.js).
  const all = mineIn(plan ? plan.stops : d.stops, d), list = programOf(all);
  const pid = plan ? plan.id : null;
  const keys = list.map((s, k) => stopKey(d, pid, s, k));
  const doneCount = keys.filter(k => S.state.done[k]).length;
  const skipCount = keys.filter(k => !S.state.done[k] && S.state.skipped[k]).length;
  // For the map: is the stop at this position in the list done or skipped?
  const gone = k => !!(S.state.done[keys[k]] || S.state.skipped[keys[k]]);
  const isSkipped = k => !S.state.done[keys[k]] && !!S.state.skipped[keys[k]];
  const anyText = list.some(s => s.text || typeof s.cost === "number" || atStop(privOf(), d.date, s.id).length);
  const costsToday = costItems(tr).filter(x => (x.kind === "stop" || x.kind === "private") && x.day === i);
  const zs = zonesOf(list, isSkipped);
  // What the cards on the map add to a pin: the name as on the sign, directions from
  // the stop before, and the stop's page.
  for(const z of zs) for(const pt of z.pts){
    const k = pt.items[0].idx, s = list[k];
    if(pt.q) pt.dir = dirUrl(pt.q, comingFrom(i, list, k, isSkipped));
    const {book, pages} = pagesOf(s, {city: d.city, timezone: tr.timezone});
    pt.pages = book ? [book, ...pages] : pages;
    if(s.local){ pt.local = s.local; pt.lang = localLang(s.local, regionOf(s, tr.timezone)); }
  }
  const view = effectiveView();
  // The cities the day goes through; its light, and so the part of the day of each stop, which
  // marks those after dark.
  const stretches = stretchesOf(tr, i, list, plan), own = spentIn(stretches, list.length, d.city || "");
  const light = lightOf(stretches, list, d.date, tr.timezone), parts = partsOfDay(list, light, clockMinutes);
  dayLight = light;
  // The weather (WX1, WX4, WX6): today to 3 days ahead, the forecast of each city's place, and
  // where a stop outdoors is (WX2); a day gone, the last one it had where it was spent.
  const ahead = (Date.parse(d.date) - Date.parse(tripToday())) / 864e5, asked = new Map();
  const weatherAt = p => {
    const place = ahead >= 0 && ahead <= AHEAD && p && p.lat !== undefined && placeOf(p.lat, p.lng);
    if(!place) return {};
    if(!asked.has(place)){
      wantWeather(place);
      const kept = wx.get(place);
      asked.set(place, kept && Date.now() - kept.at < 12 * 3600_000 ? {kept, hours: localHours(kept.forecast, tr.timezone)} : {});
    }
    return asked.get(place);
  };
  for(const x of stretches){ Object.assign(x, weatherAt(x.at)); if(x.hours) x.sky = dayWeather(x.hours, d.date); }
  const hoursOf = (s, k) => (outdoors(s) && weatherAt(s).hours) || stretchAt(stretches, k).hours;
  if(own.sky) keepWeather(d.date, own.sky);
  own.was = ahead < 0 && S.wxLog[d.date];
  // The colours of this day's pins and lines, where it shows.
  const paint = (where = cityVar) => painter(k => where(stretchAt(stretches, k).city));
  const dp = dateParts(d.date, lang), city = d.city || "", now = nowOf(d, pid, list);
  // What does not add up between a stop and the next (WT1–WT4): for who can put it right, until the day is gone.
  const ways = canChange() && d.date >= tripToday() ? journeysOf(list, d.date, s => { const k = stopKey(d, pid, s, list.indexOf(s)); return !S.state.done[k] && !!S.state.skipped[k]; }) : null;
  const notes = dayNotes(d, pid, list, all, hoursOf), urgent = x => x.level === "warn";
  let html = `
  <header class="dayhead">
    <h1>${esc(d.title || city || dp.long)}</h1><button type="button" class="more-at" data-day-more data-all="${S.ui.expandAll ? 1 : 0}" aria-haspopup="menu" aria-expanded="false" aria-label="${esc(t("dayActions"))}">${DOTS}</button>
  </header>`;

  let wanted = null;
  // The day's map (M2, TM11): a drawer between the day's row and the heading, which it
  // pushes down with the list; the same map for every day (M11), only what it shows changes.
  const mapOpen = S.ui.mapSize > 0 && zs.length > 0;
  html = dayRow(light, doneCount, list.length, zs.length > 0) + (mapOpen ? mapStage(zs, zoneNames(zs, stretches), color, view, gone, paint()) : "") + html + dayLine(notes.filter(urgent), "urgent");
  if(mapOpen && view === "live"){
    // Skipping a stop changes the route: what it shows is drawn again (the lines' visibility
    // is not in it: hiding them keeps everything else). Another day, plan or trip: framed.
    const skippedNow = list.map((s, k) => isSkipped(k) ? k : -1).filter(k => k >= 0).join(",");
    wanted = {map: [googleKey(), lang].join("|"), draw: [S.rec.id, S.rec.trip.version.id, i, pid || "", list.map(s => s.id).join(","), skippedNow].join("|"), frame: [S.rec.id, i, pid || ""].join("|"),
      zones: zs, color: mapColor(d.city), gone, paint: paint(mapColor)};
  }
  if(d.plans){
    // Who goes with each plan, of those who show it (G2): theirs, or the day's.
    const goes = chosenPlan(d), mine = planOf(d), shown = (S.rec.group && S.rec.group.shown) || [];
    const on = p => shown.filter(x => (x.plans[d.date] || goes.id) === p.id).map(x => x.handle);
    // One row, sideways when long: the plan I go with checked, the one looked at outlined,
    // "Choose" at the row's end while looking (G3).
    html += `<div class="plans"><div class="seg" role="group" aria-label="${esc(t("choosePlan"))}">` + d.plans.map(p =>
      `<button type="button" data-plan="${esc(p.id)}" aria-pressed="${p.id === pid}"${p === plan && plan !== mine ? ' class="looked"' : ""}>${esc(p.name)}${p === mine ? `<span class="ck" role="img" aria-label="${esc(t("altChosen"))}">${CHECK}</span>` : ""}${whoCircles(on(p))}</button>`).join("") +
      (!isLocked(S.rec) && !readOnly() ? `<button type="button" class="addplan" data-add-plan aria-label="${esc(t("addPlan"))}">+</button>` : "") + `</div>` +
      (plan !== mine && !readOnly() ? `<button type="button" class="btn small primary" data-plan-choose="${esc(pid)}">${esc(t("altChoose"))}</button>` : "") + `</div>`;
    // Mine only for me (P4): the group's plan said quietly.
    if(mine !== goes) html += `<p class="plan-note"><span>${esc(t("planGoesWith", {p: goes.name}))}</span></p>`;
  }
  stopCtx.clear();
  html += stopsHTML(d, pid, list, light ? parts : null, all, now, stretches, hoursOf, ways);
  dayCtx = {d, i, anyText, light, title: d.title || city || dp.long, sub: [t("dayOf", {i: i + 1, n: tr.days.length}), dp.long, city].filter(Boolean).join(" · "),
    items: all.map(s => ({key: stopKey(d, pid, s, list.indexOf(s)), stop: s})),
    weather: own.sky || own.was ? {now: own.sky || null, was: own.was || null, ...(own.kept && {made: own.kept.forecast.at, asked: new Date(own.kept.at).toISOString(), source: own.kept.forecast.source}),
      link: own.at ? `https://www.yr.no/en/forecast/daily-table/${(+own.at.lat).toFixed(2)},${(+own.at.lng).toFixed(2)}` : null} : null};
  // Under the stops, what is only to know: the day's cost, then positions missing, notes (W2).
  const cost = dayTotal(costsToday), skipped = skipCount ? t(skipCount === 1 ? "skippedOne" : "skippedCount", {n: skipCount}) : "";
  if(cost || skipped) html += `<p class="progress"><span>${esc([cost && t("dayCost"), skipped].filter(Boolean).join(" · "))}</span>${cost}</p>`;
  html += dayLine(notes.filter(x => !urgent(x)), "notes");
  // Adding is always the last row (R3, V2): a new stop, or what a chat wrote.
  if(!isLocked(S.rec) && !readOnly()) html += `<div class="addrow"><button type="button" data-add-stop>${PLUS}${esc(t("addStop"))}</button><button type="button" data-add-paste>${CLIP}${esc(t("addPaste"))}</button></div>`;
  // Today, room at the end for the next stop's bar (V3), which would cover the last row. (A
  // group closing near the bottom keeps its place by itself: keepPlace holds the page.)
  if(now.today) html += `<div class="dayend" aria-hidden="true"></div>`;
  // The next stop's bar (V3): its number, its name, how long until it, Directions from
  // where the traveller is (no origin: the phone's position).
  let bar = "";
  if(now.today && now.next >= 0 && !lookOf(d)){
    const s = list[now.next], q = placeQuery(s), when = now.wait !== null ? t("nextIn", {d: lasting(now.wait)}) : t("nextLabel");
    bar = `<button type="button" class="nb-t" data-to-next><span class="nb" style="--pf:${kindColor(s.type)}" aria-hidden="true">${s.lat !== undefined ? now.next + 1 : ""}</span><span class="nb-tx"><small>${esc(when)}</small><b>${esc(s.title)}</b>${s.time ? `<small>${esc(timeText(s.time))}</small>` : ""}</span></button>` +
      (q ? `<a class="nb-go" href="${esc(dirUrl(q, ""))}" target="_blank" rel="noopener">${ROUTE}${esc(t("routeShort"))}</a>` : "");
  }
  return {html, wanted, now, bar};
}

// What the day has to say (W1–W5). To act on ("warn", over the stops): closures and bookings
// of the stops still ahead, the weather, choices to make. To know (under them): stops without a
// position, the lock, the notes.
function dayNotes(d, pid, list, all, hoursOf){
  const items = [];
  const ended = s => { const j = list.indexOf(s), k = stopKey(d, pid, s, j); return !!(S.state.done[k] || S.state.skipped[k]); };
  for(const s of list){
    if(ended(s)) continue;
    const closed = closedOn(s, d.date);
    if(closed) items.push({level: "warn", kind: "closed", text: t("lineClosed", {s: s.title, d: closed.date ? t("closedDate").toLowerCase() : t("closedWeekday", {d: weekdayName(closed.weekday, getLang())}).toLowerCase()}),
      act: s.id && canChange() ? `<button type="button" class="sigact" data-edit="${esc(s.id)}">${esc(t("sigMove"))}</button>` : ""});
    if(s.booking === "required") items.push({level: "warn", kind: "ticket", text: t("lineBooking", {s: s.title}), act: bookAct(s)});
  }
  // The weather on the stops outdoors (WX3): the first, how many, and the day's other plan.
  const wet = list.map((s, k) => { const hours = hoursOf(s, k); return [s, hours && !ended(s) && stopWeather(hours, d.date, s, dayLight)]; }).filter(([, w]) => w);
  if(wet.length){
    const [[s, w]] = wet, what = t("wx_" + w.kind + "At", {t: hhmm(w.at)}), other = d.plans && d.plans.find(p => p.id !== pid);
    items.push({level: "warn", kind: "weather", text: wet.length === 1 ? t("wxLineOne", {w: what, s: s.title}) : t("wxLineMany", {w: what, n: wet.length}),
      act: other ? `<button type="button" class="sigact" data-plan="${esc(other.id)}">${esc(t("wxPlan", {p: other.name}))}</button>` : ""});
  }
  for(const [g, xs] of groupsIn(all)) if(undecided(xs)) items.push({level: "warn", kind: "choice", text: t("lineChoose", {g})});
  const missing = canChange() ? all.filter(s => isUnplaced(s)).length : 0;
  if(missing) items.push({level: "info", kind: "nopos", text: t(missing === 1 ? "posMissingOne" : "posMissing", {n: missing}),
    act: `<button type="button" class="sigact" data-find-pos>${esc(t("posFind"))}</button>`});
  if(isLocked(S.rec)) items.push({level: "info", kind: "note", text: S.rec.public ? t("publicNote", {h: S.rec.public.by}) : t("lockedNote"), locked: true});
  else if(readOnly()) items.push({level: "info", kind: "note", text: t("readOnlyNote"), locked: true, act: `<button type="button" class="sigact" data-act="make-copy" data-id="${esc(S.rec.id)}">${esc(t("makeCopy"))}</button>`});
  for(const n of d.notes || []) items.push({level: "info", kind: "note", html: rich(n), text: String(n).replace(/\*\*/g, "")});
  return items;
}
// Those of a level, in one place (`id`: "urgent", "notes"). Closed, the most important and how many more;
// opened, one per row, each with its action.
function dayLine(items, id){
  if(!items.length) return "";
  const open = id === "notes" ? !!S.state.notesOpen : S.openGroups.has(id), title = esc(t(id === "notes" ? "lineTitle" : "lineUrgent")), cls = `dayline ${id}`;
  const icon_ = x => x.kind === "nopos" ? NO_POS : SIG_ICON[x.kind];
  const row = x => `<li class="${x.level}"><span class="k" aria-hidden="true">${icon_(x)}</span><span class="tx"${x.locked ? " data-locked" : ""}>${x.html || esc(x.text)}</span>${x.act || ""}</li>`;
  if(!open && items.length === 1 && items[0].act) return `<section class="${cls}" aria-label="${title}"><ul>${row(items[0])}</ul></section>`;
  const first = items[0];
  const head = open
    ? `<button type="button" class="lhead" data-notes="${id}" aria-expanded="true" aria-controls="day-${id}"><span class="tx"><b>${title}</b> · ${items.length}</span><span class="close">${esc(t("close"))}</span></button>`
    : `<button type="button" class="lhead" data-notes="${id}" aria-expanded="false" aria-controls="day-${id}"><span class="k ${first.level}" aria-hidden="true">${icon_(first)}</span><span class="tx"><b>${esc(first.text)}</b></span>${items.length > 1 ? `<span class="rest">${esc(t(items.length === 2 ? "sigMoreOne" : "sigMore", {n: items.length - 1}))}</span>` : ""}</button>`;
  return `<section class="${cls}${open ? " open" : ""}" aria-label="${title}">${head}<ul id="day-${id}"${open ? "" : " hidden"}>${items.map(row).join("")}</ul></section>`;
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

// List | Map in the top bar (M2): Map is pressed while the map shows.
$strip.addEventListener("click", e => {
  if(e.target.closest("#search-btn")){ if(searching()) closeSearch(); else openSearchHere(); return; }
  // The circle of you closes the search too, on its way to You.
  if(e.target.closest("#me-btn")) closeSearch(false);
});

// The next stop's bar (V3): at the bottom, within reach of a thumb, only while the next
// stop's card is off the screen. A tap on it brings the card back.
export const $next = document.createElement("div");
$next.className = "nextbar";
$next.hidden = true;
$next.setAttribute("role", "region");
document.body.appendChild($next);
let nextSeen = null;
export function watchNext(){
  if(nextSeen){ nextSeen.disconnect(); nextSeen = null; }
  const card = $app.querySelector(".stops .next");
  $next.setAttribute("aria-label", t("nextLabel"));
  if(!card || !$next.innerHTML || typeof IntersectionObserver !== "function"){ $next.hidden = true; return; }
  nextSeen = new IntersectionObserver(([e]) => { $next.hidden = e.isIntersecting; }, {root: scroller, rootMargin: "-60px 0px -40px 0px"});
  nextSeen.observe(card);
}
$next.addEventListener("click", e => { if(e.target.closest("[data-to-next]")) goToNow(true); });

// Search (S1–S5): the trip's stops and notes, found as one types; a tap goes there.
function openSearchHere(){
  const tr = trip(), lang = getLang();
  let shown = [];
  openSearch({strip: $strip, button: document.getElementById("search-btn"), icons: {lens: SEARCH, close: CLOSE},
    find: q => {
      shown = searchTrip(tr, q);
      return shown.map(r => {
        const d = tr.days[r.dayIndex], dp = dateParts(d.date, lang);
        const day = byCalendar() ? nameOf(d.date) : `${t("day")} ${r.dayIndex + 1} · ${dp.dow}`;
        if(r.kind === "note") return {sign: `<span class="nb blank">${INFO}</span>`, meta: day, name: t("searchNote"), nameMark: null, where: r.where, label: `${t("searchNote")}, ${day}`};
        // The stop's sign: its number in the day the day goes through, in its kind's colour.
        const plan = r.planId ? (d.plans || []).find(p => p.id === r.planId) : null;
        const all = mineIn(plan ? plan.stops : d.stops), s = all[r.index], i = programOf(all).indexOf(s);
        const sign = s.lat !== undefined && i >= 0 ? `<span class="nb" style="--pf:${kindColor(s.type)}">${i + 1}</span>` : s.lat === undefined ? `<span class="nopos-sign">${NO_POS}</span>` : `<span class="nb q"></span>`;
        const meta = [day, r.time ? timeText(r.time, null) : "", plan ? plan.name : "", r.choice && !s.chosen ? r.choice : ""].filter(Boolean).join(" · ");
        return {sign, meta, name: r.title, nameMark: r.name, where: r.where, label: [r.title, meta].join(", ")};
      });
    },
    onPick: k => goToResult(shown[k])
  });
}

// The day of a result, with the stop open and in view, the focus on it (S4).
let revealing = null;
function goToResult(r){
  if(!r) return;
  const tr = trip(), d = tr.days[r.dayIndex];
  // A result in another plan: looked at, not chosen (G3).
  if(r.planId && planOf(d).id !== r.planId) S.look = {rec: S.rec.id, date: d.date, plan: r.planId, opt: null};
  if(r.kind === "note"){
    S.state.notesOpen = true; saveState();
    revealing = ".dayline.notes";
  }else{
    const plan = r.planId ? (d.plans || []).find(p => p.id === r.planId) : null;
    const all = mineIn(plan ? plan.stops : d.stops), s = all[r.index], list = programOf(all), i = list.indexOf(s);
    if(i < 0 && s.choice){
      // An option not chosen: its group opened, the option in view.
      S.openGroups.add(`${d.date}|${r.planId || ""}|${s.choice}`);
      revealing = `[data-choose="${CSS.escape(s.id)}"]`;
    }else{
      const key = stopKey(d, r.planId, s, i);
      S.openStops.set(key, true);
      revealing = `[data-open="${CSS.escape(key)}"]`;
    }
  }
  const hash = `#day-${r.dayIndex + 1}`;
  if(location.hash !== hash){ location.hash = hash; return; }   // hashchange draws and reveals
  render();
  reveal();
}
export function reveal(){
  if(!revealing) return false;
  const el = $app.querySelector(revealing);
  revealing = null;
  if(!el) return false;
  const card = el.closest(".stop, .group, .dayline") || el;
  scrollToY(Math.max(0, scrollTop() + card.getBoundingClientRect().top - barBottom() - 12));
  el.focus({preventScroll: true});
  return true;
}

// On the day itself the list starts from now (R14): the mark of now at the top, the
// stop before just visible above it. Not while the traveller scrolls: only when a day
// opens and when the app comes back. True when it moved the page.
export function goToNow(smooth = false){
  const r = route();
  if(r.name !== "day" || r.i !== todayIndex()) return false;
  const mark = $app.querySelector(".stops .now") || $app.querySelector(".stops .next");
  if(!mark) return false;
  const y = scrollTop() + mark.getBoundingClientRect().top - barBottom() - 56;
  if(smooth) glideTo(scroller || window, {top: Math.max(0, y)});
  else scrollToY(Math.max(0, y));
  return true;
}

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
function timeHTML(time, light = dayLight){
  const p = partOf(time);
  return p ? `<span class="tm part">${partSign(p)}<span>${esc(timeText(time, light))}</span></span>` : `<span class="tm">${esc(time)}</span>`;
}

// On an opened stop its time is a button (TI7): the same words in the same place, something behind them. Without a time, and with something
// on its line already, it asks for one: a line never comes as a stop opens.
const timeChip = (s, id) => `<button type="button" class="tchip" data-stop-time="${esc(id)}" aria-haspopup="dialog" aria-label="${esc(s.time ? t("timeChange", {t: timeText(s.time)}) : t("timeAdd"))}">${s.time ? timeHTML(s.time) : `<span class="tm">${esc(t("timeAdd"))}</span>`}</button>`;

// The weather (design/README.md, WX1–WX7), kept on the phone by place: asked again after
// an hour, trusted 12 hours (WX5). When it arrives, the day is drawn again.
export const wx = new Map(), wxAsked = new Set();   // place → {at, forecast}
async function wantWeather(place){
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
function keepWeather(date, w){
  if(canonical(S.wxLog[date] || null) === canonical(w)) return;
  S.wxLog = {...S.wxLog, [date]: w};
  store.setKV("wxlog:" + S.rec.id, S.wxLog).catch(() => {});
}
