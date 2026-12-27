#!/usr/bin/env node
// Retakes the picture at the top of the README, from the example trip: three phones, a day, the
// map with a stop chosen, the time being set, on the brand's colours, a way sewn behind them.
//   node tools/screenshots.mjs
//
// Needs Chrome or Chromium on this computer (see tools/lib/browser.mjs) and a connection, for
// the map tiles. Only the example trip is ever loaded, so no private data can end up in it.

import { readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { ROOT } from "./lib/app-files.mjs";
import { withApp } from "./lib/browser.mjs";

const OUT = join(ROOT, "docs", "tascavia.webp"), W = 1600, H = 860;
const {teal, pocket, cream} = JSON.parse(readFileSync(join(ROOT, "design", "tokens.json"), "utf8")).brand;

// The picture: the phones cut by its lower edge, the one in the middle in front; its corners clear.
const picture = ([day, map, clock]) => {
  const phone = (png, x, y, k) => `<div class="phone" style="left:${x}px;top:${y}px;transform:scale(${k})"><img src="data:image/png;base64,${png.toString("base64")}"></div>`;
  const knot = (x, y) => `<circle cx="${x}" cy="${y}" r="11" fill="${cream.$value}"/><circle cx="${x}" cy="${y}" r="4.5" fill="${teal.$value}"/>`;
  return `<!doctype html><style>
    body{margin:0;width:${W}px;height:${H}px;background:transparent}
    .panel{position:relative;width:${W}px;height:${H}px;overflow:hidden;border-radius:36px;background:linear-gradient(160deg,${teal.$value},${pocket.$value})}
    svg{position:absolute;inset:0}
    .phone{position:absolute;width:375px;height:812px;border:9px solid #0a1413;border-radius:52px;overflow:hidden;background:#0a1413;box-shadow:0 40px 80px -20px rgba(0,0,0,.55),0 0 0 1px rgba(255,255,255,.08);transform-origin:50% 0}
    .phone img{display:block;width:375px;height:812px;border-radius:43px}
  </style><div class="panel">
    <svg viewBox="0 0 ${W} ${H}" fill="none"><path d="M-20 250C120 120 210 90 330 130S560 420 800 300S1180 40 1330 120S1500 330 1620 210" stroke="${cream.$value}" stroke-width="7" stroke-linecap="round" stroke-dasharray="26 20" opacity=".8"/>${knot(98, 163)}${knot(1518, 252)}</svg>
    ${phone(day, 200, 124, .9)}${phone(clock, 1007, 124, .9)}${phone(map, 603.5, 56, 1.04)}
  </div>`;
};

await withApp(async ({run, until, theme, capture, page}) => {
  // As it is seen: no message, no focus ring left by the clicks, the motions over.
  const shoot = async () => {
    await run(`await new Promise(r => setTimeout(r, 450)); document.getElementById("toast").hidden = true; if(document.activeElement) document.activeElement.blur(); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));`);
    return capture();
  };
  const shots = [];
  // A day: one stop done, one opened.
  await run(`document.querySelector('[data-act="demo"]').click();`);
  await until("the example trip", `document.querySelectorAll("[data-tick]").length > 1`);
  await run(`document.querySelectorAll("[data-tick]")[0].click(); await new Promise(r => setTimeout(r, 150)); document.querySelectorAll("[data-open]")[1].click(); scrollTo(0, 0);`);
  shots.push(await shoot());
  // Its map, opened from a stop's number.
  await run(`location.hash = "#day-2";`);
  await until("day 2", `document.querySelectorAll(".stop").length === 7`);
  await run(`for(const i of [0, 1]) document.querySelectorAll("[data-tick]")[i].click(); await new Promise(r => setTimeout(r, 200)); document.querySelector("[data-map]").click(); await new Promise(r => setTimeout(r, 700)); document.querySelector("[data-map]").dispatchEvent(new KeyboardEvent("keydown", {key: "ArrowDown", bubbles: true})); await new Promise(r => setTimeout(r, 700));`);
  await until("the map drawn", `document.querySelector(".live .canvas[data-ready]")`, 40000);
  await run(`document.querySelectorAll(".live .pin.station")[3].click(); await new Promise(r => setTimeout(r, 1500));`);   // the tiles fade in
  shots.push(await shoot());
  // The time of a new stop, in the dark theme.
  await theme("dark");
  await run(`document.querySelector("[data-map]").click(); await new Promise(r => setTimeout(r, 700)); location.hash = "#day-1"; await new Promise(r => setTimeout(r, 400)); document.querySelector("[data-add-stop]").click();`);
  await until("the form", `document.querySelector("dialog.sheet[open] #stop-time")`);
  await run(`document.getElementById("stop-title").value = "Pastelaria Exemplo"; const b = document.getElementById("stop-time"); b.value = "13:15"; b.dispatchEvent(new Event("change", {bubbles: true})); await new Promise(r => setTimeout(r, 300)); b.click();`);
  await until("the clock", `document.querySelector("dialog.clock[open]")`);
  shots.push(await shoot());

  await page("Page.navigate", {url: "about:blank"});
  await page("Emulation.setDeviceMetricsOverride", {width: W, height: H, deviceScaleFactor: 1.25, mobile: false});
  await page("Emulation.setDefaultBackgroundColorOverride", {color: {r: 0, g: 0, b: 0, a: 0}});
  const {frameTree} = await page("Page.getFrameTree");
  await page("Page.setDocumentContent", {frameId: frameTree.frame.id, html: picture(shots)});
  await run(`await Promise.all([...document.images].map(i => i.decode()));`);
  await mkdir(dirname(OUT), {recursive: true});
  await writeFile(OUT, Buffer.from((await page("Page.captureScreenshot", {format: "webp", quality: 88})).data, "base64"));
  console.log("Written: docs/tascavia.webp");
}).catch(e => { console.error(e.message); process.exit(1); });
