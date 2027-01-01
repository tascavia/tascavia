import { test } from "node:test";
import assert from "node:assert/strict";
import { groupsIn, chosenIn, programOf, chosenPlan, groupName, withMine } from "../js/program/choices.js";
import { oldStopId } from "../js/trip/ids.js";
import { addAlternative, joinAlternatives, leaveAlternatives, timeGroup, chooseOption, removeStop, moveGroup, renameGroup, choosePlan, updateStop, leaveGroup, addStop, addPlan, removePlan, copyOf, copyStops } from "../js/trip/edit.js";
import { applyChanges, outline, CHANGES } from "../js/trip/changes.js";
import { validateTrip } from "../js/trip/trip.js";
import { diffTrips } from "../js/trip/diff.js";
import { describe } from "../js/screens/history.js";
import { demo, ID } from "./demo.mjs";

const D1 = "2027-05-14", D2 = "2027-05-15", D3 = "2027-05-16";
const stopsOf = (t, date) => t.days.find(d => d.date === date).stops;
const names = {lunch: "Lunch", dinner: "Dinner", other: "Alternatives"};
const n = k => oldStopId("test", "alt", String(k));   // ids of their own kind, the same on every run

// The example's day 1 with "Lunch in Alfama" and two alternatives to it.
function withLunch(){
  let t = demo();
  const ref = {date: D1, plan: null, id: ID("lunch")};
  t = addAlternative(t, ref, {title: "Casa Exemplo", time: "13:00", type: "food", cost: 25}, "Lunch", n(1)).trip;
  t = addAlternative(t, ref, {title: "Mercado Exemplo", time: "13:15", type: "food", cost: 15}, "Ignored", n(2)).trip;
  return t;
}

test("a group: its options in the list's order, the chosen one, what the day goes through", () => {
  const t = withLunch(), list = stopsOf(t, D1);
  const g = groupsIn(list).get("Lunch");
  assert.deepEqual(g.map(s => s.title), ["Casa Exemplo", "Mercado Exemplo", "Lunch in Alfama"]);
  assert.equal(chosenIn(g).title, "Lunch in Alfama", "the stop the group started from is the one chosen");
  assert.deepEqual(programOf(list).map(s => s.title).filter(x => /Exemplo|Alfama/.test(x)), ["Lunch in Alfama"]);
  assert.equal(programOf(list).length, 6, "the day goes through one lunch");
  assert.deepEqual(validateTrip(t).errors, []);
  // A choice on one stop alone is a plain stop; none chosen: still to choose.
  assert.equal(groupsIn([{id: "a", choice: "X"}]).size, 0);
  assert.equal(chosenIn(g.map(({chosen, ...s}) => s)), null);
  assert.equal(programOf(list.map(({chosen, ...s}) => s)).length, 5, "a group to choose: none of it");
  // Two chosen (two phones chose apart): the first by time, the same everywhere.
  assert.equal(chosenIn(g.map(s => ({...s, chosen: true}))).title, "Casa Exemplo");
  assert.match(validateTrip({...t, days: t.days.map(d => d.date === D1 ? {...d, stops: d.stops.map(s => s.choice ? {...s, chosen: true} : s)} : d)}).warnings.join(), /3 options of "Lunch" are chosen/);
  assert.match(validateTrip({...t, days: t.days.map(d => d.date === D1 ? {...d, stops: d.stops.map(s => s.choice ? {...s, chosen: "yes"} : s)} : d)}).errors.join(), /chosen: must be true, or left out/);
});

