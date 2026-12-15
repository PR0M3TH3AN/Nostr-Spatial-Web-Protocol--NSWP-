import { WORLD_KIND, encodeNaddr, getTagValue, queryRelays, DEFAULT_RELAYS, type NostrEvent } from "@nswp/core";
import { openPost } from "./cloud.js";
import entries from "../door/catalog.json";

export const publisher = "1ebcbe55ca4870feb5a864fa57d041b4e2980c927771c70d9e8cffbaa91f1396";
export const origin = "https://forge.bitblocks.network";
import { policyTag, type Policy } from "./policy.js";
export type Door = Policy & {
  slug: string;
  name: string;
  kit: string;
  summary: string;
  post: string;
  root: string;
  world: string;
  author: string;
};
export const catalog = entries as Door[];
export const doorAt = (path: string) => catalog.find((row) => "/" + row.slug === path);
export async function verifyLevel(row: Door, event: NostrEvent) {
  if (
    !/^[a-z][a-z0-9-]{1,38}$/.test(row.slug) ||
    event?.id !== row.post ||
    event.pubkey !== row.author ||
    !Array.isArray(event.tags) ||
    !event.tags.some((t) => t[0] === "t" && t[1] === "forge") ||
    event.tags.filter((t) => t[0] === "forge-door").length !== 1 ||
    !event.tags.some((t) => JSON.stringify(t) === JSON.stringify(policyTag(row))) ||
    getTagValue(event, "x") !== row.root
  )
    throw Error("Unapproved Forge post or door options.");
  const doc = await openPost(event);
  if (doc.info.world !== row.world || doc.info.name !== row.name || doc.info.root !== row.root) throw Error("Wrong Forge level.");
  const saved = doc.recipe.studio?.visitors;
  if (saved && JSON.stringify(policyTag(saved)) !== JSON.stringify(policyTag(row)))
    throw Error("Visitor settings differ from the reviewed door.");
  return doc;
}
// Read the exact public event from its immutable site mirror. A relay can
// replace an unavailable mirror, never the agreed author, options or hash.
export async function readLevel(row: Door) {
  try {
    const r = await fetch("/posts/" + row.post + ".json", { redirect: "error", signal: AbortSignal.timeout(7000) });
    if (!r.ok) throw Error();
    const text = await r.text();
    if (text.length > 48000) throw Error();
    return await verifyLevel(row, JSON.parse(text));
  } catch {
    const { events } = await queryRelays(DEFAULT_RELAYS, { ids: [row.post], authors: [row.author], kinds: [1] });
    const event = events.find((e) => e.id === row.post);
    if (!event) throw Error("Forge could not verify this post. Reload to retry.");
    return verifyLevel(row, event);
  }
}

// Only the reviewed catalog can select a room. The kit keeps the real
// host on the crossing card and carries the visitor through the Airlock.
export function visit(kit: import("../../shared/world.js").WorldKit, door: Door, edit = false) {
  const naddr = encodeNaddr({
    identifier: edit ? "forge" : "forge-" + door.slug,
    kind: WORLD_KIND,
    pubkey: publisher,
    relays: DEFAULT_RELAYS.slice(0, 2),
  });
  // Keep the signed editor URL intact. Airlocks prefer its address to any query supplied by a link.
  if (edit) kit.visitWorld?.(origin + "/", "The Forge", naddr, "edit-" + door.slug);
  else kit.visitWorld?.(origin + "/" + door.slug, door.name, naddr);
}
