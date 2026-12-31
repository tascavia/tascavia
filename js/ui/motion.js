// Motion (design/README.md, R7 and Motion): the tokens' three durations, one curve, and how
// light a motion must be. With Reduce motion nothing moves. On a phone that draws few
// frames (an iPhone in Low Power Mode draws 30 a second), motions are light: what changes
// height only fades in, pages and sheets only fade; opacity alone is drawn by the phone's
// graphics chip and stays smooth. Frames are counted only while something moves.

export const EASE = "cubic-bezier(0.2,0.8,0.2,1)";
/** Whether the traveller asked for no motion. */
export const calm = () => !!(globalThis.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
export const ms = k => calm() ? 0 : {state: 120, expand: 200, enter: 280}[k];

let slow = false, counting = false;
export const light = () => slow;

/** Counts the next 8 frames: about 30 a second, motions become light; about 60, full. */
export function watch(){
  if(counting || typeof requestAnimationFrame !== "function") return;
  counting = true;
  const gaps = [];
  let last = 0;
  const frame = now => {
    if(last) gaps.push(now - last);
    last = now;
    if(gaps.length < 8){ requestAnimationFrame(frame); return; }
    // The middle gap: one late frame (the page drawn after a tap) says nothing.
    const mid = gaps.sort((a, b) => a - b)[4];
    slow = mid > 26 ? true : mid < 20 ? false : slow;
    document.documentElement.classList.toggle("light", slow);
    counting = false;
  };
  requestAnimationFrame(frame);
}

/**
 * A thing opened or closed in place (TM6): one motion from its height before, `h0`, to its
 * height now, drawn as it ends and clipped meanwhile. Light: it fades in.
 * @returns {Animation|null}
 */
export function fold(el, h0){
  if(!el || !ms("expand")) return null;
  watch();
  // A page drawn in place keeps its elements: a motion of this one still going is replaced,
  // not added to (one motion, TM6), and the height is read without it.
  for(const a of el.getAnimations()) a.cancel();
  if(slow) return el.animate([{opacity: .3}, {opacity: 1}], {duration: ms("state"), easing: EASE});
  const h1 = el.offsetHeight;
  if(h0 === h1) return null;
  // Its content stays at its top meanwhile: a grid or a flex box (the rows of You) would
  // spread it over a height not its own, and the rows jumped down, then up (TM6).
  const kept = {overflow: "hidden", alignContent: "start"};
  return el.animate([{height: h0 + "px", ...kept}, {height: h1 + "px", ...kept}], {duration: ms("expand"), easing: EASE});
}

/**
 * A list of rows where one opens and the one open may close (TM6): each goes from where it was
 * to where it is, over what comes or goes, while the list takes its height: the row tapped
 * never jumps from under the finger. `list` finds it, before and after `change` (drawn anew).
 */
export function foldRows(list, change){
  const tops = () => [...list().children].map(r => r.getBoundingClientRect().top), was = tops(), h0 = list().offsetHeight;
  change();
  const now = tops(), rows = [...list().children];
  if(!fold(list(), h0) || slow) return;
  rows.forEach((r, i) => { if(Math.abs(was[i] - now[i]) > 1) r.animate([{transform: `translateY(${was[i] - now[i]}px)`}, {transform: "none"}], {duration: ms("expand"), easing: EASE}); });
}

// An open sheet never scrolls back by itself (TM6): what closed leaves its room, empty at the
// end above the buttons (a margin under its last part), until something opened fills it.
// Without, the browser would pull its content down to its new end.
const rooms = new WeakMap();
function keepRoom(dlg, bottom){
  const form = dlg.firstElementChild, bar = form && form.querySelector(":scope > .sheet-actions.fixed");
  let last = bar ? bar.previousElementSibling : form && form.lastElementChild;
  while(last && !last.offsetHeight) last = last.previousElementSibling;   // an error box, hidden
  const was = rooms.get(dlg), now = was ? parseFloat(was.style.marginBottom) || 0 : 0;
  if(was && was !== last) was.style.marginBottom = "";
  if(!last) return;
  const need = Math.max(0, Math.ceil(bottom - (dlg.scrollHeight - now)));
  last.style.marginBottom = need ? need + "px" : "";
  rooms.set(dlg, last);
  if(need) dlg.scrollTop = bottom - dlg.clientHeight;
}

/** The room kept at the end of a sheet, let go as far as nobody sees it: once it has been scrolled, at rest. */
export function trimRoom(dlg){
  const last = rooms.get(dlg), now = last ? parseFloat(last.style.marginBottom) || 0 : 0;
  if(!now) return;
  const need = Math.max(0, Math.ceil(dlg.scrollTop + dlg.clientHeight - (dlg.scrollHeight - now)));
  if(need < now) last.style.marginBottom = need ? need + "px" : "";
}

/**
 * A part opened or closed in a sheet (TM6): it fades in, nothing else moves. The sheet is as tall as it was (SH9), and
 * what closed leaves its room when the reader had scrolled down to it.
 * @param change the change itself; returns what it opened, if anything
 * @param still  what was tapped, which stays under the finger, whatever closes above it
 */
export function reshape(dlg, change, still = null){
  const top = () => still.getBoundingClientRect().top, y0 = dlg.scrollTop, at = still && top(), shown = change();
  const y = still ? dlg.scrollTop + top() - at : y0;
  keepRoom(dlg, y + dlg.clientHeight);
  dlg.scrollTop = y;
  if(!shown || !ms("expand")) return;
  watch();
  shown.animate([{opacity: 0}, {opacity: 1}], {duration: ms(slow ? "state" : "expand"), easing: EASE});
}

/**
 * What the reader looks at keeps its place on the screen while the page is drawn again
 * around it (TM12): call it before the change with how to find that element (before and
 * after: the page may have made it anew), then call what it returns after the change. The
 * page scrolls by as much as the element moved; it returns the element, or null.
 * @param {() => Element|null} find
 * @param {{top: () => number, to: (y: number) => void}} scroll  the page's scroll
 */
export function keepPlace(find, scroll){
  const was = find(), top0 = was ? was.getBoundingClientRect().top : null;
  return () => {
    const now = find();
    if(now && top0 !== null){
      const dy = now.getBoundingClientRect().top - top0;
      if(Math.abs(dy) >= 1) scroll.to(scroll.top() + dy);
    }
    return now;
  };
}

