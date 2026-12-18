// What comes to this phone from outside: a published trip opened from its page, a copy of
// one's own of a trip shared read only (RO2–RO5), a trip shared with this person, what a
// chat app asks (its request answered here). A screen module (js/screens/app.js).

import { acceptInvite, answerChat, chatRequest, hasService, onThisComputer, pageUrl, publicTrip, signIn } from "../context/share.js";
import { accountError, openSignUp, recently } from "./account.js";
import { asBase } from "../trip/publish.js";
import { ask } from "../ui/ask.js";
import { canonical, contentOf } from "../context/version.js";
import { chooseFirstDay } from "./publishing.js";
import { esc, jsonIn } from "../context/util.js";
import { fileName, prepare, separate } from "../trip/trips.js";
import { focusFirst, openSheet } from "../ui/sheet.js";
import * as store from "../context/store.js";
import { t } from "../context/i18n.js";
import { render, versions } from "./app.js";
import { toast } from "../ui/message.js";
import { route, trip, S, scrollToY } from "./shell.js";
import { importText, keepRecord, openRecord, newStop } from "./session.js";
import { accountRecover, accountSignIn } from "./me.js";
import { syncNow, syncSoon } from "./sync.js";
import { box } from "./day.js";

export const pageError = e => e && e.status === 410 ? t("publicGone") : e && e.status === 404 ? t("publicMissing") : accountError(e);

// "Open in Tascavia" (#public=<page>): someone's published trip on this phone, read only, as
// its page shows it now (opened again, brought up to date). An id of its own, so it never
// meets a trip of this phone's; never sent to the account: it is theirs.
export async function openPublic(page){
  history.replaceState(null, "", location.pathname + location.search);
  if(!hasService()) return;
  let pub;
  try{ pub = await publicTrip(page); }catch(e){ toast(pageError(e)); return; }
  const id = "pub-" + page, info = {page, by: pub.by, dates: pub.dates, updatedAt: pub.updatedAt};
  const {trip} = await prepare({...pub.trip, id});
  const local = S.records.find(r => r.id === id);
  let rec;
  if(local && canonical(contentOf(local.trip)) === canonical(contentOf(trip))) rec = {...local, public: info};
  else{
    await versions.put(trip);
    rec = {...(local || {}), id, trip, importedAt: Date.now(), fileName: "", exported: trip.version.id, public: info};
  }
  await keepRecord(rec);
  render();
  scrollToY(0);
  toast(t("publicOpened", {t: trip.title, h: pub.by}));
}

// "Use as a base" (#base=<page>, or from a published trip opened here): the traveller's
// own copy, from the first day they choose; a trip like any other of theirs.
export async function useAsBase(page, known){
  history.replaceState(null, "", location.pathname + location.search);
  if(!hasService()) return;
  let pub = known;
  if(!pub){ try{ pub = await publicTrip(page); }catch(e){ toast(pageError(e)); return; } }
  const first = await chooseFirstDay({title: pub.trip.title, by: pub.by, hidden: pub.dates === "hidden", first: pub.dates === "real" && pub.trip.days[0] ? pub.trip.days[0].date : ""});
  if(!first) return;
  const copy = asBase(pub, {url: pageUrl(page), first});
  await importText(JSON.stringify(copy), "", {said: t("baseDone", {t: copy.title, h: pub.by})});
}

/* ---------- a copy of my own (RO2–RO5) ---------- */

// A trip of mine made from `rec` as it is now, with my marks and private expenses on it;
// kept on this phone (the next sync puts it on the account), not opened.
export async function copyOf(rec, title){
  const {id: _id, version: _version, basedOn: _was, ...rest} = contentOf(rec.trip);
  let {trip} = await prepare({...rest, title});
  if(S.records.some(r => r.id === trip.id)) trip = await separate(versions, trip, new Set(S.records.map(r => r.id)));
  await versions.put(trip);
  const copy = {id: trip.id, trip, importedAt: Date.now(), fileName: "", ...(rec.priv ? {priv: structuredClone(rec.priv), privUnsaved: true} : {})};
  const marks = await store.getKV("state:" + rec.id).catch(() => null);
  if(marks) await store.setKV("state:" + copy.id, marks).catch(() => {});
  await store.putTrip(copy);
  S.records = S.records.concat(copy);
  return copy;
}

