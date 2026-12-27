// Which trips are in the cloud and which only on this phone (js/trip/cloud.js), and the link of
// an invite to have an account (js/context/share.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { inCloud, isFresh, isMine, isOver, onlyHere, stopsIn, whoGoes, whoLeaves } from "../js/trip/cloud.js";
import { joinCode } from "../js/context/share.js";

const trip = (date, n = 1) => ({title: date, timezone: "Europe/Rome", days: [{date, stops: Array.from({length: n}, () => ({title: "x"}))}]});
const rec = (id, date, more = {}) => ({id, trip: trip(date), importedAt: Number(id.slice(1)), ...more});
const room = (used, max, stops = 1000) => ({trips: {used, max}, bytes: {used: 0, max: 1}, invites: {used: 0, max: 5}, stops});
const ids = l => l.map(r => r.id).join(" ");

test("new trips go up while there is place, those not over first; the others stay, and why", () => {
  const all = [rec("r1", "2020-01-01"), rec("r2", "2099-01-01"), rec("r3", "2099-02-01"), rec("r4", "2020-02-01")];
  assert.equal(ids(whoGoes(all, room(3, 5)).go), "r2 r3");
  assert.deepEqual(whoGoes(all, room(3, 5)).stay.map(x => [x.rec.id, x.why]), [["r1", "trips"], ["r4", "trips"]]);
  assert.equal(ids(whoGoes(all, room(2, 5)).go), "r2 r3 r1");
  // More there than there may be (the number was larger): none goes, nothing breaks.
  assert.equal(whoGoes(all, room(7, 5)).go.length, 0);
  // A service that says no limits, or that does not answer: all go, as before.
  assert.equal(whoGoes(all, null).go.length, 4);
});

test("a trip too long stays, and takes nobody's place; the alternatives' stops count", () => {
  const long = {...rec("r1", "2099-01-01"), trip: {timezone: "UTC", days: [{date: "2099-01-01", plans: [{stops: [{}, {}]}, {stops: [{}, {}]}]}, {date: "2099-01-02", stops: [{}]}]}};
  assert.equal(stopsIn(long.trip), 5);
  const {go, stay} = whoGoes([long, rec("r2", "2099-01-01")], room(4, 5, 4));
  assert.equal(ids(go), "r2");
  assert.deepEqual(stay.map(x => [x.rec.id, x.why]), [["r1", "stops"]]);
});

test("mine, in the cloud, only here, or on its way: a trip is one of them", () => {
  const up = rec("r1", "2099-01-01", {share: {id: "s", role: "owner"}}), theirs = rec("r2", "2099-01-01", {share: {id: "s2", role: "edit"}});
  const here = rec("r3", "2099-01-01", {here: true}), gone = rec("r4", "2099-01-01", {share: {id: "s4", role: "owner", gone: true}});
  const fresh = rec("r5", "2099-01-01"), page = rec("r6", "2099-01-01", {public: {by: "x"}}), left = rec("r7", "2099-01-01", {share: {id: "s7", role: "edit", gone: true}});
  const say = r => [isMine(r) && "mine", inCloud(r) && "up", onlyHere(r) && "here", isFresh(r) && "fresh"].filter(Boolean).join(" ");
  assert.deepEqual([up, theirs, here, gone, fresh, page, left].map(say), ["mine up", "up", "mine here", "mine here", "mine here fresh", "", "mine here"]);
});

test("which one makes place: over first, then those nobody else sees; never one that is not mine", () => {
  const s = (id, date, share) => rec(id, date, {share: {id: "s" + id, role: "owner", ...share}});
  const all = [s("r1", "2099-03-01"), s("r2", "2099-01-01", {shared: true}), s("r3", "2020-01-01", {publication: {page: "p"}}), s("r4", "2020-06-01"), rec("r5", "2099-01-01", {share: {id: "x", role: "read"}}), rec("r6", "2099-01-01", {here: true})];
  assert.equal(ids(whoLeaves(all)), "r4 r3 r1 r2");
  assert.ok(isOver(all[2]) && !isOver(all[0]));
});

test("an invite's code comes from the address only as one", () => {
  assert.equal(joinCode("#join=ABCD-EFGH-JKLM-NPQR"), "ABCD-EFGH-JKLM-NPQR");
  assert.equal(joinCode("#join=abcd-efgh-jklm-npqr"), "ABCD-EFGH-JKLM-NPQR");
  for(const bad of ["", "#join=", "#join=ABCD", "#join=ABCD-EFGH-JKLM-NPQR-STUV", "#join=ABCD-EFGH-JKLM-NP<b>", "#invite=ABCD-EFGH-JKLM-NPQR"]) assert.equal(joinCode(bad), "", bad);
});
