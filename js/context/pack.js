// Something kept small: as JSON, compressed by the browser itself where it can (Safari from 16.4), as it is where it cannot. Read back only when needed.

const through = async (data, stream) => new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(stream)).arrayBuffer());

/** What to keep of a value: {z: bytes} compressed, or {t: text}. */
export async function pack(value){
  const text = JSON.stringify(value);
  if(typeof CompressionStream !== "function") return {t: text};
  try{ return {z: await through(text, new CompressionStream("deflate-raw"))}; }
  catch(e){ return {t: text}; }   // the kind not known there
}
/** The value again; an error if it was damaged. */
export async function unpack(kept){
  return JSON.parse(kept.z ? new TextDecoder().decode(await through(kept.z, new DecompressionStream("deflate-raw"))) : kept.t);
}
