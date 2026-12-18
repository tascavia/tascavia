// A card (the UI framework, layer 4; design/README.md CD1–CD3): the three columns a stop, an
// option and a group share: the rail (its number, or an option's circle), the body (time,
// name, what it says), the side (its tick, its ⋯). Keyed, so a page drawn again keeps it.

import { esc } from "../context/util.js";

/**
 * @param {{tag?: string, cls: string, key?: string, attrs?: string, rail: string, body: string, side?: string}} o
 *   attrs: more attributes, already escaped (" data-sid=…"); rail, body, side: HTML, drawn by the caller
 */
export function cardHTML({tag = "li", cls, key = "", attrs = "", rail, body, side = ""}){
  return `<${tag} class="${cls}"${key ? ` data-key="${esc(key)}"` : ""}${attrs}><div class="rail">${rail}</div><div class="body">${body}</div>${side}</${tag}>`;
}

/** The side of an opened card: its tick, and under it, in its column, its ⋯ (SM7). */
export const sideHTML = (tick, more) => more ? `<div class="tcol">${tick}${more}</div>` : tick;
