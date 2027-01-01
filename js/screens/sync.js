// The trips and the account agreeing (design/README.md SY1–SY11, G1–G7): what this phone has
// not sent, the stamps checked every 20 seconds, a sync (each trip, its group, its personal
// set), and how it is said (the sync line, the dot on the account's button). A screen
// module (js/screens/app.js).

import { forgetPast } from "./past.js";
import { S, render, renderKeepingFocus, versions } from "./shell.js";
import { TERMS } from "../context/share-api.js";
import { acceptTerms, hasService, removePasskey, serviceApi, whoAmI } from "../context/share.js";
import { accountError, deviceName, openTerms, recently } from "./account.js";
import { apply, followIds, inspect, joinCopies } from "../trip/trips.js";
import { ask } from "../ui/ask.js";
import { askClashes, noteClashes } from "./clashes.js";
import { canonical } from "../context/version.js";
import { esc } from "../context/util.js";
import { getLang, t } from "../context/i18n.js";
import { keepReadOnlyChanges, sayReadOnlyCopies } from "./arrive.js";
import { marksInto, mergePrivate } from "../trip/private.js";
import { isFresh, whoGoes } from "../trip/cloud.js";
import { freshLimits } from "./cloud.js";
import { seenText } from "./trips.js";
import * as store from "../context/store.js";
import { arrivals, syncGroup, syncPrivate, syncTrip } from "../trip/sync.js";

import { toast } from "../ui/message.js";
import { route, trip } from "./shell.js";
import { saveState } from "./session.js";
import { openRecord } from "./session.js";

// Trips with something this phone has not sent yet: a version, ticks, private expenses.
export const unsent = r => !r.public && !r.here && !(r.share && r.share.gone) && (!r.share || !r.share.id
  || r.share.head !== r.trip.version.id
  // Read only, not looked at since 5.3: its changes or marks of before become a copy (RO4).
  || (r.share.role === "read" && !r.share.roKept)
  || canonical(r.priv || null) !== canonical(r.share.privBase || null)
  || !!(r.share.groupPending && ["done", "skipped"].some(k => Object.keys(r.share.groupPending[k] || {}).length)));

// When the last sync went through, in words: the time today, else the day too.
function syncedWhen(at){
  const d = new Date(at), today = new Date().toDateString() === d.toDateString();
  const time = new Intl.DateTimeFormat(getLang(), {hour: "2-digit", minute: "2-digit", hourCycle: "h23"}).format(d);
  return today ? t("syncedToday", {t: time}) : t("syncedOn", {t: new Intl.DateTimeFormat(getLang(), {day: "numeric", month: "short"}).format(d) + ", " + time});
}

// Where the trips are with the account (SY1–SY3), from the moment the app opens: syncing,
// synced (and when), waiting (offline, or changes to send), or not working. kind: busy,
// ok, wait, err, idle (not synced yet since the app opened).
function syncState(){
  // The offline maps on their way to this phone: something received, as a trip is; the sync's own words come first.
  const maps = S.maps && S.online ? {kind: "busy", dir: "down", text: t("mapsComing", S.maps)} : null;
  if(!hasService() || !S.account) return maps;
  const when = S.syncedAt ? syncedWhen(S.syncedAt) : t("syncNever"), waiting = S.records.some(unsent);
  if(S.sync === "busy"){
    const d = S.syncDir || {}, dir = d.up && d.down ? "both" : d.down ? "down" : d.up ? "up" : "";
    return {kind: "busy", dir, text: t(dir === "up" ? "syncSending" : dir === "down" ? "syncReceiving" : "syncBusy")};
  }
  if(!S.online) return {kind: "wait", text: waiting ? t("syncOfflineWaiting") : `${t("syncOffline")} · ${when}`};
  if(S.sync === "error") return {kind: "err", text: `${t("syncError")} · ${when}`};
  if(S.sync === "partial") return {kind: "err", text: t("syncPartial", {n: S.syncErrors.size})};
  // Online, a change goes within seconds (syncSoon): said as on its way.
  if(waiting) return {kind: "busy", dir: "up", text: t("syncWaiting")};
  if(maps) return maps;
  if(S.sync === "ok") return {kind: "ok", text: when};
  return {kind: "idle", text: when};
}

