// The open trip (design/README.md, L1–L6, LK1–LK3, E1–E6): opening one and switching,
// keeping it, what comes in as a file or as changes and how it is joined, read only and
// locked, and changing it as a new version (with Undo). A screen module.

import { S, scrollToY, applyLang, render, versions } from "./shell.js";
import { accountError } from "./account.js";
import { addDay, addPlan, addStop, copyStops, ensureIds, moveDayStops, moveWarnings, removeDay, removePlan, renamePlan, swapDays, updateDay, updateStop } from "../trip/edit.js";
import { apply, inspect, isHistory, joinChanges, keepHistory, prepare, restore, saveEdit, separate } from "../trip/trips.js";
import { applyChanges, isChanges } from "../trip/changes.js";
import { areaAround } from "../trip/places/geocode.js";
import { ask } from "../ui/ask.js";
import { askClashes, noteClashes } from "./clashes.js";
import { atTime } from "../program/parts.js";
import { canonical, contentOf, shortId } from "../context/version.js";
import { counts, diffTrips } from "../trip/diff.js";
import { cutShort, dateParts, weekdayName } from "../context/util.js";
import { describe, openHistory } from "./history.js";
import { addedAgain, emptySet, signed, followIds as followIdsPrivate, followStops, join as joinPrivate, marksInto, newOwner, onLoad as privateOnLoad, setAtStop, splitPrivate, unlinkStop, withMarks } from "../trip/private.js";
import { followNewIds, keepSynced, syncSoon } from "./sync.js";
import { getLang, t } from "../context/i18n.js";
import { loadRates, moneyOptions, shortDay } from "./costs.js";
import { lockOnAccount, serviceApi } from "../context/share.js";
import { versionList } from "./past.js";
import { makeCopy } from "./arrive.js";
import { openDayEditor, openMoveDay, openStopEditor } from "./editor.js";
import { openFindPositions } from "./positions.js";
import { openPlanEditor } from "./plan-editor.js";
import { isUnplaced, planShown } from "./day.js";
import * as store from "../context/store.js";
import { upgrade, validateTrip } from "../trip/trip.js";
import { withGroup, moveMarks } from "../program/marks.js";
import { listsOf } from "../program/days.js";
import { chosenPlan } from "../program/choices.js";
import { newStopId } from "../trip/ids.js";

import { forgetOffer, toast } from "../ui/message.js";
import { googleKey, nameOf, route, todayIndex, trip } from "./shell.js";
import { editStop, mayChange, othersOnTrip, sureForAll, wasIn } from "./day-actions.js";

export async function openRecord(rec){
  S.rec = rec || null;
  S.state = {done: {}, skipped: {}, plans: {}};
  if(rec){
    const saved = await store.getKV("state:" + rec.id);
    if(saved && typeof saved === "object") S.state = {done: saved.done || {}, skipped: saved.skipped || {}, plans: saved.plans || {},
      ...(saved.notesOpen ? {notesOpen: true} : {}), ...(saved.unplaced ? {unplaced: saved.unplaced} : {})};
    // What the group did that this phone has and has not taken yet (an app of before kept it
    // apart, and a trip with nothing new is not synced at start): taken now (T5).
    if(rec.group && rec.share && S.account){
      const took = withGroup(rec, rec.group, S.account.handle);
      if(took !== rec && canonical(took) !== canonical(rec)){ rec = took; S.rec = rec; S.records = S.records.map(r => r.id === rec.id ? rec : r); await store.putTrip(rec); }
    }
    S.state = marksInto(S.state, rec.priv);
    S.wxLog = (await store.getKV("wxlog:" + rec.id).catch(() => null)) || {};
    followNewIds();
    saveState();   // the marks of before into the set, once
    await store.setKV("active", rec.id);
    // Something new on the account for it, not fetched yet (SY8): now that it is open.
    if(rec.share && rec.share.id && S.stale.has(rec.share.id) && !rec.share.gone) syncSoon(0, new Set([rec.share.id]));
  }else{
    await store.delKV("active");
  }
  S.openStops.clear();
  S.openCosts.clear();
  S.openCostRows.clear();
  S.picked = "";
  applyLang();
  document.title = rec ? rec.trip.title : "Tascavia";
  await loadRates();
}

