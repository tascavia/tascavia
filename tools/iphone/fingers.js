// What fingers do on a simulated iPhone: `npm run iphone -- tools/iphone/fingers.js`. A page's made-up touches neither scroll nor select nor zoom there,
// so these are the phone's own (tools/iphone/finger.m). It fails if the offline map does not do as design/README.md says (M13).
import { example, fingers, glide, say, shot, wait } from "/look.js";

const $ = s => document.querySelector(s), x = Math.round(innerWidth / 2), wrong = [];
const check = async (what, ok, seen) => { await say(`${ok ? "ok   " : "WRONG"} ${what}: ${seen}`); if(!ok) wrong.push(what); };
await example();

// The offline map: two taps, two fingers, one. The page itself neither moves nor zooms.
dispatchEvent(new Event("offline")); await wait(500); $("[data-map]").click(); await wait(1500);
const at = $(".mapbox").getBoundingClientRect(), y = Math.round(at.top + at.height / 2), pins = () => [...document.querySelectorAll(".sketchbox .badge")].map(b => b.getBoundingClientRect());
const wide = () => { const b = pins(); return Math.round(Math.hypot(b.at(-1).left - b[0].left, b.at(-1).top - b[0].top)); }, still = () => scrollY === 0 && visualViewport.scale === 1, whole = async () => { $(".sketch .mctl:not([hidden]) button")?.click(); await wait(800); };
const larger = async (what, ...steps) => { const was = wide(); await fingers(...steps); await wait(1200); const now = wide(); await check(what, now / was > 1.8 && still(), `the pins ${was} → ${now} px apart, the page at ${Math.round(scrollY)}, zoom ${visualViewport.scale}`); };
await larger("two taps", [0, "down", [x, y]], [50, "up"], [120, "down", [x, y]], [50, "up"]);
await shot("two-taps"); await whole();
await larger("two fingers", [0, "down", [x - 30, y], [x + 30, y]], ...glide([[x - 30, y], [x + 30, y]], [[x - 90, y], [x + 90, y]], 300), [0, "up"]);
const top = pins()[0].top;
await fingers([0, "down", [x, y]], ...glide([[x, y]], [[x, y - 60]], 200), [150, "up"]); await wait(900);
await check("one finger, 60 px up", Math.abs(pins()[0].top - top + 60) < 14 && still(), `the pins ${Math.round(pins()[0].top - top)} px, the page at ${Math.round(scrollY)}`);
await whole();

if(wrong.length) throw new Error(wrong.join("; "));
