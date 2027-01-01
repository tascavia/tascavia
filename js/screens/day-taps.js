// What a tap does on a day (design/README.md R1, M3–M5, TM6, G3, P1, T1–T3, SM7, SM9): a
// stop opened or closed, ticked, its number held to show it on the map, a group opened, an
// option or a plan looked at and chosen, the map's controls, the menus. A screen module.

import { $app, S, route, saveUi, trip, refocus, render } from "./shell.js";
import { EASE, fold, keepPlace, light, ms } from "../ui/motion.js";
import { PAGE, cardOf, chooseHere, chooseLooked, choosePlanHere, dayMenu, groupMarks, lookAt, nightMenu, stopMenu, tickMenuAt, timeHere } from "./day-actions.js";
import { isOpen, planOf } from "./day.js";
import { dragged, live, setMapSize, stopOnMap } from "./drawer.js";
import { sketchTo, tapSketch } from "./sketch.js";
import { addPlanHere, findPositions, newStop, saveState } from "./session.js";
import { isDone, setDone } from "../program/marks.js";

import { pasteAnything } from "./assistant.js";

// A tap on a day (its stops, their groups and ticks, the map, the plans, the menus):
// true when it was one of the day's.
export function dayTap(e){
  // A stop's number is its pin: it shows it on the map, opened if it is shut (M3).
  const num = e.target.closest(".stops .nb[data-pin]");
  if(num){ showOnMap(+num.dataset.pin); return true; }
  const group = e.target.closest("[data-group]");
  if(group){
    const k = group.dataset.group;
    // Closed while one of its options is looked at: back to the one chosen.
    const looked = group.closest(".group.open") && S.look && S.look.opt;
    if(looked) S.look = {...S.look, opt: null};
    if(S.openGroups.has(k)) S.openGroups.delete(k); else if(!looked) S.openGroups.add(k);
    // Opened and closed in place, in one motion (TM6). The group keeps its top on the
    // screen, also when closing it moves it in the day (an option looked at, at another
    // time, had it at that option's place): the page scrolls by as much (TM12).
    const card = () => $app.querySelector(`.stops > li[data-key="${CSS.escape("group|" + k)}"]`);
    const was = card(), h0 = was ? was.offsetHeight : 0, back = keepPlace(card, PAGE);
    render();
    back();
    // Still to choose, it has nothing to open or close: the focus on the option looked at.
    refocus(`[data-group="${CSS.escape(k)}"]` + (looked ? `, [data-choose="${CSS.escape(looked)}"]` : ""));
    if(h0) fold(card(), h0);
    return true;
  }
  const choose = e.target.closest("[data-choose]");
  if(choose){ const sel = `[data-choose="${CSS.escape(choose.dataset.choose)}"]`, back = keepPlace(() => cardOf(sel), PAGE); lookAt({opt: choose.dataset.choose}); back(); refocus(sel); return true; }
  const lookChoose = e.target.closest("[data-look-choose]");
  if(lookChoose){ const id = lookChoose.dataset.lookChoose; chooseLooked(chooseHere, id, `.stop[data-sid="${CSS.escape(id)}"]`, lookChoose); return true; }
  const planAll = e.target.closest("[data-plan-choose]");
  if(planAll){ chooseLooked(choosePlanHere, planAll.dataset.planChoose, null, planAll); return true; }
  const tick = e.target.closest("[data-tick]");
  if(tick){
    const id = tick.dataset.tick;
    // Ticked, on a trip shared with others where I may change it: its small menu (T3).
    if(isDone(S.state, id) && groupMarks()){ tickMenuAt(tick, id); return true; }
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
    return true;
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
    return true;
  }
  const tap = e.target.closest("[data-open]");
  if(tap){ toggleStop(tap.dataset.open); return true; }
  // Adding: a new stop, or what a chat wrote (the last row of a day, R3).
  if(e.target.closest("[data-add-stop]")){ newStop(); return true; }
  if(e.target.closest("[data-add-paste]")){ pasteAnything(); return true; }
  // A tap anywhere on a stop's card opens or closes it, like its name (R1), but not on
  // a link, a button or what the opened card shows.
  // Opened, its description too closes it, an option's in a group too (not a link in it, nor
  // a word being selected in it).
  const onDesc = !e.target.closest("a") && e.target.closest(".xpand .desc");
  if(onDesc){ const b = onDesc.closest(CARD).querySelector("[data-open]"); if(b && getSelection().isCollapsed) toggleStop(b.dataset.open); return true; }
  const inside = e.target.closest(".xpand");
  const card = !e.target.closest("a, button, input, select, label, .opts") && !inside && e.target.closest(CARD);
  if(card){ const b = card.querySelector("[data-open]"); if(b && getSelection().isCollapsed) toggleStop(b.dataset.open); return true; }
  const stopTime = e.target.closest("[data-stop-time]");
  if(stopTime){ timeHere(stopTime.dataset.stopTime); return true; }
  const stopMore = e.target.closest("[data-stop-more]");
  if(stopMore){ stopMenu(stopMore); return true; }
  const nightMore = e.target.closest("[data-night-more]");
  if(nightMore){ nightMenu(nightMore); return true; }
  const dayMore = e.target.closest("[data-day-more]");
  if(dayMore){ dayMenu(dayMore); return true; }
  const notes = e.target.closest("[data-notes]");
  if(notes){
    // What to know stays open on this trip; what to act on, until the page is closed.
    const id = notes.dataset.notes, line = () => $app.querySelector(".dayline." + id), h0 = line().offsetHeight;
    if(id === "notes"){ if(S.state.notesOpen) delete S.state.notesOpen; else S.state.notesOpen = true; saveState(); }
    else if(!S.openGroups.delete(id)) S.openGroups.add(id);
    // Opened and closed in place, in one motion (TM6).
    render();
    refocus(`[data-notes="${id}"]`);
    fold(line(), h0);
    return true;
  }
  const findPos = e.target.closest("[data-find-pos]");
  if(findPos){ findPositions(findPos.dataset.findPos || null); return true; }
  if(e.target.closest("[data-map]")){
    // A tap opens, and always closes (TM10); a drag was handled as it went.
    if(!dragged) setMapSize(S.ui.mapSize ? 0 : 1);
    return true;
  }
  // The lines between the stops on both maps: shown or hidden, remembered.
  if(e.target.closest("[data-route]")){
    S.ui.route = !S.ui.route;
    saveUi();
    render();
    refocus("[data-route]");
    return true;
  }
  const view = e.target.closest("[data-view]");
  if(view){
    S.ui.mapView = view.dataset.view;
    saveUi();
    render();
    refocus(`[data-view="${view.dataset.view}"]`);
    return true;
  }
  const fit = e.target.closest("[data-fit]");
  if(fit){ const zone = fit.dataset.fit === "" ? null : +fit.dataset.fit; if(!sketchTo(zone) && live) live.handle.fit(zone); return true; }
  if(e.target.closest(".sketchbox")){ tapSketch(e.clientX, e.clientY); return true; }
  if(e.target.closest("[data-locate]")){ if(live) live.handle.locate(); return true; }
  if(e.target.closest("[data-add-plan]")){ addPlanHere(); return; }
  const plan = e.target.closest("[data-plan]");
  if(plan){
    const r = route();
    if(r.name !== "day") return true;
    const mine = planOf(trip().days[r.i]);
    lookAt({plan: plan.dataset.plan === mine.id ? null : plan.dataset.plan, opt: null});
    refocus(`[data-plan="${CSS.escape(plan.dataset.plan)}"]`);
    return true;
  }
  return false;
}
// Holding a stop's name, or its number, shows it on the day's map, as a tap on its number does
// (M3): a shortcut, for who knows it. While the finger is down nothing on the page can
// be selected: a long press would otherwise select the words near the number, and
// leave them selected once the map is open.
export let hold = null;
export const $root = document.documentElement;
// What opens with a tap: a stop, or the night at the end of the line.
const CARD = ".stop, .night";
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
  const nb = e.target.closest("[data-pin]") || (title && title.closest(CARD).querySelector(".nb[data-pin]"));
  endHold();
  if(!nb || (e.pointerType === "mouse" && e.button !== 0)) return;
  $root.classList.add("holding");
  hold = {x: e.clientX, y: e.clientY, fired: false};
  hold.timer = setTimeout(() => { if(!hold) return; hold.fired = true; held = true; clearSelection(); try{ if(navigator.vibrate) navigator.vibrate(12); }catch(e){} showOnMap(+nb.dataset.pin); }, 450);
});
// The tap that ends a hold does not also open or close the stop.
export let held = false;
$app.addEventListener("click", e => { if(held){ held = false; e.stopImmediatePropagation(); e.preventDefault(); } }, true);
document.addEventListener("pointermove", e => { if(hold && !hold.fired && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 10) endHold(); });
for(const type of ["pointerup", "pointercancel"]) document.addEventListener(type, endHold);
// The phone's own menu for a long press (copy, select) would open on top of the map.
document.addEventListener("contextmenu", e => { if($root.classList.contains("holding")) e.preventDefault(); });
document.addEventListener("selectionchange", () => { if(hold && hold.fired) clearSelection(); });
export function showOnMap(idx){
  stopOnMap(idx);
  const box = document.querySelector(".mapstage.sketch");
  if(!box) return;
  // The sketch: its badge for that stop pulses.
  box.querySelectorAll(".badge").forEach(b => {
    if(!String(b.dataset.idx || "").split(" ").includes(String(idx))) return;
    b.classList.remove("hit"); void b.getBoundingClientRect(); b.classList.add("hit");
  });
}

// A stop opened or closed (TM6): what it has to say unfolds from its title, and folds back
// before the list is drawn again.
export function toggleStop(id){
  const card = () => { const b = $app.querySelector(`[data-open="${CSS.escape(id)}"]`); return b && b.closest(CARD); };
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