// Saves a trip record and makes it the open one. `exported` is the version the
// traveller already has as a file: a newer one is said on the trip's card (needsSaving).
export async function keepRecord(rec){
  await store.putTrip(rec);
  const was = S.records.find(r => r.id === rec.id);
  if(!was || was.trip.version.id !== rec.trip.version.id) forgetOffer();
  S.records = S.records.filter(r => r.id !== rec.id).concat(rec);
  if(S.rec && S.rec.id === rec.id){ S.rec = rec; document.title = rec.trip.title; }
  else await openRecord(rec);
  syncSoon();
}

// A trip on the service, as it is here: a file adds nothing to keep it safe.
export const synced = rec => !!(rec && rec.share && !rec.share.gone && rec.share.head === rec.trip.version.id && canonical(rec.share.privBase || null) === canonical(rec.priv || null));
export const needsSaving = rec => !!rec && !synced(rec) && (rec.exported !== rec.trip.version.id || !!rec.privUnsaved);

// The private expenses of the open trip, and this phone's owner code, made when needed.
export const privOf = () => (S.rec && S.rec.priv) || null;
export function ownerNow(prefer){
  if(!S.owner){ S.owner = prefer || newOwner(); store.setKV("owner", S.owner).catch(() => {}); }
  return S.owner;
}

// A list of changes written by an AI assistant (js/trip/changes.js): applied to the trip it
// names, or to the open one, as one new version, like an edit made on this phone. The same
// answer given twice counts once, unless asked (`again`): then on the trip as it is.
async function importChanges(data, again = false){
  const rec = data.trip ? S.records.find(r => r.id === data.trip) : S.rec;
  const fail = items => { S.importError = {title: t("changesFailed"), items: items.slice(0, 12), all: items}; render(); scrollToY(0); };
  // Not on this phone (a private window closed, the browser cleared): said as it is; what
  // goes to the assistant asks for the whole trip, which its chat has.
  if(!rec && data.trip){ S.importError = {title: t("changesNoTripTitle"), items: [t("changesNoTripWhy", {id: data.trip})], all: [], ai: t("changesNoTripAi", {id: data.trip}), help: t("changesNoTripHelp")}; render(); scrollToY(0); return; }
  if(!rec) return fail([t("changesNoOpen")]);
  if(readOnly(rec)) return fail([t("readOnlyNoChanges", {t: rec.trip.title})]);
  if(isLocked(rec) && data.changes.some(c => !Object.values(c || {}).some(x => x && x.private))) return fail([lockedText(rec, "lockedNoChanges", {t: rec.trip.title})]);
  // Written for the version the outline showed: when the trip changed since, applied
  // to that version and joined with what came after. A version this phone does not
  // have: tried on the trip as it is.
  const behind = !again && !!data.from && data.from !== rec.trip.version.id;
  const from = behind ? await versions.get(rec.id, data.from) : null;
  const res = applyChanges(from || rec.trip, data, rec.priv || null, S.owner);
  if(!res.ok) return fail(behind && !from ? [t("changesOtherVersion", {v: shortId(data.from)}), ...res.errors] : res.errors);
  if(res.priv && !res.priv.owner) res.priv.owner = ownerNow();
  S.importError = null;
  if(S.rec !== rec) await openRecord(rec);
  const alreadyThere = () => toast(t("changesAlready"), {label: t("changesAgain"), run: () => importChanges(data, true)});
  // Private expenses only: no version tells the same answer, given twice, from another.
  const onlyPriv = canonical(contentOf(res.trip)) === canonical(contentOf(from || rec.trip));
  if(!again && onlyPriv && addedAgain(rec.priv, res.priv)) return alreadyThere();
  if(!from){
    const before = rec.trip;
    await applyEdit(() => ({trip: res.trip, marks: res.moves, priv: res.priv}), "changesApplied", res.counts);
    knowAfterChanges(before, res);
    return;
  }
  const trip = await joinChanges(versions, rec.trip, from, res.trip);
  const priv = emptySet(res.priv) ? null : res.priv;
  const privChanged = canonical(priv) !== canonical(rec.priv || null);
  // These very changes, on that same version, are in its history already, and their private
  // expenses with them: again only if asked.
  if(trip === rec.trip && !(onlyPriv && privChanged)) return alreadyThere();
  noteClashes(rec.id, from, res.trip, rec.trip);
  if(res.moves.length){ S.state = moveMarks(S.state, res.moves); saveState(); }
  const next = {...S.rec, trip, priv, ...(privChanged ? {privUnsaved: true} : {})};
  await keepRecord(next);
  render();
  toast(trip === rec.trip ? t("privSaved") : t("changesJoined", {...res.counts, f: shortId(data.from), v: shortId(trip.version.id)}));
  askClashes();
}

