// You and Welcome (design/README.md W1–W6, AC1–AC6): the first screen, the account's box and
// its actions (sign in, a phone by code, recovery, the data, leaving), the settings of this
// phone (language, theme, home currency, the map, installing). A screen module.

import { LANGS, getLang, t } from "../context/i18n.js";
import { MOVED_TO } from "../context/config.js";
import { S } from "./shell.js";
import { box } from "./day.js";
import { currencies, currencyName } from "../context/money.js";
import { datesOf } from "./trips.js";
import { deleteAccount, hasService, linkedApps, passkeys, signIn, signOut } from "../context/share.js";
import { esc, rich } from "../context/util.js";
import { light } from "../ui/motion.js";
import { openApprove } from "./account.js";
import { openSheet } from "../ui/sheet.js";
import * as store from "../context/store.js";
import { PERSON, errorBox, render, route, saveFile, toast, trip } from "./app.js";
import { syncLine } from "./sync.js";

// Installed, or open in a browser tab; and which phone, only to say its steps first.
export const installed = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
export const phoneOs = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1) ? "ios"
  : /Android/.test(navigator.userAgent) ? "android" : "";
// Adding Tascavia to the Home Screen (WL5, YO3): this phone's steps; the other phone's folded.
export function installSteps(){
  const os = phoneOs(), step = k => `<li>${rich(t(k))}</li>`;
  const mine = os === "ios" ? ["installIos"] : os === "android" ? ["installAndroid"] : ["installIos", "installAndroid"];
  const other = os === "ios" ? "installAndroid" : os === "android" ? "installIos" : "";
  return `<ol class="steps">${mine.map(step).join("")}${step("installOnce")}</ol>` +
    (other ? `<details class="others"><summary class="tbtn quiet">${esc(t("otherPhones"))}</summary><ol class="steps">${step(other)}</ol></details>` : "");
}

export function langPicker(){
  const options = [["auto", t("langAuto")], ...Object.entries(LANGS)];
  return `<div class="seg" role="group" aria-label="${esc(t("language"))}">${options.map(([id, name]) =>
    `<button type="button" data-lang="${esc(id)}" aria-pressed="${S.langPref === id}">${esc(name)}</button>`).join("")}</div>`;
}

export function themePicker(){
  const options = [["auto", t("themeAuto")], ["light", t("themeLight")], ["dark", t("themeDark")]];
  return `<div class="seg" role="group" aria-label="${esc(t("theme"))}">${options.map(([id, name]) =>
    `<button type="button" data-theme-choice="${id}" aria-pressed="${S.theme === id}">${esc(name)}</button>`).join("")}</div>`;
}

// The traveller's own currency: what costs are converted into.
export function homePicker(){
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
export const movedHost = () => new URL(MOVED_TO).host;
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
    ${S.account ? syncLine() : hasService() ? `<div class="two"><button type="button" class="btn" data-act="signup">${esc(t("signUp"))}</button><button type="button" class="btn" data-act="signin">${esc(t("signIn"))}</button></div>` : ""}
    <div class="already"><button type="button" class="tbtn" data-act="demo">${esc(t("seeExample"))}</button><span aria-hidden="true">·</span><button type="button" class="tbtn" data-act="pick">${esc(t("loadFile"))}</button><span aria-hidden="true">·</span><button type="button" class="tbtn" data-act="paste">${esc(t("pasteTripShort"))}</button></div>
    ${installed() ? "" : `<section class="install"><h2>${esc(t("installTitle"))}</h2>${installSteps()}</section>`}
    ${store.isPersistent() ? "" : `<p class="foot">${esc(t("storageWarn"))}</p>`}
  </section>`;
}

// The account with the sharing service, on You (and on the welcome screen, for a new
// phone, to sign in), only when this copy of the app has one (js/context/config.js). Without an
// account the app is exactly as before.
export function accountSection(){
  if(!hasService()) return "";
  const u = S.account;
  if(!u) return `<section class="acct" aria-label="${esc(t("account"))}"><span class="av" aria-hidden="true">${PERSON}</span>` +
    `<span class="who"><b>${esc(t("account"))}</b><small>${esc(t("accountShort"))}</small></span>` +
    `<span class="acts"><button type="button" class="btn small" data-act="signin">${esc(t("signIn"))}</button><button type="button" class="btn small primary" data-act="signup">${esc(t("signUp"))}</button></span></section>`;
  const since = new Intl.DateTimeFormat(getLang(), {day: "numeric", month: "long", year: "numeric"}).format(new Date(u.since));
  // Your AI first, with the chats linked; the passkeys counted (AI1): asked once, again
  // after their sheets close.
  const v = S.acctValues, val = x => x ? `<span class="val">${esc(x)}</span>` : "";
  if(v === undefined){
    S.acctValues = null;
    Promise.all([linkedApps(), passkeys()]).then(([apps, keys]) => { S.acctValues = {ai: apps.map(a => a.client), keys: keys.length}; if(route().name === "me") render(); }, () => {});
  }
  // Synced, and Sync, inside the account's box: where the trips are with it.
  return `<section class="acct me" aria-label="${esc(t("account"))}"><span class="av" aria-hidden="true">${esc(u.handle.slice(0, 1).toUpperCase())}</span>` +
    `<span class="who"><b>@${esc(u.handle)}</b><small>${esc(t("accountSince", {d: since}))}</small></span>${syncLine()}</section>` +
    `<nav class="me-list" aria-label="${esc(t("account"))}">
      <button type="button" data-me="chats">${esc(t("chatsTitle"))}${val(v && v.ai.join(", "))}</button>
      <button type="button" data-me="devices">${esc(t("devicesTitle"))}${val(v && (v.keys === 1 ? t("passkeysOne") : t("passkeysMany", {n: v.keys})))}</button>
      <button type="button" data-me="export">${esc(t("exportData"))}</button>
      <button type="button" data-me="signout">${esc(t("signOut"))}</button>
      <button type="button" class="danger" data-me="delete">${esc(t("deleteAccount"))}</button>
    </nav>`;
}
