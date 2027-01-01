// A time of the day, asked in a small dialog of its own (design/README.md, TI1–TI8): two
// wheels that turn with the phone's own scrolling (its momentum, its snap), and under them
// the day as a bar, with the time moving among what the day already has: tapped or dragged,
// it changes at once. The browser's
// own time field is not used: on Android the system draws it, and its Set button falls off
// narrow screens.
//
//   const got = await askTime({value: "14:30", points: [{at: 780, name: "Lunch", when: "at 13:00", exact: true, color: "#c74b29"}]});
//
// Resolves with {time: "HH:MM"}, and with {taken: id} too when one of the lines was taken, or null when it is closed any
// other way (Cancel, Escape, back, a tap outside). It knows a time and some points on a line, nothing of trips.

import { esc } from "../context/util.js";
import { t } from "../context/i18n.js";
import { glideTo, ms, stopGlide } from "./motion.js";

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
  const by = k => glideTo(el, {top: (Math.round(at()) + k) * ROW}, ms("expand"));
  const to = v => { stopGlide(el); el.scrollTop = (mid + values.indexOf(v)) * ROW; paint(); };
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
  return to;
}

/**
 * @param {{value: string, title?: string, points?: {at: number, name: string, when: string, exact?: boolean, color?: string, mark?: string}[],
 *   dark?: number[][], tell?: (m: number, taken: {id: string, place: number}|null) => {text: string, when?: string, end?: string, mark?: string, color?: string, warn?: boolean,
 *     take?: {id: string, label: string}}[], taken?: string, yes?: {taken: string}, line?: string}} o
 *   value: "HH:MM"; title: whose time it is; points: what the day has, at its minute (`when`: its time in words; `exact`: a clock
 *   time, which another may take; `mark`: its number); dark: the minutes of the night, [from, to]; tell: what a minute means, in
 *   lines (without it, between which points it falls); a line with `take` can be tapped to be taken with the hour (`label`:
 *   what that means), tapped again to be left; it is given back to `tell`, with its place among the lines, whatever the hour becomes;
 *   taken: the id of one taken from the start; yes: the button's words with a line taken, {t} being the hour; line: the colour of the day's bar
 * @returns {Promise<{time: string, taken?: string}|null>}
 */
