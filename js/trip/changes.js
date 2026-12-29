// Changes to a trip written by an AI assistant: instead of the whole file again, a
// short list of what to add, change, move or remove. The assistant gets an outline of
// the trip (outline), answers with a changes file, and the app applies it as one new
// version (applyChanges). Far fewer tokens both ways, and nothing else of the trip can
// be lost by accident. No DOM here.
//
//   {"format": "travel-in-my-pocket/changes", "trip": "<trip id>", "from": "<version id>", "changes": [
//     {"add":    {"day": "2027-04-10", "plan": "<plan id, on days with plans>", "stop": {…a stop…}}},
//     {"update": {"day": "2027-04-10", "stop": "<stop id>", "set": {"time": "10:00", "tag": null},
//                 "to": {"day": "2027-04-11"}}},
//     {"remove": {"day": "2027-04-10", "stop": "<stop id>"}},
//     {"setDay": {"day": "2027-04-10", "set": {"title": "…", "city": "…", "stay": …, "notes": […]}}},
//     {"addDay": {…a day…}},
//     {"removeDay": {"day": "2027-04-12"}},
//     {"addPlan": {"day": "2027-04-11", "plan": {"name": "If it rains", "stops": […]}, "first": "Sunny"}},
//     {"setPlan": {"day": "2027-04-11", "plan": "<plan id>", "set": {"name": "…"}}},
//     {"removePlan": {"day": "2027-04-11", "plan": "<plan id>"}},
//     {"setTrip": {"set": {"currency": "JPY"}}},
//     {"addExpense": {"expense": {"title": "Flights", "date": "2027-02-01", "cost": 640, "currency": "EUR"}}},
//     {"setExpense": {"expense": "<expense id>", "set": {"cost": 610}}},
//     {"removeExpense": {"expense": "<expense id>"}},
//     {"addExpense": {"private": true, "expense": {"title": "Souvenirs", "cost": 3000, "date": "2027-04-10", "stop": "<stop id>"}}}
//   ]}
//
// In "set", null removes a field. A stop goes in time order. A day without plans that
// gets one has two: its stops become the first, named by "first"; a day left with one
// plan goes back to plain stops. "from" is the version the outline showed: when the
// trip has changed since, the app applies the changes to that version and joins the
// result with what changed after (js/trip/trips.js joinChanges). "private": true on an
// expense change is for the traveller's private expenses (js/trip/private.js): they change
// on this phone, outside the trip's versions. Everything is checked against FIELDS once
// applied, like any trip file.

import { linksOf, pageName } from "./links/links.js";
import { checkChanges, onlyFields, runChanges, withSet } from "../context/changes.js";
import { isObj } from "../context/schema.js";
import { markKey } from "../program/marks.js";
import { listsOf } from "../program/days.js";
import { FIELDS, FORMAT, validateTrip } from "./trip.js";
import { addStop, updateStop, removeStop, ensureIds, addDay, addPlan, renamePlan, removePlan, addExpense, updateExpense, removeExpense } from "./edit.js";
import { withPrivate, addPrivate, updatePrivate, removePrivate, followStops, unlinkStop } from "./private.js";
import { addedStopId, findStopId } from "./ids.js";
import { groupOf, groupsIn, choose, tidyGroups } from "../program/choices.js";
import { written } from "./words.js";

export const CHANGES = "travel-in-my-pocket/changes";

// What setTrip may change: the rest has its own changes, or is the app's.
const TRIP_SET = Object.keys(FIELDS.trip).filter(k => !FIELDS.trip[k].byApp && !["format", "days", "expenses", "googleMapsKey"].includes(k));

// The stop `ref` chosen: the other options of its group not (an assistant that chooses
// one says only that one).
function chosenAlone(trip, ref){
  const d = trip.days.find(x => x.date === ref.date), l = d.plans ? d.plans.find(p => p.id === (ref.plan || d.plans[0].id)) : d;
  const s = l.stops.find(x => x.id === ref.id);
  if(!s || s.chosen !== true || !groupOf(s)) return trip;
  l.stops = choose(l.stops, s.id);
  return trip;
}

