// The rifle's draft (sites/items/drafts.json) as a signed item that lies in the build's own files, for `--rifle-to-try=<address>`.
// The key is made here and forgotten: nobody can sign a second one with it, and it is nobody's item. Nothing is sent anywhere.
import { buildItem, finalizeEvent, itemProblems, parseItem } from "@nswp/core";
import { createHash, randomBytes } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export function rifleToTry(root, out, at) {
  const items = join(root, "sites/items"), draft = readFileSync(join(items, "drafts.json"), "utf8");
  const item = JSON.parse(draft).find((i) => i.d === "rifle");
  mkdirSync(join(out, "items"), { recursive: true });
  const here = JSON.parse(JSON.stringify(item), (_key, value) => {
    const file = typeof value === "string" && /^https:\/\/[^/]+\/items\/(([0-9a-f]{64})\.[a-z0-9]+)$/.exec(value);
    if (!file) return value;
    const bytes = readFileSync(join(items, "models", file[1]));
    if (createHash("sha256").update(bytes).digest("hex") !== file[2]) throw Error("The rifle's file isn't what its name says: " + file[1]);
    writeFileSync(join(out, "items", file[1]), bytes);
    return `${at}items/${file[1]}`;
  });
  const template = buildItem({ ...here, now: Math.floor(Date.now() / 1000) });
  if (!template) throw Error("The rifle can't be an item: " + itemProblems(here).errors.join(" "));
  const event = finalizeEvent(template, randomBytes(32));
  if (!parseItem(event)) throw Error("The kit doesn't read the rifle's item.");
  return { at, note: event };
}

/**
 * The build in a folder of its own, beside a preview that stays as it is. Most of its files are asked for beside its page already. The few that
 * are asked for from the top of the site ("/tour-guard.json") are sent to the folder by a first script, for names this build has.
 * Gives the rules its files need, each under the folder: for that preview's vercel.json, after its own. They are written beside the folder too.
 */
export function beside(out, folder, headers) {
  const own = [...readdirSync(out), "nswp-build.json"];
  writeFileSync(join(out, "beside.js"), `const own = new Set(${JSON.stringify(own)});
const here = (url) => { const u = new URL(url instanceof Request ? url.url : url, document.baseURI); return u.origin === location.origin && own.has(u.pathname.split("/")[1]) ? new URL("/${folder}" + u.pathname + u.search, u).href : null; };
const { fetch: ask, Worker: Work } = window;
window.fetch = (url, how) => { const at = here(url); return at && !(url instanceof Request) ? ask(at, how) : ask(url, how); };
window.Worker = class extends Work { constructor(url, how) { super(here(url) ?? url, how); } };
`);
  const page = join(out, "index.html");
  writeFileSync(page, readFileSync(page, "utf8").replace('<script type="module" src="./saving-door.js', '<script src="./beside.js"></script>\n<script type="module" src="./saving-door.js'));
  if (!readFileSync(page, "utf8").includes("beside.js")) throw Error("The page has no place for its first script.");
  const rules = headers.map((rule) => ({ ...rule, source: `/${folder}${rule.source}` }));
  rmSync(join(out, "vercel.json"));
  writeFileSync(join(out, "..", "vercel.json"), JSON.stringify({ headers: [...headers.slice(0, 1), ...rules] }, null, 2) + "\n");
  return rules;
}
