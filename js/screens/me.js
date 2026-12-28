// You and Welcome (design/README.md W1–W6, AC1–AC6): the first screen, the account's box and
// its actions (sign in, a phone by code, recovery, the data, leaving), the settings of this
// phone (language, theme, home currency, the map, installing). A screen module.

import { updateState } from "./updates.js";
import { LANGS, getLang, t } from "../context/i18n.js";
import { MOVED_TO, REPO_URL } from "../context/config.js";
import { S, $app, route, render, renderKeepingFocus, applyLang, refocus } from "./shell.js";
import { canonical } from "../context/version.js";
import { currencies, currencyName } from "../context/money.js";
import { datesOf } from "./trips.js";
import { deleteAccount, hasService, linkedApps, passkeys, signIn, signOut, exportAccount } from "../context/share.js";
import { esc, rich } from "../context/util.js";
import { fold } from "../ui/motion.js";
import { openApprove, accountError, legalUrl, openDevices, openLinkPhone, openLinkedApps, openRecover, openSignInHere } from "./account.js";
import { openSheet } from "../ui/sheet.js";
import * as store from "../context/store.js";

import { toast } from "../ui/message.js";
import { saveFile, handOver } from "./files.js";
import { PERSON } from "./strip.js";
import { errorBox } from "./assistant.js";
import { forgetShown, freshLimits, keepShown, openCloudTrips } from "./cloud.js";
import { openJoining } from "./joining.js";
import { syncLine, tripsOff, askTermsAgain, forgetSynced, keepSynced, seenLink, syncNow, unsent } from "./sync.js";
import { ask } from "../ui/ask.js";
import { mapSettings } from "./info.js";
import { applyMapSettings } from "./google.js";

// Installed, or open in a browser tab; and which phone, only to say its steps first.
export const installed = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const phoneOs = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1) ? "ios"
  : /Android/.test(navigator.userAgent) ? "android" : "";
// Adding Tascavia to the Home Screen (WL5, YO3): this phone's steps; the other phone's folded.
function installSteps(){
  const os = phoneOs(), step = k => `<li>${rich(t(k))}</li>`;
  const mine = os === "ios" ? ["installIos"] : os === "android" ? ["installAndroid"] : ["installIos", "installAndroid"];
  const other = os === "ios" ? "installAndroid" : os === "android" ? "installIos" : "";
  return `<ol class="steps">${mine.map(step).join("")}${step("installOnce")}</ol>` +
    (other ? `<details class="others"><summary class="tbtn quiet">${esc(t("otherPhones"))}</summary><ol class="steps">${step(other)}</ol></details>` : "");
}

function langPicker(){
  const options = [["auto", t("langAuto")], ...Object.entries(LANGS)];
  return `<div class="seg" role="group" aria-label="${esc(t("language"))}">${options.map(([id, name]) =>
    `<button type="button" data-lang="${esc(id)}" aria-pressed="${S.langPref === id}">${esc(name)}</button>`).join("")}</div>`;
}

function themePicker(){
  const options = [["auto", t("themeAuto")], ["light", t("themeLight")], ["dark", t("themeDark")]];
  return `<div class="seg" role="group" aria-label="${esc(t("theme"))}">${options.map(([id, name]) =>
    `<button type="button" data-theme-choice="${id}" aria-pressed="${S.theme === id}">${esc(name)}</button>`).join("")}</div>`;
}

// The traveller's own currency: what costs are converted into.
function homePicker(){
  const lang = getLang();
  const common = ["EUR", "USD", "GBP", "CHF", "JPY"];
  const all = [...new Set([S.home, ...common, ...currencies()])];
  const opt = c => `<option value="${c}"${c === S.home ? " selected" : ""}>${esc(c + " · " + currencyName(c, lang))}</option>`;
  return `<div class="field">
    <select id="home-cur" aria-label="${esc(t("homeCurrency"))}">${all.map(opt).join("")}</select>
    <p class="foot">${esc(t("homeCurrencyHelp"))}</p></div>`;
}

// Welcome, for whoever comes first (WL1–WL5): your AI is your travel agent; the account in
// sight; the rest in a quiet row; the Home Screen's steps only when not installed.
// The copy left at the old address (MO1): where the app went, at the top of Trips and
// Welcome, with how to move.
const movedHost = () => new URL(MOVED_TO).host;
export const movedCard = () => !MOVED_TO ? "" : `<section class="moved" aria-labelledby="moved-h"><h2 id="moved-h">${esc(t("movedTitle", {u: movedHost()}))}</h2>
  <p>${esc(t("movedText"))}</p><div class="acts"><a class="btn primary" href="${esc(MOVED_TO)}/" target="_blank" rel="noopener">${esc(t("movedOpen", {u: movedHost()}))}</a>
  <button type="button" class="tbtn" data-act="how-to-move">${esc(t("movedHow"))}</button></div></section>`;

