// Joining two versions of a programme in time: what the lists alone (js/context/merge.js)
// cannot see, because it spans the days. In the format an item is a stop, and the variants
// of a day are its plans. Rules, on top of the lists' own:
//   - a stop moved to another day or plan on one side, and changed on the other, is
//     moved and changed, once (#1);
//   - a stop id each side has in one place only is one stop: in one place in the join,
//     even when the common version lacks it (brought back on both sides, then moved);
//   - a day plain on one side and with plans on the other (a plan added, or all but one
//     removed) is joined as plans; a day left with one plan has plain stops again;
//   - stops both sides kept in time order stay in time order;
//   - a plan left without stops goes; a plain day keeps its last stop.
// test/merge-properties.test.mjs holds these rules on many random pairs of edits.
// No DOM here.

import { clockMinutes } from "./parts.js";
import { insertIndex, listsOf, placeOf } from "./days.js";

/**
 * The versions made alike before they are joined: days of the same date all plain or all
 * with plans, a plan made again called by one id. Copies only when something changes.
 * @param {[object|null, object, object]} trips  the common version, and the two sides
 */
export const alignDays = trips => alignPlans(alignShapes(trips));

/**
 * The days of a join, once their lists are joined: each stop in one place, in time order.
 * @param {object[]} days     as js/context/merge.js joined them
 * @param {object|null} base  the common version, and the two sides, aligned (alignDays)
 * @param {(z, a, b) => object} joinStop  the join of one stop
 * @param {boolean} aWins
 */
export function settleDays(days, base, ours, theirs, joinStop, aWins){
  if(base) days = mergeMovedStops(days, base, ours, theirs, joinStop, aWins);
  days = oneStopOnePlace(days, base, ours, theirs, joinStop, aWins);
  days = plainWhenOne(withoutEmptyPlans(keepTimeOrder(days, ours, theirs)));
  return days.sort((x, y) => x.date < y.date ? -1 : x.date > y.date ? 1 : 0);
}

// Where each stop id is on one side: id → place → stop. An id is unique within its list
// only (trips of before), so the same id can be in several places.
function placesOf(trip){
  const out = new Map();
  for(const {date, plan, stops} of listsOf(trip)) for(const s of stops){
    if(!s.id) continue;
    if(!out.has(s.id)) out.set(s.id, new Map());
    out.get(s.id).set(placeOf(date, plan), s);
  }
  return out;
}

// The stops one side moved since the common version: an id gone from one place and
// come to one other. Keyed by id and the place it left, so two stops with the same id
// in two plans are two stops.
function movesOf(base, side){
  const out = new Map();
  for(const [id, at] of side){
    const was = base.get(id);
    if(!was) continue;
    const gone = [...was.keys()].filter(p => !at.has(p)), come = [...at.keys()].filter(p => !was.has(p));
    if(gone.length === 1 && come.length === 1) out.set(id + "\n" + gone[0], {id, from: gone[0], to: come[0], stop: at.get(come[0])});
  }
  return out;
}

