// The travellers' words: as they enter a trip, and as an assistant reads them. Whoever writes
// in a shared trip, publishes one or names a place on the map writes to the assistants of all
// who read it: those words must never look like the app's own. No DOM here.
//
//   written   what enters (a form, a file, an assistant's answer): nothing a person cannot
//             see, names on one line. Nothing a person sees is lost.
//   readable  what an assistant is given, whoever wrote it and with whatever app: that and
//             more (names short, no [brackets] that pass for an id). The trip is not touched.

import { isObj } from "../context/schema.js";

const LINES = /\r\n?|[\u0085\u2028\u2029]/g;
// Characters with no shape, or that turn the direction of what follows: controls, zero width,
// tags (but in the flags of England, Scotland and Wales). The joiners some scripts and emoji
// need stay, never three in a row: that is a code, not a writing.
const UNSEEN = /(\u{1F3F4}[\u{E0061}-\u{E007A}]{5}\u{E007F})|[\u0000-\u0008\u000B-\u001F\u007F-\u009F\u00AD\u034F\u115F\u1160\u17B4\u17B5\u200B\u202A-\u202E\u2060-\u206F\u3164\uFEFF\uFFA0\uFFF0-\uFFFB\u{E0000}-\u{E00FF}\u{E01F0}-\u{E0FFF}]|[\u200C\u200D\uFE0F]{3,}/gu;
// Which form a character takes, which way a mark reads: for a person's eyes, not for an assistant.
const SHAPES = /[\u061C\u180B-\u180F\u200E\u200F\uFE00-\uFE0E\u{E0000}-\u{E0FFF}]/gu;
const seen = s => s.replace(LINES, "\n").replace(UNSEEN, "$1");
const shown = s => seen(String(s).replace(SHAPES, ""));

// The same on every text inside `v`: f(text, the name of its field). A trip is ten deep at
// most: what goes further is no part of one, and is left for the checks to refuse.
const each = (v, f, key = "", deep = 0) => typeof v === "string" ? f(v, key) : deep > 20 ? v : Array.isArray(v) ? v.map(x => each(x, f, key, deep + 1))
  : isObj(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, each(x, f, k, deep + 1)])) : v;

/** What a person or an assistant wrote, as it enters a trip; only a text or a note keeps its lines. */
export const written = v => each(v, (s, key) => ["text", "note", "notes"].includes(key) ? seen(s) : seen(s).replace(/\n+/g, " "));

export const MAX = {name: 300, url: 2000, text: 4000};
const LONGER = {note: MAX.text, notes: MAX.text};
// [Brackets] around what could be an id are the app's alone: in a traveller's words they are
// round. Not in a link written in a note, [its words](https://…), nor in a web address.
const ID = /\[([0-9a-z-]{4,})\](?!\()/gi;
const clean = s => shown(s).replace(ID, "($1)");
const cut = (s, max) => s.length <= max ? s : s.slice(0, max).replace(/[\uD800-\uDBFF]$/, "") + `… (${s.length - max} more characters, not shown)`;

/** A text of more lines, for an assistant. */
export const lines = s => cut(clean(s), MAX.text);
/** A name, a note, an address, for an assistant: one line. */
export const line = (s, max = MAX.name) => cut(clean(s).replace(/\s+/g, " ").trim(), max);

/**
 * A trip (or a part of one) for an assistant to read: every text one line; only a stop's `text` keeps its own.
 * @template T
 * @param {T} v
 * @returns {T}
 */
export const readable = v => each(v, (s, key) => key === "url" || key === "link" ? cut(shown(s).trim(), MAX.url) : key === "text" ? lines(s) : line(s, LONGER[key] ?? MAX.name));
