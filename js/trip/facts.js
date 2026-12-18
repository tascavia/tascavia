// What is known of a stop and of a day, as facts, for About this stop and About this day
// (design/README.md SM8, SM10): ticks and skips, mine and the group's, where a position
// came from, the day's alternatives and who goes elsewhere. No words, no DOM: the screens
// say them (js/screens/actions.js). When a stop or a day came and changed: js/trip/story.js.

import { groupsIn, chosenIn } from "../program/choices.js";

// The group's mark of a key, of a kind, shown here (as tickOf: on a circle of mine, from
// the group I receive or made by me).
function groupMark(key, kind, state, group, me){
  const mine = !!(state && state[kind] && state[kind][key]);
  const m = group && group.marks && group.marks[kind] && group.marks[kind][key];
  return mine && m && (group.receive !== false || m.by === me) ? {by: m.by === me ? null : m.by || null, at: m.at || null} : null;
}

/**
 * A stop: {done, skipped} each null, {group: false} (mine only) or {group: true, by, at}
 * (by: null when I made it); its position's source: "google" (a Google Maps link),
 * "link" (another link), "map" (a point, found or put by hand), "none".
 */
export function stopFacts({key, stop, state, group, me}){
  const done = !!(state.done && state.done[key]), skipped = !done && !!(state.skipped && state.skipped[key]);
  const mark = kind => { const g = groupMark(key, kind, state, group, me); return g ? {group: true, ...g} : {group: false}; };
  const link = typeof stop.link === "string" ? stop.link : "";
  const position = /(^|\.)google\.[a-z.]+\/maps|maps\.app\.goo\.gl|goo\.gl\/maps|maps\.google\./i.test(link) ? "google"
    : link ? "link" : typeof stop.lat === "number" ? "map" : "none";
  return {done: done ? mark("done") : null, skipped: skipped ? mark("skipped") : null, position};
}

/**
 * A day: its stops (`items`, the program as drawn: {key, stop}, options of a group
 * included) counted; the alternatives, each with the option the trip goes to; the others
 * who show where they go and go elsewhere ({who, group, title}).
 */
export function dayFacts({items, state, group, me}){
  const stops = items.map(x => x.stop), groups = groupsIn(stops), inGroup = new Set([...groups.values()].flat());
  const program = items.filter(x => !inGroup.has(x.stop) || chosenIn(groups.get(x.stop.choice.trim())) === x.stop);
  const count = test => program.filter(test).length;
  const done = count(x => state.done && state.done[x.key]);
  const skipped = count(x => !(state.done && state.done[x.key]) && state.skipped && state.skipped[x.key]);
  const withGroup = count(x => groupMark(x.key, "done", state, group, me));
  const chosen = [...groups].map(([name, options]) => ({group: name, title: (chosenIn(options) || {}).title || null}));
  const elsewhere = [];
  for(const p of (group && group.shown) || []) for(const [name, options] of groups){
    const theirs = options.find(o => o.id && p.chosen && p.chosen[o.id]), ours = chosenIn(options);
    if(theirs && theirs !== ours) elsewhere.push({who: p.handle, group: name, title: theirs.title});
  }
  return {stops: program.length, done, skipped, withGroup, chosen, elsewhere};
}
