// The small menu (the UI framework, layer 4; design/README.md SM1–SM6): opened from what
// was tapped, at its side, a name on top and two or three lines, each with a note under it
// (who a line reaches) and a mark at its right (what it leaves). No trip words here.
//
// It floats over the page (fixed, never cut by what scrolls), at most 232 px wide, under
// what opened it, or above it near the bottom of the screen; its name takes two lines at
// most. A tap outside, Escape or a scroll of the page closes it; a line picked closes it
// too. The focus goes into it and back to what opened it.
//
// The tap that closes it does only that (SM5): what is under the finger (what opened it,
// a stop's name, a button) is not pressed too; a menu opened is closed first.

import { esc } from "../context/util.js";
import { ms, EASE } from "./motion.js";

const GAP = 6, EDGE = 8;
let open = null;   // the menu showing: one at a time

/**
 * @param {object} o
 *   anchor  the element tapped: the menu sits by it, its aria-expanded follows
 *   title   the name on top (an option, a plan), when what was tapped does not say it
 *   label   what a screen reader is told it is
 *   items   [{id, label, note?, mark?, icon?, danger?}]: a line each; `icon`, an svg of the
 *           app's (trusted), before the label; `danger`, what takes away: red, a line over it
 * @returns {Promise<string|null>} the id of the line picked, null when closed without one
 */
export function openMenu({anchor, title = "", label = "", items}){
  if(open) open.close(null);
  return new Promise(resolve => {
    const doc = anchor.ownerDocument, win = doc.defaultView;
    const m = doc.createElement("div");
    m.className = "smenu";
    m.setAttribute("role", "menu");
    if(label || title) m.setAttribute("aria-label", label || title);
    m.innerHTML = (title ? `<p class="cur">${esc(title)}</p>` : "") + items.map(it =>
      `<button type="button" role="menuitem"${it.danger ? ' class="danger"' : ""} data-id="${esc(it.id)}"><span class="l">${it.icon ? `<span class="ic">${it.icon}</span>` : ""}${esc(it.label)}</span>${it.mark ? `<span class="mk" aria-hidden="true">${esc(it.mark)}</span>` : ""}${it.note ? `<small>${esc(it.note)}</small>` : ""}</button>`).join("");
    doc.body.appendChild(m);
    place(m, anchor, win);
    anchor.setAttribute("aria-expanded", "true");
    const lines = [...m.querySelectorAll("[role=menuitem]")];
    lines[0] && lines[0].focus({preventScroll: true});
    if(ms("state")) m.animate([{opacity: 0, transform: "scale(.96)"}, {opacity: 1, transform: "none"}], {duration: ms("state"), easing: EASE});

    const close = (id, back = true) => {
      if(open !== state) return;
      open = null;
      doc.removeEventListener("pointerdown", outside, true);
      doc.removeEventListener("keydown", keys, true);
      win.removeEventListener("scroll", scrolled, true);
      anchor.setAttribute("aria-expanded", "false");
      m.remove();
      if(back && anchor.isConnected) anchor.focus({preventScroll: true});
      resolve(id);
    };
    const outside = e => { if(!m.contains(e.target)){ close(null, !anchor.contains(e.target)); swallowClick(doc); } };
    const scrolled = e => { if(!m.contains(e.target)) close(null, false); };
    const keys = e => {
      if(e.key === "Escape"){ e.preventDefault(); close(null); return; }
      if(e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      const i = lines.indexOf(doc.activeElement), next = lines[(i + (e.key === "ArrowDown" ? 1 : lines.length - 1)) % lines.length];
      next && next.focus({preventScroll: true});
    };
    m.addEventListener("click", e => { const b = e.target.closest("[role=menuitem]"); if(b) close(b.dataset.id); });
    doc.addEventListener("pointerdown", outside, true);
    doc.addEventListener("keydown", keys, true);
    win.addEventListener("scroll", scrolled, true);
    const state = {close};
    open = state;
  });
}

// The click that ends the tap that closed a menu: stopped before anything sees it. A tap
// that becomes a scroll sends no click (pointercancel): nothing then waits to stop the next.
function swallowClick(doc){
  const stop = e => { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); done(); };
  const done = () => { doc.removeEventListener("click", stop, true); doc.removeEventListener("pointercancel", done, true); doc.removeEventListener("pointerdown", done, true); clearTimeout(timer); };
  const timer = setTimeout(done, 1000);
  doc.addEventListener("click", stop, true);
  doc.addEventListener("pointercancel", done, true);
  doc.addEventListener("pointerdown", done, true);
}

// Under the anchor, its right edge with the anchor's, inside the screen; above it when
// there is no room under it (near the bottom of the screen); with no room on either side,
// as low as the screen takes it whole: its last line is never off it.
function place(m, anchor, win){
  const a = anchor.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight;
  const vw = win.innerWidth, vh = win.innerHeight;
  const left = Math.max(EDGE, Math.min(vw - EDGE - w, a.right - w));
  const below = a.bottom + GAP, above = a.top - GAP - h;
  const top = below + h <= vh - EDGE ? below : above >= EDGE ? above : vh - EDGE - h;
  m.style.left = Math.round(left) + "px";
  m.style.top = Math.round(Math.max(EDGE, top)) + "px";
  m.classList.toggle("up", top === above);
}
