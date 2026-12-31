// What `npm run look` does when it is given no script: copy it, change it, pass yours.
import { example, say, shot, wait } from "/look.js";

const end = s => document.querySelector(s).getBoundingClientRect().bottom, start = s => document.querySelector(s).getBoundingClientRect().top;

await example();
scrollTo(0, 150);
await shot("a-day");
await say("the map's row begins", +(end(".strip") - start(".dayrow")).toFixed(3), "px under the end of the bar of days: never less than 0");

scrollTo(0, 0);
document.querySelector("[data-add-stop]").click();
await wait(500);
await shot("a-window");