// An assistant's changes that moved stops to other days (MV6): what to know there, said
// once they are applied, with Undo.
function knowAfterChanges(before, res){
  const lines = [];
  for(const m of res.moves || []){
    if(!m.toDate || m.toDate === m.date) continue;
    const d = res.trip.days.find(x => x.date === m.toDate);
    const list = d ? (d.plans ? (d.plans.find(p => p.id === m.toPlan) || {stops: []}).stops : d.stops) : [];
    const s = list.find(x => x.id === m.to);
    if(!s) continue;
    for(const w of moveWarnings(before, s, {date: m.toDate, plan: m.toPlan || null}, {date: m.date, plan: m.plan || null, id: m.from}))
      lines.push(w.kind === "closed" ? (w.date ? t("mwClosedDate", {s: s.title, d: shortDay(m.toDate)}) : t("mwClosed", {s: s.title, d: weekdayName(w.weekday, getLang())}))
        : w.kind === "booked" ? t("mwBooked", {s: s.title, d: shortDay(m.date)}) : w.kind === "time" ? t("mwTime", {s: s.title, when: atTime(w.time), x: w.title}) : t("mwGroup", {s: s.title, g: w.name}));
  }
  if(!lines.length || !S.rec || S.rec.trip === before) return;
  const after = S.rec.trip;
  toast(t("changesKnow", {k: lines.slice(0, 2).join(" ") + (lines.length > 2 ? " +" + (lines.length - 2) : "")}), {label: t("undo"), run: () => undoEdit(before, after, res.moves)});
}

// demo: the example's private expenses are taken without asking.
export async function importText(text, name, {demo = false, said = ""} = {}){
  let data;
  try{ data = JSON.parse(text); }
  catch(e){
    // Copied while the assistant was still writing it: nothing to fix, only to wait.
    if(cutShort(text)){ S.importError = {title: t("jsonCutTitle"), items: [t("jsonCutWhy")]}; render(); scrollToY(0); return; }
    const why = t("notJson") + " " + String(e && e.message || "");
    S.importError = {title: t("importFailed"), items: [why], all: [why]};
    render(); scrollToY(0); return;
  }
  if(isChanges(data)){ await importChanges(data); return; }
  // A trip with its history: its versions kept first (each checked), then the trip as any file.
  if(isHistory(data)) data = (await keepHistory(versions, data)).trip;
  data = upgrade(data);   // a file in the old format is converted, then checked
  // Its stops get ids of their own, and one copied with its id (an assistant that copied
  // a stop) another: the original is the one where the version it was made from has it.
  if(data && typeof data === "object" && !Array.isArray(data)){
    const v = data.version && typeof data.version.id === "string" && typeof data.id === "string" ? await versions.get(data.id, data.version.id).catch(() => null) : null;
    data = ensureIds(data, v).trip;
  }
  const res = validateTrip(data);
  if(!res.ok){ S.importError = {title: t("importFailed"), items: res.errors.slice(0, 12), all: res.errors}; render(); scrollToY(0); return; }
  S.importError = null;
  try{
    // The private expenses travel apart: they never enter a version (js/trip/private.js).
    const {trip: shared, priv: file} = splitPrivate(data);
    const {trip: incoming} = await prepare(shared);
    const theirs = followIdsPrivate(file, incoming);
    const local = S.records.find(r => r.id === incoming.id);
    let pv = demo && theirs ? {action: "mine"} : privateOnLoad(local ? local.priv || null : null, theirs, S.owner);
    const check = pv.action === "ask" ? {label: t("privCheck", {n: theirs.expenses.length}), checked: pv.yes} : null;
    // asked: the merge question had the box for the private expenses.
    let rec, message, asked = false, mine = local ? local.priv || null : null;
    if(!local){
      await versions.put(incoming);
      rec = {id: incoming.id, trip: incoming, importedAt: Date.now(), fileName: name || "", exported: incoming.version.id};
      message = said || t("imported", {t: incoming.title});
    }else{
      const x = await inspect(versions, local.trip, incoming);
      // Locked: nothing of this file goes into it (another trip with the same id may go apart).
      if(isLocked(local) && x.kind !== "same" && !x.unrelated){
        S.importError = {title: t("importFailed"), items: [lockedText(local, "lockedNoFile", {t: local.trip.title})]};
        render(); scrollToY(0);
        return;
      }
      asked = x.kind === "diverged" && !x.unrelated;
      const choice = x.kind !== "diverged" ? (x.kind === "newer" ? "take" : "keep")
        : x.unrelated ? await chooseUnrelated(x) : await chooseMerge(x, check);
      if(choice === null) return;   // the traveller cancelled: nothing changes
      if(choice === "separate"){
        // Another trip with the same id: a trip of its own, with its own private expenses.
        const trip = await separate(versions, incoming, new Set(S.records.map(r => r.id)));
        rec = {id: trip.id, trip, importedAt: Date.now(), fileName: name || "", exported: incoming.version.id};
        message = t("recvSeparate", {t: trip.title});
        mine = null;
        if(pv.action !== "none") pv = privateOnLoad(null, theirs, S.owner);
      }else{
        const trip = await apply(versions, x, choice);
        const v = shortId(trip.version.id);
        rec = {...local, trip, importedAt: Date.now(), fileName: name || local.fileName};
        if(x.kind === "same") message = t("recvSame", {v});
        else if(x.kind === "newer"){ rec.exported = trip.version.id; message = t("recvNewer", {t: trip.title, v}); }
        else if(x.kind === "older"){
          // Nothing changes, unless the traveller wants this older file back; its private
          // expenses are older too.
          toast(t("recvOlder", {v}), {label: t("backToFile"), run: () => backToFile(x)});
          return;
        }
        else if(choice === "theirs"){ message = t("recvTheirs", {v}); }
        else { noteClashes(rec.id, x.base, x.local, x.incoming); const c = counts(diffTrips(local.trip, trip)); message = t("recvMerged", {a: c.added, c: c.changed, r: c.removed, v}); }
      }
    }
    // The file's private expenses: taken when they are this phone's, or when the
    // traveller says so (in the merge question, or in one of their own).
    const take = pv.action === "mine" || (pv.action === "ask" && (asked ? check.checked : await askPrivate(theirs, pv.yes)));
    if(take){
      rec.priv = joinPrivate(mine, theirs, ownerNow(theirs.owner));
      message += " " + t("privLoaded", {n: theirs.expenses.length});
    }else if(pv.action === "other") message += " " + t("privOther");
    await keepRecord(rec);
    store.askPersistence();
    if(location.hash) history.replaceState(null, "", location.pathname + location.search);
    render();
    scrollToY(0);
    toast(message);
    askClashes();
  }catch(e){
    S.importError = {title: t("importFailed"), items: [String(e && e.message || e)]};
    render();
  }
}

