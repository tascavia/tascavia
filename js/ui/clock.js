// A time of the day, asked in a small dialog of its own (design/README.md, TI1–TI5): two
// wheels that turn with the phone's own scrolling (its momentum, its snap), and under them
// the day as a line, with the time moving among what the day already has. The browser's
// own time field is not used: on Android the system draws it, and its Set button falls off
// narrow screens.
//
//   const time = await askTime({value: "14:30", points: [{at: 780, name: "Lunch", when: "at 13:00", exact: true, color: "#c74b29"}]});
//
// Resolves with "HH:MM", or null when it is closed any other way (Cancel, Escape, back, a
// tap outside). It knows a time and some points on a line, nothing of trips.

import { esc } from "../context/util.js";
import { t } from "../context/i18n.js";
import { calm } from "./motion.js";

const ROW = 44, SHOWN = 5;                     // a row's height (css: .clock), and how many are seen
const two = n => String(n).padStart(2, "0");
const mod = (a, n) => ((a % n) + n) % n;

// One wheel: `values` going round for ever. The list many times over, one copy after the
// other; at rest it goes back to the middle copy, which looks the same. A row holds its place
// (the snap and the finger's area are measured on it); only the number inside it is turned.
function wheel(el, {values, value, label, onChange}){
  const n = values.length, copies = 2 * Math.ceil(170 / n) + 1, mid = Math.floor(copies / 2) * n;
  el.innerHTML = Array.from({length: copies * n}, (_, i) => `<span><b>${two(values[i % n])}</b></span>`).join("");
  for(const [k, v] of Object.entries({role: "spinbutton", tabindex: 0, "aria-label": label, "aria-valuemin": values[0], "aria-valuemax": values[n - 1]})) el.setAttribute(k, v);
  const items = el.children, half = (SHOWN - 1) / 2;
  let now = null, frame = 0, rest = 0;
  const at = () => el.scrollTop / ROW;         // the row in the middle, with its fraction
  function paint(){
    frame = 0;
    const p = at(), c = Math.round(p);
    for(let i = Math.max(0, c - half - 1); i <= Math.min(items.length - 1, c + half + 1); i++){
      const d = i - p, far = Math.min(Math.abs(d), 3);
      const b = items[i].firstChild;
      b.style.transform = `perspective(420px) rotateX(${(-d * 20).toFixed(1)}deg) scale(${(.84 + Math.max(0, 1 - far) * .46).toFixed(3)})`;
      b.style.opacity = Math.max(.08, 1 - far * .34).toFixed(2);
    }
    const v = values[mod(c, n)];
    if(v === now) return;
    now = v;
    el.setAttribute("aria-valuenow", v);
    el.setAttribute("aria-valuetext", two(v));
    onChange(v);
  }
  const home = () => { const c = Math.round(at()), h = mid + mod(c, n); if(h !== c) el.scrollTop += (h - c) * ROW; };
  const by = k => el.scrollTo({top: (Math.round(at()) + k) * ROW, behavior: calm() ? "auto" : "smooth"});
  const to = v => { el.scrollTop = (mid + values.indexOf(v)) * ROW; paint(); };
  el.addEventListener("scroll", () => { frame = frame || requestAnimationFrame(paint); clearTimeout(rest); rest = setTimeout(home, 160); }, {passive: true});
  // A number above or below, tapped, comes to the middle.
  el.addEventListener("click", e => { const r = el.getBoundingClientRect(), k = Math.round((e.clientY - r.top - r.height / 2) / ROW); if(k) by(k); });
  let typed = "", late = 0;
  el.addEventListener("keydown", e => {
    const k = {ArrowUp: -1, ArrowDown: 1, PageUp: -3, PageDown: 3}[e.key];
    if(k){ e.preventDefault(); by(k); return; }
    if(!/^\d$/.test(e.key)) return;
    clearTimeout(late);
    late = setTimeout(() => { typed = ""; }, 900);
    typed = (typed + e.key).slice(-2);
    if(values.includes(+typed)) to(+typed);
  });
  to(value);
}