// How to move (MO2), as this phone is: with an account, the new app approved from here;
// each trip that is only here, saved as a file to load there.
export function howToMove(){
  const u = movedHost(), lang = getLang();
  const only = S.records.filter(r => !r.public && !(r.share && r.share.id && !r.share.gone));
  const dlg = openSheet({id: "move-title", title: t("moveTitle", {u}), body: `
    ${S.account ? `<div data-move-account><h3 class="trip-group">${esc(t("moveAccount", {h: S.account.handle}))}</h3>
      <ol class="steps"><li>${esc(t("moveStep1", {u}))}</li><li>${esc(t("moveStep2"))}</li><li>${esc(t("moveStep3"))}</li></ol>
      <button type="button" class="btn primary" data-approve>${esc(t("moveApprove"))}</button></div>` : ""}
    ${only.length ? `<h3 class="trip-group">${esc(t("moveOnlyHere"))}</h3>
      ${only.map(r => `<div class="chat"><span class="who"><b>${esc(r.trip.title)}</b><small>${esc(datesOf(r, lang))}</small></span><button type="button" class="tbtn" data-save="${esc(r.id)}">${esc(t("saveHistory"))}</button></div>`).join("")}
      <p class="foot">${esc(t("moveLoadThere", {u}))}</p>` : ""}
    ${!S.account && !only.length ? `<p class="foot">${esc(t("moveNothing", {u}))}</p>` : ""}`});
  dlg.addEventListener("click", e => {
    // Approved: said here, where the person is looking, with what is left to do there.
    if(e.target.closest("[data-approve]")) return openApprove({toast, onDone(){
      const box = dlg.querySelector("[data-move-account]");
      if(box) box.outerHTML = `<div class="moved-done" role="status"><h3>${esc(t("moveDoneHead"))}</h3><p>${esc(t("moveDoneText", {u}))}</p>
        <a class="btn primary" href="${esc(MOVED_TO)}/" target="_blank" rel="noopener">${esc(t("movedOpen", {u}))}</a></div>`;
    }});
    const save = e.target.closest("[data-save]"), rec = save && S.records.find(r => r.id === save.dataset.save);
    if(rec) saveFile(rec, {history: true});
  });
}

export function renderWelcome(){
  return `<section class="welcome">${movedCard()}
    <div class="brand"><img class="on-light" src="icons/logo.svg" width="198" height="56" alt="Tascavia"><img class="on-dark" src="icons/logo-dark.svg" width="198" height="56" alt="Tascavia"></div>
    <div class="say"><h1>${esc(t("welcomeHead"))}</h1><p>${esc(t("welcomeLine"))}</p></div>
    ${errorBox()}
    <button type="button" class="btn primary big" data-act="assistant">${esc(t("planWithAi"))}</button>
    ${S.account ? syncLine() + tripsOff() : hasService() ? `<div class="two"><button type="button" class="btn" data-act="signup">${esc(t("signUp"))}</button><button type="button" class="btn" data-act="signin">${esc(t("signIn"))}</button></div>` : ""}
    <div class="already"><button type="button" class="tbtn" data-act="demo">${esc(t("seeExample"))}</button><span aria-hidden="true">·</span><button type="button" class="tbtn" data-act="pick">${esc(t("loadFile"))}</button><span aria-hidden="true">·</span><button type="button" class="tbtn" data-act="paste">${esc(t("pasteTripShort"))}</button></div>
    ${installed() ? "" : `<section class="install"><h2>${esc(t("installTitle"))}</h2>${installSteps()}</section>`}
    ${store.isPersistent() ? "" : `<p class="foot">${esc(t("storageWarn"))}</p>`}
  </section>`;
}

// The values of the account's rows (the chats linked, the passkeys): asked once, and again after
// their sheets close. Those shown stay until the new ones come, and only a change is drawn:
// nothing blinks (YO6).
let valuesAsked = false;
async function accountValues(){
  valuesAsked = true;
  const was = canonical([S.acctValues, S.limits]);
  try{
    const [apps, keys] = await Promise.all([linkedApps(), passkeys(), freshLimits()]);
    S.acctValues = {ai: apps.map(a => a.client), keys: keys.length};
    keepShown();
  }catch(e){ return; }   // offline: what was known stays
  if(canonical([S.acctValues, S.limits]) !== was && route().name === "me") renderKeepingFocus();
}

