/** Spatial World Announcements (spec §5). */
import {
  AUDIENCES,
  CAPABILITIES,
  CATEGORIES,
  COMFORT,
  WORLD_DISCOVERY,
  INPUTS,
  LIMITS,
  MODES,
  PREVIEW_LIMITS,
  PREVIEW_TYPES,
  PERF_TIERS,
  STATUSES,
  WELL_KNOWN_PATH,
  WORLD_KIND,
  ITEM_RULES,
  type Audience,
  type Category,
  type Discovery,
  type ItemsRule,
} from "./constants.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import type { PreviewType } from "./constants.js";
import { isHttpsUrl, normalizeUrl } from "./destination.js";
import { getTags, hasEventShape, isHex64, nowSeconds, type EventTemplate } from "./event.js";
import { coordinate } from "./nip19.js";
import { ACCESS_MOST } from "./listing.js";
import { cleanItemLists, ITEMS_LISTED_MOST } from "./item-lists.js";
import { cleanStock, STOCK_TAG } from "./stock.js";
import { cleanListing, listingSeller } from "./receipt.js";
import { Collector, type Result } from "./result.js";
import { readLogos, readMedia, worldMediaTags, type WorldLogo, type WorldMedia } from "./world-media.js";

export interface WorldComfort {
  locomotion?: string;
  intensity?: string;
  seated?: string;
}

/** The view through a portal: a still image of the world, fetched by hash (spec §5.8). */
export interface Preview {
  url: string;
  type: PreviewType;
  /** SHA-256 of the file, lowercase hex. Clients check the bytes against it. */
  sha256: string;
  width?: number;
  height?: number;
}

export interface WorldInput {
  d: string;
  title: string;
  url: string;
  summary?: string;
  description?: string;
  image?: { url: string; dimensions?: string };
  previews?: Preview[];
  /** Its 2D logo, over its doors and in its details (world-media.ts): png or webp, at most 1024 × 512 and 256 KB. */
  logo?: WorldLogo;
  /** Its 3D logo: a glb, read and counted as an item's model is, at most 1 MB. */
  logoModel?: WorldLogo;
  /** Its pictures and clips, in the order they are shown, at most 12 (world-media.ts). */
  media?: WorldMedia[];
  modes?: string[];
  capabilities?: string[];
  comfort?: WorldComfort;
  inputs?: string[];
  perf?: string;
  topics?: string[];
  /** ISO-639-1 codes. */
  languages?: string[];
  /** `true` for a warning with no reason. */
  contentWarning?: string | true;
  /** Who it is for: `kids`, `general` or `adult`. An adult world is given a content warning if it has none. */
  audience?: Audience;
  /** What kind of place it is: one of `CATEGORIES`. */
  category?: Category;
  /** What it does with the things visitors carry: one of `ITEM_RULES`. Left out, they work there (`allowed`); `none` turns them off. */
  items?: ItemsRule;
  /** Only these items work here: each an item's coordinate or a maker's key (item-lists.ts). At most `ITEMS_LISTED_MOST`. */
  items_only?: string[];
  /** Every item works here but these: each an item's coordinate or a maker's key. At most `ITEMS_LISTED_MOST`. */
  items_refused?: string[];
  /**
   * The paid things it sells as a shop (stock.ts): each a thing's coordinate or a maker's key. At most
   * `ITEMS_LISTED_MOST`. Its own list, apart from `items_only`.
   */
  stock?: string[];
  status?: string;
  /** Only when the manifest is not at the well-known path (it then can't verify). */
  manifest?: string;
  coCreators?: string[];
  /**
   * What this world is entered by, where it is paid: the coordinates of its listings (`30078:<pubkey>:<d>`), each
   * signed by the key that signs this announcement. Left out, the world is free.
   */
  access?: string | string[];
  /** It is by invitation: only people its owner invited may go in (its manifest says whose lists count). Written as `["by-invitation"]`. */
  byInvitation?: boolean;
  /**
   * Where it may be found (discovery.ts): `doors`, only through doors, lists by its own key, a visitor's own Saved
   * Doors and history, and its exact address. Left out or `open`, everywhere. Written as `["discovery", "doors"]`.
   */
  discovery?: Discovery;
  createdAt?: number;
  /** When it was first announced, in seconds: keep it as the announcement changes (`["published_at", …]`). */
  publishedAt?: number;
}