/**
 * @param {{value: string, points?: {at: number, name: string, when: string, exact?: boolean, color?: string}[], line?: string}} o
 *   value: "HH:MM"; points: what the day has, at its minute (`when`: its time in words;
 *   `exact`: a clock time, which another may take); line: the colour of the day's line
 * @returns {Promise<string|null>}
 */
export function askTime({value, points = [], line = "var(--accent)"}){
  return new Promise(resolve => {
    let [hh, mm] = value.split(":").map(Number), step = mm % 5 ? 1 : 5;
    const day = [...points].sort((a, b) => a.at - b.at);
    const from = Math.max(0, Math.min(6 * 60, ...day.map(p => p.at)) - 20), x = m => (Math.max(0, m - from) / (24 * 60 - from) * 100).toFixed(2) + "%";
    const d = document.createElement("dialog");
    d.className = "ask clock";
    d.setAttribute("aria-labelledby", "clock-title");
    d.innerHTML = `<div class="clock-top"><h2 id="clock-title">${esc(t("fTime"))}</h2><div class="seg" role="group" aria-label="${esc(t("timeStep"))}">${[5, 1].map(n => `<button type="button" data-step="${n}">${n} min</button>`).join("")}</div></div>
      <div class="wheels"><div class="wheel" data-wheel="hh"></div><i aria-hidden="true">:</i><div class="wheel" data-wheel="mm"></div></div>
      <div class="clock-day"><div class="clock-line" style="--c:${esc(line)}" aria-hidden="true">${day.map(p => `<b style="left:${x(p.at)};--p:${esc(p.color || line)}"></b>`).join("")}<em></em></div><p role="status"></p></div>
      <div class="ask-actions"><button type="button" class="btn" data-no>${esc(t("cancel"))}</button><button type="button" class="btn primary" data-yes></button></div>`;
    const $ = s => d.querySelector(s), short = p => p.name.length > 28 ? p.name.slice(0, 27).trimEnd() + "…" : p.name;
    const get = () => `${two(hh)}:${two(mm)}`;
    // Where the time falls, on the line and in words (TI4).
    function where(){
      const m = hh * 60 + mm, same = day.find(p => p.exact && p.at === m), before = day.filter(p => p.at <= m).pop(), after = day.find(p => p.at > m), say = $(".clock-day p");
      $(".clock-line em").style.left = x(m);
      say.classList.toggle("warn", !!same);
      say.textContent = same ? t("timeTaken", {s: short(same)})
        : before && after ? t("timeBetween", {a: short(before), at: before.when, b: short(after), bt: after.when})
        : before ? t("timeAfter", {s: short(before), when: before.when}) : after ? t("timeBefore", {s: short(after), when: after.when}) : "";
      $("[data-yes]").textContent = t("timeSet", {t: get()});
    }
    function minutes(n){
      step = n;
      if(n === 5) mm = Math.round(mm / 5) * 5 % 60;
      d.querySelectorAll("[data-step]").forEach(b => b.setAttribute("aria-pressed", String(+b.dataset.step === n)));
      const old = $('[data-wheel="mm"]'), el = old.cloneNode(false);   // a new wheel, without the listeners of before
      old.replaceWith(el);
      wheel(el, {values: Array.from({length: 60 / n}, (_, i) => i * n), value: mm, label: t("fMinute"), onChange: v => { mm = v; where(); }});
    }
    const done = v => { if(d.open) d.close(); d.remove(); resolve(v); };
    d.addEventListener("cancel", e => { e.preventDefault(); done(null); });
    d.addEventListener("click", e => {
      const s = e.target.closest("[data-step]");
      if(s) minutes(+s.dataset.step);
      else if(e.target === d || e.target.closest("[data-no]")) done(null);
      else if(e.target.closest("[data-yes]")) done(get());
    });
    document.body.appendChild(d);
    d.showModal();                             // shown first: a wheel turns only once it has a size
    wheel($('[data-wheel="hh"]'), {values: [...Array(24).keys()], value: hh, label: t("fHour"), onChange: v => { hh = v; where(); }});
    minutes(step);
    $('[data-wheel="hh"]').focus({preventScroll: true});
  });
}