// Both the file and this phone changed: show what, and ask what to do. `check`: the box
// for the file's private expenses, when there is a question about them.
async function chooseMerge(x, check){
  const answer = await ask({
    check: check || undefined,
    title: t("divTitle"),
    text: [
      {title: t("divInFile"), items: describe(x.theirs, 4)},
      {title: t("divOnPhone"), items: describe(x.mine, 4)},
      x.base ? "" : t("divNoBase")
    ],
    actions: [{id: "cancel", label: t("cancel")}, {id: "theirs", label: t("useFile")}, {id: "merge", label: t("mergeBoth"), kind: "primary"}]
  });
  return answer === "theirs" || answer === "merge" ? answer : null;
}

// The file and the trip on this phone have the same id but no version in common: most
// likely two trips with the same name and first day (a friend's), or the same trip
// written again from scratch, which is joined as before.
async function chooseUnrelated(x){
  const answer = await ask({title: t("unrelTitle"), text: t("unrelText", {t: x.incoming.title}),
    actions: [{id: "cancel", label: t("cancel")}, {id: "merge", label: t("mergeBoth")}, {id: "separate", label: t("keepApart"), kind: "primary"}]});
  return answer === "merge" || answer === "separate" ? answer : null;
}

// A file with private expenses that may not be this traveller's: add them or not.
// `yes`: they are no one's yet (an assistant wrote them), and adding is suggested.
async function askPrivate(priv, yes){
  const n = priv.expenses.length;
  const answer = await ask({title: t("privTitle"), text: t(yes ? "privTextNew" : "privText", {n}),
    actions: [{id: "no", label: t("privSkip")}, {id: "yes", label: t("privTake"), kind: yes ? "primary" : ""}]});
  return answer === "yes";
}

// An older file loaded on purpose: its content comes back as a new version.
export async function backToFile(x){
  if(!editable(S.records.find(r => r.id === x.local.id))) return;
  const trip = await apply(versions, x, "back");
  const rec = {...S.records.find(r => r.id === trip.id), trip};
  await keepRecord(rec);
  render();
  toast(t("recvBack", {v: shortId(trip.version.id)}));
}

