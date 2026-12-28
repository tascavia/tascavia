// Trips in the cloud or only on this phone (CL1–CL6): the switch in a trip's sheet, the trip
// that makes place for another, all of them together on You, and what is said when a new one
// found no place. The rules are js/trip/cloud.js; the sending is the sync's (./sync.js). A
// screen module.
import { S, render, renderKeepingFocus, route } from "./shell.js";
import { accountError } from "./account.js";
import { accountLimits, deleteFromAccount, hasService } from "../context/share.js";
import { ask } from "../ui/ask.js";
import { cameFrom, openSheet } from "../ui/sheet.js";
import { canonical } from "../context/version.js";
import { esc, namesShort } from "../context/util.js";
import { getLang, t } from "../context/i18n.js";
import { inCloud, isMine, isOver, onlyHere, stopsIn, whoLeaves } from "../trip/cloud.js";
import { isLocked } from "./session.js";
import { keepSynced, syncNow } from "./sync.js";
import { datesOf } from "./trips.js";
import { othersOnTrip } from "./day-actions.js";
import { toast } from "../ui/message.js";
import * as store from "../context/store.js";

const byId = id => S.records.find(r => r.id === id);
const count = n => n.toLocaleString(getLang(), {useGrouping: "always"});
const mb = n => (n / 1e6).toLocaleString(getLang(), {maximumFractionDigits: 1});

/** What the account has and may have, asked again: kept for the screens; null when it is not known (an older service, offline). */
export async function freshLimits(){
  if(!hasService() || !S.account) return S.limits = null;
  try{ S.limits = await accountLimits(); keepShown(); }catch(e){ if(e && e.status === 404) S.limits = null; }
  return S.limits;
}

// What You last said of the account, kept on the phone: at the next opening its rows are there
// at once, in their place, and only a change is drawn.
const SHOWN = "share:shown";
export const keepShown = () => { if(S.account) store.setKV(SHOWN, {handle: S.account.handle, limits: S.limits, values: S.acctValues}).catch(() => {}); };
export const forgetShown = () => store.delKV(SHOWN).catch(() => {});
export async function loadShown(){
  const was = S.account && await store.getKV(SHOWN).catch(() => null);
  if(was && was.handle === S.account.handle) Object.assign(S, {limits: was.limits || null, acctValues: was.values || undefined});
}

/** You opened: the numbers of its rows asked again (another phone may have changed them), drawn only if they moved. */
export async function limitsOnYou(){
  const was = canonical(S.limits);
  await freshLimits();
  if(canonical(S.limits) !== was && route().name === "me") renderKeepingFocus();
}

// The switch, and under it what it means for this trip (CL2). Only for trips of mine, signed in.
export function whereBox(rec){
  if(!S.account || !isMine(rec)) return "";
  const up = inCloud(rec), l = S.limits, long = !!l && stopsIn(rec.trip) > l.stops && !up, full = !!l && l.trips.used >= l.trips.max;
  const says = long ? t("cloudLong", {n: count(stopsIn(rec.trip)), m: count(l.stops)})
    : up ? t("cloudOn") + (l ? " " + t("cloudCount", {n: l.trips.used, m: l.trips.max}) : "") : t("cloudOff") + (full ? " " + t("cloudCount", {n: l.trips.used, m: l.trips.max}) : "");
  return `<div class="whereis"><div class="seg" role="group" aria-label="${esc(t("cloudWhere"))}">
    <button type="button" data-act="cloud-up" data-id="${esc(rec.id)}" aria-pressed="${up}"${long ? " disabled" : ""}>${esc(t("inCloud"))}</button>
    <button type="button" data-act="cloud-off" data-id="${esc(rec.id)}" aria-pressed="${!up}">${esc(t("onlyHere"))}</button></div><p class="foot" data-cloud-says>${esc(says)}</p></div>`;
}

// Off the account, kept here. Asked first only when somebody loses it: who, by name (CL3).
// true when done.
export async function takeOffCloud(id, {asked = false, quiet = false} = {}){
  const rec = byId(id);
  if(!rec || !inCloud(rec) || !isMine(rec)) return false;
  if(isLocked(rec)){ toast(t("cloudLocked")); return false; }
  if(!asked){
    const others = await othersOnTrip(rec), page = rec.share.publication;
    if(others || page){
      const who = others && others.length ? t("cloudLoseWho", {who: namesShort(others)}) : others ? t("cloudLoseAnyone") : "";
      const yes = await ask({title: t("cloudOffTitle", {t: rec.trip.title}), text: [who, page ? t("cloudLosePage") : "", t("cloudStays")].filter(Boolean).join(" "),
        actions: [{id: "no", label: t("cancel")}, {id: "yes", label: t("onlyHere"), kind: "primary"}]});
      if(yes !== "yes") return false;
    }
  }
  try{ await deleteFromAccount(rec.share.id); }
  catch(e){ if(!e || e.status !== 404){ toast(e && e.status === 0 ? t("removeNeedsNet") : accountError(e)); return false; } }
  const {share, group, ...rest} = byId(id) || rec;
  await keepSynced({...rest, here: true});
  await freshLimits();
  render();
  if(!quiet) toast(t("cloudOffDone", {t: rec.trip.title}), {label: t("undo"), run: () => putInCloud(id)});
  return true;
}