// A stop moved on one side and changed (or moved elsewhere) on the other: one stop,
// where the move took it (the winner's place when both moved it), with both changes.
// The lists alone would keep it where it was, changed, and where it went (#1).
function mergeMovedStops(days, base, ours, theirs, joinStop, aWins){
  const Z = placesOf(base), A = placesOf(ours), B = placesOf(theirs);
  const ma = movesOf(Z, A), mb = movesOf(Z, B);
  const moves = [];
  for(const key of [...new Set([...ma.keys(), ...mb.keys()])].sort()){
    const x = ma.get(key), y = mb.get(key), m = x || y;
    const original = Z.get(m.id).get(m.from);
    let to, left, right;
    if(x && y){ to = x.to === y.to ? x.to : (aWins ? x.to : y.to); left = x.stop; right = y.stop; }
    else{
      // Removed on the other side: moving it was a change, the lists keep it there.
      const still = (x ? B : A).get(m.id)?.get(m.from);
      if(!still) continue;
      to = m.to;
      [left, right] = x ? [x.stop, still] : [still, y.stop];
    }
    const elsewhere = [m.from, x && x.to, y && y.to].filter(p => p && p !== to);
    moves.push({id: m.id, to, elsewhere, stop: joinStop(original, left, right)});
  }
  if(!moves.length) return days;
  const lists = new Set(days.flatMap(d => d.plans ? d.plans.map(p => placeOf(d.date, p.id)) : [placeOf(d.date, null)]));
  const active = moves.filter(mv => lists.has(mv.to));   // its day or plan gone: left where the lists put it
  // Where each stop goes: where it was moved, or (`keep`) a day it would leave empty.
  const build = () => {
    const drop = new Set(), put = new Map();
    for(const mv of active){
      const at = mv.keep || mv.to;
      for(const p of [mv.to, ...mv.elsewhere]) if(p !== at) drop.add(p + "\n" + mv.id);
      put.set(at + "\n" + mv.id, mv.stop);
    }
    return {drop, put};
  };
  const placed = new Set(days.flatMap(d => (d.plans ? d.plans.flatMap(p => p.stops) : d.stops).map(s => s.id)));
  // A list after the moves; null: a plain day left with no stop and none to bring back.
  const update = (stops, place, plain, {drop, put}) => {
    const out = stops.filter(s => !drop.has(place + "\n" + s.id)).map(s => put.get(place + "\n" + s.id) || s);
    for(const [k, stop] of put){
      const [p, id] = k.split("\n");
      if(p === place && !out.some(s => s.id === id)) out.splice(insertIndex(out, stop.time), 0, stop);
    }
    if(!plain || out.length) return out;
    // A plain day keeps a stop. Not the one moved away (it would be in two places): one a
    // side still has here and the join has nowhere, its removal undone, as the lists do
    // when both sides' removals would leave a day empty.
    const back = new Map();
    for(const side of [A, B]) for(const [id, at] of side)
      if(at.has(place) && !placed.has(id) && !drop.has(place + "\n" + id) && !back.has(id)) back.set(id, at.get(place));
    if(!back.size) return null;
    const kept = [];
    for(const s of [...back.keys()].sort().map(id => back.get(id))) kept.splice(insertIndex(kept, s.time), 0, s);
    return kept;
  };
  // A plain day the moves would leave with nothing: removed on a side, it goes (that side
  // took its last stop elsewhere and the day away); kept by both, one stop moved out of it
  // stays there (the first by id: the same on every phone), never in two places.
  const has = (t, date) => t.days.some(d => d.date === date);
  const gone = new Set();
  for(let round = 0; round <= active.length; round++){
    const now = build();
    let again = false;
    for(const d of days){
      if(d.plans || gone.has(d.date)) continue;
      const place = placeOf(d.date, null);
      if(update(d.stops, place, true, now) !== null) continue;
      if(!has(ours, d.date) || !has(theirs, d.date)){ gone.add(d.date); continue; }
      const mv = active.find(x => !x.keep && x.elsewhere.includes(place));
      if(mv){ mv.keep = place; again = true; }
    }
    if(!again) break;
  }
  const last = build();
  return days.filter(d => !gone.has(d.date)).map(d => d.plans
    ? {...d, plans: d.plans.map(p => ({...p, stops: update(p.stops, placeOf(d.date, p.id), false, last)}))}
    : {...d, stops: update(d.stops, placeOf(d.date, null), true, last) || d.stops});
}

