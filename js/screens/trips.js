// The Trips page (TR1–TR6): the open trip on top, the others grouped, found by name; each
// card with what it has of its own, and the trip's sheet (share, history, lock, the group's
// boxes). A screen module: it draws and reads the app's state (js/screens/app.js).

import { DOTS } from "./icons.js";
import { accountError } from "./account.js";
import { cameFrom, openSheet } from "../ui/sheet.js";
import { canonical, shortId } from "../context/version.js";
import { esc, todayIn } from "../context/util.js";
import { getLang, t } from "../context/i18n.js";
import { serviceApi } from "../context/share.js";
import { whereOf } from "../trip/sync.js";
import { withGroup } from "../program/marks.js";
import { runAct } from "./acts.js";
import { toast } from "../ui/message.js";
import { LOCK, PHONE, SIG_ICON } from "./icons.js";
import { isFresh, isMine, onlyHere } from "../trip/cloud.js";
import { freshLimits, noPlaceCard, whereBox } from "./cloud.js";
import { lightenCard } from "./lighten.js";
import { render } from "./shell.js";
import { isLocked, needsSaving, readOnly } from "./session.js";
import { assistantRow, errorBox } from "./assistant.js";
import { keepSynced, tripsOff, unsent } from "./sync.js";
import { movedCard } from "./me.js";
import { S } from "./shell.js";

// Where a trip is in time, seen from today where it happens: under way (which day),
// coming (in how many days), or over.
function tripWhen(tr){
  const first = tr.days[0] && tr.days[0].date, last = tr.days.length && tr.days[tr.days.length - 1].date;
  const today = todayIn(tr.timezone);
  if(!first || today > last) return {phase: "past", first, last};
  if(today < first) return {phase: "next", first, last, inDays: Math.round((Date.parse(first) - Date.parse(today)) / 864e5)};
  return {phase: "now", first, last, day: tr.days.findIndex(d => d.date === today) + 1};
}

// A trip's dates as a card says them: its range, or only its month for a trip of someone
// else's published without its dates (they are 2001 in the copy: never the real ones).
export function datesOf(r, lang){
  if(r.public && r.public.dates === "hidden" && r.trip.days[0]){
    const m = new Intl.DateTimeFormat(lang, {month: "long", timeZone: "UTC"}).format(new Date(r.trip.days[0].date + "T12:00:00Z"));
    return m.charAt(0).toUpperCase() + m.slice(1);
  }
  return dateRange(r.trip, lang);
}

// A trip's dates as a short range: "14–17 May 2027".
export function dateRange(tr, lang){
  const w = tripWhen(tr);
  if(!w.first) return "";
  const f = new Intl.DateTimeFormat(lang, {day: "numeric", month: "short", year: "numeric", timeZone: "UTC"});
  const a = new Date(w.first + "T00:00:00Z"), b = new Date(w.last + "T00:00:00Z");
  try{ return f.formatRange(a, b); }catch(e){ return f.format(a) + " – " + f.format(b); }
}

// What a card on Trips has of its own to say about the account (SY7): changes to send, new
// ones there, or how long since it last agreed when more than a day; else nothing (the
// time is said once, at the top).
export function seenText(r){
  if(unsent(r)) return t("seenWaiting");
  if(r.share && S.stale.has(r.share.id)) return t("seenStale");
  const at = S.seenAt.get(r.id), days = at ? Math.floor((Date.now() - at) / 864e5) : 0;
  return days >= 1 ? t("seenOld", {t: new Intl.RelativeTimeFormat(getLang(), {numeric: "auto"}).format(-days, "day")}) : "";
}

