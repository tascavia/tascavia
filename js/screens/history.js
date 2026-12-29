// The history of a trip, in words, and a way back to any version this phone has.
// describe() turns a comparison (js/trip/diff.js) into short lines; openHistory() lists what
// was done, a row each (js/context/timeline.js), and offers "Restore" on the earlier ones.

import { t, getLang } from "../context/i18n.js";
import { esc, dateParts } from "../context/util.js";
import { diffTrips } from "../trip/diff.js";
import { shortId, isIntact } from "../context/version.js";
import { timeline } from "../context/timeline.js";
import { ask } from "../ui/ask.js";
import { openSheet } from "../ui/sheet.js";
import { reshape } from "../ui/motion.js";
import { LOCK } from "./icons.js";

const day = date => dateParts(date, getLang()).long;
const short = date => dateParts(date, getLang()).short;
// Two stops may have one name (a copy): the day says which.
const named = x => `${x.stop.title} · ${short(x.date)}`;
// What changed of a stop: "time: 18:30 → 18:49", where `value` has words for it, else "place".
const fields = (x, value) => x.fields.map(f => {
  const [a, b] = [x.was, x.stop].map(stop => value(f, {date: x.date, stop}));
  return t("field_" + f) + (a === b ? "" : `: ${a || t("clashNone")}\u00a0→\u00a0${b || t("clashNone")}`);
}).join(", ");

// Alternatives (js/program/choices.js) in their own words: "Dinner: Rifugio chosen", "Lunch: +
// Mercado", "Dinner: 3 alternatives" when a group came all at once.
function choices(d){
  const out = [], added = new Map();
  for(const x of d.added) if(x.stop.choice){ const k = x.stop.choice; if(!added.has(k)) added.set(k, []); added.get(k).push(x.stop); }
  for(const [g, xs] of added) out.push(xs.length > 1 ? t("histAlts", {g, n: xs.length}) : t("histAltAdded", {g, s: xs[0].title}));
  // A choice: the option now chosen (the one that lost it says nothing more).
  for(const x of d.changed) if(x.fields.length === 1 && x.fields[0] === "choice" && x.stop.chosen === true && x.stop.choice && !added.has(x.stop.choice))
    out.push(t("histChosen", {g: x.stop.choice, s: x.stop.title}));
  return out;
}

/** Short lines saying what changed, at most `max` of them. `value(field, {date, stop})`: a stop's field in words, or "". */
export function describe(d, max = 6, value = () => ""){
  // The days and the trip first: few lines, easily lost after many stops.
  const lines = [
    ...(d.ids ? [t("changedIds")] : []),
    ...(d.days || []).map(x => `~ ${day(x.date)} · ${x.fields.map(f => t("dayField_" + f)).join(", ")}`),
    ...(d.trip && d.trip.length ? [`~ ${t("tripFields")} · ${d.trip.map(f => t("tripField_" + f)).join(", ")}`] : []),
    ...(d.other && !(d.days || []).length && !(d.trip || []).length ? [t("changedOther")] : []),
    ...choices(d),
    ...d.added.filter(x => !x.stop.choice).map(x => "+ " + named(x)),
    ...d.removed.map(x => "− " + named(x)),
    ...d.changed.filter(x => !(x.fields.length === 1 && x.fields[0] === "choice")).map(x => `~ ${named(x)} · ${fields(x, value)}`),
    ...d.moved.map(x => `→ ${x.stop.title} · ${day(x.date)}`)
  ];
  if(!lines.length) return [t("changedNothing")];
  return lines.length > max ? [...lines.slice(0, max - 1), t("changedMore", {n: lines.length - max + 1})] : lines;
}

// The same arrow as the other things that open (js/screens/app.js).
const CHEVRON = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M4 6l4 4 4-4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// Who made a version and how, from what the service says of it: in the app, or with a
// chat app (Claude, ChatGPT…) the traveller linked; another person's name on a shared trip.
function madeBy(info, me){
  if(!info) return "";
  // Made before the service kept how: only who, when it was someone else.
  if(info.via === undefined) return info.by && info.by !== me ? info.by : "";
  const how = info.via ? t("historyViaChat", {app: info.via}) : t("historyViaApp");
  return info.by && info.by !== me ? t("historyWho", {who: info.by, how}) : how;
}

// What the service says of the versions, or nothing: offline, slow or not on the account.
async function authors(who){
  if(!who) return null;
  try{ return await Promise.race([who(), new Promise(ok => setTimeout(() => ok(null), 5000))]); }
  catch(e){ return null; }
}

/**
 * @param {{trip: object, versions: object, onRestore: (id: string) => Promise<void>,
 *   who?: () => Promise<{me: string, versions: Map<string, {by: string, via: string|null}>}>,
 *   value: (field: string, x: {date: string, stop: object}) => string, own?: object[]}} o
 *   own: the traveller's private expenses, in no version: those that say when they were written
 *     have a row each among the versions, with nothing to restore
 *   who: the trip's versions as the service has them, when it is on the account
 *   forAll?: () => Promise<string>: on a shared trip, who will see a version restored
 */