// Another account next, or none: nothing of this one is shown.
function forgetAccount(){
  valuesAsked = false;
  Object.assign(S, {acctValues: undefined, limits: null, noPlace: null, joinInvites: null});
  forgetShown();
}

// The account with the sharing service, on You (and on the welcome screen, for a new
// phone, to sign in), only when this copy of the app has one (js/context/config.js). Without an
// account the app is exactly as before.
function accountSection(){
  if(!hasService()) return "";
  const u = S.account;
  if(!u) return `<section class="acct" aria-label="${esc(t("account"))}"><span class="av" aria-hidden="true">${PERSON}</span>` +
    `<span class="who"><b>${esc(t("account"))}</b><small>${esc(t("accountShort"))}</small></span>` +
    `<span class="acts"><button type="button" class="btn small" data-act="signin">${esc(t("signIn"))}</button><button type="button" class="btn small primary" data-act="signup">${esc(t("signUp"))}</button></span></section>`;
  const since = new Intl.DateTimeFormat(getLang(), {day: "numeric", month: "long", year: "numeric"}).format(new Date(u.since));
  // Your AI first, with the chats linked; the passkeys counted (AI1): asked once, again
  // after their sheets close.
  const v = S.acctValues, val = x => x ? `<span class="val">${esc(x)}</span>` : "";
  if(!valuesAsked) accountValues();
  // Synced, and Sync, inside the account's box: where the trips are with it.
  return `<section class="acct me" aria-label="${esc(t("account"))}"><span class="av" aria-hidden="true">${esc(u.handle.slice(0, 1).toUpperCase())}</span>` +
    `<span class="who"><b>@${esc(u.handle)}</b><small>${esc(t("accountSince", {d: since}))}</small></span>${syncLine() + tripsOff()}</section>` +
    `<nav class="me-list" aria-label="${esc(t("account"))}">
      ${S.limits ? `<button type="button" data-me="cloud">${esc(t("cloudTitle"))}<span class="val">${esc(t("ofMax", {n: S.limits.trips.used, m: S.limits.trips.max}))}</span></button>` : ""}
      <button type="button" data-me="chats">${esc(t("chatsTitle"))}${val(v && v.ai.join(", "))}</button>
      <button type="button" data-me="devices">${esc(t("devicesTitle"))}${val(v && (v.keys === 1 ? t("passkeysOne") : t("passkeysMany", {n: v.keys})))}</button>
      ${S.limits ? `<button type="button" data-me="join">${esc(t("joinTitle"))}<span class="val">${esc(t("joinLeftShort", {n: Math.max(0, S.limits.invites.max - S.limits.invites.used)}))}</span></button>` : ""}
      <button type="button" data-me="export">${esc(t("exportData"))}</button>
      <button type="button" data-me="signout">${esc(t("signOut"))}</button>
      <button type="button" class="danger" data-me="delete">${esc(t("deleteAccount"))}</button>
    </nav>`;
}

// You (YO1–YO4): the account, then this phone's settings as rows with their value (the
// open one kept across redraws), then the app, small.
const meRow = (k, label, value, body) => `<div class="srow"><button type="button" class="dhead${value ? " set" : ""}" data-me-row="${k}" aria-expanded="${S.meRow === k}" aria-controls="me-${k}"><span>${esc(label)}</span><span class="v">${esc(value || "")}</span></button>` +
  `<div class="dbody" id="me-${k}"${S.meRow === k ? "" : " hidden"}>${body}</div></div>`;