test("choosing another option, removing options, moving one or the whole group", () => {
  const t = withLunch();
  const chosen = chooseOption(t, {date: D1, plan: null, id: n(2)});
  assert.deepEqual(stopsOf(chosen, D1).filter(s => s.chosen).map(s => s.title), ["Mercado Exemplo"]);
  assert.deepEqual(stopsOf(t, D1).filter(s => s.chosen).map(s => s.title), ["Lunch in Alfama"], "the trip given is untouched");
  // The chosen one removed: to choose. Left with one option: a plain stop again.
  const less = removeStop(chosen, {date: D1, plan: null, id: n(2)});
  assert.equal(chosenIn(groupsIn(stopsOf(less, D1)).get("Lunch")), null);
  const one = removeStop(less, {date: D1, plan: null, id: n(1)});
  const lunch = stopsOf(one, D1).find(s => s.title === "Lunch in Alfama");
  assert.equal(lunch.choice, undefined);
  assert.equal(lunch.chosen, undefined);
  // The whole group to day 2; or one option alone, out of its group.
  const all = moveGroup(t, {date: D1, plan: null}, "Lunch", {date: D2, plan: null});
  assert.equal(groupsIn(stopsOf(all, D1)).size, 0);
  assert.deepEqual(groupsIn(stopsOf(all, D2)).get("Lunch").map(s => s.title).sort(), ["Casa Exemplo", "Lunch in Alfama", "Mercado Exemplo"]);
  const casa = stopsOf(t, D1).find(s => s.id === n(1));
  const away = updateStop(t, {date: D1, plan: null, id: n(1)}, leaveGroup(casa), {date: D2, plan: null}).trip;
  assert.equal(stopsOf(away, D2).find(s => s.id === n(1)).choice, undefined);
  assert.equal(groupsIn(stopsOf(away, D1)).get("Lunch").length, 2);
});

test("a group renamed: every option, the chosen one kept; never to a name the day has", () => {
  const t = withLunch(), at = {date: D1, plan: null};
  const out = renameGroup(t, at, "Lunch", "  Pranzo ");
  assert.deepEqual(groupsIn(stopsOf(out, D1)).get("Pranzo").map(s => s.id).sort(), [ID("lunch"), n(1), n(2)].sort());
  assert.equal(groupsIn(stopsOf(out, D1)).has("Lunch"), false);
  assert.equal(chosenIn(groupsIn(stopsOf(out, D1)).get("Pranzo")).id, chosenIn(groupsIn(stopsOf(t, D1)).get("Lunch")).id);
  assert.equal(stopsOf(t, D1).find(s => s.id === n(1)).choice, "Lunch");   // the trip given untouched
  assert.equal(validateTrip(out).errors.length, 0);
  assert.deepEqual(renameGroup(t, at, "Lunch", "Lunch"), t, "the same name: nothing changes");
  const two = addAlternative(t, {date: D1, plan: null, id: ID("se")}, {title: "On foot", time: "10:00"}, "Morning", n(3)).trip;
  assert.throws(() => renameGroup(two, at, "Lunch", "Morning"), /already has a group/);
  assert.throws(() => renameGroup(t, at, "Lunch", " "), /needs a name/);
  assert.throws(() => renameGroup(t, at, "Dinner", "Cena"), /no group/);
});

test("a name for a new group: lunch or dinner from the time of a place to eat, never one the list has", () => {
  assert.equal(groupName({time: "13:00", type: "food"}, names, []), "Lunch");
  assert.equal(groupName({time: "20:30", type: "food"}, names, []), "Dinner");
  assert.equal(groupName({time: "10:00", type: "museum"}, names, []), "Alternatives");
  assert.equal(groupName({time: "13:00", type: "food"}, names, [{choice: "Lunch"}]), "Lunch 2");
});

test("the plan a day goes with: chosen in the trip, else the first", () => {
  const t = demo(), d = t.days.find(x => x.date === D3);
  assert.equal(chosenPlan(d).id, d.plans[0].id);
  const second = d.plans[1].id, out = choosePlan(t, D3, second);
  assert.equal(chosenPlan(out.days.find(x => x.date === D3)).id, second);
  assert.deepEqual(out.days.find(x => x.date === D3).plans.filter(p => p.chosen).map(p => p.id), [second]);
  assert.deepEqual(validateTrip(out).errors, []);
  assert.throws(() => choosePlan(t, D1, "x"), /no plan/);
});

test("an assistant sees the groups in the outline, adds an option, chooses one: the others lose it", () => {
  const t = withLunch();
  const text = outline(t);
  assert.match(text, /\] 14:00 Lunch in Alfama \(food, Lunch: chosen,/);
  assert.match(text, /\] 13:00 Casa Exemplo \(food, Lunch: option,/);
  const changes = list => ({format: CHANGES, trip: "demo-lisbon", changes: list});
  const r = applyChanges(t, changes([
    {add: {day: D1, stop: {time: "13:30", title: "Tasca Exemplo", type: "food", choice: "Lunch", chosen: true}}},
    {add: {day: D1, stop: {time: "20:00", title: "Alone", choice: "Dinner"}}}
  ]));
  assert.equal(r.ok, true, String(r.errors));
  const list = stopsOf(r.trip, D1);
  assert.deepEqual(list.filter(s => s.chosen).map(s => s.title), ["Tasca Exemplo"]);
  assert.equal(groupsIn(list).get("Lunch").length, 4);
  assert.equal(list.find(s => s.title === "Alone").choice, undefined, "a choice on one stop alone is a plain stop");
  const set = applyChanges(t, changes([{update: {day: D1, stop: n(1), set: {chosen: true}}}]));
  assert.deepEqual(stopsOf(set.trip, D1).filter(s => s.chosen).map(s => s.id), [n(1)]);
});

