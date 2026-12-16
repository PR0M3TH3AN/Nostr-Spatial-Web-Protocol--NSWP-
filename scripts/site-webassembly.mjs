// WebAssembly, on for one of our worlds by one word (docs/backlog/webassembly-per-world.md): `"webassembly": true` beside
// a world's entry in sites/sites.json, which is the site's own setting and not part of its signed announcement. It adds
// `'wasm-unsafe-eval'` to that site's `script-src` and nothing else: `'unsafe-eval'` stays refused. Absent or false, the
// site's rules are what they were, to the byte. The template's world says the same in its own world.json.

/** Whether a site of ours runs WebAssembly: its sites.json entry's `webassembly`, which is true, false or absent. */
export function webassemblyOf(name, place) {
  const said = place?.webassembly;
  if (said === undefined || said === false) return false;
  if (said === true) return true;
  throw new Error(`sites.json: ${name}'s "webassembly" must be true or false, or left out.`);
}

/** A site's `script-src`: its own scripts, and compiling WebAssembly where it runs some. */
export const scriptSrc = (webassembly) => (webassembly ? "script-src 'self' 'wasm-unsafe-eval'" : "script-src 'self'");

/**
 * Whether a site of ours speaks with the kit's voice (`nswp-sdk/voice`; docs/backlog/dialogue-into-the-kit.md, PR 4):
 * its sites.json entry's `voice`, true, false or absent. On, the voice's files (packages/sdk/assets/voice/, with their
 * licences) are served at voice/kit/; off, none of them is in the site. The voice runs WebAssembly, so it is refused
 * where the site doesn't also say `"webassembly": true`: the content rules are said in one place, by hand.
 */
/** CHIMERA's files the voice serves beside its own script at voice/kit/, from the kit's one copy (assets/chimera/60ae9f9). */
export const VOICE_FROM_CHIMERA = ["chimera.wasm", "cmudict.txt.gz", "CHIMERA-LICENSE.txt", "CMUDICT-LICENSE.txt"];

export function voiceOf(name, place) {
  const said = place?.voice;
  if (said === undefined || said === false) return false;
  if (said !== true) throw new Error(`sites.json: ${name}'s "voice" must be true or false, or left out.`);
  if (!webassemblyOf(name, place)) throw new Error(`sites.json: ${name} has "voice": true, which runs WebAssembly: it needs "webassembly": true too.`);
  return true;
}
