import {doorDetails,type DoorDetails} from "./door-details.js";
import { DEFAULT_RELAYS, getTagValue, queryRelays, type NostrEvent } from "@nswp/core";
import { askOwn } from "../../../packages/sdk/src/relay-book.js";
import { newest, inspectPost, openPost } from "./cloud.js";
import { catalog, publisher, readLevel, type Door } from "./doors.js";
import type { Document } from "./library.js";
import { stillThere, takenDown, within } from "./taken-down.js";

export type Listing = {
  author: string;
  world: string;
  root: string;
  post: string;
  name: string;
  category: string;
  date: number;
  door?: Door;
  details?:DoorDetails;
  candidate: boolean;
  tiles?: import("./release-codec.js").Release;
  /** The post itself, where it was read from one. */
  event?: NostrEvent;
  read: () => Promise<Document & {details?: DoorDetails}>;
};
export type Feed = "Official" | "Community" | "My posts";
export function listed(doors: Door[] = catalog): Listing[] {
  return doors.map((door) => ({
    ...door,
    door,
    category: door.kit,
    date: door.published ?? 0,
    candidate: true,
    read: () => readLevel(door),
  }));
}
export const identity = (r: Listing) => r.author + "/" + r.world;
export function results(
  rows: Listing[],
  feed: Feed,
  who: string | null,
  search: string,
  category: string,
  rating?: (row: Listing) => number,
) {
  const latest = new Map<string, Listing>();
  for (const row of rows) {
    if ((feed === "Official" && row.author !== publisher) || (feed === "My posts" && row.author !== who)) continue;
    const key = identity(row),
      old = latest.get(key);
    if (!old || row.date > old.date || (row.date === old.date && row.post < old.post)) latest.set(key, row);
  }
  const q = search
    .trim()
    .toLowerCase()
    .replace(/^#forge\s*/, "");
  return [...latest.values()]
    .filter(
      (row) =>
        (!category || (category === "Doors" ? !!row.door : category === row.category)) &&
        [row.name, row.category, row.author, row.door?.summary ?? row.details?.summary ?? ""].join(" ").toLowerCase().includes(q),
    )
    .sort((a, b) => (rating ? rating(b) - rating(a) : 0) || b.date - a.date || a.name.localeCompare(b.name));
}

// A public recipe grants no right to travel. Only rows in the site release,
// checked against the signed announcement and the origin at build time, have doors.
export async function scan(events: NostrEvent[], doors: Door[], current: () => boolean) {
  const rows: Listing[] = [],
    seen = new Set<string>();
  const reviewed = new Map(doors.map((d) => [d.post, d]));
  for (const e of events.sort(newest).slice(0, 96)) {
    if (!current()) break;
    if (
      e.tags.some((t) => t[0] === "content-warning") ||
      e.created_at > Date.now() / 1000 + 60 ||
      !e.tags.some((t) => t[0] === "t" && t[1] === "forge") ||
      !e.tags.some((t) => t[0] === "forge-v1") ||
      seen.has(e.pubkey + "/" + getTagValue(e, "d")?.slice(6))
    )
      continue;
    try {
      const { info, recipe, tiles } = await inspectPost(e);
      const door = reviewed.get(e.id);
      const s = recipe?.studio;
      const category =
        door?.kit ??
        (!recipe ? "Blossom" : s?.zones?.some(p=>p.kind!=="boundary") || s?.signs?.some((p) => p.action !== "none")
          ? "Interactive"
          : s?.blocks.length
            ? "Architecture"
            : s?.plants?.length || s?.marks?.length
              ? "Nature"
              : "Terrain");
      const row: Listing = {
        author: e.pubkey,
        world: info.world,
        root: info.root,
        post: e.id,
        name: info.name,
        category,
        date: e.created_at,
        door,
        details:doorDetails(e),
        candidate: e.tags.some((t) => t[0] === "forge-door"),
        tiles,
        event: e,
        // The list may not have waited for the answer.
        read: async () => { if (!door) await stillThere(e); return openPost(e); },
      };
      seen.add(identity(row));
      rows.push(row);
    } catch {
      /* A broken revision must not displace an older verified one. */
    }
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  return rows;
}
/** `gone`: told of each post that its maker took down. */
export async function publicFeed(feed: Feed, who: string | null, current: () => boolean, gone?: (e: NostrEvent) => void) {
  const filter = { kinds: [1], "#t": ["forge"], limit: 64 };
  const author = feed === "Official" ? publisher : feed === "My posts" ? who : null;
  if (feed === "My posts" && !author) return [];
  const request = author
    ? askOwn({ ...filter, authors: [author] }, author, { usual: DEFAULT_RELAYS })
    : queryRelays(DEFAULT_RELAYS, filter);
  const events = (await request).events.sort(newest).slice(0, 96);
  // Read meanwhile. Only where something was taken down is it read again: an older post of that world may still stand.
  const [rows, old] = await Promise.all([scan([...events], catalog, current), within(takenDown(events))]);
  if (!old.size || !current()) return rows;
  for (const e of events) if (old.has(e.id)) gone?.(e);
  return scan(events.filter((e) => !old.has(e.id)), catalog, current);
}
