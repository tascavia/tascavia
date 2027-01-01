// What is done on a day (design/README.md G2–G7, P1–P2, T1–T10, SM7–SM10): looking at and
// choosing an alternative or a plan (only for me or for the group), the small menus of a
// tick, of a stop and of the day, the group's marks, About this stop and this day, the
// forms of a stop and of an expense. A screen module.

import { $app, S, scrollToY, scrollTop, scroller, refocus, render, versions } from "./shell.js";
import { addAlternative, addExpense, addStop, chooseOption, choosePlan, joinAlternatives, leaveAlternatives, leaveGroup, moveGroup, removeExpense, removeStop, renameGroup, timeGroup, updateExpense, updateStop } from "../trip/edit.js";
import { addPrivate, atStop, followStops, removePrivate, setAtStop, unlinkStop, updatePrivate } from "../trip/private.js";
import { addPlanHere, applyEdit, currentPlace, deleteDay, editDay, editable, editorBase, findPositions, goToDay, isLocked, moveDay, ownerNow, privOf, readOnly, stopsOfDay, withDay } from "./session.js";
import { ask } from "../ui/ask.js";
import { canChange, dayCtx, isUnplaced, lookOf, planOf, stopCtx } from "./day.js";
import { chosenIn, chosenPlan, groupName, groupOf, groupsIn, programOf, tidyGroups } from "../program/choices.js";
import { minutesOf } from "../program/parts.js";
import { askTime } from "../ui/clock.js";
import { hourOf } from "./hour.js";
import { hourBetween, hoursAround, listsOf } from "../program/days.js";
import { dayFacts, stopFacts } from "../trip/facts.js";
import { EDIT } from "./icons.js";
import { dayMenuItems, showDayAbout, showStopAbout, stopMenuItems, tickMenu } from "./actions.js";
import { esc, hhmm, namesShort } from "../context/util.js";
import { keepPlace } from "../ui/motion.js";
import { localCurrency, money, moneyOptions, shortDay, tripToday } from "./costs.js";
import { openExpenseEditor, openStopEditor } from "./editor.js";
import { openMenu } from "../ui/menu.js";
import { peopleOf, storyIn, versionList } from "./past.js";
import { tripMembers } from "../context/share.js";
import { setDone, setSkipped, tickOf, withGroupMark } from "../program/marks.js";
import * as store from "../context/store.js";
import { syncSoon } from "./sync.js";
import { cityVar, nameOf } from "./shell.js";
import { barBottom } from "./strip.js";
import { showOnMap } from "./day-taps.js";
import { t } from "../context/i18n.js";