test("the history says choices in words", () => {
  const t = withLunch();
  const lines = describe(diffTrips(t, chooseOption(t, {date: D1, plan: null, id: n(2)})));
  assert.deepEqual(lines, ["Lunch: Mercado Exemplo chosen"]);
  const fresh = describe(diffTrips(demo(), withLunch()));
  assert.ok(fresh.includes("Lunch: 2 alternatives"), fresh.join(" | "));
});

test("only for me: my option chosen and marked, the group's marked; the trip never changed", () => {
  const t = withLunch(), stops = stopsOf(t, D1), before = JSON.stringify(stops);
  assert.equal(withMine(stops, new Set()), stops, "none of mine: the same list");
  assert.equal(withMine(stops, new Set([ID("lunch")])), stops, "mine is the group's: nothing to show");
  const mine = withMine(stops, new Set([n(2)]));
  const lunch = mine.filter(s => s.choice === "Lunch");
  assert.deepEqual(lunch.map(s => [s.title, !!s.chosen, !!s.mine, !!s.theirs]).sort(),
    [["Casa Exemplo", false, false, false], ["Lunch in Alfama", false, false, true], ["Mercado Exemplo", true, true, false]]);
  assert.ok(programOf(mine).some(s => s.title === "Mercado Exemplo") && !programOf(mine).some(s => s.title === "Lunch in Alfama"), "the day goes through mine");
  assert.equal(JSON.stringify(stops), before);
  // My option deleted: its id names nothing, the group's shows.
  assert.equal(withMine(stops, new Set(["gone"])), stops);
});

test("a stop copied: all it says of the place, never its id nor its group; booked only for its own day (CP1–CP2)", () => {
  const s = {id: ID("lunch"), title: "Museum Exemplo", time: "10:00", type: "museum", booking: "booked", cost: 18, closed: ["mon"], address: "Rua Exemplo 1, Lisboa", lat: 38.7, lng: -9.1,
    links: [{url: "https://museum.example/tickets"}], text: "The globes.", choice: "Morning", chosen: true, local: "Museu"};
  const {id, choice, chosen, booking, ...same} = s, was = structuredClone(s);
  assert.deepEqual(copyOf(s), {...same, booking: "required"}, "on another day, still to book");
  assert.deepEqual(copyOf(s, {sameDay: true}), {...same, booking: "booked"});
  assert.equal(copyOf({...s, booking: "advised"}).booking, "advised");
  assert.ok(!("booking" in copyOf({title: "A walk", time: "10:00"})));
  copyOf(s).links[0].url = "changed";
  assert.deepEqual(s, was, "the stop copied is not touched");
  // Put on another day, on its own or beside one of its stops: two stops from then on.
  const t = demo(), from = stopsOf(t, D1).find(x => x.id === ID("castelo"));
  const alone = addStop(t, {date: D2, plan: null}, copyOf(from)), near = addAlternative(t, {date: D2, plan: null, id: ID("pasteis", D2)}, copyOf(from), "Alternatives");
  for(const out of [alone, near]){
    assert.deepEqual(validateTrip(out.trip).errors, []);
    assert.notEqual(out.ref.id, from.id);
    assert.deepEqual(stopsOf(out.trip, D1), stopsOf(t, D1), "the day it came from is as it was");
    assert.equal(stopsOf(out.trip, D2).find(x => x.id === out.ref.id).title, from.title);
  }
  assert.deepEqual(stopsOf(near.trip, D2).filter(x => x.choice === "Alternatives").map(x => [x.title, !!x.chosen]).sort(), [[from.title, false], ["Pastéis de Belém", true]].sort(), "the day still goes where it went");
});