/** Whether a parsed file is a list of changes rather than a whole trip. */
export const isChanges = data => isObj(data) && data.format === CHANGES;

/**
 * The trip in a few lines per day, for an assistant asked to change it: dates, cities,
 * titles, and each stop's id, time, title, kind, way of travelling and cost; then the
 * expenses, and the traveller's private ones when `priv` has any; with `marks` (their
 * ticks: {done, skipped}), each stop they did or skipped says so. Descriptions and
 * positions stay out: the assistant does not need them to say what to change. The trip and
 * the private expenses go through `readable` first (js/trip/words.js): others may have written them.
 */
export function outline(trip, priv = null, marks = null){
  // The traveller's own ticks and skips (js/trip/private.js, "date|plan|id"): where they have
  // been, and what they let go.
  const mark = (d, p, s) => !marks || !s.id ? null : ["done", "skipped"].find(k => marks[k] && marks[k][markKey(d.date, p, s.id)]) || null;
  const stop = (s, list, d, p) => {
    const g = groupOf(s), inGroup = g && groupsIn(list).has(g);
    const extra = [mark(d, p, s), s.type, inGroup && `${g}: ${s.chosen === true ? "chosen" : "option"}`, s.travel && "by " + s.travel, s.booking && "booking " + s.booking, linksOf(s).length && "link " + linksOf(s).map(l => pageName(l.url)).join(" "), s.closed && "closed " + s.closed.join(" "),
      s.cost !== undefined && `cost ${s.cost}${s.currency ? " " + s.currency : ""}`, s.lat === undefined && "no position"].filter(Boolean);
    return `[${s.id}] ${s.time ? s.time + " " : ""}${s.title}${extra.length ? " (" + extra.join(", ") + ")" : ""}`;
  };
  const stay = d => !d.stay ? "" : ` · night: ${typeof d.stay === "string" ? d.stay : d.stay.name}`;
  const n = trip.days.length;
  const lines = [`Trip "${trip.title}", id ${trip.id}${trip.version ? `, version ${trip.version.id}` : ""}, ${n} day${n === 1 ? "" : "s"}${trip.currency ? `, costs in ${trip.currency}` : ""}.`];
  if(marks && ["done", "skipped"].some(k => marks[k] && Object.keys(marks[k]).length))
    lines.push(`"done" and "skipped" are the traveller's own ticks: where they have been, and what they let go.`);
  for(const d of trip.days){
    lines.push("", `${d.date}${d.city ? " · " + d.city : ""}${d.title ? " · " + d.title : ""}${stay(d)}`);
    for(const n of d.notes || []) lines.push(`  note: ${n}`);
    if(d.plans) for(const p of d.plans){ lines.push(`  plan [${p.id}] ${p.name}${p.chosen === true ? " (chosen)" : ""}:`); p.stops.forEach(s => lines.push("    " + stop(s, p.stops, d, p.id))); }
    else d.stops.forEach(s => lines.push("  " + stop(s, d.stops, d, null)));
  }
  if(trip.expenses && trip.expenses.length){
    lines.push("", "Expenses outside the stops:");
    for(const x of trip.expenses) lines.push(`  [${x.id}] ${x.date ? x.date + " " : ""}${x.title}: ${x.cost}${x.currency ? " " + x.currency : ""}`);
  }
  if(priv && priv.expenses.length){
    lines.push("", "Private expenses (the traveller's own, not shared with the trip):");
    for(const x of priv.expenses) lines.push(`  [${x.id}] ${x.date ? x.date + " " : ""}${x.title}: ${x.cost}${x.currency ? " " + x.currency : ""}${x.stop ? ` (at [${x.stop}])` : ""}`);
  }
  return lines.join("\n");
}