// The circle at the top right says it (SY1): a sign on it, the words for screen readers
// and on a long look (title); You and Trips say it in words.
export function showSync(){
  const b = document.getElementById("me-btn"), st = syncState();
  if(!b) return;
  if(st) b.dataset.sync = st.kind; else delete b.dataset.sync;
  if(st && st.dir) b.dataset.dir = st.dir; else delete b.dataset.dir;
  // On You it is the way back, and You says it in words.
  const said = st && !b.classList.contains("on") ? " · " + st.text : "";
  if(b.dataset.label) b.setAttribute("aria-label", b.dataset.label + said);
  if(b.dataset.tip) b.title = b.dataset.tip + said;
  document.querySelectorAll("[data-sync-text]").forEach(x => { x.querySelector(".stx").textContent = st ? st.text : ""; x.dataset.kind = st ? st.kind : ""; x.dataset.dir = (st && st.dir) || ""; });
  // Each trip's card on Trips: when it last agreed with the account.
  document.querySelectorAll("[data-seen]").forEach(x => { const r = S.records.find(y => y.id === x.dataset.seen); if(r){ x.textContent = seenText(r); x.hidden = !x.textContent; } });
  document.querySelectorAll('[data-act="sync"]').forEach(x => { x.disabled = S.sync === "busy"; });
}

export function forgetSynced(){
  elsewhere.clear(); notNow.clear(); forgetPast();
  S.syncedAt = 0; S.seenAt = new Map(); S.stamps = {all: "-", trips: {}}; S.stale = new Set();
  for(const k of ["syncedAt", "seen", "stamps", "stale"]) store.delKV("share:" + k).catch(() => {});
}

// When the trips last agreed with the account, kept on the phone: at once after a sync,
// at most once a minute after a check that found nothing (a check every 20 seconds).
let seenKept = 0;
function keepSeen(now = false){
  if(!now && Date.now() - seenKept < 60000) return;
  seenKept = Date.now();
  store.setKV("share:syncedAt", S.syncedAt).catch(() => {});
  store.setKV("share:seen", Object.fromEntries(S.seenAt)).catch(() => {});
  store.setKV("share:stamps", S.stamps).catch(() => {});
  store.setKV("share:stale", [...S.stale]).catch(() => {});
}

// Has anything arrived? (SY4) Asked every 20 seconds while the app is open and in sight,
// and at once when it comes back: the stamp of all the trips; the same, a few bytes, and
// the trips agree with the account; another, the trips whose stamp moved are synced (and
// those with something to send). A trip new on the account, or gone from it: all.
const CHECK_EVERY = 20000;
// Trips of the account that do not come here: another with the same id is on this phone; or it
// did not come just now (until when it is not asked again).
const AGAIN_MS = 60000, elsewhere = new Set(), notNow = new Map();
const whatArrived = (was, now) => arrivals({was, now, open: S.rec && S.rec.share && S.rec.share.id,
  here: new Set(S.records.map(r => r.share && r.share.id).filter(Boolean)),
  left: new Set([...S.hidden, ...elsewhere, ...[...notNow].filter(([, until]) => until > Date.now()).map(([id]) => id)])});
