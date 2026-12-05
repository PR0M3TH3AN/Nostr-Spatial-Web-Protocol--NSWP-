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