test("an alternative day by hand: a day's stops copied into a plan, ids of their own, groups and bookings kept; taken away, a plain day again (PA1–PA4)", () => {
  const t = withLunch(), day = stopsOf(t, D1), booked = {...day[0], booking: "booked"}, copies = copyStops([booked, ...day.slice(1)], {sameDay: true});
  assert.deepEqual(copies.map(({id, ...s}) => s), [booked, ...day.slice(1)].map(({id, ...s}) => s), "the same day: all as it is, what was chosen too");
  assert.equal(new Set([...copies, ...day].map(s => s.id)).size, copies.length + day.length, "every copy has an id of its own");
  assert.equal(copyStops([booked])[0].booking, "required", "another day's: still to book");
  const made = addPlan(t, D1, {name: "If it rains", stops: copies}, "As planned"), d = made.trip.days.find(x => x.date === D1);
  assert.deepEqual(validateTrip(made.trip).errors, []);
  assert.deepEqual(d.plans.map(p => [p.name, p.stops.length]), [["As planned", day.length], ["If it rains", day.length]]);
  assert.equal(chosenPlan(d).name, "As planned", "the day goes where it went");
  assert.deepEqual(d.plans[0].stops, day);
  assert.equal(programOf(d.plans[1].stops).length, programOf(day).length);
  const back = removePlan(made.trip, D1, made.id);
  assert.deepEqual(back.trip, t, "taken away: the day as it was");
});

/* ---------- a stop already there, in and out of the alternatives (P9, P10) ---------- */
const STOPS = [["a", "09:00"], ["b", "12:30"], ["c", "14:00"], ["e", "16:00"], ["d", "evening"]];
const three = (change = () => {}) => { const t = {days: [{date: "2027-05-14", stops: STOPS.map(([id, time]) => ({id, title: id.toUpperCase(), time, cost: 3}))}, {date: "2027-05-15", stops: [{id: "z", title: "Z"}]}]}; change(t.days[0].stops); return t; };
const AT = id => ({date: "2027-05-14", plan: null, id}), said = t => t.days[0].stops.map(s => `${s.id} ${s.time}${s.choice ? ` ${s.choice}${s.chosen ? "*" : ""}` : ""}`).join(", ");

test("a stop made an alternative to another: the other is the one chosen, each keeps its hour (P10)", () => {
  const t = three(), before = JSON.stringify(t), out = joinAlternatives(t, AT("b"), "c", "Lunch");
  assert.equal(said(out), "a 09:00, b 12:30 Lunch, c 14:00 Lunch*, e 16:00, d evening");
  assert.equal(JSON.stringify(t), before, "the trip given is left alone");
  assert.deepEqual(out.days[0].stops[1], {id: "b", title: "B", time: "12:30", cost: 3, choice: "Lunch"}, "all it had is there");
  assert.deepEqual(programOf(out.days[0].stops).map(s => s.id), ["a", "c", "e", "d"], "the day goes where it went");
  // At another hour, in its place in the day; an hour of any kind.
  assert.equal(said(joinAlternatives(t, AT("b"), "c", "Lunch", "17:15")), "a 09:00, c 14:00 Lunch*, e 16:00, b 17:15 Lunch, d evening");
  assert.equal(said(joinAlternatives(t, AT("b"), "d", "Evening")), "a 09:00, b 12:30 Evening, c 14:00, e 16:00, d evening Evening*");
  // Into a group there is: its name, and its choice as it was.
  const two = joinAlternatives(out, AT("e"), "c", "another name");
  assert.equal(said(two), "a 09:00, b 12:30 Lunch, c 14:00 Lunch*, e 16:00 Lunch, d evening");
  // From a group to another: the one it leaves, with one left, is a plain stop.
  assert.equal(said(joinAlternatives(out, AT("b"), "a", "Morning")), "a 09:00 Morning*, b 12:30 Morning, c 14:00, e 16:00, d evening");
  assert.equal(said(joinAlternatives(out, AT("c"), "a", "Morning")), "a 09:00 Morning*, b 12:30, c 14:00 Morning, e 16:00, d evening", "the one chosen too");
  assert.equal(said(joinAlternatives(out, AT("b"), "c", "Lunch")), said(out), "there already: nothing");
  for(const [id, to, name] of [["b", "b", "x"], ["b", "z", "x"], ["q", "b", "x"], ["b", "c", " "]]) assert.throws(() => joinAlternatives(t, AT(id), to, name));
});