export function renderMe(){
  const lang = S.langPref === "auto" ? `${t("langAuto")} · ${LANGS[getLang()]}` : LANGS[S.langPref];
  const theme = t({auto: "themeAuto", light: "themeLight", dark: "themeDark"}[S.theme] || "themeAuto");
  // No title to see: the account's box says whose it is (the title stays for screen readers).
  return `
  <h1 class="sr-only">${esc(t("meTitle"))}</h1>
  ${errorBox()}
  ${accountSection()}
  <h2 class="part">${esc(t("settings"))}</h2>
  <div class="srows">
    ${meRow("lang", t("language"), lang, langPicker())}
    ${meRow("theme", t("theme"), theme, themePicker())}
    ${meRow("home", t("homeCurrency"), S.home, homePicker())}
    ${meRow("map", t("mapProvider"), S.useGoogle ? "Google Maps" : "OpenStreetMap", mapSettings())}
    ${installed() ? "" : meRow("install", t("installTitle"), "", installSteps())}
  </div>
  <section class="sec about">${versionBox()}
    <p class="foot">Tascavia${REPO_URL ? ` · <a href="${esc(REPO_URL)}" target="_blank" rel="noopener">GitHub ↗</a>` : ""}</p>
    <p class="foot">${esc(t("wxCredit"))}</p>
    ${hasService() ? `<p class="foot"><a href="${esc(legalUrl("privacy"))}" target="_blank" rel="noopener">${esc(t("legalPrivacy"))}</a> · <a href="${esc(legalUrl("terms"))}" target="_blank" rel="noopener">${esc(t("legalTerms"))}</a></p>` : ""}
    ${store.isPersistent() ? "" : `<p class="foot">${esc(t("storageWarn"))}</p>`}
  </section>`;
}

// The version (UP2): the one running, with a button to look for another; the new one, when it
// is there, with Update. One box, which only changes its words, never its size.
function versionBox(){
  // "5.7.0+c9b44afa": the version, and which build of it, smaller.
  const u = updateState(), [number, build = ""] = String(S.version || "").split("+"), now = number ? t("version", {v: number}) : "Tascavia";
  const [says, under, act, label, main] = u.waiting ? [u.ready ? t("updateHere", {v: u.ready}) : t("updateReady"), now, "update-now", t("reload"), true]
    : [now, u.looking ? t("updateLooking") : build, "update-look", t("updateLook"), false];
  return `<div class="newver"><span class="says"><b>${esc(says)}</b>${under ? `<small role="status">${esc(under)}</small>` : ""}</span>` +
    (u.can ? `<button type="button" class="btn small${main ? " primary" : ""}" data-act="${act}"${u.looking ? " disabled" : ""}>${esc(label)}</button>` : "") + `</div>`;
}

/* ---------- sync with the sharing service ---------- */
// What the account's buttons on You lead to.
async function accountActions(what){
  if(!S.account) return;
  const again = dlg => dlg && dlg.addEventListener("close", accountValues);
  // These two keep the numbers fresh themselves: drawn again only if they moved.
  const counted = dlg => { const was = canonical(S.limits); dlg.addEventListener("close", () => { if(canonical(S.limits) !== was && route().name === "me") renderKeepingFocus(); }); };
  if(what === "devices") again(await openDevices({toast, save: handOver, handle: S.account.handle}));
  else if(what === "cloud") counted(openCloudTrips());
  else if(what === "join") counted(openJoining());
  else if(what === "chats") again(await openLinkedApps(toast));
  else if(what === "export") exportMyData();
  else if(what === "signout"){
    // Asked first (YO7): what stays here, and what has not gone yet.
    const sure = await ask({title: t("signOutTitle"), text: [t("signOutText"), S.records.some(unsent) ? t("signOutWaiting") : ""],
      actions: [{id: "no", label: t("cancel")}, {id: "yes", label: t("signOut"), kind: "primary"}]});
    if(sure !== "yes" || !S.account) return;
    await signOut();
    forgetAccount();
    S.account = null; S.sync = ""; forgetSynced(); askTermsAgain(); render(); toast(t("signedOut"));
  }
  else if(what === "delete") removeAccount();
}

// A copy of everything the service keeps about the account, as a file to keep.
async function exportMyData(){
  const sure = await ask({title: t("exportTitle"), text: t("exportText"), actions: [{id: "no", label: t("cancel")}, {id: "yes", label: t("exportGo"), kind: "primary"}]});
  if(sure !== "yes") return;
  try{
    const data = await exportAccount();
    const day = new Date().toISOString().slice(0, 10);
    const file = new File([JSON.stringify(data, null, 2)], `tascavia-account-${S.account.handle}-${day}.json`, {type: "application/json"});
    if(await handOver(file, t("exportData"))) toast(t("exportDone"));
  }catch(e){ toast(accountError(e)); }
}