export interface World {
  /** `37300:<pubkey>:<d>` when the event has a pubkey. */
  coordinate?: string;
  pubkey?: string;
  d: string;
  title: string;
  url: string;
  summary?: string;
  description: string;
  image?: { url: string; dimensions?: string };
  /** At most one per type; anything invalid or over the ceilings is left out. */
  previews: Preview[];
  /** Its 2D logo, where it gives one that holds up (world-media.ts). */
  logo?: WorldLogo;
  /** Its 3D logo, where it gives one. Its file is still to be read and counted (`checkWorldFileBytes`). */
  logoModel?: WorldLogo;
  /** Its pictures and clips, in its order, at most 12: left out where it gives none that hold up. */
  media?: WorldMedia[];
  modes: string[];
  capabilities: string[];
  comfort: WorldComfort;
  inputs: string[];
  perf?: string;
  topics: string[];
  languages: string[];
  contentWarning?: string;
  /** Who its maker says it is for. Left out when they didn't say, or said something else. */
  audience?: Audience;
  /** What kind of place its maker says it is. Left out when they didn't say, or said something else. */
  category?: Category;
  /** What its maker says it does with the things visitors carry. Left out when they didn't say: then it is `allowed`. A word nobody knows is `none`. */
  items?: ItemsRule;
  /**
   * Only these items work there (`["items-only", …]`), each an item's coordinate or a maker's key: left out where it
   * named none. Present and empty where every entry was malformed, and then no item works there.
   */
  items_only?: string[];
  /** Every item works there but these (`["items-refused", …]`). Left out where it named none. */
  items_refused?: string[];
  /** The paid things it sells as a shop (`["stock", …]`, stock.ts). Left out where it named none. */
  stock?: string[];
  status: string;
  manifest?: string;
  coCreators: string[];
  /**
   * The listings this world is entered by, where it is paid (protocol/01-worlds.md, "A paid world"): each one a
   * listing's coordinate whose seller is the key that signed this announcement. Left out, the world is free.
   */
  access?: string[];
  /** Its announcement says it is by invitation (`["by-invitation"]`). Left out where it doesn't. */
  byInvitation?: true;
  /**
   * Its maker says it is found only through doors (`["discovery", "doors"]`, discovery.ts). Left out where it is found
   * everywhere (`open`, or nothing said). A word nobody knows is `doors`: a world is never shown in more places than
   * its maker asked.
   */
  discovery?: "doors";
  createdAt: number;
  /**
   * When it was first announced (`["published_at", …]`), kept as the announcement changes: what "newest" goes by. Left
   * out where it isn't said, or is said to be after this very announcement.
   */
  publishedAt?: number;
}

/**
 * How a reader that wants to be careful takes a world's word about itself.
 * `adult` when it says so, and also when it carries a content warning and
 * doesn't say who it is for: a warning with no audience is not a promise that
 * it is fit for everyone. `unrated` when it says nothing at all.
 *
 * This is the maker's own word. It keeps honest makers' worlds where they
 * belong; it does nothing about a maker who lies. That is what lists are for
 * (protocol/08-lists.md).
 */
export function audienceOf(w: Pick<World, "audience" | "contentWarning">): Audience | "unrated" {
  if (w.audience === "adult") return "adult";
  if (w.audience) return w.audience;
  return w.contentWarning !== undefined ? "adult" : "unrated";
}

