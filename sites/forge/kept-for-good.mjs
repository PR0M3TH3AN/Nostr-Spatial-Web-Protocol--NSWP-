// The rules that let a browser keep a folder's files for good, each file by its name: exactly those that are in this build
// (BitPortal's `keepForGood`, its scripts/kept-for-good.mjs). Vercel sends a rule's headers with "not found" too, and a
// browser keeps that answer as long as it is told to: somebody who once met a missing file would stay without it for a
// year after it was back, reload or not. A file that isn't in the build is under no rule here, so it is asked for again.
// Only for files named by what is in them.
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

export const KEPT_FOR_GOOD = "public, max-age=31536000, immutable";
/** The longest one rule's address is written, so many files make several rules and none that is huge. */
const SOURCE_MOST = 1000;
/** `named`: what a file's name must look like to be kept: its hash is in it. Others are left out. */
export function keepForGood(dir, folder, named) {
  const at = join(dir, folder), sources = [];
  let some = [];
  const write = () => { if (some.length) sources.push(`/${folder}/(${some.join("|")})`); some = []; };
  for (const name of existsSync(at) ? readdirSync(at).filter((n) => named.test(n)).sort() : []) {
    const plain = name.replace(/[^A-Za-z0-9_-]/g, "\\$&");
    if (some.join("|").length + plain.length > SOURCE_MOST) write();
    some.push(plain);
  }
  write();
  return sources.map((source) => ({ source, headers: [{ key: "Cache-Control", value: KEPT_FOR_GOOD }] }));
}
/** A script as esbuild names it, not its licence text: that one's words aren't in the hash. */
export const CHUNK = /^[A-Za-z0-9_-]+-[A-Z0-9]{8}\.js$/;
export const PREVIEW = /^[0-9a-f]{64}\.[a-z0-9]+$/;
/** The pictures of the walls' close-up layer. */
export const SHEETS = /^sheets-[0-9a-f]{16}\.bin$/;