// The account deleted for good: the handle written again, then a passkey of it used now.
// The trips on this phone stay, as this phone's only.
async function removeAccount(){
  const handle = S.account.handle;
  const sure = await ask({title: t("deleteAccountTitle"), text: t("deleteAccountText"), type: {label: t("deleteAccountLabel"), expected: handle},
    actions: [{id: "no", label: t("cancel")}, {id: "yes", label: t("deleteAccount"), kind: "danger", needsType: true}]});
  if(sure !== "yes") return;
  try{ if(!(await deleteAccount(handle))) return; }
  catch(e){ toast(accountError(e)); return; }
  for(const rec of S.records.filter(r => r.share)){ const {share, ...rest} = rec; await keepSynced(rest, rec); }
  forgetAccount();
  S.account = null; S.sync = ""; S.syncErrors = new Map(); S.hidden.clear(); forgetSynced();
  await store.delKV("share:hidden").catch(() => {});
  render();
  toast(t("accountDeleted"));
}

// Signed in on this phone, however: the account shown, said, and synced.
export function signedInAs(user, said){
  S.account = user;
  render();
  toast(said);
  syncNow();
}

// No passkey of the account on this phone (or the prompt closed): the other ways in (LK5).
export async function accountSignIn(){
  try{
    const user = await signIn();
    if(user) return signedInAs(user, t("welcomeBack", {h: user.handle}));
    openSignInHere({onLink: accountLink, onRetry: accountSignIn, onRecover: accountRecover});
  }catch(e){ toast(accountError(e)); }
}

// This phone added from one already signed in, with a code (LK1-LK3). Not asked about itself.
function accountLink(){
  openLinkPhone({onDone: user => { if(user.linked) seenLink(user.linked); signedInAs(user, t("linkedWelcome", {h: user.handle})); }});
}

// Every passkey lost: a recovery code and a new passkey on this phone. Resolves when the
// form is closed, signed in or not.
export function accountRecover(){
  return new Promise(done => openRecover({onClose: done, onDone: user => signedInAs(user, t("recoveredDone", {h: user.handle}))}));
}

/* ---------- a published trip, from its page ---------- */

// "auto" follows the phone; "light" and "dark" are a choice made on this device.
// The choice is kept in localStorage so js/ui/theme.js can apply it before the page is drawn.
export function setTheme(value){
  S.theme = value;
  try{ value === "auto" ? localStorage.removeItem("timp-theme") : localStorage.setItem("timp-theme", value); }catch(e){}
  if(value === "auto") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = value;
  syncThemeColor();
}

// The colour of the phone's status bar follows the theme in use.
export function syncThemeColor(){
  document.querySelectorAll('meta[name="theme-color"]').forEach(m => {
    if(!m.dataset.auto) m.dataset.auto = m.getAttribute("content");
    m.setAttribute("content", S.theme === "auto" ? m.dataset.auto : (S.theme === "dark" ? "#0f1113" : "#f7f7f8"));
  });
}
// A tap on You (a row, the theme, the map, the language, the account's actions): true when it was one.
export function meTap(e){
  const meRowBtn = e.target.closest("[data-me-row]");
  if(meRowBtn){
    // Opened and closed in place, in one motion (TM6).
    const k = meRowBtn.dataset.meRow, rows = () => $app.querySelector(`[data-me-row="${k}"]`).closest(".srows"), h0 = rows().offsetHeight;
    S.meRow = S.meRow === k ? null : k;
    render();
    refocus(`[data-me-row="${k}"]`);
    fold(rows(), h0);
    return true;
  }
  const themeBtn = e.target.closest("[data-theme-choice]");
  if(themeBtn){
    setTheme(themeBtn.dataset.themeChoice);
    render();
    refocus(`[data-theme-choice="${themeBtn.dataset.themeChoice}"]`);
    return true;
  }
  const provider = e.target.closest("[data-provider]");
  if(provider){
    S.useGoogle = provider.dataset.provider === "google";
    store.setKV("useGoogle", S.useGoogle).catch(() => {}).then(() => {
      if(applyMapSettings()) return true;
      render();
      refocus(`[data-provider="${provider.dataset.provider}"]`);
    });
    return true;
  }
  const langBtn = e.target.closest("[data-lang]");
  if(langBtn){
    S.langPref = langBtn.dataset.lang;
    (S.langPref === "auto" ? store.delKV("lang") : store.setKV("lang", S.langPref)).catch(() => {});
    applyLang();
    if(applyMapSettings()) return true;
    render();
    refocus(`[data-lang="${CSS.escape(S.langPref)}"]`);
    return true;
  }
  const meBtn = e.target.closest("#app [data-me]");
  if(meBtn){
    // A sheet opens once its data is here: the button waits with it, tapped once.
    if(meBtn.disabled) return true;
    meBtn.disabled = true;
    accountActions(meBtn.dataset.me).finally(() => { meBtn.disabled = false; });
    return true;
  }
  return false;
}
