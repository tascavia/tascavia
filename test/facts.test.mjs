import { test } from "node:test";
import assert from "node:assert/strict";
import { stopFacts, dayFacts } from "../js/trip/facts.js";

test("a stop's facts (SM8): done by me or with the group, who and when; where its position came from", () => {
  const group = {receive: true, marks: {done: {a: {by: "ugo", at: "2026-12-18T11:05:00Z"}, b: {by: "fra", at: "t"}}, skipped: {}}};
  const state = {done: {a: 1, b: 1, c: 1}, skipped: {d: 1}};
  const f = (key, stop = {}) => stopFacts({key, stop, state, group, me: "fra"});
  assert.deepEqual(f("a").done, {group: true, by: "ugo", at: "2026-12-18T11:05:00Z"});
  assert.deepEqual(f("b").done, {group: true, by: null, at: "t"}, "mine with the group");
  assert.deepEqual([f("c").done, f("c").skipped], [{group: false}, null]);
  assert.deepEqual([f("d").done, f("d").skipped], [null, {group: false}]);
  assert.deepEqual([f("e").done, f("e").skipped], [null, null]);
  assert.equal(stopFacts({key: "a", stop: {}, state, group: {...group, receive: false}, me: "fra"}).done.group, false, "not receiving: theirs not said");
  assert.deepEqual(["https://maps.app.goo.gl/xyz", "https://www.google.com/maps/place/x", "https://example.com/x", "", ""].map((link, i) => f("z", {link, ...(i === 3 ? {lat: 1, lng: 2} : {})}).position),
    ["google", "google", "link", "map", "none"]);
});

test("a day's facts (SM10): the program counted, the alternatives and who goes elsewhere", () => {
  const items = [
    {key: "1", stop: {id: "s1", title: "Museum"}},
    {key: "2", stop: {id: "a", title: "Tasca A", choice: "Lunch", chosen: true}},
    {key: "3", stop: {id: "b", title: "Tasca B", choice: "Lunch"}},
    {key: "4", stop: {id: "s4", title: "View"}},
    {key: "5", stop: {id: "c", title: "Sushi", choice: "Dinner"}},
    {key: "6", stop: {id: "d", title: "Ramen", choice: "Dinner"}}
  ];
  const state = {done: {1: 1, 2: 1, 3: 1}, skipped: {4: 1}};
  const group = {receive: true, marks: {done: {1: {by: "ugo", at: "t"}}, skipped: {}}, shown: [{handle: "ugo", chosen: {b: 1}}, {handle: "mia", chosen: {a: 1}}]};
  const f = dayFacts({items, state, group, me: "fra"});
  // The program: Museum, Tasca A (chosen), View; an option not chosen does not count.
  assert.deepEqual([f.stops, f.done, f.skipped, f.withGroup], [3, 2, 1, 1]);
  assert.deepEqual(f.chosen, [{group: "Lunch", title: "Tasca A"}, {group: "Dinner", title: null}]);
  assert.deepEqual(f.elsewhere, [{who: "ugo", group: "Lunch", title: "Tasca B"}]);
});