// The history of a trip, the open one or not, with a way back to any version this phone has.
export function showHistory(id){
  const rec = S.records.find(r => r.id === id);
  if(!rec) return;
  // On the account, the service says who made each version, and whether a chat did.
  const onAccount = S.account && rec.share && rec.share.id && !rec.share.gone && !rec.public;
  const who = onAccount ? async () => ({me: S.account.handle, versions: await versionList(rec)}) : null;
  // Restoring a shared trip changes it for everyone: the question says who will see it.
  const forAll = async () => { const o = await othersOnTrip(rec); return o === null ? "" : o.length ? t("restoreShared", {who: o.join(", ")}) : t("restoreSharedAnyone"); };
  // The versions this phone has not got come from the account, which keeps them all.
  const fetchVersion = onAccount ? vid => serviceApi().version(rec.share.id, vid) : null;
  openHistory({trip: rec.trip, versions, who, value: (f, x) => wasIn(f, x, rec.trip), own: rec.priv ? rec.priv.expenses : [], forAll, fetchVersion, onRestore: async vid => {
    if(!editable(rec)) return;
    const {trip} = await restore(versions, rec.trip, vid);
    const next = {...rec, trip};
    await keepRecord(next);
    render();
    toast(t("restored", {v: shortId(trip.version.id)}));
  }}).catch(err => toast(String(err.message || err)));
}

/* ---------- locked trips ---------- */

// A locked trip stays at its version: no edit, no file or chat taken into it, no
// version brought back, no deleting, until it is unlocked. Ticks and private expenses
// are not the trip's version: they stay free. On the account, the lock is the
// service's (its owner's, for everyone); on this phone only, this phone's.
// A trip opened from someone's page ("Open in Tascavia") is read only, as a locked trip, for
// good: it is theirs. To change it, "Use as a base" makes a copy.
export const isLocked = rec => !!(rec && (rec.locked || rec.public || (rec.share && !rec.share.gone && rec.share.locked)));
// What a locked trip says when something would change it: its own words for a trip of someone else's.
const lockedText = (rec, key, vars) => rec && rec.public ? t("publicNoEdit", {h: rec.public.by}) : t(key, vars);
// Shared with me read only (RO1): to look at; to change it or tick it, a copy of my own.
export const readOnly = (rec = S.rec) => !!(rec && rec.share && !rec.share.gone && rec.share.role === "read");
export const editable = (rec = S.rec) => {
  if(readOnly(rec)){ toast(t("readOnlyNoEdit"), {label: t("makeCopy"), run: () => makeCopy(rec.id)}); return false; }
  if(!isLocked(rec)) return true; toast(lockedText(rec, "lockedNoEdit")); return false;
};

export async function toggleLock(id){
  const rec = S.records.find(r => r.id === id);
  if(!rec || rec.public) return;
  const locked = isLocked(rec), title = rec.trip.title;
  const yes = await ask({title: t(locked ? "unlockTitle" : "lockTitle"), text: t(locked ? "unlockText" : "lockText", {t: title}),
    actions: [{id: "no", label: t("cancel")}, {id: "yes", label: t(locked ? "unlock" : "lock"), kind: "primary"}]});
  if(yes !== "yes") return;
  let next;
  if(rec.share && rec.share.id && !rec.share.gone && S.account){
    // On the account: the owner's lock, for every phone and person; it needs the service.
    try{ const r = await lockOnAccount(rec.share.id, !locked); next = {...rec, share: {...rec.share, locked: r.locked}}; }
    catch(e){ toast(e && e.status === 0 ? t("removeNeedsNet") : accountError(e)); return; }
  }else next = {...rec, locked: !locked};
  await keepSynced(next, rec);
  render();
  toast(t(locked ? "unlockedDone" : "lockedDone", {t: title}));
}

/* ---------- editing stops ---------- */

