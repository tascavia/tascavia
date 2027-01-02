// A stop of the day, or a whole group of alternatives, carried with a finger to another place of its day (design/README.md DR1–DR8). The gesture is
// js/ui/lift.js's; the hour is asked, and the trip changed, by js/screens/day-actions.js, as from the stop's own time (TI7). A screen module.

import { $app, holdPage, pageHeld, releasePage, render, scrollEnd, scrollToY, scrollTop } from "./shell.js";
import { canChange, rowCtx, signOf, timeText } from "./day.js";
import { askHour, inSight } from "./day-actions.js";
import { readLine } from "./drawer.js";
import { hourBetween, hoursAround } from "../program/days.js";
import { minutesOf } from "../program/parts.js";
import { esc, hhmm } from "../context/util.js";
import { t } from "../context/i18n.js";
import { EASE, glideRows, ms } from "../ui/motion.js";
import { liftable } from "../ui/lift.js";

const LINE = 56, GAP = 8, ABOVE = 18;   // px: how tall the line under the finger is, and its room; between two rows of the list; how far over the finger its middle is, to be read
const STILL = 700, TREMBLE = 8;         // ms held still over a stop for an alternative to it; px that are still "still"
const EDGE = 1 / 4;                     // of a card, from its top and from its end: between the two it is that stop one is on, past them the room beside it

// What is carried: `li` its card, which stays where it was; `others` the stops and groups around it, {el, stop, group}, in order; `home`, its place among
// them; `at`, the place it would take; `beside`, the one it would be an alternative to, and until where the finger is still on it; `line`, what
// follows the finger; `room`, the place open in the list; `tall`, the height the page was given before; `still`, since when the finger is there.
let c = null;

// From anywhere on a closed card, from its upper part when it is open: below are its links, and words one may want to select.
const pick = el => {
  const li = el.closest(".stops > li[data-key]");
  return li && rowCtx.has(li.dataset.key) && canChange() && !el.closest("a, .xpand, .more-at") ? li : null;
};

function lift(li){
  if(pageHeld()) return false;          // the map's drawer on its way
  holdPage("carry");
  const list = li.parentElement, {stop, at, group} = rowCtx.get(li.dataset.key), all = [...list.children].filter(e => rowCtx.has(e.dataset.key));
  const line = document.createElement("div"), room = document.createElement("li"), r = li.getBoundingClientRect();
  line.className = "carried";
  line.setAttribute("aria-hidden", "true");
  line.style.cssText = `left:${r.left + 4}px;width:${r.width}px;height:${LINE}px`;
  line.innerHTML = `${signOf(stop, at)}<b></b><span>${esc(group || stop.title)}</span>`;
  room.className = "room";
  room.setAttribute("aria-hidden", "true");
  room.style.height = LINE + "px";
  // The page is taller by a room from now on, there or not: near its end it would go under the finger as one shuts.
  const tall = $app.style.minHeight;
  $app.style.minHeight = $app.offsetHeight + LINE + GAP + "px";
  c = {li, list, stop, group, line, room, tall, home: all.indexOf(li), at: all.indexOf(li), beside: null, still: {at: NaN, since: 0},
    others: all.filter(e => e !== li).map(el => ({el, ...rowCtx.get(el.dataset.key)}))};
  li.classList.add("lifted");
  sayHour();
  document.body.append(line);
  if(ms("state")) line.animate([{opacity: 0}, {opacity: 1}], {duration: ms("state"), easing: EASE});
}

// The hour it would have there (DR3): its own where it was, the other's as its alternative, or one between the stops around it. In minutes; null: its own.
function hourThere(){
  const stops = c.others.map(o => o.stop);
  if(c.beside) return minutesOf(c.beside.stop.time) ?? hourBetween(...hoursAround(stops, stops.indexOf(c.beside.stop)));
  return c.at === c.home ? null : hourBetween(...hoursAround(stops, c.at));
}
function sayHour(){
  const m = hourThere();
  c.line.querySelector("b").textContent = m === null ? c.stop.time ? timeText(c.stop.time) : "" : hhmm(m);
}