export function askTime({value, title = "", points = [], dark = [], tell = null, taken: first = "", yes = {}, line = "var(--accent)"}){
  return new Promise(resolve => {
    let [hh, mm] = value.split(":").map(Number), step = mm % 5 ? 1 : 5;
    const day = [...points].sort((a, b) => a.at - b.at);
    // The bar: from a little before the day begins (at the latest at seven) to midnight.
    const from = Math.floor(Math.max(0, Math.min(7 * 60, hh * 60 + mm, ...day.map(p => p.at)) - 20) / 60) * 60, span = 24 * 60 - from, x = m => (Math.max(0, m - from) / span * 100).toFixed(2) + "%";
    const d = document.createElement("dialog");
    d.className = "ask clock";
    d.setAttribute("aria-labelledby", "clock-title");
    d.innerHTML = `<div class="clock-top"><h2 id="clock-title">${esc(title || t("fTime"))}</h2><div class="seg" role="group" aria-label="${esc(t("timeStep"))}">${[5, 1].map(n => `<button type="button" data-step="${n}">${n} min</button>`).join("")}</div></div>
      <div class="wheels"><div class="wheel" data-wheel="hh"></div><i aria-hidden="true">:</i><div class="wheel" data-wheel="mm"></div></div>
      <div class="clock-day" style="--c:${esc(line)}"><div class="clock-bar" data-bar role="slider" tabindex="0" aria-label="${esc(t("timeBar"))}" aria-valuemin="${from}" aria-valuemax="1435"><div class="track">${dark.map(([a, b]) => [Math.max(a, from), b]).filter(([a, b]) => b > a).map(([a, b]) => `<s style="left:${x(a)};right:${(100 - parseFloat(x(b))).toFixed(2)}%"></s>`).join("")}${day.map(p => `<b style="left:${x(p.at)};--p:${esc(p.color || line)}"${p.mark ? "" : ' class="no"'}>${esc(p.mark || "")}</b>`).join("")}<em></em></div>` +
        `<div class="hours" aria-hidden="true">${Array.from({length: 9}, (_, k) => k * 3).filter(h => h * 60 >= from + 20 && h < 24).map(h => `<i style="left:${x(h * 60)}">${h}</i>`).join("")}</div></div><div class="clock-tell" role="status"></div></div>
      <div class="ask-actions"><button type="button" class="btn" data-no>${esc(t("cancel"))}</button><button type="button" class="btn primary" data-yes></button></div>`;
    const $ = s => d.querySelector(s), short = p => p.name.length > 28 ? p.name.slice(0, 27).trimEnd() + "…" : p.name;
    const get = () => `${two(hh)}:${two(mm)}`;
    // Without more to say: between which points, or that one is at this minute already.
    const between = m => {
      const same = day.find(p => p.exact && p.at === m), before = day.filter(p => p.at <= m).pop(), after = day.find(p => p.at > m);
      return [{warn: !!same, text: same ? t("timeTaken", {s: short(same)})
        : before && after ? t("timeBetween", {a: short(before), at: before.when, b: short(after), bt: after.when})
        : before ? t("timeAfter", {s: short(before), when: before.when}) : after ? t("timeBefore", {s: short(after), when: after.when}) : ""}];
    };
    // Where the time falls, on the bar and in words (TI4).
    let said = "", taken = first ? {id: first, place: 0} : null;
    function where(){
      const m = hh * 60 + mm, now = `${m} ${taken ? taken.id : ""}`;
      if(now === said) return;
      said = now;
      const lines = (tell || between)(m, taken), bar = $("[data-bar]"), had = document.activeElement && document.activeElement.dataset.take;
      $(".track em").style.left = x(m);
      bar.setAttribute("aria-valuenow", m);
      bar.setAttribute("aria-valuetext", [get(), ...lines.map(l => [l.text, l.when, l.end].filter(Boolean).join(", "))].join(". "));
      $(".clock-tell").innerHTML = lines.map(l => { const tag = l.take ? "button" : "p"; return `<${tag}${l.take ? ` type="button" data-take="${esc(l.take.id)}" aria-pressed="${!!taken && taken.id === l.take.id}"` : ""}${l.warn ? ' class="warn"' : tell ? ' class="near"' : ""}>${tell && !l.warn ? `<i style="--p:${esc(l.color || line)}"${l.mark ? "" : ' class="no"'}>${esc(l.mark || "")}</i>` : ""}<span>${esc(l.text)}</span>${l.when ? `<span class="w">${esc(l.when)}</span>` : ""}${l.end || l.take ? `<span class="e">${esc(l.end || "")}</span>` : ""}${l.take ? `<span class="t">${esc(l.take.label)}</span>` : ""}</${tag}>`; }).join("");
      if(had) $(`[data-take="${CSS.escape(had)}"]`)?.focus({preventScroll: true});
      $("[data-yes]").textContent = taken && yes.taken ? yes.taken.replace("{t}", get()) : t("timeSet", {t: get()});
    }
    // A line tapped is taken, at the hour there is; tapped again it is left.
    function take(row){
      const id = row.dataset.take;
      taken = taken && taken.id === id ? null : {id, place: [...d.querySelectorAll(".clock-tell .near")].indexOf(row)};
      where();
    }
    // From the bar: to five minutes, whatever the wheel's step; the wheels follow.
    let hours = null, mins = null;
    function go(m){
      m = Math.max(from, Math.min(24 * 60 - 5, Math.round(m / 5) * 5));
      hh = Math.floor(m / 60); mm = m % 60;
      hours(hh); mins(mm); where();
    }
    function minutes(n){
      step = n;
      if(n === 5) mm = Math.round(mm / 5) * 5 % 60;
      d.querySelectorAll("[data-step]").forEach(b => b.setAttribute("aria-pressed", String(+b.dataset.step === n)));
      const old = $('[data-wheel="mm"]'), el = old.cloneNode(false);   // a new wheel, without the listeners of before
      old.replaceWith(el);
      mins = wheel(el, {values: Array.from({length: 60 / n}, (_, i) => i * n), value: mm, label: t("fMinute"), onChange: v => { mm = v; where(); }});
    }
    const done = v => { if(d.open) d.close(); d.remove(); resolve(v); };
    d.addEventListener("cancel", e => { e.preventDefault(); done(null); });
    d.addEventListener("click", e => {
      const s = e.target.closest("[data-step]"), row = e.target.closest("[data-take]");
      if(s) minutes(+s.dataset.step);
      else if(row) take(row);
      else if(e.target === d || e.target.closest("[data-no]")) done(null);
      else if(e.target.closest("[data-yes]")) done({time: get(), ...(taken ? {taken: taken.id} : {})});
    });
    document.body.appendChild(d);
    d.showModal();                             // shown first: a wheel turns only once it has a size
    hours = wheel($('[data-wheel="hh"]'), {values: [...Array(24).keys()], value: hh, label: t("fHour"), onChange: v => { hh = v; where(); }});
    minutes(step);
    // The bar tapped, or a finger along it; its arrows, five minutes, or an hour with Page.
    const bar = $("[data-bar]"), at = e => { const r = bar.querySelector(".track").getBoundingClientRect(); go(from + (e.clientX - r.left) / r.width * span); };
    bar.addEventListener("pointerdown", e => { if(e.button > 0) return; try{ bar.setPointerCapture(e.pointerId); }catch(x){ /* gone already */ } bar.classList.add("held"); at(e); });
    bar.addEventListener("pointermove", e => { if(bar.classList.contains("held")) at(e); });
    for(const type of ["pointerup", "pointercancel"]) bar.addEventListener(type, () => bar.classList.remove("held"));
    bar.addEventListener("keydown", e => {
      const k = {ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5, PageDown: -60, PageUp: 60}[e.key];
      if(k){ e.preventDefault(); go(hh * 60 + mm + k); }
    });
    $('[data-wheel="hh"]').focus({preventScroll: true});
  });
}
