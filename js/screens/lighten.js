// The versions of before made lighter (CL7): the account keeps some as whole trips, from before
// it kept only the days that changed. Said on Trips when they are many; started here with a
// tap, done by the service a few at a time, each step complete: closed half way, it goes on the
// next time. A screen module.
import { S, renderKeepingFocus, route } from "./shell.js";
import { accountError } from "./account.js";
import { esc } from "../context/util.js";
import { freshLimits } from "./cloud.js";
import { getLang, t } from "../context/i18n.js";
import { lightenAccount } from "../context/share.js";
import { toast } from "../ui/message.js";

// Fewer than these weigh nothing worth asking about.
const MANY = 20;
// One step each 1.2 seconds at most: under the service's 60 requests a minute, with room for a sync.
const PACE = 1200;
const mb = n => (n / 1e6).toLocaleString(getLang(), {maximumFractionDigits: 1});
const pause = ms => new Promise(r => setTimeout(r, ms));

let going = null;   // {done, all} while it runs

export function lightenCard(){
  const n = S.account && S.limits && S.limits.toLighten || 0;
  if(!going && n < MANY) return "";
  return `<div class="newver" data-lighten><span class="says"><b>${esc(t("lightenTitle"))}</b><small role="status" data-lighten-says>${esc(going ? t("lightenGoing", {n: going.done, m: going.all}) : t("lightenText"))}</small></span>` +
    `<button type="button" class="btn small" data-act="lighten"${going ? " disabled" : ""}>${esc(t("lightenGo"))}</button></div>`;
}

const says = () => { const e = document.querySelector("[data-lighten-says]"); if(e && going) e.textContent = t("lightenGoing", {n: going.done, m: going.all}); };
const redraw = () => { if(route().name === "trips") renderKeepingFocus(); };

export async function lightenTrips(){
  if(going) return;
  const l = await freshLimits();
  if(!l || !l.toLighten) return redraw();
  const was = l.bytes.used;
  going = {done: 0, all: l.toLighten};
  redraw();
  let trouble = "", waiting = 0;
  try{
    for(let busy = 0; ;){
      const start = Date.now();
      let r;
      try{ r = await lightenAccount(); busy = 0; }
      // Asked too much in this minute, or too much to do there: a little later, a few times.
      catch(e){ if(e && (e.status === 429 || e.status === 503) && ++busy <= 6){ await pause(10_000); continue; } throw e; }
      going.done += r.done;
      going.all = Math.max(going.all, going.done + r.left + r.waiting);
      waiting = r.waiting;
      says();
      if(!r.left || !r.done) break;
      await pause(Math.max(0, PACE - (Date.now() - start)));
    }
  }catch(e){ trouble = e && e.status === 0 ? t("lightenStopped") : accountError(e); }
  going = null;
  const now = await freshLimits();
  redraw();
  toast(trouble || (waiting ? t("lightenRest") : t("lightenDone", {a: mb(was), b: mb(now ? now.bytes.used : was)})));
}
