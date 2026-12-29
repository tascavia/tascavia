#!/usr/bin/env node
// The app in WebKit, Safari's engine: the layout checks that Chrome does not catch
// (design/README.md, A11). No dependencies: WebDriver is plain HTTP.
//
// On a Mac, Safari through safaridriver (`sudo safaridriver --enable` once). On Linux,
// WebKitGTK's MiniBrowser through WebKitWebDriver (Debian, Ubuntu: webkit2gtk-driver;
// Arch: webkitgtk-6.0); without a screen, under xvfb-run. The CI runs it on Ubuntu.
//
//   node tools/webkit.mjs        # WEBKIT_DRIVER, WEBKIT_BROWSER to point at others
//
// Only the example trip is loaded, with a note and a description made very long on
// purpose: a text kept on one line must never make a page wider than the screen.

import { spawn } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./lib/app-files.mjs";
import { serve } from "./lib/browser.mjs";

const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 4444 + Math.floor(Math.random() * 1000);
const MAC = process.platform === "darwin";
const DRIVER = process.env.WEBKIT_DRIVER || (MAC ? "safaridriver" : "WebKitWebDriver");
const driver = spawn(DRIVER, MAC ? ["-p", String(PORT)] : [`--port=${PORT}`], {stdio: "inherit"});
driver.on("error", e => { console.error(`${DRIVER}: ${e.message}`); process.exit(1); });

// What to drive: Safari on a Mac; elsewhere WebKitGTK's own small browser.
function capabilities(){
  if(MAC) return {browserName: "safari"};
  const binary = process.env.WEBKIT_BROWSER || [
    "/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser", "/usr/lib/aarch64-linux-gnu/webkit2gtk-4.1/MiniBrowser",
    "/usr/lib/x86_64-linux-gnu/webkitgtk-6.0/MiniBrowser", "/usr/lib/webkitgtk-6.0/MiniBrowser", "/usr/lib/webkit2gtk-4.1/MiniBrowser",
    "/usr/libexec/webkit2gtk-4.1/MiniBrowser", "/usr/libexec/webkitgtk-6.0/MiniBrowser"
  ].find(p => existsSync(p));
  if(!binary) throw new Error("WebKitGTK's MiniBrowser not found: set WEBKIT_BROWSER");
  return {browserName: "MiniBrowser", "webkitgtk:browserOptions": {binary, args: ["--automation"]}};
}
const base = `http://127.0.0.1:${PORT}`;

async function wd(method, path, body){
  const r = await fetch(base + path, {method, headers: {"content-type": "application/json"}, body: body === undefined ? undefined : JSON.stringify(body)});
  const j = await r.json().catch(() => ({}));
  if(!r.ok) throw new Error(`${method} ${path}: ${JSON.stringify(j.value || j)}`);
  return j.value;
}

let server = null, sid = null, passed = 0;
const failures = [];
async function check(name, fn){
  try{ await fn(); passed++; console.log("  ✔ " + name); }
  catch(e){ failures.push(name); console.error("  ✖ " + name + "\n    " + e.message); }
}
const ok = (cond, msg) => { if(!cond) throw new Error(msg); };

