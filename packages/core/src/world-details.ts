/**
 * A world's details: everything its store page shows, on BitPortal's site and in the panel a door opens in a world
 * alike, from one signed announcement (kind 37300) and the listings it is entered by (docs/plans/
 * door-title-and-world-details.md, step 3; docs/backlog/world-library-and-store-page.md). One model, so the two never
 * say different things. Pure: it fetches nothing. Whoever shows it has already read the announcement
 * (`parseWorldEvent`), checked whether it is Verified (`verifyOrigin`), and read its listings (`readListing`).
 */
import type { Audience, Category } from "./constants.js";
import type { Listing } from "./listing.js";
import { audienceOf, type Preview, type World, type WorldComfort } from "./world.js";
import { isVideo, type WorldLogo, type WorldMedia } from "./world-media.js";

/** One thing a world's gallery shows, in order: its 360° picture (or its flat one) first, then its pictures and clips. */
export type DetailsShown =
  | { kind: "pano" | "flat"; preview: Preview; alt: string }
  | { kind: "picture" | "clip"; media: WorldMedia; alt: string };

/** One way into a paid world: a listing it names, as its seller signed it. */
export interface DetailsPrice {
  /** The listing's coordinate, which Buy hands to the visitor's sign-in address. */
  coordinate: string;
  /** Its name, in the seller's words. */
  name: string;
  sats: number;
  /** How long it lasts, in seconds; null for good. */
  term: number | null;
}

/** What a world costs: free, or the listings it is entered by (cheapest first). `known: false` while none could be read. */
export type DetailsCost = { free: true } | { free: false; known: boolean; prices: DetailsPrice[] };

/** Where a world can be played, for a library's filters: from its modes and its inputs. */
export interface DetailsPlays {
  desktop: boolean;
  mobile: boolean;
  vr: boolean;
}

export interface WorldDetails {
  /** `37300:<pubkey>:<d>`, where the announcement had a key. */
  coordinate?: string;
  pubkey?: string;
  /** Where Play (or Enter) goes: the announcement's own `r`. */
  url: string;
  title: string;
  summary?: string;
  /** Its description, Markdown as its maker wrote it. Shown as text a reader formats, never as markup it runs. */
  description: string;
  /** Whose words these are: its own only where Verified (docs/backlog/the-door-card.md). */
  verified: boolean;
  /** The line that says whose words they are, to be shown with them. */
  whose: string;
  logo?: WorldLogo;
  logoModel?: WorldLogo;
  /** Its gallery, in order: the door's picture first, then its pictures and clips. */
  gallery: DetailsShown[];
  /** A content-warned world's gallery is shown only once the visitor presses for it, as its door's picture is. */
  heldBehindPress: boolean;
  contentWarning?: string;
  /** Who it is for, as a careful reader takes it (`audienceOf`). */
  audience: Audience | "unrated";
  category?: Category;
  modes: string[];
  plays: DetailsPlays;
  inputs: string[];
  comfort: WorldComfort;
  /** The weakest device it targets: `mobile`, `standalone` or `desktop`. */
  perf?: string;
  topics: string[];
  /** It has rooms where visitors meet (its `rooms`, `multiplayer` or `voice`). */
  together: boolean;
  /** `live`, `beta`, `maintenance` or `retired`. */
  status: string;
  cost: DetailsCost;
  /** When its announcement was signed, in seconds: for "new" sorting. */
  createdAt: number;
}

const hostOf = (url: string): string => {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
};

/** Where a world can be played: VR from its modes; a desk from a 2D or in-page mode (or none said); a phone from touch or a phone-sized target. */
export function playsOf(w: Pick<World, "modes" | "inputs" | "perf">): DetailsPlays {
  const modes = w.modes;
  return {
    desktop: modes.length === 0 || modes.includes("inline-3d") || modes.includes("2d"),
    mobile: w.inputs.includes("touch") || w.perf === "mobile",
    vr: modes.includes("immersive-vr") || modes.includes("immersive-ar"),
  };
}

/**
 * What a world costs, from the listings it names (NSWP-01, "A paid world"): only those really read (`readListing`) and
 * for this world (or saying for nothing), cheapest first. One that names listings none of which could be read is
 * paid with its price not known: never shown as free.
 */
export function costOf(w: Pick<World, "access" | "coordinate">, listings: ReadonlyMap<string, Listing> | readonly Listing[] = []): DetailsCost {
  if (!w.access?.length) return { free: true };
  const by = new Map(Array.isArray(listings) ? (listings as readonly Listing[]).map((l) => [l.coordinate, l]) : (listings as ReadonlyMap<string, Listing>));
  const prices: DetailsPrice[] = [];
  for (const coordinate of w.access) {
    const l = by.get(coordinate);
    if (!l || (l.for && w.coordinate && l.for !== w.coordinate)) continue;
    prices.push({ coordinate, name: l.name, sats: l.sats, term: l.term });
  }
  prices.sort((a, b) => a.sats - b.sats || a.coordinate.localeCompare(b.coordinate));
  return { free: false, known: prices.length > 0, prices };
}

/**
 * A world's details from its announcement, as read (`parseWorldEvent`), whether it is Verified, and its listings as
 * read. Its own words are said to be its own only where Verified; otherwise they are said to be its announcement's,
 * for the host it names, unverified.
 */
export function worldDetails(world: World, o: { verified?: boolean; listings?: ReadonlyMap<string, Listing> | readonly Listing[] } = {}): WorldDetails {
  const verified = o.verified === true;
  const door = world.previews.find((p) => p.type === "pano") ?? world.previews.find((p) => p.type === "flat");
  const gallery: DetailsShown[] = [];
  if (door) gallery.push({ kind: door.type === "flat" ? "flat" : "pano", preview: door, alt: `The view into ${world.title}` });
  for (const m of world.media ?? []) gallery.push({ kind: isVideo(m) ? "clip" : "picture", media: m, alt: m.alt });
  const d: WorldDetails = {
    url: world.url,
    title: world.title,
    description: world.description,
    verified,
    whose: verified ? `As ${world.title} describes itself` : `As announced for ${hostOf(world.url)}, not verified`,
    gallery,
    heldBehindPress: world.contentWarning !== undefined,
    audience: audienceOf(world),
    modes: [...world.modes],
    plays: playsOf(world),
    inputs: [...world.inputs],
    comfort: { ...world.comfort },
    topics: [...world.topics],
    together: world.capabilities.some((c) => c === "rooms" || c === "multiplayer" || c === "voice"),
    status: world.status,
    cost: costOf(world, o.listings),
    createdAt: world.createdAt,
  };
  if (world.coordinate) d.coordinate = world.coordinate;
  if (world.pubkey) d.pubkey = world.pubkey;
  if (world.summary) d.summary = world.summary;
  if (world.logo) d.logo = world.logo;
  if (world.logoModel) d.logoModel = world.logoModel;
  if (world.contentWarning !== undefined) d.contentWarning = world.contentWarning;
  if (world.category) d.category = world.category;
  if (world.perf) d.perf = world.perf;
  return d;
}