// A trip's card (TR1, TR2): a tap opens the trip; its state in signals, only what there
// is to know; ⋯ opens its sheet, where everything else is.
export const sig = (level, svg, text, name) => `<span class="sig ${level}" data-${name}>${svg}<span>${esc(text)}</span></span>`;
const tripSigns = r => [
  S.syncErrors.has(r.id) && sig("err", SIG_ICON.warn, t("notSyncedBadge"), "sync-error"),
  needsSaving(r) && sig("warn", SIG_ICON.warn, t("unsavedBadge"), "unsaved"),
  r.share && !r.share.gone && r.share.role !== "owner" && sig("info", SIG_ICON.shared, t(r.share.role === "edit" ? "sharedEditBadge" : "sharedReadBadge"), "shared"),
  r.share && !r.share.gone && r.share.publication && sig("ok", SIG_ICON.link, t("published"), "published"),
  !r.public && isLocked(r) && sig("info", LOCK, t("locked"), "locked"),
  // The others are in the cloud: said only of what is not (CL2).
  S.account && onlyHere(r) && !isFresh(r) && sig("info", PHONE, t("onlyHere"), "gone")
].filter(Boolean).join("");

function tripCard(r, current, lang){
  // Someone else's published trip is not "in N days": it is theirs, read here.
  const w = !r.public && tripWhen(r.trip);
  const when = !w ? "" : w.phase === "now" ? t("phaseNow", {d: w.day, n: r.trip.days.length})
    : w.phase === "next" ? (w.inDays === 1 ? t("phaseTomorrow") : t("phaseNext", {n: w.inDays})) : current ? t("phasePast") : "";
  const signs = tripSigns(r);
  return `<div class="tripcard${current ? " current" : ""}">
    <button type="button" class="open" data-act="open" data-id="${esc(r.id)}">${when ? `<span class="when${w.phase === "now" ? "" : " later"}">${esc(when)}</span>` : ""}<b>${esc(r.trip.title)}</b>` +
      `<span class="d">${esc(datesOf(r, lang))} · ${esc(t("daysCount", {n: r.trip.days.length}))}${r.public ? ` · <span data-public-badge>${esc(t("publicBadge", {h: r.public.by}))}</span>` : ""}</span>` +
      (signs ? `<span class="sigline">${signs}</span>` : "") +
      (S.account && r.share && r.share.id && !r.share.gone && !r.public ? `<span class="seen" data-seen="${esc(r.id)}"${seenText(r) ? "" : " hidden"}>${esc(seenText(r))}</span>` : "") + `</button>
    <button type="button" class="iconbtn more" data-act="trip-menu" data-id="${esc(r.id)}" aria-label="${esc(t("tripMore", {t: r.trip.title}))}">${DOTS}</button></div>`;
}

