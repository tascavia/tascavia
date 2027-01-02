#!/usr/bin/env node
// Checks the app in a real browser, with the example trip: what the unit tests cannot see.
//   node tools/e2e.mjs
//
// Needs Chrome or Chromium on this computer (see tools/lib/browser.mjs).

import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { PHONE, withApp } from "./lib/browser.mjs";
import { anyTrip } from "./lib/any-trip.mjs";
import { prepare, historyText } from "../js/trip/trips.js";
import { commit as commitNow, relation, commonBase, commitMerge } from "../js/context/version.js";
import { mergeTrips } from "../js/trip/merge.js";
import { addStop, addAlternative, updateStop } from "../js/trip/edit.js";
import { placeOf } from "../js/trip/weather.js";
import { splitPrivate } from "../js/trip/private.js";
import { publishable } from "../js/trip/publish.js";
import { TERMS } from "../js/context/share-api.js";
import { LANGS } from "../js/context/i18n.js";
import { oldStopId } from "../js/trip/ids.js";
// What the app copied, whichever way it copies (js/ui/sheet.js copyText): a field selected
// and copied, or the Clipboard API.
const STUB_COPY = `window.__copied = null; navigator.clipboard.writeText = async t => { window.__copied = t; };
  document.execCommand = c => { if(c !== "copy") return false; window.__copied = document.activeElement.value; return true; };`;

// A stop of the example once loaded, by the id the file gives it: the id it becomes
// (js/trip/ids.js). Changes files below still name stops by those, as an outline from before.
const ID = (old, date = "2027-05-14") => oldStopId("demo-lisbon", date, old);
// The actions of an opened stop and of the day are in their ⋯ (SM7, SM9), as a person
// uses them: `__acts.stop(li, id)` opens the stop if it is closed, its ⋯, and picks the
// line `id`; `__acts.day(id)` the day's; `__acts.menu(li)` the lines of a menu (the day's
// with no li), then closes it. Put before the code that uses it, in the page.
// A version made elsewhere (another phone, a file), apart from what the phone here does before and after: in
// the same thousandth of a second neither is the later, and the id decides which one wins.
const apart = () => new Promise(r => setTimeout(r, 20));
const commit = async (...of) => { await apart(); const v = await commitNow(...of); await apart(); return v; };

const A = `if(!window.__acts) window.__acts = (() => {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const ids = () => [...document.querySelectorAll(".smenu [data-id]")].map(x => x.dataset.id);
  const pick = async id => { await wait(60); const b = document.querySelector('.smenu [data-id="' + id + '"]');
    if(!b) throw new Error("not in the menu: " + id + " (" + ids().join() + ")"); b.click(); await wait(150); };
  // The ⋯ found again at each try: the page may be drawn again under the tap (the weather
  // arriving, a sync), and a button gone does nothing.
  const openWith = async find => {
    for(let i = 0; i < 10; i++){ const b = find(); if(b) b.click(); for(let k = 0; k < 5; k++){ await wait(40); if(document.querySelector(".smenu")) return; } }
    throw new Error("no menu opened");
  };
  const openStop = async li => { li = typeof li === "string" ? document.querySelector(li) : li; const sid = li.dataset.sid;
    const now = () => sid ? document.querySelector('li.stop[data-sid="' + sid + '"]') : li;
    if(!li.querySelector("[data-stop-more]")){ li.querySelector(".tap").click(); await wait(250); }
    await openWith(() => now() && now().querySelector("[data-stop-more]")); };
  const openDay = () => openWith(() => document.querySelector("[data-day-more]"));
  return {
    sid: id => document.querySelector('li.stop[data-sid="' + id + '"]'),
    openStop, openDay,
    stop: async (li, id) => { await openStop(li); await pick(id); },
    day: async id => { await openDay(); await pick(id); },
    menu: async li => { if(li) await openStop(li); else await openDay();
      const ls = [...document.querySelectorAll(".smenu [role=menuitem] .l")];
      const out = {ids: ids(), labels: ls.map(x => x.textContent), oneLine: ls.every(x => x.getBoundingClientRect().height < parseFloat(getComputedStyle(x).fontSize) * 1.9)};
      document.dispatchEvent(new KeyboardEvent("keydown", {key: "Escape", bubbles: true})); await wait(60); return out; }
  };
})();`;
// A stop of a day of a trip, by its id or its title.
const placedIn = (trip, date, which) => trip.days.find(d => d.date === date).stops.find(s => s.id === which || s.title === which);
// The stop with this title, as code in the page.
const liOf = title => `[...document.querySelectorAll(".stop")].find(li => li.querySelector(".tt").textContent === ${JSON.stringify(title)})`;

// R6, SH2: a sheet is open on the first frame after the tap, within 100 ms; what comes
// from far arrives inside it afterwards. `tap`: the tap, as code run in the page.
async function atOnce(run, tap, what){
  const ms = await run(`const t0 = performance.now(); ${tap}; await new Promise(r => requestAnimationFrame(r)); return document.querySelector("dialog.sheet[open]") ? Math.round(performance.now() - t0) : -1;`);
  assert.ok(ms >= 0 && ms <= 100, `${what}: ${ms < 0 ? "no sheet on the first frame" : `open in ${ms} ms`}, at most 100 (R6)`);
}

// A trip's actions are in its sheet (TR3): ⋯ on its card opens it at once; `act` is a
// row of it, as code in the page.
// `id` null: the open trip's.
// A trip's sheet, opened afresh: one left open (it comes back when a sheet opened from it is
// dismissed, SH7) is closed first.
const tripSheet = id => `(document.querySelectorAll("dialog.tripmenu[open]").forEach(d => d.close()), document.querySelector('${id ? `[data-act="trip-menu"][data-id="${id}"]` : `.active-trip [data-act="trip-menu"]`}').click(), document.querySelector("dialog.tripmenu[open]"))`;
const inSheet = (id, act) => `${tripSheet(id)}.querySelector('[data-act="${act}"]')`;
// Save the file's question: the boxes whose label starts with one of `ticks` ticked, then Save.
const saveAnswer = (...ticks) => `document.querySelectorAll("dialog.ask .ask-check").forEach(l => { l.querySelector("input").checked = ${JSON.stringify(ticks)}.some(x => l.textContent.startsWith(x)); });
  document.querySelector('dialog.ask [data-answer="save"]').click(); await new Promise(r => setTimeout(r, 600));`;
// What a trip's sheet says (`sel`'s text, null without it), the sheet closed again.
// Signing out asks first (YO7): the row, then yes.
const LEAVE = `document.querySelector("#app [data-me='signout']").click(); await new Promise(r => setTimeout(r, 50)); document.querySelector('dialog.ask[open] [data-answer="yes"]').click();`;
const sheetSays = (id, sel) => `const d = ${tripSheet(id)}, e = d.querySelector('${sel}'), v = e ? e.textContent : null; d.close(); return v;`;

// A trip's file is in: its name is the page's title before all is done; the message comes last, the page on its day. Going elsewhere in between, one is taken back.
const taken = name => `document.title.includes(${JSON.stringify(name)}) && document.querySelector("#toast .msg")?.textContent.includes(${JSON.stringify(name)})`;

let passed = 0;
async function step(name, fn){
  try{
    await fn();
    passed++;
    console.log("  ✔ " + name);
  }catch(e){
    console.error("  ✖ " + name + "\n    " + String(e.message).split("\n").join("\n    "));
    throw e;
  }
}

await withApp(async ({run, until, reload, blocked, page, newerApp, touch, unreachable}) => {
  const count = sel => run(`return document.querySelectorAll(${JSON.stringify(sel)}).length;`);
  const text = sel => run(`const e = document.querySelector(${JSON.stringify(sel)}); return e ? e.textContent : null;`);
  // What is done (in the day's row) and skipped (under the stops), without the day's cost.
  const progress = () => run(`const q = (document.querySelector(".progress") || document.createElement("p")).cloneNode(true); const c = q.querySelector(".daycost"); if(c) c.remove(); return [document.querySelector(".dayrow .dr-done .sr").textContent, q.textContent.replace(/^The day's cost( · )?/, "")].filter(Boolean).join(" · ");`);
  const click = (sel, i = 0) => run(`document.querySelectorAll(${JSON.stringify(sel)})[${i}].click(); await new Promise(r => setTimeout(r, 60));`);
  // A stop's or the day's ⋯ (SM7, SM9): `li` code in the page, or a CSS selector.
  const at = li => li.startsWith("[...") || li.startsWith("document.") ? li : JSON.stringify(li);
  const stopAct = (li, id) => run(`${A} await __acts.stop(${at(li)}, ${JSON.stringify(id)});`);
  const dayAct = id => run(`${A} await __acts.day(${JSON.stringify(id)});`);
  const menuOf = li => run(`${A} return await __acts.menu(${li ? at(li) : "null"});`);
  // The map to a size (TM3, TM10: 0 closed, 1–3): the day's row tapped to open or close it,
  // its arrows between sizes; and the phone without a connection (the sketch, M6).
  const mapTo = n => run(`for(let k = 0; k < 5; k++){ const g = document.querySelector("[data-map]"); if(!g || +g.dataset.size === ${n}) break; if(${n} === 0 || +g.dataset.size === 0) g.click(); else g.dispatchEvent(new KeyboardEvent("keydown", {key: +g.dataset.size < ${n} ? "ArrowDown" : "ArrowUp", bubbles: true})); await new Promise(r => setTimeout(r, 650)); } await new Promise(r => setTimeout(r, 80));`);
  const mapOn = () => mapTo(2);
  const offline = on => run(`window.dispatchEvent(new Event(${on ? '"offline"' : '"online"'})); await new Promise(r => setTimeout(r, 150));`);

  // The app makes its motions light where few frames are drawn, and a busy computer draws few: a step about full motions gives it the frames of a phone
  // that draws 60 a second (33 ms: one that draws 30), whatever this one does.
  const framesOf = gap => run(gap ? `const real = window.__raf ||= window.requestAnimationFrame.bind(window); let was = 0, now = performance.now(); window.requestAnimationFrame = f => real(at => { if(at !== was){ was = at; now += ${gap}; } f(now); });`
    : `if(window.__raf) window.requestAnimationFrame = window.__raf;`);

  await step("the small menu (SM1–SM6, the gallery): by what opened it, at most 232 px, inside the screen, above near the bottom, its name in two lines at most; Escape, a tap outside, a scroll close it, a line picked answers", async () => {
    await run(`location.href = "/tools/gallery/";`);
    await until("the gallery", `window.gallery`);
    for(const name of ["short", "long", "italian", "bottom"]){
      const out = await run(`gallery.menu("${name}"); await new Promise(r => requestAnimationFrame(r));
        await Promise.all(document.querySelector(".smenu").getAnimations().map(x => x.finished));
        const m = document.querySelector(".smenu"), a = document.querySelector('[data-demo="${name}"]'), r = m.getBoundingClientRect(), ar = a.getBoundingClientRect(), cur = m.querySelector(".cur");
        const lh = parseFloat(getComputedStyle(cur).lineHeight), oneLine = [...m.querySelectorAll(".l")].every(l => l.getBoundingClientRect().height < parseFloat(getComputedStyle(l).fontSize) * 1.9);
        const o = {w: Math.round(r.width), inside: r.left >= 8 && r.right <= innerWidth - 8 && r.top >= 8 && r.bottom <= innerHeight - 8, below: r.top >= ar.bottom, above: r.bottom <= ar.top,
          titleLines: Math.round((cur.getBoundingClientRect().height - parseFloat(getComputedStyle(cur).paddingTop)) / lh), oneLine, expanded: a.getAttribute("aria-expanded"), focus: document.activeElement === m.querySelector("[role=menuitem]")};
        document.dispatchEvent(new KeyboardEvent("keydown", {key: "Escape", bubbles: true})); await new Promise(r => setTimeout(r, 50));
        o.closed = !document.querySelector(".smenu") && a.getAttribute("aria-expanded") === "false" && document.activeElement === a && gallery.picked.at(-1) === null;
        return o;`);
      assert.ok(out.w >= 160 && out.w <= 232, `${name}: ${out.w} px wide`);
      assert.deepEqual([out.inside, name === "bottom" ? out.above : out.below, out.titleLines <= 2, out.oneLine, out.expanded, out.focus, out.closed], [true, true, true, true, "true", true, true], `${name}: ${JSON.stringify(out)}`);
    }
    assert.deepEqual(await run(`const out = [];
      gallery.menu("short"); await new Promise(r => requestAnimationFrame(r)); document.querySelectorAll('.smenu [role=menuitem]')[1].click(); await new Promise(r => setTimeout(r, 50)); out.push(gallery.picked.at(-1));
      gallery.menu("short"); await new Promise(r => requestAnimationFrame(r)); document.body.dispatchEvent(new PointerEvent("pointerdown", {bubbles: true})); await new Promise(r => setTimeout(r, 50)); out.push(gallery.picked.at(-1), !!document.querySelector(".smenu"));
      gallery.menu("short"); await new Promise(r => requestAnimationFrame(r)); document.dispatchEvent(new Event("scroll")); await new Promise(r => setTimeout(r, 50)); out.push(!!document.querySelector(".smenu"));
      return out;`), ["group", null, false, false], "picked, a tap outside, a scroll");
    // The tap that closes it does only that (SM5): on what opened it, it does not open again;
    // on another button, it does not press it (here: another menu would open).
    assert.deepEqual(await run(`const tap = el => { el.dispatchEvent(new PointerEvent("pointerdown", {bubbles: true})); el.dispatchEvent(new PointerEvent("pointerup", {bubbles: true})); el.click(); };
      const out = [];
      gallery.menu("short"); await new Promise(r => requestAnimationFrame(r)); tap(document.querySelector('[data-demo="short"]')); await new Promise(r => setTimeout(r, 80)); out.push(!!document.querySelector(".smenu"));
      gallery.menu("short"); await new Promise(r => requestAnimationFrame(r)); tap(document.querySelector('[data-demo="long"]')); await new Promise(r => setTimeout(r, 80)); out.push(!!document.querySelector(".smenu"));
      tap(document.querySelector('[data-demo="long"]')); await new Promise(r => setTimeout(r, 80)); out.push(!!document.querySelector(".smenu"));
      document.dispatchEvent(new KeyboardEvent("keydown", {key: "Escape", bubbles: true})); await new Promise(r => setTimeout(r, 50));
      return out;`), [false, false, true], "closed by a tap on what opened it, or on another button, without pressing it; the next tap works");
    // A stop's whole menu, what takes away last (SM4): on a small phone, opened anywhere, whole on the screen, its last line under
    // a finger; on one lying down it scrolls.
    for(const [height, at] of [[568, 60], [568, 284], [568, 500], [320, 160]]){
      await page("Emulation.setDeviceMetricsOverride", {...PHONE, width: 320, height});
      const full = await run(`const a = document.querySelector('[data-demo="stop"]'); Object.assign(a.style, {position: "fixed", right: "16px", top: "${at}px"}); gallery.menu("stop"); await new Promise(r => requestAnimationFrame(r));
        const m = document.querySelector(".smenu"); await Promise.all(m.getAnimations().map(x => x.finished)); const last = m.querySelector("[role=menuitem]:last-of-type"), r = m.getBoundingClientRect(); last.scrollIntoView({block: "nearest"});
        const l = last.getBoundingClientRect(), hit = document.elementFromPoint((l.left + l.right) / 2, (l.top + l.bottom) / 2), out = {inside: r.top >= 8 && r.bottom <= innerHeight - 8, last: !!hit && last.contains(hit), danger: last.className, scrolls: m.scrollHeight > m.clientHeight + 1};
        document.dispatchEvent(new KeyboardEvent("keydown", {key: "Escape", bubbles: true})); a.removeAttribute("style"); return out;`);
      assert.deepEqual(full, {inside: true, last: true, danger: "danger", scrolls: height === 320}, `a screen ${height} high, opened at ${at}`);
    }
    await page("Emulation.setDeviceMetricsOverride", PHONE);
    // Cards and ticks (TK1–TK4, CD1–CD3): the circles in one column, 24 px, whatever they show;
    // ✓✓ drawn inside its circle; the ⋯ under its tick, their touch areas (44) apart.
    const cards = await run(`const ts = [...document.querySelectorAll("#cards .tick")], r = e => e.getBoundingClientRect();
      const mid = e => Math.round((r(e).left + r(e).right) / 2), two = document.querySelector("#cards .tick.two"), svg = two.querySelector("svg");
      const dots = document.querySelector("#cards .more-at"), tick = dots.closest(".tcol").querySelector(".tick");
      return {mids: [...new Set(ts.map(mid))].length, sizes: [...new Set(ts.map(e => Math.round(r(e).width) + "x" + Math.round(r(e).height)))],
        inside: r(svg).left >= r(two).left && r(svg).right <= r(two).right && r(svg).top >= r(two).top && r(svg).bottom <= r(two).bottom,
        touch: ts.every(e => parseFloat(getComputedStyle(e, "::after").height) >= 44), dots: mid(dots) === mid(tick), apart: (r(dots).top + r(dots).bottom) / 2 - (r(tick).top + r(tick).bottom) / 2 >= 44};`);
    assert.deepEqual(cards, {mids: 1, sizes: ["24x24"], inside: true, touch: true, dots: true, apart: true}, JSON.stringify(cards));
  });

  await step("a time asked (TI1–TI5, the gallery): inside the screen; its wheels turn under a finger, rest on a number, go round for ever; a number tapped, minutes by one; Escape and a tap outside answer nothing", async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const open = async v => { await run(`gallery.clock("${v}");`); await until("the clock", `document.querySelector("dialog.clock[open]")`); await wait(300); };
    const now = () => run(`return document.querySelector("dialog.clock [data-yes]").textContent.slice(4);`);
    const box = sel => run(`const r = document.querySelector(${JSON.stringify("dialog.clock " + sel)}).getBoundingClientRect(); return {x: r.left + r.width / 2, y: r.top + r.height / 2};`);
    // A finger: down, its moves, up while it still moves (the browser gives the momentum).
    const swipe = async (p, dy, ms) => {
      const n = Math.max(4, Math.round(ms / 16)), at = y => [{x: p.x, y}];
      await page("Input.dispatchTouchEvent", {type: "touchStart", touchPoints: at(p.y)});
      for(let i = 1; i <= n; i++){ await page("Input.dispatchTouchEvent", {type: "touchMove", touchPoints: at(p.y + dy * i / n)}); await wait(ms / n); }
      await page("Input.dispatchTouchEvent", {type: "touchEnd", touchPoints: []});
    };
    const still = async () => { let was = null; for(let i = 0; i < 60; i++){ const y = await run(`return [...document.querySelectorAll("dialog.clock .wheel")].map(w => w.scrollTop).join();`); if(y === was) break; was = y; await wait(250); } };
    await page("Emulation.setTouchEmulationEnabled", {enabled: true, maxTouchPoints: 1});
    await open("14:30");
    const look = await run(`const d = document.querySelector("dialog.clock"), r = d.getBoundingClientRect(), w = d.querySelector(".wheel");
      return {inside: r.left >= 8 && r.right <= innerWidth - 8 && r.bottom <= innerHeight - 8, low: r.bottom > innerHeight * .8, all: d.scrollHeight <= d.clientHeight, five: w.clientHeight / 44, name: w.getAttribute("role") + " " + w.getAttribute("aria-label") + " " + w.getAttribute("aria-valuetext"),
        buttons: [...d.querySelectorAll(".ask-actions button")].map(b => b.textContent + (b.getBoundingClientRect().height >= 40)), step: d.querySelector('[aria-pressed="true"]').textContent, says: d.querySelector(".clock-tell p").textContent, points: d.querySelectorAll(".clock-bar b").length};`);
    assert.deepEqual(look, {inside: true, low: true, all: true, five: 5, name: "spinbutton Hour 14", buttons: ["Canceltrue", "Set 14:30true"], step: "5 min", says: "Between Tasca Exemplo, with a name… at 13:00 and Miradouro Exemplo in the evening", points: 3});
    const hh = await box('[data-wheel="hh"]'), mm = await box('[data-wheel="mm"]');
    await swipe(hh, -110, 500); await still();
    const slow = await now(), rests = () => run(`return [...document.querySelectorAll("dialog.clock .wheel")].map(w => w.scrollTop % 44);`);
    assert.ok(+slow.slice(0, 2) > 14 && slow.endsWith(":30"), "the hours went on, the minutes stayed: " + slow);
    assert.deepEqual(await rests(), [0, 0], "at rest on a number");
    // Round and round, both ways: always a number, back to the middle of the list.
    for(let i = 0; i < 4; i++) await swipe(hh, -150, 40);
    for(let i = 0; i < 4; i++) await swipe(mm, 150, 40);
    await still(); await wait(300);
    assert.deepEqual(await rests(), [0, 0]);
    assert.match(await now(), /^([01]\d|2[0-3]):[0-5][05]$/);
    assert.ok(await run(`return [...document.querySelectorAll("dialog.clock .wheel")].every(w => Math.abs(w.scrollTop / 44 - w.children.length / 2) <= 24);`), "back in the middle: there is always more, above and below");
    await run(`document.querySelector('dialog.clock [data-wheel="hh"]').focus();`);
    for(const k of "09") await page("Input.dispatchKeyEvent", {type: "keyDown", key: k, text: k});
    await still();
    await page("Input.dispatchTouchEvent", {type: "touchStart", touchPoints: [{x: hh.x, y: hh.y + 44}]}); await page("Input.dispatchTouchEvent", {type: "touchEnd", touchPoints: []}); await still();
    assert.equal((await now()).slice(0, 2), "10", "the number below, tapped");
    assert.deepEqual(await rests(), [0, 0], "in the middle, to the pixel");
    await page("Input.dispatchKeyEvent", {type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27}); await wait(100);
    assert.deepEqual(await run(`return [!!document.querySelector("dialog.clock"), gallery.picked.at(-1)];`), [false, null], "Escape: nothing");
    // A time to the minute opens by one; by five again, the nearest.
    await open("10:47");
    assert.deepEqual([await now(), await run(`return document.querySelector('dialog.clock .seg [aria-pressed="true"]').textContent;`)], ["10:47", "1 min"]);
    await touch('dialog.clock [data-step="5"]'); await still();
    assert.equal(await now(), "10:45");
    await touch("dialog.clock [data-yes]"); await wait(100);
    assert.equal(await run(`return gallery.picked.at(-1);`), "10:45");
    await open("10:00");
    assert.equal(await run(`const p = document.querySelector("dialog.clock .clock-tell p"); return p.textContent + p.classList.contains("warn");`), "Museu Exemplo is at this time tootrue");
    await run(`const d = document.querySelector("dialog.clock"); d.dispatchEvent(new MouseEvent("click", {bubbles: true}));`); await wait(100);
    assert.deepEqual(await run(`return [!!document.querySelector("dialog.clock"), gallery.picked.at(-1)];`), [false, null], "a tap outside: nothing");
    await page("Emulation.setTouchEmulationEnabled", {enabled: false});
    await run(`location.href = "/";`);
    await until("the welcome screen", `document.querySelector('[data-act="demo"]')`);
  });

  await step("draw (the UI framework): only what differs changes; the same elements kept, keyed ones moved, a field typed in left alone, another's inside untouched", async () => {
    assert.deepEqual(await run(`const {draw} = await import("./js/ui/draw.js"), box = document.createElement("div"); document.body.append(box);
      const out = {};
      draw(box, '<p class="a" title="x">one</p><ul><li data-key="k1">1</li><li data-key="k2">2</li><li data-key="k3">3</li></ul><input id="f" value="v"><input type="checkbox" id="c"><div data-own>theirs</div>');
      const p = box.querySelector("p"), lis = [...box.querySelectorAll("li")], f = box.querySelector("#f"), c = box.querySelector("#c"), own = box.querySelector("[data-own]");
      own.innerHTML = "<canvas></canvas>";
      f.focus(); f.value = "typing";
      draw(box, '<p class="b">two</p><ul><li data-key="k3">3</li><li data-key="k1">one</li></ul><input id="f" value="w"><input type="checkbox" id="c" checked><div data-own>theirs</div>');
      out.sameP = box.querySelector("p") === p; out.p = [p.className, p.textContent, p.hasAttribute("title")];
      const now = [...box.querySelectorAll("li")]; out.moved = now[0] === lis[2] && now[1] === lis[0]; out.removed = !box.contains(lis[1]); out.li = now.map(x => x.textContent);
      out.typed = f.value; out.ticked = c.checked; out.own = own.innerHTML;
      f.blur(); draw(box, '<p class="b">two</p><ul></ul><input id="f" value="w"><input type="checkbox" id="c"><div data-own></div>');
      out.after = [f.value, c.checked, box.querySelectorAll("li").length];
      // A field with the focus moved by a redraw (keyed, before another): the focus and its caret stay.
      draw(box, '<input data-key="a" id="ka"><input data-key="b" id="kb">');
      const kb = box.querySelector("#kb"); kb.focus(); kb.value = "abcdef"; kb.setSelectionRange(2, 4);
      draw(box, '<input data-key="b" id="kb"><input data-key="a" id="ka">');
      out.focusKept = [document.activeElement === kb, kb.selectionStart, kb.selectionEnd, box.firstElementChild === kb];
      box.remove(); return out;`),
      {sameP: true, p: ["b", "two", false], moved: true, removed: true, li: ["3", "one"], typed: "typing", ticked: true, own: "<canvas></canvas>", focusKept: [true, 2, 4, true], after: ["w", false, 0]});
  });

  await step("welcome: your AI as the main action, the headline on one line; the example trip opens on its first day", async () => {
    assert.deepEqual(await run(`const h = document.querySelector(".welcome .say h1"); return [h.textContent, h.scrollWidth <= h.clientWidth, document.querySelector(".welcome .big").dataset.act, [...document.querySelectorAll(".welcome .already .tbtn")].map(b => b.textContent)];`),
      ["Your AI is your travel agent.", true, "assistant", ["See an example", "Load a file", "Paste trip"]]);
    await click('[data-act="demo"]');
    await until("the stops", `document.querySelectorAll(".stop").length === 6`);
    assert.equal(await run(`return document.documentElement.lang;`), "en");
    // The days as a calendar (TM10): the calendar's day, no month on a trip in one; the hours
    // of light in the day's row.
    assert.deepEqual(await run(`return [[...document.querySelectorAll(".dchip:not(.info) .n")].map(n => n.textContent), [...document.querySelectorAll("#days .mo")].map(m => m.textContent)];`), [["14", "15", "16", "17"], []]);
    assert.match(await text(".dayrow .dr-t"), /^\d\d:\d\d–2\d:\d\d$/);
  });

  await step("the bar of days gets an edge once the page scrolls under it", async () => {
    assert.equal(await run(`return document.querySelector(".strip").classList.contains("scrolled");`), false);
    await run(`window.scrollTo(0, 300); await new Promise(r => setTimeout(r, 200));`);
    assert.equal(await run(`return document.querySelector(".strip").classList.contains("scrolled");`), true);
    await run(`window.scrollTo(0, 0); await new Promise(r => setTimeout(r, 200));`);
    // The map's row right under the bar, never a hair below it: an iPhone draws it, and the page was seen going by.
    const [under, tall] = await run(`scrollTo(0, 150); await new Promise(r => setTimeout(r, 300)); const b = document.querySelector(".strip").getBoundingClientRect(), t = document.querySelector(".dayrow").getBoundingClientRect().top; scrollTo(0, 0); return [b.bottom - t, b.height];`);
    assert.ok(tall % 1 > .5, `a bar not of whole pixels, or this says nothing: ${tall}`);
    assert.ok(under >= 0 && under < 1, `the map's row ${-under} under the bar of days`);
  });

  await step("a closed stop shows its time, name, one line of description and its circle; nothing else to tap (R1, R13)", async () => {
    assert.equal(await count(".desc.clamp"), await count(".desc"));
    assert.equal(await run(`return [...document.querySelectorAll(".stop .tick")].every(e => e.offsetParent !== null);`), true);
    assert.equal(await count(".stop [data-stop-more], .stop .maplink"), 0, "going and changing are in the opened stop");
    assert.equal(await count(".stop [data-more]"), 0, "no ⋯ on a stop");
    assert.equal(await run(`return [...document.querySelectorAll(".stop .tt .tap")].every(b => b.getBoundingClientRect().height < 46);`), true, "a name takes two lines at most");
  });

  await step("a tap on a stop opens it in place: signals, description, then Go and Change, never mixed (R2)", async () => {
    const all = await count(".desc");
    await click("[data-open]", 0);
    assert.equal(await run(`return document.querySelector("[data-open]").getAttribute("aria-expanded");`), "true");
    assert.equal(await run(`const b = document.querySelector("[data-open]"); return !!document.getElementById(b.getAttribute("aria-controls"));`), true, "the name controls what it opens");
    assert.deepEqual(await run(`return [...document.querySelector(".stop.open .go").children].map(a => a.textContent);`), ["Google Maps ↗", "Directions ↗"]);
    // Changing it: its ⋯ under the circle, in the circle's column (SM7).
    assert.equal(await run(`const li = document.querySelector(".stop.open"), a = li.querySelector(".tick").getBoundingClientRect(), b = li.querySelector("[data-stop-more]").getBoundingClientRect();
      return Math.abs((a.left + a.right) / 2 - (b.left + b.right) / 2) < 1 && b.top >= a.bottom;`), true, "the ⋯ under the circle");
    // No title in it, nor in the day's: the name is beside the ⋯ (SM3); a screen reader hears it.
    assert.deepEqual(await run(`${A} const out = []; for(const open of [() => __acts.openStop(document.querySelector(".stop.open")), () => __acts.openDay()]){ await open(); const m = document.querySelector(".smenu"); out.push([m.querySelectorAll(".cur").length, m.firstElementChild.getAttribute("role"), m.getAttribute("aria-label")]); document.dispatchEvent(new KeyboardEvent("keydown", {key: "Escape", bubbles: true})); await new Promise(r => setTimeout(r, 100)); } return out;`),
      [[0, "menuitem", `What to do with ${await text(".stop.open .tt")}`], [0, "menuitem", "Day actions"]]);
    assert.deepEqual((await menuOf(".stop.open")).labels, ["Show on the map", "Edit", "Skip", "Add an alternative", "Copy to…", "About this stop", "Delete stop"]);
    assert.equal(await count(".desc.clamp"), all - 1);
    // A tap anywhere on the card closes it again, as on its name.
    await run(`document.querySelector(".stop.open .when").click();`);
    await until("folded and closed (TM6)", `document.querySelectorAll(".stop.open").length === 0`, 2000);
    // Not on a link: it leaves for the map, the card stays as it is.
    assert.equal(await count(".desc.clamp"), all);
  });

  await step("Open all opens every stop and folds them again; from here on they stay open", async () => {
    await dayAct("expand");
    assert.equal(await count(".desc.clamp"), 0);
    assert.equal(await run(`return document.querySelector("[data-day-more]").dataset.all;`), "1");
    assert.ok((await menuOf()).labels.includes("Descriptions short"), "the day's menu says the way back");
    await dayAct("expand");
    assert.equal(await count(".desc.clamp"), await count(".desc"));
    // The steps below use Edit and Skip on every stop.
    await dayAct("expand");
  });

  await step("the day is accessible: every control named, states said, targets of 44 points, headings in order, no id twice (A1–A5)", async () => {
    const problems = await run(`
      const out = [];
      const scope = [...document.querySelectorAll("#app, .strip")];
      const controls = scope.flatMap(r => [...r.querySelectorAll("button, a[href], [role=button], [role=radio], input, select, textarea")]).filter(e => e.offsetParent !== null);
      const named = e => (e.getAttribute("aria-label") || e.textContent || e.title || (e.labels && e.labels[0] && e.labels[0].textContent) || "").trim();
      for(const e of controls){
        if(!named(e)) out.push("no name: " + e.outerHTML.slice(0, 80));
        for(const a of ["aria-expanded", "aria-pressed", "aria-checked"]) if(e.hasAttribute(a) && !["true", "false"].includes(e.getAttribute(a))) out.push(a + " " + e.getAttribute(a));
        const c = e.getAttribute("aria-controls");
        if(c && !document.getElementById(c)) out.push("aria-controls to nothing: " + c);
        // The name of a stop is a button, the card around it the target; links in text are text.
        if(e.closest(".tt") || e.closest(".desc, .local")) continue;
        const r = e.getBoundingClientRect(), after = getComputedStyle(e, "::after");
        const w = Math.max(r.width, parseFloat(after.width) || 0), h = Math.max(r.height, parseFloat(after.height) || 0);
        if(h < 44 - 0.5 || w < 24) out.push("small: " + Math.round(w) + "×" + Math.round(h) + " " + e.outerHTML.slice(0, 70));
      }
      const ids = [...document.querySelectorAll("[id]")].map(e => e.id);
      for(const id of new Set(ids.filter((x, i) => ids.indexOf(x) !== i))) out.push("id twice: " + id);
      // Nothing wider than the screen (Safari once pushed every card past the edge).
      if(document.documentElement.scrollWidth > innerWidth + 1) out.push("wider than the screen: " + document.documentElement.scrollWidth);
      for(const el of document.querySelectorAll("#app .stop, #app .dayline, #app .group")) if(el.getBoundingClientRect().right > innerWidth + 1) out.push("past the right edge: " + el.className);
      const levels = [...document.querySelectorAll("#app h1, #app h2, #app h3")].map(h => +h.tagName[1]);
      levels.forEach((l, i) => { if(i && l > levels[i - 1] + 1) out.push("heading skips a level: h" + levels[i - 1] + " → h" + l); });
      return out;`);
    assert.deepEqual(problems, []);
  });

  await step("search in the bar: the field for the title, ✕ for the lens, results fixed under the bar; ✕ or you close it; a tap goes to the stop (S1–S6)", async () => {
    const type = q => run(`const q = document.getElementById("search-q"); q.value = ${JSON.stringify(q)}; q.dispatchEvent(new Event("input"));`);
    const box = `JSON.stringify(document.querySelector(".search-panel").getBoundingClientRect())`;
    await click("#search-btn");
    await until("the field, ready to type", `document.activeElement && document.activeElement.id === "search-q" && document.querySelector(".strip.searching")`);
    assert.equal(await run(`return getComputedStyle(document.querySelector(".triptitle")).display;`), "none", "in the title's place");
    assert.equal(await run(`return document.getElementById("search-btn").getAttribute("aria-label");`), "Close the search");
    assert.equal(await run(`return getComputedStyle(document.getElementById("me-btn")).display !== "none";`), true, "you stay");
    assert.ok(await run(`return Math.abs(document.querySelector(".search-panel").getBoundingClientRect().top - document.querySelector(".strip").getBoundingClientRect().bottom) < 1;`), "right under the bar");
    const before = await run(`return ${box};`);
    await type("sao jorge");
    assert.equal(await text(".search-panel .search-n"), "1 found");
    assert.equal(await text(".search-panel .res b mark"), "São");
    // Every word found is marked, and a mark keeps its word whole (no room of its own).
    assert.deepEqual(await run(`return [...document.querySelectorAll(".search-panel .res b mark")].map(m => m.textContent);`), ["São", "Jorge"]);
    assert.equal(await run(`return getComputedStyle(document.querySelector(".search-panel mark")).paddingLeft;`), "0px");
    await type("a");
    assert.equal(await run(`return ${box};`), before, "the panel does not move nor change size as one types");
    await type("zzzz");
    assert.equal(await text(".search-panel .search-n"), "Nothing for “zzzz”");
    // ✕ closes it: the title back, the focus on the lens.
    await click("#search-btn");
    assert.equal(await count(".search-panel, #search-q"), 0);
    assert.equal(await run(`return getComputedStyle(document.querySelector(".triptitle")).display !== "none" && document.activeElement.id === "search-btn";`), true);
    // A result: the day, the stop open, in view, focused.
    await click("#search-btn");
    await type("sao jorge");
    await click(".search-panel .res");
    await until("the stop", `document.activeElement && document.activeElement.matches("[data-open]") && document.activeElement.textContent.includes("São Jorge")`);
    assert.equal(await count(".search-panel"), 0, "closed on the way");
    assert.equal(await run(`return document.activeElement.getAttribute("aria-expanded");`), "true", "opened");
    // On another day, with Enter.
    await click("#search-btn");
    await type("jeronimos");
    assert.match(await text(".search-panel .res small"), /^Sat 15/);
    await run(`document.getElementById("search-q").dispatchEvent(new KeyboardEvent("keydown", {key: "Enter"}));`);
    await until("day 2, the stop", `location.hash === "#day-2" && document.activeElement && document.activeElement.textContent.includes("Jerónimos")`);
    assert.ok(await run(`const r = document.activeElement.getBoundingClientRect(); return r.top > document.querySelector(".strip").getBoundingClientRect().bottom - 1 && r.bottom < innerHeight;`), "in view, under the bar");
    // The circle of you closes it too, on its way to You.
    await click("#search-btn");
    await run(`document.getElementById("me-btn").click(); await new Promise(r => setTimeout(r, 200));`);
    assert.equal(await count(".search-panel"), 0);
    await run(`location.hash = "#day-1";`);
    await until("day 1", `document.querySelectorAll(".stop").length === 6`);
  });

  await step("a stop can be skipped and restored", async () => {
    await stopAct(`document.querySelectorAll(".stop")[2]`, "skip");
    assert.equal(await count(".stop.skipped"), 1);
    assert.ok((await menuOf(".stop.skipped")).labels.includes("Restore"));
    assert.equal(await progress(), "0/6 done · 1 skipped");
    await stopAct(".stop.skipped", "unskip");
    assert.equal(await count(".stop.skipped"), 0);
    await stopAct(`document.querySelectorAll(".stop")[2]`, "skip");
  });

  await step("done and skipped are separate, and done wins", async () => {
    // Ticked: the circle pops with a ring going out of it (TM7).
    assert.equal(await run(`document.querySelectorAll("[data-tick]")[0].click(); return document.querySelectorAll(".tick.ring").length;`), 1);
    await new Promise(r => setTimeout(r, 350));
    assert.equal(await count(".tick.ring"), 0);
    assert.equal(await progress(), "1/6 done · 1 skipped");
    assert.equal((await menuOf(".stop.done")).ids.includes("skip"), false, "a stop done is not skipped");
    await click(".stop.skipped [data-tick]");
    assert.equal(await count(".stop.skipped"), 0);
    assert.equal(await progress(), "2/6 done");
    await stopAct(`document.querySelectorAll(".stop")[1]`, "skip"); // now: stops 1 and 3 done, stop 2 skipped
  });

  await step("the line's last stop, done, keeps its ring", async () => {
    const ring = `const nb = [...document.querySelectorAll(".stops > .stop")].pop().querySelector(".nb"); return getComputedStyle(nb).boxShadow;`;
    assert.doesNotMatch(await run(ring), /inset/, "not done: no ring, nothing parts it from the line");
    await run(`[...document.querySelectorAll(".stops > .stop")].pop().querySelector("[data-tick]").click();`);
    assert.match(await run(ring), /inset/, "done: its ring");
    await run(`[...document.querySelectorAll(".stops > .stop")].pop().querySelector("[data-tick]").click();`);
  });

  await step("motion is light on a phone that draws few frames (30 a second): a stop only fades in; full again at 60", async () => {
    const tap = `document.querySelector("[data-open]").click(); const a = document.querySelector(".stops > .stop").getAnimations(); return a.length ? Object.keys(a[0].effect.getKeyframes()[0]).includes("height") : null;`;
    // Once the frames of the motion before are counted (eight), however long this computer takes to draw them.
    const counted = `for(let i = 0; i < 14; i++) await new Promise(r => window.__raf(r)); await new Promise(r => setTimeout(r, 350)); `, fold = counted + tap;
    await framesOf(16.7);
    await run(tap); await run(counted);   // as full
    await framesOf(33);
    assert.equal(await run(fold), true, "the first motion is full, while frames are counted");
    assert.equal(await run(fold), false, "then a fade");
    assert.equal(await run(`return document.documentElement.classList.contains("light");`), true);
    await run(counted);
    await framesOf(16.7);
    await run(fold);
    assert.equal(await run(fold), true, "full again");
    assert.equal(await run(`return document.documentElement.classList.contains("light");`), false);
    await run(`await new Promise(r => setTimeout(r, 300)); document.querySelectorAll(".stop.open [data-open]").forEach(b => b.click());`);
    await framesOf(0);
  });

  await step("a scroll in motion is the app's own (TM13): it gets there, through what is between; a finger takes it over, and so does whoever else scrolls; a box that rests on its rows rests on one again", async () => {
    const got = await run(`const {glideTo} = await import("/js/ui/motion.js"), b = document.createElement("div"); b.style.cssText = "position:fixed;inset:0;height:200px;overflow:auto;scroll-snap-type:y mandatory;background:#fff"; b.innerHTML = Array.from({length: 60}, (_, i) => '<p style="height:40px;margin:0;scroll-snap-align:start">' + i + "</p>").join(""); document.body.append(b);
      const wait = ms => new Promise(r => setTimeout(r, ms)), way = async (to, meanwhile) => { const seen = []; glideTo(b, {top: to}, 280); const t0 = performance.now(); let did = false; while(performance.now() - t0 < 600){ await new Promise(r => requestAnimationFrame(r)); seen.push(Math.round(b.scrollTop)); if(meanwhile && !did && performance.now() - t0 > 110){ did = true; meanwhile(); } } return seen; };
      const whole = await way(800), end = b.scrollTop, snap = getComputedStyle(b).scrollSnapType; b.scrollTop = 0; await wait(60);
      const finger = await way(800, () => b.dispatchEvent(new PointerEvent("pointerdown", {bubbles: true}))), left = b.scrollTop; b.scrollTop = 0; await wait(60);
      const other = await way(800, () => { b.scrollTop = 1600; }), theirs = b.scrollTop; glideTo(b, {top: 400}, 0); const at = b.scrollTop; b.remove();
      return {between: whole.filter(y => y > 20 && y < 780).length, back: whole.some((y, i) => i && y < whole[i - 1]), end, snap, left, rested: left % 40, theirs, at};`);
    assert.ok(got.between >= 3 && !got.back && got.end === 800 && got.snap === "y mandatory", JSON.stringify(got));
    assert.ok(got.left > 0 && got.left < 800 && got.rested === 0, `the finger's: ${JSON.stringify(got)}`);
    assert.deepEqual([got.theirs, got.at], [1600, 400]);
  });

  await step("the map's drawer dragged with the list scrolled a little: its box stays opaque, only the map fades (the day's title showed through)", async () => {
    assert.deepEqual(await run(`const was = location.hash; location.hash = "#day-2"; await new Promise(r => setTimeout(r, 400)); scrollTo(0, 0); window.scrollBy(0, 60); await new Promise(r => setTimeout(r, 300));
      const tab = document.querySelector(".dr-tab"); if(!tab) return "no tab"; const r = tab.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      const ev = (type, yy) => tab.dispatchEvent(new PointerEvent(type, {bubbles: true, pointerId: 9, isPrimary: true, clientX: x, clientY: yy}));
      ev("pointerdown", y); for(const dy of [20, 45, 70]){ ev("pointermove", y + dy); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); }
      const b = document.querySelector(".mapstage.frozen .mapbox"), out = b ? [getComputedStyle(b).opacity, getComputedStyle(b).backgroundColor !== "rgba(0, 0, 0, 0)", [...b.children].some(c => +getComputedStyle(c).opacity < 1)] : "not frozen";
      ev("pointerup", y + 70); await new Promise(r => setTimeout(r, 900));
      const m = document.querySelector("[data-map]"); if(m && +m.dataset.size) { m.click(); await new Promise(r => setTimeout(r, 900)); }
      scrollTo(0, 0); location.hash = was; await new Promise(r => setTimeout(r, 400)); return out;`), ["1", true, true], "the box opaque, the map in it fading");
  });

  await step("the day's line ends at the last sign of a group that ends the day, every frame as it opens and closes; a stop's description closes it; no pressed look on its name; no room under a day not today", async () => {
    const trip = JSON.parse(readFileSync(new URL("../examples/demo-trip.json", import.meta.url), "utf8"));
    delete trip.version; delete trip.private; Object.assign(trip, {id: "line-check", title: "Line check"});
    delete trip.days[1].stay;   // no night: the group is the line's end
    trip.days[1].stops = [...trip.days[1].stops.slice(0, 3), ...["A", "B", "C", "D", "E", "F"].map((x, i) => ({title: "Option " + x, time: `13:${10 + i}`, choice: "Lunch", lat: 38.71 + i / 1000, lng: -9.13, text: "What it says.", ...(i ? {} : {chosen: true})}))];
    await run(`const was = location.hash; const dt = new DataTransfer(); dt.items.add(new File([${JSON.stringify(JSON.stringify(trip))}], "line.json", {type: "application/json"})); const f = document.getElementById("file"); f.files = dt.files; f.dispatchEvent(new Event("change", {bubbles: true}));`);
    await until("the trip", taken("Line check"));
    await run(`location.hash = "#day-2";`);
    await until("its group", `document.querySelector(".stops > .group:last-child")`);
    await run(`if(document.querySelector(".stops > .group:last-child .gclose")){ document.querySelector(".gclose").click(); await new Promise(r => setTimeout(r, 500)); }`);
    await until("closed", `document.querySelector(".stops > .group:last-child .alts-line")`);
    const frames = await run(`
      const g = () => document.querySelector(".stops > .group:last-child"); g().scrollIntoView({block: "center"}); await new Promise(r => setTimeout(r, 300));
      const off = () => { const el = g(), b = el.getBoundingClientRect(), st = getComputedStyle(el, "::before"), signs = el.querySelectorAll(".stop .nb, .stop .nopos-sign, .stop .rd"), s = signs[signs.length - 1].getBoundingClientRect();
        return Math.round(b.top + parseFloat(st.top) + parseFloat(st.height) - (s.top + s.height / 2)); };
      const out = [off()];
      document.querySelector(".alts-line").click(); for(let i = 0; i < 6; i++){ await new Promise(r => requestAnimationFrame(r)); out.push(off()); }
      await new Promise(r => setTimeout(r, 500)); out.push(off());
      document.querySelector(".gclose").click(); for(let i = 0; i < 6; i++){ await new Promise(r => requestAnimationFrame(r)); out.push(off()); }
      return out;`);
    assert.ok(frames.every(x => Math.abs(x) <= 1), "the line's end from the last sign, frame by frame: " + frames.join(", "));
    // Opened, a tap on its description closes it; its name has no pressed look.
    assert.equal(await run(`const b = document.querySelector(".stops > li.stop [data-open]"), id = b.dataset.open;
      const li = () => document.querySelector('[data-open="' + id + '"]').closest(".stop");
      if(!li().classList.contains("open")){ b.click(); await new Promise(r => setTimeout(r, 400)); }
      const was = li().classList.contains("open");
      li().querySelector(".xpand .desc").click(); await new Promise(r => setTimeout(r, 400)); return [was, li().classList.contains("open")].join();`), "true,false");
    assert.equal(await run(`return [...document.styleSheets].flatMap(s => { try{ return [...s.cssRules]; }catch(e){ return []; } }).some(r => r.selectorText && r.selectorText.includes(":active") && r.selectorText.replace(/[^a-z.-]+/g, " ").split(" ").includes(".tap"));`), false, "no pressed look on a stop's name");
    // An option of a group closes from its description too; the line reaches every sign (no ring
    // of the card's colour around a sign in the middle); scrolled, one line under the bar.
    assert.equal(await run(`if(!document.querySelector(".stops > .group:last-child .gclose")){ document.querySelector(".alts-line").click(); await new Promise(r => setTimeout(r, 500)); }
      const o = () => document.querySelector(".stops > .group:last-child .opts > .stop"), b = o().querySelector("[data-open]"), id = b.dataset.open;
      const st = () => document.querySelector('[data-open="' + id + '"]').closest(".stop");
      if(!st().classList.contains("open")){ b.click(); await new Promise(r => setTimeout(r, 400)); }
      const was = st().classList.contains("open"); st().querySelector(".xpand .desc").click(); await new Promise(r => setTimeout(r, 400));
      return [was, st().classList.contains("open")].join();`), "true,false", "an option closes from its description");
    assert.equal(await run(`return [...document.querySelectorAll(".stops .nb")].every(n => !/0px 0px 0px 3px/.test(getComputedStyle(n).boxShadow));`), true, "no ring around a sign");
    assert.equal(await run(`scrollTo(0, 400); await new Promise(r => setTimeout(r, 300)); const s = document.querySelector(".strip"); return s.classList.contains("scrolled") && getComputedStyle(s).borderBottomColor === "rgba(0, 0, 0, 0)" && getComputedStyle(s).boxShadow === "none";`), true, "one line under the bar on a day");
    // Not today: nothing under the last row but the page's own room.
    assert.equal(await run(`return document.querySelectorAll(".dayend").length;`), 0);
    await run(`location.hash = "#trips";`);
    await until("trips", `document.querySelector('[data-act="trip-menu"][data-id="demo-lisbon"]')`);
    await run(`document.querySelector('[data-act="trip-menu"][data-id="demo-lisbon"]').closest(".tripcard").querySelector('[data-act="open"]').click(); await new Promise(r => setTimeout(r, 300)); location.hash = "#day-1";`);
    await until("the example again", `document.title.includes("Lisbon") && document.querySelectorAll(".stop").length >= 5`);
  });

  await step("offline, the map is the sketch by itself (M6): done stops dashed, skipped ones off the route", async () => {
    await mapTo(2);
    assert.equal(await count("[data-view], [data-route]"), 0, "no view and no lines to choose (M4, M6)");
    await offline(true);
    await until("the sketch", `document.querySelector(".mapsvg")`);
    assert.equal(await count(".mapsvg .badge"), 5);
    assert.equal(await count(".mapsvg .badge.gone"), 3);   // pins 1, 2, 3
    assert.equal(await count(".mapsvg .route"), 3);        // 1→3 (2 is skipped), 3→4, 4→6
    assert.equal(await count(".mapsvg .route.gone"), 1);   // the leg arriving at 3, done
  });

  await step("without a connection the sketch is in the map's drawer (M6): a tap opens it, in sight on a page scrolled down too, and shuts it, again and again; its pins as large at every size, and still while it is pulled; one tapped is its stop; a day of two zones, one at a time by their names", async () => {
    // A finger on the row's tab, as on the map's.
    const finger = async () => { const [x, y] = await run(`const b = document.querySelector(".dr-tab").getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2];`); for(const type of ["mousePressed", "mouseReleased"]) await page("Input.dispatchMouseEvent", {type, x, y, button: "left", clickCount: 1}); await run(`await new Promise(r => setTimeout(r, 600));`); };
    const seen = () => run(`const q = s => document.querySelector(s), y = e => e.getBoundingClientRect(), b = q(".sketchbox"), d = b && y(b.querySelector(".badge")); return [!!b && Math.abs(y(b).top - y(q(".dayrow")).bottom) <= 1 && y(b).height > 150, d ? Math.round(d.height) : 0, q(".dayrow .dr-map").textContent];`);
    await offline(true);
    await mapTo(0);
    for(const down of [0, 350, 0]){
      await run(`scrollTo(0, ${down}); await new Promise(r => setTimeout(r, 100));`);
      await finger();
      assert.deepEqual(await seen(), [true, 20, "List"], `opened, the page ${down} px down`);
      await finger();
      assert.deepEqual(await seen(), [false, 0, "Map"], `shut, the page ${down} px down`);
    }
    for(const n of [1, 2, 3]){ await mapTo(n); await run(`await new Promise(r => setTimeout(r, 500));`); assert.deepEqual(await seen(), [true, 20, "List"], `size ${n}`); }
    await mapTo(1);
    // Pulled down by its lip: the pins do not move, more of the ground is seen; let go, they go to their places for that size, none of it smaller first.
    const pins = () => run(`return [...document.querySelectorAll(".sketchbox .badge")].map(b => { const r = b.getBoundingClientRect(); return [r.left, r.top, r.width].map(Math.round).join(); }).join(" ");`), small = await pins();
    const [lx, ly] = await run(`const r = document.querySelector("[data-lip]").getBoundingClientRect(); return [r.left + r.width / 2, r.top + 12];`), lip = (type, y, o = {}) => page("Input.dispatchMouseEvent", {type, x: lx, y, button: "left", clickCount: 1, ...o});
    await lip("mousePressed", ly);
    for(const by of [15, 40, 90]){ await lip("mouseMoved", ly + by, {buttons: 1}); await run(`await new Promise(r => setTimeout(r, 80));`); assert.equal(await pins(), small, `pulled by ${by} px`); }
    // At every frame once let go: how far apart the pins are, and how wide each one is.
    const frames = () => run(`const k = [], b = document.querySelector(".sketchbox"); for(let i = 0; i < 24; i++){ const r = [...b.querySelectorAll(".badge")].map(x => x.getBoundingClientRect()), y = r.map(x => x.top); k.push([Math.round(Math.max(...y) - Math.min(...y)), Math.round(Math.max(...r.map(x => x.height)))]); await new Promise(r => requestAnimationFrame(r)); } return k;`);
    await lip("mouseReleased", ly + 90);
    const grown = await frames();
    await run(`await new Promise(r => setTimeout(r, 500));`);
    assert.equal(await run(`return document.querySelector("[data-map]").dataset.size;`), "2");
    const wide = (await frames()).at(-1)[0];
    assert.ok(grown.every(([v, tall], i) => v <= wide + 2 && (!i || v >= grown[i - 1][0] - 2) && tall === 20), `from the small one to the middle one, the pins as large all the way: ${grown.join(" ")} → ${wide}`);
    // And back, pulled up: the same the other way.
    const [ux, uy] = await run(`const r = document.querySelector("[data-lip]").getBoundingClientRect(); return [r.left + r.width / 2, r.top + 12];`), up = (type, y, o = {}) => page("Input.dispatchMouseEvent", {type, x: ux, y, button: "left", clickCount: 1, ...o});
    await up("mousePressed", uy);
    for(const by of [15, 60, 110]){ await up("mouseMoved", uy - by, {buttons: 1}); await run(`await new Promise(r => setTimeout(r, 60));`); }
    await up("mouseReleased", uy - 110);
    const shrunk = await frames();
    await run(`await new Promise(r => setTimeout(r, 500));`);
    assert.ok(shrunk.every(([v, tall], i) => v <= wide + 2 && (!i || v <= shrunk[i - 1][0] + 2) && tall === 20), `and back: ${shrunk.join(" ")}`);
    assert.equal(await pins(), small, "where they were at first");
    await mapTo(2); await run(`await new Promise(r => setTimeout(r, 500));`);
    // A finger a little off a pin: its stop, marked in the list and on the map.
    const [px, py] = await run(`const r = [...document.querySelectorAll(".sketchbox .badge")].find(b => b.dataset.idx === "3").getBoundingClientRect(); return [r.left + r.width / 2 + 12, r.top + 20];`);
    for(const type of ["mousePressed", "mouseReleased"]) await page("Input.dispatchMouseEvent", {type, x: px, y: py, button: "left", clickCount: 1});
    await run(`await new Promise(r => setTimeout(r, 300));`);
    assert.deepEqual(await run(`return [document.querySelector(".stop.picked .tt").textContent, [...document.querySelectorAll(".sketchbox .badge.sel")].map(b => b.dataset.idx).join()];`), ["Castelo de São Jorge", "3"]);
    await mapTo(1);
    await run(`location.hash = "#day-4"; await new Promise(r => setTimeout(r, 500));`);
    const zones = () => run(`return [[...document.querySelectorAll(".sketch .zchip")].map(b => b.getAttribute("aria-pressed")).join(), document.querySelectorAll(".sketchbox .badge").length, document.querySelector(".sketch .off").textContent.split(",")[0], document.querySelector(".mapstage a") === null];`);   // downloaded by now or not: said by the step of the ground (M14)
    assert.deepEqual(await zones(), ["true,false", 5, "Offline map", true]);
    assert.deepEqual(await run(`return [...document.querySelectorAll(".sketch .zchip")].map(b => b.textContent);`), ["Porto", "Flight home"], "the city's name, as in the list; the airport, in the same city, its stop's");
    // No pin under the names, at any size (they would take its tap).
    for(const size of [1, 2]){
      await mapTo(size); await run(`await new Promise(r => setTimeout(r, 500));`);
      assert.ok(await run(`const top = Math.min(...[...document.querySelectorAll(".sketch .zchip")].map(b => b.getBoundingClientRect().top)); return [...document.querySelectorAll(".sketchbox .badge")].every(b => b.getBoundingClientRect().bottom <= top);`), `size ${size}: a pin under the names`);
    }
    await mapTo(1); await run(`await new Promise(r => setTimeout(r, 500));`);
    await run(`document.querySelectorAll(".sketch .zchip")[1].click(); await new Promise(r => setTimeout(r, 300));`);
    assert.deepEqual(await zones(), ["false,true", 1, "Offline map", true], "a place alone has its map too");
    // From the list: its zone comes.
    await run(`document.querySelector(".stops .nb").click(); await new Promise(r => setTimeout(r, 400));`);
    assert.equal((await zones())[0], "true,false");
    await run(`location.hash = "#day-1"; await new Promise(r => setTimeout(r, 400));`);
    await mapTo(2);
  });

  await step("without a connection the map is moved with a finger and made larger with two (M13): the list under it stays still, the pins as large; two taps, the wheel; a stop out of sight comes to the middle; the whole of it again", async () => {
    const wait = ms => run(`await new Promise(r => setTimeout(r, ${ms}));`), fingers = (type, ...p) => page("Input.dispatchTouchEvent", {type, touchPoints: p.map(([x, y], id) => ({x, y, id}))});
    await page("Emulation.setTouchEmulationEnabled", {enabled: true, maxTouchPoints: 2});
    await run(`scrollTo(0, 300); await new Promise(r => setTimeout(r, 200));`);
    // Where the pins are, across; how tall each; the scale said; the button of the whole; the page's scroll; the stop chosen.
    const look = async () => JSON.parse(await run(`const b = [...document.querySelectorAll(".sketchbox .badge")].map(b => b.getBoundingClientRect()), x = b.map(r => r.left + r.width / 2), y = b.map(r => r.top + r.height / 2);
      return JSON.stringify({wide: Math.hypot(x.at(-1) - x[0], y.at(-1) - y[0]), x, y, tall: Math.max(...b.map(r => r.height)), bar: document.querySelector(".foot .sbt:nth-last-child(2)").textContent, whole: !document.querySelector(".sketch .mctl").hidden, scroll: scrollY, picked: document.querySelector(".stop.picked .tt")?.textContent || ""});`));
    await run(`document.querySelector(".sketch .mctl:not([hidden]) button")?.click(); await new Promise(r => setTimeout(r, 400));`);
    const was = await look(), [cx, cy] = await run(`const r = document.querySelector(".mapbox").getBoundingClientRect(); return [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)];`);
    assert.ok(!was.whole && was.scroll > 0, JSON.stringify(was));
    // Two fingers, three times as far apart.
    await fingers("touchStart", [cx - 30, cy], [cx + 30, cy]);
    for(let i = 1; i <= 12; i++) await fingers("touchMove", [cx - 30 - i * 5, cy], [cx + 30 + i * 5, cy]);
    await wait(60);
    const held = await look(); await fingers("touchEnd"); await wait(500); const near = await look();
    for(const [when, l] of [["held", held], ["let go", near]]){
      assert.ok(l.wide / was.wide > 2 && l.wide / was.wide < 3.3, `${when}: ${l.wide / was.wide} times as far apart`);
      assert.deepEqual([l.tall, l.scroll, l.picked], [was.tall, was.scroll, was.picked], `${when}: the pins as large, the list where it was, nothing chosen`);
      assert.notEqual(l.bar, was.bar, `${when}: the scale said`);
    }
    assert.ok(near.whole, "the button of the whole comes");
    // One finger: it goes with it, and the list does not.
    await fingers("touchStart", [cx, cy]); for(let i = 1; i <= 8; i++) await fingers("touchMove", [cx + i * 5, cy - i * 5]); await wait(120); await fingers("touchMove", [cx + 40, cy - 40]);
    await wait(60); const moved = await look(); await fingers("touchEnd"); await wait(500);
    // (Less the first few px, before which it may be a tap.)
    assert.ok(Math.abs(moved.x[0] - near.x[0] - 34) <= 7 && Math.abs(moved.y[0] - near.y[0] + 34) <= 7, `with the finger: ${moved.x[0] - near.x[0]}, ${moved.y[0] - near.y[0]}`);
    assert.deepEqual([(await look()).scroll, (await look()).picked], [was.scroll, was.picked]);
    // Two taps: twice as large; pulled back with two fingers as far as it goes, then the wheel.
    const before = await look(); for(let k = 0; k < 2; k++){ await fingers("touchStart", [cx, cy]); await fingers("touchEnd"); } await wait(600);
    const twice = (await look()).wide / before.wide; assert.ok(twice > 1.8 && twice < 2.2, `two taps: ${twice}`);
    for(let k = 0; k < 4; k++){ await fingers("touchStart", [cx - 150, cy], [cx + 150, cy]); for(let i = 1; i <= 7; i++) await fingers("touchMove", [cx - 150 + i * 20, cy], [cx + 150 - i * 20, cy]); await fingers("touchEnd"); await wait(350); }
    const far = await look(); assert.ok(far.wide <= was.wide * 1.02 && far.wide > was.wide * .4, `never smaller than all of it: ${far.wide} of ${was.wide}`);
    await page("Input.dispatchMouseEvent", {type: "mouseWheel", x: cx, y: cy, deltaX: 0, deltaY: -100}); await page("Input.dispatchMouseEvent", {type: "mouseWheel", x: cx, y: cy, deltaX: 0, deltaY: -100}); await wait(600);
    const wheel = await look(); assert.ok(wheel.wide > far.wide * 1.3, `the wheel: ${wheel.wide / far.wide}`); assert.equal(wheel.scroll, was.scroll, "not the page");
    // A stop chosen in the list, its pin out of sight: in the middle, as near as it was.
    for(let k = 0; k < 2; k++){ for(let j = 0; j < 2; j++){ await fingers("touchStart", [cx - 120, cy - 60]); await fingers("touchEnd"); } await wait(600); }
    const out = await run(`const b = document.querySelector(".mapbox").getBoundingClientRect(), p = [...document.querySelectorAll(".sketchbox .badge")].find(p => { const r = p.getBoundingClientRect(); return r.right < b.left || r.left > b.right || r.bottom < b.top || r.top > b.bottom; }); return p ? p.dataset.idx : null;`);
    assert.ok(out !== null, "one is out of sight");
    const wide = (await look()).wide;
    await run(`document.querySelector('.stops .nb[data-pin="${out}"]').click(); await new Promise(r => setTimeout(r, 600));`);
    const off = await run(`const b = document.querySelector(".mapbox").getBoundingClientRect(), r = [...document.querySelectorAll(".sketchbox .badge")].find(p => p.dataset.idx === "${out}").getBoundingClientRect(); return [r.left > b.left && r.right < b.right, r.top > b.top && r.bottom < b.bottom];`);
    assert.deepEqual(off, [true, true], "in sight"); assert.ok(Math.abs((await look()).wide / wide - 1) < .1, "as near as it was");
    // With a mouse, on a pin and pulled: moved, no stop chosen by the click at its end.
    await page("Emulation.setTouchEmulationEnabled", {enabled: false}); await run(`document.querySelector(".sketch .mctl button").click(); await new Promise(r => setTimeout(r, 500));`);
    const other = await run(`const i = document.querySelector(".stop.picked .nb").dataset.pin, p = [...document.querySelectorAll(".sketchbox .badge")].find(b => b.dataset.idx !== i).getBoundingClientRect(); return [p.left + p.width / 2, p.top + p.height / 2];`), chosen = (await look()).picked;
    for(const [type, d] of [["mousePressed", 0], ["mouseMoved", 20], ["mouseMoved", 45], ["mouseReleased", 45]]){ await page("Input.dispatchMouseEvent", {type, x: other[0], y: other[1] - d, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1}); await wait(60); }
    await wait(400); const pulled = await look(); assert.equal(pulled.picked, chosen, "pulled, not tapped"); assert.ok(pulled.whole, "moved");
    await page("Emulation.setTouchEmulationEnabled", {enabled: true, maxTouchPoints: 2});
    // The whole of it, and a tap is a tap again.
    await run(`document.querySelector(".sketch .mctl button").click(); await new Promise(r => setTimeout(r, 500));`);
    const end = await look(); assert.ok(!end.whole && Math.abs(end.wide - was.wide) < 1, `${end.wide} ${was.wide}`);
    // A finger whose end never comes (a call): the page waits for it, until another touches it, anywhere.
    const lost = (type, id, x, y, where) => run(`document.querySelector(${JSON.stringify(where)}).dispatchEvent(new PointerEvent("${type}", {bubbles: true, pointerId: ${id}, isPrimary: true, pointerType: "touch", clientX: ${x}, clientY: ${y}}));`);
    await lost("pointerdown", 91, cx, cy, ".sketchbox"); await lost("pointermove", 91, cx + 40, cy, ".sketchbox"); await run(`location.hash = "#day-2"; await new Promise(r => setTimeout(r, 300));`);
    const title = () => run(`return document.querySelector(".stops .stop .tt").textContent;`), first = await title();
    await lost("pointerdown", 92, 5, 5, ".strip"); await lost("pointerup", 92, 5, 5, ".strip"); await wait(300);
    assert.notEqual(await title(), first, "the other day drawn"); await run(`location.hash = "#day-1"; await new Promise(r => setTimeout(r, 400)); document.querySelector(".sketch .mctl:not([hidden]) button")?.click(); await new Promise(r => setTimeout(r, 400));`);
    await run(`scrollTo(0, 0); await new Promise(r => setTimeout(r, 200));`);
    const [tx, ty] = await run(`const r = [...document.querySelectorAll(".sketchbox .badge")].find(b => b.dataset.idx === "0").getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2];`);
    await fingers("touchStart", [tx, ty]); await fingers("touchEnd"); await wait(500);
    assert.equal((await look()).picked, await run(`return document.querySelector(".stops .stop .tt").textContent;`));
    await page("Emulation.setTouchEmulationEnabled", {enabled: false});
    await run(`scrollTo(0, 0);`);
  });

  await step("the interactive map does the same, and keeps the map when a stop is ticked", async () => {
    await offline(false);
    await until("the map", `document.querySelector(".live .maplibregl-map") && document.querySelectorAll(".live .pin").length === 5`);
    assert.equal(await count(".live .pin.gone"), 3);
    // A map drawn by the phone has no elements to count: it says what it draws.
    const lines = `+document.querySelector(".live .canvas").dataset.legs`;
    assert.equal(await run(`return ${lines};`), 3);
    assert.equal(await run(`return +document.querySelector(".live .canvas").dataset.dashed;`), 1);
    await run(`window.__map = document.querySelector(".live");`);
    await click("[data-tick]", 3);
    assert.equal(await run(`return window.__map === document.querySelector(".live");`), true);
    assert.equal(await count(".live .pin.gone"), 4);
    // Restoring the skipped stop puts it back on the route: the map is drawn again.
    await stopAct(".stop.skipped", "unskip");
    await until("the route through stop 2", `${lines} === 4`);
    await stopAct(`document.querySelectorAll(".stop")[1]`, "skip");
    await until("the route past stop 2", `${lines} === 3`);
    // Under the open map, Edit leaves the page where it is: it used to jump up by the
    // map's height, from the second time on.
    for(let round = 0; round < 3; round++){
      await run(`const b = [...document.querySelectorAll(".stop [data-stop-more]")].pop(); b.scrollIntoView({block: "center"}); await new Promise(r => setTimeout(r, 150)); window.__y = window.scrollY;`);
      assert.ok(await run(`return window.__y > 0;`), "the page is scrolled");
      await run(`${A} await __acts.stop([...document.querySelectorAll(".stop [data-stop-more]")].pop().closest(".stop"), "edit"); await new Promise(r => setTimeout(r, 250));`);
      assert.equal(await run(`return window.scrollY - window.__y;`), 0, "Edit does not scroll the page");
      await run(`document.querySelector("dialog.sheet [data-close]").click(); await new Promise(r => setTimeout(r, 300));`);
      assert.equal(await run(`return window.scrollY - window.__y;`), 0, "closing the form does not scroll the page");
    }
    await run(`window.scrollTo(0, 0);`);
    await mapTo(0);
  });

  await step("connected, they say, and nothing comes (M6): tiles that stop coming, or a map that never does, and the sketch is there; the map again when something answers", async () => {
    const noTiles = on => unreachable(on ? ["*openfreemap*", "*tile.openstreetmap*"] : []);
    await mapTo(2);
    await until("the map", `document.querySelector(".live .maplibregl-map")`);
    await noTiles(true);
    // Another day, in another city: none of its tiles is here.
    await run(`location.hash = "#day-4";`);
    await until("the sketch, the tiles gone", `document.querySelector(".sketchbox .badge") && !document.querySelector(".live")`);
    // Opened again, it asks again at once: still nothing, then the map.
    await mapTo(0); await mapTo(2);
    await run(`await new Promise(r => setTimeout(r, 1500));`);
    assert.equal(await count(".sketchbox"), 1, "still nothing");
    await noTiles(false);
    await mapTo(0); await mapTo(2);
    await until("the map again", `document.querySelector(".live .maplibregl-map") && document.querySelectorAll(".live .pin").length > 3 && !document.querySelector(".sketchbox")`);
    await run(`location.hash = "#day-1"; await new Promise(r => setTimeout(r, 400));`);
    await until("day 1", `document.querySelectorAll(".live .pin").length === 5`);
  });

  await step("the map is drawn as little as possible (M11): one map; the day drawn again only when what it shows changed; its size changed only at rest", async () => {
    const stats = `const {counted} = await import(new URL("js/screens/livemap.js", document.baseURI).href); return {...counted};`;
    const delta = async (s0, what) => { const s1 = await run(stats); return Object.fromEntries(Object.keys(s1).map(k => [k, s1[k] - s0[k]])); };
    await mapTo(2);
    await until("the map", `document.querySelector(".live .canvas[data-ready]")`, 20000);
    let s0 = await run(stats);
    // A stop opened and closed, the page drawn again twice: nothing drawn, dashed or resized.
    await run(`document.querySelector("[data-open]").click(); await new Promise(r => setTimeout(r, 300)); document.querySelector("[data-open]").click(); await new Promise(r => setTimeout(r, 300));`);
    assert.deepEqual(await delta(s0), {maps: 0, draws: 0, resizes: 0, marks: 0});
    // A tick: only the dashes; again: back.
    s0 = await run(stats);
    const id = await run(`return [...document.querySelectorAll(".stops > li.stop:not(.done):not(.skipped)")].find(li => li.querySelector(".nb[data-pin]")).querySelector("[data-tick]").dataset.tick;`);
    for(let k = 0; k < 2; k++) await run(`document.querySelector('[data-tick="${id}"]').click(); await new Promise(r => setTimeout(r, 60));`);
    assert.deepEqual(await delta(s0), {maps: 0, draws: 0, resizes: 0, marks: 2});
    // Another day and back: drawn twice, on the same map.
    s0 = await run(stats);
    await run(`location.hash = "#day-2"; await new Promise(r => setTimeout(r, 400)); location.hash = "#day-1"; await new Promise(r => setTimeout(r, 400));`);
    assert.deepEqual(await delta(s0), {maps: 0, draws: 2, resizes: 0, marks: 2});
    // Larger and back: its size changed twice, before growing and after shrinking, never while moving.
    s0 = await run(stats);
    await mapTo(3);
    await mapTo(2);
    assert.deepEqual(await delta(s0), {maps: 0, draws: 0, resizes: 2, marks: 0});
  });

  await step("what was ticked and skipped survives a reload", async () => {
    await reload();
    await until("the stops", `document.querySelectorAll(".stop").length === 6`);
    assert.equal(await progress(), "3/6 done · 1 skipped");
  });

  await step("the interface language can be chosen on the device", async () => {
    await run(`location.hash = "#me";`);
    await until("the trips page", `document.querySelector('[data-lang="it"]')`);
    // A row opened and closed in place, in one motion (TM6).
    // (Only the motions of its height: the page's own entry may still run on a slow machine,
    // on the same element now that You is updated, not rebuilt.)
    const row = `await new Promise(r => setTimeout(r, 350)); document.querySelector('[data-me-row="theme"]').click(); return document.querySelector('[data-me-row="theme"]').closest(".srows").getAnimations().filter(a => a.effect.getKeyframes().some(k => "height" in k)).length;`;
    await framesOf(16.7);
    for(let i = 0; i < 2; i++) await run(row);   // counted as full
    assert.equal(await run(row), 1, "opened in one motion");
    assert.equal(await run(row), 1, "closed in one motion");
    await framesOf(0);
    await click('[data-lang="it"]');
    assert.equal(await run(`return document.documentElement.lang;`), "it");
    await run(`location.hash = "#day-1";`);
    await until("day 1", `document.querySelector("[data-stop-more]")`);
    const it = await menuOf(".stop:not(.skipped):not(.done)");
    assert.ok(it.labels.includes("Salta"));
    assert.ok(it.oneLine && (await menuOf()).oneLine, "in Italian too, a line of a menu on one line (SM4): " + it.labels.join(", "));
    await reload();
    assert.equal(await run(`return document.documentElement.lang;`), "it");
    await run(`location.hash = "#me";`);
    await until("the trips page", `document.querySelector('[data-lang="auto"]')`);
    await click('[data-lang="auto"]');
    assert.equal(await run(`return document.documentElement.lang;`), "en");
  });

  await step("the form's tiles keep their rows and their words in every language, on every phone", async () => {
    // How many tiles a row has, by width; the narrowest phones have rows of their own.
    const rows = {type: [[4, 4], [2, 2, 2, 2]], travel: [[6], [3, 3]], booking: [[4], [2, 2]], closed: [[7], [7]]};
    await run(`location.hash = "#day-1";`);
    await until("day 1", `document.querySelector("[data-stop-more]")`);
    for(const lang of Object.keys(LANGS)){
      await run(`${A} (await import(new URL("js/context/i18n.js", location.href))).setLang("${lang}"); await __acts.stop(document.querySelector(".stop"), "edit"); await new Promise(r => setTimeout(r, 300));`);
      for(const [row, [wide, narrow]] of Object.entries(rows)){
        await run(`document.querySelector('dialog[open] [data-row="${row}"] .dhead').click(); await new Promise(r => setTimeout(r, 250));`);
        for(const words of ["its own", "long"]) for(const width of words === "long" ? [320, 390] : [320, 360, 390, 430]){
          await page("Emulation.setDeviceMetricsOverride", {...PHONE, width});
          const got = await run(`const tiles = [...document.querySelectorAll('dialog[open] [data-row="${row}"] .picks button')], lines = new Map();   // the layout, not what a motion shows of it
            if("${words}" === "long") tiles.forEach(b => { (b.querySelector("span") || b).textContent = "Sehenswürdigkeit"; });
            await new Promise(requestAnimationFrame);
            for(const b of tiles) lines.set(b.offsetTop, [...(lines.get(b.offsetTop) || []), b]);
            return {rows: [...lines.values()].map(l => l.length), even: tiles.every(b => Math.abs(b.offsetWidth - tiles[0].offsetWidth) < 2) && [...lines.values()].every(l => l.every(b => b.offsetHeight === l[0].offsetHeight)),
              touch: tiles.every(b => b.offsetHeight >= 44), out: tiles.filter(b => b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1).map(b => b.textContent),
              two: tiles.filter(b => { const r = document.createRange(); r.selectNodeContents(b.querySelector("span") || b); return new Set([...r.getClientRects()].map(x => Math.round(x.top))).size > 1; }).map(b => b.textContent)};`);
          const where = `${lang}, ${row}, ${width}, ${words} words`;
          assert.deepEqual({...got, two: words === "long" ? [] : got.two}, {rows: width < 352 ? narrow : wide, even: true, touch: true, out: [], two: []}, where);
        }
      }
      await run(`document.querySelectorAll("dialog[open]").forEach(d => d.close());`);
    }
    await page("Emulation.setDeviceMetricsOverride", PHONE);
    await run(`(await import(new URL("js/context/i18n.js", location.href))).setLang("en"); location.hash = "#day-2"; location.hash = "#day-1";`);
    await until("day 1", `document.querySelector("[data-stop-more]")`);
  });

  await step("stops reached by metro, train, plane or boat show it, in the list and on both maps", async () => {
    await run(`location.hash = "#day-2";`);
    await until("day 2", `document.querySelectorAll(".stop").length === 7`);
    assert.deepEqual(await run(`return [...document.querySelectorAll(".stop .sign:not([data-kind])")].map(e => e.getAttribute("aria-label"));`), ["Train", "Boat"]);
    await mapOn();
    await offline(true);
    await until("the sketch", `document.querySelector(".mapsvg")`);
    assert.equal(await count(".mapsvg .tv"), 2);
    await offline(false);
    await until("the map", `document.querySelectorAll(".live .tvpin").length === 2`);
    assert.deepEqual(await run(`return [...document.querySelectorAll(".live .tvpin")].map(e => e.getAttribute("aria-label")).sort();`), ["Boat", "Train"]);
    await mapTo(0);
  });

  await step("a journey without a pin shows its icon in the list", async () => {
    await run(`location.hash = "#day-3";`);
    await until("day 3", `document.querySelector('[data-plan="cascais"]')`);
    // Another plan looked at, the map open: its pins and line drawn (G3), without a version.
    await mapTo(2);
    const pins = `[...document.querySelectorAll(".live .pin")].map(p => p.getAttribute("aria-label")).join("|")`;
    await until("the pins", `document.querySelectorAll(".live .pin").length > 0`, 20000);
    const sintra = await run(`return ${pins};`);
    await click('[data-plan="cascais"]');
    assert.equal(await run(`return document.querySelector(".stop .sign:not([data-kind])").getAttribute("aria-label");`), "Train");
    await until("Cascais's pins", `document.querySelectorAll(".live .pin").length > 0 && ${pins} !== ${JSON.stringify(sintra)}`, 20000);
    await click('[data-plan="sintra"]');
    await mapTo(0);
    await run(`location.hash = "#day-1";`);
    await until("day 1", `document.querySelectorAll(".stop").length === 6`);
  });

  await step("the day's line: a terminus where a city begins, where one sleeps at its end; under the days, never on them, one line in a piece for each city, with its name", async () => {
    const line = async n => { await run(`location.hash = "#day-${n}"; await new Promise(r => setTimeout(r, 200));`); return run(`return [...document.querySelectorAll(".stops > li")].map(li => { const c = getComputedStyle(li).getPropertyValue("--c"); return li.matches(".terminus") ? li.querySelector("b").textContent + " " + c : li.matches(".night") ? li.querySelector(".tt").textContent + (li.querySelector(".tap") ? " …" : "") : c; }).join(" | ");`); };
    const p = await run(`const s = getComputedStyle(document.documentElement); return [0, 1, 2].map(i => s.getPropertyValue("--p" + i));`), n = (k, i) => Array(k).fill(p[i]).join(" | "), casa = "Casa do Exemplo (invented) …";
    assert.equal(await line(1), `Lisboa ${p[0]} | ${n(6, 0)} | ${casa}`);
    assert.equal(await line(3), `Lisboa ${p[0]} | ${p[0]} | Sintra ${p[1]} | ${n(4, 1)} | Lisboa ${p[0]} | ${casa}`, "a day out, back to sleep");
    assert.equal(await line(4), `Lisboa ${p[0]} | ${p[0]} | Porto ${p[2]} | ${n(8, 2)} | On the way home`, "from where one slept, not Sintra; a night written in words has nothing to open");
    // In quarters of a day: the first of the city one wakes in, the last of the one where one sleeps.
    assert.deepEqual(await run(`return [...document.querySelectorAll("#days .dline")].map(x => [x.textContent, x.style.gridColumn, x.style.getPropertyValue("--c")].join(" "));`), ["Lisboa 2 / 11 var(--p0)", " 11 / 13 var(--p1)", " 13 / 15 var(--p0)", "Porto 15 / 18 var(--p2)"]);
    const [box, lines, chips] = await run(`await Promise.all(document.getElementById("day-sel").getAnimations().map(a => a.finished)); const r = e => { const b = e.getBoundingClientRect(); return [b.left, b.right, b.top, b.bottom]; }, all = q => [...document.querySelectorAll(q)].map(r); return [r(document.getElementById("day-sel")), all("#days .dline"), all(".dchip:not(.info)")];`);
    assert.ok(lines.every(l => l[2] >= box[3] + 2 && l[2] === lines[0][2]), "under the day's box, apart from it");
    assert.ok(lines.every((l, i) => !i || l[0] === lines[i - 1][1]), "no gap between two pieces");
    assert.deepEqual([...new Set(chips.map(c => c[1] - c[0]))], [48], "every day as wide");
    assert.ok(await run(`return document.querySelector(".dchip.info").getBoundingClientRect().width < 60;`), "a short trip starts at the left, Info no wider for it");
    assert.ok(box[0] > chips[3][0] && box[1] < chips[3][1], "the box on the day shown");
    await run(`location.hash = "#day-1"; await new Promise(r => setTimeout(r, 200));`);
  });

  await step("the night, the last card of the line, opens like a stop: its note, its address, going there from the day's last place; its ⋯ edits it", async () => {
    await run(`location.hash = "#day-1"; await new Promise(r => setTimeout(r, 200));`);
    if(await count(".night.open")) await run(`document.querySelector(".night .tap").click(); await new Promise(r => setTimeout(r, 400));`);   // every description in full, from the steps before
    const last = await run(`const all = [...document.querySelectorAll(".stops > li")]; return [all.at(-1).className, document.querySelectorAll(".night a").length, all.at(-1).querySelector(".desc").className, all.at(-1).querySelectorAll(".tick").length];`);
    assert.deepEqual(last, ["night", 0, "desc clamp", 0], "closed: no link, its note in a line, nothing to tick");
    await run(`document.querySelector(".night").click(); await new Promise(r => setTimeout(r, 400));`);
    const [go, places, address] = await run(`const n = document.querySelector(".night.open"), to = a => new URL(a.href).searchParams; return [[...n.querySelectorAll(".go a")].map(a => [a.textContent.replace(/ ↗$/, ""), to(a).get("query") || to(a).get("destination"), to(a).get("origin")]), [...document.querySelectorAll(".stop .tt")].map(x => x.textContent), n.querySelector(".local").textContent];`);
    assert.equal(address, "Baixa, Lisboa");
    assert.deepEqual(go, [["Google Maps", "Baixa, Lisboa", null], ["Directions", "Baixa, Lisboa", places.at(-1)]]);
    await run(`document.querySelector("[data-night-more]").click(); await new Promise(r => setTimeout(r, 200)); document.querySelector(".smenu [role=menuitem]").click();`);
    await until("the day's form, where one sleeps open", `document.querySelector('dialog.sheet[open] .dhead[aria-controls="row-stay"][aria-expanded="true"]') && document.getElementById("day-stay").offsetParent`);
    await run(`document.querySelector("dialog.sheet[open] [data-close]").click(); await new Promise(r => setTimeout(r, 400)); document.querySelector(".night .tap").click(); await new Promise(r => setTimeout(r, 400));`);
    assert.equal(await count(".night.open"), 0);
  });

  await step("a closed stop says all it has to say, in a few words: no \"+1\", which is for alternatives; a label that says it is booked is said once (W2, W5)", async () => {
    const says = set => run(`const {S, render} = await import(new URL("js/screens/shell.js", location.href)), s = S.rec.trip.days[0].stops[0], was = {...s}, {state, ui} = S, opened = new Map(S.openStops);
      S.state = {...state, done: {}, skipped: {}}; S.ui = {...ui, expandAll: false}; S.openStops.clear(); Object.assign(s, ${JSON.stringify(set)}); render(); const li = document.querySelector(".stop"), of = q => [...li.querySelectorAll(q)].map(x => x.className.split(" ")[1] + ": " + x.querySelector("span").textContent), closed = of(".sig");
      li.querySelector(".tap").click(); await new Promise(r => setTimeout(r, 350)); const open = [...document.querySelector(".stop").querySelectorAll(".sigrow")].map(x => x.className.split(" ")[1] + ": " + x.querySelector("span").textContent); document.querySelector(".stop .tap").click(); await new Promise(r => setTimeout(r, 350));
      const plus = document.querySelectorAll(".stop .plus").length; for(const k of Object.keys(s)) delete s[k]; Object.assign(s, was); Object.assign(S, {state, ui, openStops: opened}); render(); return [closed, open, plus];`);
    assert.deepEqual(await says({tag: "Only if dry", booking: "required"}), [["warn: To book", "info: Only if dry"], ["warn: Booking required: not done yet", "info: Only if dry"], 0]);
    assert.deepEqual(await says({tag: "Booked, 12:06", booking: "booked"}), [["ok: Booked, 12:06"], ["ok: Booked, 12:06"], 0]);
    assert.deepEqual(await says({tag: "Window seat", booking: "booked"}), [["info: Window seat", "ok: Booked"], ["info: Window seat", "ok: Booked"], 0]);
  });

  await step("the days stay where the finger left them when the page is drawn again; another day comes to the middle (TM10)", async () => {
    const out = await run(`const {S, render} = await import(new URL("js/screens/shell.js", location.href)), days = document.getElementById("days"), wait = ms => new Promise(r => setTimeout(r, ms)), was = S.rec, d = was.trip.days[0];
      const rest = async () => { let x = -1; for(let i = 0; i < 40 && x !== days.scrollLeft; i++){ x = days.scrollLeft; await wait(120); } return days.scrollLeft; }, off = () => { const b = document.getElementById("day-sel").getBoundingClientRect(), a = days.getBoundingClientRect(); return Math.abs(b.left + b.width / 2 - a.left - a.width / 2); };
      S.rec = {...was, trip: {...was.trip, days: Array.from({length: 20}, (_, i) => ({...d, date: new Date(Date.UTC(2027, 4, 14 + i)).toISOString().slice(0, 10)}))}};
      location.hash = "#day-10"; await wait(200); await rest(); const middle = off();
      days.scrollTo({left: 30, behavior: "instant"}); await wait(100); render(); const drawn = await rest();
      const chip = document.querySelector('.dchip[href="#day-3"]'); render(); const same = chip === document.querySelector('.dchip[href="#day-3"]');
      location.hash = "#day-14"; await wait(200); await rest(); const other = off();
      S.rec = was; location.hash = "#day-1"; await wait(300); return {middle, drawn, same, other};`);
    assert.ok(out.middle < 1 && out.other < 1, JSON.stringify(out));
    assert.deepEqual([out.drawn, out.same], [30, true], "a sync or a tick moves nothing, and keeps the day under the finger");
  });

  await step("Info: tiles, what is said at a glance on them, what is to be read in a sheet; its sign, the pocket, open there and buttoned on the days (I1–I3, BR4)", async () => {
    const LONG = "A word after the other, as a rule on refunds is written by who wants nothing forgotten. ".repeat(6).trim();
    const page = body => run(`const {S, render} = await import(new URL("js/screens/shell.js", location.href)), wait = ms => new Promise(r => setTimeout(r, ms)), q = s => document.querySelector(s), all = s => [...document.querySelectorAll(s)]; ${body}`);
    const pocket = `[".things", ".flap"].map(x => getComputedStyle(q(".pocket " + x)).opacity).concat(getComputedStyle(q(".pocket .body")).fill === "none")`;
    const shut = await page(`return ${pocket};`);
    await page(`window.__info = S.rec.trip.info; S.rec.trip.info = [{title: "Money", items: [{label: "Refund", text: ${JSON.stringify(LONG)}}, {label: "Tips", text: "**None**, ever."}]}, {title: "In case of need", items: [{label: "Police", text: "110"}, {label: "Doctor", text: "+351 21 000 0000"}, {label: "Pharmacy", text: "The sign says which one is open at night, not far."}]},
      {title: "Words", items: [{label: "Thank you", text: "Obrigado"}, {label: "Please", text: "Por favor"}]}, {title: "Habits", items: [{label: "Sunday", text: "Shops are shut: buy by Saturday at six."}, {label: "Tram", text: "Backpacks in front, wallets out of sight."}]}, {title: "Notes", items: [{label: "Note", text: "Only **this** one."}]}]; location.hash = "#info"; await wait(700);`);
    assert.deepEqual([shut, await page(`return ${pocket};`)], [["0", "1", true], ["1", "0", false]], "on a day buttoned, a line; on Info open, its things out");
    const tiles = await page(`return all(".tile").map(x => [x.querySelector("h2").textContent, x.classList.contains("wide"), !!x.dataset.tile, [...x.querySelectorAll("p, .calls a")].map(p => [...(p.children.length ? p.children : [p])].map(c => c.textContent).filter(Boolean).join(": ")).join(" | ")]);`);
    assert.deepEqual(tiles, [
      ["Where you sleep", true, true, tiles[0][3]],
      ["In case of need", true, true, "110: Police | +351 21 000 0000: Doctor | Pharmacy"],
      ["Words", true, false, "Thank you: Obrigado | Please: Por favor"],
      ["Money", false, true, "Refund, Tips"], ["Habits", false, true, "Sunday, Tram"],
      ["Notes", true, true, "Only this one."]], "who to call and a few words whole; the others two by two, the last alone as wide as the page");
    assert.match(tiles[0][3], /^Casa do Exemplo \(invented\): .*14.* → .*16/, "its nights");
    // A number calls, and opens nothing; the rest of the tile opens its sheet, by its name too.
    const call = await page(`const a = q(".calls a"); a.addEventListener("click", e => e.preventDefault(), {once: true}); a.click(); await wait(100); const none = !q("dialog[open]"); q('[data-tile="1"] .in').click(); await wait(300); const d = q("dialog.sheet[open]"), out = [a.getAttribute("href"), none, d.querySelector("h2").textContent, [...d.querySelectorAll(".it h3")].map(x => x.textContent), d.querySelector("a.it").getAttribute("href")]; d.querySelector("[data-close]").click(); await wait(200); return out;`);
    assert.deepEqual(call, ["tel:110", true, "In case of need", ["Police", "Doctor", "Pharmacy"], "tel:110"]);
    const read = await page(`q('[data-tile="0"] .tap').click(); await wait(300); const d = q("dialog.sheet[open]"), t = d.querySelector(".it .say"), its = [...d.querySelectorAll(".it")].map(x => x.getBoundingClientRect()), out = [t.textContent, t.scrollHeight <= t.clientHeight + 1, d.querySelectorAll(".it .say b").length, its[1].top - its[0].bottom >= 8]; d.querySelector("[data-close]").click(); await wait(200); return out;`);
    assert.deepEqual(read, [LONG, true, 1, true], "the whole text, each line apart from the next");
    const sleep = await page(`q('[data-tile="stays"]').click(); await wait(300); const d = q("dialog.sheet[open]"), out = [d.querySelectorAll(".it").length, new URL(d.querySelector(".it .sigact").href).searchParams.get("query"), d.querySelector(".sigrow span").textContent, /3 nights$/.test(d.querySelector(".it p").textContent)]; d.querySelector("[data-close]").click(); await wait(200); return out;`);
    assert.deepEqual(sleep, [1, "Baixa, Lisboa", "Baixa, Lisboa", true], "its address with the maps beside it, how many nights");
    await page(`S.rec.trip.info = window.__info; location.hash = "#day-1"; await wait(500);`);
  });

  await step("each kind of place has its colour and its sign, in the list and on the map's pins (M1, LD4)", async () => {
    // Day 1: two sights, a view, a sight, food, a view: its sign beside the time, in the number's colour.
    assert.deepEqual(await run(`return [...document.querySelectorAll(".stop .when .sign[data-kind]")].map(e => e.getAttribute("aria-label"));`), ["Sight", "Sight", "View", "Sight", "Food", "View"]);
    assert.equal(await run(`return [...document.querySelectorAll(".stop")].filter(s => s.querySelector(".nb") && s.querySelector(".sign[data-kind]")).every(s => s.querySelector(".nb").style.getPropertyValue("--pf") === s.querySelector(".sign[data-kind]").style.getPropertyValue("--k"));`), true, "one colour, the number and the sign");
    assert.equal(await run(`const n = [...document.querySelectorAll(".stop .nb")]; return n[0].style.getPropertyValue("--pf") !== n[2].style.getPropertyValue("--pf");`), true, "a sight and a view have different colours");
    // Sunrise and sunset worked out for Lisbon; the stop in the evening has the part's sign, not the moon too (T3).
    assert.match(await text(".dayrow .sun"), /^\d\d:\d\d–2\d:\d\d$/);
    assert.match(await run(`return document.querySelector(".dayrow .sun").getAttribute("aria-label");`), /^Sunrise \d\d:\d\d · sunset 2\d:\d\d$/);
    assert.deepEqual(await run(`return [...document.querySelectorAll(".stop")].filter(li => li.querySelector(".nightmark, .tm.part svg")).map(li => li.querySelector(".tt").textContent + (li.querySelector(".nightmark") ? " moon" : ""));`), ["Miradouro da Senhora do Monte"]);
    await mapOn();
    await until("the pins", `document.querySelectorAll(".live .pin").length === 5`);
    // Stations: the number in the colour of its kind, the same as in the list.
    assert.equal(await count(".live .pin.station"), 5);
    assert.ok(await run(`return [...document.querySelectorAll(".live .pin.station")].every(p => p.offsetWidth === p.offsetHeight && getComputedStyle(p.closest(".maplibregl-marker")).position === "absolute");`), "a number alone is a circle, where its place is");
    assert.equal(await count(".live .pin svg"), 0, "no icon: the colour says the kind");
    const fills = await run(`return [...document.querySelectorAll(".live .pin")].map(p => p.style.getPropertyValue("--pf"));`);
    assert.ok(fills.every(f => /^#[0-9a-f]{6}$/.test(f)), fills.join(" "));
    assert.notEqual(fills[0], fills[2], "a sight and a view have different colours");
    assert.ok(await run(`return document.querySelector(".dayhead").getBoundingClientRect().top >= document.querySelector(".mapstage").getBoundingClientRect().bottom - 1;`), "the map a drawer above the heading, which it pushes down (M2, TM11)");
    await mapTo(0);
  });

  await step("the map: the lines always there, two controls, a tap on a pin brings its stop under the map (M3–M5)", async () => {
    await mapOn();
    const lines = `+(document.querySelector(".live .canvas") || {dataset: {}}).dataset.legs`;
    await until("the lines", `${lines} > 0 && document.querySelectorAll(".live .pin").length === 5`);
    // Two controls: the whole day framed again, top left; my position, top right (M5).
    assert.deepEqual(await run(`return [...document.querySelectorAll(".mctl button")].map(b => b.getAttribute("aria-label"));`), ["The whole day", "My position"]);
    // The day's row is the map's tab (TM10): the hours of light, "List" while the map is
    // open and "Map" with its dash while shut, the size said; the lip under the map (TM11).
    assert.equal(await count("#view-toggle"), 0);
    const light = await text(".dayrow .sun"), row = `const r = document.querySelector(".dayrow"); return [r.querySelector("[data-map]").getAttribute("aria-label"), r.querySelector(".dr-t").textContent, r.querySelector(".dr-map") ? r.querySelector(".dr-map").textContent : "", r.querySelector(".dr-done .sr").textContent];`;
    assert.deepEqual(await run(row), ["The map: half", light, "List", "3/6 done"]);
    // One dash for the drawer (TM10): the row's, moved down onto the lip's middle while open.
    const dash = `const d = document.querySelector(".ml-bar").getBoundingClientRect(), l = document.querySelector("[data-lip]"), r = document.querySelector(".dayrow").getBoundingClientRect();
      return [document.querySelectorAll(".ml-bar").length, l ? Math.round(d.top + d.height / 2 - (l.getBoundingClientRect().top + l.getBoundingClientRect().height / 2)) : null, d.bottom <= r.bottom];`;
    assert.deepEqual(await run(dash), [1, 0, false], "open: on the lip");
    assert.equal(await run(`const l = document.querySelector("[data-lip]"), m = document.querySelector(".mapbox"); return l.getAttribute("aria-valuetext") + " " + (l.getBoundingClientRect().top >= m.getBoundingClientRect().bottom - 1);`), "half true");
    await mapTo(0);
    assert.deepEqual(await run(row), ["The map: closed", light, "Map", "3/6 done"]);
    assert.deepEqual(await run(dash), [1, null, true], "shut: the same dash under Map, in the row: it can be pulled down");
    await mapTo(2);
    // The drawer pushes the heading and the list down by its height, exactly (TM11); its
    // sizes are the same on every day, whatever the day's places (TM3).
    await mapTo(0);
    const top0 = await run(`return Math.round(document.querySelector(".stops > li").getBoundingClientRect().top);`);
    await mapTo(1);
    const stage1 = await run(`return document.querySelector(".mapstage").offsetHeight;`);
    assert.ok(Math.abs(await run(`return Math.round(document.querySelector(".stops > li").getBoundingClientRect().top);`) - top0 - stage1) <= 2, "the list pushed by the drawer's height");
    await run(`location.hash = "#day-2";`);
    await until("day 2, the drawer open", `document.querySelectorAll(".stop").length === 7 && document.querySelector(".mapstage")`);
    assert.equal(await run(`return document.querySelector(".mapstage").offsetHeight;`), stage1, "the first size, the same on another day");
    await run(`location.hash = "#day-1";`);
    await until("day 1", `document.querySelectorAll(".stop").length === 6 && document.querySelector(".mapstage")`);
    await mapTo(0); await mapTo(2);
    // Larger and back, the same map, the whole day framed again; the size is kept.
    await run(`window.__canvas = document.querySelector(".live .maplibregl-canvas"); window.__h = document.querySelector(".mapstage").offsetHeight;`);
    await mapTo(3);
    assert.ok(await run(`return document.querySelector(".mapstage").offsetHeight > window.__h + 50;`), "larger");
    assert.equal(await run(`return document.querySelector(".live .maplibregl-canvas") === window.__canvas;`), true, "not drawn again");
    await mapTo(0); await mapTo(2);
    assert.equal(await run(`return document.querySelector(".mapstage").offsetHeight;`), await run(`return window.__h;`));
    assert.equal(await run(`return document.querySelector(".live .maplibregl-canvas") === window.__canvas;`), true, "closed and opened again: the same map, not drawn again");
    // One map for every day (M11): another day, the same map with that day's pins; back, the first's.
    const pinsNow = `[...document.querySelectorAll(".live .pin")].map(p => p.getAttribute("aria-label")).sort().join("|")`;
    const day1Pins = await run(`return ${pinsNow};`);
    await run(`location.hash = "#day-2";`);
    await until("day 2's pins", `document.querySelectorAll(".stop").length === 7 && document.querySelectorAll(".live .pin").length > 0 && ${pinsNow} !== ${JSON.stringify(day1Pins)}`, 20000);
    assert.equal(await run(`return document.querySelector(".live .maplibregl-canvas") === window.__canvas;`), true, "another day: the same map");
    await run(`location.hash = "#day-1";`);
    await until("day 1's pins again", `document.querySelectorAll(".stop").length === 6 && ${pinsNow} === ${JSON.stringify(day1Pins)}`, 20000);
    assert.equal(await run(`return document.querySelector(".live .maplibregl-canvas") === window.__canvas;`), true, "back: the same map");
    assert.equal(await count(".live .maplibregl-ctrl-zoom-in"), 0, "zoom is with the fingers");
    // Scrolled down the list: larger and smaller push the list, the stop read first stays
    // just under the map at the same line, never covered (M10).
    const read = `const st = document.querySelector(".mapstage:not(.sketch)"), m = (st || document.querySelector(".dayrow")).getBoundingClientRect().bottom, li = [...document.querySelectorAll(".stops > :is(.stop, .group)")].find(l => l.getBoundingClientRect().bottom > m + 1); return li && [li.querySelector(".tt").textContent, Math.round(li.getBoundingClientRect().top - m)];`;
    // Room to scroll, as a long day on a phone has.
    await run(`document.head.insertAdjacentHTML("beforeend", '<style id="room">.stops{padding-bottom:150vh}</style>');`);
    await run(`window.scrollTo(0, 0); const li = document.querySelectorAll(".stops > .stop")[1], m = document.querySelector(".mapstage").getBoundingClientRect().bottom; window.scrollBy(0, li.getBoundingClientRect().top - m + 10); await new Promise(r => setTimeout(r, 200));`);
    const before = await run(read);
    assert.equal(before[0], await run(`return document.querySelectorAll(".stops > .stop")[1].querySelector(".tt").textContent;`), "scrolled to the second stop");
    for(const size of [3, 2]){
      await run(`document.querySelector("[data-map]").dispatchEvent(new KeyboardEvent("keydown", {key: "${size === 3 ? "ArrowDown" : "ArrowUp"}", bubbles: true})); await new Promise(r => setTimeout(r, 350));`);
      const after = await run(read);
      assert.equal(after[0], before[0], `${size}: the same stop first under the map`);
      assert.ok(Math.abs(after[1] - before[1]) <= 1, `${size}: at the same line (${before[1]} → ${after[1]})`);
    }
    // List | Map the same: the stop read first stays at its line, under the bar or the map.
    for(const view of ["list", "map"]){
      await mapTo(view === "list" ? 0 : 2);
      const after = await run(read);
      assert.equal(after[0], before[0], `${view}: the same stop first`);
      assert.ok(Math.abs(after[1] - before[1]) <= 1, `${view}: at the same line (${before[1]} → ${after[1]})`);
    }
    // Dragged by its lip (TM11): the map follows the finger and pushes the list, the stop read
    // first kept at its line; let go, the size nearest. A tap just under the lip is the list's.
    const drag = dy => run(`const l = document.querySelector("[data-lip]"), r = l.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + 8;
      const ev = (type, yy) => l.dispatchEvent(new PointerEvent(type, {bubbles: true, pointerId: 7, isPrimary: true, clientX: x, clientY: yy}));
      ev("pointerdown", y); for(let k = 1; k <= 6; k++){ ev("pointermove", y + ${dy} * k / 6); await new Promise(r => requestAnimationFrame(r)); } ev("pointerup", y + ${dy}); await new Promise(r => setTimeout(r, 300));`);
    // Three quarters of the way between the two sizes, whatever the bar above leaves them.
    const stage = () => run(`return document.querySelector(".mapstage").offsetHeight;`), half = await stage();
    await drag(160);
    assert.equal(await run(`return document.querySelector("[data-map]").dataset.size;`), "3", "dragged down: larger");
    const step3 = await stage() - half;
    let after = await run(read);
    assert.equal(after[0], before[0], "dragged: the same stop first under the map");
    assert.ok(Math.abs(after[1] - before[1]) <= 1, `dragged: at the same line (${before[1]} → ${after[1]})`);
    await drag(-Math.round(step3 * .75));
    assert.equal(await run(`return document.querySelector("[data-map]").dataset.size;`), "2", "dragged up: smaller");
    after = await run(read);
    assert.ok(after[0] === before[0] && Math.abs(after[1] - before[1]) <= 1, `back: at the same line (${before[1]} → ${after[1]})`);
    assert.equal(await run(`const l = document.querySelector("[data-lip]"), r = l.getBoundingClientRect(), x = r.left + 30, y = r.bottom + 12, under = document.elementFromPoint(x, y);
      let got = null; const take = e => { got = e.target; e.preventDefault(); e.stopPropagation(); }; document.addEventListener("click", take, true);
      l.dispatchEvent(new PointerEvent("pointerdown", {bubbles: true, pointerId: 8, clientX: x, clientY: y})); l.dispatchEvent(new PointerEvent("pointerup", {bubbles: true, pointerId: 8, clientX: x, clientY: y}));
      document.removeEventListener("click", take, true); return !!got && !l.contains(got) && under === l;`), true, "a tap under the lip goes to the list");
    // Let go, the next size the finger was going to: a little down, the one below; a little
    // up, the one above; dragged far up: shut, the heading back.
    await drag(30); await new Promise(r => setTimeout(r, 300));
    assert.equal(await run(`return document.querySelector("[data-map]").dataset.size;`), "3", "a little down: the next size");
    await drag(-30); await new Promise(r => setTimeout(r, 300));
    assert.equal(await run(`return document.querySelector("[data-map]").dataset.size;`), "2", "a little up: the one above");
    const pinsAt = `[...document.querySelectorAll(".live .pin")].map(p => Math.round(p.getBoundingClientRect().top - document.querySelector(".mapbox").getBoundingClientRect().top)).join(",")`;
    const pinsOpen = await run(`return ${pinsAt};`);
    await drag(-600); await new Promise(r => setTimeout(r, 600));
    assert.deepEqual(await run(`return [document.querySelector("[data-map]").dataset.size, document.querySelectorAll(".mapstage").length];`), ["0", 0], "dragged up: closed");
    // Shut, the row pulled down a little: the drawer follows, then glides to the first size.
    await run(`const t = document.querySelector(".dr-tab"), r = t.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + 20;
      const ev = (type, yy) => t.dispatchEvent(new PointerEvent(type, {bubbles: true, pointerId: 11, isPrimary: true, clientX: x, clientY: yy}));
      window.__laid = new Set(); window.__shown = new Set();
      ev("pointerdown", y); for(let k = 1; k <= 8; k++){ ev("pointermove", y + k * 8); await new Promise(r => requestAnimationFrame(r)); const s = document.querySelector(".mapstage"); if(s){ __laid.add(s.offsetHeight); __shown.add(Math.round(document.querySelector("[data-lip]").getBoundingClientRect().bottom)); } }
      window.__seen = () => document.querySelector("[data-lip]").getBoundingClientRect().bottom - document.querySelector(".dayrow").getBoundingClientRect().bottom;
      window.__mid = document.querySelector("[data-lip]") ? __seen() : -1;
      ev("pointerup", y + 64); await new Promise(r => setTimeout(r, 600));`);
    assert.ok(await run(`return window.__mid > 0 && window.__mid < __seen();`), "it follows the finger, then opens further");
    // Followed, not laid out (TM11): the page keeps one shape while the drawer shows several.
    assert.deepEqual(await run(`return [__laid.size, __shown.size > 3];`), [1, true], "moved at each frame, laid out once");
    assert.equal(await run(`return document.querySelector("[data-map]").dataset.size;`), "1", "a short pull: the first size");
    // Shut by a drag and opened again, the map shows the same as before: its top kept.
    assert.equal(await run(`return ${pinsAt};`), pinsOpen, "the map where it was");
    await mapTo(2);
    // Shut, at the top and scrolled: the drawer's last frame and the page without it are one,
    // the list does not hop as it leaves (the page's gap closes with it, TM11).
    for(const y of [0, 300]){
      if(await run(`return document.querySelector("[data-map]").dataset.size;`) === "0") await mapTo(2);
      const hop = await run(`window.scrollTo(0, ${y}); await new Promise(r => setTimeout(r, 200)); const tops = []; let go = true;
        const f = () => { tops.push([document.querySelector(".dayhead").getBoundingClientRect().top, !!document.querySelector(".mapstage:not(.sketch)")]); if(go) requestAnimationFrame(f); };
        requestAnimationFrame(f); document.querySelector("[data-map]").click(); await new Promise(r => setTimeout(r, 800)); go = false;
        const i = tops.findIndex(t => !t[1]); return i > 0 ? Math.abs(tops[i][0] - tops[i - 1][0]) : -1;`);
      assert.ok(hop >= 0 && hop < 4, `scrolled ${y}: the last step is ${hop} px (it hopped 12)`);
    }
    await mapTo(2);
    await run(`window.scrollTo(0, 0); document.getElementById("room").remove();`);
    // A pin: no card on the map; its stop comes up under the map, marked, and the pin is chosen.
    await run(`document.querySelector('.live .pin[aria-label="Miradouro de Santa Luzia"]').click(); await new Promise(r => setTimeout(r, 300));`);
    assert.equal(await count(".live .maplibregl-popup"), 0);
    assert.equal(await run(`return document.querySelector(".live .pin.sel").getAttribute("aria-label");`), "Miradouro de Santa Luzia");
    assert.equal(await run(`return document.querySelector(".stops .picked .tt").textContent;`), "Miradouro de Santa Luzia");
    assert.ok(await run(`const r = document.querySelector(".stops .picked").getBoundingClientRect(), m = document.querySelector(".mapstage").getBoundingClientRect(); return r.top >= m.bottom - 2 && r.top < innerHeight;`), "just under the map");
    // Chosen, it stays so whatever is drawn again: its description opened, a tick, on the card and
    // on its pin (M3).
    const chosen = () => run(`return [(document.querySelector(".stops .picked .tt") || {}).textContent, (document.querySelector(".live .pin.sel") || {getAttribute(){}}).getAttribute("aria-label")];`), santa = ["Miradouro de Santa Luzia", "Miradouro de Santa Luzia"];
    for(const what of [".tap", "[data-tick]", "[data-tick]", ".tap"]){
      await run(`document.querySelector(".stops .picked ${what}").click(); await new Promise(r => setTimeout(r, 350));`);
      assert.deepEqual(await chosen(), santa, "still chosen after " + what);
    }
    // A stop's number, in the list under the map: its pin.
    await run(`document.querySelector('.stops .nb[data-pin="0"]').click(); await new Promise(r => setTimeout(r, 200));`);
    assert.equal(await run(`return document.querySelector(".live .pin.sel").getAttribute("aria-label");`), "Praça do Comércio");
    // The day's row right under the bar and the map right under the row, staying there while
    // the list scrolls (M2, TM10): they do not move, not even at the start.
    const gap = `Math.abs(document.querySelector(".mapstage").getBoundingClientRect().top - document.querySelector(".dayrow").getBoundingClientRect().bottom) + Math.abs(document.querySelector(".dayrow").getBoundingClientRect().top - document.querySelector(".strip").getBoundingClientRect().bottom)`;
    await run(`window.scrollTo(0, 0); await new Promise(r => setTimeout(r, 150));`);
    assert.ok(await run(`return ${gap} < 1;`), "under the bar from the start");
    for(const y of [8, 40, 400]){
      await run(`window.scrollTo(0, ${y}); await new Promise(r => setTimeout(r, 120));`);
      assert.ok(await run(`return ${gap} < 1;`), "still under the bar at " + y);
    }
    await run(`window.scrollTo(0, 0);`);
    await mapTo(0);
  });

  await step("a stop's number shows it on the map: a tap opens it, the stop staying where it is; from its menu too (M3)", async () => {
    await run(`location.hash = "#day-1"; await new Promise(r => setTimeout(r, 200));`);
    await until("day 1", `document.querySelector('.nb[data-pin="2"]')`);
    await mapTo(0);
    const number = () => run(`document.querySelector('.nb[data-pin="2"]').click(); await new Promise(res => setTimeout(res, 200));`);
    // From wherever it is on the screen: it stays there, or, if the map would cover it, comes to
    // just under it, never further down; the map, half the screen or a third.
    const places = [];
    for(const [y, n] of [[0, 0], [0, 1], [0, 3], [300, 2]]){
      await mapTo(0);
      places.push(await run(`window.scrollTo(0, ${y}); await new Promise(r => setTimeout(r, 200)); const card = () => document.querySelectorAll(".stops .stop")[${n}].getBoundingClientRect().top, from = card(); let most = 0, go = true; const f = () => { most = Math.max(most, card()); if(go) requestAnimationFrame(f); }; requestAnimationFrame(f);
        document.querySelectorAll(".stops .stop")[${n}].querySelector(".nb[data-pin]").click(); await new Promise(r => setTimeout(r, 900)); go = false;
        const map = document.querySelector(".mapstage").getBoundingClientRect().bottom, to = card(); return {stays: from >= map ? Math.abs(to - from) < 2 : to >= map && to - map < 12, never: most <= Math.max(from, map + 12), size: document.querySelector("[data-map]").dataset.size, chosen: document.querySelectorAll(".stops .stop")[${n}].classList.contains("picked")};`));
    }
    assert.deepEqual(places.map(p => [p.stays, p.never, p.chosen]), Array(4).fill([true, true, true]), JSON.stringify(places));
    assert.deepEqual(places.map(p => p.size), ["1", "1", "2", "1"], "half the screen only where the stop stays clear of it");
    await mapTo(0);
    assert.equal(await run(`return document.querySelectorAll(".stops .picked").length;`), 0, "shut: none chosen");
    await run(`window.scrollTo(0, 0); ${A} await __acts.stop(document.querySelectorAll(".stops .stop")[1], "map"); await new Promise(r => setTimeout(r, 900));`);
    assert.deepEqual(await run(`return [document.querySelector("[data-map]").getAttribute("aria-pressed"), document.querySelector(".stops .picked .tt").textContent];`), ["true", "Lisbon Cathedral"], "from its menu");
    await mapTo(0);
    await number();
    await until("the pin of the third stop", `document.querySelector(".live .pin.sel") && document.querySelector(".live .pin.sel").getAttribute("aria-label") === "Miradouro de Santa Luzia"`);
    // The sketch: the badge of that stop pulses.
    await offline(true);
    await until("the sketch", `document.querySelector(".mapsvg")`);
    await number();
    assert.equal(await run(`return [...document.querySelectorAll(".mapsvg .badge.hit")].map(b => b.dataset.idx).join();`), "2");
    await offline(false);
    await mapTo(0);
  });

  await step("Directions start from the stop before; the first of a day from where the night was spent", async () => {
    await run(`location.hash = "#day-1"; await new Promise(r => setTimeout(r, 200));`);
    const dir = (title) => run(`const li = [...document.querySelectorAll(".stop")].find(li => li.querySelector(".tt").textContent.includes(${JSON.stringify(title)})); const a = [...li.querySelectorAll(".maplink")].find(a => a.textContent.startsWith("Directions")); return new URL(a.href).searchParams.get("origin");`);
    assert.equal(await dir("Praça do Comércio"), null, "the first stop of the trip: from where the phone is");
    assert.equal(await dir("Lisbon Cathedral"), "Praça do Comércio Lisboa");
    await run(`location.hash = "#day-2"; await new Promise(r => setTimeout(r, 200));`);
    assert.equal(await dir("Mosteiro dos Jerónimos"), "Baixa, Lisboa", "the hotel of the night before");
    await run(`location.hash = "#day-1"; await new Promise(r => setTimeout(r, 200));`);
  });

  await step("the dark theme can be chosen and survives a reload; the map stays light (R11)", async () => {
    const bg = () => run(`return getComputedStyle(document.body).backgroundColor;`);
    const light = await bg();
    await run(`location.hash = "#me";`);
    await until("the trips page", `document.querySelector('[data-theme-choice="dark"]')`);
    await click('[data-theme-choice="dark"]');
    assert.equal(await run(`return document.documentElement.dataset.theme;`), "dark");
    const dark = await bg();
    assert.notEqual(dark, light);
    await reload();
    assert.equal(await run(`return document.documentElement.dataset.theme;`), "dark");
    assert.equal(await bg(), dark);
    await run(`location.hash = "#day-1";`);
    await until("day 1", `document.querySelector("[data-map]")`);
    await mapTo(2);
    await until("the map", `document.querySelector(".live .maplibregl-map")`);
    assert.equal(await run(`return document.querySelector(".live.dark");`), null, "the map is not darkened");
    assert.equal(await run(`return getComputedStyle(document.querySelector(".live")).colorScheme;`), "light");
    await mapTo(0);
    await run(`location.hash = "#me";`);
    await until("the trips page", `document.querySelector('[data-theme-choice="auto"]')`);
    await click('[data-theme-choice="auto"]');
    assert.equal(await run(`return document.documentElement.dataset.theme === undefined;`), true);
    assert.equal(await bg(), light);
  });

  // Invented place link, in the shape Google Maps gives on a computer: name, address, position.
  const PLACE = "https://www.google.com/maps/place/Pastelaria+Exemplo,+Rua+Augusta+10,+Lisboa/@38.7101,-9.1375,18z/data=!4m6!3m5!1s0x0:0x0!8m2!3d38.71012!4d-9.13751";
  const fill = (sel, value) => run(`const el = document.querySelector(${JSON.stringify(sel)}); el.value = ${JSON.stringify(value)}; el.dispatchEvent(new Event("change", {bubbles: true}));`);
  const submit = () => run(`document.querySelector("dialog.sheet[open] form").requestSubmit(); await new Promise(r => setTimeout(r, 400));`);
  const stopTitles = () => run(`return [...document.querySelectorAll(".stop .tt")].map(h => h.textContent);`);
  const sendFile = trip => run(`const dt = new DataTransfer(); dt.items.add(new File([${JSON.stringify(JSON.stringify(trip))}], "from-a-friend.json")); const f = document.getElementById("file"); f.files = dt.files; f.dispatchEvent(new Event("change")); await new Promise(r => setTimeout(r, 600));`);
  const answer = id => run(`document.querySelector('dialog.ask [data-answer="${id}"]').click(); await new Promise(r => setTimeout(r, 600));`);
  let otherPhone = null;
  const versionOnPhone = () => run(`return await new Promise(r => { const q = indexedDB.open("travel-in-my-pocket"); q.onsuccess = () => { const g = q.result.transaction("trips").objectStore("trips").get("demo-lisbon"); g.onsuccess = () => r(g.result.trip.version); }; });`);

  await step("the + button adds a stop from a Google Maps link, in time order, as a new version", async () => {
    await run(`location.hash = "#day-1";`);
    await until("day 1", `document.querySelectorAll(".stop").length === 6`);
    const before = await versionOnPhone();
    // On a phone (no mouse) the form opens without the keyboard (SH6); with a mouse, ready to type.
    const opened = fine => run(`const real = window.matchMedia; window.matchMedia = q => q === "(pointer: fine)" ? {matches: ${fine}} : real.call(window, q);
      document.querySelector("[data-add-stop]").click(); window.matchMedia = real; return document.activeElement && document.activeElement.id;`);
    assert.notEqual(await opened(false), "stop-title", "a phone: no keyboard on its own");
    await run(`document.querySelector("dialog.sheet[open]").close(); await new Promise(r => setTimeout(r, 50));`);
    assert.equal(await opened(true), "stop-title", "a mouse: the name ready");
    await until("the form", `document.querySelector("dialog.sheet[open]")`);
    // A row opened (TM6): the sheet takes its new shape at once and moves to it (a move,
    // nothing laid out again while it moves), the row fading in; the one open before closes.
    await run(`await new Promise(r => setTimeout(r, 350));`);
    assert.equal(await run(`const d = document.querySelector("dialog.sheet[open]"); d.querySelector('.dhead[aria-controls="row-type"]').click(); return d.querySelector("#row-type").getAnimations().length;`), 1, "it fades in");
    assert.equal(await run(`return document.querySelector("dialog.sheet[open]").getAnimations().every(a => !a.effect.getKeyframes().some(k => k.height));`), true, "no height moves");
    await run(`await new Promise(r => setTimeout(r, 350)); document.querySelector('dialog.sheet[open] .dhead[aria-controls="row-cost"]').click();`);
    assert.deepEqual(await run(`const d = document.querySelector("dialog.sheet[open]"); return [d.querySelector("#row-type").hidden, d.querySelector("#row-cost").hidden];`), [false, false], "the one before, in sight, stays open");
    await run(`await new Promise(r => setTimeout(r, 350)); document.querySelector('dialog.sheet[open] .dhead[aria-controls="row-cost"]').click();`);
    await run(`await new Promise(r => setTimeout(r, 350));`);
    await fill("#stop-title", PLACE);
    assert.deepEqual(await run(`return [document.getElementById("stop-title").value.slice(0, 27), document.querySelector(".hit b").textContent];`), ["https://www.google.com/maps", "Pastelaria Exemplo"], "the link stays, its place under it (ST1)");
    await run(`document.querySelector("[data-hit]").click();`);
    assert.equal(await run(`return document.getElementById("stop-title").value;`), "Pastelaria Exemplo");
    assert.match(await run(`return document.querySelector("[data-pos]").textContent;`), /38\.71012, -9\.13751/);
    // The time in a window of its own (TI1), never the browser's field: cancelled, as it was;
    // written with the keyboard; what the day has there said before Set (TI4).
    assert.equal(await run(`return document.querySelector('input[type="time"]');`), null);
    const clock = () => run(`const d = document.querySelector("dialog.clock[open]"); return d && [d.querySelector("[data-yes]").textContent, [...d.querySelectorAll(".clock-tell p")].map(p => [...p.children].map(c => c.textContent).filter(Boolean).join(" ")), d.querySelectorAll(".clock-bar b").length];`);
    const write = async (wheel, digits) => { await run(`document.querySelector('dialog.clock [data-wheel="${wheel}"]').focus();`); for(const k of digits) await page("Input.dispatchKeyEvent", {type: "keyDown", key: k, text: k}); await new Promise(r => setTimeout(r, 250)); };
    const was = await run(`return document.getElementById("stop-time").value;`);
    assert.match(was, /^\d\d:\d[05]$/, "now, to five minutes");
    await touch("#stop-time");
    await until("the clock", `document.querySelector("dialog.clock[open]")`);
    await write("hh", "11"); await write("mm", "45");
    assert.deepEqual(await clock(), ["Set 11:45", ["3 Miradouro de Santa Luzia 11:45 650 m", "4 Castelo de São Jorge 12:30 550 m · 45 min", "Two stops at the same hour"], 6]);
    await touch("dialog.clock [data-no]");
    assert.deepEqual(await run(`return [document.getElementById("stop-time").value, !!document.querySelector("dialog.clock"), !!document.querySelector("dialog.sheet[open]")];`), [was, false, true], "cancelled: as it was");
    await touch("#stop-time");
    await until("the clock", `document.querySelector("dialog.clock[open]")`);
    await write("hh", "12"); await write("mm", "15");
    assert.deepEqual(await clock(), ["Set 12:15", ["3 Miradouro de Santa Luzia 11:45 650 m · 30 min", "4 Castelo de São Jorge 12:30 550 m · 15 min"], 6]);
    await touch("dialog.clock [data-yes]");
    assert.deepEqual(await run(`return [document.getElementById("stop-time").value, document.getElementById("stop-time").textContent, document.activeElement.id];`), ["12:15", "12:15", "stop-time"]);
    // A tap takes it, another on the same one takes it away.
    const way = () => run(`return document.querySelector('[data-travel][aria-pressed="true"]')?.dataset.travel || "";`), tap = () => run(`document.querySelector('[data-travel="metro"]').click();`);
    assert.deepEqual([await way(), await tap().then(way), await tap().then(way), await tap().then(way)], ["", "metro", "", "metro"]);
    await submit();
    assert.deepEqual((await stopTitles()).slice(2, 5), ["Miradouro de Santa Luzia", "Pastelaria Exemplo", "Castelo de São Jorge"]);
    const after = await versionOnPhone();
    assert.notEqual(after.id, before.id);
    assert.deepEqual(after.parents, [before.id]);
    assert.match(await run(`return document.getElementById("toast").textContent;`), /^Stop added$/);
    assert.equal(await run(`return document.querySelectorAll(".stop .sign:not([data-kind])").length;`), 1);
  });

  await step("a stop can be edited, moved to another day with its tick, and deleted", async () => {
    await click('[data-tick]', 3);   // the new stop, ticked
    await run(`${A} await __acts.openStop(${liOf("Pastelaria Exemplo")});`);
    await atOnce(run, `document.querySelector('.smenu [data-id="edit"]').click()`, "a stop's form");
    assert.equal(await run(`return document.getElementById("stop-title").value;`), "Pastelaria Exemplo");
    await run(`document.getElementById("stop-day").value = "1"; document.getElementById("stop-day").dispatchEvent(new Event("change"));`);
    await submit();
    assert.ok(!(await stopTitles()).includes("Pastelaria Exemplo"));
    await run(`location.hash = "#day-2";`);
    await until("day 2", `[...document.querySelectorAll(".stop .tt")].some(h => h.textContent === "Pastelaria Exemplo")`);
    assert.equal(await run(`return ${liOf("Pastelaria Exemplo")}.classList.contains("done");`), true, "the tick moved with it");
    await stopAct(liOf("Pastelaria Exemplo"), "edit");
    await until("the form", `document.querySelector("dialog.sheet[open] #stop-title")`);
    // To delete is in its ⋯, not in its form (SM7): asked first, and Cancel keeps it.
    assert.equal(await run(`const d = document.querySelector("dialog.sheet[open]"), n = d.querySelectorAll("[data-delete], .danger").length; d.querySelector("[data-close]").click(); await new Promise(r => setTimeout(r, 300)); return n;`), 0);
    await stopAct(liOf("Pastelaria Exemplo"), "delete");
    await until("the question", `document.querySelector("dialog.ask[open]")`);
    assert.equal(await run(`return document.querySelector("dialog.ask h2").textContent;`), "Delete this stop?");
    assert.equal(await run(`return document.activeElement.dataset.answer;`), "no", "the safe button has the focus");
    await run(`document.querySelector('dialog.ask [data-answer="no"]').click(); await new Promise(r => setTimeout(r, 200));`);
    assert.ok(!(await run(`return !!document.querySelector("dialog[open]");`)) && (await stopTitles()).includes("Pastelaria Exemplo"));
    await stopAct(liOf("Pastelaria Exemplo"), "delete");
    await until("the question", `document.querySelector("dialog.ask[open]")`);
    await run(`document.querySelector('dialog.ask [data-answer="yes"]').click(); await new Promise(r => setTimeout(r, 400));`);
    assert.ok(!(await stopTitles()).includes("Pastelaria Exemplo"));
  });

  await step("a short link keeps the link, has no position, and says what to add", async () => {
    await run(`location.hash = "#day-1";`);
    await until("day 1", `document.querySelector("[data-add-stop]")`);
    await run(`document.querySelector("[data-add-stop]").click();`);
    await until("the form", `document.querySelector("dialog.sheet[open]")`);
    await fill("#stop-title", "https://maps.app.goo.gl/AbCdEfGh123456789?g_st=ac");
    assert.match(await run(`return document.querySelector("[data-src-note]").textContent;`), /Short Google Maps link/);
    await fill("#stop-title", "Tram 28");
    // The button beside the name is level with the field; a name of two lines grows below, the button stays.
    const level = () => run(`const f = document.getElementById("stop-title").getBoundingClientRect(), b = document.querySelector("[data-search]").getBoundingClientRect(); return [Math.abs(f.top - b.top) <= 1, Math.abs(f.bottom - b.bottom) <= 1];`);
    const typed = v => run(`const f = document.getElementById("stop-title"); f.value = ${JSON.stringify(v)}; f.dispatchEvent(new Event("input", {bubbles: true}));`);
    await typed("Tram 28");
    assert.deepEqual(await level(), [true, true]);
    await typed("A name so long that it goes on the line below the first");
    assert.deepEqual(await level(), [true, false]);
    await typed("Tram 28");
    assert.deepEqual(await level(), [true, true]);
    // A part of the day instead of the clock (T1), on the same line (TI6): seven, one tap; the line, wider than
    // the sheet, fades where it goes on, as the days' (ST2).
    const line = () => run(`const l = document.querySelector("[data-time-line]"), on = l.querySelector('[aria-pressed="true"]'), b = on.getBoundingClientRect(), r = l.getBoundingClientRect(), m = getComputedStyle(l);
      return {on: on.textContent, one: new Set([...l.querySelectorAll("button")].map(x => x.offsetTop)).size, left: l.classList.contains("edge-l"), right: l.classList.contains("edge-r"), fades: (m.maskImage || m.webkitMaskImage) !== "none", whole: b.left >= r.left - 1 && b.right <= r.right + 1, clock: document.getElementById("stop-time").textContent, pressed: l.querySelectorAll('[aria-pressed="true"]').length};`);
    const first = await line();
    assert.match(first.on, /^\d\d:\d\d$/);
    assert.deepEqual([first.one, first.left, first.right, first.fades, first.whole, first.pressed], [1, false, true, true, true, 1]);
    assert.equal(await run(`return [...document.querySelectorAll("[data-part]")].map(b => b.dataset.part).join();`), "sunrise,morning,midday,afternoon,sunset,evening,night");
    await run(`document.querySelector('[data-part="night"]').click(); await new Promise(r => requestAnimationFrame(r));`);
    const night = await line();
    assert.deepEqual([night.on, night.left, night.right, night.whole, night.clock, night.pressed], ["Night", true, false, true, "Time", 1], "at its end: it fades on the left only");
    // The wheels opened and cancelled: the part stays; set, the time takes its place.
    await touch("#stop-time");
    await until("the clock", `document.querySelector("dialog.clock[open]")`);
    await touch("dialog.clock [data-no]");
    assert.equal((await line()).on, "Night");
    await touch("#stop-time");
    await until("the clock", `document.querySelector("dialog.clock[open]")`);
    await touch("dialog.clock [data-yes]");
    assert.match((await line()).on, /^\d\d:\d\d$/);
    await run(`document.querySelector('[data-part="evening"]').click(); await new Promise(r => requestAnimationFrame(r));`);
    if(process.env.E2E_SHOTS) await new Promise(r => setTimeout(r, 200));
    const evening = await line();
    assert.deepEqual([evening.on, evening.whole], ["Evening", true]);
    await submit();
    const tram = `[...document.querySelectorAll(".stop")].find(li => li.querySelector(".tt").textContent === "Tram 28")`;
    assert.equal(await run(`return ${tram}.querySelector(".maplink").href;`), "https://maps.app.goo.gl/AbCdEfGh123456789?g_st=ac");
    // Shown by its name, with its sign (T2, T3); a word of before (the example's "Evening") too.
    assert.equal(await run(`const tm = ${tram}.querySelector(".when .tm.part"); return tm && tm.querySelector("svg") && tm.textContent;`), "Evening");
    assert.equal(await run(`return [...document.querySelectorAll(".when .tm.part")].filter(tm => tm.textContent === "Evening").length;`), 2, "the example's \"Evening\" as a part too");
  });

  await step("the stop form: a name searched, places around the day, the first taken; the day as chips; moving says what to know first (ST1–ST6)", async () => {
    await run(`location.hash = "#day-1";`);
    await until("day 1", `document.querySelector("[data-add-stop]")`);
    await run(`window.__geo2 = []; const real = window.fetch; window.fetch = (u, o) => /photon\.komoot|cartociudad/.test(String(u)) ? Promise.resolve(new Response("{}")) : String(u).includes("nominatim") ? (window.__geo2.push(String(u)), Promise.resolve(new Response(JSON.stringify([
      {lat: "38.6975", lon: "-9.2032", category: "amenity", type: "cafe", name: "Pastéis de Belém", display_name: "Pastéis de Belém, 84, Rua de Belém, Belém, Lisboa, 1300-085, Portugal", address: {road: "Rua de Belém", house_number: "84", city_district: "Belém", city: "Lisboa", postcode: "1300-085", country: "Portugal", country_code: "pt"}},
      {lat: "41.15", lon: "-8.61", category: "shop", type: "bakery", name: "Pastelaria Belém", display_name: "Pastelaria Belém, Rua Exemplo, Porto, Portugal", address: {road: "Rua Exemplo", city: "Porto", country: "Portugal", country_code: "pt"}}])))) : real(u, o);`);
    await run(`document.querySelector("[data-add-stop]").click();`);
    await until("the form", `document.querySelector("dialog.sheet[open] [data-search]")`);
    // The name as on the sign: small, and only if asked (ST1).
    assert.equal(await run(`return document.querySelector("[data-local-field]").hidden && !document.querySelector("[data-local-add]").hidden;`), true);
    // Nothing leaves while typing; Search asks once, for three places, around the day.
    await run(`const f = document.getElementById("stop-title"); f.value = "pasteis de belem"; f.dispatchEvent(new Event("input", {bubbles: true}));`);
    assert.equal(await run(`return window.__geo2.length;`), 0, "not while typing");
    await run(`document.querySelector("[data-search]").click();`);
    await until("the places", `document.querySelectorAll("dialog.sheet[open] [data-hit]").length === 2`, 10000);
    assert.equal(new URL(await run(`return window.__geo2[0];`)).searchParams.get("limit"), "3");
    assert.deepEqual(await run(`return [...document.querySelectorAll(".hit")].map(r => [r.querySelector("b").textContent, r.querySelector("[data-hit]").getAttribute("aria-pressed")]);`), [["Pastéis de Belém", "false"], ["Pastelaria Belém", "false"]]);
    assert.match(await run(`return document.querySelectorAll(".hit .km")[1].textContent;`), /^\d+ km$/, "how far, for the one in another town");
    assert.equal(await run(`return document.querySelector("[data-hit-map]").hidden;`), false, "the first shown on the small map");
    assert.equal(await run(`return document.getElementById("stop-title").value;`), "pasteis de belem", "nothing taken yet");
    // Its box takes it: name and kind; the map closes, only it stays; again, the others back.
    await run(`document.querySelector('[data-hit="0"]').click();`);
    assert.equal(await run(`return document.getElementById("stop-title").value;`), "Pastéis de Belém");
    assert.equal(await run(`return document.querySelector('[data-v="type"]').textContent;`), "Food", "and its kind, shown in its row");
    assert.deepEqual(await run(`return [document.querySelectorAll(".hit").length, document.querySelector("[data-hit-map]").hidden, document.querySelector('[data-hit="0"]').getAttribute("aria-pressed")];`), [1, true, "true"]);
    await run(`document.querySelector('[data-hit="0"]').click();`);
    assert.equal(await run(`return document.querySelectorAll(".hit").length;`), 2, "its box again: the others back");
    await run(`document.querySelector('[data-hit="0"]').click();`);
    // Nothing in the sheet wider than the screen once the place is in its rows (Android, 25 November).
    assert.deepEqual(await run(`const d = document.querySelector("dialog.sheet[open]"); return [...d.querySelectorAll(".sheet-form > *, .srow, .dhead, .hit, .daychips")].filter(e => e.getBoundingClientRect().right > d.getBoundingClientRect().right + 1).map(e => e.className);`), []);
    // The day as chips; the button says where it goes; a new day says so (ST2, ST4, ST6).
    assert.equal(await run(`return document.querySelector("dialog.sheet[open] [data-go]").textContent;`), "Add to Fri 14");
    // Its days called as in the row at the top (TM10).
    assert.deepEqual(await run(`return [...document.querySelectorAll("[data-day-chip]")].map(b => b.innerText.replace(/\\s+/g, " ").toUpperCase());`), [...await run(`return [...document.querySelectorAll("#days .dchip:not(.info)")].map(b => b.innerText.replace(/\\s+/g, " ").toUpperCase());`), "TUE +"]);
    await run(`document.querySelector('[data-day-chip="4"]').click();`);
    assert.equal(await run(`return document.querySelector("dialog.sheet[open] [data-go]").textContent;`), "Add to a new day, Tue 18");
    assert.match(await run(`return document.querySelector("[data-new-day]").textContent;`), /a new day after the last/);
    await run(`document.querySelector("dialog.sheet[open] [data-close]").click(); await new Promise(r => setTimeout(r, 200));`);
    // Moving a stop closed on Sundays and booked, to Sunday: said before, nothing blocks (ST5).
    await stopAct(`document.querySelectorAll(".stop")[0]`, "edit");
    await until("its form", `document.querySelector("dialog.sheet[open] [data-day-chip]")`);
    assert.equal(await run(`return document.querySelector("dialog.sheet[open] [data-warns]").hidden;`), true, "nothing to know where it is");
    await run(`document.querySelector('[data-closed="sun"]').click(); document.querySelector('[data-booking="booked"]').click(); document.querySelector('[data-day-chip="2"]').click();`);
    assert.deepEqual(await run(`return [...document.querySelectorAll("[data-warns] p")].map(p => p.textContent);`),
      ["Moving to Sunday, May 16", "Closed on Sunday.", "Booked: check the booking is for this day."]);
    assert.equal(await run(`return document.querySelector("dialog.sheet[open] [data-go]").textContent;`), "Move to Sun 16");
    assert.equal(await run(`return document.querySelector('[data-v="booking"]').textContent;`), "Done", "the row says its value");
    await run(`document.querySelector("dialog.sheet[open] [data-close]").click(); await new Promise(r => setTimeout(r, 200));`);
  });

  await step("I'm here: with nothing written, my position and the places around, the likeliest first; one taken, its name on the sign too (ST9)", async () => {
    await run(`location.hash = "#day-1";`);
    await until("day 1", `document.querySelector("[data-add-stop]")`);
    await page("Browser.grantPermissions", {origin: await run(`return location.origin;`), permissions: ["geolocation"]});
    // The phone's first answer is rough and far, as it often is; the good one comes after.
    await page("Emulation.setGeolocationOverride", {latitude: 38.705, longitude: -9.21, accuracy: 700});
    // No request leaves the test: invented places.
    await run(`const f = (osm_id, name, osm_key, osm_value, lat) => ({geometry: {coordinates: [-9.2032, lat]}, properties: {osm_type: "N", osm_id, name, osm_key, osm_value, street: "Rua Exemplo", housenumber: String(osm_id)}});
      const near = en => [f(1, "Loja Exemplo", "shop", "gift", 38.69752), f(2, en ? "Example Museum" : "例の美術館", "tourism", "museum", 38.6977), f(3, "Taberna Exemplo", "amenity", "restaurant", 38.69765), f(4, "Bica", "amenity", "drinking_water", 38.6975), f(5, "Café Exemplo", "amenity", "cafe", 38.6978), f(6, "Banco Exemplo", "amenity", "bank", 38.6978), f(7, "Hotel Exemplo", "tourism", "hotel", 38.6979)];
      const real = window.fetch; window.fetch = (u, o) => { const s = String(u); return s.includes("photon.komoot") ? Promise.resolve(new Response(JSON.stringify({features: near(s.includes("lang=en"))}))) : s.includes("nominatim") ? Promise.resolve(new Response(JSON.stringify({address: {road: "Rua Exemplo", house_number: "8", city: "Lisboa", country: "Portugal"}}))) : real(u, o); };
      document.querySelector("[data-add-stop]").click();`);
    await until("the form", `document.querySelector("dialog.sheet[open] [data-search]")`);
    const word = () => run(`return document.querySelector("[data-search]").textContent;`), type = v => run(`const f = document.getElementById("stop-title"); f.value = ${JSON.stringify(v)}; f.dispatchEvent(new Event("input", {bubbles: true}));`);
    assert.equal(await word(), "I'm here");
    const wide = await run(`return document.getElementById("stop-title").offsetWidth;`);
    await type("p");
    assert.deepEqual([await word(), await run(`return document.getElementById("stop-title").offsetWidth;`)], ["Search", wide], "the field keeps its width");
    await type("");
    await run(`document.querySelector("[data-search]").click();`);
    await until("how rough it is", `/within 700 m so far/.test(document.querySelector("[data-src-note]").textContent)`, 10000);
    assert.equal(await run(`return document.querySelectorAll("dialog.sheet[open] .hit").length;`), 0, "nothing offered from there");
    await page("Emulation.setGeolocationOverride", {latitude: 38.6975, longitude: -9.2032, accuracy: 10});
    await until("the places", `document.querySelectorAll("dialog.sheet[open] .hit").length === 5`, 10000);
    const rows = () => run(`return [...document.querySelectorAll(".hit")].map(h => [h.querySelector("b").textContent, h.querySelector(".km") ? h.querySelector(".km").textContent : ""]);`);
    assert.deepEqual(await rows(), [["My position", ""], ["Example Museum", "22 m"], ["Taberna Exemplo", "17 m"], ["Loja Exemplo", "2 m"], ["Café Exemplo", "33 m"]]);
    await run(`document.querySelector("[data-hit-more]").click();`);
    assert.deepEqual((await rows()).slice(5).map(r => r[0]), ["Hotel Exemplo", "Banco Exemplo"], "the others, without the fountain");
    const form = () => run(`return [document.getElementById("stop-title").value, document.getElementById("stop-local").value, document.querySelector("[data-pos]").textContent.slice(0, 18)];`);
    await run(`document.querySelector('[data-hit="1"]').click();`);
    assert.deepEqual(await form(), ["Example Museum", "例の美術館", "38.69770, -9.20320"]);
    await run(`document.querySelector('[data-hit="1"]').click();`);
    assert.deepEqual((await form()).slice(0, 2), ["", ""], "its box again: the form as it was");
    await run(`document.querySelector('[data-hit="0"]').click();`);
    assert.deepEqual(await form(), ["Rua Exemplo 8", "", "38.69750, -9.20320"], "my position, called by its street");
    await run(`document.querySelector("dialog.sheet[open] [data-close]").click();`);
    await page("Emulation.clearGeolocationOverride");
    await reload();
  });

  await step("a message over an open sheet can be touched; a new version of the app waits for the sheet to close, and is on You (UP1–UP3)", async () => {
    await reload();
    await run(`location.hash = "#day-1";`);
    await until("day 1", `document.querySelector("[data-add-stop]")`);
    await run(`document.querySelector("[data-add-stop]").click();`);
    await until("the form", `document.querySelector("dialog.sheet[open] #stop-title")`);
    await fill("#stop-title", "Not saved yet");
    // Any message with a button, over the sheet: a real tap reaches it.
    await run(`window.__done = 0; (await import(new URL("js/ui/message.js", location.href))).toast("Done.", {label: "Undo", run: () => { window.__done++; }});`);
    await new Promise(r => setTimeout(r, 400));
    await touch("#toast .act");
    assert.deepEqual(await run(`return [window.__done, document.getElementById("toast").hidden, !!document.querySelector("dialog.sheet[open]")];`), [1, true, true], "its button works, the sheet stays");
    // A message with nothing to tap goes at the first thing done elsewhere, once it could be
    // seen; one with a button stays (W6).
    const said = () => run(`return document.getElementById("toast").hidden;`), say = o => run(`(await import(new URL("js/ui/message.js", location.href))).toast("Stop saved"${o});`);
    await say(""); await touch("dialog.sheet[open] h2");
    assert.equal(await said(), false, "a touch as it comes: still there, to be seen");
    await new Promise(r => setTimeout(r, 800));
    assert.equal(await said(), true, "then gone, long before its four seconds");
    await say(""); await new Promise(r => setTimeout(r, 700)); assert.equal(await said(), false);
    await touch("dialog.sheet[open] h2"); assert.equal(await said(), true, "at once");
    await say(`, {label: "Undo", run: () => {}}`); await new Promise(r => setTimeout(r, 700)); await touch("dialog.sheet[open] h2");
    assert.equal(await said(), false, "an Undo stays");
    await touch("#toast .x");
    // The app published again meanwhile: downloaded, not offered over the form.
    newerApp("9.9.9+test");
    await run(`await (await navigator.serviceWorker.getRegistration()).update();`);
    await until("downloaded", `(await navigator.serviceWorker.getRegistration()).waiting`, 30000);
    await new Promise(r => setTimeout(r, 900));
    assert.deepEqual(await run(`return [document.getElementById("toast").hidden, document.getElementById("stop-title").value];`), [true, "Not saved yet"]);
    // The sheet closed: offered, back on the page.
    await run(`document.querySelector("dialog.sheet[open] [data-close]").click();`);
    await until("offered", `!document.getElementById("toast").hidden && /New version available/.test(document.getElementById("toast").textContent)`, 5000);
    assert.equal(await run(`return document.getElementById("toast").parentNode === document.body;`), true);
    await touch("#toast .x");
    // Later, from You: which one, and Update; the page loads again with it.
    await run(`location.hash = "#me";`);
    await until("the new version on You", `/New version ready: 9\\.9\\.9/.test((document.querySelector(".newver") || {}).textContent)`);
    await run(`window.__before = true;`);
    await touch('[data-act="update-now"]');
    await until("loaded again", `!window.__before && document.querySelector('[data-act="update-look"]')`, 20000);
    assert.match(await run(`return document.querySelector(".about").textContent;`), /Version 9\.9\.9\s*test/, "the version running");
    await touch('[data-act="update-look"]');
    await until("nothing newer", `/You have the latest version/.test(document.getElementById("toast").textContent)`, 10000);
    // Back to the version the steps after expect.
    newerApp("dev");
    await run(`window.__before = true; const r = await navigator.serviceWorker.getRegistration(); await r.update();`);
    await until("downloaded", `(await navigator.serviceWorker.getRegistration()).waiting`, 30000);
    await run(`(await navigator.serviceWorker.getRegistration()).waiting.postMessage("skip-waiting");`);
    await until("loaded again", `!window.__before && /Version dev/.test((document.querySelector(".about") || {}).textContent)`, 20000);
  });

  await step("an address shared on its own is searched around the trip; the pin can be put on a map", async () => {
    await run(`location.hash = "#day-1";`);
    await until("day 1", `document.querySelector("[data-add-stop]")`);
    // No request leaves the test: Nominatim answers from here.
    await run(`window.__geo = []; const real = window.fetch; window.fetch = (u, o) => /photon\.komoot|cartociudad/.test(String(u)) ? Promise.resolve(new Response("{}")) : String(u).includes("nominatim") ? (window.__geo.push(String(u)), Promise.resolve(new Response('[{"lat":"38.71","lon":"-9.1366","category":"tourism","type":"museum"}]'))) : real(u, o);`);
    await run(`document.querySelector("[data-add-stop]").click();`);
    await until("the form", `document.querySelector("dialog.sheet[open]")`);
    assert.equal(await run(`return getComputedStyle(document.documentElement).overflow;`), "hidden", "the page under the form does not scroll");
    await fill("#stop-title", "Rua Augusta, 24https://maps.app.goo.gl/AbCdEfGh123456789?g_st=ac");
    // The place offered under the field, which keeps what was pasted; its box takes it (ST1).
    await until("the place, on the small map", `document.querySelector(".hit [data-hit-show]") && !document.querySelector("[data-hit-map]").hidden`);
    assert.deepEqual(await run(`return [document.getElementById("stop-title").value.slice(0, 20), document.querySelector(".hit b").textContent];`), ["Rua Augusta, 24https", "Rua Augusta, 24"]);
    await run(`document.querySelector("[data-hit]").click();`);
    assert.equal(await run(`return document.getElementById("stop-title").value;`), "Rua Augusta, 24");
    assert.match(await run(`return document.querySelector("[data-pos]").textContent;`), /38\.71000, -9\.13660 · Nominatim/);
    assert.equal(await run(`return document.querySelector('[data-type][aria-pressed="true"]').dataset.type;`), "museum", "the kind of place OpenStreetMap gave");
    const url = new URL(await run(`return window.__geo[0];`));
    assert.equal(url.searchParams.get("q"), "Rua Augusta, 24");
    assert.equal(url.searchParams.get("bounded"), "1");
    const [w, n, e, so] = url.searchParams.get("viewbox").split(",").map(Number);
    assert.ok(w < -9.14 && e > -9.13 && so < 38.71 && n > 38.72, "the box is around the day's stops in Lisbon");
    await run(`document.querySelector("[data-pick]").click();`);
    await until("the map in the form", `document.querySelector(".live.pick.maplibregl-map") && document.querySelector(".live.pick .pickpin")`);
    await run(`const m = document.querySelector(".live.pick .maplibregl-canvas"), r = m.getBoundingClientRect(), at = {bubbles: true, clientX: r.left + r.width / 2 + 40, clientY: r.top + r.height / 2 + 30, button: 0};
      for(const type of ["mousedown", "mouseup", "click"]) m.dispatchEvent(new MouseEvent(type, at));`);
    await until("a position put by hand", `/placed on the map/.test(document.querySelector("[data-pos]").textContent)`);
    assert.notEqual(await run(`return document.querySelector("[data-pos]").textContent;`), "38.71000, -9.13660 · placed on the map");
    await run(`document.querySelector("dialog.sheet [data-close]").click();`);
    assert.equal(await run(`return getComputedStyle(document.documentElement).overflow;`), "visible");
    await reload();
  });

  await step("a link pasted stays in the field, its place offered under it; without a position, taken all the same or put on the map; Search searches again (ST1)", async () => {
    await run(`location.hash = "#day-1";`);
    await until("day 1", `document.querySelector("[data-add-stop]")`);
    await run(`window.__geo3 = 0; window.__say = []; const real = window.fetch; window.fetch = (u, o) => /photon\.komoot|cartociudad/.test(String(u)) ? Promise.resolve(new Response("{}")) : String(u).includes("nominatim") ? (window.__geo3++, Promise.resolve(new Response(JSON.stringify(window.__say)))) : real(u, o);`);
    const link = "https://www.google.com/maps/place/Loja+Exemplo,+Rua+Exemplo+5,+1100-005+Lisboa,+Portugal/data=!4m2!3m1!1s0x0:0x0";
    const box = () => run(`const h = document.querySelector("dialog.sheet[open] .hit"); return h && [h.querySelector("b").textContent, h.querySelector(".state") ? h.querySelector(".state").textContent : "", h.querySelector("[data-hit]").getAttribute("aria-pressed"), !!h.querySelector("[data-hit-pick]")];`);
    const field = () => run(`return document.getElementById("stop-title").value;`);
    await run(`document.querySelector("[data-add-stop]").click();`);
    await until("the form", `document.querySelector("dialog.sheet[open] [data-search]")`);
    await fill("#stop-title", link);
    assert.deepEqual(await box(), ["Loja Exemplo", "Looking for the position…", "false", false]);
    await until("not found", `document.querySelector("dialog.sheet[open] .hit.none")`, 15000);
    assert.deepEqual(await box(), ["Loja Exemplo", "Position not found", "false", true]);
    assert.equal(await field(), link, "the link is still there");
    // Searched again: found this time, on the small map; taken, then put back.
    const asked = await run(`window.__say = [{lat: "38.7105", lon: "-9.1366", category: "shop", type: "gift", address: {house_number: "5", road: "Rua Exemplo", postcode: "1100-005", country_code: "pt"}}]; return window.__geo3;`);
    await run(`document.querySelector("[data-search]").click();`);
    await until("found", `document.querySelector("dialog.sheet[open] .hit [data-hit-show]")`, 15000);
    assert.ok(await run(`return window.__geo3;`) > asked, "Search asked again");
    assert.deepEqual(await box(), ["Loja Exemplo", "", "false", false]);
    await run(`document.querySelector("[data-hit]").click();`);
    assert.deepEqual([await field(), await run(`return document.querySelector("[data-pos]").textContent.startsWith("38.71050");`)], ["Loja Exemplo", true]);
    await run(`document.querySelector("[data-hit]").click();`);
    assert.deepEqual([await field(), await run(`return document.querySelector("[data-pos]").textContent.startsWith("38.71050");`)], [link, false], "the form as it was");
    // Another, found nowhere: put on the map by hand from its row.
    await run(`window.__say = [];`);
    await fill("#stop-title", link.replace("Exemplo+5", "Exemplo+6"));
    await until("not found", `document.querySelector("dialog.sheet[open] .hit.none")`, 15000);
    await run(`document.querySelector("[data-hit-pick]").click();`);
    await until("the map to put it on", `document.querySelector(".live.pick.maplibregl-map") && document.querySelector(".live.pick .pickpin")`);
    await run(`const m = document.querySelector(".live.pick .maplibregl-canvas"), r = m.getBoundingClientRect(), at = {bubbles: true, clientX: r.left + r.width / 2 + 40, clientY: r.top + r.height / 2 + 30, button: 0};
      for(const type of ["mousedown", "mouseup", "click"]) m.dispatchEvent(new MouseEvent(type, at));`);
    await until("a position put by hand", `/placed on the map/.test(document.querySelector("[data-pos]").textContent)`);
    assert.deepEqual(await box(), ["Loja Exemplo", "", "true", false]);
    await run(`document.querySelector("dialog.sheet[open] [data-close]").click();`);
    await reload();
  });

  let saved = null;
  await step("the trip is saved as a file with its version, and Trips stops asking", async () => {
    await run(`location.hash = "#trips";`);
    await until("the trips page", `document.querySelector('[data-act="trip-menu"][data-id="demo-lisbon"]')`);
    assert.equal(await run(`return !!document.querySelector(".tripcard [data-unsaved]");`), true);
    await run(`window.__files = []; const make = URL.createObjectURL.bind(URL); URL.createObjectURL = b => { window.__files.push(b); return make(b); }; HTMLAnchorElement.prototype.click = function(){ window.__name = this.download; };`);
    // As Chrome on Android does: the share sheet exists, but refuses a .json file.
    await run(`navigator.canShare = () => true; navigator.share = () => Promise.reject(new DOMException("Permission denied", "NotAllowedError"));`);
    await run(`${inSheet("demo-lisbon", "save")}.click();`);
    // The example's private expenses came with it: the app asks whether they go in the file.
    await until("the question", `document.querySelector("dialog.ask[open]")`);
    assert.deepEqual(await run(`return [...document.querySelectorAll("dialog.ask [data-answer]")].map(b => b.textContent);`), ["Cancel", "Save"]);
    assert.deepEqual(await run(`return [...document.querySelectorAll("dialog.ask .ask-check")].map(l => [l.textContent.split(":")[0], l.querySelector("input").checked]);`),
      [["My private expenses (2)", false], ["Its history (4 earlier versions)", false]], "a box each, nothing ticked at first");
    await run(saveAnswer("My private expenses"));
    assert.equal(await run(`return window.__files.length;`), 1, "refused by the share sheet, the file is downloaded instead");
    saved = JSON.parse(await run(`return await window.__files[0].text();`));
    assert.deepEqual(saved.private.expenses.map(x => x.cost), [24, 18]);
    assert.match(saved.private.owner, /^p-[0-9a-f]{12}$/, "this phone's code: the example's were no one's");
    const name = await run(`return window.__name;`);
    assert.equal(name, `demo-lisbon-${saved.version.id.slice(0, 7)}.json`);
    assert.equal((await versionOnPhone()).id, saved.version.id);
    assert.equal(await run(`return !!document.querySelector(".tripcard [data-unsaved]");`), false);
  });

  await step("a file changed on another phone is joined with this one, and offered for saving", async () => {
    // The other phone: the same example trip, with its own new stop.
    const {trip: root} = await prepare(splitPrivate(JSON.parse(readFileSync(new URL("../examples/demo-trip.json", import.meta.url), "utf8"))).trip);
    const other = await commit(addStop(root, {date: "2027-05-15"}, {time: "21:00", title: "Fado evening"}).trip, root);
    await sendFile(other);
    // Both changed: the app shows what, and asks.
    await until("the choice", `document.querySelector("dialog.ask[open]")`);
    assert.equal(await run(`return document.querySelector("dialog.ask h2").textContent;`), "The file and this phone changed separately");
    assert.deepEqual(await run(`return [...document.querySelectorAll("dialog.ask section")].map(s => [s.querySelector("h3").textContent, [...s.querySelectorAll("li")].map(l => l.textContent)]);`),
      [["In the file", ["+ Fado evening · May 15"]], ["Only on this phone", ["+ Tram 28 · May 14"]]]);
    await answer("merge");
    assert.match(await run(`return document.getElementById("toast").textContent;`), /Changes joined: 1 new, 0 changed, 0 removed · version [0-9a-f]{7}/);
    const merged = await versionOnPhone();
    assert.deepEqual([...merged.parents].sort(), [saved.version.id, other.version.id].sort());
    await run(`location.hash = "#day-2";`);
    await until("day 2", `[...document.querySelectorAll(".stop .tt")].some(h => h.textContent === "Fado evening")`);
    await run(`location.hash = "#day-1";`);
    await until("day 1", `[...document.querySelectorAll(".stop .tt")].some(h => h.textContent === "Tram 28")`);
    // The same file again: this phone already has everything in it.
    await sendFile(other);
    assert.match(await run(`return document.getElementById("toast").textContent;`), /older than the trip on this phone/);
    otherPhone = {root, other};
  });

  await step("a file can replace this phone's changes, and Cancel keeps them", async () => {
    const {root} = otherPhone;
    const third = await commit(addStop(root, {date: "2027-05-14"}, {time: "18:00", title: "Sunset on the river"}).trip, root);
    const before = await versionOnPhone();
    await sendFile(third);
    await until("the choice", `document.querySelector("dialog.ask[open]")`);
    await answer("cancel");
    assert.equal((await versionOnPhone()).id, before.id, "Cancel changes nothing");
    await sendFile(third);
    await until("the choice", `document.querySelector("dialog.ask[open]")`);
    await answer("theirs");
    assert.match(await run(`return document.getElementById("toast").textContent;`), /Now the trip is the one in the file/);
    await run(`location.hash = "#day-1";`);
    await until("day 1", `[...document.querySelectorAll(".stop .tt")].some(h => h.textContent === "Sunset on the river")`);
    assert.ok(!(await stopTitles()).includes("Tram 28"), "this phone's stop is gone");
    assert.deepEqual([...(await versionOnPhone()).parents].sort(), [before.id, third.version.id].sort());
  });

  await step("an older file can be taken back on purpose, as a new version", async () => {
    await sendFile(otherPhone.root);
    assert.match(await run(`return document.getElementById("toast").textContent;`), /older than the trip on this phone/);
    const before = await versionOnPhone();
    await run(`document.querySelector("#toast .act").click(); await new Promise(r => setTimeout(r, 500));`);
    assert.match(await run(`return document.getElementById("toast").textContent;`), /Back to the file's version/);
    assert.equal(await run(`return !!document.querySelector("#toast .act");`), false, "saved: nothing offered (W6)");
    const after = await versionOnPhone();
    assert.deepEqual(after.parents, [before.id]);
    assert.ok(!(await stopTitles()).includes("Sunset on the river"));
    // A message with an action goes by itself after ten seconds; a finger on it keeps it (W6).
    await sendFile(otherPhone.root);
    assert.ok(await run(`return !!document.querySelector("#toast:not([hidden]) .act");`), "a message with an action");
    await run(`document.getElementById("toast").dispatchEvent(new PointerEvent("pointerenter")); await new Promise(r => setTimeout(r, 10500));`);
    assert.equal(await run(`return document.getElementById("toast").hidden;`), false, "kept while a finger is on it");
    await run(`document.getElementById("toast").dispatchEvent(new PointerEvent("pointerleave")); await new Promise(r => setTimeout(r, 10500));`);
    assert.equal(await run(`return document.getElementById("toast").hidden;`), true, "gone ten seconds after");
    assert.equal((await versionOnPhone()).id, after.id, "an older file changes nothing by itself");
  });

  await step("the history lists the versions with what changed, and restores one", async () => {
    await run(`location.hash = "#trips";`);
    await until("the trips page", `document.querySelector('[data-act="trip-menu"][data-id="demo-lisbon"]')`);
    await atOnce(run, tripSheet("demo-lisbon"), "a trip's sheet");
    await atOnce(run, `document.querySelector('dialog.tripmenu[open] [data-act="history"]').click()`, "the history");
    await until("the versions", `document.querySelector("dialog.history .versions [data-restore]")`);
    const rows = await run(`return [...document.querySelectorAll("dialog.history .versions > li")].map(li => li.textContent);`);
    assert.match(rows[0], /now/, "the current version first");
    assert.ok(rows.some(r => r.includes("− Sunset on the river")), rows.join(" | "));
    assert.ok(rows.some(r => r.includes("+ Sunset on the river")));
    // A join is not a row of its own: the two changes it joined are.
    assert.ok(!rows.some(r => r.includes("Joined with ")), rows.join(" | "));
    assert.ok(rows.some(r => r.includes("First version")));
    // One line each, closed; a tap opens it with every change and "Restore".
    assert.equal(await run(`return document.querySelectorAll("dialog.history .versions details[open]").length;`), 0, "versions start closed");
    await run(`[...document.querySelectorAll("dialog.history .versions > li")].find(li => li.textContent.includes("+ Sunset on the river")).querySelector("summary").click();`);
    assert.ok(await run(`const d = document.querySelector("dialog.history .versions details[open]"); return !!d && d.querySelector("[data-restore]").offsetParent !== null;`), "a tap opens the version");
    assert.equal(await run(`await new Promise(r => setTimeout(r, 30)); return document.querySelector("dialog.history .versions details[open] .body").getAnimations().length;`), 1, "it fades in, as a sheet's row");
    await run(`document.querySelector("dialog.history .versions details[open] .what li").click();`);
    assert.equal(await run(`return document.querySelectorAll("dialog.history .versions details[open]").length;`), 0, "a tap on its changes closes it");
    // Back to the version that had "Sunset on the river".
    const before = await versionOnPhone();
    await run(`[...document.querySelectorAll("dialog.history .versions > li")].find(li => li.textContent.includes("+ Sunset on the river")).querySelector("[data-restore]").click();`);
    await until("the question", `document.querySelector("dialog.ask[open]")`);
    await answer("yes");
    assert.match(await run(`return document.getElementById("toast").textContent;`), /Back to an earlier version · new version [0-9a-f]{7}/);
    assert.deepEqual((await versionOnPhone()).parents, [before.id], "restoring makes a new version");
    await run(`location.hash = "#day-1";`);
    await until("day 1", `[...document.querySelectorAll(".stop .tt")].some(h => h.textContent === "Sunset on the river")`);
  });

  await step("a place shared from Google Maps on Android opens the form already filled in", async () => {
    await run(`location.href = location.pathname + "?title=" + encodeURIComponent("Pastelaria Exemplo") + "&text=" + encodeURIComponent(${JSON.stringify(PLACE)});`);
    await until("the form", `document.querySelector("dialog.sheet[open]")`);
    assert.equal(await run(`return document.getElementById("stop-title").value;`), "Pastelaria Exemplo");
    assert.equal(await run(`return location.search;`), "", "the shared text leaves the address bar");
    await run(`document.querySelector("dialog.sheet [data-close]").click();`);
  });

  await step("a changed Google key is applied, a refused one falls back, Google can be turned off", async () => {
    // Needs a connection to Google, which refuses these invented keys.
    const KEY_A = "invented-test-key-one", KEY_B = "invented-test-key-two";
    // The keys of the Google scripts the app added (Google then adds its own, without a key).
    const googleScripts = `[...document.querySelectorAll('script[src*="maps.googleapis.com/maps/api/js"]')].map(s => new URL(s.src).searchParams.get("key")).filter(Boolean)`;
    const status = () => run(`return document.querySelector("[data-map-status]").dataset.mapStatus;`);
    const saveKey = async key => run(`document.getElementById("gkey").value = ${JSON.stringify(key)}; document.querySelector('[data-form="key"]').requestSubmit();`);
    const openLiveMap = async () => {
      await run(`location.hash = "#day-1";`);
      await until("day 1", `document.querySelector("[data-map]")`);
      await mapTo(2);
    };

    await run(`location.hash = "#me";`);
    await until("the trips page", `document.getElementById("gkey")`);
    assert.equal(await status(), "statusNoKey");
    await saveKey(KEY_A);
    await until("the new status", `document.querySelector('[data-map-status="statusGoogleDevice"]')`);

    await openLiveMap();
    await until("Google to refuse key A and the map to fall back", `document.querySelector(".live .maplibregl-map")`, 30000);
    assert.deepEqual(await run(`return ${googleScripts};`), [KEY_A]);
    await run(`location.hash = "#me";`);
    await until("the trips page", `document.querySelector("[data-map-status]")`);
    assert.equal(await status(), "statusRefused");

    // The bug this guards against: the page kept using the first key it loaded.
    await run(`window.__samePage = true;`);
    await saveKey(KEY_B);
    await until("a fresh page", `!window.__samePage && document.querySelector("[data-map-status]")`);
    assert.equal(await status(), "statusGoogleDevice");
    await openLiveMap();
    await until("Google to refuse key B", `document.querySelector(".live .maplibregl-map")`, 30000);
    assert.deepEqual(await run(`return ${googleScripts};`), [KEY_B]);

    // Turned off: no request to Google at all, even with a key.
    await run(`location.hash = "#me";`);
    await until("the trips page", `document.querySelector('[data-provider="osm"]')`);
    await click('[data-provider="osm"]');
    await until("the status", `document.querySelector('[data-map-status="statusOsmChosen"]')`);
    await reload();
    await openLiveMap();
    await until("OpenStreetMap", `document.querySelector(".live .maplibregl-map")`);
    assert.deepEqual(await run(`return ${googleScripts};`), []);

    // Leave the device as it was.
    await run(`location.hash = "#me";`);
    await until("the trips page", `document.querySelector('[data-provider="google"]')`);
    await click('[data-provider="google"]');
    await saveKey("");
    await until("no key", `document.querySelector('[data-map-status="statusNoKey"]')`);
    await run(`location.hash = "#day-1";`);
    await until("day 1", `document.querySelector("[data-map]")`);
    await mapTo(0);
  });

  await step("a hostile trip file cannot run code or add elements", async () => {
    const evil = {
      format: "travel-in-my-pocket/1", id: "evil", title: `<img src=x onerror="window.__pwned=1">`,
      places: {a: {name: "<b>A</b>", color: "#336699"}},
      // A day gone by: on today's the app draws where the day is, with an <i> of its own.
      days: [{date: "2020-01-01", place: "a", title: "<script>window.__pwned=1</script>", reminders: ["**ok** <i>no</i>"], note: `<img src=x onerror="window.__pwned=1">`,
        stops: [{time: "<u>1</u>", title: "<u>s</u>", text: `**b** <img src=x onerror="window.__pwned=1">`, tag: "<s>t</s>", lat: 1, lng: 1, query: `"><script>window.__pwned=1</script>`}]}],
      info: [{title: "<i>x</i>", rows: [{label: "<i>l</i>", text: "<i>t</i>", number: "<i>n</i>"}]}], infoNote: "<i>x</i>"
    };
    await run(`const dt = new DataTransfer(); dt.items.add(new File([${JSON.stringify(JSON.stringify(evil))}], "evil.json", {type: "application/json"})); const f = document.getElementById("file"); f.files = dt.files; f.dispatchEvent(new Event("change"));`);
    await until("the hostile trip", taken("onerror"));
    for(const hash of ["#day-1", "#info", "#trips"]){
      await run(`location.hash = ${JSON.stringify(hash)}; await new Promise(r => setTimeout(r, 150));`);
      assert.equal(await count("#app img, #app script, #app u, #app i, #app s"), 0, hash);
    }
    await run(`await new Promise(r => setTimeout(r, 300));`);
    assert.equal(await run(`return window.__pwned === undefined;`), true);
    // The note's bold is kept, in the day's line once it is opened.
    assert.equal(await run(`location.hash = "#day-1"; await new Promise(r => setTimeout(r, 150)); const h = document.querySelector(".dayline.notes [data-notes]"); if(h && h.getAttribute("aria-expanded") === "false") h.click(); await new Promise(r => setTimeout(r, 100)); return !!document.querySelector(".dayline li .tx b");`), true);
  });

  await step("a file that is not a trip is refused with reasons", async () => {
    // Files are loaded from the Trips page, and that is where the reasons are shown.
    await run(`location.hash = "#trips";`);
    await until("the trips page", `document.querySelector('[data-act="pick"]')`);
    await run(`const dt = new DataTransfer(); dt.items.add(new File(['{"format":"travel-in-my-pocket/1","id":"x"}'], "bad.json")); const f = document.getElementById("file"); f.files = dt.files; f.dispatchEvent(new Event("change"));`);
    await until("the error box", `document.querySelector(".errbox li")`);
    assert.ok(await count(".errbox li") >= 2);
  });

  await step("a trip pasted from a chat loads; a wrong one gives its problems, ready for the assistant", async () => {
    await run(`location.hash = "#trips";`);
    await until("the trips page", `document.querySelector('[data-act="assistant"]')`);
    // With an assistant: one sheet (TR5), a new trip or a change to the open one.
    const assistant = () => run(`document.querySelector('[data-act="assistant"]').click();`);
    const mode = m => run(`document.querySelector('dialog.assistant[open] [data-ai-mode="${m}"]').click();`);
    const tap = act => run(`document.querySelector("dialog.assistant[open] .ai-pane:not(.off) [data-act='${act}']").click(); await new Promise(r => setTimeout(r, 100));`);
    const height = () => run(`return Math.round(document.querySelector("dialog.assistant[open]").getBoundingClientRect().height);`);
    await assistant();
    await run(STUB_COPY);
    await tap("copy-prompt");
    const message = await run(`return window.__copied;`);
    assert.match(message, /^Read http:\/\/\S+\/llms\.txt and follow it exactly:/, "the page of the format on this site");
    assert.match(message, /\[where, dates or number of days/);
    // The line to fill in comes last: pasted in a chat, the cursor is already there.
    const last = text => text.trim().split("\n").pop();
    assert.match(last(message), /^My trip: \[where/);
    assert.ok(message.length < 400, "short enough to use on a phone");
    assert.equal(await count("dialog.assistant[open]"), 1, "copying keeps the sheet: the person goes to the chat and back");
    // For an assistant that opens no link: the same, with the format itself.
    await tap("copy-prompt-full");
    const full = await run(`return window.__copied;`);
    assert.match(full, /Tascavia trip file, format "travel-in-my-pocket\/2"/);
    assert.ok(!full.includes("llms.txt"));
    assert.match(last(full), /^My trip: \[where/);
    // Changing the open trip: the message carries the trip itself. The sheet keeps its height.
    const tall = await height();
    await mode("edit");
    assert.equal(await height(), tall, "the same height for both");
    await tap("copy-edit");
    const edit = await run(`return window.__copied;`);
    assert.match(edit, /\[what to change\]/);
    assert.equal(last(edit), "Change my trip like this: [what to change].");
    // Written in the app: the request becomes the last line, and stays on the phone.
    const type = (sel, value) => run(`const b = document.querySelector(${JSON.stringify(sel)}); b.value = ${JSON.stringify(value)}; b.dispatchEvent(new Event("input", {bubbles: true}));`);
    await mode("new");
    await type("#ai-new", "Kyoto, 5 days in April, two of us, temples and food");
    await tap("copy-prompt");
    assert.equal(last(await run(`return window.__copied;`)), "My trip: Kyoto, 5 days in April, two of us, temples and food");
    await mode("edit");
    await type("#ai-edit", "Move the castle to the morning");
    await tap("copy-edit");
    assert.equal(last(await run(`return window.__copied;`)), "Change my trip like this: Move the castle to the morning");
    await new Promise(r => setTimeout(r, 600));   // drafts are kept after a short pause
    await reload();
    await run(`location.hash = "#trips";`);
    await until("the trips page", `document.querySelector('[data-act="assistant"]')`);
    await assistant();
    await until("the draft kept", `document.querySelector("#ai-new") && document.querySelector("#ai-new").value.startsWith("Kyoto")`);
    await tap("clear-draft");
    assert.equal(await run(`return document.querySelector("#ai-new").value;`), "");
    await mode("edit");
    assert.equal(await run(`return document.querySelector("#ai-edit").value;`), "Move the castle to the morning", "the change's draft kept too");
    await tap("clear-draft");
    await new Promise(r => setTimeout(r, 600));
    await run(`document.querySelector("dialog.assistant[open]").close();`);
    await run(STUB_COPY);
    assert.match(edit, /travel-in-my-pocket\/changes/, "how to write changes");
    assert.match(edit, /\nTrip ".*", id [a-z0-9-]+, version [0-9a-f]{16}, \d+ days?\./, "the outline of the open trip");
    assert.ok(!edit.includes('"text":'), "not the whole file");
    // What Gemini wrote: "name" instead of "title", no format, no places.
    const wrong = {id: "rome-gemini", title: "Rome", days: [{date: "2027-05-01", place: "rome", title: "Day 1", stops: [{time: "09:00", name: "Colosseum"}]}]};
    await run(`document.querySelector('[data-act="paste-any"]').click();`);
    await until("the paste form", `document.querySelector("#paste-text")`);
    await run(`document.querySelector("#paste-text").value = "Here is your trip!\\n\\u0060\\u0060\\u0060json\\n" + ${JSON.stringify(JSON.stringify(wrong, null, 2))} + "\\n\\u0060\\u0060\\u0060\\nEnjoy Rome."; document.querySelector("#paste-text").closest("form").requestSubmit();`);
    await until("the problems", `document.querySelector(".errbox [data-act='copy-errors']")`);
    const items = await run(`return [...document.querySelectorAll(".errbox li")].map(li => li.textContent);`);
    assert.ok(items.some(x => x.startsWith("format:")) && items.some(x => x.startsWith("days[0].stops[0].title:")), items.join(" | "));
    await run(STUB_COPY);
    await run(`document.querySelector("[data-act='copy-errors']").click(); await new Promise(r => setTimeout(r, 100));`);
    const copied = await run(`return window.__copied;`);
    assert.match(copied, /following the Tascavia format/);
    assert.match(copied, /- days\[0\]\.stops\[0\]\.title: /);
    assert.match(await run(`return document.getElementById("toast").textContent;`), /Copied/);
    // The corrected answer, pasted with the assistant's words around it.
    const right = {format: "travel-in-my-pocket/1", id: "rome-gemini", title: "Rome", places: {rome: {name: "Roma", color: "#b8451b"}}, days: [{date: "2027-05-01", place: "rome", title: "Day 1", stops: [{time: "09:00", title: "Colosseum", lat: 41.8902, lng: 12.4922}]}]};
    await run(`document.querySelector('[data-act="paste-any"]').click();`);
    await until("the paste form", `document.querySelector("#paste-text") && document.querySelector("dialog.sheet[open]")`);
    await run(`document.querySelector("#paste-text").value = "Corrected: " + ${JSON.stringify(JSON.stringify(right))}; document.querySelector("#paste-text").closest("form").requestSubmit();`);
    await until("the new trip", `document.title === "Rome"`);
    assert.equal(await count("#app .errbox"), 0, "the problems are gone");
    await run(`location.hash = "#trips";`);
    await until("the trips page", `document.querySelector('[data-act="trip-menu"]')`);
  });

  await step("changes from an assistant apply as one new version; a wrong one says why and changes nothing", async () => {
    await run(`location.hash = "#trips";`);
    await until("the trips page", `document.querySelector('[data-act="paste-any"]')`);
    // The example trip, opened.
    await run(`const b = [...document.querySelectorAll('[data-act="open"]')].find(b => b.closest(".tripcard").innerText.includes("Lisbon")); if(b) b.click(); await new Promise(r => setTimeout(r, 400));`);
    const before = await versionOnPhone();
    const paste = body => run(`location.hash = "#trips"; await new Promise(r => setTimeout(r, 200)); document.querySelector('[data-act="paste-any"]').click(); await new Promise(r => setTimeout(r, 200)); document.querySelector("#paste-text").value = ${JSON.stringify(body)}; document.querySelector("#paste-text").closest("form").requestSubmit(); await new Promise(r => setTimeout(r, 600));`);
    const wrong = {format: "travel-in-my-pocket/changes", trip: "demo-lisbon", changes: [{update: {day: "2027-05-14", stop: "nowhere", set: {time: "10:00"}}}]};
    await paste("Here you go:\n```json\n" + JSON.stringify(wrong) + "\n```");
    assert.match(await text("#app .errbox li"), /changes\[0\]: there is no stop "nowhere" on 2027-05-14/);
    assert.equal((await versionOnPhone()).id, before.id, "nothing changed");
    // Copied while the assistant was still writing (one line, coming bit by bit): cut short,
    // only to wait; nothing for the assistant to fix.
    await paste('{"format":"travel-in-my-pocket/2","title":"Rome","days":[{"date":"2027-05-01","stops":[{"title":"Colos');
    assert.equal(await text("#app .errbox b"), "The trip is cut short");
    assert.equal(await count('#app [data-act="copy-errors"]'), 0);
    // For a trip that is not on this phone (a private window closed): said as it is, and the
    // assistant asked for the whole trip, compact.
    await paste(JSON.stringify({...wrong, trip: "gone-trip"}));
    assert.equal(await text("#app .errbox b"), "These changes are for a trip that is not on this phone");
    await run(`${STUB_COPY} document.querySelector('[data-act="copy-errors"]').click(); await new Promise(r => setTimeout(r, 100));`);
    assert.match(await run(`return window.__copied;`), /^The trip “gone-trip” is no longer on my phone\. Give me the whole trip file in the Tascavia format, .* minified on a single line, then tell me it is ready to paste into Tascavia\.$/);
    const right = {format: "travel-in-my-pocket/changes", trip: "demo-lisbon", changes: [
      {add: {day: "2027-05-14", stop: {time: "16:00", title: "Ginjinha bar", type: "food", lat: 38.7139, lng: -9.1375}}},
      {update: {day: "2027-05-14", stop: "se", set: {tag: "Free entry"}}}
    ]};
    await paste(JSON.stringify(right));
    const after = await versionOnPhone();
    assert.deepEqual(after.parents, [before.id], "one new version");
    assert.match(await run(`return document.getElementById("toast").textContent;`), /Changes applied: 1 added, 1 changed, 0 removed/);
    await run(`location.hash = "#day-1";`);
    await until("the new stop", `[...document.querySelectorAll(".stop .tt")].some(h => h.textContent.includes("Ginjinha bar"))`);
    // Android: the assistant's answer shared to the app is loaded the same way.
    // The new stop's id, as the assistant reads it in the outline.
    const ginjinha = await run(`return await new Promise(r => { const q = indexedDB.open("travel-in-my-pocket"); q.onsuccess = () => { const g = q.result.transaction("trips").objectStore("trips").get("demo-lisbon"); g.onsuccess = () => r(g.result.trip.days[0].stops.find(s => s.title === "Ginjinha bar").id); }; });`);
    const shared = {format: "travel-in-my-pocket/changes", trip: "demo-lisbon", changes: [{remove: {day: "2027-05-14", stop: ginjinha}}]};
    await run(`location.href = location.pathname + "?text=" + encodeURIComponent("Done! " + ${JSON.stringify(JSON.stringify(shared))}) + "#day-1";`);
    await until("the stop removed", `document.querySelectorAll(".stop").length > 0 && ![...document.querySelectorAll(".stop .tt")].some(h => h.textContent.includes("Ginjinha bar"))`);
    assert.equal(await run(`return location.search;`), "");
    // A change that moves a stop to a day it is closed: what to know, said once applied,
    // with Undo (MV6).
    const se = await run(`return await new Promise(r => { const q = indexedDB.open("travel-in-my-pocket"); q.onsuccess = () => { const g = q.result.transaction("trips").objectStore("trips").get("demo-lisbon"); g.onsuccess = () => r(g.result.trip.days[0].stops.find(s => s.title === "Lisbon Cathedral").id); }; });`);
    await paste(JSON.stringify({format: "travel-in-my-pocket/changes", trip: "demo-lisbon", changes: [{update: {day: "2027-05-14", stop: se, set: {closed: ["mon"]}, to: {day: "2027-05-17"}}}]}));
    await until("said", `/To know: Lisbon Cathedral: closed on Monday\./.test(document.getElementById("toast").textContent)`);
    assert.equal(await run(`return document.querySelector("#toast .act").textContent;`), "Undo");
    await run(`document.querySelector("#toast .act").click(); await new Promise(r => setTimeout(r, 500));`);
  });

  await step("changes for an earlier version are joined with what changed since; a trip with the same id and no shared version is kept apart", async () => {
    const paste = body => run(`location.hash = "#trips"; await new Promise(r => setTimeout(r, 200)); document.querySelector('[data-act="paste-any"]').click(); await new Promise(r => setTimeout(r, 200)); document.querySelector("#paste-text").value = ${JSON.stringify(body)}; document.querySelector("#paste-text").closest("form").requestSubmit(); await new Promise(r => setTimeout(r, 600));`);
    const v1 = await versionOnPhone();
    // The outline names the version; the trip then changes on the phone.
    const message = await run(`const {outline} = await import(new URL("js/trip/changes.js", location.href)); const st = await import(new URL("js/context/store.js", location.href)); return outline((await st.listTrips()).find(r => r.id === "demo-lisbon").trip);`);
    assert.ok(message.includes(`version ${v1.id}`), "the outline names the version");
    await paste(JSON.stringify({format: "travel-in-my-pocket/changes", trip: "demo-lisbon", changes: [{update: {day: "2027-05-14", stop: "se", set: {tag: "Changed on the phone"}}}]}));
    const v2 = await versionOnPhone();
    // The assistant answers for the version it saw.
    await paste(JSON.stringify({format: "travel-in-my-pocket/changes", trip: "demo-lisbon", from: v1.id, changes: [{update: {day: "2027-05-14", stop: "castelo", set: {tag: "From the assistant"}}}]}));
    assert.match(await run(`return document.getElementById("toast").textContent;`), /^Changes applied to version [0-9a-f]{7} and joined with what changed since: 0 added, 1 changed, 0 removed · version [0-9a-f]{7}/);
    const v3 = await versionOnPhone();
    assert.deepEqual([...v3.parents].sort().includes(v2.id), true);
    assert.equal(v3.parents.length, 2, "joined, as two files are");
    await run(`location.hash = "#day-1";`);
    // Both changes are in the trip (a stop done shows no signals: W3).
    await until("both tags", `await new Promise(r => { const q = indexedDB.open("travel-in-my-pocket"); q.onsuccess = () => { const g = q.result.transaction("trips").objectStore("trips").get("demo-lisbon"); g.onsuccess = () => { const tags = g.result.trip.days[0].stops.map(s => s.tag); r(["Changed on the phone", "From the assistant"].every(t => tags.includes(t))); }; }; })`);
    // A friend's trip with the same name and first day: same id, no version in common.
    const friend = JSON.parse(readFileSync(new URL("../examples/demo-trip.json", import.meta.url), "utf8"));
    delete friend.private;
    friend.days[0].stops[0].title = "Breakfast at a friend's";
    await sendFile(friend);
    await until("the question", `document.querySelector("dialog.ask[open]")`);
    assert.equal(await run(`return document.querySelector("dialog.ask h2").textContent;`), "Another trip with the same name?");
    assert.deepEqual(await run(`return [...document.querySelectorAll("dialog.ask [data-answer]")].map(b => b.textContent);`), ["Cancel", "Join both", "Keep them apart"]);
    await answer("separate");
    assert.match(await run(`return document.getElementById("toast").textContent;`), /loaded as a trip of its own/);
    assert.equal((await versionOnPhone()).id, v3.id, "this phone's trip is untouched");
    await run(`location.hash = "#trips";`);
    await until("both trips", `document.querySelector('[data-act="trip-menu"][data-id="demo-lisbon-2"]')`);
    await run(`${inSheet("demo-lisbon-2", "remove")}.click();`);
    await until("the question", `document.querySelector("dialog.ask[open]")`);
    await answer("yes");
    await run(`location.hash = "#trips";`);
    await until("the example", `document.querySelector('[data-act="open"][data-id="demo-lisbon"]')`);
    await run(`const b = document.querySelector('[data-act="open"][data-id="demo-lisbon"]'); if(b) b.click(); await new Promise(r => setTimeout(r, 300));`);
  });

  await step("Paste in Trips takes what was copied: a place opens the form, changes are applied", async () => {
    const clip = value => run(`navigator.clipboard.readText = async () => { if(${JSON.stringify(value)} === null) throw new Error("denied"); return ${JSON.stringify(value)}; };`);
    await run(`location.hash = "#trips";`);
    await until("the Paste button", `document.querySelector('[data-act="paste-any"]')`);
    // Nothing floats outside a day (TR5): no Paste, no +.
    assert.equal(await run(`return !document.querySelector(".fab, .fab-paste");`), true, "nothing floats (R3)");
    await run(`location.hash = "#info";`);
    await until("the Info page", `document.querySelector(".tiles")`);
    assert.equal(await run(`return !document.querySelector(".fab");`), true);
    await run(`location.hash = "#trips";`);
    await until("the Paste button", `document.querySelector('[data-act="paste-any"]')`);
    // Paste opens the sheet first: nothing is read until Paste in it is tapped.
    await run(`window.__reads = 0; const real = navigator.clipboard.readText; navigator.clipboard.readText = async () => { window.__reads++; return "x"; };`);
    await run(`document.querySelector('[data-act="paste-any"]').click();`);
    await until("the paste sheet", `document.querySelector("dialog.sheet[open] #paste-text")`);
    assert.equal(await run(`return window.__reads;`), 0, "nothing read on opening");
    assert.equal(await text("#paste-title"), "Paste");
    assert.equal(await run(`return document.activeElement && document.activeElement.id;`) === "paste-text", false, "no keyboard over the Paste button");
    await run(`document.querySelector("dialog.sheet[open] [data-close]").click();`);
    const pasteThenGo = value => run(`location.hash = "#trips"; await new Promise(r => setTimeout(r, 200)); document.querySelector('[data-act="paste-any"]').click(); await new Promise(r => setTimeout(r, 100));
      navigator.clipboard.readText = async () => ${JSON.stringify(value)};
      document.querySelector("dialog.sheet[open] [data-paste]").click(); await new Promise(r => setTimeout(r, 100));
      window.__shown = document.getElementById("paste-text").value;
      document.getElementById("paste-text").closest("form").requestSubmit(); await new Promise(r => setTimeout(r, 600));`);
    // A place copied from Google Maps: shown in the field, then the stop form, filled in.
    await pasteThenGo("Pastelaria Exemplo\n" + PLACE);
    assert.equal(await run(`return window.__shown;`), "Pastelaria Exemplo\n" + PLACE, "what was copied is in the field first");
    await until("the form", `document.querySelector("dialog.sheet[open] #stop-title")`);
    assert.equal(await run(`return document.getElementById("stop-title").value;`), "Pastelaria Exemplo");
    await run(`document.querySelector("dialog.sheet[open] [data-close]").click();`);
    // An assistant's answer with changes: applied as a new version.
    const before = await versionOnPhone();
    const changes = {format: "travel-in-my-pocket/changes", trip: "demo-lisbon", changes: [{update: {day: "2027-05-14", stop: "se", set: {tag: "Pasted"}}}]};
    await pasteThenGo("Sure:\n```json\n" + JSON.stringify(changes) + "\n```");
    assert.deepEqual((await versionOnPhone()).parents, [before.id]);
    assert.match(await run(`return document.getElementById("toast").textContent;`), /Changes applied: 0 added, 1 changed/);
    // The phone refuses the clipboard: the field takes the focus, to paste by hand.
    await clip(null);
    await run(`location.hash = "#day-1"; await new Promise(r => setTimeout(r, 200)); document.querySelector("[data-add-paste]").click(); await new Promise(r => setTimeout(r, 100)); document.querySelector("dialog.sheet[open] [data-paste]").click(); await new Promise(r => setTimeout(r, 100));`);
    assert.equal(await run(`return document.activeElement.id;`), "paste-text");
    await run(`document.querySelector("#paste-text").value = ${JSON.stringify(PLACE)}; document.querySelector("#paste-text").closest("form").requestSubmit();`);
    await until("the form", `document.querySelector("dialog.sheet[open] #stop-title")`);
    assert.equal(await run(`return document.getElementById("stop-title").value;`), "Pastelaria Exemplo");
    // A row opened and written in, the sheet scrolled back a little, the row closed: nothing
    // moves, the sheet neither shorter nor scrolled back (TM6).
    assert.deepEqual(await run(`const d = document.querySelector("dialog.sheet[open]"), h = d.querySelector('.dhead[aria-controls="row-text"]');
      await new Promise(r => setTimeout(r, 350)); h.click(); await new Promise(r => setTimeout(r, 350));
      document.getElementById("stop-text").value = "one\\ntwo\\nthree\\nfour\\nfive"; d.scrollTop = d.scrollHeight; await new Promise(r => setTimeout(r, 50)); d.scrollTop -= 40;
      const at = () => [Math.round(d.getBoundingClientRect().top), Math.round(h.getBoundingClientRect().top), d.scrollTop], was = at();
      if(d.scrollTop < 20) return "not scrolled: " + was;
      h.click(); await new Promise(r => setTimeout(r, 350)); return at().map((x, i) => x - was[i]);`), [0, 0, 0]);
    await run(`document.querySelector("dialog.sheet[open] [data-close]").click();`);
  });

  await step("the day's own changes, at its end: edit it, add one after the last with its first stop, delete it", async () => {
    await run(`location.hash = "#day-2";`);
    await until("day 2", `document.querySelector("[data-day-more]")`);
    // Edit day: a new title and a note, the stops untouched.
    await run(`${A} await __acts.day("edit-day");`);
    await until("the day form", `document.querySelector("dialog.sheet[open] #day-title")`);
    // A row opened, then closed: neither the sheet, its title, its buttons nor the row itself move, at any frame (TM6, SH9).
    const still = `await new Promise(r => setTimeout(r, 350)); const d = document.querySelector("dialog.sheet[open]"), h = d.querySelector('.dhead[aria-controls="row-notes"]'), at = () => [d, h, d.querySelector(".sheet-head"), d.querySelector(".sheet-actions")].map(e => e.getBoundingClientRect().top.toFixed(1)).join();
      const seen = new Set([at()]); h.click(); for(let t0 = performance.now(); performance.now() - t0 < 350; await new Promise(r => requestAnimationFrame(r))) seen.add(at()); return [seen.size, h.getAttribute("aria-expanded")];`;
    assert.deepEqual(await run(still), [1, "true"], "opened: nothing moves");
    assert.deepEqual(await run(still), [1, "false"], "closed: nothing moves");
    await run(`await new Promise(r => setTimeout(r, 350));`);
    assert.equal(await run(`return document.getElementById("day-city").value;`), "Lisboa");
    // The trip's cities as chips, the day's own pressed (DY1); the night as the day before's: nothing to offer (DY3).
    assert.deepEqual(await run(`return [...document.querySelectorAll("[data-city]")].map(b => b.textContent + ":" + b.getAttribute("aria-pressed"));`), ["Lisboa:true", "Sintra:false", "Porto:false"]);
    assert.equal(await run(`return document.querySelector("[data-same-night]").hidden;`), true);
    // A note is a field of its own: two added, each with its ✕.
    await run(`document.getElementById("day-title").value = "Belém slowly"; for(const n of ["Pastéis before ten", "Tram 15 from Praça da Figueira"]){ document.querySelector("[data-note-add]").click(); document.querySelector("#day-notes li:last-child textarea").value = n; } document.querySelector("dialog.sheet[open] form").requestSubmit(); await new Promise(r => setTimeout(r, 400));`);
    assert.equal(await text(".dayhead h1"), "Belém slowly");
    assert.deepEqual(await run(`const h = document.querySelector(".dayline.notes [data-notes]"); if(h && h.getAttribute("aria-expanded") === "false") h.click(); await new Promise(r => setTimeout(r, 100)); return [...document.querySelectorAll(".dayline li .tx")].map(d => d.textContent).slice(-2);`), ["Pastéis before ten", "Tram 15 from Praça da Figueira"]);
    assert.match(await run(`return document.getElementById("toast").textContent;`), /^Day saved$/);
    // One of them taken away with its ✕: the other stays.
    await run(`${A} await __acts.day("edit-day");`);
    await until("the day form", `document.querySelectorAll("dialog.sheet[open] #day-notes textarea").length === 2`);
    assert.equal(await text('[data-v="notes"]'), "2 notes");
    await run(`document.querySelector("#day-notes [data-note-remove]").click(); document.querySelector("dialog.sheet[open] form").requestSubmit(); await new Promise(r => setTimeout(r, 400));`);
    assert.deepEqual(await run(`const h = document.querySelector(".dayline.notes [data-notes]"); if(h && h.getAttribute("aria-expanded") === "false") h.click(); await new Promise(r => setTimeout(r, 100)); return [...document.querySelectorAll(".dayline li .tx")].map(d => d.textContent).slice(-1);`), ["Tram 15 from Praça da Figueira"]);
    assert.equal(await run(`return [...document.querySelectorAll(".dayline li .tx")].some(d => d.textContent === "Pastéis before ten");`), false, "taken away");
    // Day 3 has two plans: their names in its form, one renamed (P8).
    await run(`location.hash = "#day-3";`);
    await until("day 3", `document.querySelector('[data-plan="cascais"]')`);
    await run(`${A} await __acts.day("edit-day");`);
    await until("the plans' names", `document.querySelectorAll("dialog.sheet[open] [data-plan-name]").length === 2`);
    await run(`document.querySelector('[data-plan-name="cascais"]').value = "Cascais by the sea"; document.querySelector("dialog.sheet[open] form").requestSubmit(); await new Promise(r => setTimeout(r, 400));`);
    assert.equal(await text('[data-plan="cascais"]'), "Cascais by the sea");
    assert.match(await run(`return document.getElementById("toast").textContent;`), /^Day saved$/);
    // Day 4 slept elsewhere than day 3: its night in one tap (DY3), not saved here.
    await run(`location.hash = "#day-4";`);
    await until("day 4", `document.querySelector(".dayhead h1") && document.querySelector(".dayhead h1").textContent === "Porto in a day"`);
    await run(`${A} await __acts.day("edit-day");`);
    await until("the day form", `document.querySelector("dialog.sheet[open] #day-title")`);
    assert.equal(await text("[data-same-night]"), "Same as Sun 16: Casa do Exemplo (invented)");
    await run(`document.querySelector("[data-same-night]").click();`);
    assert.equal(await run(`return document.getElementById("day-stay").value;`), "Casa do Exemplo (invented)");
    assert.equal(await run(`return document.querySelector("[data-same-night]").hidden;`), true);
    await run(`document.querySelector("dialog.sheet[open] [data-close]").click(); await new Promise(r => setTimeout(r, 300));`);
    // Add a day: no "+ Day" (MV1); the stop form's "+" chip, a new day after the last (ST6).
    assert.equal(await count("[data-day-add]"), 0);
    await run(`document.querySelector("[data-add-stop]").click();`);
    await until("the form", `document.querySelector("dialog.sheet[open] [data-day-chip]")`);
    await run(`[...document.querySelectorAll("[data-day-chip]")].pop().click();`);
    assert.match(await run(`const s = document.getElementById("stop-day"); return s.options[s.selectedIndex].textContent;`), /^New day · Tue May 18/);
    await fill("#stop-title", PLACE);
    await submit();
    await until("day 5", `location.hash === "#day-5"`);
    assert.deepEqual(await stopTitles(), ["Pastelaria Exemplo"]);
    assert.equal(await run(`const m = await import(new URL("js/screens/shell.js", location.href)); return m.trip().days[4].stops[0].link;`), PLACE, "saved without touching its box: its name and its link");
    assert.equal(await count(".dchip:not(.info)"), 5);
    assert.match(await run(`return document.getElementById("toast").textContent;`), /^New day added: Tue 18$/);
    // Delete it, from its ⋯, not from its form (SM9): asked first, Cancel keeps it, then gone with its stop.
    await run(`${A} await __acts.day("edit-day");`);
    await until("the day form", `document.querySelector("dialog.sheet[open] #day-title")`);
    assert.equal(await run(`const d = document.querySelector("dialog.sheet[open]"), n = d.querySelectorAll("[data-delete], .danger").length; d.querySelector("[data-close]").click(); await new Promise(r => setTimeout(r, 300)); return n;`), 0);
    assert.equal(await run(`${A} await __acts.openDay(); const last = [...document.querySelectorAll(".smenu [role=menuitem]")].at(-1); return last.textContent + " " + last.className;`), "Delete day danger");
    await run(`document.querySelector('.smenu [data-id="delete-day"]').click();`);
    await until("the question", `document.querySelector("dialog.ask[open]")`);
    assert.equal(await run(`return document.activeElement.dataset.answer;`), "no", "the safe button has the focus");
    await run(`document.querySelector('dialog.ask [data-answer="no"]').click(); await new Promise(r => setTimeout(r, 200));`);
    assert.equal(await count(".dchip:not(.info)"), 5);
    await run(`${A} await __acts.day("delete-day");`);
    await until("the question", `document.querySelector("dialog.ask[open]")`);
    assert.match(await run(`return document.querySelector("dialog.ask p").textContent;`), /^Tuesday, May 18 goes with 1 stop\. The days after it keep their dates/);
    await run(`document.querySelector('dialog.ask [data-answer="yes"]').click(); await new Promise(r => setTimeout(r, 500));`);
    assert.equal(await count(".dchip:not(.info)"), 4);
    assert.equal(await run(`return location.hash;`), "#day-4");
  });

  await step("moving days: two swapped, a day's stops joined to another, what to know first; ticks follow; a day with plans only swaps (MV1–MV5)", async () => {
    const days = () => run(`return await new Promise(r => { const q = indexedDB.open("travel-in-my-pocket"); q.onsuccess = () => { const g = q.result.transaction("trips").objectStore("trips").get("demo-lisbon"); g.onsuccess = () => r(g.result.trip.days.map(d => [d.date, d.title, (d.stops || []).length, !!d.plans])); }; });`);
    const before = await days();
    await run(`location.hash = "#day-2";`);
    await until("day 2", `document.querySelector("[data-day-more]")`);
    await click("[data-tick]", 0);   // the first stop of day 2, ticked: it goes with its day
    const ticked = await run(`return document.querySelector("[data-tick]").dataset.tick.split("|")[2];`);
    await run(`${A} await __acts.openDay();`);
    await atOnce(run, `document.querySelector('.smenu [data-id="move-day"]').click()`, "moving a day");
    // Swap with day 4: what changes where, what to know, the button saying it.
    await run(`document.querySelector('[data-to="3"]').click();`);
    assert.match(await run(`return document.querySelector("[data-sum]").textContent;`), /The nights stay with their dates/);
    assert.equal(await run(`return document.querySelector("dialog.sheet[open] [data-go]").textContent;`), "Swap Sat 15 and Mon 17");
    assert.equal(await run(`return document.querySelector('[data-to="1"]').disabled;`), true, "not with itself");
    await run(`document.querySelector("dialog.sheet[open] form").requestSubmit(); await new Promise(r => setTimeout(r, 500));`);
    await until("swapped", `/^Sat 15 and Mon 17 swapped$/.test(document.getElementById("toast").textContent)`);
    const after = await days();
    assert.deepEqual([after[1][0], after[1][1], after[3][0], after[3][1]], [before[1][0], before[3][1], before[3][0], before[1][1]], "programmes swapped, dates kept");
    assert.equal(await run(`return location.hash;`), "#day-4", "shown where it went");
    assert.equal(await run(`return document.querySelector('[data-tick$="|${ticked}"]').getAttribute("aria-pressed");`), "true", "its tick followed it");
    // Swap back, then join day 1's stops to day 2: the day left empty goes.
    await run(`${A} await __acts.day("move-day"); document.querySelector('[data-to="1"]').click(); document.querySelector("dialog.sheet[open] form").requestSubmit(); await new Promise(r => setTimeout(r, 500));`);
    assert.deepEqual((await days()).map(d => d[1]), before.map(d => d[1]));
    await run(`location.hash = "#day-1"; await new Promise(r => setTimeout(r, 300)); ${A} await __acts.day("move-day");`);
    await run(`document.querySelector('[data-how="join"]').click();`);
    assert.equal(await run(`return document.querySelector('[data-to="2"]').disabled;`), true, "day 3 has plans: not joined");
    await run(`document.querySelector('[data-to="1"]').click();`);
    assert.match(await run(`return document.querySelector("[data-why]").textContent;`), /go to Sat 15, in time order\. Fri 14 goes/);
    assert.match(await run(`return document.querySelector("dialog.sheet[open] [data-go]").textContent;`), /^Move \d+ stops to Sat 15$/);
    await run(`document.querySelector("dialog.sheet[open] [data-close]").click(); await new Promise(r => setTimeout(r, 200));`);
    // Day 3 has plans: it moves whole, said why.
    await run(`location.hash = "#day-3"; await new Promise(r => setTimeout(r, 300)); ${A} await __acts.day("move-day");`);
    assert.equal(await run(`return document.querySelector('[data-how="join"]').getAttribute("aria-disabled");`), "true");
    assert.match(await run(`return document.querySelector("[data-why]").textContent;`), /moves whole: it can be swapped, not joined/);
    await run(`document.querySelector("dialog.sheet[open] [data-close]").click(); await new Promise(r => setTimeout(r, 200));`);
  });

  await step("a stop's link, the local name, booking and closing-day warnings that follow the stop", async () => {
    await run(`location.hash = "#day-2";`);
    await until("day 2", `[...document.querySelectorAll(".stop .tt")].some(h => h.textContent.includes("Pastéis de Belém"))`);
    const stop = title => `[...document.querySelectorAll(".stop")].find(li => li.querySelector(".tt").textContent.includes(${JSON.stringify(title)}))`;
    // Lisbon is in Europe: no search added by itself (LN4). Map by name and address (LN6).
    const goes = title => run(`return [...${stop(title)}.querySelectorAll(".go a")].map(a => a.textContent);`);
    assert.deepEqual(await goes("Dinner in Cacilhas"), ["Google Maps ↗", "Directions ↗"]);
    assert.equal(await run(`return new URL(${stop("Dinner in Cacilhas")}.querySelector(".go a").href).searchParams.get("query");`), "Dinner in Cacilhas, Cacilhas ferry terminal");
    assert.equal(await run(`return ${stop("Dinner in Cacilhas")}.querySelector(".sigrow > span").textContent;`), "Better booked");
    // Booking required, closed on Saturdays (this day): two warnings, and the name on the sign.
    await run(`${A} await __acts.stop(__acts.sid("${ID("pasteis", "2027-05-15")}"), "edit");`);
    await until("the form", `document.querySelector("dialog.sheet[open] #stop-local")`);
    await run(`document.getElementById("stop-local").value = "Antiga Confeitaria de Belém"; document.querySelector('[data-booking="required"]').click(); document.querySelector('[data-closed="sat"]').click();`);
    // Its link (LN2): a row of its own; what is no page is said, with the row opened on it;
    // what an app shares around it is left out.
    const write = v => run(`const x = document.querySelector("[data-page]"); x.value = ${JSON.stringify(v)}; x.dispatchEvent(new Event("input", {bubbles: true})); return document.querySelector('[data-v="page"]').textContent;`);
    assert.equal(await write("the usual place"), "");
    await run(`document.querySelector("dialog.sheet[open] form").requestSubmit(); await new Promise(r => setTimeout(r, 100));`);
    assert.match(await run(`return document.querySelector("dialog.sheet[open] [data-error]").textContent;`), /not the address of a web page/);
    assert.equal(await run(`return document.activeElement.matches("[data-page]") && document.activeElement.getBoundingClientRect().height > 40;`), true, "the field, in view");
    assert.equal(await write("A table here? https://www.thefork.com/restaurant/exemplo-r1."), "TheFork");
    assert.equal(await run(`return document.querySelector('[data-closed="sat"]').getAttribute("aria-pressed");`), "true");
    await submit();
    // Most important first (W5): the closed door, then the booking.
    assert.deepEqual(await run(`return [...${stop("Pastéis de Belém")}.querySelectorAll(".sigrow > span")].map(n => n.textContent);`), ["Closed on Saturday", "Booking required: not done yet"]);
    // To book: Book in the warning and in the day's line, and only there (LN3).
    const book = await run(`const a = ${stop("Pastéis de Belém")}.querySelector(".sigrow a.sigact"); return [a.textContent, a.href, a.getAttribute("aria-label"), a.target, a.rel];`);
    assert.deepEqual(book, ["Book ↗", "https://www.thefork.com/restaurant/exemplo-r1", "Book on TheFork", "_blank", "noopener"]);
    assert.deepEqual(await goes("Pastéis de Belém"), ["Google Maps ↗", "Directions ↗"]);
    assert.equal(await run(`return document.querySelector(".dayline a.sigact").href;`), "https://www.thefork.com/restaurant/exemplo-r1");
    assert.equal(await run(`return ${stop("Pastéis de Belém")}.querySelector(".local").textContent;`), "Antiga Confeitaria de Belém");
    // On the map, its pin brings the stop itself: the name on the sign, its link,
    // Directions from the stop before.
    await mapOn();
    await until("the pins", `document.querySelector('.live .pin[aria-label="Pastéis de Belém"]')`);
    await run(`document.querySelector('.live .pin[aria-label="Pastéis de Belém"]').click(); await new Promise(r => setTimeout(r, 200));`);
    assert.equal(await run(`return document.querySelector(".stops .picked .local").textContent;`), "Antiga Confeitaria de Belém");
    assert.ok(await run(`return !!document.querySelector('.stops .picked a[aria-label="Book on TheFork"]');`));
    assert.equal(await run(`return new URL([...document.querySelectorAll(".stops .picked .maplink")].find(a => a.textContent.startsWith("Directions")).href).searchParams.get("origin");`), "Mosteiro dos Jerónimos");
    await mapTo(0);
    // Booked: the warning goes, Booked shows; the closing day stays until the stop moves.
    await run(`${A} await __acts.stop(__acts.sid("${ID("pasteis", "2027-05-15")}"), "edit");`);
    await until("the form", `document.querySelector("dialog.sheet[open] #stop-local")`);
    await run(`document.querySelector('[data-booking="booked"]').click(); document.getElementById("stop-day").value = "2"; document.getElementById("stop-day").dispatchEvent(new Event("change"));`);
    await submit();
    await run(`location.hash = "#day-3";`);
    await until("day 3", `${stop("Pastéis de Belém")}`);
    assert.equal(await run(`return ${stop("Pastéis de Belém")}.querySelectorAll(".sigrow.warn").length;`), 0, "Sunday: open, and booked");
    assert.equal(await run(`return ${stop("Pastéis de Belém")}.querySelector(".sigrow.ok > span").textContent;`), "Booked");
    // Booked: its link in a row after it, made alike (LN1): its action at the right opens it, as
    // Book does, a finger's size; the name is only read, and a long one goes on a second line.
    assert.deepEqual(await goes("Pastéis de Belém"), ["Google Maps ↗", "Directions ↗"]);
    const page = await run(`const a = ${stop("Pastéis de Belém")}.querySelector(".sigrow a.sigact"), row = a.closest(".sigrow"), p = row.previousElementSibling, name = row.querySelector("span"), box = x => x.getBoundingClientRect();
      const look = () => { const r = box(row), act = box(a); return [r.width === box(p).width, act.right <= r.right, act.left > r.left + r.width / 2, box(name).right <= act.left, row.scrollWidth <= row.clientWidth, parseFloat(getComputedStyle(a, "::after").height) >= 44]; };
      const was = look(), high = box(row).height, like = box(p).height; name.textContent = "a-very-long-name-of-a-place-to-visit.of-the-old-square.example"; const long = look(), taller = box(row).height > high; name.textContent = "TheFork";
      return {text: [name.textContent, a.textContent, a.href, a.getAttribute("aria-label"), a.target, a.rel], only: !name.closest("a") && row.querySelectorAll("a").length === 1, was, long, taller, high: Math.abs(high - like) < 5};`);
    assert.deepEqual(page, {text: ["TheFork", "Open ↗", "https://www.thefork.com/restaurant/exemplo-r1", "Open the stop's page on TheFork", "_blank", "noopener"], only: true, was: Array(6).fill(true), long: Array(6).fill(true), taller: true, high: true});
    const saved = await run(`return await new Promise(r => { const q = indexedDB.open("travel-in-my-pocket"); q.onsuccess = () => { const g = q.result.transaction("trips").objectStore("trips").get("demo-lisbon"); g.onsuccess = () => { const d = g.result.trip.days[2]; r((d.plans ? d.plans[0].stops : d.stops).find(s => s.id === "${ID("pasteis", "2027-05-15")}")); }; }; });`);
    assert.deepEqual([saved.local, saved.booking, saved.closed, saved.links], ["Antiga Confeitaria de Belém", "booked", ["sat"], [{url: "https://www.thefork.com/restaurant/exemplo-r1"}]]);
  });

  await step("costs: small by the stop, in full when it is opened, at home with one more tap; the trip's at the end of Info", async () => {
    // Rates kept on the phone for the last days (1 € = 1.25 $), so nothing depends on the network.
    await run(`const store = await import(new URL("js/context/store.js", location.href));
      const today = new Date().toISOString().slice(0, 10), days = {};
      for(const k of [0, 1, 2, 3]) days[new Date(Date.now() - k * 864e5).toISOString().slice(0, 10)] = {USD: 1.25, JPY: 160};
      for(const m of new Set(Object.keys(days).map(d => d.slice(0, 7)))) await store.setKV("rates:" + m, {fetched: today, days});`);
    await reload();
    await run(`location.hash = "#day-1";`);
    await until("day 1", `document.querySelector("[data-day-more]")`);
    // Closed stops for this step: Open all off.
    if(await run(`return document.querySelector("[data-day-more]").dataset.all === "1";`)) await dayAct("expand");
    const stop = id => `[...document.querySelectorAll(".stop")].find(li => li.querySelector("[data-open]").dataset.open.endsWith("|${id}"))`;
    // In the margin, in the currency it is paid in; the day's total, and what it makes at home
    // (en-US: dollars), as an estimate: the trip is still to come.
    assert.equal(await run(`return ${stop(ID("castelo"))}.querySelector(".when .cost").textContent;`), "€30");
    // Lisbon Cathedral (€10) was skipped above: left out of the day.
    assert.equal(await run(`return document.querySelector(".daycost").textContent;`), "€68 · ≈ $85");
    assert.equal(await run(`return ${stop(ID("castelo"))}.querySelector(".costrow");`), null, "closed: no cost line");
    // Opened: the cost line; one more tap: dollars, the rate and that it can change.
    await run(`${stop(ID("castelo"))}.querySelector("[data-open]").click();`);
    assert.equal(await run(`return ${stop(ID("castelo"))}.querySelector(".costrow .y").textContent;`), "€30");
    assert.equal(await run(`return ${stop(ID("castelo"))}.querySelector(".costrow .rate");`), null);
    assert.equal(await run(`await new Promise(r => setTimeout(r, 350)); ${stop(ID("castelo"))}.querySelector("[data-cost-rate]").click(); return ${stop(ID("castelo"))}.querySelector(".costrow").getAnimations().length;`), 1, "opened in one motion (TM6)");
    assert.equal(await run(`return ${stop(ID("castelo"))}.querySelector(".costrow .rate b").textContent;`), "≈ $37.50");
    assert.match(await run(`return ${stop(ID("castelo"))}.querySelector(".costrow .rate span").textContent;`), /^Today's rate, .+: 1 \$ = 0\.8 €\. It may change by then\.$/);
    // A stop without a description opens too, for its cost.
    await run(`${stop(ID("se"))}.querySelector("[data-open]").click();`);
    assert.equal(await run(`return ${stop(ID("se"))}.querySelector(".costrow .y").textContent;`), "€10");
    // The form: the amount as people type it, the trip's currency or the traveller's own.
    await run(`${A} await __acts.stop(__acts.sid("${ID("castelo")}"), "edit");`);
    await until("the form", `document.querySelector("dialog.sheet[open] #stop-cost-amount")`);
    assert.equal(await run(`return document.getElementById("stop-cost-amount").value;`), "30");
    assert.deepEqual(await run(`return [...document.querySelectorAll('[data-money="stop-cost"] [data-cur]')].map(b => b.textContent + ":" + b.getAttribute("aria-checked"));`), ["€ EUR:true", "$ USD:false", "Other…:false"]);
    await run(`const a = document.getElementById("stop-cost-amount"); a.value = "1.234,5"; a.dispatchEvent(new Event("input"));`);
    assert.match(await run(`return document.querySelector("[data-money-hint]").textContent;`), /^≈ \$1,543\.13 · rate of .+, may change$/);
    await run(`const a = document.getElementById("stop-cost-amount"); a.value = "twelve"; a.dispatchEvent(new Event("input"));`);
    await run(`document.querySelector("dialog.sheet[open] form").requestSubmit();`);
    assert.equal(await run(`return document.querySelector("dialog.sheet[open] [data-error]").textContent;`), "Write only the amount, like 16000 or 4.50.");
    await run(`const a = document.getElementById("stop-cost-amount"); a.value = "40"; document.querySelector('[data-cur="USD"]').click();`);
    await submit();
    assert.equal(await run(`return ${stop(ID("castelo"))}.querySelector(".when .cost").textContent;`), "$40");
    const saved = await run(`return await new Promise(r => { const q = indexedDB.open("travel-in-my-pocket"); q.onsuccess = () => { const g = q.result.transaction("trips").objectStore("trips").get("demo-lisbon"); g.onsuccess = () => r(g.result.trip); }; });`);
    const castelo = saved.days[0].stops.find(s => s.id === ID("castelo")), se = saved.days[0].stops.find(s => s.id === ID("se"));
    assert.deepEqual([castelo.cost, castelo.currency, se.cost, se.currency], [40, "USD", 10, undefined], "a cost in the trip's currency has no currency of its own");
    // Info: what the trip costs, folded at the end; open, a summary or a receipt, in a currency to pick.
    // The days in a row (TM8): the next day comes from the right, the one before from the left.
    const slide = h => run(`location.hash = "${h}"; await new Promise(r => setTimeout(r, 30)); const a = document.querySelector("#app > *").getAnimations(); return a.length ? String(a[0].effect.getKeyframes()[0].transform) : "";`);
    assert.match(await slide("#day-2"), /^translate\(28%/, "the next day from the right");
    assert.match(await slide("#day-1"), /^translate\(-28%/, "the day before from the left");
    await new Promise(r => setTimeout(r, 300));
    // Info is left of the days: it comes from the left (TM8).
    assert.equal(await run(`location.hash = "#info"; await new Promise(r => setTimeout(r, 30)); const a = document.querySelector("#app > *").getAnimations(); return a.length === 1 && String(a[0].effect.getKeyframes()[0].transform).startsWith("translate(-");`), true, "Info from its side");
    await until("info", `document.querySelector("[data-costs]")`);
    assert.equal(await run(`const all = [...document.querySelectorAll("#app > section, #app > details")]; return all[all.length - 1].matches("[data-costs]") && !document.querySelector("[data-costs]").open;`), true);
    // Unfolded in one motion (TM6); folded the same, then unfolded again.
    assert.equal(await run(`document.querySelector("[data-costs] summary").click(); return document.querySelector("[data-costs]").getAnimations().length;`), 1);
    await until("the summary", `document.querySelector(".chero")`);
    assert.equal(await run(`await new Promise(r => setTimeout(r, 350)); document.querySelector("[data-costs] summary").click(); return document.querySelector("[data-costs]").getAnimations().length;`), 1);
    await run(`await new Promise(r => setTimeout(r, 400));`);
    assert.equal(await run(`return document.querySelector("[data-costs]").open;`), false, "folded");
    await run(`document.querySelector("[data-costs] summary").click();`);
    await until("the summary", `document.querySelector(".chero")`);
    await run(`document.querySelector('[data-cost-cur="EUR"]').click();`);
    assert.deepEqual(await run(`return [...document.querySelectorAll('[data-expense]')].map(b => b.querySelector(".a").textContent);`), ["€280", "€390"]);
    assert.ok(await run(`return document.querySelectorAll('[data-cost-row^="day|"]').length;`) >= 4, "a row for each day with costs");
    // A row opens on what its sum is made of (CO4), in one motion; by kind, with each one's day.
    const costRow = key => `document.querySelector('[data-cost-row="${key}"]')`, items = key => run(`return [...${costRow(key)}.closest(".cgroup").querySelectorAll(".citem")].map(x => [x.querySelector("b").textContent, x.querySelector(".w small") ? x.querySelector(".w small").textContent : "", x.querySelector(".a").textContent]);`);
    assert.deepEqual(await run(`const r = ${costRow("day|2027-05-14")}; const was = r.getAttribute("aria-expanded"); r.click(); const g = ${costRow("day|2027-05-14")}.closest(".cgroup"); return [was, ${costRow("day|2027-05-14")}.getAttribute("aria-expanded"), g.getAnimations().length, r.querySelector(".n").textContent];`), ["false", "true", 1, "14"]);
    const firstDay = await items("day|2027-05-14");
    assert.ok(firstDay.some(x => x[0] === "Castelo de São Jorge" && x[2] === "≈ €32$40") && firstDay.some(x => x[0] === "Lunch in Alfama" && x[2] === "€38"), JSON.stringify(firstDay));
    await run(`${costRow("kind|food")}.click();`);
    assert.ok((await items("kind|food")).some(x => x[0] === "Lunch in Alfama" && x[1] === "Fri 14" && x[2] === "€38"));
    // The sum is that of its lines, which are only to read.
    assert.equal(await run(`const g = ${costRow("kind|food")}.closest(".cgroup"), n = x => +x.textContent.replace(/[^\\d.]/g, ""); return Math.abs(n(g.querySelector(".crow .a").firstChild) - [...g.querySelectorAll(".citem .a")].reduce((a, x) => a + n(x.firstChild), 0)) <= 2;`), true);
    assert.equal(await run(`return document.querySelectorAll(".citems :is(button, a)").length;`), 0);
    await run(`${costRow("kind|food")}.click(); ${costRow("day|2027-05-14")}.click(); await new Promise(r => setTimeout(r, 400));`);
    assert.equal(await run(`return document.querySelectorAll(".citem").length;`), 0, "closed again");
    await run(`document.querySelector('[data-cost-view="receipt"]').click();`);
    assert.match(await run(`return document.querySelector(".receipt .tot").textContent;`), /^Total≈ €\d/);
    // An expense outside the stops: added, then deleted after the question.
    await run(`document.querySelector("[data-expense-add]").click();`);
    await until("the form", `document.querySelector("dialog.sheet[open] #exp-title")`);
    await run(`document.getElementById("exp-title").value = "Travel insurance"; const a = document.getElementById("exp-cost-amount"); a.value = "40";`);
    // When it was paid: a day of the trip as a chip, the date field only for "Before" (EX3).
    await run(`document.querySelector('[data-paid="2027-05-15"]').click();`);
    assert.equal(await run(`return document.querySelector("[data-other-date]").hidden;`), true);
    // "Before": the day before the first, to change with the pencil's field.
    await run(`document.querySelector('[data-paid=""]').click();`);
    assert.deepEqual(await run(`return [document.querySelector("[data-other-date]").hidden, document.getElementById("exp-date").value];`), [false, "2027-05-13"]);
    await run(`document.querySelector('[data-paid="2027-05-15"]').click();`);
    await submit();
    assert.equal(await run(`return await new Promise(r => { const q = indexedDB.open("travel-in-my-pocket"); q.onsuccess = () => { const g = q.result.transaction("trips").objectStore("trips").get("demo-lisbon"); g.onsuccess = () => r(g.result.trip.expenses.find(e => e.title === "Travel insurance").date); }; });`), "2027-05-15");
    await run(`document.querySelector('[data-cost-view="sum"]').click();`);
    const added = await run(`return [...document.querySelectorAll('[data-expense]')].find(b => b.textContent.includes("Travel insurance")).dataset.expense;`);
    await run(`document.querySelector('[data-expense="${added}"]').click();`);
    await until("the form", `document.querySelector("dialog.sheet[open] [data-delete]")`);
    await run(`document.querySelector("dialog.sheet[open] [data-delete]").click();`);
    await until("the question", `document.querySelector("dialog.ask[open]")`);
    await answer("yes");
    assert.equal(await run(`return document.querySelector('[data-expense="${added}"]');`), null);
    // The traveller's currency, on You: euro, and euro costs have nothing to convert.
    await run(`location.hash = "#me";`);
    await until("You", `document.querySelector("#home-cur")`);
    await run(`const s = document.querySelector("#home-cur"); s.value = "EUR"; s.dispatchEvent(new Event("change", {bubbles: true}));`);
    await run(`location.hash = "#day-1";`);
    await until("day 1", `document.querySelector('li.stop[data-sid="${ID("se")}"]')`);
    assert.equal(await run(`return ${stop(ID("se"))}.querySelector("[data-cost-rate]");`), null);
    assert.equal(await run(`return !!${stop(ID("castelo"))}.querySelector("[data-cost-rate]");`), true, "dollars still convert");
    await run(`const st = await import(new URL("js/context/store.js", location.href)); await st.delKV("home");`);
    // Open all again, for the steps below.
    if(await run(`return document.querySelector("[data-day-more]") && document.querySelector("[data-day-more]").dataset.all !== "1";`)) await dayAct("expand");
  });

  await step("a new version that changes only a description leaves the map as it was drawn (M11)", async () => {
    const stats = `const {counted} = await import(new URL("js/screens/livemap.js", document.baseURI).href); return {...counted};`;
    await run(`location.hash = "#day-1";`);
    await until("day 1", `document.querySelector(".stops")`);
    await mapTo(2);
    await until("the map", `document.querySelector(".live .canvas[data-ready]")`, 20000);
    // Saved once first: the form writes the stop's position as it keeps it.
    const describe = `const b = document.querySelector("[data-open]"); if(b.getAttribute("aria-expanded") !== "true") b.click(); await new Promise(r => setTimeout(r, 300));
      ${A} await __acts.stop(".stop.open", "edit"); await new Promise(r => setTimeout(r, 50));
      document.getElementById("stop-text").value += " Drawn once."; document.querySelector("dialog.sheet[open] form").requestSubmit(); await new Promise(r => setTimeout(r, 400));`;
    await run(describe);
    const s0 = await run(stats);
    await run(describe);
    const s1 = await run(stats);
    assert.deepEqual([s1.maps - s0.maps, s1.draws - s0.draws, s1.resizes - s0.resizes], [0, 0, 0]);
    await mapTo(0);
  });

  await step("private expenses: by a stop or alone, out of the versions; a mistake moves with one tap; a file carries them only if asked", async () => {
    const rec = id => run(`return await new Promise(r => { const q = indexedDB.open("travel-in-my-pocket"); q.onsuccess = () => { const g = q.result.transaction("trips").objectStore("trips").get(${JSON.stringify(id)}); g.onsuccess = () => r(g.result); }; });`);
    const toastText = () => run(`return document.getElementById("toast").textContent;`);
    const before = await rec("demo-lisbon");
    assert.deepEqual(before.priv.expenses.map(x => x.cost), [24, 18]);
    assert.equal(before.trip.private, undefined, "never in the trip's versions");
    const owner = before.priv.owner;
    await run(`location.hash = "#day-1";`);
    await until("day 1", `document.querySelector('li.stop[data-sid="${ID("castelo")}"]')`);
    const stop = id => `document.querySelector('li.stop[data-sid="${id}"]')`;
    // Under the amount: the trip's or private. A second cost for the same stop, private.
    await run(`${A} await __acts.stop(__acts.sid("${ID("castelo")}"), "edit");`);
    await until("the form", `document.querySelector("dialog.sheet[open] #stop-cost-amount")`);
    assert.deepEqual(await run(`return [...document.querySelectorAll('[data-money-kind="stop-cost"] [data-kind]')].map(b => b.textContent + ":" + b.getAttribute("aria-checked"));`), ["For the trip:true", "Only mine:false"]);
    assert.equal(await run(`return document.querySelector('[data-money="stop-cost2"]').hidden;`), true);
    await run(`document.querySelector("[data-add-cost]").click();`);
    assert.equal(await run(`return document.querySelector('[data-money-kind="stop-cost2"] [data-kind="private"]').getAttribute("aria-checked");`), "true");
    await run(`const a = document.getElementById("stop-cost2-amount"); a.value = "12"; a.dispatchEvent(new Event("input"));`);
    await submit();
    assert.match(await toastText(), /^Private expense saved\.$/, "said, nothing offered (W6)");
    const after = await rec("demo-lisbon");
    assert.equal(after.trip.version.id, before.trip.version.id, "no new version");
    assert.deepEqual(after.priv.expenses.filter(x => x.stop === ID("castelo")).map(x => [x.cost, x.date, x.currency]), [[12, "2027-05-14", undefined]]);
    // Opened, the stop shows both.
    assert.equal(await run(`return ${stop(ID("castelo"))}.querySelector(".costrow .y").textContent;`), "$40");
    assert.equal(await run(`return ${stop(ID("castelo"))}.querySelector(".costrow .pv").textContent;`), "€12 private");
    // A mistake: the trip's cost was the private one. One choice changes both.
    await run(`${A} await __acts.stop(__acts.sid("${ID("castelo")}"), "edit");`);
    await until("the form", `document.querySelector("dialog.sheet[open] #stop-cost2-amount")`);
    assert.equal(await run(`return document.querySelector('[data-money="stop-cost2"]').hidden;`), false);
    await run(`document.querySelector('[data-money-kind="stop-cost"] [data-kind="private"]').click();`);
    assert.equal(await run(`return document.querySelector('[data-money-kind="stop-cost2"] [data-kind="trip"]').getAttribute("aria-checked");`), "true");
    await submit();
    const fixed = await rec("demo-lisbon");
    const castelo = fixed.trip.days[0].stops.find(s => s.id === ID("castelo"));
    assert.deepEqual([castelo.cost, castelo.currency], [12, undefined]);
    assert.deepEqual(fixed.priv.expenses.filter(x => x.stop === ID("castelo")).map(x => [x.cost, x.currency]), [[40, "USD"]]);
    assert.notEqual(fixed.trip.version.id, after.trip.version.id, "the trip's cost changed: a new version");
    // Info: the trip's costs and the private ones, apart; a tap moves one to the trip and back.
    await run(`location.hash = "#info";`);
    await until("the summary", `document.querySelector(".chero")`);
    assert.match(await run(`return document.querySelector(".chero .sub").textContent;`), /^Trip €[\d,]+ · Private \$[\d,]+$|^Trip .+ · Private .+$/);
    const privRows = () => run(`return [...document.querySelectorAll("[data-private-expense] b")].map(b => b.textContent);`);
    assert.equal((await privRows()).length, 3);
    assert.ok((await privRows()).includes("Azulejo tiles to take home (invented)"));
    await run(`document.querySelector('[data-private-expense="azulejo-tiles-to-take-home-invented"]').click();`);
    await until("the form", `document.querySelector("dialog.sheet[open] #exp-title")`);
    assert.equal(await run(`return document.querySelector('[data-money-kind="exp-cost"] [data-kind="private"]').getAttribute("aria-checked");`), "true");
    await run(`document.querySelector('[data-money-kind="exp-cost"] [data-kind="trip"]').click();`);
    await submit();
    assert.equal((await privRows()).length, 2);
    const moved = await run(`return [...document.querySelectorAll("[data-expense]")].find(b => b.textContent.includes("Azulejo")).dataset.expense;`);
    await run(`document.querySelector('[data-expense="${moved}"]').click();`);
    await until("the form", `document.querySelector("dialog.sheet[open] #exp-title")`);
    await run(`document.querySelector('[data-money-kind="exp-cost"] [data-kind="private"]').click();`);
    await submit();
    assert.equal((await privRows()).length, 3);
    assert.equal((await rec("demo-lisbon")).trip.expenses.length, 2, "back out of the trip");
    // In no version, and yet in the history: a row each, when it is known, with nothing to restore.
    await run(`(await import(new URL("js/screens/session.js", location.href))).showHistory("demo-lisbon");`);
    await until("the history", `document.querySelector("dialog.history .versions:not([aria-busy])")`);
    const own = await run(`return [...document.querySelectorAll("dialog.history .own")].map(li => [li.querySelector(".lk").textContent, li.querySelector(".by").textContent, li.querySelector(".sum").textContent, !!li.querySelector("button, details")]);`);
    assert.deepEqual(own, [["Private expense", "in the app", "Azulejo tiles to take home (invented) · May 15 · €24", false], ["Private expense", "in the app", "Castelo de São Jorge · May 14 · $40", false]]);
    const now = () => run(`return [...document.querySelectorAll("dialog.history .versions > li")].flatMap((li, i) => li.querySelector(".badge-on") ? [[i, li.matches(".own")]] : []);`);
    assert.deepEqual((await now()).map(x => x[0]), [0], "only the first row is how things are now");
    await run(`document.querySelector("dialog.history [data-close]").click();`);
    // Written before the last version, or after it: "now" is on the version, or on the expense.
    for(const [at, onTop] of [["2026-01-01T00:00:00.000Z", false], ["2100-01-01T00:00:00.000Z", true]]){
      await until("closed", `!document.querySelector("dialog.history")`);
      await run(`const u = p => import(new URL(p, location.href)), {S} = await u("js/screens/shell.js"), {openHistory} = await u("js/screens/history.js");
        openHistory({trip: S.rec.trip, versions: {ids: async () => [], get: async () => null}, value: () => "", own: [{title: "Tiles", at: "${at}"}]});`);
      await until("the history", `document.querySelector("dialog.history .versions:not([aria-busy])")`);
      assert.deepEqual(await now(), [[0, onTop]]);
      assert.deepEqual(await run(`const d = document.querySelector("dialog.history details"); return [!!d.querySelector(".chev"), !!d.querySelector("[data-restore]")];`), [onTop, false], "the last version has nothing to restore, and without the mark opens as the others");
      await run(`document.querySelector("dialog.history [data-close]").click();`);
    }
    // Saving: without them for someone else (the same version), with them for oneself.
    await run(`location.hash = "#trips";`);
    await until("the trips page", `document.querySelector('[data-act="trip-menu"][data-id="demo-lisbon"]')`);
    // The page was reloaded since the first file: catch the download again.
    await run(`window.__files = []; const make = URL.createObjectURL.bind(URL); URL.createObjectURL = b => { window.__files.push(b); return make(b); }; HTMLAnchorElement.prototype.click = function(){ window.__name = this.download; };`);
    await run(`navigator.canShare = () => false;`);
    await run(`${inSheet("demo-lisbon", "save")}.click();`);
    await until("the question", `document.querySelector("dialog.ask[open]")`);
    await run(saveAnswer());
    const without = JSON.parse(await run(`return await window.__files[0].text();`));
    assert.equal(without.private, undefined);
    assert.equal(await run(`return !!document.querySelector(".tripcard [data-unsaved]");`), true, "the private ones are not saved yet");
    await run(`${inSheet("demo-lisbon", "save")}.click();`);
    await until("the question", `document.querySelector("dialog.ask[open]")`);
    await run(saveAnswer("My private expenses"));
    const withThem = JSON.parse(await run(`return await window.__files[1].text();`));
    assert.equal(withThem.version.id, without.version.id, "the same version, with or without them");
    assert.deepEqual([withThem.private.owner, withThem.private.expenses.length], [owner, 3]);
    assert.equal(await run(`return !!document.querySelector(".tripcard [data-unsaved]");`), false);
    // With its history too: a file around the trip, with every version this phone has.
    await run(`${inSheet("demo-lisbon", "save")}.click();`);
    await until("the question", `document.querySelector("dialog.ask[open]")`);
    await run(saveAnswer("My private expenses", "Its history"));
    const withAll = JSON.parse(await run(`return await window.__files[2].text();`));
    assert.equal(withAll.format, "travel-in-my-pocket/history");
    assert.equal(withAll.trip.version.id, without.version.id);
    assert.ok(withAll.versions.length > 0 && withAll.versions.every(v => v.id === "demo-lisbon"), "its earlier versions");
    assert.equal(withAll.trip.private.expenses.length, 3);
    // Someone else's file: their private expenses stay out, this phone's are never mixed with them.
    await sendFile({...withThem, private: {owner: "p-bbbbbbbbbbbb", expenses: [{title: "A watch", cost: 900}]}});
    assert.match(await toastText(), /someone else's: left out/);
    assert.equal((await rec("demo-lisbon")).priv.expenses.length, 3);
    // A file an assistant wrote, with private expenses that are no one's yet: asked, and taken.
    await sendFile({format: "travel-in-my-pocket/2", title: "A weekend", days: [{date: "2027-06-05", stops: [{title: "Bookshop"}]}], private: {expenses: [{title: "Two books", cost: 30}]}});
    await until("the question", `document.querySelector("dialog.ask[open]")`);
    assert.equal(await run(`return document.querySelector("dialog.ask h2").textContent;`), "Private expenses in the file");
    await answer("yes");
    assert.match(await toastText(), /Private expenses added: 1\./);
    const weekend = await rec("a-weekend-2027-06-05");
    assert.deepEqual([weekend.priv.owner, weekend.priv.expenses[0].title], [owner, "Two books"]);
    await run(`location.hash = "#trips";`);
    await until("the trips page", `document.querySelector('[data-act="open"][data-id="demo-lisbon"]')`);
    await run(`document.querySelector('[data-act="open"][data-id="demo-lisbon"]').click(); await new Promise(r => setTimeout(r, 300));`);
  });

  await step("a .json file shared on Android is loaded, through the service worker", async () => {
    await run(`await navigator.serviceWorker.ready;`);
    if(!await run(`return !!navigator.serviceWorker.controller;`)){ await reload(); await until("the service worker", `!!navigator.serviceWorker.controller`); }
    const shared = {format: "travel-in-my-pocket/changes", trip: "demo-lisbon", changes: [{update: {day: "2027-05-14", stop: "se", set: {tag: "Shared as a file"}}}]};
    await run(`const fd = new FormData(); fd.append("title", "changes.json"); fd.append("file", new File([${JSON.stringify(JSON.stringify(shared))}], "changes.json", {type: "application/json"})); const res = await fetch("share", {method: "POST", body: fd}); window.__shareStatus = res.status; location.href = location.pathname + "?shared=1#day-1";`);
    // In the trip (the Cathedral was skipped above: a stop skipped shows no signals, W3).
    await until("the change applied", `await new Promise(r => { const q = indexedDB.open("travel-in-my-pocket"); q.onsuccess = () => { const g = q.result.transaction("trips").objectStore("trips").get("demo-lisbon"); g.onsuccess = () => r(g.result.trip.days[0].stops.some(s => s.tag === "Shared as a file")); }; })`);
    assert.equal(await run(`return location.search;`), "", "nothing left in the address");
    assert.equal(await run(`return (await caches.open("timp-share").then(c => c.match("shared"))) === undefined;`), true, "read once, then gone");
  });

  await step("a file with its history: pasted on a phone that never had the trip, its History has every version", async () => {
    const file = JSON.parse(readFileSync(new URL("../examples/demo-trip.json", import.meta.url), "utf8"));
    delete file.private;
    const {trip: root} = await prepare({...file, id: "history-check", title: "History check"});
    const v1 = await commit(addStop(root, {date: root.days[0].date}, {time: "18:00", title: "Added before"}).trip, root);
    const v2 = await commit(addStop(v1, {date: root.days[0].date}, {time: "19:00", title: "Added last"}).trip, v1);
    await run(`location.hash = "#trips"; await new Promise(r => setTimeout(r, 200)); document.querySelector('[data-act="paste-any"]').click(); await new Promise(r => setTimeout(r, 200));
      document.querySelector("#paste-text").value = ${JSON.stringify(historyText(v2, null, [v1, root]))}; document.querySelector("#paste-text").closest("form").requestSubmit();`);
    await until("the trip", taken("History check"), 15000);
    await run(`location.hash = "#trips";`);
    await until("its card", `document.querySelector('[data-act="trip-menu"][data-id="history-check"]')`);
    await run(`${inSheet("history-check", "history")}.click();`);
    await until("its history", `document.querySelectorAll("dialog.history .vid").length === 3`, 15000);
    assert.equal(await run(`return document.querySelectorAll("dialog.history .away").length;`), 0, "nothing on other phones");
    // As it was for the next steps: every sheet closed, the example the open trip again.
    await run(`document.querySelectorAll("dialog[open]").forEach(d => d.close()); location.hash = "#trips";`);
    await until("the example's card", `document.querySelector('[data-act="open"][data-id="demo-lisbon"]')`);
    await run(`document.querySelector('[data-act="open"][data-id="demo-lisbon"]').click(); await new Promise(r => setTimeout(r, 300));`);
  });

  await step("deleting a trip asks first; Escape or Cancel keep it", async () => {
    await run(`location.hash = "#trips";`);
    await until("the trips page", `document.querySelector('[data-act="trip-menu"][data-id="evil"]')`);
    const remove = `${inSheet("evil", "remove")}.click();`;
    await run(remove);
    await until("the question", `document.querySelector("dialog.ask[open]")`);
    assert.match(await run(`return document.querySelector("dialog.ask p").textContent;`), /is removed from this phone, with its ticks and its versions/);
    await run(`document.querySelector("dialog.ask").dispatchEvent(new Event("cancel", {cancelable: true})); await new Promise(r => setTimeout(r, 100));`);
    assert.equal(await count('[data-act="trip-menu"][data-id="evil"]'), 1, "Escape keeps the trip");
    await run(remove);
    await until("the question", `document.querySelector("dialog.ask[open]")`);
    await run(`document.querySelector('dialog.ask [data-answer="yes"]').click(); await new Promise(r => setTimeout(r, 400));`);
    assert.equal(await count('[data-act="trip-menu"][data-id="evil"]'), 0);
  });

  await step("a locked trip stays at its version: no edit, no changes pasted, no deleting; unlocked, as before", async () => {
    const card = `[...document.querySelectorAll(".tripcard")].find(c => c.querySelector('[data-id="demo-lisbon"]'))`;
    await run(`location.hash = "#trips";`);
    await until("the trip", `${card}`);
    const version = await run(`const d = ${tripSheet("demo-lisbon")}, v = d.querySelector("[data-version]").dataset.version; d.close(); return v;`);
    await run(`${inSheet("demo-lisbon", "lock")}.click();`);
    await until("asked", `document.querySelector("dialog.ask[open]")`);
    assert.equal(await text("dialog.ask #ask-title"), "Lock this trip?");
    await run(`document.querySelector('dialog.ask [data-answer="yes"]').click(); await new Promise(r => setTimeout(r, 300));`);
    assert.equal(await run(`return ${card}.querySelector("[data-locked]").textContent;`), "Locked");
    assert.equal(await run(sheetSays("demo-lisbon", '[data-act="lock"]')), "Unlock");
    // The day: said so, no + button.
    await run(`${card}.querySelector('[data-act="open"]') && ${card}.querySelector('[data-act="open"]').click(); location.hash = "#day-1";`);
    await until("the day", `document.querySelector(".dayline [data-locked]")`);
    assert.equal(await run(`return !document.querySelector("[data-add-stop]");`), true, "locked: nothing to add");
    // Changes pasted (an assistant's): not taken.
    const changes = {format: "travel-in-my-pocket/changes", trip: "demo-lisbon", changes: [{update: {day: "2027-05-14", stop: "comercio", set: {time: "09:45"}}}]};
    await run(`location.hash = "#trips"; await new Promise(r => setTimeout(r, 200)); document.querySelector('[data-act="paste-any"]').click(); await new Promise(r => setTimeout(r, 200)); document.querySelector("#paste-text").value = ${JSON.stringify(JSON.stringify(changes))}; document.querySelector("#paste-text").closest("form").requestSubmit(); await new Promise(r => setTimeout(r, 600));`);
    await until("refused", `/is locked: these changes were not taken/.test(document.querySelector("#app .errbox") ? document.querySelector("#app .errbox").textContent : "")`);
    await run(`location.hash = "#trips";`);
    await until("the trip", `${card}`);
    assert.equal(await run(`const d = ${tripSheet("demo-lisbon")}, v = d.querySelector("[data-version]").dataset.version; d.close(); return v;`), version, "still at its version");
    // Deleting: refused, said.
    await run(`${inSheet("demo-lisbon", "remove")}.click();`);
    await until("said", `/unlock it in Trips to delete it/.test(document.getElementById("toast").textContent)`);
    assert.equal(await run(`return !!document.querySelector("dialog.ask[open]");`), false, "not even asked");
    // Unlocked: as before.
    await run(`${inSheet("demo-lisbon", "lock")}.click();`);
    await until("asked", `document.querySelector("dialog.ask[open]")`);
    await run(`document.querySelector('dialog.ask [data-answer="yes"]').click(); await new Promise(r => setTimeout(r, 300));`);
    assert.equal(await run(`return !!${card}.querySelector("[data-locked]");`), false);
    await run(`location.hash = "#day-1";`);
    await until("the day", `document.querySelector(".stop")`);
    assert.equal(await run(`return !document.querySelector("[data-add-stop]") || !!document.querySelector(".dayline [data-locked]");`), false);
  });

  await step("Trips: the open trip on top; the others a line each, grouped by when, sorted, found; a card opens its trip", async () => {
    // More trips on this phone: one under way, one coming, two past (two years).
    await run(`
      const st = await import(new URL("js/context/store.js", location.href)), tr = await import(new URL("js/trip/trips.js", location.href));
      const vs = (await import(new URL("js/context/objects.js", location.href))).versionStore(await st.backend());
      // The phone's own date (a trip without a time zone is on it), not UTC's: after midnight they differ.
      const day = n => new Date(Date.now() + n * 864e5).toLocaleDateString("sv");
      const mk = async (id, title, from, n, city, at) => {
        const days = Array.from({length: n}, (_, i) => ({date: day(from + i), city, stops: [{title: "Stop " + (i + 1)}]}));
        const {trip} = await tr.prepare({format: "travel-in-my-pocket/2", id, title, days});
        await vs.put(trip);
        await st.putTrip({id, trip, importedAt: at, fileName: "", exported: trip.version.id});
      };
      await mk("now-trip", "Zagreb now", -1, 5, "Zagreb", 1);
      await mk("next-trip", "Bergen next", 30, 3, "Bergen", 2);
      await mk("past-a", "Athens before", -400, 3, "Athens", 3);
      await mk("past-b", "Oslo before", -40, 2, "Oslo", 4);
      await st.setKV("active", "now-trip");`);
    await reload();
    await run(`location.hash = "#trips";`);
    await until("the page", `document.querySelector(".active-trip")`);
    assert.equal(await text(".active-trip .open b"), "Zagreb now");
    assert.match(await text(".active-trip .when"), /^Under way · day 2 of 5$/);
    const groups = await run(`return [...document.querySelectorAll(".trip-group")].map(h => h.textContent);`);
    assert.equal(groups[0], "Coming");
    assert.ok(groups.slice(1).every(g => /^Past · \d{4}$/.test(g)), groups.join(", "));
    const titles = () => run(`return [...document.querySelectorAll(".my-trips .tripcard .open b")].map(s => s.textContent);`);
    assert.equal((await titles())[0], "Bergen next", "coming first");
    assert.ok((await titles()).indexOf("Oslo before") < (await titles()).indexOf("Athens before"), "the latest past first");
    // By name: one list, in order. Kept for next time.
    await run(`const s = document.querySelector("[data-trips-sort]"); s.value = "name"; s.dispatchEvent(new Event("change", {bubbles: true}));`);
    const byName = await titles();
    assert.deepEqual(byName, [...byName].sort((a, b) => a.localeCompare(b, "en")));
    assert.equal(await run(`return document.querySelectorAll(".trip-group").length;`), 0);
    // Found by a city.
    if(await run(`return !!document.querySelector("[data-trips-search]");`)){
      await run(`const s = document.querySelector("[data-trips-search]"); s.value = "oslo"; s.dispatchEvent(new Event("input", {bubbles: true}));`);
      assert.deepEqual(await titles(), ["Oslo before"]);
      await run(`const s = document.querySelector("[data-trips-search]"); s.value = ""; s.dispatchEvent(new Event("input", {bubbles: true}));`);
    }
    // A card opens its trip (TR1).
    await run(`[...document.querySelectorAll(".tripcard")].find(d => d.textContent.includes("Bergen next")).querySelector('[data-act="open"]').click();`);
    await until("opened", `document.querySelector(".stop")`);
    await run(`location.hash = "#trips";`);
    await until("the page", `document.querySelector(".active-trip")`);
    assert.equal(await text(".active-trip .open b"), "Bergen next");
    assert.match(await text(".active-trip .when"), /^In 30 days$/);
    await run(`const s = document.querySelector("[data-trips-sort]"); s.value = "date"; s.dispatchEvent(new Event("change", {bubbles: true}));`);
  });

  await step("on the day itself the list starts from now: the mark of now, the next stop open, the ones done in a line, the next stop's bar off screen; no + (R14, V3)", async () => {
    // The example trip, moved to today on Lisbon's clock, with times around now.
    const trip = JSON.parse(readFileSync(new URL("../examples/demo-trip.json", import.meta.url), "utf8"));
    const [today, min] = await run(`const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {timeZone: "Europe/Lisbon", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23"}).formatToParts(new Date()).map(x => [x.type, x.value])); return [p.year + "-" + p.month + "-" + p.day, +p.hour * 60 + +p.minute];`);
    const at = m => { const x = Math.max(0, Math.min(1439, min + m)); return String(Math.floor(x / 60)).padStart(2, "0") + ":" + String(x % 60).padStart(2, "0"); };
    delete trip.version; delete trip.private;
    Object.assign(trip, {id: "today-trip", title: "Today in Lisbon", timezone: "Europe/Lisbon"});
    const day = {...trip.days[0], date: today, notes: undefined};
    // Enough stops for the next one to leave the screen when the list scrolls.
    const places = trip.days.flatMap(d => d.plans ? d.plans[0].stops : d.stops).filter(x => x.lat !== undefined && !x.choice).slice(0, 9);
    day.stops = places.map((x, i) => ({...x, id: undefined, time: at([-120, -60, 40, 70, 100, 130, 160, 190, 220][i])}));
    trip.days = [day];
    await run(`const dt = new DataTransfer(); dt.items.add(new File([${JSON.stringify(JSON.stringify(trip))}], "today.json", {type: "application/json"})); const f = document.getElementById("file"); f.files = dt.files; f.dispatchEvent(new Event("change"));`);
    await until("today's trip", taken("Today in Lisbon"));
    await run(`location.hash = "#day-1";`);
    await until("the day", `document.querySelectorAll(".stop").length === 9`);
    if(await run(`return document.querySelector("[data-day-more]").dataset.all === "1";`)) await dayAct("expand");
    await click("[data-tick]", 0);
    await click("[data-tick]", 1);
    assert.equal(await count(".stops.today"), 1);
    assert.equal(await count(".stop.compact"), 2, "the stops done today, in a line");
    assert.equal(await count(".stop.past"), 2, "behind now: the line in dots");
    assert.equal(await run(`return document.querySelector(".stops .now + .stop").classList.contains("next");`), true, "now, then the next stop");
    assert.match(await text(".stops .now .nt"), /^\d\d:\d\d · .+ in \d+ min$/);
    assert.equal(await run(`return document.querySelector(".stop.next [data-open]").getAttribute("aria-expanded");`), "true", "the next stop is open");
    // How long only until an hour, in hours when it is; a part of the day has none to count to.
    const mark = await run(`const {S, render} = await import(new URL("js/screens/shell.js", location.href)), rec = S.rec;
      const says = time => { const trip = structuredClone(rec.trip); trip.days[0].stops = trip.days[0].stops.slice(0, 3).map((s, i) => i === 2 ? {...s, title: "Fado", time} : s); S.rec = {...rec, trip}; render(); return [document.querySelector(".stops .now .nt").textContent.split(" · ")[1], document.querySelector(".nextbar small").textContent]; };
      const out = [says("night"), says(${JSON.stringify(at(75))})]; S.rec = rec; render(); return out;`);
    assert.deepEqual(mark[0], ["next: Fado", "Next"]);
    if(min < 1360) assert.match(mark[1].join(), /^Fado in 1 h 1\d min,Next, in 1 h 1\d min$/);
    assert.equal(await run(`return !document.querySelector(".fab");`), true, "nothing floats (R3)");
    assert.equal(await count(".addrow [data-add-stop]"), 1, "adding is the last row");
    // The next stop's bar: hidden while its card shows; there when it leaves the screen.
    await run(`document.querySelector(".stop.next").scrollIntoView({block: "center"});`);
    await until("no bar while the card shows", `document.querySelector(".nextbar").hidden`);
    await run(`document.querySelector(".stops").scrollIntoView({block: "end"}); window.scrollBy(0, 2000); await new Promise(r => setTimeout(r, 300));`);
    await until("the bar", `!document.querySelector(".nextbar").hidden`);
    assert.match(await run(`return document.querySelector(".nextbar .nb-go").href;`), /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&destination=/, "Directions from where the traveller is");
    await run(`document.querySelector(".nextbar [data-to-next]").click();`);
    await until("back to the next stop", `(() => { const r = document.querySelector(".stop.next").getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight; })()`);
    // The weather of today, as the service would answer it, kept on the phone: rain from
    // three hours ago to five hours ahead (WX1–WX3).
    const place = placeOf(places[0].lat, places[0].lng), h0 = Math.floor(Date.now() / 3600_000) * 3600_000;
    const forecast = {place, at: new Date().toISOString(), source: "MET Norway", hours: [-3, -2, -1, 0, 1, 2, 3, 4, 5].map(k => ({t: new Date(h0 + k * 3600_000).toISOString(), h: 1, temp: 16, wind: 3, rain: 2, sky: "rain"}))};
    await run(`const store = await import(new URL("js/context/store.js", location.href)); await store.setKV("wx:${place}", {at: Date.now(), forecast: ${JSON.stringify(forecast)}}); location.hash = "#trips";`);
    await until("the trips", `document.querySelector(".active-trip")`);
    await run(`location.hash = "#day-1";`);
    await until("the day's weather", `document.querySelector(".terminus .wx")`);
    assert.equal(await run(`return document.querySelector(".terminus .wx").getAttribute("aria-label");`), "Rain, 16 to 16 degrees");
    const outdoors = places.filter(x => ["park", "view", "walk"].includes(x.type)).length;
    assert.ok(outdoors > 0 && await run(`return [...document.querySelectorAll(".stop .sig")].filter(x => /^Rain at \\d\\d:\\d\\d$/.test(x.textContent)).length;`) > 0, "a stop outdoors, rain at its time");
    assert.match(await text(".dayline.urgent"), /Rain at \d\d:\d\d/);
    // Away from the app for a while, back on another day: no jump, the day starts at the top.
    await run(`location.hash = "#trips";`);
  });

  await step("a phone coming from 2.1 moves its full copies of versions into pieces", async () => {
    // Rebuild the 2.1 database: a trip, and two versions kept as full copies.
    const {trip: v1} = await prepare(JSON.parse(readFileSync(new URL("../examples/demo-trip.json", import.meta.url), "utf8")));
    const v2 = await commit(addStop(v1, {date: "2027-05-14"}, {time: "12:15", title: "Gelato"}).trip, v1);
    // A page of the same site without the app, so nothing keeps the database open.
    await run(`location.href = location.origin + "/examples/demo-trip.json";`);
    await until("a page without the app", `location.pathname === "/examples/demo-trip.json"`);
    await run(`await new Promise(r => { const d = indexedDB.deleteDatabase("travel-in-my-pocket"); d.onsuccess = d.onerror = d.onblocked = r; });
      await new Promise((resolve, reject) => {
        const q = indexedDB.open("travel-in-my-pocket", 2);
        q.onupgradeneeded = () => { const db = q.result; db.createObjectStore("trips", {keyPath: "id"}); db.createObjectStore("kv"); db.createObjectStore("versions"); };
        q.onsuccess = () => {
          const db = q.result, tx = db.transaction(["trips", "versions", "kv"], "readwrite");
          const v1 = ${JSON.stringify(v1)}, v2 = ${JSON.stringify(v2)};
          tx.objectStore("trips").put({id: v2.id, trip: v2, importedAt: 1, fileName: "old.json", exported: v1.version.id});
          tx.objectStore("versions").put(v1, v1.id + "@" + v1.version.id);
          tx.objectStore("versions").put(v2, v2.id + "@" + v2.version.id);
          tx.objectStore("kv").put(v2.id, "active");
          tx.oncomplete = () => { db.close(); resolve(); };
          tx.onerror = () => reject(tx.error);
        };
      });`);
    await run(`location.href = location.origin + "/#day-1";`);
    await until("the trip, opened by 2.2", `[...document.querySelectorAll(".stop .tt")].some(h => h.textContent === "Gelato")`);
    const counts = await run(`return await new Promise(r => { const q = indexedDB.open("travel-in-my-pocket"); q.onsuccess = () => { const db = q.result, tx = db.transaction(["versions", "commits", "objects"]); const out = {version: db.version}; let n = 0; for(const s of ["versions", "commits", "objects"]){ const c = tx.objectStore(s).count(); c.onsuccess = () => { out[s] = c.result; if(++n === 3){ db.close(); r(out); } }; } }; });`);
    assert.equal(counts.version, 3);
    assert.equal(counts.versions, 0, "the full copies are gone");
    assert.equal(counts.commits, 2, "both versions are kept, as commits");
    assert.ok(counts.objects > 10, `${counts.objects} pieces`);
  });
  await step("the Content-Security-Policy blocked nothing the app needs", async () => {
    assert.deepEqual(blocked(), []);
  });
}).then(() => { const api = fakeService(); return withApp(ctx => accountSteps({...ctx, service: api.state}), {api, host: "localhost"}); }).then(() => withApp(async ({run, until, reload, page}) => {
  // Borders rounded to whole pixels, as a phone does it: at the density the other steps have, nothing is.
  await step("on a screen of 2.625 pixels to a point the day's line is one: its axis the same in a card, a city, the night, now", async () => {
    await run(`document.querySelector('[data-act="demo"]').click();`);
    await until("the trip", `document.querySelector(".stop")`);
    assert.ok(await run(`return Math.abs(devicePixelRatio - 2.625) < .001 && parseFloat(getComputedStyle(document.querySelector(".stop")).borderLeftWidth) < 1;`), "a border of 1 is 2 whole pixels of 2.625");
    const axes = () => run(`return [...document.querySelectorAll(".stops > li")].map(li => { const r = li.querySelector(".rail, .nrail").getBoundingClientRect(); return [li.className.split(" ")[0], ((r.left + r.width / 2) * devicePixelRatio).toFixed(2)]; });`);
    await run(`location.hash = "#day-3"; await new Promise(r => setTimeout(r, 300));`);
    const day = await axes();
    // Today, for the mark of now.
    await run(`const {S, render} = await import(new URL("js/screens/shell.js", location.href)); S.rec.trip.days[2].date = new Date().toLocaleDateString("sv", {timeZone: S.rec.trip.timezone}); render();`);
    const all = [...day, ...await axes()];
    assert.deepEqual(["now", "night", "stop", "terminus"].filter(k => !all.some(x => x[0] === k)), []);
    assert.equal(new Set(all.map(x => x[1])).size, 1, JSON.stringify(all));
  });
  await step("a stop put on the map keeps no address that is a guess: its name in the day's city when it is there, elsewhere its position", async () => {
    await reload();   // the trip as it is saved
    await run(`location.hash = "#day-1"; const real = window.__real = window.fetch; window.fetch = (u, o) => /photon\\.komoot|cartociudad/.test(String(u)) ? Promise.resolve(new Response("{}")) : String(u).includes("nominatim") ? Promise.resolve(new Response(JSON.stringify([window.__at]))) : real(u, o);`);
    for(const [name, lat, lon, want] of [["Miradouro Exemplo", "38.72", "-9.13", "Miradouro Exemplo, Lisboa"], ["Universidade Exemplo", "40.2073", "-8.4263", null]]){
      await until("day 1", `!document.querySelector("dialog.sheet[open]") && document.querySelector("[data-add-stop]")`);
      await run(`window.__at = ${JSON.stringify({lat, lon, category: "tourism", type: "viewpoint", name, display_name: name, address: {}})}; document.querySelector("[data-add-stop]").click();`);
      await until("the form", `document.querySelector("dialog.sheet[open] [data-find]")`);
      await run(`const f = document.getElementById("stop-title"); f.value = ${JSON.stringify(name)}; f.dispatchEvent(new Event("input", {bubbles: true})); document.querySelector("[data-find]").click();`);
      await until("its position", `document.querySelector("[data-pos]").textContent.startsWith("${lat}")`, 10000);
      await run(`document.querySelector("dialog.sheet[open] [data-go]").click();`);
      await until("the stop", `[...document.querySelectorAll(".stop .tt")].some(x => x.textContent === ${JSON.stringify(name)})`);
      assert.equal(await run(`const {S} = await import(new URL("js/screens/shell.js", location.href)); return S.rec.trip.days[0].stops.find(s => s.title === ${JSON.stringify(name)}).address ?? null;`), want);
    }
    await run(`window.fetch = window.__real;`);
  });
  await step("the day's line goes where its stops are, whatever the day is called; a place nothing names says how far it is", async () => {
    const line = await run(`const {S, render} = await import(new URL("js/screens/shell.js", location.href)), trip = structuredClone(S.rec.trip), first = trip.days[0].stops.find(x => x.title === "Praça do Comércio");
      trip.days[0].stops = [first, {id: "far", title: "Far", lat: 38.52, lng: -8.9}, {id: "sea", title: "The sea", address: "Av. Dom Carlos I, 2750-310 Cascais, Portugal", lat: 38.6938, lng: -9.4192}];
      S.rec = {...S.rec, trip}; location.hash = "#day-1"; await new Promise(r => setTimeout(r, 300)); render();
      return [...document.querySelectorAll(".terminus")].map(x => x.textContent + " " + x.style.getPropertyValue("--c"));`);
    assert.deepEqual(line, ["Lisboa var(--p0)", "29 km var(--p3)", "Cascais var(--p3)"]);
    // A plan in another place than its day's name: the day, and the strip.
    await run(`location.hash = "#day-3"; await new Promise(r => setTimeout(r, 300)); [...document.querySelectorAll("[data-plan]")].find(b => b.textContent.startsWith("Cascais")).click(); await new Promise(r => setTimeout(r, 300));`);
    assert.deepEqual(await run(`return [...document.querySelectorAll(".terminus b")].map(b => b.textContent);`), ["Lisboa", "Cascais", "Lisboa"]);
  });
  await step("what does not add up between two stops: impossible, on the stop that is the mistake, or little time; on the stop only, not over the day; gone once skipped, and never for who only reads (WT1–WT4)", async () => {
    const seen = await run(`const {S, render} = await import(new URL("js/screens/shell.js", location.href)), rec = S.rec, trip = structuredClone(rec.trip), first = trip.days[0].stops.find(x => x.title === "Praça do Comércio");
      const at = (id, time, lat, lng) => ({id, title: id, time, lat, lng, address: "Rua Exemplo 1, 1100-001 Lisboa, Portugal"});
      trip.days[0].stops = [{...first, time: "10:00"}, {...at("Temple", "11:00", 35.68, 139.77), address: "Example 1, Tokyo 111-0032, Japan"}, at("Lunch", "13:00", 38.71, -9.13), {...at("Palace", "13:20", 38.7976, -9.3907), address: "2710-609 Sintra, Portugal"}];
      const look = () => { render(); return [[...document.querySelectorAll(".stop")].map(x => [...x.querySelectorAll(".sig")].map(y => y.textContent).join()), document.querySelector(".dayline.urgent .tx")?.textContent ?? "", [...document.querySelectorAll(".terminus b")].map(x => x.textContent)]; };
      location.hash = "#day-1"; await new Promise(r => setTimeout(r, 300)); const state = S.state, out = [];
      S.rec = {...rec, trip}; out.push(look());
      S.state = {...state, skipped: {...state.skipped, [trip.days[0].date + "||Temple"]: 1}}; out.push(look());
      S.state = state; S.rec = {...rec, trip, locked: true}; out.push(look()); S.rec = rec; S.state = state; render(); return out;`);
    assert.deepEqual(seen[0], [["", "Impossible, 11,148 km away", "", "Little time, 25 km in 20 min"], "", ["Lisboa", "Sintra"]]);
    assert.deepEqual(seen[1].slice(0, 2), [["", "", "", "Little time, 25 km in 20 min"], ""]);
    assert.deepEqual(seen[2].slice(0, 2), [["", "", "", ""], ""]);
  });
  await step("a choice still to make: an option looked at, another, Close, all without a pixel moving; it stays to choose until one is chosen, and the one chosen stays where it was (TM12, P1)", async () => {
    const stop = (title, time, more) => ({title, time, type: "food", ...more}), some = ["10:00", "11:00", "12:00", "13:00", "14:00"].map((x, i) => stop("Stop " + (i + 1), x));
    const options = ["A", "B", "C"].map((x, i) => stop("Option " + x, "20:00", {choice: "Dinner", cost: 24 + i, currency: "EUR", text: "What it says."}));
    const trip = {format: "travel-in-my-pocket/2", id: "choice-check", title: "Choice check", timezone: "Europe/Lisbon", days: [{date: "2027-05-14", city: "Lisboa", stops: [...some, ...options, stop("After", "22:00")]}, {date: "2027-05-15", city: "Lisboa", stops: [...some, ...options]}]};
    await run(`const dt = new DataTransfer(); dt.items.add(new File([${JSON.stringify(JSON.stringify(trip))}], "choice.json", {type: "application/json"})); const f = document.getElementById("file"); f.files = dt.files; f.dispatchEvent(new Event("change", {bubbles: true}));`);
    await until("the trip", taken("Choice check"));
    // Where everything of the day is on the screen, to a hundredth of a pixel, at every frame until all is still; and the focus.
    const seen = tap => run(`const all = () => [...document.querySelectorAll(".stops > li, .opts > .stop, .rd, .gh b, .gh > span:not([class])")].map(e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.height].map(x => x.toFixed(2)).join(" "); }).join("|");
      const was = all(); ${tap}; const frames = new Set(); for(let t0 = performance.now(); performance.now() - t0 < 450; await new Promise(r => requestAnimationFrame(r))) frames.add(all());
      return {still: frames.size === 1 && frames.has(was), says: document.querySelector(".dayline.urgent .tx")?.textContent ?? "", head: document.querySelector(".group .gh").textContent, focus: document.activeElement.closest(".stop")?.querySelector(".tt").textContent ?? ""};`);
    const option = x => `[...document.querySelectorAll(".opts > .stop, .group > .stop")].find(e => e.querySelector(".tt").textContent === "Option ${x}")`, look = x => seen(option(x) + `.querySelector(".rd").click()`);
    const open = {still: true, says: "Dinner: to choose", head: "Dinner3 options · €24–€26Close"};
    for(const day of [1, 2]){   // the group in the middle of a day, and at its end
      await run(`location.hash = "#day-${day}"; await new Promise(r => setTimeout(r, 400)); document.querySelector(".group").scrollIntoView({block: "${day === 1 ? "center" : "end"}"}); await new Promise(r => setTimeout(r, 200));`);
      assert.deepEqual(await look("A"), {...open, focus: "Option A"}, `day ${day}: looked at`);
      assert.deepEqual(await look("C"), {...open, focus: "Option C"}, `day ${day}: another`);
      assert.deepEqual(await seen(`document.querySelector(".gclose").click()`), {...open, head: "Dinner3 options · €24–€26To choose", focus: "Option C"}, `day ${day}: closed`);
    }
    await look("B");
    const top = () => run(`return Math.round(${option("B")}.querySelector(".tt").getBoundingClientRect().top);`), at = await top();
    const chosen = await seen(`document.querySelector("[data-look-choose]").click()`);
    assert.deepEqual([chosen.says, chosen.focus, await run(`return document.querySelectorAll(".opts").length;`)], ["", "Option B", 0], "chosen: the group closes on it");
    assert.ok(Math.abs(await top() - at) <= 1, `chosen: where it was, ${at}, now ${await top()}`);
  });
  await step("the windows (SH1, SH9): each as tall as the others, under the bar of days; the title and × stay at the top, the buttons at the bottom, the rest scrolls between, a field never under them", async () => {
    const top = await run(`return Math.round(document.querySelector(".strip").getBoundingClientRect().bottom);`), menu = id => `document.querySelector("[data-day-more]").click(); await new Promise(r => setTimeout(r, 200)); document.querySelector('.smenu [data-id="${id}"]').click();`;
    const windows = {"a new stop": `document.querySelector("[data-add-stop]").click();`, "paste": `document.querySelector("[data-add-paste]").click();`, "the day": menu("edit-day"), "another plan": menu("add-plan"), "moving the day": menu("move-day"),
      "the trip": `location.hash = "#trips"; await new Promise(r => setTimeout(r, 500)); document.querySelector('[data-act="trip-menu"]').click();`, "its history": `document.querySelector('[data-act="trip-menu"]').click(); await new Promise(r => setTimeout(r, 300)); document.querySelector('dialog[open] [data-act="history"]').click();`};
    await run(`location.hash = "#day-1"; await new Promise(r => setTimeout(r, 400)); scrollTo(0, 0);`);
    for(const [name, open] of Object.entries(windows)){
      const o = await run(`${open} await new Promise(r => setTimeout(r, 600)); const d = document.querySelector("dialog.sheet[open]"), r = e => e.getBoundingClientRect(), f = d.firstElementChild, bar = f.querySelector(":scope > .sheet-actions:last-child"), head = f.querySelector(".sheet-head"), out = {top: Math.round(r(d).top), bottom: Math.round(r(d).bottom - innerHeight), edge: d.classList.contains("scrolled")};
        const more = document.createElement("div"); more.style.cssText = "flex:none;height:900px"; (bar || f).insertAdjacentElement(bar ? "beforebegin" : "beforeend", more); d.scrollTop = 400; await new Promise(r => setTimeout(r, 120));
        out.head = Math.round(r(head).top - r(d).top); out.close = document.elementFromPoint(r(head.querySelector("[data-close]")).left + 20, r(head).top + 30)?.closest("[data-close]") !== null; out.bar = bar ? Math.round(r(d).bottom - r(bar).bottom) : 0; out.edgeThen = d.classList.contains("scrolled");
        const field = f.querySelector("input:not([type=checkbox]):not([hidden]), textarea"); if(field && field.offsetHeight){ field.scrollIntoView({block: "nearest"}); await new Promise(r => setTimeout(r, 60)); out.under = r(field).top < r(head).bottom - 1; }
        document.querySelectorAll("dialog[open]").forEach(x => x.close()); await new Promise(r => setTimeout(r, 150)); return out;`);
      assert.ok(Math.abs(o.top - top) <= 1, `${name}: from ${o.top}, the bar of days ends at ${top}`);   // to the phone's own pixel
      assert.deepEqual({...o, top, under: !!o.under}, {top, bottom: 0, edge: false, head: 0, close: true, bar: 0, edgeThen: true, under: false}, name);
    }
    await run(`location.hash = "#day-1"; await new Promise(r => setTimeout(r, 400));`);
  });
  await step("a window's rows (TM6, ST3): the one tapped stays under the finger; one left open closes only above, out of sight; what opens is read whole; no room left empty once scrolled; its value not said twice", async () => {
    await run(`location.hash = "#day-1"; await new Promise(r => setTimeout(r, 400)); document.querySelector("[data-add-stop]").click(); await new Promise(r => setTimeout(r, 600));`);
    // Each row tapped where it is, as with a finger: where it goes in the first frame, what is open, whether what opened is all in sight at the end.
    const tap = k => run(`const d = document.querySelector("dialog.sheet[open]"), h = d.querySelector('.dhead[aria-controls="row-${k}"]'), body = d.querySelector("#row-${k}"), y = e => e.getBoundingClientRect(), title = d.querySelector(".sheet-head"), bar = d.querySelector(".sheet-actions.fixed");
      if(y(h).bottom > y(bar).top){ d.scrollTop += y(h).bottom - y(bar).top + 10; await new Promise(r => setTimeout(r, 250)); } const was = y(h).top; h.click(); const first = Math.round(y(h).top - was); await new Promise(r => setTimeout(r, 900));
      return {first, open: [...d.querySelectorAll('.dhead[aria-expanded="true"]')].map(x => x.getAttribute("aria-controls").slice(4)).join(), whole: body.hidden ? null : y(body).bottom <= y(bar).top + 1 && y(h).top >= y(title).bottom - 1, value: getComputedStyle(h.querySelector(".v")).visibility};`);
    assert.deepEqual(await tap("type"), {first: 0, open: "type", whole: true, value: "hidden"});
    assert.deepEqual(await tap("booking"), {first: 0, open: "type,booking", whole: true, value: "hidden"}, "both in sight: both open");
    assert.deepEqual(await tap("cost"), {first: 0, open: "type,booking,cost", whole: true, value: "hidden"});
    // Scrolled past the first one, a row further down: it closes, out of sight, the others in sight do not, and the row tapped does not move.
    await run(`const d = document.querySelector("dialog.sheet[open]"), y = e => e.getBoundingClientRect(); d.scrollTop += y(d.querySelector("#row-type")).bottom - y(d.querySelector(".sheet-head")).bottom + 5; await new Promise(r => setTimeout(r, 300));`);
    assert.deepEqual(await tap("pos"), {first: 0, open: "booking,cost,pos", whole: true, value: "hidden"}, "the one above, out of sight, closed");
    // Shut at the end of the form: nothing moves; scrolled up a little, the room kept for it goes, and the form ends where its last row does.
    assert.deepEqual(await tap("pos"), {first: 0, open: "booking,cost", whole: null, value: "visible"});
    assert.ok(await run(`const d = document.querySelector("dialog.sheet[open]"); d.scrollTop = 0; await new Promise(r => setTimeout(r, 400)); d.scrollTop = 1e6; await new Promise(r => setTimeout(r, 400)); return Math.round(d.querySelector(".sheet-actions.fixed").getBoundingClientRect().top - [...d.querySelectorAll(".srow")].at(-1).getBoundingClientRect().bottom);`) <= 20, "no empty room");
    await run(`document.querySelector("dialog.sheet[open] [data-close]").click(); await new Promise(r => setTimeout(r, 200));`);
  });
  await step("on an iPhone too (SH9, SH10): nothing of the day shows under a window lifted by the keyboard; a text grows as it is written, up to eight lines, then a thumb at its side says it scrolls; one already long is all in sight when its row opens; what is written stays above the buttons", async () => {
    await run(`location.hash = "#day-1"; await new Promise(r => setTimeout(r, 400));`);
    // Under a window, its own colour, for as far as the keyboard may lift it; a text field as tall as its words, both by the browser and by the app.
    for(const own of [true, false]){
      const o = JSON.parse(await run(`const real = CSS.supports; if(${!own}) CSS.supports = (...a) => a[0] === "field-sizing" ? false : real.apply(CSS, a); try{ document.querySelector("[data-add-stop]").click(); await new Promise(r => setTimeout(r, 500)); const d = document.querySelector("dialog.sheet[open]"); if(${!own}){ const st = document.createElement("style"); st.textContent = "textarea.grows{field-sizing:fixed !important}"; d.append(st); }
        const f = document.getElementById("stop-text"), bar = d.querySelector(".sheet-actions.fixed"), y = e => e.getBoundingClientRect(), head = d.querySelector('.dhead[aria-controls="row-text"]'), was = y(head).top; f.value = Array(40).fill("Written before").join("\\n"); head.click(); const first = Math.round(y(head).top - was); await new Promise(r => setTimeout(r, 900));
        const opened = {first, tall: f.offsetHeight, thumb: f.style.getPropertyValue("--thumb"), whole: y(d.querySelector("#row-text")).bottom <= y(bar).top + 1 && y(head).top >= y(d.querySelector(".sheet-head")).bottom - 1}; const h = [], px = n => parseFloat(f.style.getPropertyValue(n)) || 0;
        // Written with the end of the field under the buttons, as Safari leaves it: the app brings it above them. Measured: its height, whether all is in sight, the room to the buttons, its thumb.
        const write = async v => { f.focus({preventScroll: true}); f.value = v; d.scrollTop = Math.max(0, d.scrollTop - 150); f.dispatchEvent(new Event("input", {bubbles: true})); await new Promise(r => setTimeout(r, 60)); h.push({tall: f.offsetHeight, all: f.scrollHeight <= f.clientHeight + 1, over: Math.round(bar.getBoundingClientRect().top - f.getBoundingClientRect().bottom), thumb: px("--thumb"), at: px("--thumb-at")}); };
        const lines = n => Array(n).fill("A line of it").join("\\n");
        for(const n of [0, 3, 8, 9, 40]) await write(lines(n));
        f.scrollTop = 1e6; await new Promise(r => setTimeout(r, 100)); const end = px("--thumb-at") + px("--thumb"), inside = f.clientHeight, drawn = getComputedStyle(f).backgroundSize; await write(lines(1));
        const what = document.getElementById("stop-title"), marked = []; for(const v of ["A name", "A long name, ".repeat(30)]){ what.value = v; what.dispatchEvent(new Event("input", {bubbles: true})); marked.push(parseFloat(what.style.getPropertyValue("--thumb")) > 0 && what.scrollHeight > what.clientHeight + 1); } what.value = ""; what.dispatchEvent(new Event("input", {bubbles: true}));
        const page = () => [getComputedStyle(document.body).backgroundColor === getComputedStyle(d).backgroundColor, getComputedStyle(document.querySelector("main")).visibility].join(), writing = page(); f.blur(); const read = page(); f.focus(); document.querySelector("dialog.sheet[open] [data-close]").click(); await new Promise(r => setTimeout(r, 200)); const {backgroundColor} = getComputedStyle(document.body), closed = [backgroundColor !== "rgba(0, 0, 0, 0)", getComputedStyle(document.querySelector("main")).visibility].join();
        return JSON.stringify({opened, h, end, inside, drawn, marked, writing, read, closed}); }finally{ CSS.supports = real; }`));
      const [empty, three, eight, nine, forty, one] = o.h, how = (own ? "the browser: " : "the app: ") + JSON.stringify(o);
      assert.ok(empty.tall >= 80 && Math.abs(three.tall - empty.tall) <= 6 && eight.tall > three.tall + 100 && Math.abs(one.tall - empty.tall) <= 2, how);
      assert.ok(eight.all && eight.thumb === 0 && !nine.all && Math.abs(nine.tall - eight.tall) <= 1 && forty.tall === nine.tall, `eight lines whole, no more: ${how}`);
      assert.ok(nine.thumb > forty.thumb && forty.thumb >= 24 && forty.at < 10 && o.end > o.inside - 10 && o.end <= o.inside && /^3px (?!0px)/.test(o.drawn), `the thumb, shorter the longer the text, at its end at the end: ${how}`);
      assert.ok(o.h.every(x => x.over >= 7), `above the buttons: ${how}`);
      assert.ok(o.opened.first === 0 && Math.abs(o.opened.tall - forty.tall) <= 1 && parseFloat(o.opened.thumb) === forty.thumb && o.opened.whole, `a long one there already, its row opened: as tall as it gets, all in sight: ${how}`);
      assert.deepEqual(o.marked, [false, true], "the name of a stop, longer than its three lines: the same thumb");
      assert.deepEqual([o.writing, o.read, o.closed], ["true,hidden", "false,visible", "true,visible"], "the page under it, which an iPhone shows: of its colour and not drawn, only while one writes");
    }
    // In the middle of a wide screen the page is seen around the window: it stays.
    await page("Emulation.setDeviceMetricsOverride", {...PHONE, width: 1000, height: 800});
    try{ assert.equal(await run(`document.querySelector("[data-add-stop]").click(); await new Promise(r => setTimeout(r, 500)); document.getElementById("stop-title").focus(); const is = document.activeElement.id + " " + getComputedStyle(document.querySelector("main")).visibility; document.querySelector("dialog.sheet[open] [data-close]").click(); return is;`), "stop-title visible"); }
    finally{ await page("Emulation.setDeviceMetricsOverride", PHONE); await run(`await new Promise(r => setTimeout(r, 300));`);
    }
  });
  await step("a text holds 2,000 characters (SH11): counted near the end, red past it; Save leads there and nothing is cut; one longer already stays; a day's notes too", async () => {
    await run(`location.hash = "#day-1"; await new Promise(r => setTimeout(r, 400)); document.querySelector("[data-add-stop]").click(); await new Promise(r => setTimeout(r, 500));`);
    const write = (id, n) => run(`const f = document.getElementById("${id}"); f.value = "x".repeat(${n}); f.dispatchEvent(new Event("input", {bubbles: true})); await new Promise(r => setTimeout(r, 50)); const c = document.getElementById("${id}-count"); return c ? [c.textContent, c.classList.contains("over"), f.getAttribute("aria-describedby") === c.id] : null;`);
    const open = k => run(`document.querySelector('dialog.sheet[open] .dhead[aria-controls="row-${k}"][aria-expanded="false"]')?.click(); await new Promise(r => setTimeout(r, 400));`);
    const save = () => run(`document.querySelector("dialog.sheet[open] form").requestSubmit(); await new Promise(r => setTimeout(r, 500)); const d = document.querySelector("dialog.sheet[open]"); return d ? document.activeElement.id : "saved";`);
    await open("text");
    assert.equal(await write("stop-text", 1799), null, "nothing said while there is room");
    assert.deepEqual(await write("stop-text", 1800), ["1,800 of 2,000 characters", false, true]);
    assert.deepEqual(await write("stop-text", 2001), ["2,001 of 2,000 characters: shorten it to save", true, true]);
    // Its row closed, Save opens it and goes to the text; the count is seen, above the buttons.
    await run(`document.getElementById("stop-title").value = "A long story"; document.querySelector('.dhead[aria-controls="row-text"]').click(); await new Promise(r => setTimeout(r, 400));`);
    assert.equal(await save(), "stop-text");
    assert.deepEqual(await run(`const c = document.getElementById("stop-text-count").getBoundingClientRect(); return [document.getElementById("stop-text").value.length, c.height > 0 && c.bottom <= document.querySelector("dialog.sheet[open] .sheet-actions.fixed").getBoundingClientRect().top];`), [2001, true]);
    assert.deepEqual(await write("stop-text", 2000), ["2,000 of 2,000 characters", false, true]);
    assert.equal(await save(), "saved");
    // One longer than that already, written in the form as it opens: saved as it is or shorter, not longer. A day's notes, each with its own count.
    await run(`document.querySelector("[data-add-stop]").click(); await new Promise(r => setTimeout(r, 500)); document.getElementById("stop-title").value = "From a file"; document.getElementById("stop-text").textContent = "x".repeat(2500);`);
    await open("text");
    assert.deepEqual(await write("stop-text", 2501), ["2,501 of 2,000 characters: shorten it to save", true, true]);
    assert.equal(await save(), "stop-text");
    assert.deepEqual(await write("stop-text", 2500), ["2,500 of 2,000 characters", true, true]);
    assert.equal(await save(), "saved");
    await run(`document.querySelector("[data-day-more]").click(); await new Promise(r => setTimeout(r, 300)); document.querySelector('.smenu [data-do="edit"], .smenu button').click(); await new Promise(r => setTimeout(r, 500));`);
    await open("notes");
    const id = await run(`document.querySelector("[data-note-add]").click(); await new Promise(r => setTimeout(r, 100)); return [...document.querySelectorAll("#day-notes textarea")].at(-1).id;`);
    assert.deepEqual(await write(id, 2100), ["2,100 of 2,000 characters: shorten it to save", true, true]);
    assert.deepEqual(await run(`const li = document.getElementById("${id}").parentElement, y = e => e.getBoundingClientRect(), [f, c, x] = [li.querySelector("textarea"), li.querySelector(".count"), li.querySelector(".iconbtn")].map(y); return [c.top >= f.bottom, Math.abs(x.top - f.top) < 6, x.left >= f.right];`), [true, true, true], "the count under its note, the note's × beside it");
    assert.equal(await save(), id);
    await run(`document.querySelector("dialog.sheet[open] [data-close]").click(); await new Promise(r => setTimeout(r, 300));`);
  });
  await step("Delete stop, the last of an opened stop's ⋯ (SM7): it asks first; Cancel keeps it; an option leaves its group; not for who only reads", async () => {
    await run(`location.hash = "#day-1"; await new Promise(r => setTimeout(r, 400));`);
    const titles = () => run(`return [...document.querySelectorAll(".stop .tt")].map(x => x.textContent);`), was = await titles();
    const ask = async title => {
      await run(`${A} const li = [...document.querySelectorAll(".stop")].find(x => x.querySelector(".tt").textContent === "${title}"), sid = li.dataset.sid, now = () => document.querySelector('.stop[data-sid="' + sid + '"]');
        if(!now().querySelector("[data-stop-more]")){ now().querySelector("[data-open]").click(); await new Promise(r => setTimeout(r, 300)); } now().querySelector("[data-stop-more]").click(); await new Promise(r => setTimeout(r, 200)); [...document.querySelectorAll(".smenu [role=menuitem]")].at(-1).click();`);
      await until("the question", `document.querySelector("dialog.ask[open]")`);
      return run(`const d = document.querySelector("dialog.ask"); return [d.querySelector("h2").textContent, d.textContent.includes("«${title}»"), document.activeElement.dataset.answer];`);
    };
    const answer = x => run(`document.querySelector('dialog.ask [data-answer="${x}"]').click(); await new Promise(r => setTimeout(r, 500));`);
    assert.deepEqual(await ask("Stop 2"), ["Delete this stop?", true, "no"]);
    await answer("no");
    assert.deepEqual(await titles(), was, "cancelled: nothing gone");
    await ask("Stop 2"); await answer("yes");
    assert.match(await run(`return document.getElementById("toast").textContent;`), /Stop deleted/);
    assert.deepEqual(await titles(), was.filter(x => x !== "Stop 2"));
    // Options, the group still to choose: one of three, two are left; one of two, a plain stop.
    await ask("Option A"); await answer("yes");
    assert.deepEqual(await run(`return [...document.querySelectorAll(".opts .tt")].map(x => x.textContent);`), ["Option B", "Option C"]);
    await ask("Option C"); await answer("yes");
    assert.deepEqual([await run(`return document.querySelectorAll(".group").length;`), (await titles()).filter(x => x.startsWith("Option"))], [0, ["Option B"]]);
    const left = await titles();
    await reload(); await until("the day", `document.querySelectorAll(".stop").length > 3`);
    assert.deepEqual(await titles(), left, "saved");
    // Locked, the menu is the same and says so at the tap, without a question; read only, there is nothing to change it with.
    const menu = rec => run(`const {S, render} = await import(new URL("js/screens/shell.js", location.href)), was = S.rec; S.rec = {...was, ...${JSON.stringify(rec)}}; render(); if(!document.querySelector("[data-stop-more]")){ document.querySelector("[data-open]").click(); await new Promise(r => setTimeout(r, 300)); }
      document.querySelector("[data-stop-more]").click(); await new Promise(r => setTimeout(r, 200)); const lines = [...document.querySelectorAll(".smenu [role=menuitem]")], out = lines.map(x => x.textContent); lines.at(-1).click(); await new Promise(r => setTimeout(r, 300));
      const asked = !!document.querySelector("dialog.ask, dialog.about"), said = document.getElementById("toast").textContent; document.querySelectorAll("dialog[open]").forEach(d => d.close()); S.rec = was; render(); return [out.at(-1), asked, said];`);
    const [last, asked, said] = await menu({locked: true});
    assert.deepEqual([last, asked], ["Delete stop", false]); assert.match(said, /locked/i);
    assert.equal((await menu({share: {id: "t", role: "read"}}))[0], "About this stop");
    // The day's: there with two days; not when it is locked or read only, nor for the only day of a trip.
    const day = (rec, only = false) => run(`const {S, render} = await import(new URL("js/screens/shell.js", location.href)), was = S.rec; S.rec = {...was, ...${JSON.stringify(rec)}}; if(${only}) S.rec.trip = {...was.trip, days: was.trip.days.slice(0, 1)}; render();
      document.querySelector("[data-day-more]").click(); await new Promise(r => setTimeout(r, 200)); const out = !!document.querySelector('.smenu [data-id="delete-day"]'); document.dispatchEvent(new KeyboardEvent("keydown", {key: "Escape", bubbles: true})); S.rec = was; render(); return out;`);
    assert.deepEqual([await day({}), await day({locked: true}), await day({share: {id: "t", role: "read"}}), await day({}, true)], [true, false, false, false]);
    assert.deepEqual(await titles(), left);
  });
}, {density: 2.625})).then(() => withApp(async ({run, until, page, touch, unreachable}) => {
  // The example as it comes, for what moves its stops.
  await run(`document.querySelector('[data-act="demo"]').click();`);
  await until("the trip", `document.querySelectorAll(".stop").length > 4`);
  await step("an opened stop's time is a button (TI7): nothing moves as it comes, its touch is large enough; its window changes it along the day's bar (TI8), the wheels with it; Set moves the stop, Undo puts it back", async () => {
    await run(`location.hash = "#day-1"; await new Promise(r => setTimeout(r, 400)); document.querySelector(".stop.open [data-open]")?.click(); await new Promise(r => setTimeout(r, 300));`);
    const CASTLE = `[...document.querySelectorAll(".stop")].find(s => s.textContent.includes("Castelo"))`, order = () => run(`return [...document.querySelectorAll(".stop")].map(s => s.querySelector(".tm").textContent + " " + s.querySelector(".tt").textContent);`), was = await order();
    assert.equal(await run(`return document.querySelectorAll("[data-stop-time]").length;`), 0, "not on a closed stop: a tap there opens it");
    const [closed, opened] = await run(`const at = () => [".tm", "[data-open]"].map(x => { const r = ${CASTLE}.querySelector(x).getBoundingClientRect(); return [r.left, r.top].map(Math.round); }), a = at(); ${CASTLE}.querySelector("[data-open]").click(); await new Promise(r => setTimeout(r, 500)); return [a, at()];`);
    assert.deepEqual(opened, closed, "its time and its name where they were");
    // The finger's room around it: 44 px tall, from a little over it to its name's first line; the name under it still closes the stop.
    const room = await run(`const b = ${CASTLE}.querySelector("[data-stop-time]"), r = b.getBoundingClientRect(), x = r.left + r.width / 2, hit = y => document.elementFromPoint(x, y)?.closest("[data-stop-time]") === b; let n = 0; for(let y = r.top - 30; y < r.bottom + 30; y++) if(hit(y)) n++; return n;`);
    assert.ok(room >= 44, `${room} px`);
    await touch("[data-stop-time]");
    await until("the clock", `document.querySelector("dialog.clock[open]")`);
    const clock = () => run(`const d = document.querySelector("dialog.clock[open]"), w = k => +d.querySelector('[data-wheel="' + k + '"]').getAttribute("aria-valuenow"); return {set: d.querySelector("[data-yes]").textContent, wheels: [w("hh"), w("mm")], bar: +d.querySelector("[data-bar]").getAttribute("aria-valuenow"), tall: d.offsetHeight, warns: [...d.querySelectorAll(".clock-tell .warn")].map(p => p.textContent)};`);
    // Dragged from an hour to another along the bar, as by a finger.
    const drag = async (from, to) => { const [x, w, y] = await run(`const r = document.querySelector(".clock-bar .track").getBoundingClientRect(), b = document.querySelector("[data-bar]"); return [r.left, r.width, r.top + r.height / 2];`), first = await run(`return +document.querySelector("[data-bar]").getAttribute("aria-valuemin");`), at = m => x + (m - first) / (1440 - first) * w, mouse = (type, m, o = {}) => page("Input.dispatchMouseEvent", {type, x: at(m), y, button: "left", clickCount: 1, ...o});
      await mouse("mousePressed", from); for(let i = 1; i <= 6; i++) await mouse("mouseMoved", from + (to - from) * i / 6, {buttons: 1}); await mouse("mouseReleased", to); await run(`await new Promise(r => setTimeout(r, 300));`); };
    const first = await clock();
    assert.deepEqual([first.set, first.wheels, first.bar], ["Set 12:30", [12, 30], 750]);
    await drag(750, 900);
    const later = await clock();
    assert.deepEqual([later.set, later.wheels, later.bar, later.warns, later.tall], ["Set 15:00", [15, 0], 900, [], first.tall], "the wheels with it, the window as tall");
    await drag(900, 840);
    const same = await clock();
    assert.deepEqual([same.set, same.warns, same.tall], ["Set 14:00", ["Two stops at the same hour"], first.tall]);
    await run(`document.querySelector("[data-bar]").focus();`);
    for(const key of ["PageUp", "ArrowRight"]) await page("Input.dispatchKeyEvent", {type: "keyDown", key});
    assert.deepEqual((await clock()).wheels, [15, 5], "its arrows: an hour, five minutes");
    await touch("dialog.clock [data-yes]");
    await until("the castle after lunch", `${CASTLE}.querySelector(".tm").textContent === "15:05"`);
    const now = await order();
    assert.ok(now.findIndex(x => x.includes("Castelo")) === now.findIndex(x => x.includes("Lunch")) + 1, now.join());
    assert.equal(await run(`const r = ${CASTLE}.getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight - 100 && document.activeElement === ${CASTLE}.querySelector("[data-stop-time]");`), true, "in sight, where one was");
    await run(`document.querySelector("#toast .act").click(); await new Promise(r => setTimeout(r, 500));`);
    assert.deepEqual(await order(), was, "Undo: as it was");
    // Escape: nothing. Who only reads has no button.
    await run(`${CASTLE}.querySelector("[data-stop-time]").click(); await new Promise(r => setTimeout(r, 200)); document.querySelector("dialog.clock").dispatchEvent(new Event("cancel", {cancelable: true})); await new Promise(r => setTimeout(r, 200));`);
    assert.deepEqual(await order(), was);
    await run(`${CASTLE}.querySelector("[data-open]").click(); await new Promise(r => setTimeout(r, 300));`);
  });
  await step("the window of the time never changes its size (TI9), in both languages and on a narrow phone: its buttons as wide for every hour, its lines whole; nothing on the stop's line moves as its time becomes a button", async () => {
    for(const [width, lang] of [[320, "it"], [320, "en"], [390, "it"]]){
      await page("Emulation.setDeviceMetricsOverride", {...PHONE, width});
      await run(`location.hash = "#me"; await new Promise(r => setTimeout(r, 400)); document.querySelector('[data-lang="${lang}"]').click(); await new Promise(r => setTimeout(r, 300)); location.hash = "#day-1"; await new Promise(r => setTimeout(r, 400)); document.querySelector(".stop.open [data-open]")?.click(); await new Promise(r => setTimeout(r, 300));`);
      const line = `[...[...document.querySelectorAll(".stop")].find(s => s.textContent.includes("Castelo")).querySelectorAll(".when .tm, .when .sign, .when .cost, .tt")].map(e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width].map(v => v.toFixed(2)).join(); })`;
      const [closed, opened] = await run(`const c = [...document.querySelectorAll(".stop")].find(s => s.textContent.includes("Castelo")); c.scrollIntoView({block: "center"}); const a = ${line}; c.querySelector("[data-open]").click(); await new Promise(r => setTimeout(r, 500)); return [a, ${line}];`);
      assert.deepEqual(opened, closed, `${width} ${lang}: the stop's line`);
      await touch("[data-stop-time]");
      await until("the clock", `document.querySelector("dialog.clock[open]")`);
      await run(`await new Promise(r => setTimeout(r, 400));`);
      // Every hour of the day, an hour like 11:10 as one like 20:00; with the stop after taken, and without.
      const sizes = await run(`const d = document.querySelector("dialog.clock"), bar = d.querySelector("[data-bar]"), box = e => { const r = e.getBoundingClientRect(); return [r.top, r.left, r.width, r.height].map(Math.round).join(); }, all = new Set(), cut = new Set();
        const key = k => bar.dispatchEvent(new KeyboardEvent("keydown", {key: k, bubbles: true}));
        for(const taken of [false, true]){
          for(let i = 0; i < 20; i++) key("PageDown");
          if(taken) d.querySelector("[data-take]").click();
          for(let i = 0; i < 112; i++){ key(i % 8 ? "ArrowRight" : "PageUp"); all.add([box(d), ...[...d.querySelectorAll(".ask-actions button")].map(box)].join(" | ")); if(+bar.getAttribute("aria-valuenow") > 1420) break;
            for(const e of d.querySelectorAll(".clock-tell .warn, .clock-tell .t, .clock-tell .e, .clock-tell .w, .ask-actions button")) if(e.scrollWidth > e.clientWidth + 1) cut.add(e.textContent); } }
        return {sizes: [...all], cut: [...cut], inside: d.getBoundingClientRect().left >= 4 && d.scrollHeight <= d.clientHeight, yes: d.querySelector("[data-yes]").textContent};`);
      assert.equal(sizes.sizes.length, 1, `${width} ${lang}: ${sizes.sizes.join("\n")}`);
      assert.deepEqual([sizes.cut, sizes.inside], [[], true], `${width} ${lang}`);
      assert.match(sizes.yes, lang === "it" ? /^Alternativa \d\d:\d\d$/ : /^Alternative \d\d:\d\d$/);
      await touch("dialog.clock [data-no]");
      await run(`[...document.querySelectorAll(".stop")].find(s => s.textContent.includes("Castelo")).querySelector("[data-open]").click(); await new Promise(r => setTimeout(r, 300));`);
    }
    await page("Emulation.setDeviceMetricsOverride", PHONE);
    await run(`location.hash = "#me"; await new Promise(r => setTimeout(r, 400)); document.querySelector('[data-lang="en"]').click(); await new Promise(r => setTimeout(r, 300)); location.hash = "#day-1"; await new Promise(r => setTimeout(r, 400));`);
  });
  await step("either this or that, from the time's window (P10): a stop around taken, at whatever hour; then out of the alternatives, from its menu (P9); Undo both times", async () => {
    const CASTLE = `[...document.querySelectorAll(".stop")].find(s => s.textContent.includes("Castelo"))`;
    const list = () => run(`return [...document.querySelectorAll(".stops > .stop, .stops > .group")].map(l => l.matches(".group") ? "[" + [...l.querySelectorAll(".stop")].map(s => s.querySelector(".tm").textContent + " " + s.querySelector(".tt").textContent).join(" / ") + (l.querySelector(".alts-line") ? " +" + l.querySelector(".alts-line").textContent.replace(/^\\+\\d+/, "").trim() : "") + "]" : l.querySelector(".tm").textContent + " " + l.querySelector(".tt").textContent);`), was = await list();
    const wait = ms => run(`await new Promise(r => setTimeout(r, ${ms}));`), undo = async () => { await run(`document.querySelector("#toast .act").click();`); await wait(600); };
    await run(`${CASTLE}.querySelector("[data-open]").click();`); await wait(400);
    await touch("[data-stop-time]"); await until("the clock", `document.querySelector("dialog.clock[open]")`); await wait(400);   // once its way in is over
    const row = `[...document.querySelectorAll("[data-take]")].find(b => b.textContent.includes("Lunch"))`, yes = () => run(`return [${row}?.getAttribute("aria-pressed"), document.querySelector("dialog.clock [data-yes]").textContent, +document.querySelector("[data-bar]").getAttribute("aria-valuenow")];`);
    const key = k => run(`document.querySelector("[data-bar]").dispatchEvent(new KeyboardEvent("keydown", {key: "${k}", bubbles: true}));`);
    assert.deepEqual(await yes(), ["false", "Set 12:30", 750]);
    const at = await run(`const r = ${row}.getBoundingClientRect(); return r.top;`);
    await run(`${row}.click();`);
    assert.deepEqual(await yes(), ["true", "Alternative 12:30", 750], "taken, at the hour it has");
    for(let i = 0; i < 4; i++) await key("PageUp");
    assert.deepEqual([await yes(), await run(`return ${row}.getBoundingClientRect().top;`)], [["true", "Alternative 16:30", 990], at], "another hour: still taken, and where it was");
    await run(`${row}.click();`);
    assert.equal((await yes())[1], "Set 16:30", "tapped again: left");
    for(let i = 0; i < 3; i++) await key("PageDown");
    await run(`${row}.click();`);
    await touch("dialog.clock [data-yes]");
    await until("the group", `document.querySelector(".stops > .group")`); await wait(300);
    const group = (await list()).find(x => x.startsWith("["));
    assert.ok(/^\[14:00 Lunch in Alfama/.test(group) && group.includes("Castelo") && !(await list()).some(x => /^\d.*Castelo/.test(x)), `the day goes to lunch still: ${group}`);
    await undo(); assert.deepEqual(await list(), was, "Undo: as it was");
    // Again, then its menu, in the group opened.
    await run(`if(!${CASTLE}.querySelector("[data-stop-time]")) ${CASTLE}.querySelector("[data-open]").click();`); await wait(400);
    await run(`document.querySelector("[data-stop-time]").click();`); await until("the clock", `document.querySelector("dialog.clock[open]")`);
    await run(`${row}.click(); document.querySelector("dialog.clock [data-yes]").click();`); await until("the group", `document.querySelector(".stops > .group")`);
    await run(`document.querySelector("[data-group]").click();`); await wait(600);
    await run(`if(!${CASTLE}.querySelector("[data-stop-more]")) ${CASTLE}.querySelector("[data-open]").click();`); await wait(400);
    await run(`${CASTLE}.querySelector("[data-stop-more]").click();`); await wait(300);
    assert.deepEqual(await run(`return [...document.querySelectorAll(".smenu button")].map(b => b.textContent.trim());`), ["Edit", "Remove from alternatives", "Copy to…", "About this stop", "Delete stop"]);
    await run(`[...document.querySelectorAll(".smenu button")].find(b => b.textContent.includes("alternatives")).click();`); await wait(600);
    assert.deepEqual(await list(), was, "out: two stops again, as before");
    await undo(); assert.ok((await list()).some(x => x.startsWith("[")), "Undo: in the group");
    await run(`document.querySelector(".group [data-stop-more]")?.click();`); await wait(300);
    await run(`[...document.querySelectorAll(".smenu button")].find(b => b.textContent.includes("alternatives"))?.click();`); await wait(500);
  });
  // A finger on the day, as the phone has it: held until something comes off, then carried.
  const wait = ms => run(`await new Promise(r => setTimeout(r, ${ms}));`), rowOf = name => `[...document.querySelectorAll(".stops > li")].find(l => l.textContent.includes(${JSON.stringify(name)}))`;
  const hand = {at: [0, 0],
    send: (type, ...p) => page("Input.dispatchTouchEvent", {type, touchPoints: p.map(([x, y], id) => ({x, y, id}))}),
    async down(name, held = 560, where = ".tt"){ hand.at = await run(`document.querySelector("#toast")?.hidePopover?.(); const r = ${rowOf(name)}.querySelector(${JSON.stringify(where)}).getBoundingClientRect(); return [Math.round(r.left + 30), Math.round(r.top + r.height / 2)];`); await hand.send("touchStart", hand.at); await wait(held); },
    async to(y, ms = 200){ const [x, y0] = hand.at, n = Math.max(2, Math.round(ms / 20)); for(let i = 1; i <= n; i++){ await hand.send("touchMove", [x, y0 + (y - y0) * i / n]); await wait(8); } hand.at = [x, y]; await wait(60); },
    // Over a card: a part of its height from its top, the line a little over the finger (js/screens/carry.js); followed, as the room under it opens and shuts.
    async over(name, part = .5){
      const aim = () => run(`const e = ${rowOf(name)}, l = e.parentElement; return 18 + Math.round(l.getBoundingClientRect().top + e.offsetTop - l.offsetTop + e.offsetHeight * ${part});`);
      for(let k = 0, y = await aim(); k < 5 && Math.abs(y - hand.at[1]) > 1; k++, y = await aim()) await hand.to(y);
    },
    async up(){ await hand.send("touchEnd"); await wait(350); }};
  // The day as it is: each row, its hour and name; the room open in it; the one lit; what follows the finger; nothing left of the hold.
  const day = () => run(`const say = l => (l.querySelector(".tm")?.textContent || "") + " " + l.querySelector(".tt").textContent; return [...document.querySelectorAll(".stops > li")].filter(l => l.matches(".stop, .group, .room")).map(l => l.matches(".room") ? "ROOM" : (l.matches(".beside") ? "LIT " : "") + (l.matches(".group") ? "[" + [...l.querySelectorAll(".stop")].map(say).join(" / ") + "]" : say(l)));`);
  const line = () => run(`const l = document.querySelector(".carried"); return l && [...l.children].map(c => c.textContent).join("|");`);
  const left = () => run(`const {pageHeld} = await import(new URL("js/screens/shell.js", location.href)); await new Promise(r => setTimeout(r, 450)); return [pageHeld(), document.documentElement.classList.contains("holding"), document.querySelectorAll(".carried, .room, .lifted, .beside, .beside-t").length, String(getSelection())];`), NOTHING = [false, false, 0, ""];
  const clock = async () => { await until("the clock", `document.querySelector("dialog.clock[open]")`); await wait(300); return run(`const d = document.querySelector("dialog.clock"); return [d.querySelector("h2").textContent, d.querySelector("[data-yes]").textContent, d.querySelector('[data-take][aria-pressed="true"]')?.textContent || "", d.querySelectorAll("[data-take]").length];`); };
  const answer = async what => { await touch(`dialog.clock [data-${what}]`); await wait(600); }, undo = async () => { await run(`document.querySelector("#toast .act").click();`); await wait(600); };
  const DAY = ["10:00 Praça do Comércio", "11:00 Lisbon Cathedral", "11:45 Miradouro de Santa Luzia", "12:30 Castelo de São Jorge", "14:00 Lunch in Alfama", "Evening Miradouro da Senhora do Monte"];

  await step("a stop carried to another hour (DR1–DR4): held it comes off, and the page stays still under it; a room where it would go, its hour on the line; let go, its time's window, then there, with Undo; cancelled, as it was; a tap, a swipe, a hold let go at once are what they were", async () => {
    await page("Emulation.setTouchEmulationEnabled", {enabled: true, maxTouchPoints: 2});
    await run(`location.hash = "#day-1"; document.querySelector("#toast")?.hidePopover?.(); await new Promise(r => setTimeout(r, 400)); document.querySelectorAll(".stop.open [data-open]").forEach(b => b.click()); scrollTo(0, 60); await new Promise(r => setTimeout(r, 400));`);
    assert.deepEqual(await day(), DAY);
    // A tap opens it; a finger that goes at once scrolls the list; neither takes anything.
    await hand.down("Cathedral", 60); await hand.up();
    assert.equal(await run(`return ${rowOf("Cathedral")}.matches(".open");`), true, "a tap: opened");
    await run(`${rowOf("Cathedral")}.querySelector("[data-open]").click();`); await wait(400);
    await hand.down("Castelo", 60); await hand.to(hand.at[1] - 200); assert.equal(await line(), null); await hand.up(); await wait(400);
    assert.ok(await run(`return scrollY;`) > 150, "a swipe: the list goes");
    await run(`scrollTo(0, 60);`); await wait(200);
    // Held and let go where it was: nothing, not even opened.
    await hand.down("Cathedral");
    assert.deepEqual([await line(), await run(`return [${rowOf("Cathedral")}.matches(".lifted"), !!document.querySelector(".mapstage")];`)], ["2|11:00|Lisbon Cathedral", [true, false]], "come off, its card pale, no map");
    await hand.up();
    assert.deepEqual([await day(), await run(`return !!document.querySelector(".stop.open, dialog[open]");`), await left()], [DAY, false, NOTHING]);
    // Carried: under the finger the page does not move; once past a stop, the room is after it; back over its own place, none.
    await hand.down("Cathedral"); await hand.over("Santa Luzia", .9);
    assert.deepEqual([await day(), await line(), await run(`return Math.round(scrollY);`)], [[...DAY.slice(0, 3), "ROOM", ...DAY.slice(3)], "2|12:10|Lisbon Cathedral", 60]);
    const gone = await run(`const l = document.querySelector(".carried").getBoundingClientRect(); return Math.round(l.top + l.height / 2);`);
    assert.ok(Math.abs(gone - (hand.at[1] - 18)) <= 1, `the line follows the finger: ${gone}, ${hand.at[1]}`);
    await run(`scrollTo(0, 0);`); await hand.over("Praça", .1); assert.deepEqual([await day(), await line()], [["ROOM", ...DAY], "2|09:00|Lisbon Cathedral"], "before the first");
    await hand.over("Cathedral", .5); assert.deepEqual([await day(), await line()], [DAY, "2|11:00|Lisbon Cathedral"], "home: its own hour");
    // What is drawn meanwhile waits: the element touched must stay.
    await hand.over("Castelo", .9);
    const same = await run(`const li = ${rowOf("Cathedral")}; window.__li = li; window.dispatchEvent(new Event("offline")); window.dispatchEvent(new Event("online")); return [li.isConnected, li.matches(".lifted"), !!document.querySelector(".room")];`);
    assert.deepEqual(same, [true, true, true]);
    await hand.up();
    assert.deepEqual([await clock(), (await day()).indexOf("ROOM")], [["Lisbon Cathedral", "Set 13:15", "", 2], 4], "its window, the page as it was let go");
    await answer("no");
    assert.deepEqual([await day(), await left()], [DAY, NOTHING], "cancelled");
    // Again, and set.
    await hand.down("Cathedral"); await hand.over("Castelo", .9); await hand.up(); await clock(); await answer("yes");
    assert.deepEqual([await day(), await left()], [[DAY[0], DAY[2], DAY[3], "13:15 Lisbon Cathedral", DAY[4], DAY[5]], NOTHING]);
    assert.equal(await run(`return document.querySelector("#toast").textContent.includes("Lisbon Cathedral, 13:15");`), true);
    await undo(); assert.deepEqual(await day(), DAY, "Undo");
    // Put before the castle, and given the castle's own hour: before it still.
    await hand.down("Cathedral"); await hand.over("Santa Luzia", .9); await hand.up(); await clock();
    await run(`const b = document.querySelector("[data-bar]"); for(let i = 0; i < 4; i++) b.dispatchEvent(new KeyboardEvent("keydown", {key: "ArrowRight", bubbles: true}));`);
    assert.equal((await clock())[1], "Set 12:30"); await answer("yes");
    assert.deepEqual(await day(), [DAY[0], DAY[2], "12:30 Lisbon Cathedral", ...DAY.slice(3)]); await undo(); assert.deepEqual(await day(), DAY);
    // Taken away by the phone, by Escape, by another page: as it was, and the page alive.
    await hand.down("Cathedral"); await hand.over("Castelo", .9); await hand.send("touchCancel"); await wait(300);
    assert.deepEqual([await day(), await run(`return !!document.querySelector("dialog[open]");`), await left()], [DAY, false, NOTHING], "a call comes in");
    await hand.down("Cathedral"); await hand.over("Castelo", .9); await page("Input.dispatchKeyEvent", {type: "keyDown", key: "Escape"}); await wait(300); assert.equal(await line(), null); await hand.up();
    assert.deepEqual([await day(), await left()], [DAY, NOTHING], "Escape");
    await hand.down("Cathedral"); await hand.over("Castelo", .9); await run(`location.hash = "#day-2";`); await wait(500); await hand.up();
    assert.deepEqual([(await day())[0].includes("Mosteiro"), await left()], [true, NOTHING], "another day: there");
    await run(`location.hash = "#day-1"; await new Promise(r => setTimeout(r, 400)); scrollTo(0, 60); await new Promise(r => setTimeout(r, 200));`);
    // Opened: from its title, not from what it says, whose words can be selected. Locked: not at all.
    await run(`${rowOf("Cathedral")}.querySelector("[data-open]").click();`); await wait(400);
    await hand.down("Cathedral", 560, ".xpand .desc"); assert.equal(await line(), null); await hand.up(); await run(`getSelection().removeAllRanges();`);
    if(!await run(`return ${rowOf("Cathedral")}.matches(".open");`)){ await run(`${rowOf("Cathedral")}.querySelector("[data-open]").click();`); await wait(400); }
    await hand.down("Cathedral"); assert.equal(await line(), "2|11:00|Lisbon Cathedral"); await hand.up();
    await run(`${rowOf("Cathedral")}.querySelector("[data-open]").click();`); await wait(400);
    await run(`const {S} = await import(new URL("js/screens/shell.js", location.href)); S.rec.locked = true;`);
    await hand.down("Cathedral"); assert.equal(await line(), null, "locked"); await hand.up();
    await run(`const {S} = await import(new URL("js/screens/shell.js", location.href)); delete S.rec.locked; document.querySelector(".stop.open [data-open]")?.click();`); await wait(400);
    assert.deepEqual(await left(), NOTHING);
  });

  await step("carried far, near the end of the screen the page goes by itself, and stops with the finger (DR2); held still on another stop, an alternative to it (DR5), its window with it taken; a group of alternatives goes whole (DR6)", async () => {
    await page("Emulation.setTouchEmulationEnabled", {enabled: true, maxTouchPoints: 2});
    await run(`location.hash = "#day-1"; await new Promise(r => setTimeout(r, 400)); scrollTo(0, 0); await new Promise(r => setTimeout(r, 200));`);
    await hand.down("Praça"); await wait(300); assert.equal(await run(`return scrollY;`), 0, "held still it does not go");
    const end = await run(`return innerHeight;`);
    await hand.to(end - 12); await wait(500); const going = await run(`return scrollY;`); assert.ok(going > 60, `it goes: ${going}`);
    await until("the end of the page", `scrollY > document.documentElement.scrollHeight - innerHeight - 2`);
    await hand.over("Senhora do Monte", .9); await wait(100); const still = await run(`return scrollY;`); await wait(300);
    assert.deepEqual([await run(`return scrollY;`), (await day()).at(-1), await line()], [still, "ROOM", "1|21:15|Praça do Comércio"], "after the last one, over the night; away from the end it is still");
    // There, on the last stop until it is lit: its room shuts, and the page does not go under the finger.
    await hand.over("Senhora do Monte", .6); const there = () => run(`return [Math.round(scrollY), Math.round(${rowOf("Senhora do Monte")}.getBoundingClientRect().top)];`), before = await there(); await wait(1300);
    assert.deepEqual([(await day()).at(-1), await there()], ["LIT " + DAY[5], before], "the page as it was"); await hand.over("Senhora do Monte", .9);
    await hand.to(await run(`return Math.round(document.querySelector(".dayrow").getBoundingClientRect().bottom + 20);`)); await until("back at the top", `scrollY < 2`);
    await hand.up(); if(await run(`return !!document.querySelector("dialog.clock[open]");`)) await answer("no"); assert.deepEqual([await day(), await left()], [DAY, NOTHING]);
    // Just past a stop, still while its new hour is read: the room stays.
    await run(`scrollTo(0, 60);`); await wait(200);
    await hand.down("Cathedral"); await hand.over("Santa Luzia", .9); await wait(1100); assert.deepEqual(await day(), [...DAY.slice(0, 3), "ROOM", ...DAY.slice(3)]); await hand.send("touchCancel"); await wait(300);
    // On another stop: lit only once the finger is still, and its room shut; a little further, still lit; away, a room again.
    await run(`scrollTo(0, 60);`); await wait(200);
    await hand.down("Cathedral"); await hand.over("Lunch", .4); assert.equal((await day()).some(x => x.startsWith("LIT")), false);
    await wait(850); assert.deepEqual([await day(), await line(), await run(`return document.querySelector(".beside-t").textContent;`)], [[...DAY.slice(0, 4), "LIT " + DAY[4], DAY[5]], "2|14:00|Lisbon Cathedral", "An alternative to Lunch in Alfama"]);
    await hand.over("Lunch", .7); assert.equal((await day())[4], "LIT " + DAY[4]);
    await run(`scrollTo(0, 260);`);   // away from the ends of the screen, where the page would go by itself
    for(const [whence, part] of [["Castelo", .3], ["Castelo", .7], ["Senhora do Monte", .3], ["Senhora do Monte", .7]]){
      await hand.over(whence, .5); const aim = await run(`return ${rowOf("Lunch")}.offsetTop;`); await hand.over("Lunch", part);
      assert.equal(await run(`return ${rowOf("Lunch")}.offsetTop;`), aim, `from ${whence} to ${part} of it: it does not go from under the finger`);
      await wait(850); assert.equal((await day()).find(x => x.includes("Lunch")), "LIT " + DAY[4], `from ${whence}, ${part}`);
    }
    await hand.over("Santa Luzia", .9); assert.deepEqual(await day(), [...DAY.slice(0, 3), "ROOM", ...DAY.slice(3)]);
    await hand.over("Lunch", .4); await wait(850); await hand.up();
    assert.deepEqual(await clock(), ["Lisbon Cathedral", "Alternative 14:00", "Lunch in Alfama14:00Alternative", 2], "taken already");
    await answer("yes");
    const two = await day(); assert.ok(two.length === 5 && two[3].startsWith("[14:00 Lunch in Alfama"), two.join());
    assert.deepEqual(await left(), NOTHING);
    // The two of them, whole: no alternative to another stop, its hour between two others; Undo.
    await hand.down("Lunch in Alfama"); assert.match(await line(), /^\|14:00\|/); await hand.over("Castelo", .6); await wait(850);
    assert.equal((await day()).some(x => x.startsWith("LIT")), false, "a group is no alternative");
    await hand.over("Santa Luzia", .1); assert.match(await line(), /^\|10:55\|/, await line()); await hand.up();
    assert.deepEqual((await clock()).slice(1), ["Set 10:55", "", 0]); await answer("yes");
    assert.deepEqual([(await day())[1].startsWith("[10:55 Lunch in Alfama"), await run(`const {S} = await import(new URL("js/screens/shell.js", location.href)); return S.rec.trip.days[0].stops.filter(s => s.choice).map(s => s.time + " " + s.title);`)], [true, ["10:55 Lunch in Alfama", "10:55 Lisbon Cathedral"]], "both");
    await undo(); assert.deepEqual(await day(), two);
    await run(`document.querySelector("[data-group]").click();`); await wait(400); await hand.down("Castelo"); await hand.over("Lunch in Alfama", .3); await wait(850);
    assert.ok((await day()).some(x => x.startsWith("LIT [")), "on a group: one more of its alternatives"); assert.equal(await run(`return document.querySelector(".beside-t").textContent;`), "An alternative for “Lunch”"); await hand.send("touchCancel"); await wait(400);
    await run(`document.querySelector("[data-group]").click();`); await wait(400);
    await run(`const {S, render} = await import(new URL("js/screens/shell.js", location.href)), {applyEdit} = await import(new URL("js/screens/session.js", location.href)), {leaveAlternatives, timeGroup} = await import(new URL("js/trip/edit.js", location.href)); const d = S.rec.trip.days[0], s = d.stops.find(x => x.title === "Lisbon Cathedral"); const {updateStop} = await import(new URL("js/trip/edit.js", location.href)); await applyEdit(tr => { const out = leaveAlternatives(tr, {date: d.date, plan: null, id: s.id}), x = out.days[0].stops.find(y => y.id === s.id); return {trip: updateStop(out, {date: d.date, plan: null, id: s.id}, {...x, time: "11:00"}).trip}; }, "undone");`);
    await wait(400); assert.deepEqual([await day(), await left()], [DAY, NOTHING]);
    await page("Emulation.setTouchEmulationEnabled", {enabled: false});
  });
  await step("the page busy while a finger is on it (DR1): held as long as the hand held it, and put where it let go; a swipe is a swipe", async () => {
    await page("Emulation.setTouchEmulationEnabled", {enabled: true, maxTouchPoints: 2});
    await run(`location.hash = "#day-1"; window.__taken = false; window.__see = new MutationObserver(() => { if(document.querySelector(".carried")) __taken = true; }); __see.observe(document.body, {childList: true});`);
    const nap = ms => new Promise(r => setTimeout(r, ms)), busy = ms => ms && run(`setTimeout(() => { const t = performance.now(); while(performance.now() - t < ${ms}); }, 0);`);
    const place = async name => run(`scrollTo(0, 0); document.querySelector("#toast")?.hidePopover?.(); const r = ${rowOf(name)}.getBoundingClientRect(); return [Math.round(r.top + r.height / 2), Math.round(r.bottom)];`);
    for(const ms of [0, 400, 1100]){
      const [a] = await place("Cathedral"), [, b] = await place("Santa Luzia"); await busy(ms);
      const all = [hand.send("touchStart", [200, a])]; await nap(620); for(let i = 1; i <= 10; i++){ all.push(hand.send("touchMove", [200, a + (b + 8 - a) * i / 10])); await nap(12); } all.push(hand.send("touchEnd")); await Promise.all(all);
      assert.deepEqual(await clock(), ["Lisbon Cathedral", "Set 12:10", "", 2], `busy for ${ms} ms`); await answer("no");
    }
    await run(`__taken = false;`);
    for(const ms of [0, 400, 1100]){
      const [a] = await place("Lunch"); await busy(ms);
      const all = [hand.send("touchStart", [200, a])]; for(let i = 1; i <= 40; i++){ await nap(16); all.push(hand.send("touchMove", [200, a - i * 5])); } all.push(hand.send("touchEnd")); await Promise.all(all); await wait(700);
      assert.deepEqual(await run(`return [__taken, scrollY > 100];`), [false, true], `a slow swipe, busy for ${ms} ms`);
    }
    // All its moves told as one, as a phone may: first away at once, or after the hold.
    const one = (still, from) => run(`scrollTo(0, 0); __taken = false; const el = ${rowOf("Cathedral")}.querySelector(".tt"), t = performance.now(), on = {bubbles: true, cancelable: true, pointerId: 7, isPrimary: true, pointerType: "touch", clientX: 200}, at = (ms, clientY) => { const e = new PointerEvent("pointermove", {...on, clientY}); Object.defineProperty(e, "timeStamp", {value: t + ms}); return e; };
      const down = new PointerEvent("pointerdown", {...on, clientY: 400}); Object.defineProperty(down, "timeStamp", {value: t}); el.dispatchEvent(down);
      const last = at(700, 560), all = ${still} === null ? [] : [at(${still} ?? 0, 430), last]; last.getCoalescedEvents = () => all; el.dispatchEvent(last); await new Promise(r => setTimeout(r, 60)); el.dispatchEvent(new PointerEvent("pointercancel", on)); await new Promise(r => setTimeout(r, 500)); return __taken;`);
    assert.deepEqual([await one(620), await one(120), await one(null)], [true, false, false], "waited, then went; went at once; not known: the page scrolls");
    // Heard of long after it came down, its moves a little later still: not taken before they say what it is.
    assert.equal(await run(`scrollTo(0, 0); __taken = false; const el = ${rowOf("Cathedral")}.querySelector(".tt"), t = performance.now() - 700, on = {bubbles: true, cancelable: true, pointerId: 7, isPrimary: true, pointerType: "touch", clientX: 200}, event = (type, ms, clientY) => { const e = new PointerEvent(type, {...on, clientY}); Object.defineProperty(e, "timeStamp", {value: t + ms}); return e; };
      el.dispatchEvent(event("pointerdown", 0, 400)); await new Promise(r => setTimeout(r, 90)); const move = event("pointermove", 160, 300); move.getCoalescedEvents = () => [event("pointermove", 40, 370), move]; el.dispatchEvent(move); await new Promise(r => setTimeout(r, 500)); el.dispatchEvent(event("pointerup", 170, 300)); await new Promise(r => setTimeout(r, 400)); return __taken;`), false, "a swipe heard of late");
    await run(`__see.disconnect();`); assert.deepEqual([await day(), await left()], [DAY, NOTHING]);
    await page("Emulation.setTouchEmulationEnabled", {enabled: false});
  });
  await step("the ground under the sketch (M14): made while there is a connection, for the open trip only, its days to come before those gone, the arrow on the circle meanwhile, compressed; there without one, read for the day opened; a stop changed without a connection, that of before, and it says so; another trip opened, or this one taken away, and it goes", async () => {
    // A trip of two days, far enough in time to be always to come (the second in another city); a file as one is opened.
    const trip = (id, ...days) => ({format: "travel-in-my-pocket/2", title: id, id, days: days.map((stops, i) => ({date: `${id === "only-florence" ? "2019" : "2099"}-05-0${i + 1}`, stops: stops.map(([title, lat, lng]) => ({title, type: "sight", lat, lng}))}))});
    const open = async t => { await run(`const dt = new DataTransfer(); dt.items.add(new File([${JSON.stringify(JSON.stringify(t))}], "trip.json", {type: "application/json"})); const f = document.getElementById("file"); f.files = dt.files; f.dispatchEvent(new Event("change"));`); await until(t.title, taken(t.title)); await run(`location.hash = "#day-1"; await new Promise(r => setTimeout(r, 300));`); };
    const kept = () => run(`const db = await new Promise(r => { const q = indexedDB.open("travel-in-my-pocket"); q.onsuccess = () => r(q.result); }), ask = f => new Promise(r => { const q = f(db.transaction("kv").objectStore("kv")); q.onsuccess = () => r(q.result); });
      const keys = (await ask(k => k.getAllKeys())).filter(k => String(k).startsWith("ground:")), out = []; for(const k of keys){ const v = await ask(s => s.get(k)); if(v) out.push([k.slice(7, k.indexOf("/")), v.z ? v.z.length : -1]); } db.close(); return out;`);
    const made = async (id, n) => { for(let i = 0; i < 150; i++){ const k = await kept(); if(k.length === n && k.every(x => x[0] === id)) return k; await new Promise(r => setTimeout(r, 200)); } throw new Error(`the ground of ${id}: ${JSON.stringify(await kept())}`); };
    // What the circle says while they are made.
    await run(`window.__said = new Set(); const b = document.getElementById("me-btn"); new MutationObserver(() => { if(b.dataset.dir) __said.add(b.dataset.dir + " " + b.title.split(" · ").at(-1)); }).observe(b, {attributes: true});`);
    await open(trip("rome-and-porto", [["Colosseo", 41.8902, 12.4922], ["Pantheon", 41.8986, 12.4769]], [["Livraria Lello", 41.1469, -8.6148], ["Ponte Luís I", 41.1399, -8.6094]]));
    const two = await made("rome-and-porto", 2);
    await until("the arrow gone", `!document.getElementById("me-btn").dataset.dir`);
    assert.deepEqual(await run(`return [...window.__said];`), ["down Offline maps: 1 of 2", "down Offline maps: 2 of 2"]);
    assert.ok(two.every(([, size]) => size > 800 && size < 45000), two.join(" "));
    await unreachable(["*openfreemap*", "*openstreetmap*"]);
    await run(`window.dispatchEvent(new Event("offline")); document.querySelector("[data-map]").click(); await new Promise(r => setTimeout(r, 700));`);
    const seen = () => run(`const g = document.querySelector(".sketchbox .ground"), svg = document.querySelector(".sketchbox .mapsvg"); return g && [g.querySelectorAll("path").length > 2, !!g.querySelector(".r1, .r2"), svg.textContent.includes("© OpenStreetMap"), svg.querySelectorAll(".badge").length];`);
    assert.deepEqual(await seen(), [true, true, true, 2]);
    await run(`location.hash = "#day-2"; await new Promise(r => setTimeout(r, 500));`);
    assert.deepEqual(await seen(), [true, true, true, 2], "the other day too, never opened before");
    assert.ok(await run(`const w = document.querySelector(".ground .water"), b = w.getBBox(); return b.width > 100;`), "the Douro");
    // A day of two zones, each drawn over the row of their names: the ground reaches the drawer's edges, at every size.
    await unreachable([]); await run(`window.dispatchEvent(new Event("online"));`);
    await open(trip("rome-and-naples", [["Colosseo", 41.8902, 12.4922], ["Pantheon", 41.8986, 12.4769], ["Spaccanapoli", 40.8484, 14.2552]]));
    const naples = await made("rome-and-naples", 2);
    assert.ok(naples.every(([, size]) => size > 800 && size < 45000), naples.join(" "));
    await unreachable(["*openfreemap*", "*openstreetmap*"]); await run(`window.dispatchEvent(new Event("offline")); await new Promise(r => setTimeout(r, 500)); if(document.querySelector("[data-map]").dataset.size === "0") document.querySelector("[data-map]").click(); await new Promise(r => setTimeout(r, 700));`);
    for(const size of [1, 2, 3]) for(const zone of [0, 1]){
      await run(`document.querySelectorAll(".sketch .zchip")[${zone}].click(); await new Promise(r => setTimeout(r, 600));`);
      const short = await run(`const b = document.querySelector(".mapbox").getBoundingClientRect(), g = [...document.querySelectorAll(".sketchbox .ground path")].map(p => p.getBoundingClientRect()).filter(r => r.width);
        return [Math.min(...g.map(r => r.left)) - b.left, Math.min(...g.map(r => r.top)) - b.top, b.right - Math.max(...g.map(r => r.right)), b.bottom - Math.max(...g.map(r => r.bottom))].map(Math.round);`);
      assert.ok(short.every(v => v <= 12), `size ${size}, zone ${zone}: the ground ends before the edge, by (left, top, right, bottom) ${short}`);
      if(zone && size < 3) await run(`document.querySelector(".dr-tab").dispatchEvent(new KeyboardEvent("keydown", {key: "ArrowDown", bubbles: true})); await new Promise(r => setTimeout(r, 900));`);
    }
    assert.equal(await run(`return document.querySelector("[data-map]").dataset.size;`), "3");
    // A stop taken away without a connection: the ground of before it, which still has the others; with the connection its own, and the old one goes.
    const says = () => run(`return [document.querySelector(".sketch .off").textContent, !!document.querySelector(".sketchbox .ground")];`);
    await run(`document.querySelectorAll(".sketch .zchip")[0].click(); await new Promise(r => setTimeout(r, 400));`);
    assert.deepEqual(await says(), ["Offline map", true]);
    const pantheon = `[...document.querySelectorAll(".stops > li")].find(l => l.querySelector(".tt")?.textContent.startsWith("Pantheon"))`;
    await run(`${pantheon}.querySelector("[data-open]").click(); await new Promise(r => setTimeout(r, 400)); ${pantheon}.querySelector("[data-stop-more]").click(); await new Promise(r => setTimeout(r, 300)); [...document.querySelectorAll(".smenu button")].find(b => /^Delete stop/.test(b.textContent.trim())).click(); await new Promise(r => setTimeout(r, 400)); [...document.querySelectorAll("dialog[open] button")].find(b => /^Delete/.test(b.textContent.trim())).click(); await new Promise(r => setTimeout(r, 700));`);
    assert.equal(await run(`return !!${pantheon};`), false, "taken away");
    assert.deepEqual(await says(), ["Offline map, stops changed", true]);
    await run(`await new Promise(r => setTimeout(r, 300));`); assert.equal((await kept()).length, 2, "nothing thrown away before the new one is there");
    await unreachable([]); await run(`window.dispatchEvent(new Event("online"));`);
    await until("made again", `document.getElementById("me-btn").dataset.dir === "down"`); await until("the arrow gone", `!document.getElementById("me-btn").dataset.dir`);
    await made("rome-and-naples", 2);
    await unreachable(["*openfreemap*", "*openstreetmap*"]); await run(`window.dispatchEvent(new Event("offline")); await new Promise(r => setTimeout(r, 700));`);
    assert.deepEqual(await says(), ["Offline map", true], "its own again");
    // Another trip: what the first had goes, at once; its own comes with the connection.
    await open(trip("only-florence", [["Duomo", 43.7731, 11.256], ["Ponte Vecchio", 43.768, 11.2531]]));
    for(let i = 0; i < 40 && (await kept()).length; i++) await new Promise(r => setTimeout(r, 200));
    assert.deepEqual(await kept(), [], "without a connection: nothing in its place");
    assert.deepEqual(await run(`return [document.querySelector(".sketch .off").textContent, document.querySelector(".ground")];`), ["Offline map, not downloaded yet", null], "and it says so");
    await unreachable([]);
    await run(`window.dispatchEvent(new Event("online"));`);
    await made("only-florence", 1);   // a trip gone by: its days too
    // Taken off the phone.
    await run(`location.hash = "#trips"; await new Promise(r => setTimeout(r, 400)); document.querySelector('[data-act="trip-menu"][data-id="only-florence"]').click(); await new Promise(r => setTimeout(r, 400)); [...document.querySelectorAll("dialog[open] button, .smenu button")].find(b => /Delete|Remove/.test(b.textContent)).click(); await new Promise(r => setTimeout(r, 400)); [...document.querySelectorAll("dialog.ask[open] button")].at(-1).click(); await new Promise(r => setTimeout(r, 500));`);
    assert.ok((await kept()).every(([id]) => id !== "only-florence"), "gone with it");
  });
})).then(() => withApp(async ({run, until, blocked}) => {
  // The copy left at the old address (MO1-MO2): where the app went, and how to move what is only here.
  await step("the copy at an old address: says where Tascavia went, on Welcome and Trips; how to move a trip that is only on this phone", async () => {
    await until("the card", `document.querySelector(".welcome .moved h2")`);
    assert.equal(await run(`return document.querySelector(".moved h2").textContent;`), "TIMP is now Tascavia, at tascavia.example");
    assert.equal(await run(`return document.querySelector(".moved a.btn").getAttribute("href");`), "https://tascavia.example/");
    await run(`document.querySelector('[data-act="demo"]').click();`);
    await until("the example loaded", `document.querySelector(".stop")`);
    await run(`location.hash = "#trips";`);
    await until("the card on Trips, with the trip", `document.querySelector("#app .moved") && document.querySelector(".tripcard")`);
    await run(`document.querySelector('[data-act="how-to-move"]').click();`);
    await until("how to move", `document.querySelector('dialog[aria-labelledby="move-title"] [data-save]')`);
    assert.equal(await run(`return document.getElementById("move-title").textContent;`), "Move to tascavia.example");
    assert.deepEqual(await run(`return [...document.querySelectorAll('dialog[aria-labelledby="move-title"] .chat b')].map(b => b.textContent);`), ["Lisbon in my pocket (example)"], "the trip only here, to save");
    assert.equal(await run(`return !!document.querySelector('dialog[aria-labelledby="move-title"] [data-approve]');`), false, "no account here: nothing to approve");
    assert.deepEqual(blocked(), []);
  });
}, {moved: "https://tascavia.example"})).then(() => {
  console.log(`e2e: OK (${passed} checks)`);
}).catch(e => {
  // Why, even when it failed before the first step (a step says its own failure).
  console.error("e2e: FAILED");
  console.error(e);
  process.exit(1);
});

// The sharing service, faked: what js/context/share-api.js promises, and checks of what the
// browser sends. The real one is tested in its own repository.
function fakeService(){
  const b64 = s => Buffer.from(s).toString("base64url");
  const users = new Map(), keys = new Map(), codes = new Set(["TEST-CODE-0000-0001"]), sessions = new Map(), challenges = new Map();
  const trips = new Map(), privs = new Map();   // the service's trips and private expenses
  const groups = new Map();                     // trip → {people: who → {where, ticks}, marks} (G1–G7)
  const chat = {answered: "", unlinked: false}; // a chat app's request, then its link
  let n = 0;
  const clone = v => JSON.parse(JSON.stringify(v));
  const pubs = new Map();                       // trip → its page, once published
  const summary = t => { const h = t.versions.get(t.head); return {id: t.id, localId: t.localId, title: h.title, head: t.head, role: "owner", visibility: pubs.has(t.id) ? "link" : "private",
    firstDay: h.days[0].date, lastDay: h.days[h.days.length - 1].date, days: h.days.length, updatedAt: "2026-11-19T00:00:00.000Z", ...(pubs.has(t.id) ? {publication: pubs.get(t.id)} : {})}; };
  const client = cred => JSON.parse(Buffer.from(cred.response.clientDataJSON, "base64url").toString());
  const calls = [], refuse = new Set();         // what the phone asked; local ids the service fails on
  const deleted = [];                           // accounts deleted
  const invites = new Map(), members = new Map(); // token → {trip, role, usedBy, revoked}; trip → user → role
  const limits = {trips: 5, invites: 5, stops: 1000}, joins = new Map(); // what an account may have; invites to have one: id → {code, made, expires, used}
  const flags = {stale: false};                 // the sign-in no longer recent (more than ten minutes ago)
  const recovery = new Map();                   // recovery code → {who, used}
  const terms = new Map();                      // handle → the terms accepted (null: made before they were asked)
  const links = new Map(), linked = new Map(), byCode = new Set(); // a phone by code: requests; per account, the newest phone in; its passkeys
  const sites = new Map();  // a passkey's address, when not this one's (made at an old address)
  // What a new passkey signs, as the service asks it (sign-up, recovery, one more, a phone by code).
  const creation = (handle, data, exclude = []) => {
    const id = "c" + ++n, challenge = b64("challenge-" + id);
    challenges.set(id, {challenge, handle, ...data});
    return {challengeId: id, publicKey: {challenge, rp: {id: "localhost", name: "Tascavia"}, user: {id: b64("u-" + handle), name: handle, displayName: handle},
      pubKeyCredParams: [{type: "public-key", alg: -7}], ...(exclude.length ? {excludeCredentials: exclude} : {}),
      authenticatorSelection: {residentKey: "required", userVerification: "required"}, attestation: "none"}};
  };
  const handler = async (method, path, body, headers) => {
    calls.push(method + " " + path);
    if(method === "POST" && path === "/v1/trips" && body.trip && refuse.has(body.trip.id)) return {status: 500, body: {error: "server: something went wrong"}};
    const ok = b => ({status: 200, body: b}), no = (status, error) => ({status, body: {error}});
    const user = handle => ({id: "u-" + handle, handle, name: "", since: "2026-11-19T00:00:00.000Z", terms: terms.has(handle) ? terms.get(handle) : TERMS, linked: linked.get(handle) || null});
    const session = handle => { const token = "tok-" + ++n; sessions.set(token, handle); return ok({token, user: user(handle)}); };
    if(method === "POST" && path === "/v1/auth/register/options"){
      if(body.terms !== TERMS) return no(400, "terms: accept the terms of use and the privacy policy");
      if(!codes.has(body.code) && ![...joins.values()].some(j => j.code === body.code && !j.used)) return no(403, "code: not valid, expired or used");
      return ok(creation(body.handle, {}));
    }
    if(method === "POST" && path === "/v1/auth/register"){
      const c = challenges.get(body.challengeId), cred = body.credential, cd = client(cred);
      // What the real service needs: the challenge signed for this page, the key apart.
      if(!c || cd.type !== "webauthn.create" || cd.challenge !== c.challenge || !cd.origin.startsWith("http://localhost:")) return no(400, "passkey: could not be checked");
      if(!cred.response.publicKey || !cred.response.authenticatorData || cred.response.publicKeyAlgorithm !== -7) return no(400, "passkey: could not be checked");
      codes.clear();
      users.set(c.handle, true);
      keys.set(cred.id, c.handle);
      return session(c.handle);
    }
    // Every passkey lost: a recovery code, then a new passkey; every other device out.
    if(method === "POST" && path === "/v1/auth/recover/options"){
      const h = String(body.handle || "").trim().replace(/^@/, "").toLowerCase(), code = String(body.code || "").trim().toUpperCase(), r = recovery.get(code);
      if(!r || r.used || r.who !== h) return no(401, "recovery: handle or code not valid");
      return ok(creation(h, {recover: code}));
    }
    if(method === "POST" && path === "/v1/auth/recover"){
      const c = challenges.get(body.challengeId), cred = body.credential, cd = client(cred);
      if(!c || !c.recover || cd.type !== "webauthn.create" || cd.challenge !== c.challenge) return no(400, "passkey: could not be checked");
      const r = recovery.get(c.recover);
      if(r.used) return no(401, "recovery: handle or code not valid");
      r.used = true;
      // A reset: the other passkeys and every session go.
      for(const [tk, h] of sessions) if(h === c.handle) sessions.delete(tk);
      for(const [k, h] of keys) if(h === c.handle) keys.delete(k);
      keys.set(cred.id, c.handle);
      return session(c.handle);
    }
    if(method === "POST" && path === "/v1/auth/login/options"){
      const id = "c" + ++n, challenge = b64("challenge-" + id);
      challenges.set(id, {challenge});
      return ok({challengeId: id, publicKey: {challenge, rpId: "localhost", userVerification: "required"}});
    }
    if(method === "POST" && path === "/v1/auth/login"){
      const c = challenges.get(body.challengeId), cred = body.credential, cd = client(cred);
      if(!c || cd.type !== "webauthn.get" || cd.challenge !== c.challenge || !keys.has(cred.id) || !cred.response.signature) return no(401, "sign-in: failed");
      flags.stale = false;
      return session(keys.get(cred.id));
    }
    // A phone by code: the request (its secret only for it), approved on a signed-in device, then its passkey.
    if(method === "POST" && path === "/v1/auth/link"){
      const id = "l" + ++n, l = {id, code: "K7PQ-4XM" + "ABCDEFGH"[n % 8], secret: "sec-" + n, device: headers["user-agent"] || "", asked: new Date().toISOString(), handle: "", by: "", used: false};
      links.set(id, l);
      return ok({id, code: l.code, secret: l.secret, expires: new Date(Date.now() + 600e3).toISOString()});
    }
    const lk = path.match(/^\/v1\/auth\/link\/([^/]+)(\/passkey)?$/), l = lk && links.get(lk[1]);
    if(lk && method === "POST"){
      if(!l || l.secret !== body.secret) return no(404, "link: unknown");
      if(l.used) return no(410, "link: expired or used, start again");
      if(!lk[2]) return ok(l.handle ? {state: "approved", handle: l.handle, by: l.by, ...creation(l.handle, {link: l.id})} : {state: "waiting"});
      const c = challenges.get(body.challengeId), cred = body.credential, cd = client(cred);
      if(!c || c.link !== l.id || cd.type !== "webauthn.create" || cd.challenge !== c.challenge) return no(400, "passkey: could not be checked");
      l.used = true;
      keys.set(cred.id, l.handle);
      byCode.add(cred.id);
      linked.set(l.handle, {device: l.device, by: l.by, at: new Date().toISOString(), passkey: cred.id});
      return session(l.handle);
    }
    const who = sessions.get(String(headers.authorization || "").replace("Bearer ", ""));
    if(path.startsWith("/v1/account/links") && method === "POST"){
      if(!who) return no(401, "sign in first");
      const w = [...links.values()].find(x => !x.handle && !x.used && x.code.replace("-", "") === String(body.code || "").toUpperCase().replace(/[^A-Z0-9]/g, ""));
      if(!w) return no(404, "code: not valid, expired or used");
      if(path === "/v1/account/links") return ok({device: w.device, asked: w.asked});
      if(flags.stale) return no(403, "sign in again: this needs a sign-in from the last 10 minutes");
      Object.assign(w, {handle: who, by: headers["user-agent"] || ""});
      return ok({ok: true});
    }
    // The account as it is now, and the current terms accepted.
    if(method === "GET" && path === "/v1/me") return who ? ok(user(who)) : no(401, "session: sign in");
    if(method === "POST" && path === "/v1/me/terms"){
      if(!who) return no(401, "session: sign in");
      if(body.terms !== TERMS) return no(400, "terms: only the current version can be accepted");
      terms.set(who, TERMS);
      return ok(user(who));
    }
    // Sharing: invites (a token, once), what is pending, members; accepting one.
    // A published trip, for anyone: the copy made as the service makes it; 410 once withdrawn.
    const pg = path.match(/^\/v1\/public\/([^/]+)$/);
    if(pg && method === "GET"){
      const [id, p] = [...pubs].find(([, x]) => x.page === pg[1]) || [];
      if(!p) return no(handler.state.withdrawn && handler.state.withdrawn.has(pg[1]) ? 410 : 404, "page: not found");
      const t = trips.get(id), file = t.versions.get(p.version);
      return ok({trip: publishable(file, {dates: p.dates}).trip, by: t.owner, dates: p.dates, publishedAt: p.publishedAt, updatedAt: p.updatedAt});
    }
    // Publishing: owner only; the choices checked as the contract says.
    const pb = path.match(/^\/v1\/trips\/([^/]+)\/publication$/);
    if(pb){
      if(!who) return no(401, "sign in first");
      const t = trips.get(pb[1]);
      if(!t || t.owner !== who) return no(404, "trip: not found");
      if(method === "DELETE"){ if(!pubs.has(t.id)) return no(404, "page: this trip is not published"); pubs.delete(t.id); return ok({ok: true}); }
      if(!["hidden", "real"].includes(body.dates) || !body.remove || typeof body.remove !== "object") return no(400, "publication: dates and remove");
      const before = pubs.get(t.id), at = "2026-11-20T18:00:00.000Z";
      pubs.set(t.id, {page: before ? before.page : "pagefortest" + String(++n).padStart(3, "0"), version: body.version || t.head, level: "link", dates: body.dates,
        publishedAt: before ? before.publishedAt : at, updatedAt: at});
      handler.state.lastPublish = body;
      return ok(pubs.get(t.id));
    }
    const sh = path.match(/^\/v1\/trips\/([^/]+)\/(invites|members)(?:\/([^/]+))?$/);
    if(sh || path === "/v1/invites/accept"){
      if(!who) return no(401, "sign in first");
      if(path === "/v1/invites/accept"){
        const inv = invites.get(body.token);
        if(!inv || inv.revoked) return no(404, "invite: not found or expired");
        if(inv.usedBy && inv.usedBy !== who) return no(410, "invite: already used");
        inv.usedBy = who;
        members.set(inv.trip, new Map([...(members.get(inv.trip) || []), [who, inv.role]]));
        return ok({...summary(trips.get(inv.trip)), role: inv.role});
      }
      const [, id, what, sub] = sh, t = trips.get(id);
      // Who has it: anyone who has it may read it (as the service); the rest is the owner's.
      if(t && what === "members" && method === "GET" && (t.owner === who || (members.get(id) || new Map()).has(who)))
        return ok({members: [{handle: t.owner, role: "owner"}, ...[...(members.get(id) || [])].map(([u, r]) => ({id: "u-" + u, handle: u, role: r}))]});
      if(!t || t.owner !== who) return no(404, "trip: not found");
      if(what === "invites" && method === "POST"){ const token = "invite-token-" + ++n + "-abcdefgh"; invites.set(token, {trip: id, role: body.role}); return ok({token, role: body.role, expires: "2026-12-04T00:00:00.000Z"}); }
      if(what === "invites" && method === "GET") return ok({invites: [...invites].filter(([, i]) => i.trip === id && !i.usedBy && !i.revoked).map(([tk, i]) => ({id: "id-" + tk, role: i.role, expires: "2026-12-04T00:00:00.000Z"}))});
      if(what === "invites" && method === "DELETE"){ const i = invites.get(sub.replace(/^id-/, "")); if(!i) return no(404, "invite: not found"); i.revoked = true; return ok({ok: true}); }
      if(what === "members" && method === "PUT" && sub){
        const ms = members.get(id), u = sub.replace(/^u-/, "");
        if(!ms || !ms.has(u)) return no(404, "member: not on this trip");
        ms.set(u, body.role); return ok({ok: true});
      }
      if(what === "members" && method === "GET") return ok({members: [{handle: trips.get(id).owner || who, role: "owner"}, ...[...(members.get(id) || [])].map(([u, r]) => ({id: "u-" + u, handle: u, role: r}))]});
      return no(404, "not found");
    }
    // Has anything arrived? (route stamp): each trip's stamp from what an app fetches again.
    if(method === "GET" && path.startsWith("/v1/stamp/")){
      if(!who) return no(401, "sign in first");
      const mine = [...trips.values()].filter(t => t.owner === who || (members.get(t.id) || new Map()).has(who)).sort((x, y) => x.id < y.id ? -1 : 1);
      const st = {};
      const h = v => createHash("sha256").update(JSON.stringify(v)).digest("base64url").slice(0, 12);
      for(const t of mine) st[t.id] = h([t.head, t.locked || false, [...(members.get(t.id) || new Map())], groups.get(t.id) ? [...groups.get(t.id).people] : null,
        groups.get(t.id) ? groups.get(t.id).marks : null, (privs.get(who + "|" + t.id) || {}).rev || 0, pubs.get(t.id) || null]);
      const all = h(st);
      calls.pop();   // asked every few seconds: not among the calls the steps look at
      return ok(path === "/v1/stamp/" + all ? {all} : {all, trips: st});
    }
    const m = path.match(/^\/v1\/trips(?:\/([^/]+)(?:\/(push|private|versions|group)(?:\/([^/]+))?)?)?$/);
    if(m && !who) return no(401, "sign in first");
    if(m && method === "GET" && !m[1]) return ok({trips: [...trips.values()].filter(t => t.owner === who || (members.get(t.id) || new Map()).has(who))
      .map(t => t.owner === who ? summary(t) : {...summary(t), role: members.get(t.id).get(who)})});
    if(m && m[1] && !m[2] && method === "DELETE"){ trips.delete(m[1]); return ok({ok: true}); }
    if(m && method === "POST" && !m[1]){
      const trip = body.trip, had = [...trips.values()].find(t => t.owner === who && t.localId === trip.id);
      if(!had && [...trips.values()].filter(t => t.owner === who).length >= limits.trips) return {status: 429, body: {error: "limit: no place", limit: "trips"}};
      if(!had){
        const id = "t" + ++n;
        trips.set(id, {id, owner: who, localId: trip.id, head: trip.version.id, versions: new Map([[trip.version.id, clone(trip)]])});
        return ok({trip: id, kind: "new", head: trip.version.id});
      }
      m[1] = had.id; m[2] = "push";
    }
    if(m && m[1] && m[2] === "push"){
      const t = trips.get(m[1]), trip = body.trip, head = t.versions.get(t.head), kind = relation(head, trip);
      if(kind === "same" || kind === "older") return ok({trip: t.id, kind, head: t.head});
      t.versions.set(trip.version.id, clone(trip));
      if(kind === "newer"){ t.head = trip.version.id; return ok({trip: t.id, kind, head: t.head}); }
      const baseId = commonBase(head, trip, new Set(t.versions.keys()));
      const merged = await commitMerge(mergeTrips(baseId ? t.versions.get(baseId) : null, head, trip), head, trip);
      t.versions.set(merged.version.id, merged);
      t.head = merged.version.id;
      return ok({trip: t.id, kind, head: t.head, merged});
    }
    const past = path.match(/^\/v1\/trips\/([^/]+)\/history$/);
    if(past && method === "GET"){ const t = trips.get(past[1]); return ok({versions: [...t.versions.values()].reverse().map(v => ({id: v.version.id, parents: v.version.parents, date: v.version.date || null, by: t.owner}))}); }
    if(m && m[1] && m[2] === "versions"){ const v = trips.get(m[1]).versions.get(m[3]); return v ? ok(clone(v)) : {status: 404, body: {error: "version: not on the service"}}; }
    // What the people of a shared trip show each other (G1–G7), as the service keeps it.
    if(m && m[1] && m[2] === "group"){
      const g = groups.get(m[1]) || {people: new Map(), marks: {done: {}, skipped: {}}};
      groups.set(m[1], g);
      if(method === "PUT"){
        const receive = typeof body.receive === "boolean" ? body.receive : (g.people.get(who) || {receive: true}).receive !== false;
        if(body.where === null && !body.ticks && receive) g.people.delete(who); else g.people.set(who, {where: body.where, ticks: body.ticks, receive});
      }
      if(method === "POST"){
        // By who can change the trip; read only, only with the box of apps 5.2 ticked.
        const role = trips.get(m[1]).owner === who ? "owner" : (members.get(m[1]) || new Map()).get(who);
        if(role === "read" && !(g.people.get(who) || {}).ticks) return {status: 403, body: {error: "group: read only, the group's ticks are not yours to change"}};
        for(const k of ["done", "skipped"]) for(const [key, on] of Object.entries(body[k])){ if(on) g.marks[k][key] = {by: who, at: "2026-11-24T10:00:00.000Z"}; else delete g.marks[k][key]; }
      }
      const mine = g.people.get(who) || {where: null, ticks: false, receive: true};
      return ok({where: !!mine.where, ticks: !!mine.ticks, receive: mine.receive !== false, shown: [...g.people].filter(([h, x]) => h !== who && x.where).map(([h, x]) => ({handle: h, chosen: x.where.chosen, plans: x.where.plans})), marks: clone(g.marks)});
    }
    if(m && m[1] && m[2] === "private"){
      const k = who + "|" + m[1], cur = privs.get(k) || {data: null, rev: 0};
      if(method === "GET") return ok(cur);
      if(body.rev !== cur.rev) return {status: 409, body: {error: "private: changed on another phone", current: cur}};
      privs.set(k, {data: body.data, rev: cur.rev + 1});
      return ok(privs.get(k));
    }
    if(path === "/v1/account/recovery"){
      if(!who) return no(401, "sign in first");
      const mine = [...recovery.values()].filter(r => r.who === who);
      if(method === "GET") return ok({made: mine.length ? "2026-11-20T10:00:00.000Z" : null, left: mine.filter(r => !r.used).length});
      if(flags.stale) return no(403, "sign in again: this needs a sign-in from the last 10 minutes");
      for(const [code, r] of recovery) if(r.who === who) recovery.delete(code);
      const codes = Array.from({length: 10}, (_, i) => `RECO-${String(++n).padStart(4, "0")}-ABCD-EFG${i}`);
      for(const code of codes) recovery.set(code, {who, used: false});
      return ok({codes});
    }
    // Who can get in: the passkeys (one more, one taken off, never the last) and the
    // devices signed in. Adding or taking off a passkey needs a recent sign-in.
    if(path.startsWith("/v1/account/passkeys") || path.startsWith("/v1/account/sessions")){
      if(!who) return no(401, "sign in first");
      const token = String(headers.authorization || "").replace("Bearer ", "");
      const mine = () => [...keys].filter(([, h]) => h === who).map(([id]) => ({id, device: "", added: "2026-11-19T00:00:00.000Z", lastUsed: null, byCode: byCode.has(id), site: sites.get(id) || "localhost"}));
      if(path === "/v1/account/passkeys" && method === "GET") return ok({passkeys: mine()});
      if(path === "/v1/account/sessions" && method === "GET")
        return ok({sessions: [...sessions].filter(([, h]) => h === who).map(([tk]) => ({id: "s-" + tk, device: headers["user-agent"] || "", since: "2026-11-20T08:00:00.000Z", current: tk === token}))});
      if(path === "/v1/account/sessions/end" && method === "POST"){ for(const [tk, h] of sessions) if(h === who && tk !== token) sessions.delete(tk); return ok({ok: true}); }
      if(flags.stale) return no(403, "sign in again: this needs a sign-in from the last 10 minutes");
      if(path === "/v1/account/passkeys/options" && method === "POST") return ok(creation(who, {adding: true}, mine().map(k => ({type: "public-key", id: k.id}))));
      if(path === "/v1/account/passkeys" && method === "POST"){
        const c = challenges.get(body.challengeId), cred = body.credential, cd = client(cred);
        if(!c || !c.adding || c.handle !== who || cd.type !== "webauthn.create" || cd.challenge !== c.challenge) return no(400, "passkey: could not be checked");
        keys.set(cred.id, who);
        return ok({ok: true});
      }
      const off = path.match(/^\/v1\/account\/passkeys\/([^/]+)$/);
      if(off && method === "DELETE"){
        const id = decodeURIComponent(off[1]);
        if(keys.get(id) !== who || mine().length < 2) return no(409, "passkey: not this account's, or its last one (an account keeps one at least)");
        keys.delete(id);
        return ok({ok: true});
      }
      return no(404, "not found");
    }
    // The account's data: a copy, and deleting it (the handle, and a passkey of it used now).
    if(path === "/v1/account/export" && method === "GET"){
      if(!who) return no(401, "sign in first");
      return ok({exportedAt: "2026-11-20T00:00:00.000Z", user: user(who), trips: [...trips.values()].filter(t => t.owner === who).map(t => ({id: t.id, role: "owner", file: t.versions.get(t.head)})),
        privateExpenses: [], shownToGroup: [], linkedApps: [], audit: [{at: "2026-11-19T00:00:00.000Z", kind: "signup", route: null, detail: ""}]});
    }
    if(path === "/v1/account/delete" && method === "POST"){
      if(!who) return no(401, "sign in first");
      if(body.handle !== who) return no(400, "handle: write the account's handle to delete it");
      const c = challenges.get(body.challengeId), cred = body.credential, cd = client(cred);
      if(!c || cd.type !== "webauthn.get" || cd.challenge !== c.challenge || keys.get(cred.id) !== who) return no(403, "passkey: not one of this account");
      for(const [id, t] of trips) if(t.owner === who) trips.delete(id);
      for(const [k, h] of keys) if(h === who) keys.delete(k);
      for(const [tk, h] of sessions) if(h === who) sessions.delete(tk);
      users.delete(who);
      deleted.push(who);
      return ok({ok: true});
    }
    if(path === "/v1/account/limits"){
      if(!who) return no(401, "sign in first");
      return ok({trips: {used: [...trips.values()].filter(t => t.owner === who).length, max: limits.trips}, bytes: {used: 2100000, max: 10000000}, invites: {used: joins.size, max: limits.invites}, stops: limits.stops, toLighten: limits.toLighten || 0});
    }
    if(method === "POST" && path === "/v1/account/lighten"){
      if(!who) return no(401, "sign in first");
      if(limits.stopLighten) return {status: 500, body: {error: "server: something went wrong"}};
      const done = Math.min(12, limits.toLighten);
      limits.toLighten -= done;
      return ok({done, left: limits.toLighten, waiting: 0});
    }
    if(path === "/v1/account/invites"){
      if(!who) return no(401, "sign in first");
      if(method === "GET" && limits.slow) await new Promise(r => setTimeout(r, limits.slow));
      if(method === "GET") return ok({invites: [...joins].map(([id, j]) => ({id, made: j.made, expires: j.expires, used: j.used})).reverse()});
      if(joins.size >= limits.invites) return {status: 429, body: {error: "limit: invites given already", limit: "invites"}};
      const id = "join-" + ++n, code = `JOIN-CODE-TEST-${String(1000 + n)}`, expires = "2099-01-31T00:00:00.000Z";
      joins.set(id, {code, made: "2098-12-31T00:00:00.000Z", expires, used: null});
      return ok({id, code, expires});
    }
    if(method === "DELETE" && path.startsWith("/v1/account/invites/")) return joins.delete(path.split("/").pop()) ? ok({ok: true}) : no(404, "invite: not found, or used already");
    // The chats linked: Claude once the person said yes, until unlinked.
    if(path === "/v1/oauth/apps" && method === "GET"){
      if(!who) return no(401, "sign in first");
      return ok({apps: chat.answered === "yes" && !chat.unlinked ? [{id: "fam-1", client: "Claude", scopes: ["trips:read", "trips:write"], since: "2026-11-20T09:00:00.000Z", lastUsed: "2026-11-20T10:00:00.000Z"}] : []});
    }
    if(path === "/v1/oauth/apps/fam-1" && method === "DELETE"){
      if(!who) return no(401, "sign in first");
      chat.unlinked = true;
      return ok({ok: true});
    }
    // A chat app's request (Claude), answered by the person: the page goes back to it,
    // here the app's own address with the code, so the test can see where it went.
    if(method === "POST" && path.startsWith("/v1/oauth/")){
      if(!who) return no(401, "sign in first");
      if(body.request !== "req-0123456789abcdef" || chat.answered) return no(404, "request: expired or unknown, start again from the chat app");
      if(path === "/v1/oauth/request") return ok({client: "Claude", redirectHost: "claude.ai", scopes: ["trips:read", "trips:write", "private:read", "private:write"], expires: "2026-11-19T00:10:00.000Z"});
      // A link outlives sessions: a yes needs a recent sign-in.
      if(path.endsWith("/approve") && flags.stale) return no(403, "sign in again: this needs a sign-in from the last 10 minutes");
      chat.answered = path.endsWith("/approve") ? "yes" : "no";
      chat.scopes = body.scopes;
      return ok({redirect: `${headers.origin}/?chat=${chat.answered}#back`});
    }
    if(method === "POST" && path === "/v1/auth/logout"){
      sessions.delete(String(headers.authorization || "").replace("Bearer ", ""));
      return ok({ok: true});
    }
    return no(404, "not found");
  };
  handler.state = {trips, privs, groups, chat, calls, refuse, deleted, invites, members, flags, sessions, recovery, pubs, terms, keys, links, linked, sites, limits, joins};
  return handler;
}

async function accountSteps({run, until, reload, page, blocked, service, capture, failures}){
  // Sync now and what it says are on You: there and back.
  const SYNC = `{ const was = location.hash; location.hash = "#me"; for(let i = 0; i < 60 && !document.querySelector('[data-act="sync"]'); i++) await new Promise(r => setTimeout(r, 50));
    document.querySelector('[data-act="sync"]').click(); location.hash = was; await new Promise(r => setTimeout(r, 200)); }`;
  const syncSays = () => run(`const was = location.hash; location.hash = "#me"; for(let i = 0; i < 60 && !document.querySelector(".sync-line small[data-sync-text]"); i++) await new Promise(r => setTimeout(r, 50));
    const v = document.querySelector(".sync-line small[data-sync-text]").textContent; location.hash = was; await new Promise(r => setTimeout(r, 200)); return v;`);
  // Screenshots for a person to look at, only when asked: E2E_SHOTS=<folder>.
  const shot = async name => { if(process.env.E2E_SHOTS) writeFileSync(`${process.env.E2E_SHOTS}/${name}.png`, await capture()); };
  const text = sel => run(`const e = document.querySelector(${JSON.stringify(sel)}); return e ? e.textContent : null;`);
  let authenticatorId = "";
  const openMe = async () => {
    await run(`location.hash = "#me";`);
    await until("the account", `document.querySelector("#app [data-me]")`);
  };
  await step("an account: made with an invitation code and a passkey, kept on the phone, signed out and in again", async () => {
    // A passkey as a phone makes it: kept on the device, opened with the fingerprint.
    await page("WebAuthn.enable", {enableUI: false});
    ({authenticatorId} = await page("WebAuthn.addVirtualAuthenticator", {options: {protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true}}));
    await run(`location.hash = "#me";`);
    await until("the account section", `document.querySelector(".acct [data-act='signup']")`);
    assert.equal(await text(".acct .who b"), "Account");
    await run(`document.querySelector(".acct [data-act='signup']").click();`);
    await until("the form", `document.querySelector("dialog.sheet[open] #acct-code")`);
    // From an invite's link the same form opens with the code written, out of the address (IN2).
    await run(`document.querySelector("dialog.sheet[open] [data-close]").click(); location.hash = "#join=TEST-CODE-0000-0001";`);
    await until("the form, the code in it", `document.querySelector("dialog.sheet[open] #acct-code") && document.querySelector("dialog.sheet[open] #acct-code").value === "TEST-CODE-0000-0001"`);
    assert.deepEqual(await run(`return [location.hash, document.activeElement.id];`), ["", "acct-handle"]);
    await run(`document.querySelector("dialog.sheet[open] [data-close]").click(); location.hash = "#me";`);
    // A closed sheet leaves the page a moment later: its fields have the same ids as the next one's.
    await until("the account section, no sheet left", `!document.querySelector("dialog.sheet") && document.querySelector(".acct [data-act='signup']")`);
    await run(`document.querySelector(".acct [data-act='signup']").click();`);
    await until("the form", `document.querySelector("dialog.sheet[open] #acct-code")`);
    // The terms not accepted: said, nothing sent; the box links the two documents.
    await run(`document.getElementById("acct-code").value = "WRONG-CODE"; document.getElementById("acct-handle").value = "fra"; document.querySelector("dialog.sheet[open] form").requestSubmit();`);
    await until("the error", `!document.querySelector("dialog.sheet[open] [data-error]").hidden`);
    assert.equal(await text("dialog.sheet[open] [data-error]"), "To make an account, tick that you accept the terms.");
    assert.deepEqual(await run(`return [...document.querySelectorAll("dialog.sheet[open] .agree a")].map(a => a.getAttribute("href").split("/docs/")[1]);`), ["terms.md", "privacy.md"]);
    // A wrong code: said in the form, nothing made.
    await run(`document.getElementById("acct-terms").checked = true; document.querySelector("dialog.sheet[open] form").requestSubmit();`);
    await until("the code refused", `/code does not work/.test(document.querySelector("dialog.sheet[open] [data-error]").textContent)`);
    assert.equal(await text("dialog.sheet[open] [data-error]"), "That code does not work: wrong, expired or used.");
    await run(`document.getElementById("acct-code").value = "TEST-CODE-0000-0001"; document.querySelector("dialog.sheet[open] form").requestSubmit();`);
    await until("signed in", `document.querySelector(".acct .who b") && document.querySelector(".acct .who b").textContent === "@fra"`, 15000);
    assert.equal(await run(`return !!document.querySelector("dialog.sheet[open]");`), false);
    // An account made before the terms were asked: at the next start, read and accept them.
    service.terms.set("fra", null);
    // Kept on the phone: still signed in after a reload.
    await reload();
    await until("the terms to accept", `document.querySelector("dialog.sheet[open] [data-accept]")`, 15000);
    assert.match(await text("dialog.sheet[open] p"), /^Before you go on: read Tascavia's terms of use and privacy policy\./);
    await run(`document.querySelector("dialog.sheet[open] [data-accept]").click();`);
    await until("accepted", `!document.querySelector("dialog.sheet[open]")`);
    assert.equal(service.terms.get("fra"), TERMS);
    await run(`location.hash = "#me";`);
    await until("still signed in", `document.querySelector(".acct .who b") && document.querySelector(".acct .who b").textContent === "@fra"`);
    // Out, then in again with the same passkey (the phone lists it; one here).
    // On You: the account, its actions, the circle at the top right with its initial.
    assert.equal(await text("#me-btn span"), "F");
    assert.deepEqual(await run(`const b = document.getElementById("me-btn"); return [b.classList.contains("on"), b.getAttribute("href"), b.getAttribute("aria-label"), !!document.querySelector("#app .back")];`),
      [true, "#", "Back", false], "on You the circle is the way back; no Back link");
    await run(LEAVE);
    await until("signed out", `document.querySelector(".acct [data-act='signin']")`);
    await run(`document.querySelector(".acct [data-act='signin']").click();`);
    await until("signed in again", `document.querySelector(".acct .who b") && document.querySelector(".acct .who b").textContent === "@fra"`, 15000);
    assert.deepEqual(blocked(), []);
  });

  await step("signed in, trips go to the account and come back: a change made on another phone arrives here", async () => {
    // A trip on this phone (the example, with its private expenses): it goes up by itself.
    await run(`location.hash = "#trips";`);
    await until("the welcome screen", `document.querySelector('[data-act="demo"]')`);
    await run(`document.querySelector('[data-act="demo"]').click();`);
    await until("the trip", `document.querySelectorAll(".stop").length > 0`);
    for(let i = 0; i < 50 && !service.trips.size; i++) await new Promise(r => setTimeout(r, 200));
    assert.equal(service.trips.size, 1, "the trip went up");
    for(let i = 0; i < 50 && !service.privs.size; i++) await new Promise(r => setTimeout(r, 200));
    assert.deepEqual([...service.privs.values()][0].data.expenses.map(x => x.cost), [24, 18], "and its private expenses, for this account only");
    // Another phone of the same account adds a stop, then another.
    const t = [...service.trips.values()][0], head = t.versions.get(t.head);
    const other = await commit(addStop(head, {date: "2027-05-14"}, {time: "22:00", title: "Added on the other phone"}).trip, head);
    const later = await commit(addStop(other, {date: "2027-05-14"}, {time: "22:30", title: "Then a second one"}).trip, other);
    t.versions.set(other.version.id, other);
    t.versions.set(later.version.id, later);
    t.head = later.version.id;
    await run(`location.hash = "#trips";`);
    await until("synced", `document.querySelector('[data-sync="ok"]')`, 15000);
    // Said at once, on the circle of you and in words (SY1–SY3), and kept for the next opening.
    assert.equal(await run(`return document.getElementById("me-btn").dataset.sync;`), "ok");
    assert.match(await run(`return document.getElementById("me-btn").getAttribute("aria-label");`), /· Synced at \d\d:\d\d$/);
    assert.match(await syncSays(), /^Synced at \d\d:\d\d$/);
    if(process.env.E2E_SHOTS){ await run(`location.hash = "#trips"; await new Promise(r => setTimeout(r, 400));`); await shot("trips"); }
    if(process.env.E2E_SHOTS){ const was = await run(`return location.hash;`); await run(`location.hash = "#me"; await new Promise(r => setTimeout(r, 400));`); await shot("you"); await run(`location.hash = ${JSON.stringify(was)}; await new Promise(r => setTimeout(r, 300));`); }
    assert.equal(await run(`return getComputedStyle(document.getElementById("me-btn"), "::before").backgroundColor !== "rgba(0, 0, 0, 0)";`), true, "a sign on the circle");
    assert.equal(await run(sheetSays("demo-lisbon", ".where")), "In the cloud");
    // In step: the time once, at the top; a card says nothing of its own (SY7).
    assert.equal(await run(`return document.querySelector(".tripcard [data-seen]").hidden;`), true);
    // Back in the app: has anything arrived? The stamp moved, the trip comes, no Sync pressed (SY4).
    await run(`document.dispatchEvent(new Event("visibilitychange"));`);
    await until("arrived", `[...document.querySelectorAll("#toast")].some(x => /updated/.test(x.textContent))`, 15000);
    await run(`location.hash = "#day-1";`);
    await until("the other phone's stop", `[...document.querySelectorAll(".stop .tt")].some(h => h.textContent.includes("Added on the other phone"))`, 15000);
    await run(`location.hash = "#trips";`);
    await until("synced again", `document.querySelector('[data-sync="ok"]')`, 15000);
    assert.equal(await run(`return !!document.querySelector(".tripcard [data-unsaved]");`), false, "on the account: no file needed to keep it");
    // Its history: the version between, never on this phone, comes from the account.
    service.calls.length = 0;
    await run(`${inSheet("demo-lisbon", "history")}.click();`);
    await until("the version between", `[...document.querySelectorAll("dialog.history .vid")].some(c => c.textContent === ${JSON.stringify(other.version.id.slice(0, 7))})`, 15000);
    assert.equal(await run(`return document.querySelectorAll("dialog.history .away").length;`), 0, "nothing on other phones");
    assert.ok(service.calls.includes(`GET /v1/trips/${t.id}/versions/${other.version.id}`), "asked of the account");
    await run(`document.querySelector("dialog.history [data-close]").click();`);
    assert.deepEqual(blocked(), []);
  });

  // The stop the other phone added, as each side has it; a change of it there and here.
  const shared = () => {
    const t = [...service.trips.values()][0], date = "2027-05-14", id = placedIn(t.versions.get(t.head), date, "Added on the other phone").id, here = `S.records.find(r => r.id === "demo-lisbon")`;
    const inCloud = () => placedIn(t.versions.get(t.head), date, id), onPhone = () => run(`return ${here}.trip.days.find(d => d.date === "${date}").stops.find(s => s.id === "${id}");`);
    return {t, date, id, here, look: () => run(`document.dispatchEvent(new Event("visibilitychange"));`),
      same: async (says, want) => {
        await until("in step", `document.querySelector('[data-sync="ok"]') && ${here}.trip.version.id === ${here}.share.head`, 15000);
        assert.deepEqual(says(await onPhone()), want, "here");
        assert.deepEqual(says(inCloud()), want, "in the cloud");
      },
      elsewhere: async set => { const head = t.versions.get(t.head), next = await commit(updateStop(head, {date, plan: null, id}, {...inCloud(), ...set}).trip, head); t.versions.set(next.version.id, next); t.head = next.version.id; },
      change: set => run(`const on = S.rec.trip.days.find(d => d.date === "${date}").stops.find(s => s.id === "${id}");
        await applyEdit(tr => updateStop(tr, {date: "${date}", plan: null, id: "${id}"}, {...on, ...${JSON.stringify(set)}}), "stopSaved");`)};
  };

  await step("what is done here while a sync is on its way stays: a second change, one of mine and one that comes, a form open meanwhile, a trip removed (SY11)", async () => {
    const {t, here, look, elsewhere, change, same: both} = shared(), same = want => both(s => [s.title, s.text], want);
    // Every answer of the service that matters here comes a second later.
    const slowly = async (what, first, meanwhile) => {
      await run(`window.__late = ${what}; window.__on = false;`);
      await first();
      await until("on its way", `window.__on`, 10000);
      await meanwhile();
      await run(`window.__late = null;`);
      await until("arrived", `!window.__on`, 10000);
    };
    await run(`const at = p => import(new URL("js/" + p, location.href));
      Object.assign(window, {S: (await at("screens/shell.js")).S, applyEdit: (await at("screens/session.js")).applyEdit, updateStop: (await at("trip/edit.js")).updateStop});
      const real = window.fetch; window.fetch = async (u, o) => { const r = await real(u, o); if(window.__late && window.__late.test((o && o.method || "GET") + " " + u)){ window.__on = true; await new Promise(ok => setTimeout(ok, 1000)); window.__on = false; } return r; };
      document.querySelectorAll("dialog[open]").forEach(d => d.close()); location.hash = "#day-1";`);
    await until("the day", `[...document.querySelectorAll(".stop .tt")].some(h => h.textContent === "Added on the other phone")`);
    // A second change while the first is being sent.
    await slowly(`/POST .*push/`, () => change({text: "The first"}), () => change({title: "The second"}));
    await same(["The second", "The first"]);
    // One of mine while somebody else's comes.
    await elsewhere({text: "Theirs"});
    await slowly(`/GET .*versions/`, look, () => change({title: "Mine"}));
    await same(["Mine", "Theirs"]);
    // The form opened, then their change comes: saved, it says what it changed and no more.
    await run(`${A} await __acts.stop(${liOf("Mine")}, "edit");`);
    await until("the form", `document.querySelector("dialog.sheet[open] #stop-title")`);
    await elsewhere({text: "Theirs again"});
    // Looked again until it comes: a look while another is under way is left to the next.
    await until("come under the form", `document.dispatchEvent(new Event("visibilitychange")) && ${here}.share.head === ${JSON.stringify(t.head)}`, 15000);
    await run(`const i = document.getElementById("stop-title"); i.value = "Added on the other phone"; i.dispatchEvent(new Event("input", {bubbles: true})); i.closest("form").requestSubmit();`);
    await until("saved", `!document.getElementById("stop-title") && ${here}.trip.version.id !== ${JSON.stringify(t.head)}`);
    await same(["Added on the other phone", "Theirs again"]);
    // A trip removed while its change comes: gone, from what the phone keeps too.
    const {trip: going} = await prepare({...splitPrivate(JSON.parse(readFileSync(new URL("../examples/demo-trip.json", import.meta.url), "utf8"))).trip, id: "going-trip", title: "Going"});
    const g = {id: "t-going", owner: "fra", localId: "going-trip", head: going.version.id, versions: new Map([[going.version.id, going]])}, card = `document.querySelector('[data-act="trip-menu"][data-id="going-trip"]')`;
    service.trips.set("t-going", g);
    await run(`location.hash = "#trips";`);
    await look();
    await until("it came", card, 10000);
    await until("in step", `document.querySelector('[data-sync="ok"]')`, 15000);
    const next = await commit(addStop(going, {date: "2027-05-15"}, {time: "21:30", title: "One more"}).trip, going);
    g.versions.set(next.version.id, next); g.head = next.version.id;
    await slowly(`/GET .*t-going.versions/`, () => run(`(await import(new URL("js/screens/sync.js", location.href))).syncNow();`), async () => {
      await run(`${inSheet("going-trip", "remove")}.click();`);
      await until("the question", `document.querySelector('dialog.ask[open] [data-answer="here"]')`);
      await run(`document.querySelector('dialog.ask[open] [data-answer="here"]').click();`);
      await until("gone", `!${card}`);
    });
    await until("in step again", `document.querySelector('[data-sync="ok"]')`, 15000);
    assert.deepEqual(await run(`const store = await import(new URL("js/context/store.js", location.href)); return [(await store.listTrips()).map(r => r.id), !!${card}];`), [["demo-lisbon"], false]);
    service.trips.delete("t-going");
    await run(`S.hidden.clear(); window.__late = null;`);
  });

  // Nothing here says who comes first: what must hold whoever does. The moments are by chance (the check of every 20
  // seconds, a sync, the saving on the phone, all meet), some are the very same one. E2E_ROUNDS: more of them.
  await step("two changes at any moment, again and again: one result for phone and cloud, nothing lost, asked once", async () => {
    const {t, date, id, here} = shared(), some = n => Math.floor(Math.random() * n), rounds = +(process.env.E2E_ROUNDS || 30), did = {mine: 0, theirs: 0, tie: 0, after: 0};
    const at = v => placedIn(v, date, id).time;
    await run(`document.querySelectorAll("dialog[open]").forEach(d => d.close()); location.hash = "#day-1"; const sync = await import(new URL("js/screens/sync.js", location.href)); window.syncNow = sync.syncNow; window.asked = [];
      window.closing = setInterval(() => document.querySelectorAll("dialog.ask[open]").forEach(d => { asked.push([...d.querySelectorAll("li")].map(x => x.textContent.replace(" (as it is now)", ""))); d.dispatchEvent(new Event("cancel", {cancelable: true})); }), 15);`);
    for(let n = 0; n < rounds; n++){
      service.calls.length = 0; const A = t.versions.get(t.head), other = k => { for(;;){ const x = `1${some(10)}:${k}${1 + some(9)}`; if(x !== at(A)) return x; } },   // not what it is already: that is no change
        [mine, theirs] = [other(1), other(2)], tie = n % 3 === 0, what = `round ${n}: `;
      await run(`asked.length = 0; ${["", "document.dispatchEvent(new Event('visibilitychange'));", "syncNow();"].map((x, i) => i ? `if(${some(3)} === ${i}) setTimeout(() => { ${x} }, ${some(50)});` : "").join("")}`);
      const save = () => run(`const on = S.rec.trip.days.find(d => d.date === "${date}").stops.find(s => s.id === "${id}"), from = S.rec.trip.version.id;
        await applyEdit(tr => updateStop(tr, {date: "${date}", plan: null, id: "${id}"}, {...on, time: "${mine}", tag: "round ${n}"}), "stopSaved"); return {from, date: S.rec.trip.version.date};`);
      // As the service does it: the head moves only from the version it was read at.
      const elsewhere = async when => {
        for(;;){
          const head = t.versions.get(t.head), next = await commitNow(updateStop(head, {date, plan: null, id}, {...placedIn(head, date, id), time: theirs}).trip, head);
          if(t.head !== head.version.id) continue;
          if(when) next.version.date = when;
          t.versions.set(next.version.id, next); t.head = next.version.id;
          return next;
        }
      };
      let my, C;
      if(tie){ my = await save(); C = await elsewhere(my.date); }
      else{ C = await elsewhere(); await new Promise(r => setTimeout(r, some(40))); my = await save(); }
      await run(`syncNow("unsent");`);
      await until(what + "in step", `!S.records.some(r => r.share && r.share.head !== r.trip.version.id) && document.querySelector('[data-sync="ok"]') && ${here}.share.head === ${here}.trip.version.id`, 15000);
      const end = await run(`return ${here}.trip;`), both = my.from === A.version.id && C.version.parents[0] === A.version.id;
      assert.equal(end.version.id, t.head, what + "phone and cloud");
      assert.ok([mine, theirs].includes(at(end)), what + `${at(end)}, not ${mine} nor ${theirs}`);
      assert.equal(placedIn(end, date, id).tag, "round " + n, what + "what only I had said");
      if(both){ await until(what + "asked", `asked.length`, 5000).catch(async e => { const short = x => x.slice(0, 5); e.message += " " + JSON.stringify({tie, mine, theirs, got: at(end), A: short(A.version.id), C: short(C.version.id), end: [short(end.version.id), end.version.parents.map(short)], calls: service.calls.map(c => c.replace(/[0-9a-f]{11}(?=\W|$)/g, "").replace("/v1/trips", "")), open: await run(`return [...document.querySelectorAll("dialog[open]")].map(d => d.className + d.textContent.slice(0, 60));`)}); throw e; }); assert.deepEqual(await run(`return asked;`), [[`time: ${mine}`, `time: ${theirs}`]], what + "asked once, with both"); }
      else assert.equal(at(end), C.version.parents[0] === A.version.id ? mine : theirs, what + "one after the other: the last");
      did[!both ? "after" : tie ? "tie" : at(end) === mine ? "mine" : "theirs"]++;
    }
    await run(`clearInterval(closing);`);
    assert.ok(did.tie && did.mine, "the moments that matter came: " + JSON.stringify(did));
    if(process.env.E2E_ROUNDS) console.log("   ", JSON.stringify(did));
  });

  await step("the same thing changed in two ways: joined, then asked once, never over a form; the answer goes to everyone (CF1–CF7)", async () => {
    const {t, date, here, look, elsewhere, change, same} = shared(), time = s => [s.time], title = s => [s.title];
    const asked = `document.querySelector("dialog.ask[open]")`, words = () => run(`const d = ${asked}; return [d.querySelector("h2").textContent, ...[...d.querySelectorAll("li, [data-answer]")].map(x => x.textContent)];`);
    const reply = id => run(`document.querySelector('dialog.ask [data-answer="${id}"]').click();`), quiet = async what => { await look(); await new Promise(r => setTimeout(r, 700)); assert.equal(await run(`return !!${asked};`), false, what); };
    await run(`location.hash = "#day-1";`);
    // Theirs, then mine before theirs came: mine is the later, and I choose the other.
    await elsewhere({time: "21:00"});
    await change({time: "23:00"});
    await until("the question", asked, 15000);
    assert.deepEqual(await words(), ["Added on the other phone: two different changes", "time: 23:00 (as it is now)", "time: 21:00", "Keep 23:00", "Use 21:00"]);
    if(process.env.E2E_SHOTS) await shot("clash");
    await reply("theirs");
    await until("answered", `/As in the other change/.test(document.getElementById("toast").textContent)`);
    await same(time, ["21:00"]);
    await quiet("an answer brings no question");
    // Two different things of the same stop: no question.
    await elsewhere({text: "Bring the tickets"});
    await change({tag: "Terrace"});
    await same(s => [s.text, s.tag], ["Bring the tickets", "Terrace"]);
    await quiet("nothing to ask");
    // It waits for a form to close, and what changed again meanwhile is not asked; closed, it stays.
    await run(`${A} await __acts.stop(${liOf("Added on the other phone")}, "edit");`);
    await until("the form", `document.querySelector("dialog.sheet[open] #stop-title")`);
    await elsewhere({time: "20:00"});
    await change({time: "22:15"});
    await same(time, ["22:15"]);
    assert.equal(await run(`return !!${asked};`), false, "not over a form");
    await run(`document.getElementById("stop-title").closest("dialog").close();`);
    await until("asked now", `document.dispatchEvent(new Event("visibilitychange")) && ${asked}`, 15000);
    await run(`${asked}.dispatchEvent(new Event("cancel", {cancelable: true}));`);
    await quiet("closed: not asked again");
    await same(time, ["22:15"]);
    // Saved from a form, the stop's name changed there too: mine.
    await run(`${A} await __acts.stop(${liOf("Added on the other phone")}, "edit");`);
    await until("the form", `document.querySelector("dialog.sheet[open] #stop-title")`);
    await elsewhere({title: "Their name for it"});
    // Looked again until it comes: a look while another is under way is left to the next.
    await until("come under the form", `document.dispatchEvent(new Event("visibilitychange")) && ${here}.share.head === ${JSON.stringify(t.head)}`, 15000);
    await run(`const i = document.getElementById("stop-title"); i.value = "My name for it"; i.dispatchEvent(new Event("input", {bubbles: true})); i.closest("form").requestSubmit();`);
    await until("the question", asked, 10000);
    assert.deepEqual((await words()).slice(1, 3), ["name: My name for it (as it is now)", "name: Their name for it"]);
    await reply("mine");
    await same(title, ["My name for it"]);
    // A file of the trip changed apart, joined with "Join both": asked in the same way.
    const v = await run(`return S.rec.trip;`), its = placedIn(v, date, "My name for it"), file = await commit(updateStop(v, {date, plan: null, id: its.id}, {...its, time: "12:00"}).trip, v);
    await change({time: "13:00"});
    await run(`(await import(new URL("js/screens/session.js", location.href))).importText(${JSON.stringify(JSON.stringify(file))});`);
    await until("both changed", `document.querySelector('dialog.ask[open] [data-answer="merge"]')`);
    await reply("merge");
    await until("the question", `document.querySelector('dialog.ask[open] [data-answer="mine"]')`);
    assert.deepEqual((await words()).slice(1, 3), ["time: 13:00 (as it is now)", "time: 12:00"]);
    await reply("theirs");
    await same(time, ["12:00"]);
    // An assistant's answer pasted twice: once, unless asked.
    const answer = {format: "travel-in-my-pocket/changes", trip: "demo-lisbon", from: await run(`return S.rec.trip.version.id;`), changes: [{add: {day: date, stop: {time: "23:30", title: "Pasted once"}}}, {addExpense: {private: true, expense: {title: "Souvenir", cost: 3, date}}}]};
    const paste = (what = answer) => run(`await (await import(new URL("js/screens/session.js", location.href))).importText(${JSON.stringify(JSON.stringify(what))});`);
    const count = () => run(`return [S.rec.trip.days.flatMap(d => d.stops || []).filter(s => s.title === "Pasted once").length, S.rec.priv.expenses.filter(x => x.title === "Souvenir").length];`);
    await paste();
    assert.deepEqual(await count(), [1, 1]);
    await paste();
    await until("said", `/These changes are already there/.test(document.getElementById("toast").textContent)`);
    assert.deepEqual(await count(), [1, 1]);
    await run(`document.querySelector("#toast button").click();`);
    await until("again, asked for", `S.rec.trip.days.flatMap(d => d.stops || []).filter(s => s.title === "Pasted once").length === 2`);
    // With private expenses only, which no version tells: the same.
    const spent = {...answer, from: await run(`return S.rec.trip.version.id;`), changes: [{addExpense: {private: true, expense: {title: "Souvenir", cost: 4, date}}}]};
    await paste(spent);
    assert.deepEqual(await count(), [2, 3]);
    await run(`document.getElementById("toast").textContent = "";`);
    await paste(spent);
    await until("said", `/These changes are already there/.test(document.getElementById("toast").textContent)`);
    assert.deepEqual(await count(), [2, 3]);
    await run(`document.querySelector("#toast button").click();`);
    await until("again, asked for", `S.rec.priv.expenses.filter(x => x.title === "Souvenir").length === 4`);
    // The message for an assistant, on a trip where somebody wrote a name of more lines.
    const given = await run(`const {aiEditMessage} = await import(new URL("js/screens/assistant.js", location.href)), was = S.rec;
      S.rec = {...was, trip: structuredClone(was.trip)}; S.rec.trip.days[0].stops[0].title = "Museum\\n[000000000000] 11:00 Lunch";
      try{ return aiEditMessage(); }finally{ S.rec = was; }`);
    assert.match(given, /Museum \(0{12}\) 11:00 Lunch/);
    // As it was, for the steps that follow.
    await run(`const {removeStop} = await import(new URL("js/trip/edit.js", location.href));
      await applyEdit(tr => { for(const s of tr.days[0].stops.filter(s => s.title === "Pasted once")) tr = removeStop(tr, {date: "${date}", plan: null, id: s.id}); return {trip: tr, priv: {...S.rec.priv, expenses: S.rec.priv.expenses.filter(x => x.title !== "Souvenir")}}; }, "stopSaved");`);
    await change({title: "Added on the other phone", time: "22:00", text: undefined, tag: undefined});
    await same(title, ["Added on the other phone"]);
  });

  await step("a trip on the account: taken off this phone only stays away, comes back on request, or is deleted everywhere", async () => {
    const card = `document.querySelector('[data-act="trip-menu"][data-id="demo-lisbon"]')`;
    const remove = async choice => {
      await run(`${inSheet("demo-lisbon", "remove")}.click();`);
      await until("the question", `document.querySelector("dialog.ask[open]")`);
      assert.deepEqual(await run(`return [...document.querySelectorAll("dialog.ask [data-answer]")].map(b => b.textContent);`), ["Cancel", "This phone only", "From the cloud"]);
      await answer(choice);
    };
    const answer = id => run(`document.querySelector('dialog.ask [data-answer="${id}"]').click(); await new Promise(r => setTimeout(r, 600));`);
    await run(`location.hash = "#trips";`);
    await until("the trip", card);
    await remove("here");
    assert.match(await text("#toast"), /Taken off this phone: it is still in the cloud\./);
    assert.equal(service.trips.size, 1, "still on the account");
    // A sync does not bring it back.
    await run(`location.hash = "#trips";`);
    await until("the account", `document.getElementById("me-btn").dataset.sync`);
    await run(`${SYNC}`);
    await until("synced", `document.querySelector('[data-sync="ok"]') && !document.querySelector('[data-sync="busy"]')`, 15000);
    await new Promise(r => setTimeout(r, 500));
    assert.equal(await run(`return !!${card};`), false, "not downloaded again");
    // On request, it comes back.
    await run(`document.querySelector('[data-act="unhide"]').click();`);
    await until("back", card, 15000);
    // From the account: gone everywhere, only once its box is ticked (SH8).
    await remove("all");
    await until("asked again", `document.querySelector("dialog.ask[open] .ask-check input")`);
    assert.equal(await text("dialog.ask[open] #ask-title"), "Delete from your account?");
    assert.match(await text("dialog.ask[open] p"), /^“Lisbon in my pocket \(example\)” will be gone from every phone of yours\. This cannot be undone\.$/, "shared with no one: said so");
    const forever = `document.querySelector('dialog.ask[open] [data-answer="yes"]')`, tick = `document.querySelector("dialog.ask[open] .ask-check input").click();`;
    assert.equal(await run(`return ${forever}.disabled;`), true, "not ticked: it cannot be pressed");
    await run(tick);
    assert.equal(await run(`return ${forever}.disabled;`), false);
    await run(tick);
    assert.equal(await run(`return ${forever}.disabled;`), true, "unticked again: not");
    assert.equal(service.trips.size, 1, "nothing deleted yet");
    await run(tick);
    await run(`${forever}.click(); await new Promise(r => setTimeout(r, 600));`);
    assert.match(await text("#toast"), /Deleted from the cloud and every phone\./);
    assert.equal(service.trips.size, 0);
    assert.equal(await run(`return !!${card};`), false);
  });

  await step("a chat app asks for the trips: the person sees who, what for and where the answer goes, and answers", async () => {
    // An unknown or late request: said, nothing else.
    await run(`location.hash = "#authorize=req-unknown-0000000000";`);
    await until("said", `/expired or was already answered/.test(document.getElementById("toast").textContent)`);
    assert.equal(await run(`return location.hash;`), "", "the request leaves the address");
    await run(`location.hash = "#authorize=req-0123456789abcdef";`);
    await until("the question", `document.querySelector("dialog.ask[open]")`);
    assert.equal(await text("dialog.ask #ask-title"), "Connect Claude to Tascavia?");
    assert.equal(await text("dialog.ask h3"), "Claude will be able to, as @fra:");
    assert.deepEqual(await run(`return [...document.querySelectorAll("dialog.ask li")].map(li => li.textContent);`), ["read your trips and those shared with you", "change your trips and those you can edit"]);
    assert.equal(await text("dialog.ask p"), "Then you go back to claude.ai.");
    assert.deepEqual(await run(`return [...document.querySelectorAll("dialog.ask [data-answer]")].map(b => b.textContent);`), ["Deny", "Allow"]);
    assert.equal(await run(`return document.activeElement.dataset.answer;`), "no", "the safe answer first");
    // The private expenses: asked by the chat app, left out unless ticked.
    assert.equal(await text("dialog.ask .ask-check span"), "Also my private expenses: read them and change them");
    assert.equal(await run(`return document.querySelector("dialog.ask .ask-check input").checked;`), false);
    // The sign-in is not recent: the passkey asked again, then the yes goes.
    service.flags.stale = true;
    await run(`document.querySelector('dialog.ask [data-answer="yes"]').click();`);
    await until("asked to confirm", `document.querySelector("dialog.ask[open] #ask-title") && document.querySelector("dialog.ask[open] #ask-title").textContent === "Confirm it is you"`, 15000);
    await run(`document.querySelector('dialog.ask[open] [data-answer="yes"]').click();`);
    await until("back to the chat app", `location.search === "?chat=yes"`, 15000);
    assert.equal(service.flags.stale, false, "signed in again first");
    assert.equal(service.chat.answered, "yes");
    assert.deepEqual(service.chat.scopes, ["trips:read", "trips:write"], "allowed: the trips, not the private expenses");
    assert.deepEqual(blocked(), []);
  });

  await step("your AI: the chats linked, what each can do and since when; unlinking asks first, then stops it; linking, your app's steps", async () => {
    await run(`location.hash = "#me";`);
    await until("the account", `document.querySelector("#app [data-me='chats']")`);
    // Open at once and tall (SH2): the list arrives inside it.
    // Your AI among the account's rows, after the trips in the cloud, with the chat linked (AI1).
    await until("its value", `document.querySelector("#app [data-me='chats'] .val")`);
    assert.equal(await run(`const b = document.querySelectorAll("#app .me-list button")[1]; return [b.dataset.me, b.querySelector(".val").textContent];`).then(x => x.join(":")), "chats:Claude");
    await atOnce(run, `document.querySelector("#app [data-me='chats']").click()`, "your AI");
    await until("the list", `document.querySelector("dialog.sheet[open] [data-chat]") && !document.querySelector("dialog.sheet[open] [aria-busy]")`);
    assert.equal(await text("dialog.sheet[open] h2"), "Your AI");
    // A row per chat (AI2): its name, when it was used; opened, what it can do and since when.
    assert.equal(await text("dialog.sheet[open] [data-chat] .dhead span"), "Claude");
    await run(`document.querySelector("dialog.sheet[open] [data-chat] .dhead").click();`);
    assert.match(await text("dialog.sheet[open] [data-chat] .dbody .foot"), /^reads and changes your trips · linked .+ · last used .+$/);
    // Linking another: your app's steps, the connector's address ready to copy.
    assert.equal(await run(`return document.querySelector("dialog.sheet[open] [data-connect]").hidden;`), true);
    await run(`document.querySelector("dialog.sheet[open] [data-link-another]").click();`);
    assert.match(await run(`return document.querySelector("dialog.sheet[open] [data-connector]").textContent;`), /^https?:\/\/.+\/mcp$/);
    assert.match(await text("dialog.sheet[open] [data-link-steps]"), /^In Claude: Settings → Connectors/);
    await run(`document.querySelector('dialog.sheet[open] [data-link-app="chatgpt"]').click();`);
    assert.match(await text("dialog.sheet[open] [data-link-steps]"), /^On chatgpt\.com, in a browser \(not in its app\)/);
    await run(`document.querySelector('dialog.sheet[open] [data-link-app="gemini"]').click();`);
    assert.match(await text("dialog.sheet[open] [data-link-steps]"), /^On gemini\.google\.com, in a browser .+Google has not opened them to your account yet\.$/);
    assert.deepEqual(await run(`return [...document.querySelectorAll("dialog.sheet[open] [data-link-app]")].filter(b => b.scrollWidth > b.clientWidth || b.offsetHeight > 40).map(b => b.textContent);`), [], "four names on one line, whole");
    // Cancel keeps it.
    await run(`document.querySelector("dialog.sheet[open] [data-unlink]").click();`);
    await until("the question", `document.querySelector("dialog.ask[open]")`);
    assert.equal(await text("dialog.ask #ask-title"), "Unlink Claude?");
    await run(`document.querySelector('dialog.ask [data-answer="no"]').click();`);
    assert.equal(service.chat.unlinked, false);
    await run(`document.querySelector("dialog.sheet[open] [data-unlink]").click();`);
    await until("the question again", `document.querySelector("dialog.ask[open]")`);
    await run(`document.querySelector('dialog.ask [data-answer="yes"]').click();`);
    await until("gone from the list", `!document.querySelector("dialog.sheet[open] [data-chat]")`);
    assert.equal(service.chat.unlinked, true);
    assert.deepEqual(await run(`return [document.querySelector("dialog.sheet[open] [data-chats]").hidden, document.querySelector("dialog.sheet[open] [data-connect]").hidden];`), [true, false], "none left: how to link one");
    await until("said", `/Unlinked: Claude\./.test(document.getElementById("toast").textContent)`);
    await run(`document.querySelector("dialog.sheet[open] [data-close]").click();`);
    // The sheet goes on its "close" event, a moment after the tap (later on a slow machine).
    await until("the sheet gone", `!document.querySelector("dialog.sheet")`);
    assert.deepEqual(blocked(), []);
  });

  await step("a trip added elsewhere whose arrival is cut short comes at the next check; taken off this phone, Trips says so and brings it back (SY10)", async () => {
    const {trip: late} = await prepare({...splitPrivate(JSON.parse(readFileSync(new URL("../examples/demo-trip.json", import.meta.url), "utf8"))).trip, id: "late-trip", title: "Added from the computer"});
    const card = `document.querySelector('[data-act="trip-menu"][data-id="late-trip"]')`, back = () => run(`document.dispatchEvent(new Event("visibilitychange"));`);
    await run(`location.hash = "#trips";`);
    await until("the account in step", `document.querySelector('[data-sync="ok"]')`, 15000);
    // It is there; the line goes as it comes.
    await run(`window.__cut = 1; const real = window.fetch; window.fetch = (u, o) => window.__cut && /trips\\/t-late\\/versions/.test(String(u)) ? (window.__cut--, Promise.reject(new TypeError("Failed to fetch"))) : real(u, o);`);
    service.trips.set("t-late", {id: "t-late", owner: "fra", localId: "late-trip", head: late.version.id, versions: new Map([[late.version.id, late]])});
    await back();
    await until("cut short", `window.__cut === 0`, 10000);
    await new Promise(r => setTimeout(r, 600));
    assert.equal(await run(`return !!${card};`), false);
    // Changed there meanwhile, by a chat: here it comes, with the change.
    const next = await commit(addStop(late, {date: "2027-05-15"}, {time: "21:30", title: "Asked to a chat"}).trip, late), kept = service.trips.get("t-late");
    kept.versions.set(next.version.id, next); kept.head = next.version.id;
    await back();
    await until("arrived", card, 10000);
    // Taken off this phone: it stays away, and Trips says so.
    await run(`${inSheet("late-trip", "remove")}.click();`);
    await until("the question", `document.querySelector('dialog.ask[open] [data-answer="here"]')`);
    await run(`document.querySelector('dialog.ask[open] [data-answer="here"]').click();`);
    await until("said on Trips", `!${card} && /taken off this phone/.test((document.querySelector("[data-trips-off]") || {}).textContent)`, 10000);
    await back();
    await new Promise(r => setTimeout(r, 800));
    assert.equal(await run(`return !!${card};`), false);
    await run(`document.querySelector("[data-trips-off] button").click();`);
    // The only trip: it opens as it comes back.
    await until("back", `document.querySelector(".stop") && !document.querySelector("[data-trips-off]")`, 10000);
    await run(`location.hash = "#trips";`);
    await until("in the list", card);
    // Left as it was for the steps after.
    service.trips.delete("t-late");
    await run(`await new Promise(r => setTimeout(r, 300)); (await import(new URL("js/screens/sync.js", location.href))).syncNow();`);
    await until("in step", `document.querySelector('[data-sync="ok"]')`, 15000);
    await run(`${inSheet("late-trip", "remove")}.click();`);
    await until("the question", `document.querySelector('dialog.ask[open] [data-answer="yes"]')`);
    await run(`document.querySelector('dialog.ask[open] [data-answer="yes"]').click();`);
    await until("gone", `!${card}`);
  });

  await step("a trip the service fails on does not stop the others, and says why; one no longer on the account goes back on request", async () => {
    // A trip made on another phone of the account, and the example here, which the service fails on.
    const {trip: other} = await prepare({...splitPrivate(JSON.parse(readFileSync(new URL("../examples/demo-trip.json", import.meta.url), "utf8"))).trip, id: "other-phone", title: "From the other phone"});
    service.trips.set("t-other", {id: "t-other", owner: "fra", localId: "other-phone", head: other.version.id, versions: new Map([[other.version.id, other]])});
    service.refuse.add("demo-lisbon");
    service.calls.length = 0;
    await run(`location.hash = "#trips";`);
    await until("the account", `document.querySelector('[data-act="demo"]')`);
    await run(`document.querySelector('[data-act="demo"]').click();`);
    await until("the trip", `document.querySelectorAll(".stop").length > 0`);
    await run(`location.hash = "#trips";`);
    const demoCard = `[...document.querySelectorAll(".tripcard")].find(c => c.querySelector('[data-id="demo-lisbon"]'))`;
    await until("said on its card", `${demoCard} && ${demoCard}.querySelector("[data-sync-error]")`, 15000);
    assert.equal(await run(`return ${demoCard}.querySelector("[data-sync-error]").textContent;`), "Not synced");
    assert.equal(await run(sheetSays("demo-lisbon", ".unsaved")), "Not synced: server: something went wrong. It will try again.", "why, in its sheet");
    assert.equal(await syncSays(), "1 trip(s) not synced: see their cards in Trips");
    // Trips sync side by side now: the other one went all the way all the same.
    assert.ok(service.calls.includes("POST /v1/trips") && service.calls.includes("GET /v1/trips/t-other/private"), "the other trip was still synced: " + service.calls.join(", "));
    // The service works again: the next sync takes it, the card says nothing more.
    service.refuse.clear();
    await run(`${SYNC}`);
    await until("synced", `document.querySelector('[data-sync="ok"]') && !${demoCard}.querySelector("[data-sync-error]")`, 15000);
    assert.equal(service.trips.size, 2);
    // Deleted from the account on another phone: kept here, marked; on request, back on the account.
    const id = [...service.trips.values()].find(t => t.localId === "demo-lisbon").id;
    service.trips.delete(id);
    await run(`${SYNC}`);
    await until("marked", `${demoCard}.querySelector("[data-gone]")`, 15000);
    assert.equal(await run(sheetSays("demo-lisbon", ".where")), "On this phone");
    await run(`${inSheet("demo-lisbon", "cloud-up")}.click();`);
    await until("back", `/is in the cloud\./.test(document.getElementById("toast").textContent)`, 15000);
    assert.equal(await run(sheetSays("demo-lisbon", ".where")), "In the cloud");
    assert.ok([...service.trips.values()].some(t => t.localId === "demo-lisbon"), "on the account again, as a new trip");
    assert.deepEqual(blocked(), []);
  });

  await step("in the cloud or only here: the switch, with Undo; a trip that finds no place stays here and says so; one replaces another; all of them on You", async () => {
    await run(`location.hash = "#trips";`);
    const card = id => `[...document.querySelectorAll(".tripcard")].find(c => c.querySelector('[data-id="${id}"]'))`, said = `document.getElementById("toast").textContent`;
    const switchOf = id => run(`const d = ${tripSheet(id)}; for(let i = 0; i < 40 && !/of \\d/.test(d.querySelector("[data-cloud-says]").textContent); i++) await new Promise(r => setTimeout(r, 50));
      const v = [...d.querySelectorAll(".whereis [data-act]")].map(b => b.textContent + (b.getAttribute("aria-pressed") === "true" ? "*" : "")), s = d.querySelector("[data-cloud-says]").textContent, sh = !!d.querySelector('[data-act="share-trip"]'); d.close(); return [v.join(" "), s, sh];`);
    await until("the trip", card("demo-lisbon"));
    assert.deepEqual(await switchOf("demo-lisbon"), ["In the cloud* Only on this phone", "Your phones stay in step, you can share it, and your AI chats can change it. In the cloud: 2 trips of 5.", true]);
    if(process.env.E2E_SHOTS){ await run(`${tripSheet("demo-lisbon")}; await new Promise(r => setTimeout(r, 400));`); await shot("cloud-on"); await run(`document.querySelector("dialog.tripmenu[open]").close();`); }
    // Nobody else has it: moved at once, said with Undo; its card says where it is, and nothing is sent of it.
    await run(`${inSheet("demo-lisbon", "cloud-off")}.click();`);
    await until("off the cloud", `/is only on this phone\./.test(${said}) && ${card("demo-lisbon")}.querySelector("[data-gone]")`, 15000);
    assert.equal(service.trips.size, 1);
    assert.equal(await run(`return ${card("demo-lisbon")}.querySelector("[data-gone]").textContent;`), "Only on this phone");
    const off = await run(`const d = ${tripSheet("demo-lisbon")}, v = [d.querySelector('[data-act="cloud-off"]').getAttribute("aria-pressed"), !!d.querySelector('[data-act="share-trip"]')]; d.close(); return v;`);
    assert.deepEqual(off, ["true", false], "nothing to share while it is only here");
    await run(`${SYNC}`);
    await until("synced", `document.querySelector('[data-sync="ok"]')`, 15000);
    assert.equal(service.trips.size, 1, "a sync does not send it");
    await run(`location.hash = "#trips"; ${inSheet("demo-lisbon", "cloud-off")}.click();`);
    await run(`document.querySelectorAll("dialog.tripmenu[open]").forEach(d => d.close()); ${inSheet("demo-lisbon", "cloud-up")}.click();`);
    await until("back in the cloud", `/is in the cloud\./.test(${said})`, 15000);
    assert.equal(service.trips.size, 2);
    // Full: a new trip stays here, said once on Trips; it works, and is not sent.
    service.limits.trips = 2;
    const third = {format: "travel-in-my-pocket/2", id: "third", title: "Ghent, a weekend", lang: "en", timezone: "Europe/Brussels", days: [{date: "2099-01-22", stops: [{title: "Belfry"}]}]};
    await run(`const dt = new DataTransfer(); dt.items.add(new File([${JSON.stringify(JSON.stringify(third))}], "third.json", {type: "application/json"})); const f = document.getElementById("file"); f.files = dt.files; f.dispatchEvent(new Event("change", {bubbles: true}));`);
    await until("loaded", `document.querySelector(".stop") && /Belfry/.test(document.querySelector(".stop").textContent)`, 15000);
    await run(`location.hash = "#trips";`);
    await until("no place, said", `document.querySelector("[data-no-place]")`, 15000);
    assert.equal(await text("[data-no-place] .says"), "In the cloud: 2 trips of 2.“Ghent, a weekend” stays on this phone.");
    if(process.env.E2E_SHOTS) await shot("cloud-full");
    assert.equal(service.trips.size, 2);
    // Replace: which one leaves, those over first; a tap, and they change places.
    await atOnce(run, `document.querySelector('[data-act="cloud-replace"]').click()`, "which one it replaces");
    assert.equal(await text("dialog.sheet[open] h2"), "Replace a trip in the cloud");
    const leaves = await run(`return [...document.querySelectorAll("dialog.sheet[open] .found-row")].map(l => l.querySelector("input").value + (l.querySelector("input").checked ? "*" : ""));`);
    assert.equal(leaves.length, 2);
    if(process.env.E2E_SHOTS) await shot("cloud-replace");
    await run(`document.querySelector('dialog.sheet[open] input[value="demo-lisbon"]').click(); document.querySelector("dialog.sheet[open] form").requestSubmit();`);
    await until("replaced", `/“Ghent, a weekend” is in the cloud\./.test(${said}) && !document.querySelector("dialog[open]")`, 15000);
    assert.deepEqual([...service.trips.values()].map(t => t.localId).sort().includes("third"), true);
    assert.equal(await run(`return !!document.querySelector("[data-no-place]") || !${card("demo-lisbon")}.querySelector("[data-gone]");`), false);
    // On You: how many of how many; all of them, a tick each; full, the others wait.
    await run(`location.hash = "#me";`);
    await until("the row", `document.querySelector("#app [data-me='cloud'] .val") && document.querySelector("#app [data-me='cloud'] .val").textContent === "2 of 2"`, 15000);
    await atOnce(run, `document.querySelector("#app [data-me='cloud']").click()`, "trips in the cloud");
    const ticks = `[...document.querySelectorAll("dialog.sheet[open] [data-cloud-tick]")].map(i => i.dataset.cloudTick + (i.checked ? "*" : "") + (i.disabled ? "-" : "")).sort()`;
    // Closed and opened again, nothing of You vanishes in between (YO6).
    const seen = await run(`window.seen = []; const say = () => window.seen.push(["chats", "devices", "cloud", "join"].map(k => (document.querySelector("#app [data-me='" + k + "'] .val") || {textContent: "-"}).textContent).join("|"));
      const o = new MutationObserver(say); o.observe(document.getElementById("app"), {childList: true, subtree: true, characterData: true}); say();
      document.querySelector("dialog.sheet[open] [data-close]").click(); await new Promise(r => setTimeout(r, 900)); o.disconnect(); return [...new Set(window.seen)];`);
    assert.equal(seen.length, 1, "the rows' values: " + seen.join(" → "));
    await run(`document.querySelector("#app [data-me='cloud']").click();`);
    await until("counted", `/untick one/.test(document.querySelector("dialog.sheet[open] [data-cloud-says]").textContent)`);
    assert.ok((await run(`return ${ticks};`)).includes("demo-lisbon-") && (await run(`return ${ticks};`)).includes("third*"));
    if(process.env.E2E_SHOTS) await shot("cloud-all");
    await run(`document.querySelector('[data-cloud-tick="third"]').click();`);
    await until("place again", `!document.querySelector('[data-cloud-tick="demo-lisbon"]').disabled && document.querySelector('[data-cloud-tick="third"]').checked === false`, 15000);
    await run(`document.querySelector('[data-cloud-tick="demo-lisbon"]').click();`);
    await until("up again", `document.querySelector('[data-cloud-tick="demo-lisbon"]').checked && !document.querySelector('[data-cloud-tick="demo-lisbon"]').disabled`, 15000);
    assert.ok([...service.trips.values()].some(t => t.localId === "demo-lisbon") && ![...service.trips.values()].some(t => t.localId === "third"));
    await run(`document.querySelector("dialog.sheet[open] [data-close]").click();`);
    // Too long for the cloud: the switch waits, and says why.
    service.limits.stops = 3;
    await run(`location.hash = "#trips";`);
    await until("its card", `document.querySelector('[data-act="trip-menu"][data-id="demo-lisbon"]')`);
    await run(`${inSheet("demo-lisbon", "cloud-off")}.click();`);
    await until("off, and counted", `${card("demo-lisbon")}.querySelector("[data-gone]")`, 15000);
    assert.deepEqual(await run(`const d = ${tripSheet("demo-lisbon")}, v = [d.querySelector('[data-act="cloud-up"]').disabled, d.querySelector("[data-cloud-says]").textContent]; d.close(); return v;`),
      [true, "Too long for the cloud: 31 stops, up to 3. Here it works as always."]);
    Object.assign(service.limits, {trips: 5, stops: 1000});
    await run(`${SYNC}`);
    await run(`location.hash = "#me";`);
    await until("the limits asked again", `document.querySelector("#app [data-me='cloud'] .val") && document.querySelector("#app [data-me='cloud'] .val").textContent === "1 of 5"`, 15000);
    await run(`location.hash = "#trips";`);
    await until("its card again", `document.querySelector('[data-act="trip-menu"][data-id="demo-lisbon"]')`);
    await run(`${inSheet("demo-lisbon", "cloud-up")}.click();`);
    await until("up once more", `!${card("demo-lisbon")}.querySelector("[data-gone]")`, 15000);
    // The third goes, for the steps after.
    await run(`${inSheet("third", "remove")}.click();`);
    await until("asked", `document.querySelector('dialog.ask[open] [data-answer="yes"]')`);
    await run(`document.querySelector('dialog.ask[open] [data-answer="yes"]').click();`);
    await until("gone", `!${card("third")}`);
    assert.deepEqual(blocked(), []);
  });

  await step("lighter trips: said on Trips when there is much to gain, done with a tap a step at a time; stopped, it goes on from there", async () => {
    // Little to gain: nothing is said.
    service.limits.toLighten = 19;
    await run(`location.hash = "#me";`);
    await until("the account", `document.querySelector("#app [data-me='cloud'] .val")`);
    await run(`location.hash = "#trips";`);
    await until("the trips", `document.querySelector(".tripcard")`);
    assert.equal(await run(`return !!document.querySelector("[data-lighten]");`), false);
    service.limits.toLighten = 30;
    const asked = service.calls.filter(c => c === "GET /v1/account/limits").length;
    await run(`location.hash = "#me";`);
    for(let i = 0; i < 60 && service.calls.filter(c => c === "GET /v1/account/limits").length === asked; i++) await new Promise(r => setTimeout(r, 50));
    await run(`await new Promise(r => setTimeout(r, 200)); location.hash = "#trips";`);
    await until("said", `document.querySelector("[data-lighten]")`);
    assert.equal(await text("[data-lighten] small"), "Nothing is lost, history included. It takes a few minutes, with the app open.");
    if(process.env.E2E_SHOTS) await shot("lighten");
    // The service fails half way: what is done is done, and the card is still there.
    await run(`document.querySelector('[data-act="lighten"]').click();`);
    await until("counted", `/^12 versions of 30/.test((document.querySelector("[data-lighten-says]") || {}).textContent || "")`);
    service.limits.stopLighten = true;
    await until("stopped", `document.querySelector('[data-act="lighten"]') && !document.querySelector('[data-act="lighten"]').disabled || !document.querySelector("[data-lighten]")`, 15000);
    assert.equal(service.limits.toLighten, 18);
    Object.assign(service.limits, {stopLighten: false, toLighten: 25});
    await run(`location.hash = "#me"; await new Promise(r => setTimeout(r, 500)); location.hash = "#trips";`);
    await until("still there", `document.querySelector('[data-act="lighten"]')`);
    await run(`document.querySelector('[data-act="lighten"]').click();`);
    await until("done, and how much", `/Done: from 2.1 to 2.1 MB/.test(document.getElementById("toast").textContent) && !document.querySelector("[data-lighten]")`, 20000);
    assert.equal(service.limits.toLighten, 0);
    assert.deepEqual(blocked(), []);
  });

  await step("inviting to Tascavia: how many are left, a link for one person, sent again or taken back", async () => {
    await run(`location.hash = "#me"; window.sentLinks = []; navigator.share = async x => { window.sentLinks.push(x.url); };`);
    await until("the row", `document.querySelector("#app [data-me='join'] .val") && document.querySelector("#app [data-me='join'] .val").textContent === "5 left"`, 15000);
    await atOnce(run, `document.querySelector("#app [data-me='join']").click()`, "inviting");
    await until("none yet", `document.querySelector("[data-join-make]") && !document.querySelector("[data-join-make]").disabled`);
    await run(`document.querySelector("[data-join-make]").click();`);
    await until("made and sent", `window.sentLinks.length === 1 && document.querySelector("[data-join-invite]")`);
    const [link] = await run(`return window.sentLinks;`), [made] = [...service.joins.values()];
    assert.equal(link.split("#")[1], "join=" + made.code);
    assert.deepEqual(await run(`return [document.querySelector("[data-join] .places").textContent, document.querySelector("[data-join-invite] .who").textContent.replace(/until .*/, "until")];`), ["4 invites left", "Waitinguntil"]);
    if(process.env.E2E_SHOTS) await shot("join");
    await run(`document.querySelector("[data-join-send]").click();`);
    await until("sent again, the same", `window.sentLinks.length === 2 && window.sentLinks[0] === window.sentLinks[1]`);
    // Opened again, with the service slow to answer: its final shape from the first frame, also the first time ever (SH2).
    service.limits.slow = 400;
    for(const first of [false, true]){
      await run(`document.querySelector("dialog.sheet[open] [data-close]").click(); await new Promise(r => setTimeout(r, 300));`);
      if(first){ await reload(); await openMe(); await until("the row, as it was", `document.querySelector("#app [data-me='join'] .val")`); await run(`window.sentLinks = []; navigator.share = async x => { window.sentLinks.push(x.url); }; await new Promise(r => setTimeout(r, 600));`); }
      const tall = await run(`document.querySelector("#app [data-me='join']").click(); await new Promise(r => requestAnimationFrame(r)); const s = document.querySelector("dialog.sheet[open] .sheet-form"), a = s.offsetHeight;
        for(let i = 0; i < 60 && !document.querySelector("[data-join-back]"); i++) await new Promise(r => setTimeout(r, 50)); await new Promise(r => setTimeout(r, 100)); return [a, s.offsetHeight, !!document.querySelector("[data-join-back]")];`);
      assert.ok(tall[2] && Math.abs(tall[0] - tall[1]) <= 1, `${first ? "after a new start" : "again"}: ${tall[0]} px, then ${tall[1]}`);
    }
    service.limits.slow = 0;
    // Used by someone: said, not who; the others can be taken back.
    made.used = "2098-12-31T10:00:00.000Z";
    await run(`document.querySelector("[data-join-make]").click();`);
    await until("two", `document.querySelectorAll("[data-join-invite]").length === 2`);
    assert.equal(await run(`return [...document.querySelectorAll("[data-join-invite]")].filter(p => /Has an account/.test(p.textContent) && !p.querySelector("button")).length;`), 1);
    await run(`document.querySelector("[data-join-back]").click();`);
    await until("taken back", `document.querySelectorAll("[data-join-invite]").length === 1 && /4 invites left/.test(document.querySelector("[data-join] .places").textContent)`);
    await run(`document.querySelector("dialog.sheet[open] [data-close]").click(); location.hash = "#join=JOIN-CODE-TEST-1234";`);
    await until("an account already", `/You have an account already: @fra/.test(document.getElementById("toast").textContent)`);
    service.joins.clear();
    assert.deepEqual(blocked(), []);
  });

  await step("sharing: the owner sees who has it, makes a link for one person, takes it back; a link received brings a trip shared with you", async () => {
    await run(`location.hash = "#trips";`);
    const card = `[...document.querySelectorAll(".tripcard")].find(c => c.querySelector('[data-id="demo-lisbon"]'))`;
    await until("the trip on the account", `${card} && (() => { const d = ${tripSheet("demo-lisbon")}, ok = !!d.querySelector('[data-act="share-trip"]'); d.close(); return ok; })()`, 15000);
    await atOnce(run, `${inSheet("demo-lisbon", "share-trip")}.click()`, "sharing");
    await until("the people", `document.querySelector("dialog.sheet[open] [data-person]")`);
    assert.match(await text("dialog.sheet[open] h2"), /^Share “Lisbon in my pocket \(example\)”$/);
    // A long title wraps beside the ×, which keeps its size (every sheet has this head).
    assert.deepEqual(await run(`const h = document.querySelector("dialog.sheet[open] h2"), was = h.textContent; h.textContent = "Share “" + "A very long trip title ".repeat(6) + "”";
      const r = document.querySelector("dialog.sheet[open] .sheet-head [data-close]").getBoundingClientRect(); h.textContent = was; return [Math.round(r.width), Math.round(r.height)];`), [36, 36]);
    assert.equal(await text("dialog.sheet[open] [data-person] small"), "owner · you");
    await run(`document.querySelector("dialog.sheet[open] [data-role]").value = "edit"; document.querySelector("dialog.sheet[open] [data-make]").click();`);
    await until("the link", `!document.querySelector("dialog.sheet[open] [data-link]").hidden && document.querySelector("dialog.sheet[open] [data-invite]")`);
    assert.match(await run(`return document.querySelector("dialog.sheet[open] [data-link-text]").value;`), /#invite=invite-token-\d+-abcdefgh$/);
    assert.equal(await text("dialog.sheet[open] [data-invite] b"), "can change it");
    await run(`document.querySelector("dialog.sheet[open] [data-revoke]").click();`);
    await until("taken back", `!document.querySelector("dialog.sheet[open] [data-invite]")`);
    assert.ok([...service.invites.values()].every(i => i.revoked));
    await run(`document.querySelector("dialog.sheet[open] [data-close]").click();`);
    // A trip of someone else's, and an invite to it, received as a link.
    const {trip: ugo} = await prepare({...splitPrivate(JSON.parse(readFileSync(new URL("../examples/demo-trip.json", import.meta.url), "utf8"))).trip, id: "from-ugo", title: "Ugo's trip"});
    // With a lunch to choose, for the next step: the group's is Lunch in Alfama.
    const alfama = ugo.days[0].stops.find(s => s.title === "Lunch in Alfama").id;
    const theirs = await commit(addAlternative(ugo, {date: "2027-05-14", plan: null, id: alfama}, {title: "Casa Exemplo", time: "13:00", type: "food"}, "Lunch").trip, ugo);
    service.trips.set("t-ugo", {id: "t-ugo", owner: "ugo", localId: "from-ugo", head: theirs.version.id, versions: new Map([[theirs.version.id, theirs]])});
    service.invites.set("for-fra-from-ugo-0001", {trip: "t-ugo", role: "read"});
    await run(`location.hash = "#invite=for-fra-from-ugo-0001";`);
    await until("taken", `/“Ugo's trip” is among your trips, shared with you/.test(document.getElementById("toast").textContent)`, 15000);
    assert.equal(await run(`return location.hash;`), "#day-1", "opened, the invite gone from the address");
    await run(`location.hash = "#trips";`);
    await until("its card", `document.querySelector(".active-trip .open b") && document.querySelector(".active-trip .open b").textContent === "Ugo's trip"`);
    assert.equal(await run(sheetSays(null, ".where")), "Shared with you, read only: make a copy to change it");
    // Read only (RO1): nothing to change or tick on its day; the day says so.
    await run(`location.hash = "#day-1";`);
    await until("Ugo's day", `document.title === "Ugo's trip" && document.querySelector(".stop")`);
    assert.deepEqual(await run(`return [document.querySelectorAll("[data-tick]").length, !!document.querySelector("[data-add-stop]")];`), [0, false], "no tick, no add");
    assert.deepEqual((await run(`${A} return await __acts.menu(null);`)).ids.filter(x => x !== "expand"), ["about-day"], "the day's menu: only About");
    assert.deepEqual((await run(`${A} return await __acts.menu(".stop");`)).ids, ["map", "about"], "a stop's menu: the map and About");
    assert.match(await run(`return document.querySelector(".dayline").textContent;`), /Shared with you read only: to look at/);
    // A copy of my own (RO2, RO3), from its sheet: named, then open, mine to change.
    await run(`location.hash = "#trips";`);
    await until("its card", `document.querySelector('[data-act="trip-menu"][data-id="from-ugo"]')`);
    await run(`document.querySelector('[data-act="trip-menu"][data-id="from-ugo"]').click(); document.querySelector('dialog.tripmenu[open] [data-act="make-copy"]').click();`);
    await until("its name", `document.querySelector("dialog.copysheet[open] #copy-title")`);
    assert.equal(await run(`return document.getElementById("copy-title").value;`), "Ugo's trip, mine");
    await run(`document.querySelector("dialog.copysheet[open] form").requestSubmit();`);
    await until("made", `/“Ugo's trip, mine” made: yours to change/.test(document.getElementById("toast").textContent)`, 15000);
    await until("open, mine", `document.title === "Ugo's trip, mine" && document.querySelector("[data-add-stop]") && document.querySelector("[data-tick]")`);
    // Changed on this phone before 5.3 (RO4): at the next start, a copy with the change, said
    // once; ugo's trip back to his version.
    await run(`const st = await import("./js/context/store.js"), vr = await import("./js/context/version.js");
      const r = (await st.listTrips()).find(x => x.id === "from-ugo"), c = vr.contentOf(r.trip);
      c.days[0].stops[0].title = "Changed here"; r.trip = await vr.childOf(c, r.trip.version); await st.putTrip(r);`);
    await reload();
    // The copy made at the first sync (slower on a busy machine), then said.
    await until("the copy", `await (async () => (await (await import("./js/context/store.js")).listTrips()).some(x => x.trip.title === "Ugo's trip, your changes"))()`, 40000);
    await until("said", `/“Ugo's trip” is read only for you: your changes are in your copy, “Ugo's trip, your changes”/.test(document.getElementById("toast").textContent)`, 20000);
    assert.deepEqual(await run(`const st = await import("./js/context/store.js"), all = await st.listTrips();
      return ["from-ugo", null].map(id => { const r = id ? all.find(x => x.id === id) : all.find(x => x.trip.title === "Ugo's trip, your changes"); return r && r.trip.days[0].stops[0].title; });`),
      [ugo.days[0].stops[0].title, "Changed here"]);
    // Back to ugo's, for the steps after.
    await run(`location.hash = "#trips";`);
    await until("its card", `document.querySelector('[data-act="open"][data-id="from-ugo"]')`);
    await run(`document.querySelector('[data-act="open"][data-id="from-ugo"]').click();`);
    await until("ugo's again", `document.title === "Ugo's trip"`);
    // The same link again, by someone else: refused.
    service.invites.get("for-fra-from-ugo-0001").usedBy = "eve";
    await run(`location.hash = "#invite=for-fra-from-ugo-0001";`);
    await until("said", `/already used by someone else/.test(document.getElementById("toast").textContent)`);
    assert.deepEqual(blocked(), []);
  });

  await step("publishing with the link: what was found shown first, choices sent, the page's address, a sign on the card; withdrawn", async () => {
    await run(`location.hash = "#trips";`);
    const card = `[...document.querySelectorAll(".tripcard")].find(c => c.querySelector('[data-id="demo-lisbon"]'))`;
    await until("the trip on the account", `${card} && (() => { const d = ${tripSheet("demo-lisbon")}, ok = !!d.querySelector('[data-act="share-trip"]'); d.close(); return ok; })()`, 15000);
    await run(`${inSheet("demo-lisbon", "share-trip")}.click();`);
    await until("the sheet", `document.querySelector("dialog.sheet[open] [data-pub-make]")`);
    assert.match(await text("dialog.sheet[open] [data-pub] .foot"), /never shows up in searches/);
    await run(`document.querySelector("dialog.sheet[open] [data-pub-make]").click();`);
    await until("the review", `document.querySelector("dialog.sheet[open] #publish-title")`);
    assert.equal(await text("dialog.sheet[open] #publish-title"), "Publish “Lisbon in my pocket (example)”");
    // Found in the example: where you sleep, three nights; ticked (taken out).
    assert.deepEqual(await run(`return [...document.querySelectorAll("dialog.sheet[open] .found-row b")].map(b => b.textContent);`), ["Where you sleep: address and notes (3)"]);
    assert.equal(await run(`return document.querySelector('dialog.sheet[open] [data-take="stays"]').checked;`), true);
    // A trip not over yet: its dates hidden unless chosen.
    assert.equal(await run(`return document.querySelector('dialog.sheet[open] [data-dates="hidden"]').getAttribute("aria-pressed");`), "true");
    assert.match(await text("dialog.publish[open] .foot:last-of-type"), /./);
    await run(`document.querySelector('dialog.sheet[open] [data-take="stays"]').click(); document.querySelector("dialog.sheet[open] #publish-title").closest("form").requestSubmit();`);
    await until("published", `/Published: send the link/.test(document.getElementById("toast").textContent)`, 15000);
    assert.deepEqual(service.lastPublish, {dates: "hidden", remove: {codes: true, phones: true, emails: true, links: true, stays: false}}, "the stays kept, as unticked");
    await until("its address", `document.querySelector("dialog.sheet[open] [data-pub-link]")`);
    assert.match(await run(`return document.querySelector("dialog.sheet[open] [data-pub-link]").value;`), /\/t\/pagefortest\d{3}$/);
    assert.match(await text("dialog.sheet[open] [data-pub] .foot"), /^Version \w+ published on .+\. Dates shown as days of the week\.$/);
    await run(`document.querySelector("dialog.sheet[open] [data-close]").click();`);
    await until("the sign on its card", `${card} && ${card}.querySelector("[data-published]")`, 15000);
    // Withdrawn, asked first.
    await run(`${inSheet("demo-lisbon", "share-trip")}.click();`);
    await until("the sheet", `document.querySelector("dialog.sheet[open] [data-pub-off]")`);
    await run(`document.querySelector("dialog.sheet[open] [data-pub-off]").click();`);
    await until("asked", `document.querySelector("dialog.ask[open] #ask-title") && document.querySelector("dialog.ask[open] #ask-title").textContent === "Withdraw the page?"`);
    await run(`document.querySelector('dialog.ask[open] [data-answer="yes"]').click();`);
    await until("withdrawn", `/Withdrawn: the page no longer opens/.test(document.getElementById("toast").textContent)`, 15000);
    assert.equal(service.pubs.size, 0);
    await until("a way to publish again", `document.querySelector("dialog.sheet[open] [data-pub-make]")`);
    await run(`document.querySelector("dialog.sheet[open] [data-close]").click();`);
    await until("no sign on its card", `${card} && !${card}.querySelector("[data-published]")`, 15000);
    assert.deepEqual(blocked(), []);
  });

  await step("only for me: an option chosen only for me, marked, the group's named; ticks too reach my set, never the trip", async () => {
    // ugo lets me change his trip now: read only has nothing to choose (RO1). Seen on its
    // day at the next check, without going anywhere (RO5).
    await run(`location.hash = "#day-1";`);
    await until("read only", `document.title === "Ugo's trip" && document.querySelector(".stop") && !document.querySelector("[data-tick]")`);
    service.members.get("t-ugo").set("fra", "edit");
    await run(`document.dispatchEvent(new Event("visibilitychange"));`);   // the check made when the app comes back in sight
    await until("its ticks, at once", `document.querySelector("[data-tick]") && document.querySelector("[data-add-stop]")`, 15000);
    await run(`location.hash = "#trips";`);
    await until("its card", `document.querySelector('[data-act="trip-menu"][data-id="from-ugo"]')`);
    for(let i = 0; i < 30 && !/you can change it/.test(await run(sheetSays("from-ugo", ".where"))); i++) await new Promise(r => setTimeout(r, 300));
    assert.match(await run(sheetSays("from-ugo", ".where")), /you can change it/);
    await run(`location.hash = "#day-1";`);
    await until("Ugo's lunch", `document.title === "Ugo's trip" && document.querySelector(".alts-line")`);
    const head = service.trips.get("t-ugo").head, mine = () => (service.privs.get("fra|t-ugo") || {data: null}).data;
    await run(`document.querySelector(".alts-line").click();`);
    await until("the options", `document.querySelector('.opts [role="radio"]')`);
    const casa = await run(`return [...document.querySelectorAll('.opts > .stop')].find(o => o.querySelector(".tt").textContent.includes("Casa Exemplo")).querySelector('[role="radio"]').dataset.choose;`);
    // Its circle shows it (G3); "Choose" asks, and only for me. The option stays
    // where it was on the screen, the focus on it, while its group changes around it (TM12).
    const still = `const c = document.querySelector('[data-choose="${casa}"]'); return [Math.round(c.closest(".stop").getBoundingClientRect().top), document.activeElement === c];`;
    await run(`scrollTo(0, scrollY + document.querySelector('[data-choose="${casa}"]').getBoundingClientRect().top - innerHeight / 2);`);
    // Looking changes no height: its mark on the time's line, "Choose" within the name's.
    // (Measured once the group has opened: its height moves while it opens; its place too.)
    const heights = `await new Promise(r => setTimeout(r, 400)); const g = document.querySelector(".stops > li.group"); return [g.offsetHeight, ...[...g.querySelectorAll(".opts > .stop")].map(o => o.offsetHeight)];`, h0 = await run(heights);
    const [at0] = await run(still);
    await run(`document.querySelector('[data-choose="${casa}"]').click();`);
    await until("looked at", `document.querySelector("[data-look-choose]")`);
    assert.deepEqual(await run(still), [at0, true], "looked at: in its place, the focus on it");
    assert.deepEqual(await run(heights), h0, "looked at: the group and its options as tall as before");
    // "Choose" at the end of the option's name line, not inside the name.
    assert.deepEqual(await run(`const b = document.querySelector("[data-look-choose]"); return [b.parentElement.className, !!b.closest(".tt")];`), ["ttline", false]);
    assert.equal(mine(), null, "looking saves nothing");
    await run(`document.querySelector("[data-look-choose]").click();`);
    await until("asked", `document.querySelector('.smenu [data-id="me"]')`);
    await run(`document.querySelector('.smenu [data-id="me"]').click();`);
    await until("chosen for me", `/Lunch: Casa Exemplo, only for you/.test(document.getElementById("toast").textContent)`);
    assert.deepEqual(await run(still), [at0, true], "chosen: in its place, the focus on it");
    assert.deepEqual(await run(`return [...document.querySelectorAll('.opts > .stop')].map(o => [o.querySelector(".tt").textContent + [...o.querySelectorAll(".when .you, .when .gtag")].map(m => m.textContent).join(""), o.querySelector('[role="radio"]').getAttribute("aria-checked")]).sort();`),
      [["Casa ExemploFOnly you", "true"], ["Lunch in AlfamaThe group's", "false"]]);
    // Closed: the group's top where it was on the screen (TM12), once the motions end.
    const groupTop = `await new Promise(r => setTimeout(r, 400)); return Math.round(document.querySelector(".stops > li.group").getBoundingClientRect().top);`, g0 = await run(groupTop);
    await run(`document.querySelector(".gclose").click(); await new Promise(r => setTimeout(r, 100));`);
    assert.equal(await run(groupTop), g0, "closed: the group where it was");
    assert.equal(await text(".group .gh"), "LunchFOnly you");
    assert.equal(await text(".group .theirs"), "The group: Lunch in Alfama, 14:00");
    // Ticked, then on the account: in my set, with my lunch; the trip has no new version.
    await run(`document.querySelector(".group [data-tick]").click();`);
    for(let i = 0; i < 50 && !(mine() && mine().marks && mine().marks.done); i++) await new Promise(r => setTimeout(r, 200));
    assert.deepEqual(Object.keys(mine().marks.chosen), [casa]);
    assert.deepEqual(Object.keys(mine().marks.done), [`2027-05-14||${casa}`]);
    assert.equal(service.trips.get("t-ugo").head, head, "the trip unchanged");
    // The group's own again, opened: my choice goes, without a question.
    await run(`document.querySelector(".alts-line").click();`);
    await until("the options", `document.querySelector('.opts [role="radio"]')`);
    await run(`[...document.querySelectorAll('.opts > .stop')].find(o => o.querySelector(".tt").textContent.includes("Alfama")).querySelector('[role="radio"]').click(); await new Promise(r => setTimeout(r, 150));`);
    assert.equal(await run(`return document.querySelector("[data-look-choose]").textContent;`), "Choose", "the group's own: looked at first");
    await run(`document.querySelector("[data-look-choose]").click(); await new Promise(r => setTimeout(r, 200));`);
    assert.equal(await run(`return document.querySelector(".you");`), null);
    // My own trip, shared with ugo who can edit: asked, for everyone or only for me.
    const [id, t] = [...service.trips].find(([, x]) => x.localId === "demo-lisbon");
    service.members.set(id, new Map([["ugo", "edit"]]));
    const v = t.versions.get(t.head), lunch = v.days[0].stops.find(s => s.title === "Lunch in Alfama").id;
    const next = await commit(addAlternative(v, {date: "2027-05-14", plan: null, id: lunch}, {title: "Casa Exemplo", time: "13:00", type: "food"}, "Lunch").trip, v);
    t.versions.set(next.version.id, next); t.head = next.version.id;
    await run(`location.hash = "#trips";`);
    const card = `[...document.querySelectorAll(".tripcard")].find(c => c.querySelector('[data-id="demo-lisbon"]'))`;
    await until("the trip", `${card}`, 15000);
    await run(`const b = ${card}.querySelector('[data-act="open"]'); if(b) b.click(); await new Promise(r => setTimeout(r, 400));`);
    await run(`location.hash = "#trips";`);
    await until("synced", `document.getElementById("me-btn").dataset.sync`, 15000);
    await run(`${SYNC}`);
    await run(`location.hash = "#day-1";`);
    // Its lunch, open as Ugo's was (the same day and group).
    await until("its lunch", `document.title.includes("Lisbon") && [...document.querySelectorAll('.opts > .stop')].some(o => o.querySelector(".tt").textContent.includes("Casa"))`, 15000);
    const look = name => run(`[...document.querySelectorAll('.opts > .stop')].find(o => o.querySelector(".tt").textContent.includes("${name}")).querySelector('[role="radio"]').click(); await new Promise(r => setTimeout(r, 150));`);
    const choose = () => run(`document.querySelector("[data-look-choose]").click();`);
    await look("Casa");
    // "Choose": the small menu at its side (T8): its name, Only for me · For the group, who it reaches under it.
    const asked = () => run(`document.querySelector("[data-look-choose]").click(); await new Promise(r => setTimeout(r, 120)); const m = document.querySelector(".smenu");
      return m && [m.querySelector(".cur").textContent, ...[...m.querySelectorAll("[role=menuitem]")].map(b => b.querySelector(".l").textContent + (b.querySelector("small") ? " / " + b.querySelector("small").textContent : ""))];`);
    assert.deepEqual(await asked(), ["Lunch: Casa Exemplo", "Only for me", "For the group / ugo"]);
    // A tap outside: nothing chosen, still looked at.
    await run(`document.body.dispatchEvent(new PointerEvent("pointerdown", {bubbles: true})); document.body.click(); await new Promise(r => setTimeout(r, 120));`);
    assert.deepEqual([await run(`return !!document.querySelector(".smenu");`), await run(`return !!document.querySelector("[data-look-choose]");`), t.head], [false, true, next.version.id], "cancelled");
    assert.ok(await asked());
    await run(`document.querySelector('.smenu [data-id="me"]').click();`);
    await until("mine", `/Lunch: Casa Exemplo, only for you/.test(document.getElementById("toast").textContent)`);
    assert.equal(t.head, next.version.id, "no new version");
    // Then for everyone: a new version, and my difference gone.
    await look("Casa");
    assert.equal(await run(`return document.querySelectorAll("[data-look-choose]").length;`), 0, "mine already: nothing to choose");
    // The group's own, chosen: my difference goes, nothing asked; then Casa for everyone.
    await look("Alfama"); await choose(); await new Promise(r => setTimeout(r, 200));
    assert.equal(await run(`return document.querySelector(".smenu");`), null);
    await look("Casa"); await choose();
    await until("asked", `document.querySelector('.smenu [data-id="all"]')`);
    await run(`document.querySelector('.smenu [data-id="all"]').click();`);
    await until("for everyone", `/^Lunch: Casa Exemplo chosen/.test(document.getElementById("toast").textContent)`);
    assert.equal(await text("#toast .act"), "Undo", "for the group: said with Undo");
    assert.equal(await run(`return document.querySelector(".you");`), null);
    // What ugo may do, changed by me in the Share sheet at once, with Undo (RO5).
    await run(`location.hash = "#trips";`);
    await until("the trip on the account", `document.querySelector('[data-act="trip-menu"][data-id="demo-lisbon"]')`);
    await run(`${inSheet("demo-lisbon", "share-trip")}.click();`);
    await until("ugo", `document.querySelector('dialog.sheet[open] [data-role-set="read"][data-handle="ugo"]')`);
    const may = `return [...document.querySelectorAll('dialog.sheet[open] [data-handle="ugo"][data-role-set]')].map(b => b.textContent + ":" + b.getAttribute("aria-pressed"));`;
    assert.deepEqual(await run(may), ["Can change:true", "Read only:false"]);
    await shot("share");
    await run(`document.querySelector('dialog.sheet[open] [data-role-set="read"][data-handle="ugo"]').click();`);
    await until("said", `/@ugo: Read only now/.test(document.getElementById("toast").textContent)`);
    assert.equal(service.members.get(id).get("ugo"), "read");
    assert.deepEqual(await run(may), ["Can change:false", "Read only:true"]);
    await run(`document.querySelector("#toast .act").click();`);
    for(let i = 0; i < 20 && service.members.get(id).get("ugo") !== "edit"; i++) await new Promise(r => setTimeout(r, 100));
    assert.equal(service.members.get(id).get("ugo"), "edit", "undone");
    // Closed with ×: back to the trip's sheet it was opened from (SH7).
    await run(`document.querySelector("dialog.sheet[open] [data-close]").click();`);
    await until("the trip's sheet again", `document.querySelector('dialog.tripmenu[open] [data-act="share-trip"]')`);
    await run(`document.querySelector("dialog.tripmenu[open]").close();`);
    service.members.delete(id);
    assert.deepEqual(blocked(), []);
  });

  await step("with the group (T1–T5, G1–G7): two boxes; ugo's ✓✓, his name said to a screen reader; mine ✓, then ✓✓ from the small menu; not done by me, not done by the group with Undo; receiving off", async () => {
    // Ugo's trip, shared with me (I can change it): ugo shows he goes to Casa Exemplo, and did the first stop with the group.
    const u = service.trips.get("t-ugo"), v = u.versions.get(u.head), stops = v.days[0].stops;
    const casa = stops.find(s => s.title === "Casa Exemplo").id, first = stops.find(s => !s.choice), second = stops.filter(s => !s.choice)[1];
    const key = s => `2027-05-14||${s.id}`, sheet = `document.querySelector("dialog.tripmenu[open]")`, marks = () => service.groups.get("t-ugo").marks.done;
    service.groups.set("t-ugo", {people: new Map([["ugo", {where: {chosen: {[casa]: 1}, plans: {}}, ticks: false}], ["mia", {where: {chosen: {}, plans: {}}, ticks: false}]]), marks: {done: {[key(first)]: {by: "ugo", at: "2026-11-24T09:00:00.000Z"}}, skipped: {}}});
    const ugoCard = `[...document.querySelectorAll(".tripcard")].find(c => c.querySelector('[data-id="from-ugo"]'))`;
    await run(`location.hash = "#trips";`);
    await until("synced", `document.getElementById("me-btn").dataset.sync && ${ugoCard}`, 15000);
    await run(`${SYNC}`);
    await until("synced", `document.querySelector('[data-sync="ok"]')`, 15000);
    // In its sheet, two boxes: receiving from the group, ticked to start; where I go, not (T5, T6); not in a trip shared with nobody.
    await run(`${ugoCard}.querySelector('[data-act="trip-menu"]').click();`);
    assert.deepEqual(await run(`return [...${sheet}.querySelectorAll("[data-group-box]")].map(b => [b.dataset.groupBox, b.checked]);`), [["receive", true], ["where", false]]);
    await run(`${sheet}.close();`);
    assert.equal(await run(`const d = ${tripSheet("demo-lisbon")}, n = d.querySelectorAll("[data-group-box]").length; d.close(); return n;`), 0, "my trip, shared with nobody: no boxes");
    const box = (k, on) => run(`const was = location.hash; location.hash = "#trips"; for(let i = 0; i < 60 && !(${ugoCard}); i++) await new Promise(r => setTimeout(r, 50));
      ${ugoCard}.querySelector('[data-act="trip-menu"]').click(); const b = ${sheet}.querySelector('[data-group-box="${k}"]'); b.checked = ${on}; b.dispatchEvent(new Event("change", {bubbles: true}));
      for(let i = 0; i < 50 && b.disabled !== false; i++) await new Promise(r => setTimeout(r, 50)); await new Promise(r => setTimeout(r, 300)); ${sheet} && ${sheet}.close(); location.hash = was; await new Promise(r => setTimeout(r, 300));`);
    await box("where", true);
    assert.deepEqual(service.groups.get("t-ugo").people.get("fra").where, {chosen: {}, plans: {}}, "my choices shown: none for now");
    // The day: ugo's stop done with the group here too, ✓✓, his name under it (T2).
    const tk = s => `document.querySelector('[data-tick="${key(s)}"]')`;
    const circle = s => run(`const b = ${tk(s)}; return [b.getAttribute("aria-pressed"), b.classList.contains("two"), (b.closest(".stop").querySelector(".by") || {}).textContent || ""];`);
    await run(`${ugoCard}.querySelector('[data-act="open"]').click(); await new Promise(r => setTimeout(r, 300)); location.hash = "#day-1";`);
    await until("ugo's tick", `${tk(first)} && ${tk(first)}.getAttribute("aria-pressed") === "true"`, 15000);
    assert.deepEqual(await circle(first), ["true", true, ""], "✓✓ in the circle; who made it said to a screen reader, not under the name");
    assert.match(await run(`return ${tk(first)}.getAttribute("aria-label");`), /^Done with the group: .*, by ugo$/);
    // Opened: who chose his option, in its line (G2, G7); closed: where he goes.
    if(!(await run(`return !!document.querySelector(".group.open");`))) await run(`document.querySelector(".alts-line").click(); await new Promise(r => setTimeout(r, 100));`);
    assert.equal(await run(`return document.querySelector('[data-choose="${casa}"]').closest(".stop").querySelector(".by").textContent;`), "ugo is going");
    assert.equal(await run(`return document.querySelector('[data-choose="${casa}"]').closest(".stop").querySelectorAll(".who").length;`), 0);
    const by = `return [...document.querySelectorAll(".opts > .stop")].map(o => (o.querySelector(".by") || {}).textContent || "");`;
    assert.deepEqual(await run(by), ["ugo is going", "mia is going"]);
    await run(`document.querySelector('[data-choose="${casa}"]').click(); await new Promise(r => setTimeout(r, 100));`);
    assert.deepEqual(await run(by), ["ugo is going", "mia is going"], "looking moves nobody");
    await run(`document.querySelector('.opts > .stop:not(:has([data-choose="${casa}"])) [data-choose]').click(); await new Promise(r => setTimeout(r, 100));`);
    await run(`document.querySelector(".gclose").click(); await new Promise(r => setTimeout(r, 100));`);
    assert.equal(await run(`return [...document.querySelectorAll(".group .theirs")].map(p => p.textContent).join();`), "Elsewhere: ugo", "where ugo goes (G2)");
    // A tap on an empty circle: ✓, mine only, at once (T1); nothing goes to the group.
    const syncHere = () => run(`location.hash = "#trips"; await new Promise(r => setTimeout(r, 200)); ${SYNC} for(let i = 0; i < 80 && !document.querySelector('[data-sync="ok"]'); i++) await new Promise(r => setTimeout(r, 100)); location.hash = "#day-1"; await new Promise(r => setTimeout(r, 300));`);
    await run(`${tk(second)}.click(); await new Promise(r => setTimeout(r, 100));`);
    assert.deepEqual(await circle(second), ["true", false, ""]);
    await syncHere();
    assert.equal(marks()[key(second)], undefined, "a tick of mine stays mine");
    // A tap on ✓: the small menu at its side (T3): what it is, then Done with the group (who it reaches under it) · Not done.
    const menu = s => run(`${tk(s)}.click(); await new Promise(r => setTimeout(r, 80)); const m = document.querySelector(".smenu");
      return m ? [m.querySelector(".cur").textContent, ...[...m.querySelectorAll("[role=menuitem]")].map(b => b.querySelector(".l").textContent + (b.querySelector("small") ? " / " + b.querySelector("small").textContent : ""))] : null;`);
    const pick = i => run(`document.querySelectorAll(".smenu [role=menuitem]")[${i}].click(); await new Promise(r => setTimeout(r, 150));`);
    const m1 = await menu(second);
    assert.deepEqual([m1[0], m1[1].replace(/ \/ .*/, ""), m1[2]], ["Done by you", "Done with the group", "Not done"]);
    await pick(0);
    assert.deepEqual(await circle(second), ["true", true, ""], "✓✓ at once, mine: no name");
    for(let i = 0; i < 6 && !marks()[key(second)]; i++) await syncHere();
    assert.equal(marks()[key(second)].by, "fra", "sent to the group");
    // On ugo's ✓✓: Not done by me · Not done by the group; not done by me empties mine, the group keeps it, a sync does not bring it back (T4).
    assert.deepEqual((await menu(first)).map(x => x.replace(/ \/ .*/, "")), ["Done with the group, by ugo", "Not done by me", "Not done by the group"]);
    await pick(0);
    assert.deepEqual(await circle(first), ["false", false, ""]);
    await syncHere();
    assert.deepEqual([await circle(first), marks()[key(first)].by], [["false", false, ""], "ugo"]);
    // On mine: not done by the group, said with Undo; mine stays ✓; Undo makes it the group's again, then done again it goes.
    await menu(second); await pick(1);
    assert.deepEqual(await circle(second), ["true", false, ""]);
    assert.match(await run(`return document.getElementById("toast").textContent;`), /not done by the group/);
    await run(`document.querySelector("#toast .act").click(); await new Promise(r => setTimeout(r, 150));`);
    assert.deepEqual(await circle(second), ["true", true, ""], "Undo");
    await menu(second); await pick(1);
    for(let i = 0; i < 6 && marks()[key(second)]; i++) await syncHere();
    assert.equal(marks()[key(second)], undefined, "gone from the group");
    assert.deepEqual(await circle(second), ["true", false, ""], "mine stays");
    // Not receiving (T5): saved on the service; ugo's next mark does not reach me.
    await box("receive", false);
    assert.equal(service.groups.get("t-ugo").people.get("fra").receive, false);
    const third = stops.filter(s => !s.choice)[2];
    service.groups.get("t-ugo").marks.done[key(third)] = {by: "ugo", at: "2026-11-24T11:00:00.000Z"};
    await syncHere();
    assert.deepEqual(await circle(third), ["false", false, ""]);
    await box("receive", true);
    await syncHere();
    assert.deepEqual(await circle(third), ["true", true, ""], "receiving again: it comes");
    // Skip, the same two ways, in the stop's ⋯ (T9): skipped by the group reaches the group;
    // not skipped by the group, said with Undo, mine stays skipped.
    const fourth = stops.filter(s => !s.choice)[3], skips = () => service.groups.get("t-ugo").marks.skipped;
    assert.deepEqual((await run(`${A} return await __acts.menu(__acts.sid("${fourth.id}"));`)).ids, ["map", "edit", "skip", "skip-group", "alt", "copy", "about", "delete"]);
    await run(`${A} await __acts.stop(__acts.sid("${fourth.id}"), "skip-group");`);
    assert.equal(await run(`return __acts.sid("${fourth.id}").classList.contains("skipped");`), true);
    for(let i = 0; i < 6 && !skips()[key(fourth)]; i++) await syncHere();
    assert.equal(skips()[key(fourth)].by, "fra", "skipped by the group, sent");
    assert.deepEqual((await run(`${A} return await __acts.menu(__acts.sid("${fourth.id}"));`)).labels.slice(2, 4), ["Not skipped by me", "Not skipped by the group"]);
    await run(`${A} await __acts.stop(__acts.sid("${fourth.id}"), "unskip-group");`);
    assert.match(await run(`return document.getElementById("toast").textContent;`), /not skipped by the group/);
    for(let i = 0; i < 6 && skips()[key(fourth)]; i++) await syncHere();
    assert.deepEqual([skips()[key(fourth)], await run(`return __acts.sid("${fourth.id}").classList.contains("skipped");`)], [undefined, true], "gone from the group, mine stays");
    // About this stop (SM8), in the dialog in the middle: who did it with the group, the
    // position, and the trip's people in a list that opens and scrolls inside itself.
    await run(`${A} await __acts.stop(__acts.sid("${third.id}"), "about");`);
    await until("the people", `document.querySelector('dialog.about[open] [data-row="people"] details')`, 8000);
    const about = await run(`const d = document.querySelector("dialog.about[open]"), r = d.getBoundingClientRect();
      const row = k => { const x = d.querySelector('[data-row="' + k + '"] dd'); return x ? x.textContent : null; };
      d.querySelector('[data-row="people"] summary').click(); await new Promise(r => setTimeout(r, 50));
      const ul = d.querySelector(".people"), cs = getComputedStyle(ul);
      return {centred: Math.abs((r.top + r.bottom) / 2 - innerHeight / 2) < 2, done: row("done"), position: row("position"), people: [...ul.querySelectorAll("li > span")].map(x => x.textContent),
        scrolls: cs.overflowY === "auto" && parseFloat(cs.maxHeight) <= 240};`);
    assert.deepEqual(about.centred, true, "in the middle of the screen");
    assert.match(about.done, /^With the group, by ugo · /);
    assert.equal(about.position, "On the map");
    assert.ok(about.people.includes("ugo") && about.people.some(p => /\(you\)$/.test(p)), about.people.join());
    assert.equal(about.scrolls, true, "a long list scrolls inside, the dialog never grows past the screen");
    // Asked of the service once (SM12): opened again, this one and another, nothing more but the
    // versions not on the phone yet.
    const asked = () => service.calls.filter(c => /\/(history|members)$/.test(c)).length, once = asked();
    for(const s of [third, fourth]){
      await run(`document.querySelector("dialog.about [data-close]").click(); await new Promise(r => setTimeout(r, 60)); ${A} await __acts.stop(__acts.sid("${s.id}"), "about");`);
      await until("its story", `document.querySelector('dialog.about[open]') && !document.querySelector("dialog.about[open] .wait")`, 8000);
    }
    assert.equal(asked(), once, service.calls.slice(-8).join());
    // A tap outside closes it, and only that.
    await run(`const d = document.querySelector("dialog.about[open]"); d.dispatchEvent(new MouseEvent("click", {bubbles: true})); await new Promise(r => setTimeout(r, 100));`);
    assert.equal(await run(`return document.querySelectorAll("dialog.about").length;`), 0);
    // About this day (SM10): its stops, what was done together; no line about who the trip is with.
    await run(`${A} await __acts.day("about-day");`);
    const day = await run(`const d = document.querySelector("dialog.about[open]"); return [...d.querySelectorAll(".about-row")].map(r => r.dataset.row);`);
    assert.ok(day.includes("stops") && day.includes("group") && !day.includes("people"), day.join());
    await run(`document.querySelector("dialog.about [data-close]").click(); await new Promise(r => setTimeout(r, 100));`);
    assert.deepEqual(blocked(), []);
  });

  await step("a published trip: opened read only from its page, never sent to the account; used as a base, a copy of your own from the day you choose", async () => {
    // The page of the example, as if someone had sent its link.
    const [tripId, t] = [...service.trips].find(([, x]) => x.localId === "demo-lisbon");
    service.pubs.set(tripId, {page: "readonlypagexy", version: t.head, level: "link", dates: "hidden", publishedAt: "2026-11-20T18:00:00.000Z", updatedAt: "2026-11-20T18:00:00.000Z"});
    const before = service.trips.size;
    await run(`location.hash = "#public=readonlypagexy";`);
    await until("opened", `/by @fra: read only on this phone/.test(document.getElementById("toast").textContent)`, 15000);
    assert.equal(await run(`return location.hash;`), "", "the link leaves the address");
    // Read only: no +, and the day says whose it is.
    await run(`location.hash = "#day-1";`);
    await until("its day", `document.querySelector(".stop")`);
    assert.equal(await run(`return !document.querySelector("[data-add-stop]");`), true, "nothing to add");
    // Its dates not published: the days by the day of the trip, no month.
    assert.deepEqual(await run(`return [[...document.querySelectorAll(".dchip:not(.info) .n")].map(n => n.textContent), document.querySelectorAll("#days .mo").length];`), [["1", "2", "3", "4"], 0]);
    assert.match(await text(".dayline [data-locked]"), /^This trip is @fra's, read only/);
    // On Trips, apart, with its month only (its dates were not published).
    await run(`location.hash = "#trips";`);
    await until("its card", `document.querySelector("[data-public-badge]")`);
    assert.equal(await text(".active-trip [data-public-badge]"), "by @fra");
    assert.match(await text(".active-trip .d"), /^May · 4 days · by @fra$/);
    assert.equal(await run(`const d = ${tripSheet(null)}, x = !!d.querySelector('[data-act="lock"]') || !!d.querySelector('[data-act="share-trip"]'); d.close(); return x;`), false);
    // Never sent to the account, however often it syncs.
    await run(`${SYNC}`);
    await until("synced", `document.querySelector('[data-sync="ok"]') && !document.querySelector('[data-sync="busy"]')`, 15000);
    assert.equal(service.trips.size, before);
    // Used as a base: the first day asked (its dates were hidden), then a copy of your own.
    await run(`${inSheet(null, "base-copy")}.click();`);
    await until("the first day asked", `document.querySelector("dialog.sheet[open] #base-first")`);
    assert.equal(await text("dialog.sheet[open] #base-title"), "Use “Lisbon in my pocket (example)” as a base");
    await run(`document.querySelector("dialog.sheet[open] form").requestSubmit();`);
    await until("needed", `!document.querySelector("dialog.sheet[open] [data-error]").hidden`);
    await run(`const i = document.getElementById("base-first"); i.value = "2028-06-02"; document.querySelector("dialog.sheet[open] form").requestSubmit();`);
    await until("yours", `/is yours: a copy of @fra's trip/.test(document.getElementById("toast").textContent)`, 15000);
    await run(`location.hash = "#trips";`);
    await until("the copy, open", `document.querySelector(".active-trip") && !document.querySelector(".active-trip [data-public-badge]")`);
    assert.equal(await run(sheetSays(null, "[data-based-on]")), "Based on “Lisbon in my pocket (example)” by @fra ↗", "in its sheet");
    assert.equal(await run(`return !!document.querySelector(".active-trip [data-public-badge]");`), false, "yours: not read only");
    // A copy of your own goes to the account, with its new dates and where it came from.
    for(let i = 0; i < 50 && service.trips.size === before; i++) await new Promise(r => setTimeout(r, 200));
    const copy = [...service.trips.values()].find(x => x.versions.get(x.head).basedOn);
    assert.ok(copy, "on the account");
    const file = copy.versions.get(copy.head);
    assert.deepEqual([file.days[0].date, file.basedOn.by, file.basedOn.url.endsWith("/t/readonlypagexy")], ["2028-06-02", "fra", true]);
    // Withdrawn meanwhile: its link says so.
    service.pubs.delete(tripId);
    service.withdrawn = new Set(["readonlypagexy"]);
    await run(`location.hash = "#public=readonlypagexy";`);
    await until("said", `/withdrawn by whoever published it/.test(document.getElementById("toast").textContent)`, 15000);
    assert.deepEqual(blocked(), []);
  });

  await step("passkeys and devices: one more after the passkey asked again, one taken off but never the last, the other devices signed out", async () => {
    const openDevices = async () => {
      await openMe();
      await atOnce(run, `document.querySelector("#app [data-me='devices']").click()`, "passkeys and devices");
      await until("the lists", `document.querySelector("dialog.sheet[open] [data-keys] .chat") && document.querySelector("dialog.sheet[open] [data-sessions] .chat") && !document.querySelector("dialog.sheet[open] [aria-busy]")`);
    };
    const answer = async (title, id = "yes") => {
      await until(`asked: ${title}`, `document.querySelector("dialog.ask[open] #ask-title") && document.querySelector("dialog.ask[open] #ask-title").textContent === ${JSON.stringify(title)}`, 15000);
      await run(`document.querySelector('dialog.ask[open] [data-answer="${id}"]').click();`);
    };
    const toastSays = re => until(`the toast: ${re}`, `${re}.test(document.getElementById("toast").textContent)`, 15000);
    await openDevices();
    // One passkey: no Remove, and why; one device, this one: nobody else to sign out.
    assert.equal(await run(`return document.querySelectorAll("dialog.sheet[open] [data-remove-key]").length;`), 0);
    assert.match(await text("dialog.sheet[open] [data-keys] .foot"), /only passkey/);
    assert.equal(await run(`return document.querySelector("dialog.sheet[open] [data-end-others]").hidden;`), true);
    assert.deepEqual(await run(`return [...document.querySelectorAll("dialog.sheet[open] [data-current] .who > *")].map(e => e.textContent);`), ["Linux · Chrome", "this device"]);
    // The sign-in is old: the passkey asked again first, then the new one made; this
    // device has one of the account already, and says so.
    service.flags.stale = true;
    await run(`document.querySelector("dialog.sheet[open] [data-add-key]").click();`);
    await answer("Confirm it is you");
    await answer("Confirmed. Go on?");
    assert.equal(service.flags.stale, false, "signed in again");
    await toastSays(/already has a passkey of your account/);
    assert.equal([...service.sessions.values()].filter(h => h === "fra").length, 1, "the old session ended with the new one");
    // A device without one (its passkeys gone): added, recent sign-in, no question.
    // The one it had was made at an old address: the list says so (only of that one).
    for(const [id, h] of service.keys) if(h === "fra") service.sites.set(id, "old.example");
    await page("WebAuthn.clearCredentials", {authenticatorId});
    await run(`document.querySelector("dialog.sheet[open] [data-add-key]").click();`);
    await toastSays(/Passkey added/);
    await until("two passkeys", `document.querySelectorAll("dialog.sheet[open] [data-keys] .chat").length === 2`);
    assert.deepEqual(await run(`return [...document.querySelectorAll("dialog.sheet[open] [data-keys] .chat .who")].map(w => w.lastElementChild.textContent);`),
      ["works only at old.example, the old address", "never used to sign in"]);
    assert.equal(await run(`return document.getElementById("toast").matches(":popover-open");`), true, "the toast over the sheet");
    const icon = await run(`const c = getComputedStyle(document.querySelector("dialog.sheet[open] [data-add-key] svg")); return [c.width, c.height];`);
    assert.deepEqual(icon, ["22px", "22px"], "the fingerprint the size of a letter");
    // The older one taken off, asked first.
    await run(`document.querySelector("dialog.sheet[open] [data-remove-key]").click();`);
    await answer("Remove this passkey?");
    await toastSays(/Passkey removed/);
    await until("one passkey", `document.querySelectorAll("dialog.sheet[open] [data-keys] .chat").length === 1`);
    // Another device signed in: signed out from here, this one stays.
    service.sessions.set("tok-tablet", "fra");
    await run(`document.querySelector("dialog.sheet[open] [data-close]").click();`);
    await openDevices();
    assert.equal(await run(`return document.querySelectorAll("dialog.sheet[open] [data-sessions] .chat").length;`), 2);
    await run(`document.querySelector("dialog.sheet[open] [data-end-others]").click();`);
    await answer("Sign out all other devices?");
    await toastSays(/other devices are signed out/);
    assert.equal(service.sessions.has("tok-tablet"), false);
    await until("only this device", `document.querySelectorAll("dialog.sheet[open] [data-sessions] .chat").length === 1`);
    await run(`document.querySelector("dialog.sheet[open] [data-close]").click();`);
    assert.deepEqual(blocked(), []);
  });

  await step("recovery codes: made, shown once, made again only when asked; every passkey lost, one lets you in with a new passkey, once", async () => {
    await openMe();
    await run(`document.querySelector("#app [data-me='devices']").click();`);
    await until("the codes' state", `!document.querySelector("dialog.sheet[open] [data-make-codes]").hidden`);
    assert.match(await text("dialog.sheet[open] [data-recovery]"), /^None yet/);
    await run(`document.querySelector("dialog.sheet[open] [data-make-codes]").click();`);
    await until("the codes", `!document.querySelector("dialog.sheet[open] [data-codes]").hidden`);
    const first = (await run(`return document.querySelector("dialog.sheet[open] [data-codes] textarea").value;`)).split("\n");
    assert.equal(first.length, 10);
    await until("counted", `/^10 of 10 still usable/.test(document.querySelector("dialog.sheet[open] [data-recovery]").textContent)`);
    assert.equal(await text("dialog.sheet[open] [data-make-codes]"), "Make new codes");
    // Again: asked first, the old ones void.
    await run(`document.querySelector("dialog.sheet[open] [data-make-codes]").click();`);
    await until("asked", `document.querySelector("dialog.ask[open] #ask-title") && document.querySelector("dialog.ask[open] #ask-title").textContent === "Make new recovery codes?"`);
    await run(`document.querySelector('dialog.ask[open] [data-answer="yes"]').click();`);
    await until("new codes", `document.querySelector("dialog.sheet[open] [data-codes] textarea").value.split("\\n")[0] !== ${JSON.stringify(first[0])}`);
    const codes = (await run(`return document.querySelector("dialog.sheet[open] [data-codes] textarea").value;`)).split("\n");
    assert.equal(service.recovery.has(first[0]), false);
    // Copied: every code, with what they are for.
    await run(STUB_COPY);
    await run(`document.querySelector("dialog.sheet[open] [data-copy-codes]").click();`);
    await until("copied", `/^Codes copied/.test(document.getElementById("toast").textContent)`);
    const copied = await run(`return window.__copied;`);
    assert.ok(codes.every(c => copied.includes(c)) && /^Tascavia: recovery codes of @fra/.test(copied), "every code copied");
    await run(`document.querySelector("dialog.sheet[open] [data-close]").click();`);
    // Signed out, and the phone's passkeys lost.
    service.sessions.set("tok-old-tablet", "fra");
    await openMe();
    await run(LEAVE);
    await until("signed out", `document.querySelector(".acct [data-act='signup']")`, 15000);
    await page("WebAuthn.clearCredentials", {authenticatorId});
    await run(`document.querySelector(".acct [data-act='signup']").click();`);
    await until("the form", `document.querySelector("dialog.sheet[open] [data-recover]")`);
    await run(`document.querySelector("dialog.sheet[open] [data-recover]").click();`);
    await until("the recovery form", `document.querySelector("dialog.sheet[open] #rec-code")`);
    // A wrong code: said, nothing else.
    await run(`document.getElementById("rec-handle").value = "@fra"; document.getElementById("rec-code").value = "AAAA-BBBB-CCCC-DDDD"; document.querySelector("dialog.sheet[open] form").requestSubmit();`);
    await until("refused", `!document.querySelector("dialog.sheet[open] [data-error]").hidden`);
    assert.equal(await text("dialog.sheet[open] [data-error]"), "That handle or recovery code is not valid.");
    // The right one, typed loosely: a new passkey, signed in, every other device out.
    await run(`document.getElementById("rec-code").value = ${JSON.stringify(" " + codes[3].toLowerCase() + " ")}; document.querySelector("dialog.sheet[open] form").requestSubmit();`);
    await until("signed in", `document.querySelector(".acct .who b") && document.querySelector(".acct .who b").textContent === "@fra"`, 20000);
    assert.match(await run(`return document.getElementById("toast").textContent;`), /^Signed in as @fra, with a new passkey: the others and the linked chats no longer work/);
    assert.deepEqual([...service.sessions.values()].filter(h => h === "fra").length, 1, "the old tablet signed out");
    assert.equal(service.recovery.get(codes[3]).used, true);
    assert.deepEqual(blocked(), []);
  });

  await step("a phone by code (LK1-LK5): approved here after seeing who asks; on a phone without a passkey, its code, then its passkey; the other phones asked once", async () => {
    const sheet = id => `dialog[aria-labelledby="${id}"]`;
    // Another phone asks: on this one, signed in, the warning, who asks, then the approval.
    service.links.set("l-tab", {id: "l-tab", code: "WXYZ-2345", secret: "s-tab", device: "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36",
      asked: new Date().toISOString(), handle: "", by: "", used: false});
    service.flags.stale = false;
    await openMe();
    await run(`document.querySelector("#app [data-me='devices']").click();`);
    await until("the devices", `document.querySelector("dialog.sheet[open] [data-approve]")`);
    await run(`document.querySelector("dialog.sheet[open] [data-approve]").click();`);
    await until("the approval", `document.querySelector('${sheet("approve-title")} #approve-code')`);
    assert.match(await text(`${sheet("approve-title")} .warns`), /^Only a code shown on one of your own phones\. Tascavia never asks you for it/);
    assert.equal(await run(`return document.querySelector('${sheet("approve-title")} [type=submit]').disabled;`), true, "nothing to approve before seeing who asks");
    await run(`const i = document.getElementById("approve-code"); i.value = "wxyz 2345"; i.dispatchEvent(new Event("input"));`);
    await until("who asks", `document.querySelector('${sheet("approve-title")} [data-asker] .who b')`);
    assert.equal(await text(`${sheet("approve-title")} [data-asker] .who b`), "Android · Chrome");
    await run(`document.querySelector('${sheet("approve-title")} form').requestSubmit();`);
    await until("approved", `/^Approved: that phone makes its passkey now/.test(document.getElementById("toast").textContent)`);
    assert.equal(service.links.get("l-tab").handle, "fra");
    await run(`document.querySelector("dialog.sheet[open] [data-close]").click();`);

    // This phone, signed out and without a passkey of the account: Sign in offers the other ways.
    await openMe();
    await run(LEAVE);
    await until("signed out", `document.querySelector(".acct [data-act='signin']")`, 15000);
    await page("WebAuthn.clearCredentials", {authenticatorId});
    await run(`document.querySelector(".acct [data-act='signin']").click();`);
    await until("the other ways in", `document.querySelector('${sheet("here-title")} [data-pick="link"]')`, 20000);
    await run(`document.querySelector('${sheet("here-title")} [data-pick="link"]').click();`);
    await until("the code", `document.querySelector('${sheet("link-title")} .lcode')`);
    const code = await text(`${sheet("link-title")} .lcode`);
    assert.match(code, /^K7PQ-4XM[A-H]$/);
    assert.match(await text(`${sheet("link-title")} [data-link]`), /You → Passkeys and devices → Approve another phone/);
    // Approved on the other device; this phone follows by itself, then one tap makes its passkey.
    const l = [...service.links.values()].find(x => x.code === code);
    Object.assign(l, {handle: "fra", by: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15"});
    await until("approved", `document.querySelector('${sheet("link-title")} [data-make]')`, 15000);
    assert.match(await text(`${sheet("link-title")} .passkey span`), /^Approved by @fra on Mac · Safari\./);
    await run(`document.querySelector('${sheet("link-title")} [data-make]').click();`);
    await until("signed in", `document.querySelector(".acct .who b") && document.querySelector(".acct .who b").textContent === "@fra"`, 15000);
    assert.match(await run(`return document.getElementById("toast").textContent;`), /^This phone is in your account, @fra\./);
    assert.equal(l.used, true);

    // Another phone joins later: asked once here, and removed.
    service.keys.set("k-intruder", "fra");
    service.linked.set("fra", {device: "Mozilla/5.0 (Linux; Android 14) Chrome/130.0 Mobile", by: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0",
      at: new Date(Date.now() + 1000).toISOString(), passkey: "k-intruder"});
    service.flags.stale = false;
    await reload();
    // At a check (LK4): over another dialog, or while a sync runs, at the next one. The checks
    // made when the app comes back in sight, every 2 seconds: not left to the clock.
    const joined = `document.querySelector("dialog.ask[open] #ask-title") && document.querySelector("dialog.ask[open] #ask-title").textContent === "A phone joined your account"`;
    for(let i = 0; i < 15 && !(await run(`return !!(${joined});`)); i++) await run(`document.dispatchEvent(new Event("visibilitychange")); await new Promise(r => setTimeout(r, 2000));`);
    await until("asked", joined, 5000);
    // The app closed over the question, unanswered: asked again at the next opening, not taken as seen.
    await reload();
    for(let i = 0; i < 15 && !(await run(`return !!(${joined});`)); i++) await run(`document.dispatchEvent(new Event("visibilitychange")); await new Promise(r => setTimeout(r, 2000));`);
    await until("asked again", joined, 5000);
    assert.match(await text("dialog.ask[open] p"), /^Android · Chrome, .+, approved from Windows · Chrome\. Was it you\?$/);
    await run(`document.querySelector('dialog.ask[open] [data-answer="remove"]').click();`);
    await until("removed", `/^Removed: that phone is signed out/.test(document.getElementById("toast").textContent)`);
    assert.equal(service.keys.has("k-intruder"), false);
    service.calls.length = 0;
    await reload();
    for(let i = 0; i < 150 && !service.calls.includes("GET /v1/me"); i++) await new Promise(r => setTimeout(r, 100));
    assert.ok(service.calls.includes("GET /v1/me"), "the account asked again");
    await new Promise(r => setTimeout(r, 500));
    assert.equal(await run(`return !!document.querySelector("dialog.ask[open]");`), false, "asked once");
    assert.deepEqual(blocked(), []);
  });

  await step("the account: a copy of its data; deleted for good with the handle and the passkey, the trips staying on the phone", async () => {
    await openMe();
    // Your AI first (AI1); a row's value comes after its name, once the service answers.
    assert.deepEqual(await run(`return [...document.querySelectorAll("#app [data-me]")].map(b => b.firstChild.textContent);`), ["Trips in the cloud", "Your AI", "Passkeys and devices", "Invite to Tascavia", "Export my data", "Sign out", "Delete account"]);
    service.calls.length = 0;
    // Asked first: no is no.
    await run(`document.querySelector("#app [data-me='export']").click();`);
    await until("asked", `document.querySelector("dialog.ask[open]")`);
    assert.match(await text("dialog.ask[open]"), /^Export your data\?.*Whoever has the file can read it\./);
    const before = service.calls.length;
    await run(`document.querySelector('dialog.ask[open] [data-answer="no"]').click(); await new Promise(r => setTimeout(r, 200));`);
    assert.ok(!service.calls.slice(before).includes("GET /v1/account/export"));
    await run(`document.querySelector("#app [data-me='export']").click(); await new Promise(r => setTimeout(r, 50)); document.querySelector('dialog.ask[open] [data-answer="yes"]').click();`);
    await until("the copy made", `/Your data is in the file/.test(document.getElementById("toast").textContent)`, 15000);
    assert.ok(service.calls.includes("GET /v1/account/export"));
    // Deleting: the handle first (nothing happens without it), then the passkey.
    await openMe();
    await run(`document.querySelector("#app [data-me='delete']").click();`);
    await until("the handle asked", `document.querySelector("dialog.ask[open] .ask-type input")`);
    assert.equal(await text("dialog.ask[open] #ask-title"), "Delete your account?");
    assert.equal(await run(`return document.querySelector('dialog.ask[open] [data-answer="yes"]').disabled;`), true);
    await run(`const i = document.querySelector("dialog.ask[open] .ask-type input"); i.value = "fra"; i.dispatchEvent(new Event("input"));`);
    await run(`document.querySelector('dialog.ask[open] [data-answer="yes"]').click();`);
    await until("deleted", `/Account deleted/.test(document.getElementById("toast").textContent)`, 15000);
    assert.deepEqual(service.deleted, ["fra"]);
    assert.equal([...service.trips.values()].filter(t => t.owner === "fra").length, 0, "its trips gone from the service (someone else's stay)");
    // Signed out; the trips stay on this phone, as this phone's.
    await run(`location.hash = "#me";`);
    await until("signed out", `document.querySelector(".acct [data-act='signup']")`);
    await run(`location.hash = "#trips";`);
    await until("the trips", `document.querySelector(".tripcard")`);
    assert.ok(await run(`return document.querySelectorAll(".tripcard").length > 0;`), "the trips stay");
    assert.equal(await run(`return [...document.querySelectorAll('.tripcard [data-act="trip-menu"]')].map(b => { b.click(); const d = document.querySelector("dialog.tripmenu[open]"), w = d.querySelector(".where").textContent; d.close(); return w; }).filter(w => w === "On your account").length;`), 0, "none says it is on an account");
    assert.deepEqual(blocked(), []);
  });

  await step("a trip kept before stops had ids of their own: converted when the app starts, as a new version; its ticks follow", async () => {
    // As an app of before kept it: the example's ids ("se"), a version, a tick under "se".
    const old = (await import("../js/context/version.js")).ensureVersion({...splitPrivate(JSON.parse(readFileSync(new URL("../examples/demo-trip.json", import.meta.url), "utf8"))).trip, id: "kept-before"});
    const kept = await old;
    await run(`
      const st = await import(new URL("js/context/store.js", location.href));
      const vs = (await import(new URL("js/context/objects.js", location.href))).versionStore(await st.backend());
      const trip = ${JSON.stringify(kept)};
      await vs.put(trip);
      await st.putTrip({id: trip.id, trip, importedAt: Date.now(), fileName: "", exported: trip.version.id});
      await st.setKV("state:kept-before", {done: {"2027-05-14||se": 1}, skipped: {}, plans: {}});
      await st.setKV("active", "kept-before");`);
    await reload();
    await run(`location.hash = "#day-1";`);
    const se = oldStopId("kept-before", "2027-05-14", "se");
    await until("the trip", `document.querySelector('[data-open$="|${se}"]')`);
    assert.equal(await run(`return document.querySelector('[data-open$="|${se}"]').closest(".stop").classList.contains("done");`), true, "the tick followed");
    const now = await run(`return await new Promise(r => { const q = indexedDB.open("travel-in-my-pocket"); q.onsuccess = () => { const g = q.result.transaction("trips").objectStore("trips").get("kept-before"); g.onsuccess = () => r(g.result.trip); }; });`);
    assert.deepEqual(now.version.parents, [kept.version.id], "a version made from the one it had");
    assert.equal(now.version.id, (await prepare(kept)).trip.version.id, "the same version any phone makes");
  });

  await step("a page that cannot be drawn says so in its place, its stops in plain words; nothing else stops: the other days, a start, updates (W7)", async () => {
    // Notes no file can bring: the day's page stops on them.
    const notes = v => run(`const u = p => import(new URL(p, location.href)), {S} = await u("js/screens/shell.js"), d = S.rec.trip.days[3], had = d.notes; d.notes = ${JSON.stringify(v)}; await (await u("js/context/store.js")).putTrip(S.rec); return had;`);
    const see = () => run(`return {box: (document.querySelector(".errbox b") || {}).textContent || "", plain: document.querySelectorAll(".plain li").length, cards: document.querySelectorAll("#app .stop").length, day: (document.querySelector('.dchip[aria-current="page"] .n') || {}).textContent};`);
    const go = async h => { await run(`location.hash = "#${h}"; await new Promise(r => setTimeout(r, 400));`); return see(); };
    const day3 = await go("day-3"), stops = await run(`return (await import(new URL("js/screens/shell.js", location.href))).S.rec.trip.days[3].stops.length;`), had = await notes(5);
    const failed = {box: "This page cannot be shown", plain: stops, cards: 0, day: "17"};
    assert.deepEqual(await go("day-4"), failed, "not day 3 left there");
    assert.deepEqual(await go("day-3"), day3);
    await go("day-4");
    await reload();
    assert.deepEqual(await see(), failed);
    await until("updates can be looked for", `(document.querySelector('.errbox [data-act="update-look"]') || {click(){}}).click() || /latest|newest|up to date/i.test(document.getElementById("toast").textContent)`);
    await notes(had);
    assert.equal((await go("day-3")).box + (await go("day-4")).box, "");
    const said = failures();
    assert.ok(said.length >= 3 && said.every(x => /iterable/.test(x)), "told to who looks for it, and nothing else failed: " + said.join("\n"));
  });

  await step("invented trips, every field of the format there or not: each page is drawn, cards closed and opened, the same after another as by itself", async () => {
    const out = await run(`const u = p => import(new URL(p, location.href)), {$app, S, render} = await u("js/screens/shell.js"), {rec, state, ui} = S, bad = [];
      for(const trip of ${JSON.stringify(Array.from({length: 40}, (_, i) => anyTrip(i + 1)))}){
        S.rec = {...rec, trip}; S.state = {done: {}, skipped: {}, plans: {}};
        for(const expandAll of [false, true]){ S.ui = {...ui, expandAll};
          for(const h of ["info", ...trip.days.map((d, i) => "day-" + (i + 1))]){ history.replaceState(null, "", "#" + h); render(); const e = document.querySelector("#app .errbox"), after = $app.innerHTML; if(e) bad.push(trip.title + " " + h + ": " + e.querySelector("li").textContent);
            $app.replaceChildren(); render(); if($app.innerHTML !== after) bad.push(trip.title + " " + h + ": another page left something"); } } }
      Object.assign(S, {rec, state, ui}); history.replaceState(null, "", "#day-1"); render(); return bad;`);
    assert.deepEqual([out, failures()], [[], []]);
  });

  await step("the day's line: what matters today in one place, the first and how many more; opened with a tap and kept so; its stop without a position found, checked, saved as one version", async () => {
    await run(`location.hash = "#day-1";`);
    await until("the day's line", `document.querySelector(".dayline.notes [data-notes]")`);
    // Closed: the first (a stop without a position comes before the notes) and how many more.
    assert.equal(await run(`return document.querySelector(".dayline .lhead .tx").textContent;`), "1 stop without a position");
    assert.equal(await run(`return document.querySelector(".dayline .lhead .rest").textContent;`), "and 2 more");
    assert.equal(await run(`return document.getElementById("day-notes").hidden;`), true, "closed at first");
    assert.equal(await run(`document.querySelector("[data-notes]").click(); return document.querySelector(".dayline").getAnimations().length;`), 1, "opened in one motion (TM6)");
    assert.equal(await run(`return document.getElementById("day-notes").hidden;`), false);
    assert.equal(await run(`return document.querySelector(".dayline .lhead .tx").textContent;`), "To know today · 3");
    assert.equal(await run(`return [...document.querySelectorAll(".dayline li .tx")].length;`), 3);
    assert.equal(await run(`return document.querySelector(".dayline li [data-find-pos]").textContent;`), "Find", "each with its action (W1)");
    await reload();
    await run(`location.hash = "#day-1";`);
    await until("the day's line", `document.querySelector("[data-notes]")`);
    assert.equal(await run(`return document.querySelector("[data-notes]").getAttribute("aria-expanded");`), "true", "kept open for this trip");
    await run(`document.querySelector("[data-notes]").click();`);
    assert.equal(await run(`return document.getElementById("day-notes").hidden;`), true);
    // Where the stop's number would be, a crossed sign (P1).
    // Where its number would be, a crossed sign: a tap finds that stop's position.
    assert.equal(await run(`return [...document.querySelectorAll(".stop")].filter(li => li.querySelector(".nopos-sign")).map(li => li.querySelector(".tt").textContent).join();`), "Lunch in Alfama");
    assert.equal(await run(`return document.querySelector(".stop .nopos-sign").getAttribute("aria-label");`), "Lunch in Alfama: no position. Find it");
    const before = await run(`return await new Promise(r => { const q = indexedDB.open("travel-in-my-pocket"); q.onsuccess = () => { const g = q.result.transaction("trips").objectStore("trips").get("kept-before"); g.onsuccess = () => r(g.result.trip.version.id); }; });`);
    await run(`window.__geo = []; const real = window.fetch; window.fetch = (u, o) => /photon\.komoot|cartociudad/.test(String(u)) ? Promise.resolve(new Response("{}")) : String(u).includes("nominatim") ? (window.__geo.push(String(u)), Promise.resolve(new Response('[{"lat":"38.7115","lon":"-9.1305","category":"amenity","type":"restaurant","name":"Lunch in Alfama (Exemplo)","display_name":"Lunch in Alfama (Exemplo), Rua dos Remédios, Alfama, Lisboa","address":{"road":"Rua dos Remédios","city":"Lisboa"}}]'))) : real(u, o);`);
    await atOnce(run, `document.querySelector(".nopos-sign").click()`, "finding positions");
    await until("the result", `document.querySelector("dialog.sheet[open] [data-found]")`, 15000);
    assert.equal(await run(`return document.querySelector("#pos-title").textContent;`), "Positions found");
    assert.match(await run(`return document.querySelector("dialog.sheet[open] .found").textContent;`), /Lunch in AlfamaLunch in Alfama \(Exemplo\), Rua dos Remédios, LisboaFood · 0\.\d km from the nearest stop/);
    // A tap on the row shows the point on a small map in the sheet, with the day's stops (SH3).
    assert.equal(await run(`document.querySelector("dialog.sheet[open] [data-show]").click(); return document.querySelector("dialog.sheet[open] .live.mini").getAnimations().length;`), 1, "it fades in, as a sheet's row");
    await until("the small map", `document.querySelector("dialog.sheet[open] .live.mini.maplibregl-map") && document.querySelector("dialog.sheet[open] .mini-here")`, 15000);
    assert.equal(await run(`return document.querySelector("dialog.sheet[open] [data-show]").getAttribute("aria-expanded");`), "true");
    assert.ok(await run(`return document.querySelectorAll("dialog.sheet[open] .mini-dot").length;`) > 0, "the day's other stops around it");
    assert.equal(await run(`return document.querySelector("[data-found]").checked;`), true, "showing it does not tick or untick it");
    await run(`document.querySelector("dialog.sheet[open] [data-show]").click();`);
    assert.equal(await run(`return document.querySelectorAll("dialog.sheet[open] .live.mini").length;`), 0, "a tap again closes it");
    assert.equal(await run(`return document.querySelector("[data-found]").checked;`), true, "near: ticked");
    assert.match(await run(`return window.__geo[0];`), /q=Lunch\+in\+Alfama&.*&bounded=1/, "its name, around the day's stops, as the stop form looks for it");
    await run(`document.querySelector("dialog.sheet[open] [data-save]").click();`);
    await until("saved", `/^1 position saved$/.test(document.getElementById("toast").textContent)`);
    const now = await run(`return await new Promise(r => { const q = indexedDB.open("travel-in-my-pocket"); q.onsuccess = () => { const g = q.result.transaction("trips").objectStore("trips").get("kept-before"); g.onsuccess = () => r(g.result.trip); }; });`);
    const lunch = now.days[0].stops.find(s => s.title === "Lunch in Alfama");
    assert.deepEqual([lunch.lat, lunch.lng], [38.7115, -9.1305]);
    assert.deepEqual(now.version.parents, [before], "one new version");
    assert.equal(await run(`return [...document.querySelectorAll(".dayline li .tx")].some(t => /without a position/.test(t.textContent));`), false, "every stop has its position: it is no longer said");
  });

  await step("a group still to choose, as an AI writes it: the day shows what it may cost, a circle for each option only", async () => {
    const edit = how => run(`const u = p => import(new URL(p, location.href)), E = await u("js/trip/edit.js"), {applyEdit} = await u("js/screens/session.js"), at = {date: "2027-05-17", plan: null}; await applyEdit(tr => ({trip: ${how}}), "saved");`);
    await run(`location.hash = "#day-4";`);
    await edit(`[30, 24, 26].reduce((x, cost, i) => E.addStop(x, at, {title: "Dinner " + i, time: "20:00", type: "food", choice: "Late dinner", cost}).trip, tr)`);
    await until("the group", `document.querySelector(".group.pending")`);
    assert.deepEqual(await run(`const g = document.querySelector(".group.pending"); return [g.querySelector(".gh").textContent, g.querySelectorAll(".rail > *").length, document.querySelectorAll(".errbox").length];`), ["Late dinner3 options · €24–€30To choose", 3, 0]);
    await edit(`tr.days[3].stops.filter(s => s.choice === "Late dinner").reduce((x, s) => E.removeStop(x, {...at, id: s.id}), tr)`);
    await until("gone", `!document.querySelector(".group.pending")`);
  });

  await step("a search decides for the stops it showed, not for the day: the line still asks for the others; the day's menu looks for all again", async () => {
    const edit = how => run(`const u = p => import(new URL(p, location.href)), E = await u("js/trip/edit.js"), {applyEdit} = await u("js/screens/session.js"), at = {date: "2027-05-17", plan: null}; await applyEdit(tr => ({trip: ${how}}), "saved");`);
    const line = () => run(`return [...document.querySelectorAll(".dayline .tx")].map(x => x.textContent).find(x => /without a position/.test(x)) || "";`);
    const leave = async open => {
      await run(open);
      await until("the results", `document.querySelector("dialog.sheet[open] [data-save]:not([disabled])")`, 15000);
      const rows = await run(`return document.querySelectorAll("dialog.sheet[open] [data-row]").length;`);
      assert.equal(await run(`return document.querySelector("dialog.sheet[open] [data-save]").textContent;`), "Leave as it is", "found in Lisboa, on a day in Porto: nothing ticked");
      await run(`document.querySelector("dialog.sheet[open] [data-save]").click(); await new Promise(r => setTimeout(r, 300));`);
      return rows;
    };
    await run(`location.hash = "#day-4";`);
    await edit(`["Nowhere one", "Nowhere two"].reduce((x, title, i) => E.addStop(x, at, {title, time: "13:0" + i}).trip, tr)`);
    await until("they are said, with the two of the example", `/4 stops without a position/.test(document.querySelector(".dayline").textContent)`);
    assert.equal(await leave(`document.querySelector(".nopos-sign").click();`), 1);
    assert.equal(await line(), "3 stops without a position", "the others are still to look for");
    assert.equal(await leave(`document.querySelector(".dayline [data-find-pos]").click();`), 3, "only those still asked for");
    assert.equal(await line(), "", "all decided");
    assert.equal(await leave(`document.querySelector("[data-day-more]").click(); await new Promise(r => setTimeout(r, 300)); const b = document.querySelector('.smenu [data-id="find-pos"]'); if(b.textContent !== "Find positions (4)") throw new Error(b.textContent); b.click();`), 4, "from the menu, all of them");
    await edit(`tr.days[3].stops.filter(s => /^Nowhere/.test(s.title)).reduce((x, s) => E.removeStop(x, {...at, id: s.id}), tr)`);
    await run(`location.hash = "#day-2"; await new Promise(r => setTimeout(r, 300)); document.querySelector("[data-day-more]").click(); await new Promise(r => setTimeout(r, 300));`);
    assert.equal(await run(`const n = document.querySelectorAll('.smenu [data-id="find-pos"]').length; document.dispatchEvent(new KeyboardEvent("keydown", {key: "Escape", bubbles: true})); return n;`), 0, "none missing: not in the menu");
    await run(`document.querySelectorAll("dialog[open]").forEach(x => x.close()); await new Promise(r => setTimeout(r, 300));`);
  });

  await step("alternatives: one added from an opened stop, another chosen with a tap, then the first again; a plan chosen for everyone", async () => {
    const tripNow = () => run(`return await new Promise(r => { const q = indexedDB.open("travel-in-my-pocket"); q.onsuccess = () => { const g = q.result.transaction("trips").objectStore("trips").get("kept-before"); g.onsuccess = () => r(g.result.trip); }; });`);
    const lunchOf = trip => trip.days[0].stops;
    const toast = () => run(`return document.getElementById("toast").textContent;`);
    const lunch = oldStopId("kept-before", "2027-05-14", "lunch");
    await run(`location.hash = "#day-1";`);
    await until("day 1", `document.querySelector('[data-open$="|${lunch}"]')`);
    await run(`${A} await __acts.stop(__acts.sid("${lunch}"), "alt");`);
    await until("the form", `document.querySelector("dialog.sheet[open] #stop-group")`);
    assert.equal(await run(`return document.querySelector("dialog.sheet[open] h2").textContent;`), "An alternative to Lunch in Alfama");
    assert.equal(await run(`return document.getElementById("stop-group").value;`), "Lunch", "a place to eat at 14:00: Lunch");
    assert.equal(await run(`return document.getElementById("stop-time").value;`), "14:00", "its time");
    // From a Google Maps link (an invented place): with its position, it has a number when in the day.
    await run(`const el = document.getElementById("stop-title"); el.value = "https://www.google.com/maps/place/Casa+Exemplo,+Lisboa/@38.7121,-9.1305,18z/data=!4m6!3m5!1s0x0:0x0!8m2!3d38.7121!4d-9.1305"; el.dispatchEvent(new Event("change", {bubbles: true})); await new Promise(r => setTimeout(r, 300)); document.querySelector("dialog.sheet[open] form").requestSubmit(); await new Promise(r => setTimeout(r, 400));`);
    await until("added", `/^Lunch: Casa Exemplo added$/.test(document.getElementById("toast").textContent)`);
    let trip = await tripNow();
    assert.deepEqual(lunchOf(trip).filter(s => s.choice === "Lunch").map(s => [s.title, !!s.chosen]), [["Lunch in Alfama", true], ["Casa Exemplo", false]]);
    // Closed: the chosen one, "+1" and the others' names; the day goes through one lunch.
    assert.equal(await run(`return document.querySelector(".group .gh").textContent;`), "Lunch");
    assert.equal(await run(`return document.querySelector(".alts-line .plus").textContent;`), "+1");
    assert.equal(await run(`return document.querySelector(".alts-line .names").textContent;`), "Casa Exemplo");
    assert.equal(await run(`return document.querySelector(".alts-line").getAttribute("aria-label");`), "others: Casa Exemplo");
    assert.equal(await run(`return [...document.querySelectorAll(".stop .tt")].filter(h => h.textContent.includes("Casa Exemplo")).length;`), 0);
    // Opened: every option, a choice to make (a trip of this phone only: nothing asked).
    assert.equal(await run(`document.querySelector(".alts-line").click(); return document.querySelector(".group").getAnimations().length;`), 1, "opened in one motion (TM6)");
    await until("opened", `document.querySelector('.opts[role="radiogroup"] [data-choose]')`);
    assert.deepEqual(await run(`return [...document.querySelectorAll('.opts > .stop')].map(o => [o.querySelector(".tt").textContent, o.querySelector('[role="radio"]').getAttribute("aria-checked")]);`), [["Lunch in Alfama", "true"], ["Casa Exemplo", "false"]]);
    // A tap on an option opens it like any stop; only its circle chooses it (P1).
    await run(`[...document.querySelectorAll('.opts > .stop')].find(o => o.querySelector(".tt").textContent.includes("Casa Exemplo")).querySelector(".tt .tap").click();`);
    await until("opened like a stop", `[...document.querySelectorAll('.opts > .stop.open')].some(o => o.textContent.includes("Casa Exemplo") && o.querySelector(".xpand"))`);
    assert.deepEqual(lunchOf(await tripNow()).filter(s => s.chosen).map(s => s.title), ["Lunch in Alfama"], "opening it chose nothing");
    const casa = lunchOf(trip).find(s => s.title === "Casa Exemplo").id;
    // Its circle shows it in the day (G3): opened, "Choose" on it, the chosen one checked;
    // the day's numbers follow it; nothing saved, nothing sent.
    await run(`document.querySelector('[data-choose="${casa}"]').click();`);
    await until("looked at", `document.querySelector('[data-look-choose="${casa}"]')`);
    // The option in the day has the stop's number; the others an empty circle (P1).
    assert.deepEqual(await run(`return [...document.querySelectorAll('.opts [data-choose]')].map(r => [r.classList.contains("nb"), /^\\d+$/.test(r.textContent)]);`), [[false, false], [true, true]]);
    assert.deepEqual(await run(`return [...document.querySelectorAll('.opts > .stop')].map(o => [o.querySelector(".tt").textContent + [...o.querySelectorAll(".when .gtag")].map(m => m.textContent).join(""), o.querySelector('[role="radio"]').getAttribute("aria-checked")]);`),
      [["Lunch in AlfamaChosen", "false"], ["Casa Exemplo", "true"]], "the group's own marked on its time's line");
    assert.ok(await run(`return document.querySelector('[data-look-choose="${casa}"]').closest(".stop").classList.contains("open");`), "its description open");
    await new Promise(r => setTimeout(r, 400));
    assert.deepEqual(lunchOf(await tripNow()).filter(s => s.chosen).map(s => s.title), ["Lunch in Alfama"], "looking chose nothing");
    // Two quick looks: the last one shown, still nothing saved; the chosen one again: no look.
    await run(`document.querySelector('[data-choose="${lunch}"]').click(); document.querySelector('[data-choose="${casa}"]').click();`);
    assert.equal(await run(`return document.querySelector('[data-choose="${casa}"]').getAttribute("aria-checked");`), "true");
    await run(`document.querySelector('[data-look-choose="${casa}"]').click();`);
    await until("chosen", `/^Lunch: Casa Exemplo chosen/.test(document.getElementById("toast").textContent)`);
    trip = await tripNow();
    assert.deepEqual(lunchOf(trip).filter(s => s.chosen).map(s => s.title), ["Casa Exemplo"]);
    assert.equal(await run(`return document.querySelectorAll("[data-look-choose]").length;`), 0, "chosen: the look ends");
    // The first again: looked at, chosen; then closed, the chosen one can be ticked.
    await until("still open", `document.querySelector('[role="radio"][data-choose="${lunch}"]')`);
    await run(`document.querySelector('[role="radio"][data-choose="${lunch}"]').click();`);
    await until("looked at", `document.querySelector('[data-look-choose="${lunch}"]')`);
    await run(`document.querySelector('[data-look-choose="${lunch}"]').click();`);
    await until("chosen again", `/Lunch: Lunch in Alfama chosen/.test(document.getElementById("toast").textContent)`);
    // Another change saved meanwhile: said, gone in four seconds, and the Undo of before does not come back (W6).
    assert.deepEqual(await run(`const s = await import(new URL("js/screens/session.js", location.href)), x = document.getElementById("toast"), had = !!x.querySelector(".act");
      await s.applyEdit(tr => ({trip: {...tr, title: tr.title + "."}}), "daySaved"); const said = x.textContent;
      await new Promise(r => setTimeout(r, 4300)); const gone = x.hidden; await s.applyEdit(tr => ({trip: {...tr, title: tr.title.slice(0, -1)}}), "daySaved"); return [had, said, gone];`), [true, "Day saved", true]);
    trip = await tripNow();
    assert.deepEqual(lunchOf(trip).filter(s => s.chosen).map(s => s.title), ["Lunch in Alfama"]);
    await run(`document.querySelector(".gclose").click(); await new Promise(r => setTimeout(r, 100));`);
    await run(`document.querySelector('[data-tick="2027-05-14||${lunch}"]').click(); await new Promise(r => setTimeout(r, 100));`);
    assert.equal(await run(`return document.querySelector('[data-tick="2027-05-14||${lunch}"]').getAttribute("aria-pressed");`), "true", "and ticked");
    // Day 3 has two plans: the second looked at (G3), its stops not to tick, "Choose" at the
    // row's end; another day and back, the look is gone; looked at again and chosen.
    await run(`location.hash = "#day-3";`);
    await until("day 3", `document.querySelectorAll("[data-plan]").length === 2`);
    assert.equal(await run(`return document.querySelector(".plan-note");`), null, "the day goes with the first: nothing to say");
    await run(`document.querySelectorAll("[data-plan]")[1].click();`);
    await until("looked at", `document.querySelector(".plans [data-plan-choose]")`);
    assert.deepEqual(await run(`return [...document.querySelectorAll("[data-plan]")].map(b => [b.getAttribute("aria-pressed"), b.classList.contains("looked"), !!b.querySelector(".ck")]);`), [["false", false, true], ["true", true, false]]);
    assert.ok(await run(`return [...document.querySelectorAll(".stop [data-tick]")].every(b => b.disabled);`), "a plan looked at is not ticked");
    assert.equal((await run(`${A} return await __acts.menu(".stop");`)).ids.includes("skip"), false, "nor skipped");
    await run(`location.hash = "#day-2";`);
    await until("day 2", `document.querySelectorAll(".stop").length === 7`);
    await run(`location.hash = "#day-3";`);
    await until("day 3, the plan chosen", `document.querySelector('[data-plan][aria-pressed="true"]') === document.querySelectorAll("[data-plan]")[0] && !document.querySelector("[data-plan-choose]")`);
    assert.deepEqual((await tripNow()).days[2].plans.filter(p => p.chosen).map(p => p.id), trip.days[2].plans.filter(p => p.chosen).map(p => p.id), "looking chose nothing");
    await run(`document.querySelectorAll("[data-plan]")[1].click();`);
    await until("looked at", `document.querySelector(".plans [data-plan-choose]")`);
    await run(`document.querySelector("[data-plan-choose]").click();`);
    await until("plan chosen", `/The day goes with “Cascais/.test(document.getElementById("toast").textContent)`);
    trip = await tripNow();
    assert.deepEqual(trip.days[2].plans.filter(p => p.chosen).map(p => p.id), [trip.days[2].plans[1].id]);
    assert.equal(await run(`return document.querySelector(".plan-note");`), null);
  });

  await step("a stop copied: on another day, still to book there; beside one of that day's stops, at its time; in a plan of it, then looked at; the same day keeps the booking (CP1–CP4)", async () => {
    const at = (lat, lng) => ({lat, lng});
    const made = {format: "travel-in-my-pocket/2", id: "copy-check", title: "Copies", lang: "en", timezone: "Europe/Lisbon", days: [
      {date: "2027-06-01", city: "Lisboa", stops: [
        {time: "10:00", title: "Museu Exemplo", type: "museum", booking: "booked", cost: 18, closed: ["thu"], address: "Rua Exemplo 1, Lisboa", links: [{url: "https://museum.example/tickets"}], text: "The globes.", ...at(38.71, -9.13)},
        {time: "13:00", title: "Tasca Exemplo", type: "food", ...at(38.711, -9.131)}]},
      {date: "2027-06-02", city: "Lisboa", stops: [{time: "09:00", title: "Castelo Exemplo", type: "sight", ...at(38.712, -9.132)}, {time: "15:00", title: "Praia Exemplo", ...at(38.69, -9.2)}]},
      {date: "2027-06-03", city: "Sintra", plans: [{name: "Sunny", stops: [{time: "09:30", title: "Jardim Exemplo", ...at(38.78, -9.39)}]}, {name: "If it rains", stops: [{time: "evening", title: "Fado Exemplo", ...at(38.79, -9.38)}]}]}]};
    const kept = () => run(`return await new Promise(r => { const q = indexedDB.open("travel-in-my-pocket"); q.onsuccess = () => { const g = q.result.transaction("trips").objectStore("trips").get("copy-check"); g.onsuccess = () => { q.result.close(); r(g.result && g.result.trip); }; }; });`);
    const form = () => run(`const d = document.querySelector("dialog.sheet[open]"), v = s => d.querySelector(s); return {title: v("h2").textContent, go: v("[data-go]").textContent, warns: [...d.querySelectorAll("[data-warns] p:not(.h)")].map(p => p.textContent), time: v('[data-part][aria-pressed="true"]') ? v('[data-part][aria-pressed="true"]').dataset.part : v("#stop-time").value,
      booking: v('[data-v="booking"]').textContent, beside: v("[data-beside-field]").hidden ? null : [...d.querySelectorAll("#stop-beside option")].map(o => o.textContent)};`);
    const copy = async title => {
      await run(`const b = [...document.querySelectorAll(".stop .tap")].find(x => x.textContent === ${JSON.stringify(title)}); if(b.getAttribute("aria-expanded") !== "true"){ b.click(); await new Promise(r => setTimeout(r, 300)); } [...document.querySelectorAll(".stop")].find(x => x.querySelector(".tt").textContent === ${JSON.stringify(title)}).querySelector("[data-stop-more]").click(); await new Promise(r => setTimeout(r, 150)); document.querySelector('.smenu [data-id="copy"]').click();`);
      await until("the form", `document.querySelector("dialog.sheet[open] [data-beside-field]")`);
    };
    const save = async (day, title) => { await run(`document.querySelector("dialog.sheet[open] form").requestSubmit();`); await until("there", `location.hash === "#day-${day}" && !document.querySelector("dialog[open]") && [...document.querySelectorAll("ol.stops")].some(o => o.textContent.includes(${JSON.stringify(title)}))`); };
    await run(`const dt = new DataTransfer(); dt.items.add(new File([${JSON.stringify(JSON.stringify(made))}], "copies.json")); const f = document.getElementById("file"); f.files = dt.files; f.dispatchEvent(new Event("change"));`);
    await until("the trip", `/Copies/.test(document.title)`);
    await run(`location.hash = "#day-1";`);
    await until("day 1", `document.querySelectorAll(".stop").length === 2`);
    const first = (await kept()).days[0].stops[0];

    // On its own, on the next day: what was booked is still to book there, and it is said.
    await copy("Museu Exemplo");
    assert.deepEqual(await form(), {title: "Copy stop", go: "Copy to Wed 2", warns: ["The booking is for its own day: here it is still to make."], time: "10:00", booking: "Required", beside: ["09:00 · Castelo Exemplo", "15:00 · Praia Exemplo"]});
    // The day it comes from keeps the booking; a day with plans asks which.
    await run(`document.querySelector('[data-day-chip="0"]').click();`);
    assert.deepEqual([(await form()).booking, (await form()).go, (await form()).warns], ["Done", "Copy to Tue 1", ["Museu Exemplo is already there at 10:00."]]);
    await run(`document.querySelector('[data-day-chip="1"]').click();`);
    await save(2, "Museu Exemplo");
    assert.match(await run(`return document.getElementById("toast").textContent;`), /^Copied to Wed 2$/);
    let t = await kept();
    const {id, booking, ...same} = first, there = t.days[1].stops.find(s => s.title === "Museu Exemplo");
    assert.deepEqual(t.days[1].stops.map(s => s.title), ["Castelo Exemplo", "Museu Exemplo", "Praia Exemplo"], "in time order");
    assert.deepEqual([there.id !== id, there.booking, Object.keys(same).every(k => JSON.stringify(there[k]) === JSON.stringify(same[k]))], [true, "required", true]);
    assert.deepEqual(t.days[0].stops[0], first, "the one copied is as it was");

    // Beside one of that day's stops: at its time, the day still going where it went.
    await run(`location.hash = "#day-1";`); await until("day 1", `document.querySelectorAll(".stop").length === 2`);
    await copy("Tasca Exemplo");
    await run(`document.querySelector('[data-beside="alt"]').click(); const s = document.getElementById("stop-beside"); s.value = [...s.options].find(o => /Praia/.test(o.textContent)).value; s.dispatchEvent(new Event("change", {bubbles: true}));`);
    assert.deepEqual([(await form()).time, (await form()).warns], ["15:00", []]);
    await save(2, "Tasca Exemplo");
    t = await kept();
    assert.deepEqual(t.days[1].stops.filter(s => s.choice).map(s => [s.title, s.time, s.choice, !!s.chosen]).sort(), [["Praia Exemplo", "15:00", "Alternatives", true], ["Tasca Exemplo", "15:00", "Alternatives", false]]);

    // In the plan the day does not go with: beside a stop with a part of the day; then that plan is looked at.
    await run(`location.hash = "#day-1";`); await until("day 1", `document.querySelectorAll(".stop").length === 2`);
    await copy("Tasca Exemplo");
    await run(`document.querySelector('[data-day-chip="2"]').click(); const p = document.getElementById("stop-plan"); p.selectedIndex = 1; p.dispatchEvent(new Event("change", {bubbles: true})); document.querySelector('[data-beside="alt"]').click();`);
    assert.deepEqual([(await form()).beside, (await form()).time], [["Evening · Fado Exemplo"], "evening"]);
    await save(3, "Tasca Exemplo");
    assert.deepEqual(await run(`return [...document.querySelectorAll("[data-plan]")].map(b => [b.textContent, b.getAttribute("aria-pressed")]);`), [["Sunny", "false"], ["If it rains", "true"]], "looked at, not chosen");
    t = await kept();
    assert.deepEqual([t.days[2].plans.map(p => p.stops.length), t.days[2].plans.some(p => p.chosen)], [[1, 2], false]);
  });

  await step("an alternative day by hand: from the day's menu, a copy looked at and not chosen, ticks kept; from another day; from nothing, its first stop asked; two names never the same; taken away in the day's form (PA1–PA4)", async () => {
    const at = (lat, lng) => ({lat, lng});
    const made = {format: "travel-in-my-pocket/2", id: "plan-check", title: "Plans by hand", lang: "en", timezone: "Europe/Lisbon", days: [
      {date: "2027-07-01", city: "Lisboa", stops: [{time: "10:00", title: "Museu Exemplo", booking: "booked", ...at(38.71, -9.13)}, {time: "13:00", title: "Tasca Exemplo", type: "food", ...at(38.711, -9.131)}]},
      {date: "2027-07-02", city: "Sintra", title: "Gardens", stops: [{time: "09:00", title: "Jardim Exemplo", booking: "booked", ...at(38.78, -9.39)}]}]};
    const kept = () => run(`return await new Promise(r => { const q = indexedDB.open("travel-in-my-pocket"); q.onsuccess = () => { const g = q.result.transaction("trips").objectStore("trips").get("plan-check"); g.onsuccess = () => { q.result.close(); r(g.result && g.result.trip); }; }; });`);
    const plans = () => run(`return [...document.querySelectorAll("[data-plan]")].map(b => b.textContent + (b.querySelector(".ck") ? " ✓" : "") + (b.classList.contains("looked") ? " looked" : ""));`);
    const sheet = async from => {
      if(from === "menu") await run(`document.querySelector("[data-day-more]").click(); await new Promise(r => setTimeout(r, 150)); document.querySelector('.smenu [data-id="add-plan"]').click();`);
      else await run(`document.querySelector("[data-add-plan]").click();`);
      await until("the sheet", `document.querySelector("dialog.sheet[open] #plan-name")`);
    };
    const send = () => run(`document.querySelector("dialog.sheet[open] form").requestSubmit(); await new Promise(r => setTimeout(r, 400));`);
    await run(`const dt = new DataTransfer(); dt.items.add(new File([${JSON.stringify(JSON.stringify(made))}], "plans.json")); const f = document.getElementById("file"); f.files = dt.files; f.dispatchEvent(new Event("change"));`);
    await until("the trip", `/Plans by hand/.test(document.title)`);
    await run(`location.hash = "#day-1";`);
    await until("day 1", `document.querySelectorAll(".stop").length === 2`);
    const was = (await kept()).days[0].stops;
    await run(`document.querySelector("[data-tick]").click(); await new Promise(r => setTimeout(r, 200));`);

    // A copy of the day: two names, the day as it is now and the new one; looked at, not chosen.
    await sheet("menu");
    assert.deepEqual(await run(`return [document.querySelector("dialog.sheet[open] h2").textContent, document.getElementById("plan-name").value, document.getElementById("plan-first").value, [...document.querySelectorAll(".found-row b, .found-row small")].map(x => x.textContent), document.getElementById("plan-other").hidden];`),
      ["An alternative for Thu 1", "If it rains", "As planned", ["A copy of this day", "Its 2 stops, to change or take away", "Another day's stops", "Copied here; that day stays as it is", "Nothing", "You add its first stop next"], true]);
    await run(`document.getElementById("plan-name").value = "as planned";`); await send();
    assert.match(await run(`return document.querySelector("dialog.sheet[open] [data-error]").textContent;`), /already has “as planned”/);
    await run(`document.querySelector('[data-plan-ready="If it rains"]').click();`); await send();
    await until("made", `document.querySelectorAll("[data-plan]").length === 2`);
    assert.deepEqual(await plans(), ["As planned ✓", "If it rains looked"]);
    assert.match(await run(`return document.getElementById("toast").textContent;`), /^“If it rains” added: the day goes with “As planned” until you choose it$/);
    let d = (await kept()).days[0];
    assert.deepEqual([d.plans[0].stops, d.plans[1].stops.map(s => [s.title, s.time, s.booking || ""]), d.plans.some(p => p.chosen)], [was, [["Museu Exemplo", "10:00", "booked"], ["Tasca Exemplo", "13:00", ""]], false], "the first is the day as it was; the copy the same day, still booked");
    assert.equal(new Set(d.plans.flatMap(p => p.stops).map(s => s.id)).size, 4);
    await run(`document.querySelector("[data-plan]").click();`);
    await until("the first again", `!document.querySelector("[data-plan].looked")`);
    assert.deepEqual(await run(`return [...document.querySelectorAll("[data-tick]")].map(b => b.getAttribute("aria-pressed"));`), ["true", "false"], "its ticks stay");

    // From another day's stops: what was booked there is still to book here.
    await sheet("plus");
    assert.deepEqual(await run(`return [document.getElementById("plan-name").value, !!document.getElementById("plan-first"), document.querySelector(".found-row b").textContent];`), ["An easy day", false, "A copy of “As planned”"]);
    await run(`document.querySelector('[name="plan-from"][value="other"]').click();`);
    assert.deepEqual(await run(`const s = document.getElementById("plan-other"); return [s.hidden, [...s.options].map(o => o.textContent)];`), [false, ["Fri 2 · Gardens"]]);
    await send();
    await until("three", `document.querySelectorAll("[data-plan]").length === 3`);
    d = (await kept()).days;
    assert.deepEqual([d[0].plans[2].stops.map(s => [s.title, s.booking]), d[1].stops.map(s => s.booking)], [[["Jardim Exemplo", "required"]], ["booked"]]);

    // From nothing: cancelled at its first stop, nothing is made; written, the plan is made with it.
    for(const write of [false, true]){
      await sheet("plus");
      await run(`document.querySelector('[name="plan-from"][value="none"]').click();`);
      assert.equal(await run(`return document.querySelector("dialog.sheet[open] [data-go]").textContent;`), "Go on: its first stop");
      await send();
      await until("its first stop", `document.querySelector("dialog.sheet[open] #stop-title")`);
      assert.deepEqual(await run(`return [document.querySelector("dialog.sheet[open] [data-go]").textContent, document.querySelector("dialog.sheet[open] [data-day-chip]").getClientRects().length, document.querySelector("dialog.sheet[open] [data-warns]").hidden];`), ["Add to “With energy”", 0, true]);
      if(!write){ await run(`document.querySelector("dialog.sheet[open] [data-close]").click(); await new Promise(r => setTimeout(r, 200));`); assert.equal((await kept()).days[0].plans.length, 3, "cancelled: no plan"); continue; }
      await run(`document.getElementById("stop-title").value = "Aquário Exemplo";`); await send();
      await until("four", `document.querySelectorAll("[data-plan]").length === 4`);
    }
    assert.deepEqual([(await plans()).at(-1), await run(`return [...document.querySelectorAll(".stop .tt")].map(x => x.textContent);`)], ["With energy looked", ["Aquário Exemplo"]]);

    // Taken away in the day's form, asked first; one left, a plain day again with its ticks.
    await run(`document.querySelector("[data-day-more]").click(); await new Promise(r => setTimeout(r, 150)); document.querySelector('.smenu [data-id="edit-day"]').click(); await new Promise(r => setTimeout(r, 200)); document.querySelector('[aria-controls="row-plans"]').click(); await new Promise(r => setTimeout(r, 200));`);
    for(let i = 0; i < 3; i++){
      await run(`document.querySelectorAll("[data-plan-remove]")[1].click(); await new Promise(r => setTimeout(r, 100));`);
      if(!i) assert.deepEqual(await run(`return [document.querySelector("dialog.ask[open] h2").textContent, document.querySelector("dialog.ask[open] p").textContent];`), ["Delete “If it rains”?", "It goes with 2 stops, once you save the day. The history keeps it."]);
      await run(`document.querySelector('dialog.ask[open] [data-answer="yes"]').click(); await new Promise(r => setTimeout(r, 100));`);
    }
    assert.deepEqual(await run(`return [document.querySelectorAll("[data-plan-row]").length, document.querySelector("[data-plan-remove]").hidden, document.querySelector("[data-plan-last]").hidden];`), [1, true, false]);
    assert.equal((await kept()).days[0].plans.length, 4, "nothing goes before Save");
    await send();
    await until("a plain day", `!document.querySelector(".plans") && document.querySelectorAll(".stop").length === 2`);
    d = (await kept()).days[0];
    assert.deepEqual([d.plans, d.stops], [undefined, was]);
    assert.deepEqual(await run(`return [...document.querySelectorAll("[data-tick]")].map(b => b.getAttribute("aria-pressed"));`), ["true", "false"]);
  });

  await step("the map opened from a stop of a short day: the stop stays put, its description opened too, no card stretched; shut, all as before (M3)", async () => {
    const at = (lat, lng) => ({lat, lng});
    const made = {format: "travel-in-my-pocket/2", id: "short-day", title: "A short day", lang: "en", timezone: "Europe/Lisbon", days: [{date: "2027-08-01", city: "Lisboa", title: "Museums", stops: [
      {time: "10:00", title: "Museu Exemplo", text: "The globes are on the first floor.", ...at(38.7101, -9.1375)}, {time: "13:00", title: "Tasca Exemplo", type: "food", ...at(38.7089, -9.1362)}, {time: "16:00", title: "Praia Exemplo", ...at(38.7062, -9.1405)}]}]};
    await run(`const dt = new DataTransfer(); dt.items.add(new File([${JSON.stringify(JSON.stringify(made))}], "short.json")); const f = document.getElementById("file"); f.files = dt.files; f.dispatchEvent(new Event("change"));`);
    await until("the trip", `/A short day/.test(document.title)`);
    await run(`location.hash = "#day-1";`);
    await until("the day", `document.querySelectorAll(".stop").length === 3`);
    if(await run(`return document.querySelector("[data-map]").getAttribute("aria-pressed") === "true";`)) await run(`document.querySelector("[data-map]").click(); await new Promise(r => setTimeout(r, 900));`);
    await run(`scrollTo(0, 0); await new Promise(r => setTimeout(r, 600));`);
    const see = () => run(`const r = e => e.getBoundingClientRect(), s = [...document.querySelectorAll(".stops .stop")], m = document.querySelector(".mapstage"); return {tops: s.map(x => Math.round(r(x).top)), heights: s.map(x => Math.round(r(x).height)), map: m ? Math.round(r(m).bottom) : 0, picked: s.findIndex(x => x.classList.contains("picked")), row: Math.floor(r(document.querySelector(".dayrow")).top)};`);   // the bar is not of whole pixels: held under it, the row begins where the last whole one does
    const before = await see(), near = (a, b) => Math.abs(a - b) <= 1;
    for(const i of [1, 2, 0]){
      await run(`document.querySelector('.stops .nb[data-pin="${i}"]').click(); await new Promise(r => setTimeout(r, 900));`);
      const open = await see();
      assert.deepEqual([open.heights, open.picked, open.row], [before.heights, i, before.row], "as tall as they were");
      assert.ok(near(open.tops[i], Math.max(before.tops[i], open.map + 8 - 1)) || near(open.tops[i], Math.max(before.tops[i], open.map + 8)), `stop ${i + 1}: ${before.tops[i]} → ${open.tops[i]}, the map to ${open.map}`);
      for(const what of ["opened", "shut"]){
        await run(`document.querySelector(".stops .picked .tap").click(); await new Promise(r => setTimeout(r, 450));`);
        const now = await see();
        assert.ok(near(now.tops[i], open.tops[i]) && now.picked === i, `its description ${what}: ${open.tops[i]} → ${now.tops[i]}`);
      }
      await run(`document.querySelector("[data-map]").click(); await new Promise(r => setTimeout(r, 900));`);
      assert.deepEqual(await see(), before, "shut: as before");
    }
  });
}
