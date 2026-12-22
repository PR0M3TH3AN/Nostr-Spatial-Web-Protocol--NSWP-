/** Experimental event kinds. Not allocated by the NIPs process (spec §5.1, §22). */
export const WORLD_KIND = 37300;
export const AVATAR_KIND = 37301;
/** NIP-98 HTTP auth shape, reused for entry assertions (spec §4.4, Q3). */
export const ENTRY_ASSERTION_KIND = 27235;
/** NIP-51 curation sets, used for third-party world listings (spec §5.4). */
export const CURATION_SET_KIND = 30004;

export const SCHEMAS = {
  manifest: "nswp/manifest/0.3",
  portal: "nswp/portal/0.3",
  arrival: "nswp/arrival/0.3",
} as const;

/** Kit policy for hosts, independent of a world's scene and of headset comfort. */
export const VISITOR_DEFAULTS = Object.freeze({
  deskIntense: true,
  handPointers: false,
  notificationSounds: false,
});

export const WELL_KNOWN_PATH = "/.well-known/nswp.json";

/**
 * The version of the kit this code is: the library, the SDK, the engine
 * script and the Godot addon are built together and share it. It is the
 * spec's version, the newest heading in CHANGELOG.md, and a test keeps the
 * two the same. A world says it in its manifest (`kit`), so a visitor's
 * client can tell how old a world's controls are without loading the world
 * (protocol/01-worlds.md, "Which kit a world was built with").
 */
export const KIT_VERSION = "0.173.0";

