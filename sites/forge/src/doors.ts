import { parseManifest, parseWorldEvent, verifyEvent, verifyOrigin, isHex64 } from "@nswp/core";
import { validId } from "./library.js";
import { WORLD_KIND, encodeNaddr, getTagValue, queryRelays, DEFAULT_RELAYS, type NostrEvent } from "@nswp/core";
import { BlossomTiles } from "./blossom-tiles.js";
import { inspectPost } from "./cloud.js";
import { entrance, type Spawn } from "./entities.js";
import { doorDetails } from "./door-details.js";
import { canonical } from "./voxel/canonical.js";
import entries from "../door/catalog.json";
declare const __forgeDates: Record<string, number>;

export const publisher = "1ebcbe55ca4870feb5a864fa57d041b4e2980c927771c70d9e8cffbaa91f1396";
export const origin = "https://forge.bitblocks.network";
import { policyTag, type Policy } from "./policy.js";
export type Door = Policy & {
  published?: number;
  spawn?: Spawn;
  slug: string;
  name: string;
  kit: string;
  summary: string;
  post: string;
  root: string;
  world: string;
  author: string;
};
export const catalog: Door[] = (entries as Door[]).map((d) => ({
  ...d,
  published: typeof __forgeDates === "undefined" ? 0 : __forgeDates[d.post],
}));
export const doorAt = (path: string) => catalog.find((row) => "/" + row.slug === path);
export async function verifyLevel(row: Door, event: NostrEvent, play=false) {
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
  const post=await inspectPost(event);
  const doc=play && post.tiles ? await BlossomTiles.start(post.tiles) : {...await post.read(),stream:undefined};
  if (doc.info.world !== row.world || doc.info.name !== row.name || doc.info.root !== row.root)
    throw Error("Wrong Forge level.");
  if (canonical(entrance(doc.recipe.studio?.entities)) !== canonical(row.spawn ?? entrance()))
    throw Error("The reviewed entrance differs from the signed world.");
  const saved = doc.recipe.studio?.visitors;
  if (saved && JSON.stringify(policyTag(saved)) !== JSON.stringify(policyTag(row)))
    throw Error("Visitor settings differ from the reviewed door.");
  return {...doc,details:doorDetails(event)};
}
// Read the exact public event from its immutable site mirror. A relay can
// replace an unavailable mirror, never the agreed author, options or hash.
export async function readLevel(row: Door, play=false) {
  try {
    const r = await fetch("/posts/" + row.post + ".json", { redirect: "error", signal: AbortSignal.timeout(7000) });
    if (!r.ok) throw Error();
    const text = await r.text();
    if (text.length > 48000) throw Error();
    return await verifyLevel(row, JSON.parse(text),play);
  } catch {
    const { events } = await queryRelays(DEFAULT_RELAYS, { ids: [row.post], authors: [row.author], kinds: [1] });
    const event = events.find((e) => e.id === row.post);
    if (!event) throw Error("Forge could not verify this post. Reload to retry.");
    return verifyLevel(row, event,play);
  }
}

// Only the reviewed catalog can select a room. The kit keeps the real
// host on the crossing card and carries the visitor through the Airlock.
export function visit(kit: import("../../shared/world.js").WorldKit, door: Door, edit = false) {
  const naddr = encodeNaddr({
    identifier: edit ? "forge" : "forge-" + door.slug,
    kind: WORLD_KIND,
    pubkey: publisher,
    // BitRelay, and two others.
    relays: DEFAULT_RELAYS.slice(0, 3),
  });
  // Keep the signed editor URL intact. Airlocks prefer its address to any query supplied by a link.
  if (edit) kit.visitWorld?.(origin + "/", "The Forge", naddr, "edit-" + door.slug);
  else kit.visitWorld?.(origin + "/" + door.slug, door.name, naddr);
}

// Refresh an already-open editor after a host release. An author cannot
// promote a post to a travel destination, even by copying every public tag.
export function approvedDoors(index: unknown, manifest: unknown): Door[] {
  const parsed = parseManifest(manifest);
  if (!parsed.ok || !Array.isArray(index) || index.length > 128) throw Error("Invalid Forge index");
  const out: Door[] = [];
  for (const { row, event } of index) {
    if (!verifyEvent(event) || event.pubkey !== publisher || event.kind !== WORLD_KIND) continue;
    const w = parseWorldEvent(event);
    if (
      !w.ok ||
      !row ||
      !/^[a-z][a-z0-9-]{1,38}$/.test(row.slug) ||
      w.value.url !== origin + "/" + row.slug ||
      w.value.d !== "forge-" + row.slug ||
      w.value.audience !== "general" ||
      w.value.contentWarning !== undefined ||
      !w.value.topics.includes("forge") ||
      w.value.title !== row.name ||
      !verifyOrigin(w.value, parsed.value, origin + "/.well-known/nswp.json").verified ||
      !isHex64(row.author) ||
      !isHex64(row.post) ||
      !isHex64(row.root) ||
      !validId(row.world) ||
      typeof row.kit !== "string" ||
      row.kit.length > 48 ||
      !Number.isSafeInteger(row.published) ||
      getTagValue(event, "e") !== row.post ||
      getTagValue(event, "x") !== row.root ||
      !event.tags.some((t) => JSON.stringify(t) === JSON.stringify(policyTag(row)))
    )
      continue;
    out.push({ ...row, summary: w.value.summary ?? "" });
  }
  return out;
}
export async function currentDoors() {
  const json = async (path: string) => {
    const r = await fetch(path, { cache: "no-cache", redirect: "error", signal: AbortSignal.timeout(4500) });
    if (!r.ok) throw Error("Unavailable");
    const text = await r.text();
    if (text.length > 512 * 1024) throw Error("Oversized index");
    return JSON.parse(text);
  };
  const [index, manifest] = await Promise.all([json("/forge-doors.json"), json("/.well-known/nswp.json")]);
  const rows = approvedDoors(index, manifest);
  if (rows.length !== index.length) throw Error("Could not verify every door");
  return rows;
}