function carry(y, now){
  const top = readLine() + 8, mid = Math.max(top + LINE / 2, Math.min(innerHeight - 8 - LINE / 2, y - ABOVE));
  c.line.style.transform = `translateY(${mid - LINE / 2}px)`;
  // Where the line is in the list, as the list is laid out: what is still gliding is taken where it will be. `part` of a card, from its top, as tall as 1.
  const at = mid - c.list.getBoundingClientRect().top, from = ({el}) => el.offsetTop - c.list.offsetTop, to = o => from(o) + o.el.offsetHeight, part = o => (at - from(o)) / o.el.offsetHeight;
  if(!(Math.abs(at - c.still.at) <= TREMBLE)) c.still = {at, since: now};
  if(c.beside && at > c.beside.from && at < c.beside.to) return;
  const over = !c.group && !c.beside && now - c.still.since > STILL && c.others.find(o => part(o) > EDGE && part(o) < 1 - EDGE);
  if(over){
    // The room shuts, and the card may come up by as much: the finger is still on it, wherever of the two places it is.
    const was = [from(over), to(over)];
    c.beside = {...over}; arrange();
    c.beside.from = Math.min(was[0], from(over)); c.beside.to = Math.max(was[1], to(over));
    return;
  }
  // A stop is gone past near its far edge, up or down: until then it stays where it is under the finger, which may want it.
  const place = c.others.filter((o, i) => part(o) > (i < c.at ? EDGE : 1 - EDGE)).length;
  if(place === c.at && !c.beside) return;
  c.at = place; c.beside = null;
  arrange();
}

// The list as it would be: a room where it would go, none where it was; the one it would be an alternative to, lit, and named:
// the line is over its name.
function arrange(){
  const {list, others, at, home, room, beside} = c;
  glideRows(moving(list), () => {
    unlight(list);
    room.remove();
    if(beside){
      beside.el.classList.add("beside");
      beside.el.insertAdjacentHTML("beforeend", `<span class="beside-t">${esc(beside.group ? t("altFormTitle", {g: beside.group}) : t("altFormTitleNew", {s: beside.stop.title}))}</span>`);
    }else if(at !== home){
      // Next to the one just gone past, with that one's line.
      const near = others[at > home ? at - 1 : at].el;
      near[at > home ? "after" : "before"](room);
      room.style.setProperty("--c", getComputedStyle(near).getPropertyValue("--c"));
    }
  });
  sayHour();
}
// What a room moves: the rows of the list, and what is under it on the page.
const moving = list => [...list.children, ...[...list.parentElement.children].slice([...list.parentElement.children].indexOf(list) + 1)];
function unlight(list){
  const lit = list.querySelector(".beside");
  if(lit){ lit.classList.remove("beside"); lit.querySelector(".beside-t").remove(); }
}

// Let go: in another place, or on another stop, its hour is asked there, and the page stays as it is until the answer. Else, back where it was.
async function drop(done){
  const {stop, group, others, list, line, room, at, home, beside} = c;
  if(!done || (!beside && at === home)) return rest(true);
  if(!beside) glide(line, list.getBoundingClientRect().top + room.offsetTop - list.offsetTop);
  let put = null, seen = null;
  try{
    put = await askHour(stop.id, {time: hhmm(hourThere()), whole: !!group, ...(beside ? {beside: beside.stop.id} : {before: others[at] ? others[at].stop.id : null})});
    if(put) seen = await put();
  }finally{ rest(!put); }
  if(seen) inSight(seen);
}
// The line goes to `y`, on the screen; `last`: and away.
function glide(line, y, last = false){
  const was = line.style.transform, there = line.style.transform = `translateY(${y}px)`;
  if(!ms("expand")) return last && line.remove();
  const going = line.animate([{transform: was, opacity: 1}, {transform: there, opacity: last ? 0 : 1}], {duration: ms("expand"), easing: EASE});
  if(last) going.onfinish = going.oncancel = () => line.remove();
}
// The page with nothing carried, drawn again if it was to be meanwhile; `back`: the line goes to the card it came from.
function rest(back){
  const {li, list, line, room, tall} = c;
  c = null;
  glideRows(moving(list).filter(e => back || e !== li), () => {
    unlight(list);
    room.remove();
    $app.style.minHeight = tall;
    li.classList.remove("lifted");
    if(releasePage("carry")) render();
  });
  if(back && li.isConnected) glide(line, li.getBoundingClientRect().top, true); else line.remove();
}

liftable($app, pick, {lift, carry, drop, ends: () => [readLine(), innerHeight], page: {top: scrollTop, to: scrollToY, end: scrollEnd}});
