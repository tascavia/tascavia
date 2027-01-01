// A vector tile read by hand (Mapbox Vector Tile 2.1, a small use of Protocol Buffers): for what the app takes out of one (js/trip/ground.js) without
// the map's whole library. No DOM, no format of ours here.

function reader(b){
  let p = 0;
  const int = () => { let r = 0, s = 1, c; do{ c = b[p++]; r += (c & 127) * s; s *= 128; }while(c & 128); return r; };
  return {
    more: () => p < b.length, int,
    // The next field: [its number, a number or its bytes].
    field(){
      const k = int(), n = k >> 3, kind = k & 7;
      if(kind === 0) return [n, int()];
      const size = kind === 2 ? int() : kind === 5 ? 4 : kind === 1 ? 8 : NaN, from = p;
      if(!(from + size <= b.length)) throw new Error("vector tile: cut short");
      p += size;
      return [n, b.subarray(from, p)];
    }
  };
}
const fields = b => { const r = reader(b), out = []; while(r.more()) out.push(r.field()); return out; };
const ints = b => { const r = reader(b), out = []; while(r.more()) out.push(r.int()); return out; };
const text = b => new TextDecoder().decode(b), sint = n => (n >> 1) ^ -(n & 1);

// The moves of a geometry as its parts, each a list of points; an area's are not closed.
function partsOf(moves){
  const parts = []; let x = 0, y = 0;
  for(let i = 0; i < moves.length;){
    const what = moves[i] & 7, times = moves[i++] >> 3;
    if(what === 7) continue;
    for(let k = 0; k < times; k++){ x += sint(moves[i++]); y += sint(moves[i++]); if(what === 1) parts.push([]); parts.at(-1).push([x, y]); }
  }
  return parts;
}

/**
 * The layers asked for of a tile's bytes: {name: {extent, features: {type, tags, parts}[]}}.
 * type: 1 points, 2 lines, 3 areas; parts: lists of [x, y], of `extent` units to the tile's side.
 */
export function readTile(bytes, wanted){
  const out = {};
  for(const [n, layer] of fields(new Uint8Array(bytes))){
    if(n !== 3) continue;
    const all = fields(layer), name = text(all.find(([k]) => k === 1)[1]);
    if(!wanted.includes(name)) continue;
    const keys = all.filter(([k]) => k === 3).map(([, v]) => text(v));
    const values = all.filter(([k]) => k === 4).map(([, v]) => { const [k, x] = fields(v)[0] || []; return k === 1 ? text(x) : k === 7 ? !!x : k === 6 ? sint(x) : typeof x === "number" ? x : undefined; });
    out[name] = {extent: (all.find(([k]) => k === 5) || [0, 4096])[1], features: all.filter(([k]) => k === 2).map(([, f]) => {
      const tags = {}; let type = 0, moves = [];
      for(const [k, v] of fields(f)){
        if(k === 2){ const t = ints(v); for(let i = 0; i + 1 < t.length; i += 2) tags[keys[t[i]]] = values[t[i + 1]]; }
        if(k === 3) type = v;
        if(k === 4) moves = ints(v);
      }
      return {type, tags, parts: partsOf(moves)};
    })};
  }
  return out;
}
