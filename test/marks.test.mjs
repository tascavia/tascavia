import { test } from "node:test";
import assert from "node:assert/strict";
import { isDone, isSkipped, setDone, setSkipped } from "../js/program/marks.js";
import { withGroupMark } from "../js/trip/sync.js";

test("my marks (T1, T9): done wins over skipped; a new state each time, the old one untouched", () => {
  const s0 = {done: {}, skipped: {a: 1}, plans: {x: 1}};
  const s1 = setDone(s0, "a", true);
  assert.deepEqual([isDone(s1, "a"), isSkipped(s1, "a"), s1.plans], [true, false, {x: 1}], "done: its skip goes, the rest kept");
  assert.deepEqual(s0.skipped, {a: 1}, "the state before unchanged");
  assert.equal(isSkipped(setSkipped(s1, "a", true), "a"), false, "a stop done is not skipped");
  assert.deepEqual(setDone(s1, "a", false).done, {});
  assert.deepEqual([setSkipped(s0, "b", true).skipped, setSkipped(s0, "a", false).skipped], [{a: 1, b: 1}, {}]);
});

test("what I do with the group (T3, T4, T9): shown at once, waiting to be sent; taken back, my circle keeps it", () => {
  const rec = {group: {receive: true, marks: {done: {a: {by: "ugo", at: "1"}}, skipped: {}}}, share: {id: "t", groupPending: null, groupSeen: {done: {a: {at: "1", took: true}}, skipped: {}}}};
  const on = withGroupMark(rec, "skipped", "b", true, "fra", "2");
  assert.deepEqual([on.group.marks.skipped.b, on.share.groupPending], [{by: "fra", at: "2"}, {done: {}, skipped: {b: true}}]);
  // Skipped by the group: its done goes (one kind at a time).
  assert.deepEqual(withGroupMark(rec, "skipped", "a", true, "fra", "3").group.marks.done, {});
  // Not done by the group: gone, waiting to be sent, and forgotten as the group's (my ✓ stays at the next sync).
  const off = withGroupMark(rec, "done", "a", false, "fra", "4");
  assert.deepEqual([off.group.marks.done, off.share.groupPending.done, off.share.groupSeen.done], [{}, {a: false}, {}]);
  assert.deepEqual(rec.group.marks.done.a, {by: "ugo", at: "1"}, "the record before unchanged");
});
