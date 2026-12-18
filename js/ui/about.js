// About something (the UI framework, layer 4; design/README.md SM8, SM10): a dialog in the
// middle of the screen, as a question is, only to read. Its name, a line under it, then
// rows of a label and a value; a row may be a list that opens (the people of a trip),
// which scrolls inside itself when long, so the dialog never grows past the screen.
// ×, Escape or a tap outside close it; what comes from far (the history, the people)
// arrives in it with set(), without moving what is already there.

import { t } from "../context/i18n.js";
import { esc } from "../context/util.js";
import { takeCameFrom } from "./sheet.js";

/**
 * @param {{title: string, sub?: string, rows?: Row[]}} o
 * Row: {key, label, value?: string, html?: string (trusted), link?: {href, label},
 *       list?: {summary: string, items: {name: string, note?: string}[]}, wait?: boolean}
 * @returns {{dialog: HTMLDialogElement, set: (rows: Row[]) => void, closed: Promise<void>}}
 */
export function openAbout({title, sub = "", rows = []}){
  const d = document.createElement("dialog");
  d.className = "ask about";
  d.setAttribute("aria-labelledby", "about-title");
  d.innerHTML = `<button type="button" class="x" data-close aria-label="${esc(t("close"))}">×</button>` +
    `<h2 id="about-title">${esc(title)}</h2>${sub ? `<p class="sub">${esc(sub)}</p>` : ""}<dl class="about-rows"></dl>`;
  const dl = d.querySelector(".about-rows");
  // The lists opened stay open as rows arrive.
  const opened = new Set();
  const set = next => {
    for(const el of dl.querySelectorAll("details[data-key]")) if(el.open) opened.add(el.dataset.key); else opened.delete(el.dataset.key);
    dl.innerHTML = next.filter(Boolean).map(r => {
      const value = r.wait ? `<span class="wait">${esc(t("mapLoading"))}</span>`
        : r.list ? `<details data-key="${esc(r.key)}"${opened.has(r.key) ? " open" : ""}><summary>${esc(r.list.summary)}</summary><ul class="people">${r.list.items.map(x => `<li><span>${esc(x.name)}</span>${x.note ? `<small>${esc(x.note)}</small>` : ""}</li>`).join("")}</ul></details>`
        : (r.html || esc(r.value || "")) + (r.link ? ` <a href="${esc(r.link.href)}" target="_blank" rel="noopener">${esc(r.link.label)}</a>` : "");
      return `<div class="about-row" data-row="${esc(r.key)}"><dt>${esc(r.label)}</dt><dd>${value}</dd></div>`;
    }).join("");
  };
  set(rows);
  document.body.appendChild(d);
  const back = takeCameFrom();
  let done;
  const closed = new Promise(r => { done = r; });
  const close = () => { if(d.open) d.close(); d.remove(); done(); if(back) back(); };
  d.addEventListener("click", e => { if(e.target.closest("[data-close]") || e.target === d) close(); });
  d.addEventListener("cancel", e => { e.preventDefault(); close(); });
  d.showModal();
  d.querySelector("[data-close]").focus({focusVisible: false});
  return {dialog: d, set, closed};
}