// Applies an edit to the open trip: a new version, kept on the phone, said in a
// few words. `change(trip)` returns {trip, marks?, priv?}: marks move ticks with a
// stop; priv, the private expenses after the edit (no version: privMessage says so).
// A locked trip takes only what leaves its version alone (private expenses).
// `form`: made with a form and Save, so not asked first: on a shared trip, saved for
// everyone says so after, with Undo. `on`: the trip its form was opened on; when another
// change came meanwhile, the form's is joined with it, as an assistant's is.
export async function applyEdit(change, message, extra = {}, privMessage = "privSaved", {form = false, undo = false, on = S.rec.trip} = {}){
  const cur = S.rec.trip, had = privOf();
  const out = change(on);
  if(readOnly() && !editable()) return;
  if(isLocked(S.rec) && canonical(contentOf(out.trip)) !== canonical(contentOf(on))){ toast(lockedText(S.rec, "lockedNoEdit")); return; }
  const next = on === cur ? (await saveEdit(versions, cur, out.trip)).trip : await joinChanges(versions, cur, on, out.trip), changed = next !== cur;
  if(on !== cur) noteClashes(S.rec.id, on, out.trip, cur);
  const priv = out.priv === undefined ? had : emptySet(out.priv) ? null : signed(had, out.priv);
  const privChanged = canonical(priv) !== canonical(had);
  if(!changed && !privChanged) return;
  if(out.marks && out.marks.length){ S.state = moveMarks(S.state, out.marks); saveState(); }
  const rec = {...S.rec, trip: next, ...(privChanged ? {priv, privUnsaved: true} : {})};
  await keepRecord(rec);
  render();
  askClashes();
  // A change for the group made with one tap (T8): said with Undo.
  if(undo && changed) toast(t(message, {v: shortId(next.version.id), ...extra}), {label: t("undo"), run: () => undoEdit(cur, next, out.marks)});
  else toast(changed ? t(message, {v: shortId(next.version.id), ...extra}) : t(privMessage));
  if(form && changed) othersOnTrip().then(others => {
    if(others === null || S.rec.trip !== next) return;
    toast(others.length ? t("savedForAll", {who: others.join(", ")}) : t("savedForAllAnyone"), {label: t("undo"), run: () => undoEdit(cur, next, out.marks)});
  });
}

// Undo, right after a change saved for everyone: a new version with the content from
// before (as History → Restore), while nothing else changed since. The ticks and the
// private expenses that followed moved stops go back with them.
async function undoEdit(before, after, moves = []){
  if(!S.rec || S.rec.trip.version.id !== after.version.id){ toast(t("undoLate")); return; }
  const back = moves.map(m => ({date: m.toDate || m.date, plan: m.toDate ? m.toPlan : m.plan, from: m.to, to: m.from, toDate: m.date, toPlan: m.plan}));
  await applyEdit(() => ({trip: JSON.parse(JSON.stringify(contentOf(before))), marks: back, priv: followStops(privOf(), back)}), "undone");
}

export function currentPlace(){
  const r = route();
  if(r.name !== "day") return {dayIndex: Math.max(0, todayIndex()), planId: null};
  const d = trip().days[r.i];
  const plan = planShown(d);
  return {dayIndex: r.i, planId: plan ? plan.id : null};
}

export function editorBase(){
  return {trip: trip(), timezone: trip().timezone, googleKey: googleKey()};
}

// The trip with the day a stop goes to, when the form chose a new one after the last.
export const withDay = (tr, newDay) => newDay ? addDay(tr, {...newDay, stops: []}) : tr;
// The day a stop went to, shown; `plan`: with that plan looked at, when the day goes with another (G3).
export const goToDay = (date, plan = null) => {
  const k = trip().days.findIndex(d => d.date === date), d = trip().days[k], look = !!(d && plan && d.plans && planShown(d).id !== plan);
  if(look) S.look = {rec: S.rec.id, date, plan, opt: null};
  if(route().name !== "day" || route().i !== k) location.hash = "#day-" + (k + 1);
  else if(look) render();
};

// A new stop: on the day on screen, or today when the trip is under way; with
// newDay, on a new day after the last.
export function newStop(prefill, newDay = false){
  if(!editable()) return;
  const here = currentPlace(), ti = todayIndex();
  const dayIndex = route().name === "day" ? here.dayIndex : (ti >= 0 ? ti : 0);
  openStopEditor({...editorBase(), money: moneyOptions(), dayIndex, planId: here.planId, prefill, newDay,
    onSave: ({stop, date, plan, newDay, priv: paid}) => applyEdit(tr => {
      const out = addStop(withDay(tr, newDay), {date, plan}, stop);
      return {trip: out.trip, priv: paid ? setAtStop(privOf(), out.trip, ownerNow(), {date, stop: out.ref.id, title: stop.title}, paid, null) : undefined};
    }, newDay ? "dayAdded" : "stopAdded", newDay ? {d: nameOf(date)} : {}, "privAdded", {form: true})
      .then(() => goToDay(date))
      .catch(err => toast(String(err.message || err)))});
}

