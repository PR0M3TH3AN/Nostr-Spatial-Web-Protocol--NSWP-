// The rifle's draft (sites/items/drafts.json) as a signed item that lies in the build's own files, for `--rifle-to-try=<origin>`.
// The key is made here and forgotten: nobody can sign a second one with it, and it is nobody's item. Nothing is sent anywhere.
import { buildItem, finalizeEvent, itemProblems, parseItem } from "@nswp/core";
import { createHash, randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export function rifleToTry(root, out, origin) {
  const items = join(root, "sites/items"), draft = readFileSync(join(items, "drafts.json"), "utf8");
  const item = JSON.parse(draft).find((i) => i.d === "rifle");
  mkdirSync(join(out, "items"), { recursive: true });
  const here = JSON.parse(JSON.stringify(item), (_key, value) => {
    const file = typeof value === "string" && /^https:\/\/[^/]+\/items\/(([0-9a-f]{64})\.[a-z0-9]+)$/.exec(value);
    if (!file) return value;
    const bytes = readFileSync(join(items, "models", file[1]));
    if (createHash("sha256").update(bytes).digest("hex") !== file[2]) throw Error("The rifle's file isn't what its name says: " + file[1]);
    writeFileSync(join(out, "items", file[1]), bytes);
    return `${origin}/items/${file[1]}`;
  });
  const template = buildItem({ ...here, now: Math.floor(Date.now() / 1000) });
  if (!template) throw Error("The rifle can't be an item: " + itemProblems(here).errors.join(" "));
  const event = finalizeEvent(template, randomBytes(32));
  if (!parseItem(event)) throw Error("The kit doesn't read the rifle's item.");
  return event;
}
