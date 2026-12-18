// The tick (the UI framework, layer 4; design/README.md T1, T2, T9, TK1–TK4): the circle by
// a stop, the one thing that marks it. Empty; ✓ done by me; ✓✓ done with the group, in the
// same circle; a dash, skipped. 24 px, in the column of the others, its touch area 44.

import { esc } from "../context/util.js";

export const CHECK = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3 8.5l3.2 3L13 4.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
// Two ticks, the second a little after the first (T2), drawn inside the same circle.
const CHECK2 = '<svg viewBox="0 0 20 14" fill="none" aria-hidden="true"><path d="M1.5 7.5l3 3L11 3.5M8.5 9l1.5 1.5L16.5 3.5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const DASH = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M4.5 8h7" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

/**
 * @param {{key: string, state: "none"|"done"|"group"|"skipped", label: string, disabled?: boolean, menu?: boolean}} o
 *   menu: a tap opens a small menu (a ticked stop of a trip shared with others, T3)
 */
export function tickHTML({key, state, label, disabled = false, menu = false}){
  const done = state === "done" || state === "group";
  return `<button class="tick${state === "group" ? " two" : ""}" type="button"${disabled ? " disabled" : ""} data-tick="${esc(key)}" aria-pressed="${done}" aria-label="${esc(label)}"${menu ? ' aria-haspopup="menu" aria-expanded="false"' : ""}>${state === "skipped" ? DASH : state === "group" ? CHECK2 : CHECK}</button>`;
}
