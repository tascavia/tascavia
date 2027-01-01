// A document's fields, said once in a table: from it come its checks, its JSON Schema and
// how two versions of it join (js/context/merge.js). No format is known here: a domain
// gives its table (the trip's is FIELDS in js/trip/trip.js). No DOM here.
//
// A table is {kind: {name: field}}. A field is
//   {type, req, doc, ...}
// type: "text" | "number" | "list" | "fixed" | "yes" | "any" | "<another kind of the table>"
//   yes: true, or left out.
//   list: `of` is the type of the items, `min` the fewest items; `item`, a text field
//     every item must match (its `pattern`, `test` and `hint`).
//   text: `pattern` + `hint`, or `test` + `hint`, or `values` (one of them); `max`, the
//     characters it should hold: a longer one is a warning.
//   number: `min`, `max`.
// orText: with the type of another kind, a plain text is fine too (a hotel's name, or an
//   object with its address).
// soft: a value outside `values` is a warning, not an error.
// join: for a list, how two versions of it join (see shapeOf).

export const isObj = v => v !== null && typeof v === "object" && !Array.isArray(v);
export const isStr = v => typeof v === "string" && v.trim() !== "";
export const isNum = v => typeof v === "number" && Number.isFinite(v);

/**
 * Checks a value of a kind against the table. `rules`, {kind: (value, path, err, warn)}:
 * what one field cannot say alone.
 * @returns {{errors: string[], warnings: string[]}}
 */
export function checkFields(table, kind, root, rules = {}){
  const errors = [], warnings = [];
  const err = (path, msg) => errors.push(`${path}: ${msg}`);
  const warn = (path, msg) => warnings.push(`${path}: ${msg}`);

  function value(v, f, path){
    if(f.orText && typeof v === "string"){ value(v, {type: "text"}, path); return; }
    switch(f.type){
      case "fixed": if(v !== f.value) err(path, `must be "${f.value}"`); return;
      case "yes": if(v !== true) err(path, "must be true, or left out"); return;
      case "any": return;
      case "number":
        if(!isNum(v) || v < f.min || v > f.max) err(path, `must be a number between ${f.min} and ${f.max}`);
        return;
      case "text":
        if(!isStr(v)){ err(path, "must be a non-empty text"); return; }
        if(f.values && !f.values.includes(v)){
          const msg = `should be one of ${f.values.map(x => `"${x}"`).join(", ")}`;
          if(f.soft) warn(path, msg + "; shown as a plain one"); else err(path, msg);
        }
        if((f.pattern && !f.pattern.test(v)) || (f.test && !f.test(v))) err(path, `must be ${f.hint}`);
        else if(f.advise && !f.advise(v)) warn(path, `should be ${f.hint}; shown as written`);
        if(f.max && v.length > f.max) warn(path, `has ${v.length} characters, at most ${f.max}: make it shorter`);
        return;
      case "list":
        if(!Array.isArray(v)){ err(path, "must be a list"); return; }
        if(f.min && v.length < f.min) err(path, f.min === 1 ? "must not be empty" : `needs at least ${f.min} entries`);
        v.forEach((x, i) => value(x, f.item || {type: f.of}, `${path}[${i}]`));
        return;
      default:
        object(v, f.type, path);
    }
  }

  function object(o, k0, path){
    if(!isObj(o)){ err(path, "must be an object"); return; }
    const fields = table[k0];
    for(const [k, f] of Object.entries(fields)){
      if(o[k] === undefined){ if(f.req) err(path ? `${path}.${k}` : k, "is required"); continue; }
      value(o[k], f, path ? `${path}.${k}` : k);
    }
    for(const k of Object.keys(o)) if(!fields[k]) warn(path ? `${path}.${k}` : k, "unknown field, ignored");
    rules[k0] && rules[k0](o, path, err, warn);
  }

  object(root, kind, "");
  return {errors, warnings};
}

/** The table's kinds as the definitions of a JSON Schema (draft 2020-12): {kind: definition}. */
export function schemaDefs(table){
  const prop = f => {
    const doc = {description: f.doc};
    if(f.orText) return {...doc, anyOf: [{type: "string", minLength: 1}, {$ref: `#/$defs/${f.type}`}]};
    switch(f.type){
      case "fixed": return {...doc, const: f.value};
      case "yes": return {...doc, const: true};
      case "any": return doc;
      case "number": return {...doc, type: "number", minimum: f.min, maximum: f.max};
      case "text": return {...doc, type: "string", minLength: 1, ...(f.max ? {maxLength: f.max} : {}), ...(f.values && !f.soft ? {enum: f.values} : {}), ...(f.values && f.soft ? {examples: f.values} : {}), ...(f.pattern ? {pattern: f.pattern.source} : {}), ...(f.examples ? {examples: f.examples} : {})};
      case "list": return {...doc, type: "array", ...(f.min ? {minItems: f.min} : {}), items: f.of === "text" ? {type: "string", minLength: 1, ...(f.item && f.item.max ? {maxLength: f.item.max} : {}), ...(f.item && f.item.pattern ? {pattern: f.item.pattern.source} : {})} : {$ref: `#/$defs/${f.of}`}};
      default: return {...doc, $ref: `#/$defs/${f.type}`};
    }
  };
  return Object.fromEntries(Object.keys(table).map(kind => {
    const fields = Object.entries(table[kind]);
    return [kind, {type: "object", properties: Object.fromEntries(fields.map(([k, f]) => [k, prop(f)])), required: fields.filter(([, f]) => f.req).map(([k]) => k)}];
  }));
}

/**
 * How two versions of a kind join, for js/context/merge.js: its lists, each with what its
 * table says in `join`. A list without `join` joins as one value (one side's wins).
 *   join: {key, keep, optional}
 *     key       the field that says two items are the same one; none: a list of texts, each
 *               one its own
 *     keep      a list both sides left with something is never left empty
 *     optional  absent and empty are the same: left empty, it goes
 * Fields that mean something only together (a cost and its currency) name in `unit` the
 * thing they are: they join as one value.
 * @returns {{kind: string, lists: {name: {key?, keep?, optional?, item}}, units: string[][]}}
 */
export function shapeOf(table, kind){
  const lists = {}, units = {};
  for(const [name, f] of Object.entries(table[kind] || {})){
    if(f.type === "list" && f.join) lists[name] = {...f.join, item: shapeOf(table, f.of)};
    if(f.unit) (units[f.unit] ||= []).push(name);
  }
  return {kind, lists, units: Object.values(units)};
}