/** How to write a changes file, for an assistant: the counterpart of formatBrief. */
export function changesBrief(o = {}){
  const stopFields = Object.keys(FIELDS.stop).filter(n => !FIELDS.stop[n].byApp).join(", ");
  return [
    // A chat linked through the service (MCP, o.tool) gives the changes to a tool.
    o.tool ? `To change an existing trip, give change_trip (or remove_from_trip, to take anything away) ONE JSON object in format "${CHANGES}", listing only what changes:`
      : `To change an existing trip, answer with ONE JSON object in one code block, minified on a single line, then one short line saying it is complete and ready to paste into Tascavia; format "${CHANGES}", listing only what changes:`,
    "",
    `{"format": "${CHANGES}", "trip": "<the trip id>", "from": "<the version in the outline>", "changes": [ … ]}`,
    "",
    `"from" lets the app apply the changes to the trip as you saw it, and join them with what changed on the phone since.`,
    "",
    "Each change is one of:",
    `  {"add": {"day": "YYYY-MM-DD", "stop": {…}}}             a new stop (fields: ${stopFields}); it goes in time order`,
    `  {"update": {"day": "YYYY-MM-DD", "stop": "<id>", "set": {…}}}  changed fields of a stop; null removes a field`,
    `  {"update": {"day": …, "stop": "<id>", "to": {"day": "YYYY-MM-DD"}}}  moves the stop to another day (set may go with it)`,
    `  {"remove": {"day": "YYYY-MM-DD", "stop": "<id>"}}`,
    `  {"setDay": {"day": "YYYY-MM-DD", "set": {…}}}             a day's city, title, stay or notes ("notes": the whole list, as it should be)`,
    `  {"addDay": {…a whole day, as in a trip file…}}`,
    `  {"removeDay": {"day": "YYYY-MM-DD"}}`,
    `  {"addPlan": {"day": "YYYY-MM-DD", "plan": {"name": "…", "stops": [{…}, …]}, "first": "…"}}  an alternative plan for the day (a rainy day, a lazy morning); the traveller picks one. On a day without plans, "first" names the plan made of the stops it has now`,
    `  {"setPlan": {"day": "YYYY-MM-DD", "plan": "<plan id>", "set": {"name": "…"}}}  renames a plan`,
    `  {"removePlan": {"day": "YYYY-MM-DD", "plan": "<plan id>"}}  with one plan left, the day has plain stops again`,
    `  {"setTrip": {"set": {…}}}  the trip's ${TRIP_SET.join(", ")}`,
    `  {"addExpense": {"expense": {"title": "…", "cost": 0, "currency": "EUR", "date": "YYYY-MM-DD"}}}  money spent outside the stops (flights, hotels)`,
    `  {"setExpense": {"expense": "<id>", "set": {…}}}  /  {"removeExpense": {"expense": "<id>"}}`,
    `  "private": true next to "expense", in these three: the traveller's private expenses (shopping, a meal alone), not shared with the trip. A private one paid at a stop has "stop": "<stop id>" and that day as "date"`,
    "",
    `Options for one moment (a meal): stops with the same "choice" ("Lunch"), 2 to 4; "chosen": true on the one the day goes to (the others lose it). Plans only when the whole day changes.`,
    "",
    `On days with plans, add "plan": "<plan id>" next to "day". Use the ids in square brackets from the outline, copied exactly; new stops have none. A new place always has its full address (street, number, postal code, town): the app can find it on the map from that. lat and lng only when looked up or sure of, never guessed. "links": [{"url": "https://…"}] is one web page of the stop, not Google Maps: where to book it, else its own site; only one you found for that very place, never guessed. A cost is what the traveller pays (their share of what is split), in the trip's currency unless the stop says another; write only prices you know.`
  ].join("\n");
}