/** A version as three numbers, or null for anything that isn't one. */
export function parseKitVersion(v: unknown): [number, number, number] | null {
  const m = typeof v === "string" ? /^(\d{1,4})\.(\d{1,4})\.(\d{1,4})$/.exec(v) : null;
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/**
 * How a world's kit stands beside the one a reader has: "same" (the same
 * release, give or take a fix), "older", "newer", or "unknown" when the world
 * doesn't say or what it says isn't a version. Only ever something to tell a
 * visitor or a world's owner. An older kit still works: a reader ignores what
 * it doesn't know, and that is what keeps old worlds open.
 */
export function kitAge(theirs: unknown, mine: string = KIT_VERSION): "same" | "older" | "newer" | "unknown" {
  const a = parseKitVersion(theirs);
  const b = parseKitVersion(mine);
  if (!a || !b) return "unknown";
  // A fix (the last number) isn't worth telling anyone about.
  const d = a[0] - b[0] || a[1] - b[1];
  return d === 0 ? "same" : d < 0 ? "older" : "newer";
}

export const MODES = ["2d", "inline-3d", "immersive-vr", "immersive-ar"] as const;
export const CAPABILITIES = [
  "webxr",
  "rooms",
  "multiplayer",
  "voice",
  "spatial-portals",
  "avatars",
  "entry-assertion",
  "payments",
  "home",
  // What a door can say a world offers (offers.ts): each a claim, like the rest, and said only by a world that does it.
  "saves",
  "scores",
  "achievements",
  "tips",
] as const;
/**
 * Who a world is for, as its maker says. `kids`: made for children. `general`:
 * not made for children, and nothing an adult would need warning about.
 * `adult`: not for anyone under age; what some call NSFW.
 */
export const AUDIENCES = ["kids", "general", "adult"] as const;
export type Audience = (typeof AUDIENCES)[number];
/**
 * What kind of place a world is, as its maker says: one word from a short closed list, so that a door, a list and
 * the Airlock can all say it the same way.
 *
 * `game`: there is something to win, beat or finish. `experience`: a place to walk through and look at. `social`:
 * made for meeting other people. `app`: a tool that does a job. `site`: mostly words and pictures to read.
 */
/**
 * What a world does with the things its visitors carry (protocol/17-items.md), as its maker says: one word from a
 * short closed list, so that a door and the Airlock can warn a visitor before they go in.
 *
 * `none`: nothing carried is drawn or works there. `allowed`: items work, and can affect other people; anyone
 * may mute them. `play`: items are part of the game, and nobody there is out of their reach.
 *
 * A world that says nothing is `allowed`: things can be carried anywhere unless a place turns them off, by
 * saying `none`.
 */
export const ITEM_RULES = ["none", "allowed", "play"] as const;

/**
 * Whether things are sold in worlds (docs/plans/selling-a-paid-item-and-skin.md; stage 2 of
 * docs/plans/selling-in-its-final-form.md, pretend sats). While false, nothing is: a thing whose own note says it is for
 * sale is shown, held and worn as any thing is, with no price and no "Buy", in the Three.js kit, the engine script and
 * Godot alike. Only a trial on this machine's own address may hand a world selling, against a sandbox. Turned on only at
 * the owner's word, and not before a world sells only through a platform its client names (the plan says so).
 */
export const SELLING_OPEN = false;
export type ItemsRule = (typeof ITEM_RULES)[number];
/**
 * A world's rule for items, as it may be used. Nothing said is `allowed`. A word that isn't on the list is `none`:
 * a place that said something this doesn't understand is taken to have turned them off, never on.
 */
export function cleanItemsRule(rule: unknown): ItemsRule {
  if (rule === undefined || rule === null) return "allowed";
  return typeof rule === "string" && (ITEM_RULES as readonly string[]).includes(rule) ? (rule as ItemsRule) : "none";
}

/**
 * Where a world may be found, as its maker says (protocol/01-worlds.md, "Found only through doors"): `open`, found
 * everywhere, as every world is that says nothing; `doors`, found only through doors, lists by its own key, a
 * visitor's own Saved Doors and history, and its exact address. The maker's wish, which a compliant client keeps;
 * not secrecy (discovery.ts).
 */
export const WORLD_DISCOVERY = ["open", "doors"] as const;
export type Discovery = (typeof WORLD_DISCOVERY)[number];

export const CATEGORIES = ["game", "experience", "social", "app", "site"] as const;
export type Category = (typeof CATEGORIES)[number];
const CATEGORY_WORDS: Record<Category, string> = { game: "A game", experience: "An experience", social: "A place to meet", app: "An app", site: "A site" };
/** A category as words for a visitor: "A game". Null for none, or one this doesn't know. */
export function categoryWords(category: unknown): string | null {
  return typeof category === "string" && (CATEGORIES as readonly string[]).includes(category) ? CATEGORY_WORDS[category as Category] : null;
}
export const COMFORT = {
  locomotion: ["stationary", "teleport", "smooth", "vehicle"],
  intensity: ["low", "medium", "high"],
  seated: ["supported", "required", "unsupported"],
} as const;
export const INPUTS = ["controllers", "hands", "gaze", "keyboard-mouse", "touch", "gamepad"] as const;
export const PERF_TIERS = ["mobile", "standalone", "desktop"] as const;
export const STATUSES = ["live", "beta", "maintenance", "retired"] as const;

/**
 * Kinds of preview a world can publish (spec §5.8, protocol/04-previews.md). `pano-soft` is a small, soft copy of the
 * `pano`, the same place from the same capture: what every door in a hall shows under its water at once, before (or
 * instead of) the full picture. A reader that doesn't know a type drops that preview and keeps the rest.
 */
export const PREVIEW_TYPES = ["pano", "flat", "pano-soft"] as const;
export type PreviewType = (typeof PREVIEW_TYPES)[number];
/** Ceilings a client enforces whatever a world claims (spec §5.8). */
export const PREVIEW_LIMITS = {
  pano: { width: 4096, height: 2048, bytes: 2 * 1024 * 1024 },
  flat: { width: 1920, height: 1080, bytes: 500 * 1024 },
  "pano-soft": { width: 256, height: 128, bytes: 16 * 1024 },
} as const;

export const LIMITS = {
  manifestBytes: 64 * 1024,
  arrivalChars: 16 * 1024,
  maxReceipts: 8,
  /** Keys a visitor's client may say they have blocked, in one arrival. */
  maxBlocked: 64,
  /** Keys a world may report as newly blocked, on one link. */
  maxBlockedOnLink: 16,
  maxIdLength: 128,
  maxTitleLength: 200,
  maxUrlLength: 2048,
  assertionTtlSec: 60,
  assertionFutureSkewSec: 10,
  minNonceLength: 16,
} as const;

export type Mode = (typeof MODES)[number];
export type Capability = (typeof CAPABILITIES)[number];
export type Locomotion = (typeof COMFORT.locomotion)[number];
export type Intensity = (typeof COMFORT.intensity)[number];
export type Seated = (typeof COMFORT.seated)[number];
export type Input = (typeof INPUTS)[number];
export type PerfTier = (typeof PERF_TIERS)[number];
export type Status = (typeof STATUSES)[number];
