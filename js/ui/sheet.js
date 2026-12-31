// Every sheet over the page (design/README.md, SH1–SH2): a <dialog> with its title and ×,
// open on the tap in its final shape; what is slow arrives inside it. A tap on the dim
// backdrop, × (or any [data-close]) or Escape closes it; closed, it leaves the page.

import { getLang, t } from "../context/i18n.js";
import { esc } from "../context/util.js";
import { reshape } from "./motion.js";

let n = 0;

/** Whether a sheet or a question is open. */
export const sheetOpen = () => !!document.querySelector("dialog[open]");
/** Runs `what` now, or once nothing is open (and `until()`, when given, is false too). */
export function whenFree(what, until = () => false){
  const free = () => !sheetOpen() && !until();
  if(free()) return what();
  const again = setInterval(() => { if(free()){ clearInterval(again); what(); } }, 400);
}

// A sheet opened from a row of another (a trip's sheet: Share, History…): dismissed (×,
// Cancel, the backdrop, Escape), the one it came from comes back, drawn again; done (saved,
// made, sent), not (SH7). `reopen` is taken by the next sheet or question opened, within a
// moment (what it opens may wait for the phone's storage first).
let comeBack = null;
export function cameFrom(reopen){ comeBack = {reopen, at: Date.now()}; }
export function takeCameFrom(){ const c = comeBack; comeBack = null; return c && Date.now() - c.at < 2000 ? c.reopen : null; }

/**
 * @param {{title: string, body: string, id?: string, form?: boolean, cls?: string}} o
 *   id: the title's; form: a <form method="dialog"> (Enter submits it), whose × says
 *   Cancel; cls: the sheet's own class
 * @returns {HTMLDialogElement} open
 */
export function openSheet({title, body, id = "sheet-" + (++n), form = false, cls = ""}){
  const dlg = document.createElement("dialog");
  dlg.className = ("sheet " + cls).trim();
  dlg.setAttribute("aria-labelledby", id);
  const [open, close] = form ? ['form method="dialog" novalidate', "form"] : ["div", "div"];
  dlg.innerHTML = `<${open} class="sheet-form"><div class="sheet-head"><h2 id="${esc(id)}">${esc(title)}</h2>` +
    `<button type="button" class="iconbtn" data-close aria-label="${esc(t(form ? "cancel" : "close"))}">×</button></div>${body}</${close}>`;
  document.body.appendChild(dlg);
  const back = takeCameFrom();
  let dismissed = false;
  dlg.addEventListener("cancel", () => { dismissed = true; });
  dlg.addEventListener("click", e => {
    if(e.target === dlg || e.target.closest("[data-close]")){ dismissed = true; return dlg.close(); }
    const head = e.target.closest(".dhead[aria-controls]");
    if(head) openRow(dlg, head.getAttribute("aria-expanded") === "true" ? null : head);
  });
  dlg.addEventListener("close", () => { dlg.remove(); if(dismissed && back) back(); });
  // Its title stays at the top, with an edge once something goes under it (SH9).
  dlg.addEventListener("scroll", () => dlg.classList.toggle("scrolled", dlg.scrollTop > 2), {passive: true});
  dlg.addEventListener("scroll", e => { if(e.target !== dlg && e.target.matches("textarea")) thumb(e.target); }, {capture: true, passive: true});
  dlg.addEventListener("input", e => { if(e.target.matches("textarea")) fitTexts(dlg); aboveButtons(dlg); });
  dlg.addEventListener("submit", e => {
    const el = [...dlg.querySelectorAll("textarea[data-max]")].find(tooLong);
    if(!el) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const head = el.closest(".srow") && el.closest(".srow").querySelector('.dhead[aria-expanded="false"]');
    if(head) openRow(dlg, head);
    el.focus();
  }, true);
  // The field tapped, and the keyboard that comes for it.
  const screen = globalThis.visualViewport, above = () => aboveButtons(dlg);
  dlg.addEventListener("focusin", above);
  if(screen){ screen.addEventListener("resize", above); dlg.addEventListener("close", () => screen.removeEventListener("resize", above)); }
  dlg.showModal();
  fitTexts(dlg);
  // A row of chips wider than the sheet fades at the edge it goes on past (ST2).
  const edges = el => { el.classList.toggle("edge-r", el.scrollLeft + el.clientWidth < el.scrollWidth - 1); el.classList.toggle("edge-l", el.scrollLeft > 1); };
  for(const el of dlg.querySelectorAll(".daychips")){ edges(el); el.addEventListener("scroll", () => edges(el), {passive: true}); }
  return dlg;
}

// A form's first field, ready to type in, with a mouse only (SH6). On a phone the sheet
// opens without the keyboard: it would cover the sheet before it is seen (an iPhone also
// moves the page under it); the field tapped brings it.
export function focusFirst(el){
  if(el && globalThis.matchMedia && matchMedia("(pointer: fine)").matches) el.focus();
}

