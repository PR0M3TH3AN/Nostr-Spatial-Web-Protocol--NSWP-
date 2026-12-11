// Fails if a trial launches a browser that isn't sealed: every `launch(`, `launchPersistentContext(` and
// `launchServer(` under trials/ must name `SEALED` or `SEALED_LAUNCH` (trials/lib.mjs: no host resolves but the ones the trial serves
// for real, nothing in the background) or a `--host-resolver-rules` of its own, in the call itself. A page's
// `route` stubs don't cover WebSockets, DNS or Chrome's own background asks; a trial left unsealed could reach a
// real relay or site, and the desktop runner refuses it.
//
// Run by `npm test`, before the tests themselves. Under a second.
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const trials = join(root, "trials");
const files = [];
const walk = (dir) => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) walk(join(dir, e.name));
    else if (/\.m?js$/.test(e.name)) files.push(join(dir, e.name));
  }
};
walk(trials);

/** The text of a call's arguments, from the `(` at `open` to its own `)`: strings, templates and comments skipped. */
const callText = (src, open) => {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    const c = src[i];
    if (c === "/" && src[i + 1] === "/") i = src.indexOf("\n", i) === -1 ? src.length : src.indexOf("\n", i);
    else if (c === "/" && src[i + 1] === "*") i = src.indexOf("*/", i + 2) + 1;
    else if (c === '"' || c === "'" || c === "`") {
      for (i++; i < src.length && src[i] !== c; i++) if (src[i] === "\\") i++;
    } else if (c === "(") depth++;
    else if (c === ")" && --depth === 0) return src.slice(open, i + 1);
  }
  return src.slice(open);
};

const LAUNCH = /\.(launch|launchPersistentContext|launchServer)\(/g;
const faults = [];
let launches = 0;
for (const file of files) {
  const src = readFileSync(file, "utf8");
  for (const m of src.matchAll(LAUNCH)) {
    launches++;
    const text = callText(src, m.index + m[0].length - 1);
    if (/\bSEALED(_LAUNCH)?\b|--host-resolver-rules/.test(text)) continue;
    const line = src.slice(0, m.index).split("\n").length;
    faults.push(`${relative(root, file)}:${line}: ${src.split("\n")[line - 1].trim().slice(0, 120)}`);
  }
}
if (faults.length) {
  console.error(`check-trials-sealed: ${faults.length} of ${launches} browser launches under trials/ aren't sealed (add ...SEALED(<the hosts the trial serves for real>) from trials/lib.mjs to the launch's args):`);
  for (const f of faults) console.error(`  ${f}`);
  process.exit(1);
}
console.log(`check-trials-sealed: all ${launches} browser launches in ${files.length} files under trials/ are sealed`);