/** Build an unsigned world announcement, tag-first (spec §5.2). */
export function buildWorldEvent(w: WorldInput): EventTemplate {
  const tags: string[][] = [
    ["d", w.d],
    ["title", w.title],
  ];
  if (w.summary) tags.push(["summary", w.summary]);
  tags.push(["r", w.url]);
  if (w.image) tags.push(w.image.dimensions ? ["image", w.image.url, w.image.dimensions] : ["image", w.image.url]);
  for (const p of w.previews ?? []) {
    tags.push(p.width && p.height ? ["preview", p.url, p.type, p.sha256, `${p.width}x${p.height}`] : ["preview", p.url, p.type, p.sha256]);
  }
  tags.push(...worldMediaTags(w));
  for (const m of w.modes ?? []) tags.push(["mode", m]);
  for (const c of w.capabilities ?? []) tags.push(["capability", c]);
  for (const key of ["locomotion", "intensity", "seated"] as const) {
    const v = w.comfort?.[key];
    if (v) tags.push(["comfort", key, v]);
  }
  for (const i of w.inputs ?? []) tags.push(["input", i]);
  if (w.perf) tags.push(["perf", w.perf]);
  for (const t of w.topics ?? []) tags.push(["t", t.toLowerCase()]);
  if (w.languages?.length) {
    tags.push(["L", "ISO-639-1"]);
    for (const l of w.languages) tags.push(["l", l, "ISO-639-1"]);
  }
  // An adult world always carries the warning other clients already understand (NIP-36).
  const warning = w.contentWarning ?? (w.audience === "adult" ? "adult" : undefined);
  if (warning !== undefined) tags.push(warning === true ? ["content-warning"] : ["content-warning", warning]);
  if (w.audience) tags.push(["audience", w.audience]);
  if (w.category) tags.push(["category", w.category]);
  // Whatever the world said, as it said it. One that says nothing has items (`allowed`), so turning them off
  // is something an announcement has to say.
  if (w.items) tags.push(["items", w.items]);
  // Its own lists, one tag for each entry, as written: `nswp sign-world` refuses one that is too long or malformed.
  for (const e of w.items_only ?? []) tags.push(["items-only", e]);
  for (const e of w.items_refused ?? []) tags.push(["items-refused", e]);
  // What it stocks as a shop (stock.ts), one tag for each entry, as written: `nswp sign-world` refuses a malformed one.
  for (const e of w.stock ?? []) tags.push([STOCK_TAG, e]);
  if (w.status) tags.push(["status", w.status]);
  if (w.manifest) tags.push(["manifest", w.manifest]);
  for (const p of w.coCreators ?? []) tags.push(["p", p, "", "co-creator"]);
  for (const listing of [w.access ?? []].flat()) tags.push(["a", listing, "", "access"]);
  if (w.byInvitation) tags.push(["by-invitation"]);
  // Only through doors, where its maker says so. `open` is what nothing says, so it is written only where it was asked for.
  if (w.discovery) tags.push(["discovery", w.discovery]);
  if (w.publishedAt !== undefined) tags.push(["published_at", String(w.publishedAt)]);
  tags.push(["alt", `Spatial world listing: ${w.title}`]);
  return { kind: WORLD_KIND, created_at: w.createdAt ?? nowSeconds(), tags, content: w.description ?? "" };
}

function single(c: Collector, tags: string[][], name: string, required: boolean): string | undefined {
  const found = tags.filter((t) => t[0] === name);
  if (found.length === 0) {
    if (required) c.error("missing_tag", `tags.${name}`, `Required tag "${name}" is missing.`);
    return undefined;
  }
  if (found.length > 1) c.error("duplicate_tag", `tags.${name}`, `Tag "${name}" must appear once, found ${found.length}.`);
  const v = found[0]![1];
  if (v === undefined || v === "") {
    c.error("empty_tag", `tags.${name}`, `Tag "${name}" has no value.`);
    return undefined;
  }
  return v;
}

function enumValues(c: Collector, tags: string[][], name: string, allowed: readonly string[]): string[] {
  const out: string[] = [];
  for (const t of getTags({ tags }, name)) {
    const v = t[1];
    if (!v) continue;
    if (!allowed.includes(v)) c.warn("unknown_value", `tags.${name}`, `Unknown ${name} "${v}" (ignored by clients that don't know it).`);
    if (!out.includes(v)) out.push(v);
  }
  return out;
}

export interface ParseWorldOptions {
  /** Require `id`, `pubkey` and `sig` fields (signature itself is checked by `verifyEvent`). */
  requireSigned?: boolean;
}

