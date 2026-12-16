// Motion (design/README.md, R7 and Motion): the tokens' three durations, one curve, and how
// light a motion must be. With Reduce motion nothing moves. On a phone that draws few
// frames (an iPhone in Low Power Mode draws 30 a second), motions are light: what changes
// height only fades in, pages and sheets only fade; opacity alone is drawn by the phone's
// graphics chip and stays smooth. Frames are counted only while something moves.

export const EASE = "cubic-bezier(0.2,0.8,0.2,1)";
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
  if(slow) return el.animate([{opacity: .3}, {opacity: 1}], {duration: ms("state"), easing: EASE});
  const h1 = el.offsetHeight;
  if(h0 === h1) return null;
  return el.animate([{height: h0 + "px", overflow: "hidden"}, {height: h1 + "px", overflow: "hidden"}], {duration: ms("expand"), easing: EASE});
}