export let checking = false;
export async function checkStamps(){
  if(!hasService() || !S.account || !S.online || syncing || checking || document.visibilityState !== "visible") return;
  checking = true;
  askClashes();   // what waited for a form to close
  try{
    const known = S.stamps, st = await serviceApi().stamp(known.all);
    // The terms, once a session, as after a sync (the app may open with a check only).
    if(!termsAsked){ termsAsked = true; checkTerms(); }
    if(!st.trips){
      const now = Date.now();
      for(const r of S.records) if(r.share && r.share.id && !r.share.gone && !unsent(r) && !S.stale.has(r.share.id)) S.seenAt.set(r.id, now);
      if(S.sync !== "partial" && S.sync !== "error") { S.sync = "ok"; S.syncedAt = now; }
      keepSeen();
      showSync();
      // Nothing new, but a trip of the account is not here: it did not arrive the last time.
      const {fetch} = whatArrived(S.stamps.trips, S.stamps.trips);
      if(fetch.size) syncNow(fetch);
      else if(S.records.some(unsent)) syncSoon(0);
      return;
    }
    S.stamps = st;
    if(known.all === "-"){ syncNow("all"); return; }
    // Fetched now: the open trip, and a trip of the account not on this phone; the others
    // wait, marked, until they are opened (SY8): the check stays light.
    const {fetch, stale} = whatArrived(known.trips, st.trips);
    for(const id of stale) S.stale.add(id);
    keepSeen(true);
    if(fetch.size || S.records.some(unsent)) syncNow(fetch);
    else showSync();
  }catch(e){
    if(e && e.status === 401) { S.account = null; render(); }
  }finally{ checking = false; }
}
setInterval(checkStamps, CHECK_EVERY);

// On Trips and You, signed in: whether the trips agree with the account, and Sync now.
export function syncLine(){
  const st = syncState();
  if(!st) return "";
  return `<section class="sync-line"><small role="status" data-sync-text data-kind="${esc(st.kind)}" data-dir="${esc(st.dir || "")}"><span class="sdot" aria-hidden="true"></span><span class="stx">${esc(st.text)}</span></small>` +
    `<span class="acts"><button type="button" class="btn small" data-act="sync"${S.sync === "busy" ? " disabled" : ""}>${esc(t("syncNow"))}</button></span></section>`;
}
// The account's trips taken off this phone (SY10): on Trips, on You, on the welcome screen when
// none is left.
export const tripsOff = () => !S.account || !S.hidden.size ? "" : `<div class="newver" data-trips-off><span class="says">${esc(t(S.hidden.size === 1 ? "tripsOffOne" : "tripsOffMany", {n: S.hidden.size}))}</span>` +
  `<button type="button" class="btn small" data-act="unhide">${esc(t("tripsOffBack"))}</button></div>`;
// Trips go to the service and come from it (js/trip/sync.js): those of this phone, those of
// the same account made on another phone, those shared with this account. One sync at
// a time; one asked for meanwhile runs after it.
// What a sync goes through (SY6): "all" (the app opened, Sync now, the connection back),
// "unsent" (after a change here: only the trips with something to send), or a set of
// the service's trip ids (their stamp moved: something arrived). Asked while one runs:
// the next one goes through all that was asked.
export let syncing = null, syncAgain = null, syncTimer = 0, soonScope = null;
const joinScope = (a, b) => !a ? b : !b ? a : a === "all" || b === "all" ? "all" : a === "unsent" ? b : b === "unsent" ? a : new Set([...a, ...b]);
export const syncSoon = (ms = 1500, scope = "unsent") => { soonScope = joinScope(soonScope, scope); clearTimeout(syncTimer); syncTimer = setTimeout(() => { const sc = soonScope; soonScope = null; syncNow(sc); }, ms); };

const met = id => (...sides) => noteClashes(id, ...sides);
// Keeps what a sync, or any answer waited for, made of a trip's record (SY11). `from`: the record it
// started from; what was done here meanwhile stays, joined with what came, and goes at the
// next sync. In memory first: nothing done while it is written is lost.
export async function keepSynced(next, from){
  if(from){
    const here = () => S.records.find(r => r.id === next.id), cloudId = r => r.share && r.share.id;
    let now = here(), was = from.trip;
    while(now && now.trip !== was){ was = now.trip; next = {...next, trip: await joinCopies(versions, was, next.trip, met(next.id))}; now = here(); }
    // Removed meanwhile, or taken off the account: it does not come back.
    if(!now) return versions.drop(next.id);
    if(cloudId(now) !== cloudId(from)) return;
    if(now.priv !== from.priv) next = {...next, priv: mergePrivate(from.priv, now.priv, next.priv)};
    // Ticked for the group: kept to send (sending one twice changes nothing).
    const pend = now.share && now.share.groupPending;
    if(pend && pend !== (from.share && from.share.groupPending)) next = {...next, share: {...next.share, groupPending: pend}};
    if(now !== from) syncSoon();
  }
  S.records = S.records.map(r => r.id === next.id ? next : r);
  if(S.rec && S.rec.id === next.id){ S.rec = next; S.state = marksInto(S.state, next.priv); followNewIds(); }
  await store.putTrip(next);
}