/** Validate a world announcement and return its structured form. */
export function parseWorldEvent(input: unknown, opts: ParseWorldOptions = {}): Result<World> {
  const c = new Collector();
  if (typeof input !== "object" || input === null) {
    c.error("not_an_event", "", "Expected a Nostr event object.");
    return c.result(null as never);
  }
  const e = input as Partial<EventTemplate> & { pubkey?: unknown };
  if (e.kind !== WORLD_KIND) c.error("wrong_kind", "kind", `Expected kind ${WORLD_KIND}, got ${String(e.kind)}.`);
  if (!Array.isArray(e.tags) || !e.tags.every((t) => Array.isArray(t) && t.every((x) => typeof x === "string"))) {
    c.error("invalid_tags", "tags", "tags must be an array of string arrays.");
    return c.result(null as never);
  }
  if (typeof e.content !== "string") c.error("invalid_content", "content", "content must be a string.");
  if (!Number.isInteger(e.created_at)) c.error("invalid_created_at", "created_at", "created_at must be an integer.");
  if (opts.requireSigned && !hasEventShape(input)) c.error("not_signed", "", "Expected a signed event with id, pubkey and sig.");
  const pubkey = isHex64(e.pubkey) ? e.pubkey : undefined;
  if (e.pubkey !== undefined && !pubkey) c.error("invalid_pubkey", "pubkey", "pubkey must be 64 lowercase hex characters.");
  const tags = e.tags;

  const d = single(c, tags, "d", true);
  if (d && d.length > LIMITS.maxIdLength) c.error("value_too_long", "tags.d", `d must be at most ${LIMITS.maxIdLength} characters.`);
  const title = single(c, tags, "title", true);
  if (title && title.length > LIMITS.maxTitleLength) c.warn("value_too_long", "tags.title", "title is unusually long.");
  const url = single(c, tags, "r", true);
  if (url && !isHttpsUrl(url)) c.error("url_not_https", "tags.r", "The entry URL (r) must be an https URL.");
  single(c, tags, "alt", true);
  const summary = single(c, tags, "summary", false);

  let image: World["image"];
  const imageTags = getTags({ tags }, "image");
  if (imageTags.length > 1) c.warn("duplicate_tag", "tags.image", "Only the first image tag is used.");
  if (imageTags[0]?.[1]) {
    if (isHttpsUrl(imageTags[0][1])) image = imageTags[0][2] ? { url: imageTags[0][1], dimensions: imageTags[0][2] } : { url: imageTags[0][1] };
    else c.warn("url_not_https", "tags.image", "The preview image must be an https URL; ignored.");
  }

  const previews: Preview[] = [];
  for (const t of getTags({ tags }, "preview")) {
    const [, pUrl, pType, pHash, pDims] = t;
    const drop = (code: string, message: string) => c.warn(code, "tags.preview", `${message} The preview is ignored.`);
    if (!pUrl || !isHttpsUrl(pUrl)) {
      drop("url_not_https", "A preview needs an https address.");
      continue;
    }
    if (!pType || !(PREVIEW_TYPES as readonly string[]).includes(pType)) {
      drop("unknown_value", `Unknown preview type "${pType ?? ""}".`);
      continue;
    }
    if (!isHex64(pHash)) {
      drop("preview_hash_missing", "A preview needs the SHA-256 of its file.");
      continue;
    }
    const type = pType as PreviewType;
    if (previews.some((p) => p.type === type)) {
      drop("duplicate_tag", `Only the first ${type} preview is used.`);
      continue;
    }
    const preview: Preview = { url: pUrl, type, sha256: pHash };
    const dims = pDims ? /^(\d{1,5})x(\d{1,5})$/.exec(pDims) : null;
    if (pDims && !dims) {
      drop("preview_dimensions_invalid", "Preview dimensions must look like 4096x2048.");
      continue;
    }
    if (dims) {
      preview.width = Number(dims[1]);
      preview.height = Number(dims[2]);
      const max = PREVIEW_LIMITS[type];
      if (preview.width > max.width || preview.height > max.height || preview.width === 0 || preview.height === 0) {
        drop("preview_too_large", `A ${type} preview may be at most ${max.width}x${max.height}.`);
        continue;
      }
      if ((type === "pano" || type === "pano-soft") && preview.width !== preview.height * 2) {
        drop("preview_not_panorama", `A ${type} preview must be twice as wide as it is tall.`);
        continue;
      }
    }
    previews.push(preview);
  }

  const logos = readLogos(c, tags);
  const media = readMedia(c, tags);

  const modes = enumValues(c, tags, "mode", MODES);
  const capabilities = enumValues(c, tags, "capability", CAPABILITIES);
  const inputs = enumValues(c, tags, "input", INPUTS);

  const comfort: WorldComfort = {};
  for (const t of getTags({ tags }, "comfort")) {
    const [, key, value] = t;
    if (!key || !value) {
      c.warn("malformed_tag", "tags.comfort", "comfort tags need a key and a value.");
      continue;
    }
    if (!(key in COMFORT)) {
      c.warn("unknown_value", "tags.comfort", `Unknown comfort key "${key}".`);
      continue;
    }
    const k = key as keyof typeof COMFORT;
    if (comfort[k] !== undefined) {
      c.error("duplicate_tag", `tags.comfort.${k}`, `comfort ${k} must appear once.`);
      continue;
    }
    if (!(COMFORT[k] as readonly string[]).includes(value)) c.warn("unknown_value", `tags.comfort.${k}`, `Unknown ${k} value "${value}".`);
    comfort[k] = value;
  }

  const perf = single(c, tags, "perf", false);
  if (perf && !(PERF_TIERS as readonly string[]).includes(perf)) c.warn("unknown_value", "tags.perf", `Unknown perf tier "${perf}".`);

  const status = single(c, tags, "status", false) ?? "live";
  if (!(STATUSES as readonly string[]).includes(status)) c.warn("unknown_value", "tags.status", `Unknown status "${status}".`);

  const topics = [...new Set(getTags({ tags }, "t").map((t) => (t[1] ?? "").toLowerCase()).filter(Boolean))];

  const namespaces = new Set(getTags({ tags }, "L").map((t) => t[1]));
  const languages: string[] = [];
  for (const t of getTags({ tags }, "l")) {
    const [, value, ns] = t;
    if (!value) continue;
    if (!ns || !namespaces.has(ns)) c.warn("label_namespace_missing", "tags.l", `Label "${value}" has no matching L namespace tag (NIP-32).`);
    if (ns === "ISO-639-1") languages.push(value);
  }

  const cw = getTags({ tags }, "content-warning")[0];
  const contentWarning = cw ? (cw[1] ?? "") : undefined;

  let audience: Audience | undefined;
  const said = getTags({ tags }, "audience")[0]?.[1];
  if (said !== undefined) {
    if ((AUDIENCES as readonly string[]).includes(said)) audience = said as Audience;
    else c.warn("unknown_audience", "tags.audience", `Unknown audience "${said}"; treated as not stated.`);
  }
  let category: Category | undefined;
  const kindOfPlace = getTags({ tags }, "category")[0]?.[1];
  if (kindOfPlace !== undefined) {
    if ((CATEGORIES as readonly string[]).includes(kindOfPlace)) category = kindOfPlace as Category;
    else c.warn("unknown_category", "tags.category", `Unknown category "${kindOfPlace}"; treated as not stated.`);
  }
  let items: ItemsRule | undefined;
  const carried = getTags({ tags }, "items")[0]?.[1];
  if (carried !== undefined) {
    if ((ITEM_RULES as readonly string[]).includes(carried)) items = carried as ItemsRule;
    else {
      // Something was said that this doesn't know: taken as turned off, never as the ordinary rule.
      items = "none";
      c.warn("unknown_items_rule", "tags.items", `Unknown rule for items "${carried}"; treated as none.`);
    }
  }
  // Its own lists of the items it takes (item-lists.ts). A malformed entry is skipped and counted, never read as
  // "every item"; past ITEMS_LISTED_MOST the rest are left out.
  const listed: Record<string, string[]> = {};
  for (const [tag, key] of [["items-only", "items_only"], ["items-refused", "items_refused"]] as const) {
    const said = getTags({ tags }, tag);
    if (said.length) listed[key] = said.map((t) => t[1] ?? "");
  }
  const itemLists = cleanItemLists(listed);
  if (itemLists.skipped) c.warn("items_list_entry_skipped", "tags.items-only", `${itemLists.skipped} entr${itemLists.skipped === 1 ? "y" : "ies"} in its lists of items ${itemLists.skipped === 1 ? "isn't" : "aren't"} an item's coordinate or a maker's key; skipped.`);
  if (itemLists.over) c.warn("items_list_too_long", "tags.items-only", `Its lists of items name more than ${ITEMS_LISTED_MOST} each; the ${itemLists.over} past that are left out.`);
  // What it stocks as a shop (stock.ts): read the same way, malformed entries skipped and counted.
  const stockSaid = getTags({ tags }, STOCK_TAG);
  const stocked = stockSaid.length ? cleanStock({ stock: stockSaid.map((t) => t[1] ?? "") }) : { skipped: 0, over: 0 };
  if (stocked.skipped) c.warn("stock_entry_skipped", "tags.stock", `${stocked.skipped} entr${stocked.skipped === 1 ? "y" : "ies"} in what it stocks ${stocked.skipped === 1 ? "isn't" : "aren't"} a thing's coordinate or a maker's key; skipped.`);
  if (stocked.over) c.warn("stock_too_long", "tags.stock", `It stocks more than ${ITEMS_LISTED_MOST}; the ${stocked.over} past that are left out.`);
  if (audience === "adult" && contentWarning === undefined) c.warn("adult_without_warning", "tags.audience", "An adult world should also carry a content-warning, which other clients read.");
  if (audience === "kids" && contentWarning !== undefined) c.warn("kids_with_warning", "tags.audience", "A world for kids carries a content warning. One of the two is wrong.");

  const manifest = single(c, tags, "manifest", false);
  if (manifest) {
    if (!isHttpsUrl(manifest)) c.warn("url_not_https", "tags.manifest", "The manifest tag must be an https URL; ignored.");
    else if (new URL(manifest).pathname !== WELL_KNOWN_PATH) {
      c.warn("manifest_not_well_known", "tags.manifest", "Only a manifest at /.well-known/nswp.json can verify the publisher.");
    }
  }

  const coCreators: string[] = [];
  for (const t of getTags({ tags }, "p")) {
    if (isHex64(t[1])) coCreators.push(t[1]);
    else c.warn("invalid_pubkey", "tags.p", "Ignoring a p tag that is not a 64-character hex pubkey.");
  }

  // What it is entered by, where it is paid: listings, each sold by the key that signed this. Anything else is
  // left out with a warning, and a world left with none is free: a paid door is never read out of a tag that
  // doesn't hold up.
  const access: string[] = [];
  for (const t of getTags({ tags }, "a")) {
    if (t[3] !== "access") continue;
    const listing = cleanListing(t[1]);
    if (!listing) c.warn("invalid_coordinate", "tags.a", "Ignoring an access tag that is not a listing's coordinate (30078:<pubkey>:<name>).");
    else if (pubkey && listingSeller(listing) !== pubkey) c.warn("access_not_own", "tags.a", "Ignoring an access listing that is sold by another key: a world is sold only by the key that announces it.");
    else if (access.includes(listing)) continue;
    else if (access.length >= ACCESS_MOST) c.warn("too_many_listings", "tags.a", `Only the first ${ACCESS_MOST} access listings are used.`);
    else access.push(listing);
  }

  // By invitation: one tag, with nothing after it. Anything after it is ignored, with a warning; the tag still says it.
  const invitation = getTags({ tags }, "by-invitation");
  if (invitation.length > 1) c.warn("duplicate_tag", "tags.by-invitation", "by-invitation appears more than once.");
  if (invitation.some((t) => t.length > 1)) c.warn("ignored_value", "tags.by-invitation", "by-invitation takes no value; what follows it is ignored.");

  // Where it may be found: any word but `open` is taken as `doors`, never as found everywhere.
  let doorsOnly = false;
  for (const t of getTags({ tags }, "discovery")) {
    const v = t[1];
    if (v === undefined || v === "") c.warn("empty_tag", "tags.discovery", "discovery has no value; treated as not stated (found everywhere).");
    else if (v === "doors") doorsOnly = true;
    else if (!(WORLD_DISCOVERY as readonly string[]).includes(v)) {
      doorsOnly = true;
      c.warn("unknown_discovery", "tags.discovery", `Unknown discovery "${v}"; treated as doors (found only through doors).`);
    }
  }

  const world: World = {
    d: d ?? "",
    title: title ?? "",
    url: url ? (normalizeUrl(url) ?? url) : "",
    description: typeof e.content === "string" ? e.content : "",
    previews,
    modes,
    capabilities,
    comfort,
    inputs,
    topics,
    languages,
    status,
    coCreators,
    createdAt: Number.isInteger(e.created_at) ? (e.created_at as number) : 0,
  };
  if (pubkey) {
    world.pubkey = pubkey;
    if (d) world.coordinate = coordinate({ kind: WORLD_KIND, pubkey, identifier: d });
  }
  const published = tags.find((t) => t[0] === "published_at")?.[1];
  if (published !== undefined) {
    const at = /^\d{1,12}$/.test(published) ? Number(published) : 0;
    if (at > 0 && at <= world.createdAt) world.publishedAt = at;
    else c.warn("invalid_published_at", "tags.published_at", "published_at must be a time in seconds, not after created_at; ignored.");
  }
  if (summary) world.summary = summary;
  if (image) world.image = image;
  if (logos.logo) world.logo = logos.logo;
  if (logos.logoModel) world.logoModel = logos.logoModel;
  if (media.length) world.media = media;
  if (perf) world.perf = perf;
  if (contentWarning !== undefined) world.contentWarning = contentWarning;
  if (audience) world.audience = audience;
  if (category) world.category = category;
  if (items) world.items = items;
  if (itemLists.lists.items_only) world.items_only = itemLists.lists.items_only;
  if (itemLists.lists.items_refused) world.items_refused = itemLists.lists.items_refused;
  if (stocked.stock?.length) world.stock = stocked.stock;
  if (manifest) world.manifest = manifest;
  if (access.length) world.access = access;
  if (invitation.length) world.byInvitation = true;
  if (doorsOnly) world.discovery = "doors";
  return c.result(world);
}

