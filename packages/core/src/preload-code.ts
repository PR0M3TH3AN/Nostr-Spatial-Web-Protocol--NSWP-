/**
 * A page's code files named in the page itself. A browser otherwise learns of them only from the page's first script, once
 * that has come: one more wait on the line before most of the code is even asked for. Named with `modulepreload`, they
 * are asked for with that script. Only what the script always loads is named, never what is loaded when it is needed.
 *
 * They go on being served `Cache-Control: no-cache` (fresh.ts), though their names change with what is in them: asked
 * for side by side, they wait no longer than the first script, which is always asked about. Kept for good they would
 * start a world no sooner, and many hosts send that rule with "not found" too: tried in Chrome, a visitor who once met a
 * missing file then stayed without it, reload or not, when it was back.
 */

/** What esbuild says of a build (`metafile: true`), as much of it as is read here. */
export interface BuiltFiles {
  readonly [path: string]: { readonly imports?: readonly { readonly path: string; readonly kind: string; readonly external?: boolean }[] };
}

/** What an entry loads as it starts, from esbuild's own account (`metafile.outputs`): paths as there, itself left out. */
export function loadedAtStart(outputs: BuiltFiles, entry: string): string[] {
  if (!outputs[entry]) throw new Error(`Not built: ${entry}`);
  const found = new Set([entry]);
  for (const file of found) for (const i of outputs[file]?.imports ?? []) if (i.kind === "import-statement" && !i.external && outputs[i.path]) found.add(i.path);
  found.delete(entry);
  return [...found];
}

/** The page with those files named right before its own module script, so whatever stands ahead of that stays first. */
export function preloadCode(html: string, addresses: readonly string[]): string {
  const at = html.search(/<script\b[^>]*\btype="module"/i);
  if (at < 0) throw new Error("The page has no module script to name code files for");
  const links = addresses.map((a) => {
    if (!/^[\w./-]+$/.test(a)) throw new Error(`Not a code file's address: ${a}`);
    return `<link rel="modulepreload" href="${a}">\n`;
  });
  return html.slice(0, at) + links.join("") + html.slice(at);
}