// A trip's sheet (TR3): where it is and its version under the title; what can be done, a
// row each with its value; Delete apart, last (it asks).
export function tripMenu(id){
  const r = S.records.find(x => x.id === id);
  if(!r) return;
  const lang = getLang(), sh = r.share, onAcc = sh && sh.id && !sh.gone, owner = !sh || sh.gone || sh.role === "owner";
  const where = r.public ? t("publicWhere", {h: r.public.by}) : sh ? t(sh.gone ? "onThisPhone" : sh.role === "owner" ? "inCloud" : sh.role === "edit" ? "sharedEdit" : "sharedRead") : t("onThisPhone");
  const ver = t("versionLabel") + " " + shortId(r.trip.version.id) + (r.trip.version.date ? ", " + new Intl.DateTimeFormat(lang, {day: "numeric", month: "short", hour: "2-digit", minute: "2-digit"}).format(new Date(r.trip.version.date)) : "");
  const n = 1 + r.trip.version.history.length;
  const row = (act, label, value = "", cls = "") => `<button type="button"${cls ? ` class="${cls}"` : ""} data-act="${act}" data-id="${esc(r.id)}">${esc(label)}${value ? `<span class="val">${esc(value)}</span>` : ""}</button>`;
  const rows = [
    r.public && row("base-copy", t("useAsBase")),
    readOnly(r) && row("make-copy", t("makeCopy")),
    onAcc && sh.role === "owner" && S.account && row("share-trip", t("share")),
    row("history", t("history"), n === 1 ? t("versionsOne") : t("versionsN", {n})),
    row("save", t("saveFile")),
    !r.public && owner && row("lock", t(isLocked(r) ? "unlock" : "lock"))
  ].filter(Boolean).join("");
  const notes = [S.syncErrors.has(r.id) && t("notSynced", {why: S.syncErrors.get(r.id)}), needsSaving(r) && t("unsaved")].filter(Boolean);
  // With the group (G1): two boxes, on a trip shared with someone, signed in.
  // "Receive from the group", ticked to start (T5), and "Where I go" (T6).
  const g = {where: false, ...(r.group || {}), receive: !(r.group && r.group.receive === false)};
  const box = (k, label, help) => `<label class="found-row"><input type="checkbox" data-group-box="${k}"${g[k] ? " checked" : ""}><span><b>${esc(label)}</b><small>${esc(help)}</small></span></label>`;
  const group = onAcc && sh.shared && S.account ? `<section class="groupbox"><h3 class="sheet-h">${esc(t("groupTitle"))}</h3>${box("receive", t("groupReceive"), t("groupReceiveHelp"))}${box("where", t("groupWhere"), t("groupWhereHelp"))}</section>` : "";
  const dlg = openSheet({title: r.trip.title, cls: "tripmenu", body: `
    <p class="sub"><span class="where">${esc(where)}</span> · <span data-version="${esc(r.trip.version.id)}">${esc(ver)}</span></p>
    ${r.trip.basedOn ? `<p class="sub" data-based-on>${esc(t("basedOnLine", {t: r.trip.basedOn.title, h: r.trip.basedOn.by}))} <a href="${esc(r.trip.basedOn.url)}" target="_blank" rel="noopener">↗</a></p>` : ""}
    <div data-where>${whereBox(r)}</div>
    ${notes.map(x => `<p class="unsaved">${esc(x)}</p>`).join("")}
    <nav class="me-list" aria-label="${esc(r.trip.title)}">${rows}</nav>
    ${group}
    <nav class="me-list" aria-label="${esc(t("remove"))}">${row("remove", t("removeAsk"), "", "danger")}</nav>`});
  dlg.addEventListener("click", e => {
    const act = e.target.closest("[data-act]");
    // What it opens, dismissed, brings this sheet back (SH7).
    if(act){ dlg.close(); if(!["open", "remove-done"].includes(act.dataset.act)) cameFrom(() => tripMenu(r.id)); runAct(act); }
  });
  // How many are up there now: known when it answers, without moving the sheet.
  if(S.account && isMine(r) && !S.limits) freshLimits().then(l => { const now = S.records.find(x => x.id === id), $w = dlg.querySelector("[data-where]"); if(l && now && $w) $w.innerHTML = whereBox(now); });
  dlg.addEventListener("change", e => { if(e.target.matches("[data-group-box]")) setGroupBox(r.id, e.target); });
}

// A box of "With the group" (G1, T5): saved on the service at once; offline or refused, it
// goes back as it was. Receiving again, what the group did meanwhile comes (fromGroup).
async function setGroupBox(id, input){
  const rec = S.records.find(r => r.id === id);
  if(!rec || !rec.share || !rec.share.id) return;
  const was = {where: false, ...(rec.group || {}), receive: !(rec.group && rec.group.receive === false)}, want = {...was, [input.dataset.groupBox]: input.checked};
  input.disabled = true;
  try{
    const g = await serviceApi().putGroup(rec.share.id, want.where ? whereOf(rec.priv) : null, false, want.receive);
    const now = S.records.find(r => r.id === id);
    await keepSynced(withGroup({...now, share: {...now.share, groupSent: g.where ? canonical(whereOf(now.priv)) : null}}, g, S.account && S.account.handle));
    render();
  }catch(e){ input.checked = !input.checked; toast(e && e.status === 0 ? t("groupOffline") : accountError(e)); }
  finally{ input.disabled = false; }
}