export type PreviewCheck = { ok: true } | { ok: false; code: "preview_too_large" | "preview_hash_mismatch"; message: string };

/**
 * Check a fetched preview file before showing it: it must be within the size
 * ceiling and must hash to what the signed announcement promised (spec §5.8).
 */
export function checkPreviewBytes(preview: Preview, bytes: Uint8Array): PreviewCheck {
  const max = PREVIEW_LIMITS[preview.type].bytes;
  if (bytes.length > max) return { ok: false, code: "preview_too_large", message: `The preview file is larger than ${max} bytes.` };
  if (bytesToHex(sha256(bytes)) !== preview.sha256) return { ok: false, code: "preview_hash_mismatch", message: "The preview file doesn't match the hash in the announcement." };
  return { ok: true };
}

/**
 * The picture a door to this world shows, which a world must have (protocol/04-previews.md): which kind it still
 * owes, or null when it has it. A place that can be stood in owes a `pano`, the 360° still a doorway is drawn
 * from. A place that is only an ordinary web page (every mode `2d`) has nowhere to stand, and may give a `flat`.
 *
 * This is for whoever makes or signs a world, and it is their tools that hold them to it. A reader never refuses
 * a world for having no picture: it draws a placeholder, as it always has, for the worlds made before this and
 * the sites that never announced themselves.
 */