export async function openHistory({trip, versions, onRestore, who, value, own = [], forAll = null, fetchVersion = null}){
  // Open on the tap, tall (SH2): the versions arrive inside it, ten at a time, and who
  // made them when the service answers.
  const dialog = openSheet({title: t("historyTitle"), cls: "history tall", body: `
    <p class="foot">${esc(t("historyHelp"))}</p>
    <ol class="versions" aria-busy="true"><li class="foot">${esc(t("mapLoading"))}</li></ol>`});
  const list = dialog.querySelector(".versions");
  // A version opened fades in, as a sheet's row does (TM6).
  dialog.addEventListener("toggle", e => { if(e.target.open) reshape(dialog, () => e.target.querySelector(".body")); }, true);
  dialog.addEventListener("click", async e => {
    // An open version closes with a tap anywhere on it, Restore excepted: a long one
    // need not be scrolled back to its top.
    const body = e.target.closest("details[open] > .body");
    if(body && !e.target.closest("[data-restore]")){ body.parentElement.open = false; return; }
    const b = e.target.closest("[data-restore]");
    if(!b) return;
    const shared = forAll ? await forAll().catch(() => "") : "";
    const answer = await ask({title: t("restoreTitle", {v: shortId(b.dataset.restore)}), text: [t("restoreText"), shared],
      actions: [{id: "no", label: t("cancel")}, {id: "yes", label: t("restore"), kind: "primary"}]});
    if(answer !== "yes") return;
    dialog.close();
    await onRestore(b.dataset.restore);
  });
  // Who made each version, put in its row once known (the rows may be there already).
  const byOf = (id, known) => {
    const info = known && known.versions.get(id), by = madeBy(info, known && known.me);
    return by ? `<span class="by${info.via ? " via" : ""}">${esc(by)}</span>` : "";
  };
  // In the rows still to be drawn again too, not only on screen: a later batch redraws
  // the list from them.
  let known = null, rows = [];
  const EMPTY = /<span data-by="([^"]+)"><\/span>/;
  authors(who).then(k => {
    known = k;
    if(!k) return;
    rows = rows.map(r => r.replace(EMPTY, (_, id) => byOf(id, k)));
    for(const el of list.querySelectorAll("[data-by]")) el.outerHTML = byOf(el.dataset.by, k);
  });

  // Rebuilding a version takes a few milliseconds: the 60 most recent are enough to find one's
  // way back.
  const here = new Set(await versions.ids(trip.id));
  // A version this phone has not got (made on another, or before the app had this
  // address): from the account, which keeps them all, if it is what its id says; then
  // kept here too.
  const version = async id => {
    if(here.has(id)) return versions.get(trip.id, id);
    const v = fetchVersion && await fetchVersion(id).catch(() => null);
    if(!v || v.id !== trip.id || !v.version || v.version.id !== id || !(await isIntact(v))) return null;
    await versions.put(v);
    here.add(id);
    return v;
  };
  const fmt = new Intl.DateTimeFormat(getLang(), {day: "numeric", month: "short", hour: "2-digit", minute: "2-digit"});
  const draw = (wait = true) => { if(dialog.open) list.innerHTML = rows.join("") + (wait ? `<li class="foot">${esc(t("mapLoading"))}</li>` : ""); };
  const many = (key, n) => t(n === 1 ? key + "One" : key, {n});
  // The first row is how things are now, a private expense or a version: only it says so.
  const mark = (other = "") => rows.length ? other : `<span class="badge-on">${esc(t("historyCurrent"))}</span>`;
  const paid = own.filter(x => x.at).sort((a, b) => a.at < b.at ? 1 : -1);
  const paidSince = time => { while(paid.length && paid[0].at > time){
    const x = paid.shift(), what = [x.title, x.date && short(x.date), value("cost", {stop: x})].filter(Boolean).join(" · ");
    rows.push(`<li class="own"><span class="lk">${LOCK}${esc(t("historyPrivate"))}</span><span class="meta"><span>${esc(fmt.format(new Date(x.at)))}</span>` +
      `<span class="by${x.via ? " via" : ""}">${esc(madeBy({via: x.via || null}))}</span></span>${mark()}<span class="sum">${esc(what)}</span></li>`);
  } };
  for await(const {v, by: made, first, from, to, joined, away, older} of timeline(trip, version)){
    if(!dialog.open) return;
    paidSince(v ? v.version.date || "" : older ? "" : "~");
    if(!v){ rows.push(`<li class="away">${esc(away ? many("historyAway", away) : many("historyOlder", older))}</li>`); continue; }
    const id = v.version.id, what = [...(from ? describe(diffTrips(from, to), Infinity, value) : [t(first ? "historyFirst" : "historyUnknown")]),
      ...joined.flatMap(x => [t("historyMerge", {v: shortId(x.id)}), ...describe(diffTrips(x.from, x.to), Infinity, value)])];
    const when = v.version.date ? fmt.format(new Date(v.version.date)) : "";
    const by = known ? byOf(made, known) : `<span data-by="${esc(made)}"></span>`;
    // One line each; a tap opens it: every change, and the way back to it.
    rows.push(`<li><details><summary>` +
      `<code class="vid">${esc(shortId(id))}</code>` +
      `<span class="sum"><span class="l">${esc(what[0])}</span>${what.length > 1 ? `<span class="n">${esc(t("historyMore", {n: what.length - 1}))}</span>` : ""}</span>` +
      mark(`<span class="chev">${CHEVRON}</span>`) +
      `<span class="meta">${when ? `<span>${esc(when)}</span>` : ""}${by}</span></summary>` +
      `<div class="body"><ul class="what">${what.map(l => `<li>${esc(l)}</li>`).join("")}</ul>` +
      (id === trip.version.id ? "" : `<button type="button" class="btn small" data-restore="${esc(id)}">${esc(t("restore"))}</button>`) + `</div></details></li>`);
    if(rows.length % 10 === 0) draw();
  }
  paidSince("");
  draw(false);
  list.removeAttribute("aria-busy");
}
