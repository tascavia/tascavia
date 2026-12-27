// A short message at the bottom (the UI framework, layer 4: design/README.md MS1–MS4): a few
// words, with an action (Undo) and its ✕ when there is one; on top of an
// open sheet. One for the whole app, in the page's #toast.

import { esc } from "../context/util.js";
import { t } from "../context/i18n.js";

const $toast = globalThis.document ? document.getElementById("toast") : null;   // without a page: only imported
let toastTimer = 0, shownAt = 0;

/** Whether a message is on show. */
export const messageShowing = () => !!$toast && !$toast.hidden;

let pendingOffer = null;  // a toast with a button waits behind short messages instead of being lost

// A short message at the bottom: four seconds, or the time to read it when it is long; with
// an action (Undo), ten, with its button and a ✕. A short message meanwhile puts it back
// after itself. Without a button it goes at the first thing done elsewhere on the screen; once
// its time is over it is gone: what it offered is still there (the
// history). A finger or the focus on it keeps it while there.
const TOAST_MS = 4000, OFFER_MS = 10000, LETTER_MS = 70, SEEN_MS = 600;
const msOf = () => $toast.querySelector(".act") ? OFFER_MS : Math.max(TOAST_MS, Math.min(OFFER_MS, $toast.textContent.length * LETTER_MS));
/** What a message offered no longer holds (an Undo, once something else changed): it does not come back. */
export const forgetOffer = () => { pendingOffer = null; };
export function toast(text, action){
  $toast.innerHTML = `<span class="msg">${esc(text)}</span>` + (action
    ? `<button type="button" class="act">${esc(action.label)}</button><button type="button" class="x" aria-label="${esc(t("close"))}">×</button>`
    : "");
  $toast.hidden = false;
  onTop();
  if(action){
    pendingOffer = {text, action};
    $toast.querySelector(".act").onclick = () => { pendingOffer = null; $toast.hidden = true; action.run(); };
    $toast.querySelector(".x").onclick = () => { pendingOffer = null; $toast.hidden = true; };
  }
  shownAt = performance.now();
  toastFor(msOf());
}
// Over an open sheet too: the toast goes to the top layer, above whatever was shown there
// before it (a sheet covers anything that is not), and inside the sheet: what is outside an
// open modal dialog is seen but cannot be touched. The sheet closed, it goes back to the page.
function onTop(){
  const sheet = [...document.querySelectorAll("dialog[open]")].pop();
  put(sheet || document.body);
  if(sheet) sheet.addEventListener("close", () => { if($toast.parentNode === sheet) put(document.body); }, {once: true});
}
function put(where){
  if($toast.parentNode !== where) where.appendChild($toast);
  if($toast.hidden) return;
  try{ if($toast.matches(":popover-open")) $toast.hidePopover(); $toast.showPopover(); }catch(e){ /* no popovers: under the sheet, as before */ }
}
function toastFor(ms){
  clearTimeout(toastTimer);
  toastTimer = setTimeout(over, ms);
}
function over(){
  const offer = pendingOffer, itself = !!$toast.querySelector(".act");
  clearTimeout(toastTimer);
  $toast.hidden = true;
  pendingOffer = null;
  if(offer && !itself) toast(offer.text, offer.action);
}
// Something done on the screen, away from it: a message with nothing to tap has been read, and
// goes at once (never before it could be seen). One with a button stays its time.
function acted(e){
  if($toast.hidden || $toast.contains(e.target) || $toast.querySelector(".act")) return;
  const left = shownAt + SEEN_MS - performance.now();
  if(left > 0) toastFor(left); else over();
}
if($toast){
  for(const on of ["pointerdown", "wheel", "keydown"]) document.addEventListener(on, acted, {capture: true, passive: true});
  for(const [on, keep] of [["pointerenter", true], ["focusin", true], ["pointerleave", false], ["focusout", false]])
    $toast.addEventListener(on, () => { if($toast.hidden) return; if(keep) clearTimeout(toastTimer); else toastFor(msOf()); });
}