// "Make a copy" (RO2, RO3): its name, what it takes, then it opens on the same day.
export function makeCopy(id){
  const rec = S.records.find(r => r.id === id);
  if(!rec) return;
  const day = route().name === "day" ? location.hash : "#day-1";
  const dlg = openSheet({title: t("makeCopy"), form: true, cls: "copysheet", body: `
    <div class="field"><label for="copy-title">${esc(t("copyName"))}</label><input id="copy-title" type="text" maxlength="120" autocomplete="off" value="${esc(t("copyOf", {t: rec.trip.title}))}"></div>
    <p class="foot">${esc(t("copyHelp"))}</p><p class="foot">${esc(t("copyStays", {t: rec.trip.title}))}</p>
    <div class="sheet-actions fixed"><span class="grow"></span><button type="button" class="btn" data-close>${esc(t("cancel"))}</button><button type="submit" class="btn primary">${esc(t("copyGo"))}</button></div>`});
  focusFirst(dlg.querySelector("#copy-title"));
  dlg.querySelector("form").addEventListener("submit", async e => {
    e.preventDefault();
    const title = dlg.querySelector("#copy-title").value.trim() || t("copyOf", {t: rec.trip.title});
    dlg.close();
    const copy = await copyOf(rec, title);
    await openRecord(copy);
    location.hash = day;
    render();
    toast(t("copyDone", {t: title}));
    syncSoon();
  });
}

// A trip shared with me read only, with changes or marks of mine on it (5.2 and before; or
// its owner made it read only before they were sent, RO4, RO5): a copy of mine with them,
// said once after the sync; the trip back to the account's version. Its marks are kept
// (they are in the copy), and looked for once.
export const readOnlyCopies = [];
export async function keepReadOnlyChanges(rec, remoteOf, api){
  if(!remoteOf || remoteOf.role !== "read" || !rec.share || rec.public) return rec;
  const changed = !!rec.share.head && rec.trip.version.id !== rec.share.head;
  const p = rec.priv || {}, m = p.marks || {};
  const marked = !rec.share.roKept && (["done", "skipped", "chosen", "plans"].some(k => m[k] && Object.keys(m[k]).length) || !!(p.expenses || []).length);
  if(!changed && !marked) return rec.share.roKept ? rec : {...rec, share: {...rec.share, roKept: true}};
  readOnlyCopies.push({from: rec.trip.title, copy: await copyOf(rec, t("copyChanges", {t: rec.trip.title}))});
  let trip = rec.trip;
  if(changed){ trip = await api.version(remoteOf.id, remoteOf.head); await versions.put(trip); }
  return {...rec, trip, share: {...rec.share, head: changed ? remoteOf.head : rec.share.head, roKept: true}};
}
export function sayReadOnlyCopies(){
  const x = readOnlyCopies.splice(0)[0];
  if(x) toast(t("readOnlyCopied", {t: x.from, c: x.copy.trip.title}), {label: t("open"), run: async () => { const r = S.records.find(y => y.id === x.copy.id); if(r){ await openRecord(r); location.hash = "#day-1"; render(); } }});
}

/* ---------- a trip shared with this person ---------- */

// Someone sent an invite: its link opens the app with #invite=<token>. Signed in (or
// once they sign in, or make an account), the trip joins theirs, shared with them.
export async function takeInvite(token){
  history.replaceState(null, "", location.pathname + location.search);
  if(!hasService()) return;
  if(!S.account){
    const go = await ask({title: t("inviteTitle"), text: t("inviteSignIn"),
      actions: [{id: "no", label: t("cancel")}, {id: "up", label: t("signUp")}, {id: "in", label: t("signIn"), kind: "primary"}]});
    if(go === "in") await accountSignIn();
    else if(go === "up") await new Promise(done => openSignUp({onDone: user => { S.account = user; render(); done(); }, onSignIn: () => accountSignIn().then(done), onRecover: () => accountRecover().then(done)}));
    if(!S.account) return;
  }
  let summary;
  try{ summary = await acceptInvite(token); }
  catch(e){ toast(e && e.status === 404 ? t("inviteGone") : e && e.status === 410 ? t("inviteUsed") : accountError(e)); return; }
  await syncNow();
  const rec = S.records.find(r => r.share && r.share.id === summary.id);
  if(rec){ await openRecord(rec); location.hash = "#day-1"; }
  render();
  toast(t("inviteAccepted", {t: summary.title}));
}