test("a stop out of the alternatives: a stop of its own, at its hour; with one left there is no group (P9)", () => {
  const group = three(s => { for(const k of [1, 2, 3]) s[k].choice = "Lunch"; s[2].chosen = true; });
  assert.equal(said(leaveAlternatives(group, AT("b"))), "a 09:00, b 12:30, c 14:00 Lunch*, e 16:00 Lunch, d evening");
  assert.equal(said(leaveAlternatives(group, AT("c"))), "a 09:00, b 12:30 Lunch, c 14:00, e 16:00 Lunch, d evening", "the one chosen: the others, to choose");
  assert.equal(said(leaveAlternatives(leaveAlternatives(group, AT("b")), AT("e"))), said(three()), "as if there had never been a group");
  assert.throws(() => leaveAlternatives(group, AT("a")), /no option/);
  // In and out again: as it was.
  assert.deepEqual(leaveAlternatives(joinAlternatives(three(), AT("b"), "c", "Lunch"), AT("b")), three());
});

/* ---------- carried to another place of the day (DR3, DR6) ---------- */
test("a stop to another hour and another place: among those its hour allows, the one asked for; its id and all it had with it", () => {
  const t = three(), to = (id, time, before) => said(updateStop(t, AT(id), {...t.days[0].stops.find(s => s.id === id), time}, {...AT(id), before}).trip);
  assert.equal(to("b", "15:00", "e"), "a 09:00, c 14:00, b 15:00, e 16:00, d evening");
  assert.equal(to("b", "14:00", "c"), "a 09:00, b 14:00, c 14:00, e 16:00, d evening", "at the same hour as another, before it");
  assert.equal(to("b", "14:00", "e"), "a 09:00, c 14:00, b 14:00, e 16:00, d evening", "or after");
  assert.equal(to("a", "23:30", null), "b 12:30, c 14:00, e 16:00, d evening, a 23:30", "the last");
  assert.equal(to("b", "08:00", "e"), "b 08:00, a 09:00, c 14:00, e 16:00, d evening", "another hour chosen meanwhile: where it is");
  const same = three(s => { s[2].time = "12:30"; });
  assert.equal(said(updateStop(same, AT("c"), same.days[0].stops[2], {...AT("c"), before: "b"}).trip), "a 09:00, c 12:30, b 12:30, e 16:00, d evening", "its hour as it was, its place not");
  assert.equal(said(updateStop(t, AT("b"), {...t.days[0].stops[1], title: "New"}).trip), said(t), "without a place asked for, it stays in its own");
  assert.equal(JSON.stringify(t), JSON.stringify(three()), "the trip given is left alone");
});

test("a group of alternatives to another hour, all of it (DR6): each as far from the others as it was, its choice with it", () => {
  const lunch = (change = () => {}) => three(s => { for(const k of [1, 2]) s[k].choice = "Lunch"; s[2].chosen = true; change(s); });
  const t = lunch();
  assert.equal(said(timeGroup(t, {...AT("c"), before: null}, "21:00")), "a 09:00, e 16:00, b 19:30 Lunch, d evening, c 21:00 Lunch*", "an hour and a half before, still");
  assert.equal(said(timeGroup(t, {...AT("c"), before: "a"}, "08:00")), "b 06:30 Lunch, c 08:00 Lunch*, a 09:00, e 16:00, d evening");
  assert.equal(said(timeGroup(t, {...AT("c"), before: "a"}, "01:00")), "b 00:00 Lunch, c 01:00 Lunch*, a 09:00, e 16:00, d evening", "never before the day begins");
  assert.equal(said(timeGroup(lunch(s => { s[1].time = "14:00"; }), {...AT("c"), before: "d"}, "17:00")), "a 09:00, e 16:00, b 17:00 Lunch, c 17:00 Lunch*, d evening", "at the same hour: in their order");
  // One without an hour, or all: at the hour asked.
  assert.equal(said(timeGroup(lunch(s => { delete s[1].time; }), {...AT("c"), before: "d"}, "17:00")), "a 09:00, e 16:00, b 17:00 Lunch, c 17:00 Lunch*, d evening");
  assert.equal(said(timeGroup(lunch(s => { delete s[2].time; }), {...AT("c"), before: "d"}, "17:00")), "a 09:00, e 16:00, b 17:00 Lunch, c 17:00 Lunch*, d evening");
  assert.equal(JSON.stringify(t), JSON.stringify(lunch()), "the trip given is left alone");
  assert.throws(() => timeGroup(t, AT("a"), "10:00"), /no option/); assert.throws(() => timeGroup(t, AT("nobody"), "10:00"), /no option/);
});
