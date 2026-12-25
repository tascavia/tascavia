// The app's own versions (design/README.md, UP1–UP3). The phone keeps a whole copy of the app
// (sw.js); a new one is downloaded in the background and waits. It is offered once, when
// nothing is open and no other message shows; it can be taken later from You, by the version;
// it comes by itself when the app is closed and opened again. Updating loads the page again:
// never while a sheet is open, what is being written would be lost.

import { S, render, route } from "./shell.js";
import { sheetOpen, whenFree } from "../ui/sheet.js";
import { messageShowing, toast } from "../ui/message.js";
import { t } from "../context/i18n.js";

let reg = null, waiting = null, looking = false;

// Each version is a cache of its own: the first made is the one running, the last the new one.
const SHELL = "timp-shell-";
async function versionsKept(){
  try{ return (await caches.keys()).filter(k => k.startsWith(SHELL)).map(k => k.slice(SHELL.length)); }catch(e){ return []; }
}
export async function readVersion(){ S.version = (await versionsKept())[0] || S.version; }

/** For You: whether the app can be updated here, the version ready ("" none), whether one is being looked for. */
export function updateState(){
  // "5.7.0"; whole ("5.7.0+c9b44afa") when it differs from the one running only after the "+".
  const next = S.newVersion || "", short = v => String(v || "").split("+")[0];
  return {can: !!reg, ready: waiting ? short(next) === short(S.version) ? next : short(next) : "", waiting: !!waiting, looking};
}
const redraw = () => { if(route().name === "me") render(); };

/** Updates now, or as soon as the sheet open is closed. */
export function updateNow(){
  if(sheetOpen()) toast(t("updateAfter"));
  whenFree(() => { const sw = (reg && reg.waiting) || waiting; if(sw) sw.postMessage("skip-waiting"); });
}

async function ready(sw){
  waiting = sw;
  looking = false;
  const kept = await versionsKept();
  S.newVersion = kept.length > 1 ? kept[kept.length - 1] : "";
  redraw();
  // After the sheet open, and after its own message ("Stop added", with Undo). On You its box
  // says it already.
  whenFree(() => route().name === "me" || toast(t("updateReady"), {label: t("reload"), run: updateNow}), messageShowing);
}

/** Looks for a new version now (You). */
export async function lookForUpdate(){
  if(!reg || looking) return;
  looking = true;
  redraw();
  try{
    await reg.update();
    if(reg.installing) return;   // found: it says so when it is ready
    looking = false;
    redraw();
    if(!waiting) toast(t("updateNone"));
  }catch(e){ looking = false; redraw(); toast(t("updateNoNet")); }
}

export function setupUpdates(){
  if(!("serviceWorker" in navigator)) return;
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register("sw.js").then(r => {
    if(hadController) reg = r;
    redraw();
    if(r.waiting && hadController) ready(r.waiting);
    r.addEventListener("updatefound", () => {
      const sw = r.installing;
      if(sw) sw.addEventListener("statechange", () => {
        if(sw.state === "installed" && hadController) ready(sw);
        else if(sw.state === "redundant" && looking){ looking = false; redraw(); toast(t("updateNoNet")); }
      });
    });
    if(!hadController) navigator.serviceWorker.ready.then(() => { reg = r; toast(t("offlineReady")); });
    // The browser looks for a new version when the app opens. An app left open in the
    // background is checked again when it comes back, and once an hour while open.
    const check = () => { r.update().catch(() => {}); };
    document.addEventListener("visibilitychange", () => { if(document.visibilityState === "visible") check(); });
    setInterval(check, 60 * 60 * 1000);
  }).catch(() => {});
  let reloading = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if(reloading || !hadController) return;
    reloading = true;
    whenFree(() => location.reload());   // updated from another tab: not under a form open here
  });
}