/* ---------- chat apps ---------- */

// A chat app (Claude, ChatGPT…) asks to reach the trips: it sent the person here with
// #authorize=<id>. They answer signed in, after seeing who asks, what for, and where the
// answer goes; the page then goes back to the chat app. Closing the question is a no.
// Never inside another site's frame: it could cover the question with its own page.
export async function answerChatApp(id){
  history.replaceState(null, "", location.pathname + location.search);
  if(!hasService() || window.top !== window) return;
  if(!S.account){
    const go = await ask({title: t("chatAsk"), text: t("chatSignIn"), actions: [{id: "no", label: t("cancel")}, {id: "in", label: t("signIn"), kind: "primary"}]});
    if(go !== "in") return;
    await accountSignIn();
    if(!S.account) return;
  }
  const failed = e => toast(e && e.status === 404 ? t("chatGone") : accountError(e));
  let req;
  try{ req = await chatRequest(id); }catch(e){ failed(e); return; }
  const can = req.scopes.map(s => ({"trips:read": t("chatRead"), "trips:write": t("chatWrite")})[s]).filter(Boolean);
  // The private expenses, if asked, only when ticked: left out unless the person says so.
  const privAsked = req.scopes.some(s => s.startsWith("private:"));
  const check = privAsked ? {label: t("chatPrivateToo"), checked: false} : undefined;
  let yes = await ask({title: t("chatTitle", {app: req.client}),
    text: [{title: t("chatCan", {app: req.client, h: S.account.handle}), items: can}, onThisComputer(req.redirectHost) ? t("chatLocal") : t("chatBack", {host: req.redirectHost})],
    check, actions: [{id: "no", label: t("chatDeny")}, {id: "yes", label: t("chatAllow"), kind: "primary"}]}) === "yes";
  const scopes = req.scopes.filter(s => !s.startsWith("private:") || (check && check.checked));
  if(!scopes.length) yes = false;
  // A yes needs a sign-in of the last minutes (a link outlives this session): the passkey
  // is asked again if not. A no, never.
  try{
    const to = yes ? await recently(() => answerChat(id, true, scopes)) : await answerChat(id, false, scopes);
    if(to) location.replace(to);
  }catch(e){ failed(e); }
}

// Android: what is shared to the app (share_target in manifest.webmanifest) is kept by
// the service worker and the app opens with ?shared=1; older installs still send it as
// ?title=…&text=…&url=…. An AI assistant's answer or a .json file with a trip or a list
// of changes is loaded as if pasted; a place shared from Google Maps opens the stop
// form, filled in.
export async function takeSharedPlace(){
  const q = new URLSearchParams(location.search);
  let parts = ["title", "text", "url"].map(k => q.get(k)).filter(Boolean);
  if(q.get("shared") === "1"){
    try{
      const box = await caches.open("timp-share");
      const res = await box.match("shared");
      await box.delete("shared");
      const got = res ? await res.json() : {};
      parts = [got.title, got.text, got.url, got.file].filter(x => typeof x === "string" && x.trim());
    }catch(e){ parts = []; }
  }
  if(!parts.length && q.get("shared") !== "1") return;
  history.replaceState(null, "", location.pathname + location.hash);
  if(!parts.length) return;
  takeText(parts.join("\n"), "shared.json");
}

// What was shared or pasted, wherever it came from: JSON (a trip, or an assistant's
// changes, even with text around it) is loaded; anything else is a place, and opens
// the stop form filled in. The share menu on Android and the Paste button everywhere
// end here, so they behave the same.
export async function takeText(text, name){
  const json = jsonIn(text);
  if(json.startsWith("{")){ await importText(json, name); return; }
  if(!trip()){ toast(t("shareNeedsTrip")); return; }
  // The Maps app often repeats the link inside the text: keep each piece once.
  newStop([...new Set(String(text).split("\n").map(s => s.trim()).filter(Boolean))].join("\n"));
}