export function doorPictureOwed(world: { modes?: readonly string[]; previews?: readonly { type: string }[] }): PreviewType | null {
  const has = (type: PreviewType) => (world.previews ?? []).some((p) => p.type === type);
  // A soft picture alone is not the picture: it is a small copy of one.
  if (has("pano")) return null;
  const onlyAPage = !!world.modes?.length && world.modes.every((m) => m === "2d");
  if (onlyAPage) return has("flat") ? null : "flat";
  return "pano";
}

/**
 * Whether a world with a 360° picture should also give its small, soft copy (`pano-soft`, protocol/04-previews.md):
 * true where it has a `pano` and no `pano-soft`. Not owed as the picture is: a world without one is signed, and its
 * doors show water over their colour, and its full picture near, where a client would show the soft one. Its maker's
 * tools say so, so the next capture makes one.
 */
export function softPictureMissing(world: { previews?: readonly { type: string }[] }): boolean {
  const types = (world.previews ?? []).map((p) => p.type);
  return types.includes("pano") && !types.includes("pano-soft");
}

/**
 * True when a preview is served from the world's own site. Such a preview must
 * not be fetched while the world is merely listed (spec §5.7, §5.8).
 */
export function previewOnWorldOrigin(world: { url: string }, preview: Preview): boolean {
  try {
    return new URL(preview.url).origin === new URL(world.url).origin;
  } catch {
    return true; // if in doubt, treat it as the world's own
  }
}