/**
 * Applies a changes file to a trip, and to its private expenses.
 * @param priv   the private expenses on this phone, or null
 * @param owner  this phone's owner code, for the first private expense
 * @returns {{ok: true, trip: object, priv: object|null, moves: object[], counts: {added, changed, removed}} | {ok: false, errors: string[]}}
 *   moves: for ticks to follow moved stops (see moveMarks in js/trip/trips.js).
 */
export function applyChanges(trip, data, priv = null, owner = ""){
  const wrong = checkChanges(data, trip, {format: CHANGES, noun: "trip"});
  if(wrong.length) return {ok: false, errors: wrong};

  // A trip whose stops still have ids of before gets their own first (js/trip/ids.js): ticks
  // and private expenses follow (moves); an outline from before still names them.
  const ready = ensureIds(trip);
  const at = {trip: ready.trip, priv: followStops(priv, ready.renamed), owner, moves: [...ready.renamed]};
  const {errors, counts} = runChanges(written(data.changes), operationsOn(at));
  if(errors.length) return {ok: false, errors};
  // Stops of a new day or plan get their ids; one copied with its id gets its own. A
  // choice left on one stop alone is a plain stop. A day written wrong is for the check below.
  const out = ensureIds(at.trip, ready.trip).trip;
  for(const d of out.days) for(const l of Array.isArray(d.plans) ? d.plans : [d]) if(l && Array.isArray(l.stops)) l.stops = tidyGroups(l.stops);
  let mine = followStops(at.priv, at.moves);
  if(mine && !mine.expenses.length) mine = null;
  // The result is checked like any trip file.
  const check = validateTrip({...withPrivate(out, mine), format: FORMAT});
  if(!check.ok) return {ok: false, errors: check.errors.map(e => "after the changes, " + e)};
  return {ok: true, trip: out, priv: mine, moves: at.moves, counts};
}

/*
 * The operations of a list of changes, on `at`: {trip, priv, owner, moves}, replaced as
 * they run. Each is the one a person's tap makes (js/trip/edit.js, js/trip/private.js), found
 * by what the assistant wrote; it throws what is wrong, and says what it did to the count.
 */