// The day on screen: its city, title, night and notes (DY1–DY4).
export const stopsOfDay = d => d.plans ? d.plans.flatMap(p => p.stops) : d.stops;
export function editDay(open){
  if(!editable()) return;
  const on = trip(), i = currentPlace().dayIndex, d = on.days[i];
  openDayEditor({day: d, number: i + 1, total: on.days.length, beforeName: i ? nameOf(on.days[i - 1].date) : "", open,
    cities: [...new Set(on.days.map(x => x.city).filter(Boolean))], before: i ? on.days[i - 1].stay : undefined,
    onAddPlan: addPlanHere,
    // Its plans renamed, or taken away with their stops (PA4); what was paid there stays.
    onSave: (set, plans = {}, gone = []) => applyEdit(tr => {
      const out = {trip: Object.entries(plans).reduce((t1, [id, name]) => renamePlan(t1, d.date, id, name), updateDay(tr, d.date, set)), marks: [], priv: privOf()};
      for(const id of gone){
        for(const s of d.plans.find(p => p.id === id).stops) out.priv = unlinkStop(out.priv, d.date, s.id);
        const res = removePlan(out.trip, d.date, id);
        out.trip = res.trip;
        out.marks.push(...res.marks);
      }
      return out;
    }, "daySaved", {}, "privSaved", {form: true, on}).catch(err => toast(String(err.message || err)))});
}

// The day on screen deleted with its stops, asking with what goes counted (DY5); the private
// expenses paid there stay, no longer at a stop.
export async function deleteDay(){
  if(!editable()) return;
  const i = currentPlace().dayIndex, d = trip().days[i], ids = stopsOfDay(d).map(s => s.id), priv = privOf();
  const done = Object.keys(S.state.done || {}).filter(k => k.startsWith(d.date + "|")).length, paid = priv ? priv.expenses.filter(x => x.date === d.date && ids.includes(x.stop)).length : 0;
  const count = (n, one, many) => t(n === 1 ? one : many, {n});
  const what = count(ids.length, "stopsOne", "stopsMany") + (done ? ` (${count(done, "tickedOne", "tickedMany")})` : "");
  const answer = await ask({title: t("deleteDayTitle"), text: t("deleteDayText", {d: dateParts(d.date, getLang()).long, what}) + (paid ? " " + count(paid, "deleteDayPrivOne", "deleteDayPrivMany") : ""),
    actions: [{id: "no", label: t("cancel")}, {id: "yes", label: t("deleteDay"), kind: "danger"}]});
  if(answer !== "yes") return;
  await applyEdit(tr => ({trip: removeDay(tr, d.date), priv: ids.reduce((p, id) => unlinkStop(p, d.date, id), privOf())}), "dayDeleted")
    .then(() => { location.hash = "#day-" + Math.max(1, Math.min(i + 1, trip().days.length)); })
    .catch(err => toast(String(err.message || err)));
}

// The day on screen moved (MV1–MV5): swapped with another, or its stops joined to another.
// One version; ticks, skips, private expenses and the plan looked at follow; on a shared
// trip, asked first, saying who will see it (A9).
// "Add an alternative day" (PA1–PA4): one more plan, from this day's stops, another's, or a
// first stop; then looked at, the day going where it went (G3).
export function addPlanHere(){
  if(!editable()) return;
  const tr = trip(), i = currentPlace().dayIndex, d = tr.days[i], plan = planShown(d), here = plan ? plan.stops : d.stops, key = l => `${l.date}|${l.plan || ""}`;
  const lists = listsOf(tr).filter(l => l.date !== d.date && l.stops.length);
  const label = l => { const n = tr.days.findIndex(x => x.date === l.date), x = tr.days[n], p = x.plans && x.plans.find(y => y.id === l.plan); return [nameOf(l.date), x.title || x.city, p && p.name].filter(Boolean).join(" · "); };
  openPlanEditor({day: nameOf(d.date), names: d.plans ? d.plans.map(p => p.name) : [], shown: plan ? plan.name : "", stops: here.length, others: lists.map(l => ({id: key(l), label: label(l)})),
    onSave: ({name, first, from}) => {
      const save = (stops, priv) => {
        let id = null;
        return applyEdit(cur => {
          const out = addPlan(cur, d.date, {name, stops}, first);
          id = out.id;
          return {trip: out.trip, marks: out.marks, priv: priv ? priv(out.trip) : undefined};
        }, "planAdded", {p: name, g: first || chosenPlan(d).name}, "privAdded", {form: true}).then(() => goToDay(d.date, id));
      };
      const fail = err => toast(String(err.message || err));
      if(from !== "none") return save(copyStops(from === "this" ? here : lists.find(l => key(l) === from).stops, {sameDay: from === "this"})).catch(fail);
      // Nothing to start from: its first stop, asked now (a plan has at least one).
      openStopEditor({...editorBase(), money: moneyOptions(), dayIndex: i, planId: null, forPlan: name,
        onSave: ({stop, priv: paid}) => {
          const s = {id: newStopId(), ...stop};
          return save([s], paid ? made => setAtStop(privOf(), made, ownerNow(), {date: d.date, stop: s.id, title: s.title}, paid, null) : null).catch(fail);
        }});
    }});
}