// The open trip came with its stops' ids of their own (converted on another phone, or on
// the service): ticks and skips saved under the ids of before follow (js/trip/ids.js).
export function followNewIds(){
  const next = followIds(S.state, S.rec.trip);
  if(next !== S.state){ S.state = next; saveState(); }
}

// New trips go up while there is place for them (CL1); those that find none stay on this phone,
// said once on Trips (CL6). The places are asked only when there is a new trip.
const stayHere = async stay => {
  for(const {rec} of stay) await keepSynced({...rec, here: true}, rec);
  if(stay.length) S.noPlace = {id: stay.at(-1).rec.id, why: stay.at(-1).why};
};
async function placeFresh(){
  const fresh = S.records.filter(isFresh), {go, stay} = whoGoes(fresh, fresh.length ? await freshLimits() : null);
  await stayHere(stay);
  return go.length > 0;
}

export function syncNow(scope = "all"){
  if(!hasService() || !S.account || !S.online) return Promise.resolve();
  if(syncing){ syncAgain = joinScope(syncAgain, scope); return syncing; }
  S.sync = "busy";
  // Which way (SY5): up when this phone has something to send; down once the service has
  // something this phone has not, or when the stamps said so.
  const inScope = rec => scope === "all" || (scope === "unsent" ? unsent(rec) : !!(rec.share && scope.has(rec.share.id)) || unsent(rec));
  S.syncDir = {up: S.records.some(r => inScope(r) && unsent(r)), down: scope instanceof Set};
  showSync();
  syncing = (async () => {
    // What the screen shows of the trips: a new version, ticks come from another phone or
    // the group (their marks), what I may do with it (made read only or able to change it,
    // locked or unlocked) redraws it.
    const shownNow = () => canonical(S.records.map(r => [r.id, r.trip.version.id, r.share && r.share.head, r.share && r.share.role || null, !!(r.share && r.share.locked), r.priv && r.priv.marks || null, r.group || null]));
    const before = shownNow(), openWas = S.rec && S.rec.trip.version.id, openId = S.rec && S.rec.id;
    try{
      const api = serviceApi(), remote = await api.list(), arrived = new Set();
      // Taken off this phone and gone from the account since: nothing to bring back.
      const off = [...S.hidden].filter(id => remote.some(r => r.id === id));
      if(off.length !== S.hidden.size){ S.hidden = new Set(off); store.setKV("share:hidden", off).catch(() => {}); }
      for(const r of remote){
        if(S.hidden.has(r.id) || S.records.some(x => x.share && x.share.id === r.id)) continue;
        let trip;
        try{ trip = await api.version(r.id, r.head); notNow.delete(r.id); }
        catch(e){
          if(!e || e.status === 0 || e.status === 401) throw e;   // offline, or signed out: all of it waits
          notNow.set(r.id, Date.now() + AGAIN_MS);   // the others go on
          continue;
        }
        const here = S.records.find(x => x.id === trip.id);
        // The same trip, on this phone already (from a file, or put on the account again after it
        // was deleted from it): linked, then joined below.
        if(here && (!here.share || here.share.gone)){ await keepSynced({...here, here: false, share: {id: r.id, role: r.role}}); arrived.add(here.id); continue; }
        if(here){ elsewhere.add(r.id); continue; }   // another trip with the same id: it stays on the service
        await versions.put(trip);
        const rec = {id: trip.id, trip, importedAt: Date.now(), fileName: "", exported: trip.version.id, share: {id: r.id, role: r.role, head: r.head}};
        await store.putTrip(rec);
        S.records.push(rec);
        arrived.add(rec.id);
      }
      // One trip that does not go (refused, or the service failing on it) does not stop
      // the others: it says why on its card, and is tried again at the next sync.
      const errors = scope === "all" ? new Map() : new Map([...S.syncErrors].filter(([id]) => !S.records.some(r => r.id === id && inScope(r))));
      const going = await placeFresh();
      // A trip that just came from the account goes through the rest too (its group, my set).
      const todo = S.records.filter(rec => !rec.here && !(rec.share && rec.share.gone) && !rec.public && (inScope(rec) || arrived.has(rec.id)));
      if(todo.some(rec => { const x = remote.find(r => rec.share && r.id === rec.share.id); return x && x.head !== rec.share.head; })){ S.syncDir = {...S.syncDir, down: true}; showSync(); }
      const one = async rec => {
        const remoteOf = remote.find(r => rec.share && r.id === rec.share.id) || null;
        // Deleted from the account on another phone, or no longer shared with this
        // account: the copy here stays, on this phone only, and is not sent again.
        if(rec.share && rec.share.id && !remoteOf){ await keepSynced({...rec, share: {...rec.share, gone: true}}, rec); return; }
        try{
          let next = rec;
          if(remoteOf && remoteOf.locked){
            // Locked by its owner: the account's version, taken if newer; nothing sent.
            // Changes made here before the lock wait, said on the card, until it is unlocked.
            if(remoteOf.head !== rec.trip.version.id){
              const x = await inspect(versions, rec.trip, await api.version(remoteOf.id, remoteOf.head));
              if(x.kind === "newer") next = {...rec, trip: await apply(versions, x, "take"), share: {...rec.share, head: remoteOf.head}};
              else if(x.kind !== "same") errors.set(rec.id, t("lockedWaiting"));
            }
          }else next = await syncTrip(versions, await keepReadOnlyChanges(rec, remoteOf, api), remoteOf, api, met(rec.id));
          // The group first: its ticks become mine, which then go with the personal set.
          next = await syncGroup(next, remoteOf, api, S.account && S.account.handle);
          next = await syncPrivate(next, api);
          if(remoteOf && !!remoteOf.locked !== !!(next.share && next.share.locked)) next = {...next, share: {...next.share, locked: !!remoteOf.locked}};
          // Shared with someone (theirs, or mine with people in it): the group's boxes (G1).
          const shared = !!remoteOf && (remoteOf.role !== "owner" || remoteOf.visibility !== "private");
          if(remoteOf && shared !== !!(next.share && next.share.shared)) next = {...next, share: {...next.share, shared}};
          // Its page, if its owner published it: said on the card, kept for the Share sheet.
          if(remoteOf && canonical(remoteOf.publication || null) !== canonical((next.share && next.share.publication) || null)) next = {...next, share: {...next.share, publication: remoteOf.publication || null}};
          if(next !== rec) await keepSynced(next, rec);
          if(!errors.has(rec.id)) S.seenAt.set(rec.id, Date.now());
        }catch(e){
          if(!e || e.status === 0 || e.status === 401) throw e;   // offline, or signed out: all of it waits
          // The last place taken by another phone a moment ago: it stays here, as said (CL6).
          if((e.limit === "trips" || e.limit === "stops") && !rec.share){ await stayHere([{rec, why: e.limit}]); await freshLimits(); return; }
          errors.set(rec.id, (e.limit || e.status === 413 ? accountError(e) : String(e.message || e)).slice(0, 160));
        }
      };
      // Four at a time: a sync of many trips no longer waits for each in turn.
      for(let i = 0; i < todo.length; i += 4) await Promise.all(todo.slice(i, i + 4).map(one));
      // What the stamps are now, this phone's own changes in them: the next check finds
      // only what others send (one call, a few hundred bytes).
      try{
        const fresh = await api.stamp("-"), done = new Set(todo.map(r => r.share && r.share.id).filter(Boolean));
        for(const id of Object.keys(fresh.trips || {})) if(!done.has(id) && S.stamps.trips && S.stamps.trips[id] && S.stamps.trips[id] !== fresh.trips[id]) S.stale.add(id);
        for(const id of done) S.stale.delete(id);
        S.stamps = fresh;
      }catch(e){}
      if(going) await freshLimits();   // one more up there: counted
      S.syncErrors = errors;
      // A new phone: nothing open yet, the trips just arrived: one is opened, so they show.
      if(!S.rec && S.records.length) await openRecord(S.records[S.records.length - 1]);
      S.sync = errors.size ? "partial" : "ok";
      S.syncedAt = Date.now();
      keepSeen(true);
      // The open trip changed by someone else (another phone, a person, a chat): said once.
      if(S.rec && S.rec.id === openId && openWas && S.rec.trip.version.id !== openWas) toast(t("tripArrived", {t: S.rec.trip.title}));
      if(!termsAsked){ termsAsked = true; checkTerms(); }
      sayReadOnlyCopies();
    }catch(e){
      S.sync = e && e.status === 0 ? "offline" : "error";
      if(e && e.status === 401){ S.account = null; }
    }finally{
      syncing = null;
      showSync();
      const after = shownNow();
      if(after !== before || route().name === "trips" || !document.querySelector(".stop, .tripcard")) renderKeepingFocus();
      S.syncDir = null;
      if(syncAgain){ const again = syncAgain; syncAgain = null; syncSoon(500, again); }
      askClashes();
    }
  })();
  return syncing;
}

