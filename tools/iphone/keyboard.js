// What `npm run iphone` does when it is given no script: a description written in a new stop, with the keyboard open, on a day longer than the
// screen. It fails if what is written ends under the window's buttons. In the pictures: nothing of the page under the window (design/README.md, SH9, SH10).
import { example, focus, say, shot, type, wait } from "/look.js";

const $ = s => document.querySelector(s), box = s => $(s).getBoundingClientRect();

await example();
scrollTo(0, 260);
$("[data-add-stop]").click(); await wait(700);
$('.dhead[aria-controls="row-text"]').click(); await wait(700);
$("main").insertAdjacentHTML("beforeend", `<p style="font-size:22px;min-height:1500px">${"The day goes on, a stop after the other. ".repeat(100)}</p>`);
await focus("#stop-text"); await wait(1500);
const keyboard = Math.round(document.documentElement.clientHeight - visualViewport.height);
if(keyboard < 200) throw new Error("the keyboard did not come");
await say("the keyboard takes", keyboard, "of", document.documentElement.clientHeight);

let hidden = 0;
for(const [name, text] of [["five-lines", "One\nTwo\nThree\nFour\nFive"], ["thirteen-lines", "\nSix\nSeven\nEight\n\n\n\n\nThirteen"]]){
  await type(text); await wait(500);
  const end = () => Math.round(box("#stop-text").bottom - box("dialog.sheet .sheet-actions.fixed").top), first = end();
  // Once still: what the page says and what the screen shows may be apart for a while, on a slow Mac.
  await wait(2500);
  const under = end();
  if(under !== first) await say(`${name}: it moved by itself, ${first} → ${under}`);
  await say(`${name}: the field ends ${Math.abs(under)} px ${under > 0 ? "UNDER" : "above"} the buttons`);
  hidden = Math.max(hidden, under);
  await shot(name);
}
document.activeElement.blur(); await wait(900);
await shot("keyboard-closed");
if(hidden > 0) throw new Error("what is written ends under the buttons");