try{
  for(let i = 0; ; i++){
    try{ await fetch(base + "/status"); break; }
    catch(e){ if(i > 75) throw new Error(`${DRIVER} did not start` + (MAC ? ": run `sudo safaridriver --enable` once" : "")); await sleep(200); }
  }
  // As the copy left at an old address: its card must fit too (MO1).
  server = await serve({moved: "https://tascavia.example"});
  const app = `http://127.0.0.1:${server.address().port}/`;
  sid = (await wd("POST", "/session", {capabilities: {alwaysMatch: capabilities()}})).sessionId;
  // As narrow as Safari lets a window be: the layout must hold at any width.
  await wd("POST", `/session/${sid}/window/rect`, {width: 390, height: 844}).catch(() => {});
  await wd("POST", `/session/${sid}/url`, {url: app});

  // A script in the page, awaited; what it returns comes back.
  const run = async script => {
    const v = await wd("POST", `/session/${sid}/execute/async`, {args: [], script:
      `const done = arguments[arguments.length - 1]; (async () => { ${script} })().then(v => done({v}), e => done({error: String(e && e.stack || e)}));`});
    if(v && v.error) throw new Error("in the page: " + v.error);
    return v ? v.v : undefined;
  };
  const until = async (what, cond, ms = 20000) => {
    const end = Date.now() + ms;
    while(Date.now() < end){ try{ if(await run(`return !!(${cond});`)) return; }catch(e){} await sleep(150); }
    throw new Error("timed out waiting for: " + what);
  };

  // The example trip, with a very long note and description on its first day.
  const trip = JSON.parse(readFileSync(join(ROOT, "examples", "demo-trip.json"), "utf8"));
  delete trip.version; delete trip.private;
  Object.assign(trip, {id: "webkit-check", title: "A trip with a rather long title to see how the bar holds it"});
  const long = "Before the controls: the QR code of the arrival form ready on the phone, the passport open at the right page, the address of the first night written down " .repeat(3);
  // Every stop with a position, so the long note is what the day's line shows closed.
  for(const d of trip.days) for(const st of d.plans ? d.plans.flatMap(p => p.stops) : d.stops) if(st.lat === undefined){ st.lat = 38.7139; st.lng = -9.1334; }
  trip.days[0].notes = [long];
  const s0 = (trip.days[0].stops || trip.days[0].plans[0].stops)[0];
  s0.text = long;
  s0.title = "A stop with a name long enough to need two lines on a phone held upright";
  // Alternatives with long names: the closed group's line of the others never wider than the screen.
  (trip.days[0].stops || trip.days[0].plans[0].stops).push(
    {title: "Lunch at the restaurant with the longest name of the whole old town", choice: "Lunch", chosen: true, lat: 38.711, lng: -9.136},
    {title: "Lunch at the market hall by the river, upstairs, with the view on the bridge", choice: "Lunch", lat: 38.707, lng: -9.146},
    {title: "Lunch in the garden of the museum of the azulejos, if the weather holds", choice: "Lunch", lat: 38.724, lng: -9.113});
  // The gallery first: the small menu in Safari's engine (SM1–SM6).
  await wd("POST", `/session/${sid}/url`, {url: app + "tools/gallery/"});
  await until("the gallery", `window.gallery`);
  await check("the small menu in Safari's engine: inside the screen, at most 232 px, above near the bottom, its name in two lines at most, Escape closes it (SM1–SM6)", async () => {
    for(const name of ["long", "italian", "bottom"]){
      const o = await run(`gallery.menu("${name}"); await new Promise(r => setTimeout(r, 300));
        const m = document.querySelector(".smenu"), a = document.querySelector('[data-demo="${name}"]'), r = m.getBoundingClientRect(), ar = a.getBoundingClientRect(), cur = m.querySelector(".cur");
        const lh = parseFloat(getComputedStyle(cur).lineHeight);
        const v = {w: m.offsetWidth, inside: r.left >= 8 && r.right <= innerWidth - 8 && r.top >= 8 && r.bottom <= innerHeight - 8, side: ${name === "bottom"} ? r.bottom <= ar.top : r.top >= ar.bottom,
          lines: Math.round((cur.getBoundingClientRect().height - parseFloat(getComputedStyle(cur).paddingTop)) / lh)};
        document.dispatchEvent(new KeyboardEvent("keydown", {key: "Escape", bubbles: true})); await new Promise(r => setTimeout(r, 50));
        v.closed = !document.querySelector(".smenu"); return v;`);
      ok(o.w >= 160 && o.w <= 232 && o.inside && o.side && o.lines <= 2 && o.closed, `${name}: ${JSON.stringify(o)}`);
    }
    // The tap that closes it does only that: on what opened it, it does not open it again.
    const again = await run(`const el = document.querySelector('[data-demo="short"]'); gallery.menu("short"); await new Promise(r => setTimeout(r, 300));
      el.dispatchEvent(new PointerEvent("pointerdown", {bubbles: true})); el.dispatchEvent(new PointerEvent("pointerup", {bubbles: true})); el.click(); await new Promise(r => setTimeout(r, 100));
      const open = !!document.querySelector(".smenu"); document.dispatchEvent(new KeyboardEvent("keydown", {key: "Escape", bubbles: true})); return open;`);
    ok(again === false, "closed by a tap on what opened it, not opened again");
    // Cards and ticks in Safari's engine: one column of 24 px circles, ✓✓ inside its circle.
    const cards = await run(`const ts = [...document.querySelectorAll("#cards .tick")], r = e => e.getBoundingClientRect(), mid = e => Math.round((r(e).left + r(e).right) / 2);
      const two = document.querySelector("#cards .tick.two"), svg = two.querySelector("svg");
      return [[...new Set(ts.map(mid))].length, [...new Set(ts.map(e => Math.round(r(e).width) + "x" + Math.round(r(e).height)))].join(), r(svg).left >= r(two).left && r(svg).right <= r(two).right];`);
    ok(cards[0] === 1 && cards[1] === "24x24" && cards[2] === true, "the ticks in one column, 24 px, ✓✓ inside: " + JSON.stringify(cards));
  });
  await check("a time asked in Safari's engine: inside the screen, its wheels rest on a number, go round for ever, a number tapped comes to the middle (TI1–TI5)", async () => {
    const o = await run(`const wait = ms => new Promise(r => setTimeout(r, ms));
      gallery.clock("14:30"); await wait(400);
      const d = document.querySelector("dialog.clock"), r = d.getBoundingClientRect(), hh = d.querySelector('[data-wheel="hh"]'), now = () => d.querySelector("[data-yes]").textContent, rest = () => Math.round(hh.scrollTop) % 44;
      const v = {inside: r.left >= 8 && r.right <= innerWidth - 8 && r.bottom <= innerHeight - 8, all: d.scrollHeight <= d.clientHeight + 1, opens: now()};
      hh.scrollTop += 95; await wait(900); v.turned = now() + rest();
      hh.scrollTop += 44 * 24 * 2; await wait(900); v.round = now() + rest(); v.middle = Math.abs(hh.scrollTop / 44 - hh.children.length / 2) <= 24;
      { const b = hh.getBoundingClientRect(); hh.dispatchEvent(new MouseEvent("click", {bubbles: true, clientX: b.left + 20, clientY: b.top + b.height / 2 + 44})); } await wait(1200); v.tapped = now() + rest();
      d.querySelector("[data-yes]").click(); await wait(100); v.answer = gallery.picked.at(-1); return v;`);
    const want = {inside: true, all: true, opens: "Set 14:30", turned: "Set 16:300", round: "Set 16:300", middle: true, tapped: "Set 17:300", answer: "17:30"};
    ok(Object.keys(want).every(k => o[k] === want[k]), JSON.stringify(o));
  });
  await wd("POST", `/session/${sid}/url`, {url: app});

  // Pasted, as from a chat: WebKitGTK cannot be handed a file the way Chrome is.
  await until("the app", `document.querySelector('[data-act="demo"]')`);
  await check("draw (the UI framework) in Safari's engine: the same elements kept, a field typed in left alone, the focus and its caret kept when a field moves", async () => {
    const out = await run(`const {draw} = await import("./js/ui/draw.js"), box = document.createElement("div"); document.body.append(box);
      draw(box, '<p>one</p><input data-key="a" id="ka"><input data-key="b" id="kb" value="v">');
      const p = box.querySelector("p"), kb = box.querySelector("#kb"); kb.focus(); kb.value = "abcdef"; kb.setSelectionRange(2, 4);
      draw(box, '<p>two</p><input data-key="b" id="kb" value="w"><input data-key="a" id="ka">');
      const r = {same: box.querySelector("p") === p, text: p.textContent, first: box.querySelector("input") === kb, focus: document.activeElement === kb, value: kb.value, caret: [kb.selectionStart, kb.selectionEnd]};
      box.remove(); return r;`);
    ok(out.same && out.text === "two" && out.first, `the elements: ${JSON.stringify(out)}`);
    ok(out.focus && out.value === "abcdef" && out.caret[0] === 2 && out.caret[1] === 4, `the focus, what was typed, the caret: ${JSON.stringify(out)}`);
  });

  await check("welcome: the headline on one line, in English and in Italian (WL1)", async () => {
    for(const lang of ["en", "it"]){
      const fits = await run(`const {setLang, t} = await import(new URL("js/context/i18n.js", location.href)); setLang(${JSON.stringify(lang)});
        const h = document.querySelector(".welcome .say h1"); h.textContent = t("welcomeHead"); window.dispatchEvent(new Event("resize")); await new Promise(r => setTimeout(r, 100));
        return [h.scrollWidth, h.clientWidth];`);
      ok(fits[0] <= fits[1], `${lang}: the headline is ${fits[0]}px in ${fits[1]}`);
    }
    await run(`const {setLang} = await import(new URL("js/context/i18n.js", location.href)); setLang("en");`);
  });
  await run(`document.querySelector('[data-act="demo"]').click();`);
  await until("the example trip", `document.querySelector(".stop")`);
  await run(`location.hash = "#trips";`);
  await until("Paste", `document.querySelector('[data-act="paste-any"]')`);
  await run(`document.querySelector('[data-act="paste-any"]').click();`);
  await until("the paste form", `document.querySelector("#paste-text")`);
  await run(`document.querySelector("#paste-text").value = ${JSON.stringify(JSON.stringify(trip))}; document.querySelector("#paste-text").closest("form").requestSubmit();`);
  await until("the trip", `document.title.includes("rather long title")`);

  console.log("  window: " + await run(`return innerWidth + "×" + innerHeight;`));
  const pages = ["#day-1", "#day-2", "#info", "#trips", "#me"];
  const heights = [];
  for(const h of pages){
    await check(`${h}: nothing wider than the screen`, async () => {
      // While the page comes from its side (TM8) the page never gets wider; at rest, nothing is.
      const during = await run(`location.hash = "${h}"; await new Promise(r => requestAnimationFrame(r)); return document.documentElement.scrollWidth;`);
      ok(during <= await run(`return innerWidth + 1;`), `${h}: the page ${during} wide while it slides`);
      await run(`await Promise.all(document.getAnimations().map(a => a.finished.catch(() => {}))); await new Promise(r => setTimeout(r, 100));`);
      const out = await run(`const w = innerWidth, bad = [];
        if(document.documentElement.scrollWidth > w + 1) bad.push("page " + document.documentElement.scrollWidth + " > " + w);
        for(const el of document.querySelectorAll("#app > *, .stop, .group, .dayline, .strip")) if(el.getBoundingClientRect().right > w + 1) bad.push((el.className || el.tagName) + " ends at " + Math.round(el.getBoundingClientRect().right));
        return bad;`);
      ok(!out.length, out.join("; "));
      heights.push(await run(`return document.querySelector(".strip").offsetHeight;`));
    });
  }
  await check("the bar keeps one size on every page", async () => ok(new Set(heights).size === 1, "heights: " + heights.join(", ")));

  // The map to a size (TM3, TM10): the day's row tapped to open or close it, its arrows between.
  const mapTo = n => `for(let k = 0; k < 5; k++){ const g = document.querySelector("[data-map]"); if(!g || +g.dataset.size === ${n}) break; if(${n} === 0 || +g.dataset.size === 0) g.click(); else g.dispatchEvent(new KeyboardEvent("keydown", {key: +g.dataset.size < ${n} ? "ArrowDown" : "ArrowUp", bubbles: true})); await new Promise(r => setTimeout(r, 400)); }`;
  await check("the day's row right under the bar and the map right under it, still, while the list scrolls", async () => {
    await run(`location.hash = "#day-2"; await new Promise(r => setTimeout(r, 300)); ${mapTo(2)} await new Promise(r => setTimeout(r, 300));`);
    for(const y of [0, 10, 300]){
      const gap = await run(`window.scrollTo(0, ${y}); await new Promise(r => setTimeout(r, 200)); const row = document.querySelector(".dayrow").getBoundingClientRect(); return Math.abs(row.top - document.querySelector(".strip").getBoundingClientRect().bottom) + Math.abs(document.querySelector(".mapstage").getBoundingClientRect().top - row.bottom);`);
      ok(gap < 1.5, `at ${y}: ${gap}px between the bar, the row and the map`);
    }
    await run(`window.scrollTo(0, 0); ${mapTo(0)}`);
  });

  // Until the drawer is still: no longer moving, no motion running, two frames drawn (a
  // fixed wait was short on a busy runner, and the line was read mid-motion).
  const STILL = `await new Promise(r => setTimeout(r, 100)); for(let i = 0; i < 60 && (document.querySelector(".mapstage.moving") || document.getAnimations().some(a => a.playState === "running")); i++) await new Promise(r => setTimeout(r, 50));
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));`;
  await check("a larger or smaller map, dragged or not, and opened or closed, keep the stop read first at its line", async () => {
    await run(`location.hash = "#day-2"; await new Promise(r => setTimeout(r, 300)); ${mapTo(2)} await new Promise(r => setTimeout(r, 300));
      document.head.insertAdjacentHTML("beforeend", '<style id="room">.stops{padding-bottom:150vh}</style>');
      const li = document.querySelectorAll(".stops > .stop")[1], m = document.querySelector(".mapstage").getBoundingClientRect().bottom;
      window.scrollBy(0, li.getBoundingClientRect().top - m + 10); await new Promise(r => setTimeout(r, 200));`);
    const read = `const st = document.querySelector(".mapstage:not(.sketch)"), m = (st || document.querySelector(".dayrow")).getBoundingClientRect().bottom, li = [...document.querySelectorAll(".stops > :is(.stop, .group)")].find(l => l.getBoundingClientRect().bottom > m + 1); return li && [li.querySelector(".tt").textContent, Math.round(li.getBoundingClientRect().top - m)];`;
    const before = await run(read);
    for(const size of ["larger", "smaller"]){
      await run(`document.querySelector("[data-map]").dispatchEvent(new KeyboardEvent("keydown", {key: "${size === "larger" ? "ArrowDown" : "ArrowUp"}", bubbles: true})); ${STILL}`);
      const after = await run(read);
      ok(after[0] === before[0] && Math.abs(after[1] - before[1]) <= 1, `${size}: ${before.join(" ")} → ${after.join(" ")}`);
    }
    // Dragged by its lip (TM11), down then up: the same stop at the same line.
    for(const dy of [160, -160]){
      await run(`const l = document.querySelector("[data-lip]"), r = l.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + 8;
        const ev = (type, yy) => l.dispatchEvent(new PointerEvent(type, {bubbles: true, pointerId: 7, isPrimary: true, clientX: x, clientY: yy}));
        ev("pointerdown", y); for(let k = 1; k <= 6; k++){ ev("pointermove", y + ${dy} * k / 6); await new Promise(r => requestAnimationFrame(r)); } ev("pointerup", y + ${dy}); ${STILL}`);
      const after = await run(read);
      ok(after[0] === before[0] && Math.abs(after[1] - before[1]) <= 1, `dragged ${dy}: ${before.join(" ")} → ${after.join(" ")}`);
    }
    for(const view of ["list", "map"]){
      await run(`${view === "list" ? `${mapTo(0)}` : `${mapTo(2)}`} ${STILL}`);
      const after = await run(read);
      ok(after[0] === before[0] && Math.abs(after[1] - before[1]) <= 1, `${view}: ${before.join(" ")} → ${after.join(" ")}`);
    }
    await run(`window.scrollTo(0, 0); document.getElementById("room").remove(); ${mapTo(0)}`);
  });

  await check("a sheet: open on the first frame, as wide as the screen at most, tall when its content comes from far", async () => {
    await run(`location.hash = "#trips"; await new Promise(r => setTimeout(r, 300));`);
    // A frame of this machine first: without a GPU (Xvfb) an empty one can take 300 ms.
    const empty = await run(`const t0 = performance.now(); document.body.dataset.f = Date.now(); await new Promise(r => requestAnimationFrame(r)); return Math.round(performance.now() - t0);`);
    // Three tries, the quickest kept: a busy runner's frame now and then is not the app's.
    let out = null;
    for(let i = 0; i < 3 && !(out && out.ms <= empty + 100); i++){
      if(i) await run(`document.querySelectorAll("dialog[open]").forEach(d => d.close()); await new Promise(r => setTimeout(r, 300));`);
      await run(`document.querySelector('[data-act="trip-menu"]').click();`);
      const o = await run(`const t0 = performance.now(); document.querySelector('dialog.tripmenu[open] [data-act="history"]').click(); await new Promise(r => requestAnimationFrame(r));
        const d = document.querySelector("dialog.sheet[open]"); if(!d) return null; const r = d.getBoundingClientRect();
        return {ms: Math.round(performance.now() - t0), right: Math.round(r.right), h: Math.round(r.height), tall: Math.round(Math.min(innerHeight * .92, innerHeight))};`);
      ok(o, "no sheet on the first frame");
      if(!out || o.ms < out.ms) out = o;
    }
    ok(out.ms <= empty + 100, `open in ${out.ms} ms, at most 100 more than an empty frame (${empty} ms)`);
    ok(out.right <= await run(`return innerWidth;`) + 1, `it ends at ${out.right}`);
    ok(Math.abs(out.h - out.tall) <= 2, `${out.h}px tall, ${out.tall} expected`);
    await run(`document.querySelector("dialog.sheet.history[open] [data-close]").click();`);
    // Dismissed, back to the trip's sheet it came from (SH7); closed, nothing left.
    ok(await run(`return !document.querySelector("dialog.history") && !!document.querySelector("dialog.tripmenu[open]");`), "closed: the trip's sheet back, the history gone");
    await run(`document.querySelector("dialog.tripmenu[open] [data-close]").click();`);
    ok(await run(`return !document.querySelector("dialog.sheet");`), "closed, it is still on the page");
  });

  await check("a stop's, a day's and an expense's form: the buttons at the bottom of the sheet, as wide as the screen at most (ST4, DY4, EX4)", async () => {
    const open = {
      stop: `location.hash = "#day-2"; await new Promise(r => setTimeout(r, 300)); document.querySelector("[data-add-stop]").click();`,
      day: `location.hash = "#day-2"; await new Promise(r => setTimeout(r, 300)); const m = document.querySelector("[data-day-more]"); m.click(); await new Promise(r => setTimeout(r, 120)); document.querySelector('.smenu [data-id="edit-day"]').click();`,
      expense: `location.hash = "#info"; await new Promise(r => setTimeout(r, 300)); const c = document.querySelector("[data-costs]"); if(!c.open) c.querySelector("summary").click(); await new Promise(r => setTimeout(r, 300)); document.querySelector("[data-expense-add]").click();`
    };
    for(const [form, js] of Object.entries(open)){
      await run(`${js} await new Promise(r => setTimeout(r, 400));`);
      const out = await run(`const d = document.querySelector("dialog.sheet[open]"), bar = d && d.querySelector(".sheet-actions.fixed"); if(!bar) return null;
        const db = d.getBoundingClientRect(), bb = bar.getBoundingClientRect();
        return {gap: Math.round(db.bottom - bb.bottom), wide: Math.round(Math.max(db.right, ...[...d.querySelectorAll(".daychips, .srows, .field, .seg")].map(e => e.getBoundingClientRect().right))), w: innerWidth, text: getComputedStyle(d.querySelector("input[type=text], textarea")).fontSize};`);
      ok(out, `no ${form} form`);
      ok(Math.abs(out.gap) <= 2, `${form}: the buttons ${out.gap}px from the sheet's bottom`);
      ok(out.wide <= out.w + 1, `${form}: something ends at ${out.wide}, the screen is ${out.w}`);
      ok(parseFloat(out.text) >= 16, `${form}: the first field's text is ${out.text}: Safari zooms into less than 16`);
      await run(`document.querySelector("dialog.sheet[open] [data-close]").click(); await new Promise(r => setTimeout(r, 200));`);
    }
    await run(`location.hash = "#day-2"; await new Promise(r => setTimeout(r, 300));`);
  });

  await check("a sheet's row opened and closed: its buttons still at the bottom of the screen meanwhile, the sheet never shorter (TM6)", async () => {
    await run(`const m = document.querySelector("[data-day-more]"); m.click(); await new Promise(r => setTimeout(r, 120)); document.querySelector('.smenu [data-id="edit-day"]').click(); await new Promise(r => setTimeout(r, 400));`);
    for(const way of ["opened", "closed"]){
      // Halfway through the motion, held there. Closed, nothing moves: an open sheet never
      // gets shorter.
      const out = await run(`const d = document.querySelector("dialog.sheet[open]"), top = Math.round(d.getBoundingClientRect().top); d.querySelector('.dhead[aria-controls="row-stay"]').click();
        const all = d.getAnimations({subtree: true}); all.forEach(a => { a.pause(); a.currentTime = 70; });
        const r = {bar: Math.round(d.querySelector(".sheet-actions.fixed").getBoundingClientRect().bottom), h: innerHeight, moving: all.length, top: Math.round(d.getBoundingClientRect().top) - top};
        all.forEach(a => a.finish()); await new Promise(r => setTimeout(r, 100)); return r;`);
      if(way === "opened") ok(out.moving > 1, `${way}: the sheet did not move`);
      else ok(out.top === 0, `${way}: the sheet's top moved by ${out.top}`);
      ok(Math.abs(out.bar - out.h) <= 2, `${way}: the buttons end at ${out.bar}, the screen at ${out.h}`);
    }
    await run(`document.querySelector("dialog.sheet[open] [data-close]").click(); await new Promise(r => setTimeout(r, 200));`);
  });

  await check("a phone by code: the code on one line, the sheets as wide as the screen at most, the code's field not zoomed by Safari (LK1-LK5)", async () => {
    // Nothing wider than the screen, in the sheet or the page.
    const fits = async name => {
      const out = await run(`const d = [...document.querySelectorAll("dialog.sheet[open]")].pop(), r = d.getBoundingClientRect();
        return {right: Math.round(r.right), inner: d.scrollWidth - d.clientWidth, page: document.documentElement.scrollWidth - innerWidth};`);
      ok(out.right <= await run(`return innerWidth;`) + 1 && out.inner <= 1 && out.page <= 1, `${name}: ${JSON.stringify(out)}`);
      await run(`[...document.querySelectorAll("dialog.sheet[open]")].pop().close(); await new Promise(r => setTimeout(r, 100));`);
    };
    await run(`const m = await import("./js/screens/account.js"); m.openSignInHere({onLink(){}, onRetry(){}, onRecover(){}});`);
    await fits("no passkey here");
    // The service as it answers a new request: only for this sheet.
    await run(`window.realFetch = fetch; window.fetch = (u, o) => String(u).endsWith("/v1/auth/link") ? Promise.resolve(new Response(JSON.stringify({id: "l1", code: "WMWM-WMWM", secret: "s", expires: new Date(Date.now() + 6e5).toISOString()}), {headers: {"Content-Type": "application/json"}})) : realFetch(u, o);
      const m = await import("./js/screens/account.js"); m.openLinkPhone({onDone(){}});`);
    await until("the code", `document.querySelector("dialog.sheet[open] .lcode")`);
    const code = await run(`const c = document.querySelector("dialog.sheet[open] .lcode"), r = document.createRange(); r.selectNodeContents(c);
      return {over: c.scrollWidth - c.clientWidth, lines: new Set([...r.getClientRects()].map(x => Math.round(x.top))).size};`);
    ok(code.over <= 1 && code.lines === 1, `the code: ${JSON.stringify(code)}`);
    await run(`window.fetch = window.realFetch;`);
    await fits("the code");
    await run(`const m = await import("./js/screens/account.js"); m.openApprove({toast(){}});`);
    const size = await run(`return parseFloat(getComputedStyle(document.getElementById("approve-code")).fontSize);`);
    ok(size >= 16, `the code's field is ${size}px: Safari zooms into less than 16`);
    await fits("approve a phone");
  });

  await check("search: a field Safari does not zoom into, results fixed under the bar", async () => {
    await run(`document.getElementById("search-btn").click(); await new Promise(r => setTimeout(r, 300));`);
    const size = await run(`return parseFloat(getComputedStyle(document.getElementById("search-q")).fontSize);`);
    ok(size >= 16, `the field's text is ${size}px: Safari zooms into less than 16`);
    const box = `JSON.stringify(document.querySelector(".search-panel").getBoundingClientRect())`;
    const before = await run(`return ${box};`);
    const gap = await run(`return Math.abs(document.querySelector(".search-panel").getBoundingClientRect().top - document.querySelector(".strip").getBoundingClientRect().bottom);`);
    ok(gap < 1.5, `${gap}px between the bar and the results`);
    await run(`const q = document.getElementById("search-q"); q.value = "a"; q.dispatchEvent(new Event("input")); await new Promise(r => setTimeout(r, 200));`);
    ok(await run(`return document.querySelectorAll(".search-panel .res").length > 0;`), "no results for “a”");
    ok(await run(`return ${box};`) === before, "the panel moved or changed size as one typed");
    ok(await run(`return document.documentElement.scrollWidth <= innerWidth + 1;`), "wider than the screen while searching");
    await run(`document.getElementById("search-btn").click();`);
  });
}catch(e){
  failures.push("setup");
  console.error("  ✖ " + e.message);
}finally{
  if(sid) await wd("DELETE", `/session/${sid}`).catch(() => {});
  if(server) server.close();
  driver.kill();
}
console.log(failures.length ? `webkit: FAILED (${failures.length} of ${passed + failures.length})` : `webkit: OK (${passed} checks)`);
process.exit(failures.length ? 1 : 0);
