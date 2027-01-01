// The offline map in the day's drawer (M6, M13, M14): a zone of the day at a time, as large as the drawer, moved and made larger with the fingers as the
// map is, its pins as large at every scale. What it draws is js/screens/mapsketch.js's; what lies under the pins, js/screens/ground.js's.

import { $app, S } from "./shell.js";
import { drawnLate, mapHeight, pickStop, pickedPin } from "./day.js";
import { NEAR, footSVG, zoneSVG } from "./mapsketch.js";
import { groundHere, groundMissing, makeGround } from "./ground.js";
import { fitZone, groundKey, moveView } from "../trip/ground.js";
import { esc } from "../context/util.js";
import { t } from "../context/i18n.js";
import { EASE, ms } from "../ui/motion.js";
import { pinchable } from "../ui/pinch.js";
import { FRAME } from "./icons.js";

// The day's zones, the one shown, and how it is looked at: `view` {k, x, y} (js/trip/ground.js) once moved by hand, null while it is all there as
// large as it can be; `drawn` the view it was last drawn for, `at` the one on the screen: others only while a finger moves it.
const sketch = {key: "", zone: 0, zones: [], view: null, drawn: null, at: null, draw: null};
/** Whether a finger is moving it, or it goes on by itself: the page is not drawn again meanwhile. */
export let sketchHeld = false;

const boxOf = (n, z, many = sketch.zones.length > 1) => ({w: Math.min(innerWidth, 672), h: mapHeight(n), full: mapHeight(3), top: 30, under: many ? 44 : 0, least: z && z.pts.length < 2 ? 1.6 : .6});
const boxesOf = (z, many) => [1, 2, 3].map(n => boxOf(n, z, many));
const said = z => t(groundMissing(z, sketch.zones.length > 1) ? "offlineMapNone" : "offlineMap");
const here = () => $app.querySelector(".sketchbox");

/** The stage's inside: `title(zone)` its name, `chips(i)` the row of the zones' names with the one at `i` chosen. */
export function sketchHTML(zs, title, chips, gone, paint){
  const key = zs.map(groundKey).join("|");
  if(sketch.key !== key) Object.assign(sketch, {key, zone: 0, view: null});
  sketch.zones = zs;
  sketch.draw = n => {
    const z = zs[sketch.zone], box = boxOf(n, z);
    if(sketch.view) sketch.view = moveView(z, boxesOf(z), box, sketch.view);
    const {k, x, y} = fitZone(z, {...box, view: sketch.view});
    sketch.drawn = sketch.at = {k, x, y};
    return zoneSVG(z, title(z), gone, true, paint, {...box, view: sketch.view}, groundHere(z, zs.length > 1));
  };
  const n = S.ui.mapSize;
  return `<div class="sketchbox" data-size="${n}" style="height:${mapHeight(3)}px">${sketch.draw(n)}</div>` +
    // The whole of it again (M5), once it has been moved: in the map's place.
    `<div class="mctl l"${sketch.view ? "" : " hidden"}><button type="button" class="mbtn" data-fit="" aria-label="${esc(t("mapAll"))}" title="${esc(t("mapAll"))}">${FRAME}</button></div>` +
    `<p class="off">${esc(said(zs[sketch.zone]))}</p>${chips(sketch.zone)}`;
}

