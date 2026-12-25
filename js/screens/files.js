// The trip as a file (design/README.md F1–F6): saved or handed to another app, the
// example trip, a trip removed from this phone. A screen module.

import { S, render, versions } from "./shell.js";
import { accountError } from "./account.js";
import { ask } from "../ui/ask.js";
import { deleteFromAccount, leaveTrip } from "../context/share.js";
import { namesShort } from "../context/util.js";
import { othersOnTrip } from "./day-actions.js";
import { fileName, fileText, historyName, historyText, olderVersions } from "../trip/trips.js";
import { importText, isLocked, keepRecord, openRecord } from "./session.js";
import * as store from "../context/store.js";
import { t } from "../context/i18n.js";

import { toast } from "../ui/message.js";

export function download(file){
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url; a.download = file.name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

// Chrome on Android offers the share sheet but refuses .json files in it
// (NotAllowedError: the type is not on its list). Once refused, download directly.
let shareRefused = false;

// Hands a file over: the share sheet where the phone has one and takes the file
// (WhatsApp, Drive, Files…), a download otherwise. false if the traveller closed the
// sheet or it could not be done (said already).
export async function handOver(file, title){
  try{
    if(!shareRefused && navigator.canShare && navigator.canShare({files: [file]})){
      try{
        await navigator.share({files: [file], title});
      }catch(e){
        if(e && e.name === "AbortError") return false;   // the traveller closed the share sheet
        shareRefused = true;
        download(file);
      }
    }else{
      download(file);
    }
    return true;
  }catch(e){
    toast(t("fileFailed"));
    return false;
  }
}

// A trip as a file, handed over; the version marked as saved. With private expenses,
// the traveller says first whether they go in the file: kept for themselves, left out
// for someone else.
// One question when there is something to choose, a box each: the private expenses (for
// oneself, never for someone else), the versions before it that this phone has (for
// another phone or address without an account). Nothing ticked at first: only what the
// traveller ticks goes in. `history`: always with it (moving to a new address).
export async function saveFile(rec, {history: always = false} = {}){
  const older = await olderVersions(versions, rec.trip), n = rec.priv ? rec.priv.expenses.length : 0;
  const withPriv = n ? {label: t("saveWithPriv", {n}), checked: false} : null;
  const withHistory = older.length && !always ? {label: t("saveWithHistory", {n: older.length}), checked: false} : null;
  const boxes = [withPriv, withHistory].filter(Boolean);
  if(boxes.length && await ask({title: t("saveFile"), text: t("saveAsk"), check: boxes,
    actions: [{id: "cancel", label: t("cancel")}, {id: "save", label: t("save"), kind: "primary"}]}) !== "save") return;
  const priv = withPriv && withPriv.checked ? rec.priv : null;
  const history = older.length > 0 && (always || !!(withHistory && withHistory.checked));
  const file = history ? new File([historyText(rec.trip, priv, older)], historyName(rec.trip), {type: "application/json"})
    : new File([fileText(rec.trip, priv)], fileName(rec.trip), {type: "application/json"});
  if(!(await handOver(file, rec.trip.title))) return;
  const done = {...rec, exported: rec.trip.version.id, ...(priv ? {privUnsaved: false} : {})};
  await keepRecord(done);
  render();
  toast(t("fileSaved", {f: file.name}));
}

export function offerSave(rec, message){
  toast(message, {label: t("saveFile"), run: () => saveFile(S.records.find(r => r.id === rec.id) || rec)});
}

export async function loadDemo(){
  try{
    const r = await fetch("examples/demo-trip.json");
    if(!r.ok) throw new Error(String(r.status));
    await importText(await r.text(), "demo-trip.json", {demo: true});
  }catch(e){
    S.importError = {title: t("importFailed"), items: [String(e && e.message || e)]};
    render();
  }
}

export async function removeRecord(id){
  const rec = S.records.find(r => r.id === id);
  if(!rec) return;
  // Someone else's trip, read only, can always go from this phone.
  if(isLocked(rec) && !rec.public){ toast(t("lockedNoDelete")); return; }
  const onAccount = !!(rec.share && rec.share.id && !rec.share.gone && S.account);
  let message = "removed";
  if(!onAccount){
    const answer = await ask({title: t("removeTripTitle"), text: t("removeConfirm", {t: rec.trip.title}),
      actions: [{id: "no", label: t("cancel")}, {id: "yes", label: t("remove"), kind: "danger"}]});
    if(answer !== "yes") return;
  }else{
    // On the account: from this phone only, or from the account (the owner), or out of
    // the sharing (someone it was shared with).
    const own = rec.share.role === "owner", people = own ? othersOnTrip(rec) : null;
    const answer = await ask({title: t("removeTripTitle"), text: t(own ? "removeSyncedText" : "removeSharedText", {t: rec.trip.title}),
      actions: [{id: "no", label: t("cancel")}, {id: "here", label: t("removeHere")}, {id: "all", label: t(own ? "removeEverywhere" : "leaveShare"), kind: "danger"}]});
    if(answer !== "here" && answer !== "all") return;
    // From the account, for good: once more, saying who loses it, with a box to tick (SH8).
    if(answer === "all" && own){
      const others = await people;   // null: only mine; []: not known now
      const text = t(!others ? "removeForeverMine" : others.length ? "removeForeverShared" : "removeForeverAnyone", {t: rec.trip.title, who: namesShort(others || [])});
      const sure = await ask({title: t("removeForeverTitle"), text, check: {label: t(others ? "removeForeverYesAll" : "removeForeverYes"), checked: false},
        actions: [{id: "no", label: t("cancel")}, {id: "yes", label: t("removeForever"), kind: "danger", needsCheck: true}]});
      if(sure !== "yes") return;
    }
    if(answer === "all"){
      try{ own ? await deleteFromAccount(rec.share.id) : await leaveTrip(rec.share.id, S.account.id); }
      catch(e){ toast(e && e.status === 0 ? t("removeNeedsNet") : accountError(e)); return; }
      message = own ? "removedEverywhere" : "leftShare";
    }else{
      S.hidden.add(rec.share.id);
      await store.setKV("share:hidden", [...S.hidden]);
      message = "removedHere";
    }
  }
  await store.deleteTrip(id);
  await store.delKV("state:" + id);
  await versions.drop(id);
  S.records = S.records.filter(r => r.id !== id);
  if(S.rec && S.rec.id === id) await openRecord(S.records[S.records.length - 1] || null);
  if(!S.rec && location.hash) history.replaceState(null, "", location.pathname + location.search);
  render();
  toast(t(message));
}

/* ---------- rendering ---------- */
