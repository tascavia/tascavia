// What fingers do on a simulated iPhone: `npm run iphone -- tools/iphone/fingers.js`. A page's made-up touches neither scroll nor select nor zoom there,
// so these are the phone's own (tools/iphone/finger.m). It fails if the offline map (M13) or a stop carried (DR1–DR5) does not do as design/README.md says.
import { apart, example, fingers, glide, hand, say, shot, wait } from "/look.js";

// Without the live map: on GitHub's Macs its library stops the page for minutes, also with nothing of the app around it (a WebGL program, however small,
// takes a second to be made ready there).
const $ = s => document.querySelector(s), x = Math.round(innerWidth / 2), wrong = [];
const check = async (what, ok, seen) => { await say(`${ok ? "ok   " : "WRONG"} ${what}: ${seen}`); if(!ok) wrong.push(what); };
await example();

// A stop carried: the finger on its description, which could be selected; moves in the time of a hand, and what the page says between them.
const row = n => [...document.querySelectorAll(".stops > li")].find(l => l.textContent.includes(n)), middle = (n, part = .5) => { const r = row(n).getBoundingClientRect(); return Math.round(r.top + r.height * part); };
const line = () => [...($(".carried")?.children || [])].map(c => c.textContent).join(" "), room = () => $(".room")?.previousElementSibling.querySelector(".tt")?.textContent || "none", words = () => String(getSelection());
const down = async (n, part, ms = 900) => { const y = middle(n, part); await fingers([0, "down", [x, y]]); await wait(ms); return y; }, move = async (from, to, ms = 400) => { await fingers(...glide([[x, from]], [[x, to]], ms)); await wait(400); return to; };
// The page put somewhere, and the phone there too: after a swipe it may still be going, and its fingers would be elsewhere for the page.
const put = async y => { for(let k = 0; k < 12; k++){ scrollTo(0, y); await wait(600); if(Math.abs(scrollY - y) < 1 && await apart(window) < 1) return; } throw new Error(`the page does not stay at ${y}`); };
await put(120);
const flung = middle("Castelo"), from = scrollY;
await fingers([0, "down", [x, flung]], ...glide([[x, flung]], [[x, flung - 220]], 160), [0, "up"]); await wait(1500);
await check("a swipe scrolls the list", scrollY - from > 200 && !line(), `the page ${Math.round(from)} → ${Math.round(scrollY)}, the screen ${await apart(window)} px from it`);
await put(120);
let held = await down("Lisbon Cathedral", .8);
await check("held, it comes off", line() === "2 11:00 Lisbon Cathedral" && !words(), `"${line()}", selected "${words()}"`); await shot("held");
held = await move(held, middle("Santa Luzia", .9) + 18);
await check("carried, the page under it stays still", scrollY === 120 && room().startsWith("Miradouro") && line().includes("12:10"), `the page at ${scrollY}, the room after "${room()}", "${line()}"`); await shot("carried");
let far = 0, seen = requestAnimationFrame(function look(){ far = Math.max(far, scrollY); seen = requestAnimationFrame(look); });
held = await move(held, innerHeight - 10); await wait(1500); cancelAnimationFrame(seen); const end = document.documentElement.scrollHeight - innerHeight;
await check("its end is never gone past", far <= end + .5, `at most ${Math.round(far)}, its end ${end}`);
await check("near the end the page goes by itself", scrollY > 250 && await apart(window) < 2, `the page at ${Math.round(scrollY)}, the screen ${await apart(window)} px from it, the room after "${room()}"`);
held = await move(held, Math.round(innerHeight / 2), 200); const was = scrollY; await wait(500);
await check("away from it, it stops", scrollY === was, `${Math.round(was)} → ${Math.round(scrollY)}`);
for(let k = 0; k < 3; k++) held = await move(held, middle("Lunch", .5) + 18); await wait(1200);
await check("still on a stop, an alternative to it", $(".beside .tt")?.textContent.startsWith("Lunch") && line().includes("14:00"), `"${$(".beside-t")?.textContent || "none"}", "${line()}"`); await shot("beside");
await fingers([0, "up"]); await wait(1200);
await check("let go, its time's window", $("dialog.clock [data-yes]")?.textContent === "Alternative 14:00", $("dialog.clock [data-yes]")?.textContent || "none"); await shot("its-hour");
$("dialog.clock [data-yes]")?.click(); await wait(1200);
await check("set, they are two of one choice", !!$(".stops > .group") && !line() && !$(".room, .lifted, .holding"), `a group ${!!$(".group")}, nothing left of the finger ${!$(".room, .lifted, .holding")}`);
$("#toast .act")?.click(); await wait(900); await put(0);   // undone: the day as it was, for what follows
// A phone just started stands still for seconds after a picture of it, its page going on all the same, and a tap waits: first the screen alive for a while.
for(let calm = 0, k = 0; calm < 3 && k < 60; k++){ let n = 0, on = true; (function look(){ n++; if(on) requestAnimationFrame(look); })(); await wait(500); on = false; calm = n > 15 ? calm + 1 : 0; }
await fingers([0, "down", [x, middle("Praça")]], [80, "up"]); await wait(700);   // in one go: between two messages a finger may stay down for as long as a hold
await check("a tap opens a stop, as before", !!row("Praça").matches(".open") && !line(), `open ${row("Praça").matches(".open")}`);
const said = $(".stop.open .xpand .desc").getBoundingClientRect(), word = [Math.round(said.left + 60), Math.round(said.top + 10)];
await fingers([0, "down", word], [1100, "up"]); await wait(600);
await check("held, what an open stop says can be selected, and nothing comes off", words().trim().length > 0 && !line() && !$(".lifted"), `selected "${words()}"`); await shot("selected");
getSelection().removeAllRanges(); row("Praça").querySelector("[data-open]").click(); await wait(500);
// The phone takes the finger away, as a call does: all as it was, and the page alive.
const names = () => [...document.querySelectorAll(".stops .tt")].map(t => t.textContent).join(), day = names();
held = await down("Lisbon Cathedral", .5); held = await move(held, middle("Castelo", .9) + 18); const there = !!$(".room"); await fingers([0, "cancel"]); await wait(700);
await check("taken away by the phone, as it was", there && names() === day && !line() && !$(".room, .lifted, .holding, dialog[open]"), `carried ${there}, the day ${names() === day ? "as it was" : names()}, left ${document.querySelectorAll(".room, .lifted, .carried").length}`);
await fingers([0, "down", [x, middle("Praça")]], [80, "up"]); await wait(700);
await check("and a tap after it opens", row("Praça").matches(".open"), `open ${row("Praça").matches(".open")}`);
$("[data-open][aria-expanded=true]")?.click(); await wait(500);