// Up again, or for the first time; with no place left, which one it replaces is asked (CL4).
export async function putInCloud(id){
  const rec = byId(id);
  if(!rec || inCloud(rec) || !isMine(rec)) return;
  if(!S.online){ toast(t("removeNeedsNet")); return; }
  const l = await freshLimits();
  if(l && l.trips.used >= l.trips.max) return openReplace(id);
  const {share, here, ...rest} = rec;
  await keepSynced(rest, rec);
  render();
  await syncNow("unsent");
  await freshLimits();
  render();
  const now = byId(id);
  toast(now && inCloud(now) ? t("cloudOnDone", {t: rec.trip.title}) : S.syncErrors.get(id) || t("syncPartial", {n: 1}));
}

export function openReplace(id){
  const rec = byId(id), list = whoLeaves(S.records), lang = getLang();
  if(!rec || !list.length) return;
  S.noPlace = null;
  const loses = r => r.share.publication || r.share.shared ? " · " + t(r.share.shared ? "cloudSeen" : "withLink") : "";
  const dlg = openSheet({title: t("cloudReplace"), form: true, body: `
    <p class="foot">${esc(t("cloudReplaceText", {t: rec.trip.title}))}</p>
    <div class="found-rows">${list.map((r, i) => `<label class="found-row words"><input type="radio" name="leaves" value="${esc(r.id)}"${i ? "" : " checked"}><span><b>${esc(r.trip.title)}</b><small>${isOver(r) ? esc(t("phasePast")) + " · " : ""}${esc(datesOf(r, lang) + loses(r))}</small></span></label>`).join("")}</div>
    <div class="sheet-actions"><button type="button" class="btn" data-close>${esc(t("cancel"))}</button><span class="grow"></span><button type="submit" class="btn primary">${esc(t("cloudReplaceGo"))}</button></div>`});
  dlg.querySelector("form").addEventListener("submit", async e => {
    e.preventDefault();
    const out = dlg.querySelector("[name=leaves]:checked").value, go = dlg.querySelector("[type=submit]");
    go.disabled = true;
    // Shared or published: who loses it is asked here too, by name.
    const done = await takeOffCloud(out, {quiet: true});
    go.disabled = false;
    if(!done) return;
    dlg.close();
    await putInCloud(id);
  });
}

// All of them together, from You (CL5): a tick is a trip in the cloud.
export function openCloudTrips(){
  const lang = getLang();
  const body = () => {
    const l = S.limits, mine = S.records.filter(isMine), full = !!l && l.trips.used >= l.trips.max;
    return `${l ? `<div class="places"><b>${esc(t("ofMax", {n: l.trips.used, m: l.trips.max}))}</b><meter min="0" max="${l.trips.max}" value="${Math.min(l.trips.used, l.trips.max)}" aria-hidden="true"></meter></div>` : ""}
      <p class="foot" data-cloud-says>${esc(t(full ? "cloudFull" : "cloudHelp"))}</p>
      <div class="found-rows">${mine.map(r => { const up = inCloud(r); return `<label class="found-row words"><input type="checkbox" data-cloud-tick="${esc(r.id)}"${up ? " checked" : ""}${!up && full ? " disabled" : ""}><span><b>${esc(r.trip.title)}</b><small>${isOver(r) ? esc(t("phasePast")) + " · " : ""}${esc(datesOf(r, lang))}</small></span></label>`; }).join("")}</div>
      <p class="foot">${esc(t("cloudTheirs"))}${l ? " " + esc(t("cloudRoom", {n: mb(l.bytes.used), m: mb(l.bytes.max)})) : ""}</p>`;
  };
  const dlg = openSheet({title: t("cloudTitle"), body: `<div class="whereis" data-cloud>${body()}</div>`}), $box = dlg.querySelector("[data-cloud]");
  const draw = () => { if($box.isConnected) $box.innerHTML = body(); };
  dlg.addEventListener("change", async e => {
    const id = e.target.dataset.cloudTick;
    if(!id) return;
    e.target.disabled = true;
    if(e.target.checked) await putInCloud(id); else await takeOffCloud(id, {quiet: true});
    draw();
    const again = $box.querySelector(`[data-cloud-tick="${CSS.escape(id)}"]`);
    if(again) again.focus();
  });
  freshLimits().then(draw);
  return dlg;
}

// A new trip that found no place (CL6): said once, on Trips, with the way to make some.
export function noPlaceCard(){
  const rec = S.noPlace && S.account && byId(S.noPlace.id), l = S.limits;
  if(!rec || !l || !onlyHere(rec)) return "";
  const long = S.noPlace.why === "stops";
  return `<div class="newver" data-no-place><span class="says"><b>${esc(long ? t("cloudTooLong") : t("cloudCount", {n: l.trips.used, m: l.trips.max}))}</b><small>${esc(t("cloudStaysHere", {t: rec.trip.title}))}</small></span>` +
    `<button type="button" class="btn small" data-act="${long ? "cloud-ok" : "cloud-replace"}" data-id="${esc(rec.id)}">${esc(t(long ? "gotIt" : "cloudReplaceGo"))}</button></div>`;
}

// What its buttons do (./acts.js); from a trip's sheet, dismissed, that sheet comes back.
export function cloudAct(act, id){
  if(act === "cloud-ok"){ S.noPlace = null; render(); }
  else if(act === "cloud-up") putInCloud(id);
  else if(act === "cloud-off") takeOffCloud(id);
  else if(act === "cloud-replace"){ cameFrom(null); openReplace(id); render(); }
}
