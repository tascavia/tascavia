// What `npm run iphone` does when it is given no script. It fails if the screen is not where the page says it is, in what the app scrolls by itself, or
// if a description written with the keyboard open, on a day longer than the screen, ends under the window's buttons. In the pictures: nothing of the
// page under the window (design/README.md, SH9, SH10, TM13).
import { apart, example, focus, say, shot, type, wait } from "/look.js";

const $ = s => document.querySelector(s), box = s => $(s).getBoundingClientRect(), wrong = [];
const together = async (what, el) => { const px = Math.round(await apart(el) * 10) / 10; await say(`${what}: the screen ${px ? `${px} px from` : "is"} where the page says`); if(px > 2) wrong.push(what); };

await example();
await together("the page", window);

// The window of the time: a number over the middle one tapped, then another hour from the bar.
$(".stop [data-open]").click(); await wait(600);
$("[data-stop-time]").click(); await wait(900);
const wheels = [...document.querySelectorAll(".wheel")], bar = $("[data-bar]");
for(const w of wheels){ const r = w.getBoundingClientRect(); w.dispatchEvent(new MouseEvent("click", {bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 - 44})); await wait(700); }
for(const key of ["PageUp", "PageUp", "ArrowRight"]) bar.dispatchEvent(new KeyboardEvent("keydown", {key, bubbles: true}));
await wait(900);
await together("the hours", wheels[0]); await together("the minutes", wheels[1]);
await shot("the-time");
$("dialog.clock [data-no]").click(); await wait(400);

// A new stop: a row brought up as it opens, then a text longer than its field.
scrollTo(0, 260);
$("[data-add-stop]").click(); await wait(700);
$('.dhead[aria-controls="row-text"]').click(); await wait(900);
await together("the window, a row opened", $("dialog.sheet"));
$("main").insertAdjacentHTML("beforeend", `<p style="font-size:22px;min-height:1500px">${"The day goes on, a stop after the other. ".repeat(100)}</p>`);
await focus("#stop-text"); await wait(1500);
const keyboard = Math.round(document.documentElement.clientHeight - visualViewport.height);
if(keyboard < 200) throw new Error("the keyboard did not come");
await say("the keyboard takes", keyboard, "of", document.documentElement.clientHeight);

for(const [name, text] of [["five-lines", "One\nTwo\nThree\nFour\nFive"], ["thirteen-lines", "\nSix\nSeven\nEight\n\n\n\n\nThirteen"]]){
  await type(text); await wait(3000);   // once still, on a slow Mac too
  const under = Math.round(box("#stop-text").bottom - box("dialog.sheet .sheet-actions.fixed").top);
  await say(`${name}: the field ends ${Math.abs(under)} px ${under > 0 ? "UNDER" : "above"} the buttons`);
  if(under > 0) wrong.push(`${name} under the buttons`);
  await together(name, $("dialog.sheet"));
  await shot(name);
}
document.activeElement.blur(); await wait(900);
await together("the keyboard closed", $("dialog.sheet"));
await shot("keyboard-closed");
if(wrong.length) throw new Error(wrong.join("; "));