// The page busy for a moment while the finger is on it, as on a phone that does something else: held as long as the hand held it, put where it let go.
const busy = ms => setTimeout(() => { const t = performance.now(); while(performance.now() - t < ms); }, 30);
let taken = false; new MutationObserver(() => { taken ||= !!$(".carried"); }).observe(document.body, {childList: true});
const carried = async (ms, how) => {
  await put(0); const from = middle("Lisbon Cathedral"), to = Math.round(row("Santa Luzia").getBoundingClientRect().bottom) + 8;
  if(ms) busy(ms); await fingers(...hand(x, from, to, how)); for(let k = 0; k < 50 && !$("dialog.clock[open]"); k++) await wait(100);
  const said = $("dialog.clock [data-yes]")?.textContent || "nothing"; await wait(300); $("dialog.clock [data-no]")?.click(); await wait(500); return said;
};
for(const ms of [400, 1100]){ const said = await carried(ms); await check(`carried with the page busy for ${ms} ms`, said === "Set 12:10", said); }
// Again and again, each time as a hand may: none lost to the phone's scrolling.
const all = []; for(let k = 0; k < 10; k++) all.push(await carried(0, {hold: 550 + k * 60, go: 300 + k % 4 * 100, rest: 100 + k % 3 * 100}));
await check("carried ten times, none lost", all.every(a => a === "Set 12:10"), all.join(", "));
for(const ms of [400, 1100]){
  await put(0); taken = false; const from = middle("Lunch"); busy(ms); await fingers([60, "down", [x, from]], ...glide([[x, from]], [[x, from - 200]], 700), [0, "up"]); await wait(1800);
  await check(`a slow swipe with the page busy for ${ms} ms`, !taken && !$("dialog[open]") && scrollY > 60, `${taken ? "TAKEN" : "the list"}, the page at ${Math.round(scrollY)}`); $("dialog.clock [data-no]")?.click(); await wait(300);
}

// The offline map: two taps, two fingers, one. The page itself neither moves nor zooms.
await put(0); dispatchEvent(new Event("offline")); await wait(500); $("[data-map]").click(); await wait(1500);
const at = $(".mapbox").getBoundingClientRect(), y = Math.round(at.top + at.height / 2), pins = () => [...document.querySelectorAll(".sketchbox .badge")].map(b => b.getBoundingClientRect());
const wide = () => { const b = pins(); return Math.round(Math.hypot(b.at(-1).left - b[0].left, b.at(-1).top - b[0].top)); }, still = () => scrollY === 0 && visualViewport.scale === 1, left = 60, whole = async () => { $(".sketch .mctl:not([hidden]) button")?.click(); await wait(800); };
const larger = async (what, ...steps) => { const was = wide(); await fingers(...steps); await wait(1200); const now = wide(); await check(what, now / was > 1.8 && still(), `the pins ${was} → ${now} px apart, the page at ${Math.round(scrollY)}, zoom ${visualViewport.scale}`); };
await larger("two taps", [0, "down", [left, y]], [50, "up"], [120, "down", [left, y]], [50, "up"]);   // far from the pins: a tap on one is its stop's
await shot("two-taps"); await whole();
await larger("two fingers", [0, "down", [x - 30, y], [x + 30, y]], ...glide([[x - 30, y], [x + 30, y]], [[x - 90, y], [x + 90, y]], 300), [150, "up"]);
const top = pins()[0].top;
await fingers([0, "down", [x, y]], ...glide([[x, y]], [[x, y - 60]], 200), [150, "up"]); await wait(900);
await check("one finger, 60 px up", Math.abs(pins()[0].top - top + 60) < 14 && still(), `the pins ${Math.round(pins()[0].top - top)} px, the page at ${Math.round(scrollY)}`);
await whole();

if(wrong.length) throw new Error(wrong.join("; "));