// Drawn again for another size of the drawer, another zone, another view. What is to scale goes from how it was seen to how it is now; the pins only
// move from where they were to where they go, never larger or smaller on the way.
function redraw(n, zone = sketch.zone){
  const b = here();
  if(!b) return;
  const same = zone === sketch.zone, was = sketch.at, z = sketch.zones[zone];
  const spots = () => new Map([...b.querySelectorAll("[data-k]")].map(e => { const r = e.getBoundingClientRect(); return [e.dataset.k, [e, r.left + r.width / 2, r.top + r.height / 2]]; })), old = spots();
  sketch.zone = zone;
  b.innerHTML = sketch.draw(n); b.dataset.size = n;
  markPins();
  $app.querySelector(".sketch .off").textContent = said(z);
  $app.querySelector(".sketch .mctl").hidden = !sketch.view;
  for(const c of $app.querySelectorAll(".mapstage.sketch .zchip")) c.setAttribute("aria-pressed", String(+c.dataset.fit === zone));
  if(!ms("enter")) return;
  if(!same) return void b.firstElementChild.animate([{opacity: 0}, {opacity: 1}], {duration: ms("state"), easing: EASE});
  const how = {duration: ms("enter"), easing: EASE}, now = sketch.at, k = was.k / now.k, x = was.x - k * now.x, y = was.y - k * now.y;
  if(Math.abs(k - 1) > .001 || Math.hypot(x, y) > .5) for(const e of b.querySelectorAll(".all")) e.animate([{transform: `translate(${x}px,${y}px) scale(${k})`}, {transform: "none"}], how);
  let apart = false;
  for(const [key, [e, x1, y1]] of spots()){
    const from = old.get(key);
    if(!from) e.animate([{opacity: 0}, {opacity: 1}], how);
    else if(Math.hypot(from[1] - x1, from[2] - y1) > .5){ apart = true; e.animate([{transform: `translate(${from[1] - x1}px,${from[2] - y1}px)`}, {transform: "none"}], how); }
  }
  if(apart) for(const e of b.querySelectorAll(".leads")) e.animate([{opacity: 0}, {opacity: 1}], how);
}
/** The drawer's size changed. */
export const refit = n => { const b = here(); if(b && +b.dataset.size !== n) redraw(n); };
/** A zone, its name tapped (the one there: the whole of it again), or null, the whole again; false when it is the map that is there. */
export function sketchTo(zone){
  if(!here()) return false;
  sketch.view = null;
  redraw(S.ui.mapSize, zone ?? sketch.zone);
  return true;
}
/** The stop at `idx` of the day's list, chosen there: its zone comes, and looked at from near, its pin in the middle if it was not in sight. */
export function sketchPin(idx){
  const zone = sketch.zones.findIndex(z => z.pts.some(p => p.items.some(it => it.idx === idx)));
  if(zone < 0 || !here()) return;
  if(zone !== sketch.zone) return void sketchTo(zone);
  if(!sketch.view) return;
  const z = sketch.zones[zone], box = boxOf(S.ui.mapSize || 1, z), [x, y] = fitZone(z, {...box, view: sketch.view}).at(fitZone(z, box).xy[z.pts.findIndex(p => p.items.some(it => it.idx === idx))]);
  if(x > 24 && x < box.w - 24 && y > 24 && y < box.h - 26 - box.under - 12) return;
  sketch.view = moveView(z, boxesOf(z), box, sketch.view, {dx: box.w / 2 - x, dy: box.h / 2 - y});
  redraw(S.ui.mapSize);
}
/** The pin of the stop chosen, marked as on the map. */
export function markPins(){
  const i = pickedPin();
  for(const p of $app.querySelectorAll(".sketchbox .badge")) p.classList.toggle("sel", i !== null && p.dataset.idx.split(" ").includes(String(i)));
}
/** A tap: the stop of the nearest pin under the finger (of two visits to a place, the one after the other). */
export function tapSketch(x, y){
  const near = [...$app.querySelectorAll(".sketchbox .badge")].map(p => { const r = p.getBoundingClientRect(); return [p, Math.hypot(Math.max(0, Math.abs(x - r.left - r.width / 2) - r.width / 2 + 10), y - r.top - r.height / 2)]; }).sort((a, b) => a[1] - b[1])[0];
  if(!near || near[1] > 28) return;
  const all = near[0].dataset.idx.split(" ").map(Number), now = all.indexOf(pickedPin());
  pickStop(all[(now + 1) % all.length]);
}

// Under the fingers nothing is drawn again: what is to scale is moved and scaled as it is, the rest (`data-at`, where each is) only moved with it, and
// the scale's bar said anew. Once still it is drawn for what is seen: the pins apart as far as they can be now, the names that have room.
let frame = 0;
function place(){
  frame = 0;
  const b = here(), {at, drawn} = sketch;
  if(!b || !drawn) return;
  const s = at.k / drawn.k, x = at.x - s * drawn.x, y = at.y - s * drawn.y;
  for(const e of b.querySelectorAll(".all")) e.setAttribute("transform", `translate(${x} ${y}) scale(${s})`);
  for(const e of b.querySelectorAll("[data-at]")){ const [ax, ay] = e.dataset.at.split(" "); e.setAttribute("transform", `translate(${ax * (s - 1) + x} ${ay * (s - 1) + y})`); }
  b.firstElementChild.classList.toggle("near", at.k > NEAR);
  const foot = b.querySelector(".foot"), z = sketch.zones[sketch.zone];
  foot.innerHTML = footSVG({...fitZone(z, boxOf(S.ui.mapSize, z)), k: at.k}, !!b.querySelector(".ground"));
}
pinchable($app, ".sketchbox", {
  start(){ sketchHeld = true; },
  move(step){
    const z = sketch.zones[sketch.zone];
    sketch.view = sketch.at = moveView(z, boxesOf(z), boxOf(S.ui.mapSize, z), sketch.at, step);
    frame ||= requestAnimationFrame(place);
  },
  end(){
    cancelAnimationFrame(frame); place();
    sketchHeld = false;
    if(here() && S.ui.mapSize) redraw(S.ui.mapSize);
    drawnLate();
  },
});

// What is under the sketch is made while there is a connection, once the page is still (M14), for the three sizes of the drawer.
let groundTimer = 0;
export function groundSoon(){
  clearTimeout(groundTimer);
  groundTimer = setTimeout(() => makeGround(boxesOf), 1500);
}