// A stop id that each side has in one place only (and the common version in one place,
// or none) is one stop. Joined, it is in one place: where a side moved it from the
// common version (the winner's when both did), or, without a common place, the
// winner's; with both sides' changes. The lists alone can keep it twice: brought back
// on both sides (History → Restore) and moved on one.
function oneStopOnePlace(days, base, ours, theirs, joinStop, aWins){
  const Z = base ? placesOf(base) : new Map(), A = placesOf(ours), B = placesOf(theirs), M = placesOf({days});
  const fix = new Map();
  for(const [id, at] of M){
    if(at.size < 2) continue;
    const a = A.get(id), b = B.get(id), z = Z.get(id);
    if(!a || !b || a.size !== 1 || b.size !== 1 || (z && z.size !== 1)) continue;
    const [pa] = a.keys(), [pb] = b.keys(), pz = z ? [...z.keys()][0] : null;
    const keep = pa === pz ? pb : pb === pz ? pa : (aWins ? pa : pb);
    const place = at.has(keep) ? keep : [...at.keys()].sort()[0];
    fix.set(id, {place, stop: joinStop(z ? z.get(pz) : undefined, a.get(pa), b.get(pb))});
  }
  if(!fix.size) return days;
  const update = (stops, place, plain) => {
    const out = stops.flatMap(s => { const f = fix.get(s.id); return !f ? [s] : f.place === place ? [f.stop] : []; });
    return plain && !out.length ? stops : out;      // a plain day keeps its last stop
  };
  return days.map(d => d.plans
    ? {...d, plans: d.plans.map(p => ({...p, stops: update(p.stops, placeOf(d.date, p.id), false)}))}
    : {...d, stops: update(d.stops, placeOf(d.date, null), true)});
}

// A plan left without stops goes (its stops moved elsewhere), when another has some.
const withoutEmptyPlans = days => days.map(d => d.plans && d.plans.some(p => p.stops.length) ? {...d, plans: d.plans.filter(p => p.stops.length)} : d);

// A day has plain stops or plans. When its versions disagree on that, all of them are
// seen as plans: plain stops are the plan that holds most of them on the other sides
// (adding a plan makes a day's stops its first plan; removing all but one leaves the
// stops of the one that stays). When both sides turned the same plain day into plans,
// their two first plans are one plan. Copies: the trips given are not changed.
function alignShapes(trips){
  // Most joins have none: then the trips as they are, no copy.
  const shape = d => d.plans ? "p" : "s";
  const seen = new Map();
  let differ = false;
  for(const t of trips) if(t) for(const d of t.days){
    if(seen.has(d.date) && seen.get(d.date) !== shape(d)) differ = true;
    seen.set(d.date, shape(d));
  }
  if(!differ) return trips;
  const out = trips.map(t => t && JSON.parse(JSON.stringify(t)));
  const ids = stops => new Set((stops || []).map(s => s.id));
  const overlap = (set, stops) => (stops || []).reduce((n, s) => n + (set.has(s.id) ? 1 : 0), 0);
  const dates = new Set(out.flatMap(t => t ? t.days.map(d => d.date) : []));
  for(const date of dates){
    const days = out.map(t => t ? t.days.find(d => d.date === date) : undefined);
    const present = days.filter(Boolean);
    if(present.every(d => d.plans) || present.every(d => !d.plans)) continue;
    const planned = days.filter(d => d && d.plans);
    const best = set => {
      let pick = null, score = -1;
      for(const p of planned.flatMap(d => d.plans)){
        const n = overlap(set, p.stops);
        if(n > score || (n === score && (p.id < pick.id || (p.id === pick.id && String(p.name) < String(pick.name))))){ pick = p; score = n; }
      }
      return {plan: pick, score};
    };
    const base = days[0];
    if(base && !base.plans){
      // The plan both sides made out of the common stops gets one id.
      const common = ids(base.stops), key = best(common).plan.id;
      for(const d of planned){
        if(d.plans.some(p => p.id === key)) continue;
        let pick = null, score = 0;
        for(const p of d.plans){ const n = overlap(common, p.stops); if(n > score){ pick = p; score = n; } }
        if(pick) pick.id = key;
      }
    }
    for(const d of days){
      if(!d || d.plans) continue;
      const {plan} = best(ids(d.stops));
      const {stops, ...rest} = d;
      Object.keys(d).forEach(k => delete d[k]);
      Object.assign(d, rest, {plans: [{id: plan.id, name: plan.name, stops}]});
    }
  }
  return out;
}

