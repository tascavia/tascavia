// A thing moved with a finger and made larger with two, as a map is: also by a double tap, or the wheel. What the fingers do is told in steps, what
// moves is the caller's. In the style it is `touch-action: none`: the page under it does not scroll meanwhile. No trip words here.

import { ms } from "./motion.js";

const SLOP = 8, TWICE = 300, COAST = 130;   // px before a finger moves it; ms between two taps; how long it goes on once let go (ms, the time of its slowing)

/**
 * @param root  what stays on the page; @param pick  the selector of the thing, in it
 * @param on    {start(), move({dx, dy, f, x, y}), end()}: a step is `dx`, `dy` moved, then `f` times as large around x, y (px from the thing's corner).
 *              After `end` it is still, until the next `start`.
 */
export function pinchable(root, pick, on){
  const down = new Map();   // the fingers on it, two at most
  let corner = null, live = false, moved = false, was = null, tap = null, trail = [], run = 0, rest = 0, quiet = false;
  const begin = () => { if(!live){ live = true; on.start(); } };
  const end = () => { if(live){ live = false; on.end(); } };
  const halt = () => { cancelAnimationFrame(run); clearTimeout(rest); run = rest = 0; };
  const middle = () => { const [a, b = a] = [...down.values()]; return {x: (a.x + b.x) / 2 - corner.left, y: (a.y + b.y) / 2 - corner.top, wide: Math.hypot(a.x - b.x, a.y - b.y)}; };
  // By itself for a while: `step(k)`, k from 0 to 1, slowing.
  const glide = (time, step) => {
    let t0 = 0;
    const frame = now => { t0 ||= now; const k = time ? Math.min(1, (now - t0) / time) : 1; step(1 - Math.pow(1 - k, 3)); if(k < 1) run = requestAnimationFrame(frame); else { run = 0; end(); } };
    run = requestAnimationFrame(frame);
  };

  // A finger whose end was never told (a call comes in): the next one, wherever it is, says that it is gone.
  document.addEventListener("pointerdown", e => { if(e.isPrimary && down.size){ down.clear(); if(!run) end(); } }, true);
  root.addEventListener("pointerdown", e => {
    const el = e.target.closest && e.target.closest(pick);
    if(!el || e.button > 0 || down.size > 1) return;
    if(!down.size){ corner = el.getBoundingClientRect(); moved = quiet = live; trail = []; halt(); }   // going on by itself: the finger stops it, and is no tap
    else tap = null;
    down.set(e.pointerId, {x: e.clientX, y: e.clientY});
    was = middle();
  });
  document.addEventListener("pointermove", e => {
    if(!down.has(e.pointerId)) return;
    down.set(e.pointerId, {x: e.clientX, y: e.clientY});
    const now = middle(), two = down.size > 1;
    if(!moved){
      if(Math.hypot(now.x - was.x, now.y - was.y) < SLOP && Math.abs(now.wide - was.wide) < SLOP) return;
      moved = quiet = true; was = now;
    }
    begin();
    on.move({dx: now.x - was.x, dy: now.y - was.y, f: two && was.wide ? now.wide / was.wide : 1, x: now.x, y: now.y});
    was = now;
    trail = two ? [] : [...trail.filter(p => e.timeStamp - p.t < 100), {x: now.x, y: now.y, t: e.timeStamp}];
  });
  const up = e => {
    if(!down.delete(e.pointerId)) return;
    if(down.size){ was = middle(); trail = []; return; }
    if(!moved && e.type === "pointerup"){
      const again = tap && e.timeStamp - tap.t < TWICE && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 30;
      tap = again ? null : {x: e.clientX, y: e.clientY, t: e.timeStamp};
      if(again){ quiet = true; larger(2, was.x, was.y); }
      return;
    }
    // Let go while it moves, it goes on a little; held still first, it stays.
    const a = trail.find(p => e.timeStamp - p.t < 100), z = trail.at(-1), t = a && z.t - a.t;
    const [vx, vy] = t > 10 && e.type === "pointerup" ? [(z.x - a.x) / t, (z.y - a.y) / t] : [0, 0];
    if(Math.hypot(vx, vy) < .15 || !ms("enter")) return end();
    let gone = 0;
    glide(COAST * 3, k => { on.move({dx: vx * COAST * (k - gone), dy: vy * COAST * (k - gone), f: 1, x: 0, y: 0}); gone = k; });
  };
  const larger = (f, x, y) => { begin(); let gone = 0; glide(ms("enter"), k => { on.move({dx: 0, dy: 0, f: Math.pow(f, k - gone), x, y}); gone = k; }); };
  document.addEventListener("pointerup", up);
  document.addEventListener("pointercancel", up);
  // The click that comes as the finger lifts is the gesture's, not a tap.
  root.addEventListener("click", e => { if(quiet && e.target.closest(pick)){ quiet = false; e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  root.addEventListener("wheel", e => {
    const el = e.target.closest && e.target.closest(pick);
    if(!el) return;
    e.preventDefault();
    halt(); begin();
    const r = el.getBoundingClientRect(), px = e.deltaY * (e.deltaMode ? 30 : 1);
    on.move({dx: 0, dy: 0, f: Math.exp(-Math.max(-120, Math.min(120, px)) * (e.ctrlKey ? .01 : .003)), x: e.clientX - r.left, y: e.clientY - r.top});
    rest = setTimeout(end, 160);
  }, {passive: false});
}