// The account as the service has it, asked once a session, at the first sync: the terms
// it accepted (changed, or never asked: the sheet to read and accept them), then a phone
// added to it with a code. Not over another sheet: then next time.
let termsAsked = false;
// Signed out: the next account is asked about its terms again.
export function askTermsAgain(){ termsAsked = false; }
async function checkTerms(){
  try{
    const user = await whoAmI();
    S.account = user;
    // Once a session, what the account may have: a card on Trips may come of it (CL7).
    freshLimits().then(l => { if(l && l.toLighten && route().name === "trips") renderKeepingFocus(); });
    // Over a sheet, or a question already: asked at the next check instead (not at the
    // next start: a phone added would go unsaid for a day).
    if(document.querySelector("dialog[open]")){ termsAsked = false; return; }
    if(user.terms !== TERMS) return openTerms({onAccept: async () => { S.account = await acceptTerms(); toast(t("termsThanks")); }});
    if(user.linked) await askLinked(user.linked);
  }catch(e){ termsAsked = false; }   // offline or failing: the next check asks again
}

// A phone added to the account with a code (LK4): asked once on each of its other
// devices; not on the phone added, nor on the one that approved it.
export const seenLink = linked => store.setKV("linkSeen", linked.at).catch(() => {});
async function askLinked(linked){
  if(await store.getKV("linkSeen").catch(() => null) === linked.at) return;
  if(linked.by === navigator.userAgent.slice(0, 200)) return seenLink(linked);
  const when = new Intl.DateTimeFormat(getLang(), {day: "numeric", month: "short", hour: "2-digit", minute: "2-digit"}).format(new Date(linked.at));
  const answer = await ask({title: t("linkedQ"), text: t("linkedText", {d: deviceName(linked.device) || t("deviceUnknown"), w: when, b: deviceName(linked.by) || t("deviceUnknown")}),
    actions: [{id: "remove", label: t("linkedRemove"), kind: "danger"}, {id: "mine", label: t("linkedMine"), kind: "primary"}]});
  // Seen once answered, not once shown: the app closed over the question asks it again (LK4).
  if(answer !== "remove") return seenLink(linked);
  try{ if(await recently(() => removePasskey(linked.passkey))){ await seenLink(linked); toast(t("linkedRemoved")); } }
  catch(e){ toast(accountError(e)); }
}