// A plan a side made again: its plans removed but one (the day plain), then a plan added,
// which makes the stops left its first plan, with a new id. That plan is the one of the
// common version that holds most of its stops, when the side no longer has it: the common
// version and the other side call it by the new id too (the side that made it again is
// left as it is: joined with an untouched copy, it comes back the same), so the join sees
// one plan with both sides' changes, not two. Both sides made it again: the smaller new
// id. Copies only when an id changes.
function alignPlans(trips){
  const [base] = trips;
  if(!base) return trips;
  let out = null;
  for(const bd of base.days){
    if(!bd.plans) continue;
    const dayOf = (t, k) => (out ? out[k] : t) && (out ? out[k] : t).days.find(x => x.date === bd.date);
    // For each side, which plan of the common version each of its new plans is.
    const made = new Map();     // common plan id → new ids
    for(let k = 1; k < trips.length; k++){
      const d = dayOf(trips[k], k);
      if(!d || !d.plans) continue;
      const mine = new Set(d.plans.map(p => p.id));
      const gone = bd.plans.filter(p => !mine.has(p.id)), fresh = d.plans.filter(p => !bd.plans.some(q => q.id === p.id));
      const pairs = [];
      for(const f of fresh) for(const g of gone){
        const ids = new Set(g.stops.map(x => x.id)), n = f.stops.filter(x => ids.has(x.id)).length;
        if(n) pairs.push({f: f.id, g: g.id, n});
      }
      // The best pairs first (most stops in common, then by id): each plan once.
      pairs.sort((x, y) => y.n - x.n || (x.g < y.g ? -1 : x.g > y.g ? 1 : x.f < y.f ? -1 : 1));
      const used = new Set();
      for(const {f, g} of pairs) if(!used.has("f" + f) && !used.has("g" + g)){ used.add("f" + f); used.add("g" + g); made.set(g, [...(made.get(g) || []), f]); }
    }
    if(!made.size) continue;
    out = out || trips.map(t => t && JSON.parse(JSON.stringify(t)));
    for(const [g, fs] of made){
      const to = [...fs].sort()[0];
      for(let k = 0; k < out.length; k++){
        const d = dayOf(out[k], k);
        // A list with the plan and the new id already, apart: left alone, never two of one id.
        if(!d || !d.plans || (d.plans.some(p => p.id === to) && d.plans.some(p => p.id === g))) continue;
        for(const p of d.plans) if(p.id === g || (p.id !== to && fs.includes(p.id))) p.id = to;
      }
    }
  }
  return out || trips;
}

// Whether the stops with clock times are in time order ("Dinner" and the like aside).
function inTimeOrder(stops){
  let last = -1;
  for(const s of stops || []){
    const c = clockMinutes(s.time);
    if(c === null) continue;
    if(c < last) return false;
    last = c;
  }
  return true;
}

// Lists both sides kept in time order stay so: a stop whose time changed goes where the
// app would put it. A list someone ordered otherwise (after midnight) keeps its order.
function keepTimeOrder(days, ours, theirs){
  const byPlace = t => new Map(listsOf(t).map(l => [placeOf(l.date, l.plan), l.stops]));
  const A = byPlace(ours), B = byPlace(theirs);
  const arrange = (stops, date, plan) => {
    const k = placeOf(date, plan), a = A.get(k), b = B.get(k);
    if(inTimeOrder(stops) || (a && !inTimeOrder(a)) || (b && !inTimeOrder(b))) return stops;
    const out = [];
    for(const s of stops) out.splice(insertIndex(out, s.time), 0, s);
    return out;
  };
  return days.map(d => d.plans
    ? {...d, plans: d.plans.map(p => ({...p, stops: arrange(p.stops, d.date, p.id)}))}
    : {...d, stops: arrange(d.stops, d.date, null)});
}

// A day left with one plan has plain stops again, as when a plan is removed in the app.
function plainWhenOne(days){
  return days.map(d => {
    if(!d.plans || d.plans.length > 1) return d;
    const {plans, ...rest} = d;
    return {...rest, stops: plans.length ? plans[0].stops : []};
  });
}
