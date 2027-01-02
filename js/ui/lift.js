// A thing of a list held until it comes off, then carried up and down with the finger (or the mouse): the page under it stays still, and goes by
// itself when the finger is near the end of what is seen. Which things come off, and what carrying one means, are the caller's. No trip words here.
//
// What an iPhone asks for (measured on iOS 26.5, `npm run iphone -- tools/iphone/fingers.js`): the page is kept still by refusing the finger's moves, by a
// listener there from the start (`touch-action` changed as the thing comes off is not heard); the element touched stays on the page until the finger
// leaves it, or its moves are lost; nothing can be selected from the moment it is touched, or a magnifier comes. It does not vibrate for a page.

const HOLD = 450, SLOP = 10;            // ms held still before it comes off; px a finger may tremble
const EDGE = 72, FAST = 800;            // px from an end where the page begins to go by itself, slowly; px a second, at the end

/**
 * @param root  what stays on the page, with the things in it
 * @param pick  (element touched) => the thing to take, or null
 * @param on    {ends() => [top, bottom] of what is seen, on the screen; page: {top(), to(y), end()}, its scroll;
 *              lift(thing): it comes off, or false when it may not now; carry(y, now): at each frame, where the finger is on the screen and the time;
 *              drop(done): let go there, or (`done` false) taken away: a call, Escape, another page}
 */
export function liftable(root, pick, {ends, page, lift, carry, drop}){
  const html = document.documentElement;
  let held = null, quiet = false;       // the one held; the click that comes as it is let go is not a tap
  const unselect = () => { const s = getSelection(); if(s && s.rangeCount) s.removeAllRanges(); };

  function end(done){
    if(!held) return;
    const {up, y, timer, frame} = held;
    clearTimeout(timer); cancelAnimationFrame(frame);
    held = null;
    if(!up) return html.classList.remove("holding");
    // The phone may still select, open its menu or make a click as the finger leaves: a moment more.
    setTimeout(() => { quiet = false; if(!held) html.classList.remove("holding"); }, 400);
    if(done) carry(y, performance.now());
    drop(done);
  }
  function rise(){
    unselect();
    if(lift(held.thing) === false) return end(false);
    held.up = quiet = true;
    html.classList.add("holding");
    try{ navigator.vibrate?.(12); }catch(e){ /* not on this phone */ }
    held.frame = requestAnimationFrame(step);
  }
  // Where the finger is, at each frame: still, the page may go under it.
  function step(now){
    const [top, bottom] = ends(), edge = Math.min(EDGE, (bottom - top) / 4), past = held.y < top + edge ? held.y - top - edge : Math.max(0, held.y - bottom + edge);
    if(held.gone && past){
      const near = Math.max(-1, Math.min(1, past / edge));
      held.owed += near * Math.abs(near) * FAST * Math.min(50, now - held.now) / 1000;
      const px = Math.trunc(held.owed);   // whole ones: a page may not keep a part of one
      // Never past its ends: an iPhone says for a moment that it is there, and what is measured then is wrong by as much.
      const to = Math.max(0, Math.min(page.end(), page.top() + px));
      if(px){ held.owed -= px; if(to !== page.top()) page.to(to); }
    }
    held.now = now;
    carry(held.y, now);
    held.frame = requestAnimationFrame(step);
  }

  document.addEventListener("pointerdown", e => {
    if(held && held.up && !e.isPrimary) return;   // another finger, meanwhile: nothing
    end(false);                                   // one whose end was never told, or two fingers, which do something else
    quiet = false;
    const thing = e.isPrimary && e.button <= 0 && pick(e.target);
    if(!thing) return;
    held = {thing, id: e.pointerId, x0: e.clientX, y0: e.clientY, y: e.clientY, up: false, gone: false, owed: 0, now: performance.now(), frame: 0, timer: setTimeout(rise, HOLD)};
    if(e.pointerType !== "mouse") html.classList.add("holding");   // a mouse held still selects nothing
  });
  document.addEventListener("pointermove", e => {
    if(!held || e.pointerId !== held.id) return;
    held.y = e.clientY;
    if(Math.hypot(e.clientX - held.x0, e.clientY - held.y0) <= SLOP) return;
    if(held.up) held.gone = true; else end(false);
  });
  for(const type of ["pointerup", "pointercancel"]) document.addEventListener(type, e => { if(held && e.pointerId === held.id) end(type === "pointerup"); });
  root.addEventListener("touchmove", e => { if(held && held.up && e.cancelable) e.preventDefault(); }, {passive: false});
  document.addEventListener("click", e => { if(quiet){ quiet = false; e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  document.addEventListener("contextmenu", e => { if(html.classList.contains("holding")) e.preventDefault(); });
  document.addEventListener("selectionchange", () => { if(held && held.up) unselect(); });
  document.addEventListener("keydown", e => { if(e.key === "Escape" && held && held.up){ e.preventDefault(); e.stopPropagation(); end(false); } }, true);
  for(const type of ["hashchange", "blur"]) addEventListener(type, () => end(false));
}