import { toast } from "../ui/message.js";
import { saveUi, trip } from "./shell.js";
import { saveState } from "./session.js";
import { timeText } from "./day.js";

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
export async function tickMenuAt(btn, id){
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

// An opened stop's ⋯ (SM7, T9): Show on the map · Edit · Skip (only me · by the group) · Add an alternative · Copy to… · About · Delete.
export async function stopMenu(btn){
  const key = btn.dataset.stopMore, c = stopCtx.get(key);
  if(!c) return;
  const me = S.account && S.account.handle, shared = groupMarks();
  const groupSkipped = c.skipped && tickOf(key, S.state, S.rec.group, me, "skipped").mark === "group";
  const pick = await openMenu({anchor: btn, label: t("actionsOf", {s: c.s.title}),
    items: stopMenuItems({can: c.can, skipped: c.skipped, groupSkipped, shared, who: shared ? othersShort() : ""})});
  if(!pick) return;
  const sel = `[data-stop-more="${CSS.escape(key)}"]`;
  if(pick === "about") return aboutStop(key);
  if(pick === "map") return showOnMap(c.pin);
  if(!editable()) return;
  if(pick === "edit") return editStop(c.s.id);
  if(pick === "alt") return addAlternativeHere(c.s.id);
  if(pick === "out") return leaveHere(c.s);
  if(pick === "copy") return copyHere(c.s.id);
  if(pick === "delete") return deleteHere(c.s);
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

// The night's ⋯: Edit, in the day's form, where one sleeps already open.
export async function nightMenu(btn){
  const pick = await openMenu({anchor: btn, label: btn.getAttribute("aria-label"), items: [{id: "edit", label: t("editStop"), icon: EDIT}]});
  if(pick === "edit") editDay("stay");
}

// The day's ⋯ (SM9): Edit the day · Add an alternative day · Move the day · All descriptions in full · About this day · Delete.
export async function dayMenu(btn){
  const c = dayCtx;
  if(!c) return;
  const pick = await openMenu({anchor: btn, label: t("dayActions"),
    items: dayMenuItems({can: {edit: !isLocked(S.rec) && !readOnly(), expand: c.anyText, remove: trip().days.length > 1}, unplaced: hereList().list.filter(s => isUnplaced(s, true)).length, expanded: !!S.ui.expandAll})});
  if(pick === "edit-day") return editDay();
  if(pick === "add-plan") return addPlanHere();
  if(pick === "move-day") return moveDay();
  if(pick === "find-pos") return findPositions(null, true);
  if(pick === "about-day") return aboutDay();
  if(pick === "delete-day") return deleteDay();
  if(pick === "expand"){
    S.ui.expandAll = !S.ui.expandAll;
    S.openStops.clear();
    saveUi();
    render();
    refocus("[data-day-more]");
  }
}

// A field of a stop as it is at a version, in words; "" when there is nothing to say. Of the
// open trip, or of `tr`. A sunset by its name only: its hour is of the day on screen.
export const wasIn = (field, {date, stop}, tr) => field === "moved" ? nameOf(date) : field === "time" ? stop.time ? timeText(stop.time, null) : "" : field === "title" ? stop.title
  : field === "cost" ? typeof stop.cost === "number" ? stop.cost ? money(stop.cost, stop.currency || localCurrency(tr)) : t("free") : ""
  : field === "booking" ? stop.booking ? t("booking_" + stop.booking).toLowerCase() : "" : "";

export function aboutStop(key){
  const c = stopCtx.get(key), rec = S.rec, me = S.account && S.account.handle;
  if(!c) return;
  showStopAbout({title: c.s.title, sub: [shortDay(c.day.date), c.s.time ? timeText(c.s.time) : ""].filter(Boolean).join(" · "),
    facts: stopFacts({key, stop: c.s, state: S.state, group: rec.group, me}), cost: c.cost,
    story: storyIn(rec, {stop: c.s.id}), authors: versionList(rec), was: wasIn, me, people: peopleOf(rec)});
}

export function aboutDay(){
  const c = dayCtx, rec = S.rec, me = S.account && S.account.handle;
  if(!c) return;
  showDayAbout({title: c.title, sub: c.sub, facts: dayFacts({items: c.items, state: S.state, group: rec.group, me}), weather: c.weather, light: c.light,
    shared: !!(rec.share && rec.share.shared), story: storyIn(rec, {date: c.d.date}), authors: versionList(rec), me});
}

// A stop's name by its key in the ticks (the day's date, the plan, the stop).
function stopTitleOf(key){
  const el = $app.querySelector(`[data-tick="${CSS.escape(key)}"]`), st = el && el.closest(".stop"), n = st && st.querySelector(".tt .tap, .tt");
  return n ? n.textContent.trim() : "";
}

// Whoever else will see a change of the trip's programme: null when nobody else has the
// trip; [] when they cannot be known now (offline, slow).
export async function othersOnTrip(rec = S.rec){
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
export async function sureForAll(title, change){
  const others = await othersOnTrip();
  if(others === null) return true;
  const text = [change, others.length ? t("altConfirmShared", {who: others.join(", ")}) : t("altConfirmSharedAnyone")];
  return (await ask({title, text, actions: [{id: "no", label: t("cancel")}, {id: "yes", label: t("altForAll"), kind: "primary"}]})) === "yes";
}

// Whether the trip's programme can be changed here: locked, or shared to read only, says why.
export function mayChange(){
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
export function lookAt(change){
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

export async function chooseHere(id, anchor){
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
export async function choosePlanHere(pid, anchor){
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
// "Choose" on what is looked at: done, the look ends (cancelled, it stays). `sel`: the card of
// what was looked at, kept where it was on the screen, the focus on its circle, or on its name
// when its group closed on it.
export let choosing = Promise.resolve();
export function chooseLooked(fn, id, sel, anchor){
  const back = keepPlace(() => cardOf(sel), PAGE);
  choosing = choosing.then(async () => {
    try{ if(await fn(id, anchor)) S.look = null; }
    catch(e){ toast(String(e && e.message || e)); }
    render();
    back();
    if(sel) refocus(`${sel} :is([data-choose], [data-open])`);
  });
}
// The page's scroll, for what keeps its place on the screen (js/ui/motion.js, keepPlace).
// Keeping a place (TM12) near the bottom: a group closing there would make the page shorter
// than the place needs, and the browser would pull it down. The page keeps the height it
// needs while this day is shown; another page or day lets it go.
let roomHeld = null;
export const PAGE = {top: () => scrollTop(), to: y => {
  const max = scroller ? scroller.scrollHeight - scroller.clientHeight : document.documentElement.scrollHeight - innerHeight;
  if(y > max + 0.5){ $app.style.minHeight = Math.ceil($app.offsetHeight + y - max) + "px"; roomHeld = location.hash; }
  scrollToY(y);
}, free: () => {
  // The room no longer needed goes, nothing on the screen moving.
  if(!$app.style.minHeight) return;
  const y = scrollTop();
  $app.style.minHeight = "";
  roomHeld = null;
  if(scrollTop() !== y) PAGE.to(y);
}};
export const roomIsHeld = () => roomHeld !== null && roomHeld === location.hash;
// On another page or day, the height held for a place is let go.
export function releaseRoom(){ if(roomHeld !== null && roomHeld !== location.hash){ $app.style.minHeight = ""; roomHeld = null; } }
// The card of what `sel` finds on the page: the stop, or the day's item it is in.
export const cardOf = sel => { const e = sel && $app.querySelector(sel); return e ? e.closest(".stop, .stops > li") || e : null; };

// My option of a group, or none (the group's): in my marks, never in the trip.
export function setMine(options, s){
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

// An option out of its group (P9): a stop of its own in the day, at its hour. With Undo.
async function leaveHere(s){
  if(!mayChange()) return;
  const {ref} = hereList();
  await applyEdit(tr => ({trip: leaveAlternatives(tr, {...ref, id: s.id})}), "altLeft", {s: s.title}, undefined, {undo: true}).catch(err => toast(String(err.message || err)));
  inSight(s.id);
}
// A card after a change moved it: left where it is if it is in sight, else brought up under the bar.
export function inSight(id){
  const card = $app.querySelector(`[data-sid="${CSS.escape(id)}"]`), r = card && card.getBoundingClientRect();
  if(r && (r.top < barBottom() || r.top > innerHeight - 120)) scrollToY(Math.max(0, scrollTop() + r.top - barBottom() - 12));
  return card;
}

// "Copy to…" (CP1–CP4): the form filled in with the stop, on another day; there on its own,
// or as an alternative to one of that day's. Then the day it went to, with the plan it is in.
function copyHere(id){
  if(!editable()) return;
  const {here, list} = hereList();
  const s = list.find(x => x.id === id);
  if(!s) return;
  openStopEditor({...editorBase(), money: moneyOptions(), dayIndex: here.dayIndex, planId: here.planId, copy: s,
    onSave: ({stop, date, plan, newDay, priv: paid, beside}) => applyEdit(tr => {
      const there = beside && listsOf(tr).find(l => l.date === date && (l.plan || null) === (plan || null)).stops, near = there && there.find(x => x.id === beside);
      const out = near ? addAlternative(tr, {date, plan, id: beside}, stop, groupName(near, {lunch: t("altLunch"), dinner: t("altDinner"), other: t("altOther")}, there))
        : addStop(withDay(tr, newDay), {date, plan}, stop);
      return {trip: out.trip, priv: paid ? setAtStop(privOf(), out.trip, ownerNow(), {date, stop: out.ref.id, title: stop.title}, paid, null) : undefined};
    }, "stopCopied", {d: nameOf(date)}, "privAdded", {form: true})
      .then(() => goToDay(date, plan)).catch(err => toast(String(err.message || err)))});
}

export function editStop(stopId){
  if(!editable()) return;
  const here = currentPlace(), on = trip();
  const d = on.days[here.dayIndex];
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
      }, "stopSaved", {}, "privSaved", {form: true, on}).catch(err => toast(String(err.message || err)));
    }});
}

// A stop's time, from the stop itself (TI7). The stop goes where its hour is, and stays in sight.
export async function timeHere(key){
  const c = stopCtx.get(key);
  if(!c || !c.can.edit) return;
  const put = await askHour(c.s.id);
  inSight(put ? await put() : c.s.id);
  const b = $app.querySelector(`[data-stop-time="${CSS.escape(key)}"]`);
  if(b) b.focus({preventScroll: true});
}

/**
 * The hour of a stop of the open day, asked in its window, with what it would mean (TI8). `whole`: of the group it is an option of, all of it. Carried
 * there (DR4): `time`, the one to begin from; `before`, the stop it was put before (null: after the last); `beside`, or the one it was put on.
 * @returns {Promise<null|(() => Promise<string>)>} null: as it was. Else what does it, saved with Undo: it gives the id of the stop to keep in sight
 */
export async function askHour(id, {time, whole = false, before, beside} = {}){
  const {here, d, ref, list} = hereList(), on = S.rec.trip, stop = list.find(s => s.id === id), g = groupOf(stop), other = id_ => list.find(s => s.id === id_);
  if(!stop) return null;
  const program = programOf(list), me = whole ? s => groupOf(s) === g : s => s === stop, title = whole ? g : stop.title;
  // Without an hour yet: an hour after the stop before it.
  const now = minutesOf(time) ?? minutesOf(stop.time) ?? hourBetween(hoursAround(program, Math.max(0, program.indexOf(stop)))[0], null);
  // The stop before or after may be taken too: this one an alternative to it, at whatever hour (P10). Not one of its own group, nor a group by a stop.
  const got = await askTime({value: hhmm(now), title, line: cityVar(d.city), yes: {taken: t("altAt")}, taken: beside,
    ...hourOf({trip: on, dayIndex: here.dayIndex, plan: here.planId ? d.plans.find(p => p.id === here.planId) : null, list: program.includes(stop) ? program : [...program, stop], stop, me, beside: other(beside),
      take: s => !whole && !!s.id && !(groupOf(s) && groupOf(s) === g)})});
  if(!got || (!got.taken && got.time === stop.time && before === undefined)) return null;
  const save = (edit, ...said) => applyEdit(tr => ({trip: edit(tr)}), ...said, undefined, {undo: true, on}).catch(err => toast(String(err.message || err)));
  return async () => {
    if(got.taken){
      const to = other(got.taken), name = groupsIn(list).has(groupOf(to)) ? groupOf(to) : groupName(to, {lunch: t("altLunch"), dinner: t("altDinner"), other: t("altOther")}, list);
      await save(tr => joinAlternatives(tr, {...ref, id}, to.id, name, got.time), "altJoined", {s: title, o: to.title});
      return to.id;   // the group is where the day goes: there
    }
    await save(tr => whole ? timeGroup(tr, {...ref, id, before}, got.time) : updateStop(tr, {...ref, id}, {...stop, time: got.time}, {...ref, before}).trip, "timeSaved", {s: title, t: got.time});
    return id;
  };
}

// A stop out of the trip, asking first; what was paid there privately stays, under its own name.
async function deleteHere(s){
  const ref = {...hereList().ref, id: s.id};
  const answer = await ask({title: t("deleteStopTitle"), text: t("deleteStopText", {t: s.title}),
    actions: [{id: "no", label: t("cancel")}, {id: "yes", label: t("deleteStop"), kind: "danger"}]});
  if(answer === "yes") await applyEdit(tr => ({trip: removeStop(tr, ref), priv: unlinkStop(privOf(), ref.date, ref.id)}), "stopDeleted").catch(err => toast(String(err.message || err)));
}

// An expense outside the stops, of the trip or private: a new one, or the one with
// this id. Changing which it is moves it from one list to the other.
export function editExpense(id, isPrivate = false){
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
    }, x ? "expenseSaved" : "expenseAdded", {}, x ? "privSaved" : "privAdded", {on: tr}).catch(fail),
    onDelete: () => applyEdit(cur => isPrivate ? {trip: cur, priv: removePrivate(privOf(), cur, x.id)} : {trip: removeExpense(cur, x.id)},
      "expenseDeleted", {}, "privDeleted").catch(fail)});
}

/* ---------- the trip as a file ---------- */