export function moveDay(){
  if(!mayChange()) return;
  const i = currentPlace().dayIndex;
  openMoveDay({trip: trip(), dayIndex: i, onSave: async ({how, to}) => {
    const from = trip().days[i].date, j = trip().days.findIndex(d => d.date === to);
    const swap = how === "swap", name = k => nameOf(trip().days[k].date), n = {a: name(Math.min(i, j)), b: name(Math.max(i, j)), m: name(i), k: name(j)};
    if(!(await sureForAll(t(swap ? "swapAsk" : "joinAsk", n), t("moveDayChange")))) return;
    await applyEdit(tr => {
      const out = swap ? swapDays(tr, from, to) : moveDayStops(tr, from, to);
      return {...out, priv: followStops(privOf(), out.marks)};
    }, swap ? "daysSwapped" : "dayJoined", n);
    if(swap){
      const p = {...S.state.plans}, a = p[from], b = p[to];
      delete p[from]; delete p[to];
      if(b) p[from] = b;
      if(a) p[to] = a;
      S.state = {...S.state, plans: p};
      saveState();
    }
    const k = trip().days.findIndex(d => d.date === to);
    location.hash = "#day-" + (k + 1);
  }});
}

// The stops of the open day without a position, found all at once (js/screens/positions.js),
// checked, and the ticked ones saved as one version; `only`: one stop's (its sign, where
// its number would be). Those shown and left without one are decided (S.state.unplaced, by id:
// W3): the day's line asks for them no more, nor looks for them; `all`: them too (the day's menu).
export async function findPositions(only = null, all = false){
  if(!editable()) return;
  const here = currentPlace(), d = trip().days[here.dayIndex];
  const listIn = t => { const x = t.days.find(y => y.date === d.date); return !x ? [] : here.planId ? ((x.plans || []).find(p => p.id === here.planId) || {stops: []}).stops : x.stops || []; };
  const list = listIn(trip()), missing = list.filter(s => (only ? s.id === only && s.lat === undefined : isUnplaced(s, all)));
  if(!missing.length) return;
  if(navigator.onLine === false){ toast(t("posFindOffline")); return; }
  const around = list.filter(s => s.lat !== undefined);
  const everywhere = trip().days.flatMap(x => x.plans ? x.plans.flatMap(p => p.stops) : x.stops);
  const res = await openFindPositions({stops: missing.map(s => ({id: s.id, title: s.title, address: s.address})), city: d.city,
    near: areaAround(around) || areaAround(everywhere), around, googleKey: googleKey()});
  if(!res) return;
  if(res.open){ editStop(res.open); return; }
  if(res.found.length) await applyEdit(tr => {
    let out = tr;
    // The trip as it is now (a sync may have come meanwhile): only stops still without one.
    for(const f of res.found){
      const s = listIn(out).find(x => x.id === f.id);
      if(s && s.lat === undefined) out = updateStop(out, {date: d.date, plan: here.planId, id: f.id}, {...s, lat: f.lat, lng: f.lng}).trip;
    }
    return {trip: out};
  }, res.found.length === 1 ? "posSavedOne" : "posSaved", {n: res.found.length});
  const placed = new Set(res.found.map(f => f.id));
  S.state.unplaced = {...S.state.unplaced, ...Object.fromEntries(missing.filter(s => !placed.has(s.id)).map(s => [s.id, true]))};
  saveState();
  render();
}

/* ---------- alternatives (js/program/choices.js) ---------- */

// Ticks, skips, a plan and options of my own: on this phone, and for a trip on the
// account in the personal set too, so they reach all my phones (js/trip/private.js).
export function saveState(){
  if(!S.rec) return;
  store.setKV("state:" + S.rec.id, S.state).catch(() => {});
  if(!S.rec.share || S.rec.share.gone) return;
  const priv = withMarks(privOf(), S.state);
  if(canonical(priv) === canonical(privOf())) return;
  S.rec = {...S.rec, priv};
  S.records = S.records.map(r => r.id === S.rec.id ? S.rec : r);
  store.putTrip(S.rec).catch(() => {});
  syncSoon();
}