function operationsOn(at){
  const version = at.trip.version && at.trip.version.id;
  let added = 0;
  const dayOf = date => {
    const d = at.trip.days.find(x => x.date === date);
    if(!d) throw new Error(`there is no day ${date}`);
    return d;
  };
  // The list of a day (and plan): {plan, stops}.
  const listAt = (date, plan) => {
    const d = dayOf(date);
    if(!d.plans) return {plan: null, stops: d.stops};
    const p = plan === undefined ? d.plans[0] : d.plans.find(x => x.id === plan);
    if(!p) throw new Error(`${date} has no plan "${plan}"`);
    return {plan: p.id, stops: p.stops};
  };
  // The stop a change names there, as it is now (an id of before from an old outline: the
  // one it became).
  const stopAt = (date, plan, id) => {
    const l = listAt(date, plan), now = findStopId(at.trip, date, l.plan, l.stops, id);
    if(now === undefined) throw new Error(`there is no stop "${id}" on ${date}${plan ? ` in plan "${plan}"` : ""}`);
    return l.stops.find(s => s.id === now);
  };
  // The expense a change names, among the trip's or the private ones.
  const expenseOf = x => {
    const found = ((x.private ? at.priv && at.priv.expenses : at.trip.expenses) || []).find(e => e.id === x.expense);
    if(!found) throw new Error(`there is no ${x.private ? "private " : ""}expense "${x.expense}"`);
    return found;
  };
  // A private expense paid at a stop names a stop of that day: the expense with its id
  // as it is now.
  const atStop = e => {
    if(e.stop === undefined) return e;
    for(const l of listsOf(at.trip)) if(l.date === e.date){ const id = findStopId(at.trip, e.date, l.plan, l.stops, e.stop); if(id !== undefined) return {...e, stop: id}; }
    throw new Error(`there is no stop "${e.stop}" on ${e.date === undefined ? "the day in \"date\"" : e.date}`);
  };
  const object = (x, name, what = "must be an object") => { if(!isObj(x[name])) throw new Error(`"${name}" ${what}`); return x[name]; };

  return {
    add(x){
      listAt(x.day, x.plan);
      const {id, ...stop} = object(x, "stop");
      const {trip, ref} = addStop(at.trip, {date: x.day, plan: x.plan || null}, stop, version ? addedStopId(version, added++, stop) : undefined);
      at.trip = chosenAlone(trip, ref);
      return "added";
    },
    update(x){
      const old = stopAt(x.day, x.plan, x.stop), to = x.to === undefined ? null : x.to;
      if(to !== null) listAt(to.day, to.plan);
      const ref = {date: x.day, plan: x.plan || null, id: old.id};
      const dest = to ? {date: to.day, plan: to.plan || null} : ref;
      const res = updateStop(at.trip, ref, x.set === undefined ? old : withSet(old, x.set), dest);
      at.trip = chosenAlone(res.trip, res.ref);
      if(to) at.moves.push({date: ref.date, plan: ref.plan, from: ref.id, to: res.ref.id, toDate: dest.date, toPlan: dest.plan});
      return "changed";
    },
    remove(x){
      const {id} = stopAt(x.day, x.plan, x.stop);
      at.trip = removeStop(at.trip, {date: x.day, plan: x.plan || null, id});
      at.priv = unlinkStop(at.priv, x.day, id);
      return "removed";
    },
    setDay(x){
      const d = dayOf(x.day), forbidden = Object.keys(x.set || {}).filter(k => ["date", "stops", "plans"].includes(k));
      if(forbidden.length) throw new Error(`"set" cannot change ${forbidden.join(", ")}: change the stops one by one`);
      const next = withSet(d, x.set);
      at.trip = {...at.trip, days: at.trip.days.map(y => y === d ? next : y)};
      return "changed";
    },
    addDay(x){ at.trip = addDay(at.trip, x); return "added"; },
    // The last day too: a list may take it away and add others. The result is checked.
    removeDay(x){
      const d = dayOf(x.day);
      at.trip = {...at.trip, days: at.trip.days.filter(y => y !== d)};
      return "removed";
    },
    addPlan(x){
      const res = addPlan(at.trip, x.day, object(x, "plan", "must be an object with name and stops"), x.first);
      at.trip = res.trip;
      at.moves.push(...res.marks);
      return "added";
    },
    setPlan(x){
      onlyFields(x.set, ["name"], `"set" can change only the name of a plan: change its stops one by one`);
      at.trip = renamePlan(at.trip, x.day, x.plan, x.set.name);
      return "changed";
    },
    removePlan(x){
      const res = removePlan(at.trip, x.day, x.plan);
      at.trip = res.trip;
      at.moves.push(...res.marks);
      return "removed";
    },
    setTrip(x){
      onlyFields(x.set, TRIP_SET, `"set" can change only ${TRIP_SET.join(", ")} of the trip`);
      at.trip = withSet(at.trip, x.set);
      return "changed";
    },
    addExpense(x){
      const {id, ...expense} = object(x, "expense");
      if(x.private) at.priv = addPrivate(at.priv, at.trip, at.owner, atStop(expense)).priv;
      else at.trip = addExpense(at.trip, expense).trip;
      return "added";
    },
    setExpense(x){
      const old = expenseOf(x), next = withSet(old, x.set);
      if(x.private) at.priv = updatePrivate(at.priv, at.trip, old.id, atStop(next));
      else at.trip = updateExpense(at.trip, old.id, next);
      return "changed";
    },
    removeExpense(x){
      expenseOf(x);
      if(x.private) at.priv = removePrivate(at.priv, at.trip, x.expense);
      else at.trip = removeExpense(at.trip, x.expense);
      return "removed";
    }
  };
}