// The Trips page: the active trip on top, in full; the others below, a line each,
// grouped (under way, coming, past by year) or in one list by name or by recent use,
// found by title or city when there are many. A line opens to the trip's details.
export function renderTrips(){
  const lang = getLang();
  const active = S.rec ? S.records.find(r => r.id === S.rec.id) || null : null;
  const activeCard = !active ? "" : `<section class="active-trip" aria-label="${esc(t("activeTrip"))}">${tripCard(active, true, lang)}</section>`;
  const others = S.records.filter(r => r !== active);
  const q = (S.tripSearch || "").trim().toLowerCase();
  const found = !q ? others : others.filter(r => [r.trip.title, ...r.trip.days.map(d => d.city || "")].some(x => String(x).toLowerCase().includes(q)));
  const row = r => tripCard(r, false, lang);
  const sort = S.ui.tripSort || "date";
  let list;
  if(sort === "name") list = found.slice().sort((a, b) => a.trip.title.localeCompare(b.trip.title, lang)).map(row).join("");
  else if(sort === "recent") list = found.slice().sort((a, b) => b.importedAt - a.importedAt).map(row).join("");
  else{
    const by = {now: [], next: [], past: new Map()}, theirs = [];
    for(const r of found){
      if(r.public){ theirs.push(r); continue; }
      const x = tripWhen(r.trip);
      if(x.phase === "past"){ const y = (x.last || "").slice(0, 4); by.past.set(y, [...(by.past.get(y) || []), r]); }
      else by[x.phase].push(r);
    }
    const start = r => r.trip.days[0] ? r.trip.days[0].date : "", end = r => r.trip.days.length ? r.trip.days[r.trip.days.length - 1].date : "";
    const group = (title, rs) => rs.length ? `<h3 class="trip-group">${esc(title)}</h3>${rs.map(row).join("")}` : "";
    list = group(t("groupNow"), by.now.sort((a, b) => start(a).localeCompare(start(b))))
      + group(t("groupNext"), by.next.sort((a, b) => start(a).localeCompare(start(b))))
      + [...by.past.keys()].sort().reverse().map(y => group(t("groupPast", {y}), by.past.get(y).sort((a, b) => end(b).localeCompare(end(a))))).join("")
      + group(t("groupPublic"), theirs.sort((a, b) => b.importedAt - a.importedAt));
  }
  const tools = others.length < 2 ? "" : `<div class="trip-tools">
      ${others.length >= 6 ? `<input type="search" data-trips-search placeholder="${esc(t("searchTrips"))}" aria-label="${esc(t("searchTrips"))}" value="${esc(S.tripSearch || "")}">` : ""}
      <select data-trips-sort aria-label="${esc(t("sortBy"))}">${["date", "name", "recent"].map(k => `<option value="${k}"${k === sort ? " selected" : ""}>${esc(t("sort_" + k))}</option>`).join("")}</select>
    </div>`;
  const cards = activeCard + (others.length ? `<section class="sec my-trips"><div class="list-head"><h2>${esc(t("myTrips", {n: others.length}))}</h2></div>${tools}
    ${list || `<p class="foot">${esc(t("noTripsFound"))}</p>`}</section>` : "");
  // No title to see (the pile in the bar says where you are), and no sync line: the account
  // is synced from You; a card says what it has of its own (SY7).
  return `
  <h1 class="sr-only">${esc(t("yourTrips"))}</h1>
  ${movedCard()}
  ${errorBox()}
  ${noPlaceCard()}
  ${lightenCard()}
  ${cards}
  ${tripsOff()}
  <section class="sec add-trip"><h2>${esc(t("addTrip"))}</h2>
    <div class="actions">
      <button type="button" class="btn primary" data-act="pick">${esc(t("loadFile"))}</button>
      <button type="button" class="btn" data-act="paste-any">${esc(t("paste"))}</button>
      ${S.records.some(r => r.fileName === "demo-trip.json") ? "" : `<button type="button" class="btn" data-act="demo">${esc(t("tryDemo"))}</button>`}
    </div>
    ${assistantRow()}
  </section>`;
}