// A sheet's rows (ST3, DV1, AI2): a label, its value at the right ("+" when empty), its
// content opened in place, one row at a time (the sheet opens and closes them); Delete
// last, red.
export const row = (k, label, body, value = "") => `<div class="srow" data-row="${k}"><button type="button" class="dhead${value ? " set" : ""}" aria-expanded="false" aria-controls="row-${k}"><span>${esc(label)}</span><span class="v" data-v="${k}">${esc(value)}</span></button><div class="dbody" id="row-${k}" hidden>${body}</div></div>`;
export const dangerRow = label => `<div class="srow"><button type="button" class="dhead danger" data-delete><span>${esc(label)}</span></button></div>`;
// A text as tall as what is written in it, up to eight lines (css: .grows); by hand where the browser does not do it by itself (Safari before 26.2).
const grows = () => !!(globalThis.CSS && CSS.supports && CSS.supports("field-sizing", "content"));
export function fitTexts(dlg){
  const texts = [...dlg.querySelectorAll("textarea")].filter(el => el.offsetParent);
  if(!grows()){
    const y = dlg.scrollTop;
    for(const el of texts) if(el.matches(".grows")){ el.style.height = "auto"; el.style.height = el.scrollHeight + 2 + "px"; }
    dlg.scrollTop = y;   // measured, a text is short for a moment: the form stays where it is
  }
  texts.forEach(thumb);
  texts.filter(el => el.dataset.max).forEach(count);
}
// A text with a limit (data-max): near its end a line under it says where one is, past it the line is red and Save leads there. Nothing is cut;
// one that was longer already may stay, and get shorter.
function count(el){
  const max = +el.dataset.max, n = el.value.length, line = el.nextElementSibling && el.nextElementSibling.matches(".count") ? el.nextElementSibling : null;
  if(n < max * .9){ if(line) line.remove(); return; }
  const p = line || document.createElement("p"), over = n > max, shown = x => x.toLocaleString(getLang());
  if(!line){ p.className = "count"; p.id = el.id + "-count"; p.setAttribute("role", "status"); el.after(p); el.setAttribute("aria-describedby", p.id); }
  p.classList.toggle("over", over);
  p.textContent = t(tooLong(el) ? "textOver" : "textLeft", {n: shown(n), max: shown(max)});
}
const tooLong = el => el.value.length > Math.max(+el.dataset.max, el.defaultValue.length);
// A text longer than its field: a thumb at its side says that it scrolls, and where one is. A phone's own shows only while it moves.
function thumb(el){
  const seen = el.clientHeight, all = el.scrollHeight, track = seen - 12, size = all > seen + 1 ? Math.max(24, track * seen / all) : 0;
  el.style.setProperty("--thumb", size + "px");
  el.style.setProperty("--thumb-at", 6 + (size ? (track - size) * Math.min(1, Math.max(0, el.scrollTop / (all - seen))) : 0) + "px");
}
// What is being written ends above the buttons, not under them: Safari brings the line into sight without counting what stays over it.
function aboveButtons(dlg){
  const el = document.activeElement, bar = dlg.querySelector(".sheet-actions.fixed,.sheet-form > .sheet-actions:last-child");
  if(!bar || !dlg.contains(el) || !el.matches("textarea,input,select") || bar.contains(el)) return;
  const last = el.nextElementSibling && el.nextElementSibling.matches(".count") ? el.nextElementSibling : el;
  const under = last.getBoundingClientRect().bottom + 8 - bar.getBoundingClientRect().top;
  if(under > 0) dlg.scrollTop += under;
}
// One row open at a time: the one opened fades in, nothing moves (js/ui/motion.js, reshape).
export function openRow(dlg, head){
  reshape(dlg, () => {
    let shown = null;
    dlg.querySelectorAll(".dhead[aria-controls]").forEach(h => {
      const on = h === head, body = dlg.querySelector("#" + h.getAttribute("aria-controls"));
      if(on && body.hidden) shown = body;
      h.setAttribute("aria-expanded", String(on));
      body.hidden = !on;
    });
    fitTexts(dlg);
    return shown;
  });
}
export function rowValue(dlg, k, text){
  const el = dlg.querySelector(`[data-v="${k}"]`);
  el.textContent = text || "";
  el.closest(".dhead").classList.toggle("set", !!text);
}

/**
 * Text to the clipboard, true when copied. First a field selected and copied, in the open
 * sheet (a modal sheet makes the rest of the page inert): it works right after a passkey
 * or Face ID prompt, when iPhones refuse the Clipboard API because the page has not got
 * its focus back; then the Clipboard API.
 */
export async function copyText(text){
  const area = document.createElement("textarea");
  area.value = text;
  area.readOnly = true;
  // 16px: Safari zooms into a smaller field, even an invisible one.
  area.style.cssText = "position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;font-size:16px";
  ([...document.querySelectorAll("dialog[open]")].pop() || document.body).appendChild(area);
  area.focus({preventScroll: true});
  area.select();
  area.setSelectionRange(0, text.length);
  let done = false;
  try{ done = document.execCommand("copy"); }catch(e){}
  area.remove();
  if(done) return true;
  try{ await navigator.clipboard.writeText(text); return true; }catch(e){ return false; }
}

