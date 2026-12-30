/**
 * A thing that can be carried or placed: an item, as its maker describes it (protocol/17-items.md).
 *
 * An item is a signed description and the files it names: a model, a picture of it, and, where it does
 * something of its own, a script. The description says what the thing is. Where it is belongs to whoever holds
 * it, and what it does to anyone is decided by the world it is in.
 *
 * This file is the description: writing one, and reading one. It draws nothing, fetches nothing and runs
 * nothing. Every file an item names is named with its hash, so what is drawn or run is what its maker signed.
 */
import { cleanLine } from "./chat.js";
import { getTags, isHex64, type EventTemplate, type NostrEvent } from "./event.js";
import { ITEM_KIND } from "./layout.js";
import type { Issue } from "./result.js";
import { saleProblem, thingForSaleTags, type ItemSale } from "./selling-terms.js";
import { hypot3 } from "./hypot.js";

export const ITEM_LIMITS = {
  title: 60,
  summary: 280,
  /** No side of an item is longer than this, in metres. A file that is larger is scaled down to fit. */
  metres: 4,
  /** How many shapes its hit box may be made of, and how many moments may have an animation. */
  colliders: 8,
  clips: 16,
  /** The longest an address may be. */
  url: 300,
  /** How many sounds of its own it may name, and how many things it may send out. */
  sounds: 12,
  sends: 4,
  /** The most letters on one of its buttons. */
  label: 16,
  /** How many of its colours a holder may choose. */
  tints: 4,
  /** The longest a trail behind a thing sent out may be, in seconds of its flight. */
  trail: 0.6,
  /**
   * How it is held (`grip`, `carry`, `muzzle`; protocol/17-items.md, "Where it is held from"): at most two grips, a
   * point at most this far outside its box, and a grip's palm and fingers at least this many degrees apart.
   */
  grips: 2,
  gripReach: 0.1,
  gripApart: 30,
} as const;

/** A colour, as it is written: "#rrggbb". */
export const HEX = /^#[0-9a-f]{6}$/;

/**
 * A colour of the item that whoever holds it may choose: its name (which is also the name its model's material
 * goes by, as `tint:<slot>`), what a visitor is shown it as, and the colour it is until they choose.
 */
export interface ItemTint {
  slot: string;
  label: string;
  color: string;
}

/** A sound, or a thing an item sends out, is named by a short plain word. */
const PLAIN = /^[a-z][a-z0-9-]{0,23}$/;

/**
 * A thing an item may send out: a dart, a ball. It is a shape of its own, and it says, by name, which of the
 * item's sounds go with what happens to it. What it does to a person it reaches is said apart, in `effects`.
 */
export interface ItemSend {
  name: string;
  model: ItemFile;
  /** Its box in metres. */
  size: [number, number, number];
  /** Which of the item's sounds is heard when it lands and sticks, when it drops off, and when it reaches a person. */
  lands?: string;
  drops?: string;
  strikes?: string;
  /** Which is heard by whoever sent it, when it reaches a person: the tick that goes with a hit mark. */
  tells?: string;
  /**
   * A streak of light behind it as it flies, this many seconds of its flight long. It follows the arc the thing
   * flew, in the colour of the tint that has the thing's own name, where there is one.
   */
  trail?: number;
  /**
   * How it flies, where the item says (docs/plans/games-with-items.md, 1): metres a second, up to
   * `PLAY_LIMITS.speed`; seconds it stays stuck, up to `PLAY_LIMITS.stick`; how far its aim may be thrown off at
   * random, in radians either way, up to `PLAY_LIMITS.spread`; and how far it is sent above the aim, in radians,
   * -0.5 to 0.5. Where said, these are what it flies by, whatever the item's script asks.
   */
  speed?: number;
  stick?: number;
  spread?: number;
  lift?: number;
  /**
   * It is a bullet: too fast to be seen as a thing, and slowed by the air (protocol/17-items.md, "A bullet"). Metres a
   * second as it leaves, up to 1,000; how much the air slows it (`bulletAt` in play.ts); how far above the sight it is
   * sent and how far its aim may be thrown off, in radians. All four, or it isn't one. A reader that doesn't know
   * the word flies it by the numbers above.
   */
  bullet?: ItemBullet;
}

export interface ItemBullet {
  speed: number;
  slows: number;
  lift: number;
  spread: number;
}

/**
 * How a thing is reloaded in a headset, in three words, each with a closed list; the first of each is meant where nothing
 * is said, but for `by`, which is `itself` then. The renderer decides, and so may whoever holds it. On a flat screen
 * they say nothing.
 *
 * - `by`: by hand, its magazine taken out and another put in; by a button; or by itself, as soon as it is empty. By hand
 *   and by a button nothing begins of its own accord: not after the last round, and not at the trigger of an empty one.
 * - `from`: where on the holder's body another magazine is taken, by hand: behind the shoulder, at the hip or the chest.
 * - `dropped`: what is left in a magazine taken out: kept, to be put in again, or gone.
 */
export const RELOAD_WORDS = { by: ["hand", "button", "itself"], from: ["shoulder", "hip", "chest"], dropped: ["kept", "gone"] } as const;
export type ReloadWord = keyof typeof RELOAD_WORDS;
const RELOAD_KEYS = Object.keys(RELOAD_WORDS) as ReloadWord[];
const reloadWordOk = (key: ReloadWord, value: unknown) => (RELOAD_WORDS[key] as readonly unknown[]).includes(value);

/**
 * How many of a thing it sends an item holds, and how it is loaded (`rounds`): 1 to 99 of it; a reload of so many
 * seconds (0.1 to 10), and at least so many seconds between one sent and the next (0.05 to 5). Where an item says
 * it, the kit keeps the count, whatever its script counts.
 */
export interface ItemRounds {
  of: string;
  count: number;
  reload?: number;
  every?: number;
  /** How it is reloaded in a headset (`RELOAD_WORDS`). Left out: by itself; from the shoulder; kept. */
  by?: (typeof RELOAD_WORDS.by)[number];
  from?: (typeof RELOAD_WORDS.from)[number];
  dropped?: (typeof RELOAD_WORDS.dropped)[number];
}

/**
 * What one of an item's things asks of a person it reaches. It is words, never code: "take 1 from their health".
 * The person's own device does it, by the rules of the world they are in, and may do nothing.
 */
export interface ItemEffect {
  /** Which of the things it sends out. */
  of: string;
  state: "health";
  /** How much is taken. A whole number from 1 to 5. */
  take: number;
}

/**
 * How an item is aimed, where it has a sight to aim by: the point of the sight, in the item's own space as it is
 * drawn (metres from the middle of its base, with its front toward -z), and how much narrower the holder sees
 * while they aim (1 is no narrower; 0.45 is the narrowest a renderer goes). It asks; the renderer decides.
 */
export interface ItemAim {
  at: [number, number, number];
  zoom: number;
}

/** How a hand closes on a grip (the artist's hands): round a handle, thumb to finger, or flat under it. A closed list. */
export const ITEM_CLOSES = ["wrap", "pinch", "flat"] as const;
export type ItemClose = (typeof ITEM_CLOSES)[number];

/**
 * How a thing is carried when nothing is being done with it: hanging in one hand, upright and steady before the
 * body, in both hands before the chest, brought up along its `aim`, or at the shoulder. A closed list; a body that
 * can't draw `shoulder` yet draws it as `side`.
 */
export const ITEM_CARRIES = ["side", "level", "front", "aimed", "shoulder"] as const;
export type ItemCarry = (typeof ITEM_CARRIES)[number];

/**
 * Where a hand takes an item (`grip`), in its own space as it is drawn (metres from the middle of its base, its
 * front toward -z): where the middle of the palm goes, the way the palm faces (out of it, toward the thing), the way
 * the fingers run, and how the hand closes. Optional: how far it closes (0 open to 1 closed, where its fingers meet
 * the thing), and where the index lies along a frame to pull a trigger.
 */
export interface ItemGrip {
  at: [number, number, number];
  palm: [number, number, number];
  fingers: [number, number, number];
  close: ItemClose;
  closed?: number;
  trigger?: [number, number, number];
}

/** What its two presses are called, for the buttons a visitor is shown: "Fire", "Reload". */
export interface ItemDoes {
  use?: string;
  second?: string;
}

/**
 * What an item can be, as its description says. A closed list: a world knows what each means, and ignores one it
 * doesn't. What happens when someone holds, sits on or touches it is the world's rule.
 */
export const ITEM_BEHAVIORS = ["holdable", "sittable", "touchable", "readable", "wearable"] as const;
export type ItemBehavior = (typeof ITEM_BEHAVIORS)[number];

/**
 * A hat: an item whose `behavior` is `wearable` and which `fits` the `head` (protocol/17-items.md, "Worn things").
 * Worn one at a time, at the Docent's head, in place of its look's own accessory.
 */
export const canBeWorn = (item: Pick<Item, "behaviors" | "fits">): boolean => item.behaviors.includes("wearable") && item.fits.includes("head");

/**
 * What a worn thing's model may have: far less than a held thing's, since everyone in a crowd wears one, and it is
 * on every head someone sees. From the artist's twelve hats (5 to 24 KB, 48 to 570 triangles, two or three
 * materials, no pictures): about four times the largest. A material to a colour its wearer may choose
 * (`ITEM_LIMITS.tints`), no picture, no skeleton and no morphs. A hat over this is not worn, and is never drawn
 * made simpler: a plain line says why.
 */
export const HAT_BUDGET = {
  bytes: 100_000,
  triangles: 800,
  meshes: 8,
  materials: ITEM_LIMITS.tints,
  texture: 0,
  joints: 0,
  morphs: 0,
} as const;

/** Where an item may go: placed in a room, or on one of a person's attachment points. */
export const ITEM_FITS = ["place", "head", "back", "hand-left", "hand-right", "side"] as const;
export type ItemFit = (typeof ITEM_FITS)[number];

/**
 * The moments an item may have an animation for (`clip`) and a sound for (`plays`). `reload`: a reload begins;
 * `reloaded`: it ends; `empty`: one is asked for with none left; `away`: it is put away. `rounds` is the clip for a
 * count, `#` in its name standing for how many are left (`pose#`): for a clip only.
 */
export const ITEM_MOMENTS = ["idle", "touch", "held", "move", "use", "reload", "reloaded", "empty", "away", "rounds"] as const;
export type ItemMoment = (typeof ITEM_MOMENTS)[number];
/** The moments a sound may go with: every one but a count's. */
export type ItemSoundMoment = Exclude<ItemMoment, "rounds">;

/** What `rounds` may say. */
export const ROUNDS_LIMITS = { count: 99, reload: [0.1, 10], every: [0.05, 5] } as const;
/**
 * How a thing sent may fly, where its item says: each within what anything may, `PLAY_LIMITS`' speed, stick and
 * spread (said again here, so that this file reads nothing of play's; a test holds them the same), and a lift of
 * -0.5 to 0.5 radians.
 */
export const SEND_FLIGHT_LIMITS = { speed: 40, stick: 10, spread: 0.1, lift: 0.5 } as const;
const flightOk = (key: "speed" | "stick" | "spread" | "lift", n: unknown): n is number =>
  typeof n === "number" && Number.isFinite(n) && (key === "speed" ? n > 0 && n <= SEND_FLIGHT_LIMITS.speed : key === "lift" ? Math.abs(n) <= SEND_FLIGHT_LIMITS.lift : n >= 0 && n <= SEND_FLIGHT_LIMITS[key]);
const FLIGHT_KEYS = ["speed", "stick", "spread", "lift"] as const;
/** What a bullet may say, said again here as the numbers above are: `BULLET_LIMITS` in play.ts, held the same by a test. */
export const SEND_BULLET_LIMITS = { speed: 1000, slows: [0.001, 1], lift: 0.05, spread: 0.1 } as const;
const BULLET_KEYS = ["speed", "slows", "lift", "spread"] as const;
const bulletOk = (b: unknown): b is ItemBullet => {
  if (!b || typeof b !== "object" || Array.isArray(b)) return false;
  const n = b as Record<string, unknown>;
  if (!BULLET_KEYS.every((k) => typeof n[k] === "number" && Number.isFinite(n[k]))) return false;
  const { speed, slows, lift, spread } = b as ItemBullet;
  const most = SEND_BULLET_LIMITS;
  return speed > 0 && speed <= most.speed && slows >= most.slows[0] && slows <= most.slows[1] && Math.abs(lift) <= most.lift && spread >= 0 && spread <= most.spread;
};
/** As it is written: five places, since how much the air slows it is a small number. */
const saidBullet = (b: ItemBullet): string => BULLET_KEYS.map((k) => String(Math.round(b[k] * 1e5) / 1e5)).join(",");
const readBullet = (text: string): ItemBullet | null => {
  const [speed, slows, lift, spread, ...more] = text.split(",").map((x) => (x === "" ? NaN : Number(x)));
  const b = { speed: speed!, slows: slows!, lift: lift!, spread: spread! };
  return !more.length && bulletOk(b) ? b : null;
};
const roundsInRange = (n: unknown, [lo, hi]: readonly [number, number]): n is number => typeof n === "number" && Number.isFinite(n) && n >= lo && n <= hi;
const roundsOk = (r: ItemRounds) => Number.isInteger(r.count) && r.count >= 1 && r.count <= ROUNDS_LIMITS.count && (r.reload === undefined || roundsInRange(r.reload, ROUNDS_LIMITS.reload)) && (r.every === undefined || roundsInRange(r.every, ROUNDS_LIMITS.every)) && RELOAD_KEYS.every((k) => r[k] === undefined || reloadWordOk(k, r[k]));

export type ItemCollider =
  | { shape: "box"; centre: [number, number, number]; size: [number, number, number] }
  | { shape: "sphere"; centre: [number, number, number]; radius: number }
  | { shape: "capsule"; centre: [number, number, number]; radius: number; height: number };

/** A file an item names: where it is, and the SHA-256 its bytes must have. */
export interface ItemFile {
  url: string;
  sha256: string;
}

export interface ItemInput {
  /** Its name among its maker's items: lower-case letters, digits and hyphens. */
  d: string;
  title: string;
  summary?: string;
  /** The model: a GLB file, which every engine here reads. */
  model: ItemFile;
  thumb?: ItemFile;
  /** Its box in metres: width, height, depth. */
  size: [number, number, number];
  colliders?: ItemCollider[];
  /** Which animation in the file goes with which moment. */
  clips?: Partial<Record<ItemMoment, string>>;
  behaviors?: ItemBehavior[];
  fits?: ItemFit[];
  /** Who may use it: anyone, or only someone its maker has granted it to. */
  use?: "anyone" | "granted";
  /**
   * False: a guest account may not use it (`["guests", "no"]`, protocol/17-items.md, "Guests"), wherever they are.
   * Left out, guests may, where the world lets them.
   */
  guests?: boolean;
  /**
   * What it does of its own: a script, run only on the device of whoever carries it, shut away from everything
   * but its own item (protocol/17-items.md, "An item's own logic"). Named here, and run by nothing yet.
   */
  script?: ItemFile;
  /** Its own sounds, by name. Each is a small file, fetched and checked like its model. */
  sounds?: Record<string, ItemFile>;
  sends?: ItemSend[];
  /** How many of a thing it sends it holds, and how it is loaded: at most one for each. */
  rounds?: ItemRounds[];
  /** Which of its own sounds goes with which moment, for whoever draws it without its script. */
  plays?: Partial<Record<ItemSoundMoment, string>>;
  effects?: ItemEffect[];
  does?: ItemDoes;
  tints?: ItemTint[];
  aim?: ItemAim;
  /** Where a hand takes it: one grip, or two (the one further toward -x is the left hand's). */
  grips?: ItemGrip[];
  carry?: ItemCarry;
  /** Where what it sends leaves it: a point, only on an item that `sends` something. */
  muzzle?: [number, number, number];
  license?: string;
  /**
   * Sold through a platform (NSWP-10, "A maker's own note as the listing"): its price and the platform's terms, as
   * `nswp make-item --price` writes them (`saleFromTerms`). Signed, the note carries the sale's tags, its maker's share
   * under the signer's own key (`buildItem`'s `maker`). For sale only once it is registered with the service.
   */
  sale?: ItemSale;
}

export interface Item extends Required<Pick<ItemInput, "d" | "title" | "model" | "size">> {
  /** Who made it. */
  maker: string;
  /** Its coordinate: `37303:<maker>:<d>`. */
  id: string;
  summary: string;
  thumb: ItemFile | null;
  colliders: ItemCollider[];
  clips: Partial<Record<ItemMoment, string>>;
  behaviors: ItemBehavior[];
  fits: ItemFit[];
  use: "anyone" | "granted";
  /** Whether a guest account may use it: false where its maker said `["guests", "no"]`. */
  guests: boolean;
  script: ItemFile | null;
  sounds: Record<string, ItemFile>;
  sends: ItemSend[];
  rounds: ItemRounds[];
  plays: Partial<Record<ItemSoundMoment, string>>;
  effects: ItemEffect[];
  does: ItemDoes;
  tints: ItemTint[];
  aim: ItemAim | null;
  /** Where a hand takes it, the main hand's first: none where it doesn't say, and its holder works it out. */
  grips: ItemGrip[];
  /** How it is carried, or null where it doesn't say, or says a way this reader doesn't know. */
  carry: ItemCarry | null;
  muzzle: [number, number, number] | null;
  license: string;
  /** When its maker last described it, in seconds. */
  at: number;
}

const NAME = /^[a-z0-9][a-z0-9-]{0,63}$/;
const CLIP = /^[\w .-]{1,64}$/;
/** A count's clip: one `#` for how many are left, in a name that is otherwise a clip's. */
const ROUNDS_CLIP = /^[\w .-]{0,63}#[\w .-]{0,63}$/;
const clipOk = (moment: string, name: string) => (moment === "rounds" ? ROUNDS_CLIP.test(name) && name.length <= 64 : CLIP.test(name));

/** A file's address as it may be used: `https`, of no great length, with a real hash. Null for anything else. */
function cleanFile(url: unknown, sha256: unknown): ItemFile | null {
  if (typeof url !== "string" || url.length > ITEM_LIMITS.url || !isHex64(sha256)) return null;
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" || u.username || u.password) return null;
    return { url: u.href, sha256 };
  } catch {
    return null;
  }
}

const numbers = (text: unknown, n: number): number[] | null => {
  if (typeof text !== "string") return null;
  const parts = text.trim().split(/\s+/).map(Number);
  return parts.length === n && parts.every((x) => Number.isFinite(x) && Math.abs(x) <= 100) ? parts : null;
};
const within = (n: number) => n > 0 && n <= ITEM_LIMITS.metres;
const said = (xs: number[]) => xs.map((x) => String(Math.round(x * 1000) / 1000)).join(" ");

function colliderTag(c: ItemCollider): string[] | null {
  if (!c.centre.every((x) => Number.isFinite(x) && Math.abs(x) <= ITEM_LIMITS.metres)) return null;
  if (c.shape === "box") return c.size.every(within) ? ["collider", "box", said(c.centre), said(c.size)] : null;
  if (c.shape === "sphere") return within(c.radius) ? ["collider", "sphere", said(c.centre), said([c.radius])] : null;
  return within(c.radius) && within(c.height) ? ["collider", "capsule", said(c.centre), said([c.radius]), said([c.height])] : null;
}

function readCollider(t: string[]): ItemCollider | null {
  const centre = numbers(t[2], 3) as [number, number, number] | null;
  if (!centre || !centre.every((x) => Math.abs(x) <= ITEM_LIMITS.metres)) return null;
  if (t[1] === "box") {
    const size = numbers(t[3], 3) as [number, number, number] | null;
    return size && size.every(within) ? { shape: "box", centre, size } : null;
  }
  const radius = numbers(t[3], 1)?.[0];
  if (radius === undefined || !within(radius)) return null;
  if (t[1] === "sphere") return { shape: "sphere", centre, radius };
  const height = numbers(t[4], 1)?.[0];
  return t[1] === "capsule" && height !== undefined && within(height) ? { shape: "capsule", centre, radius, height } : null;
}

function readAim(t: string[] | undefined): ItemAim | null {
  const at = numbers(t?.[1], 3) as [number, number, number] | null;
  const zoom = Number(t?.[2]);
  return at && at.every((x) => Math.abs(x) <= ITEM_LIMITS.metres) && zoom > 0 && zoom <= 1 ? { at, zoom } : null;
}

/**
 * An item's box in its own space: from its colliders, else its size about the middle of its base. What its grips
 * and muzzle are held within.
 */
export function itemBox(item: Pick<Item, "size" | "colliders">): { min: [number, number, number]; max: [number, number, number] } {
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const c of item.colliders) {
    const half: [number, number, number] = c.shape === "box" ? [c.size[0] / 2, c.size[1] / 2, c.size[2] / 2] : c.shape === "sphere" ? [c.radius, c.radius, c.radius] : [c.radius, c.height / 2, c.radius];
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i]!, c.centre[i]! - half[i]!);
      max[i] = Math.max(max[i]!, c.centre[i]! + half[i]!);
    }
  }
  if (!Number.isFinite(min[0])) {
    const [w, h, d] = item.size;
    return { min: [-w / 2, 0, -d / 2], max: [w / 2, h, d / 2] };
  }
  return { min, max };
}

type ItemBoxOf = ReturnType<typeof itemBox>;
const itemPoint = (point: unknown): point is [number, number, number] => Array.isArray(point) && point.length === 3 && point.every((x) => typeof x === "number" && Number.isFinite(x) && Math.abs(x) <= ITEM_LIMITS.metres);
/** A point no further than `gripReach` outside the box. */
const nearItemBox = (p: [number, number, number], box: ItemBoxOf) => p.every((x, i) => x >= box.min[i]! - ITEM_LIMITS.gripReach - 1e-9 && x <= box.max[i]! + ITEM_LIMITS.gripReach + 1e-9);
const gripLength = (way: [number, number, number]) => hypot3(way[0], way[1], way[2]);
/** Two ways, each not of length 0, at least `gripApart` degrees apart. */
const gripsApart = (a: [number, number, number], b: [number, number, number]) => {
  const la = gripLength(a);
  const lb = gripLength(b);
  if (la < 1e-6 || lb < 1e-6) return false;
  const cos = (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (la * lb);
  return Math.abs(cos) <= Math.cos((ITEM_LIMITS.gripApart * Math.PI) / 180) + 1e-9;
};
/** Whether a grip is within the limits. */
function gripOk(g: ItemGrip, box: ItemBoxOf): boolean {
  return itemPoint(g.at) && itemPoint(g.palm) && itemPoint(g.fingers) && nearItemBox(g.at, box) && gripsApart(g.palm, g.fingers) && (g.closed === undefined || (typeof g.closed === "number" && g.closed >= 0 && g.closed <= 1)) && (g.trigger === undefined || (itemPoint(g.trigger) && nearItemBox(g.trigger, box)));
}

function gripTag(g: ItemGrip): string[] {
  return ["grip", said(g.at), said(g.palm), said(g.fingers), g.close, ...(g.closed === undefined ? [] : [`closed=${said([g.closed])}`]), ...(g.trigger === undefined ? [] : [`trigger=${said(g.trigger)}`])];
}

/**
 * A `grip` as a reader takes it: null where it is out of the limits (that tag alone is dropped). A close it doesn't
 * know closes as `wrap`; a word after the four it doesn't know is ignored.
 */
function readGrip(t: string[], box: ItemBoxOf): ItemGrip | null {
  const at = numbers(t[1], 3) as [number, number, number] | null;
  const palm = numbers(t[2], 3) as [number, number, number] | null;
  const fingers = numbers(t[3], 3) as [number, number, number] | null;
  if (!at || !palm || !fingers) return null;
  const grip: ItemGrip = { at, palm, fingers, close: (ITEM_CLOSES as readonly string[]).includes(t[4] ?? "") ? (t[4] as ItemClose) : "wrap" };
  for (const word of t.slice(5)) {
    const eq = word.indexOf("=");
    const key = eq > 0 ? word.slice(0, eq) : word;
    const value = eq > 0 ? word.slice(eq + 1) : "";
    if (key === "closed") {
      const n = numbers(value, 1)?.[0];
      if (n === undefined) return null;
      grip.closed = n;
    } else if (key === "trigger") {
      const p = numbers(value, 3) as [number, number, number] | null;
      if (!p) return null;
      grip.trigger = p;
    }
  }
  return gripOk(grip, box) ? grip : null;
}

/** The main hand's grip first: of two, the one further toward -x is the left hand's, so it goes second. */
const mainGripFirst = (grips: ItemGrip[]): ItemGrip[] => (grips.length === 2 && grips[0]!.at[0] < grips[1]!.at[0] ? [grips[1]!, grips[0]!] : grips);

const SEND_MOMENTS = ["lands", "drops", "strikes", "tells"] as const;

function readSend(t: string[]): ItemSend | null {
  const model = t[3] === "glb" ? cleanFile(t[2], t[4]) : null;
  const size = numbers(t[5], 3) as [number, number, number] | null;
  if (typeof t[1] !== "string" || !PLAIN.test(t[1]) || !model || !size || !size.every(within)) return null;
  const send: ItemSend = { name: t[1], model, size };
  for (const word of t.slice(6)) {
    const [moment, sound] = word.split("=");
    if ((SEND_MOMENTS as readonly string[]).includes(moment ?? "") && sound && PLAIN.test(sound)) send[moment as (typeof SEND_MOMENTS)[number]] = sound;
    if (moment === "trail") {
      const seconds = Number(sound);
      if (seconds > 0 && seconds <= ITEM_LIMITS.trail) send.trail = seconds;
    }
    // How it flies: a number out of what anything may is left out, that word alone.
    const key = FLIGHT_KEYS.find((k) => k === moment);
    if (key && sound !== undefined && sound !== "" && flightOk(key, Number(sound))) send[key] = Number(sound);
    const bullet = moment === "bullet" && sound ? readBullet(sound) : null;
    if (bullet) send.bullet = bullet;
  }
  return send;
}

/**
 * The maker an unsigned item is tried under on the builder's own machine (docs/backlog/items-made-by-strangers.md):
 * no key's public half, so nothing signed by anyone is ever this one's. A reader takes an item under it only from
 * its own page's list (`createItems({ trying })`, on a host `isTryingHost` takes), never from a relay or another
 * person, and never says it to a room.
 */
export const TRYING_MAKER = "0".repeat(64);

/** Whether a coordinate is an item tried unsigned (`TRYING_MAKER`'s): something only its builder sees. */
export const isTryingItem = (coordinate: string): boolean => coordinate.startsWith(`${ITEM_KIND}:${TRYING_MAKER}:`);

/**
 * An unsigned description as a reader takes it, under `TRYING_MAKER`: for trying it on the builder's own machine.
 * Null where `itemProblems` finds an error. It is no signed item, and nothing here makes it one.
 */
export function tryingItem(input: unknown): Item | null {
  if (itemProblems(input).errors.length) return null;
  const made = buildItem({ ...(input as ItemInput), now: 0 });
  return made ? parseItem({ ...made, pubkey: TRYING_MAKER, id: "0".repeat(64), sig: "0".repeat(128) }) : null;
}

/** Why a file an item names can't be used, in words for its maker, or null where it can. */
function fileProblem(file: unknown): string | null {
  if (!file || typeof file !== "object") return "must be { url, sha256 }: where the file is, and its SHA-256";
  const { url, sha256 } = file as { url?: unknown; sha256?: unknown };
  if (typeof url !== "string" || !url) return "has no url";
  if (url.length > ITEM_LIMITS.url) return `has a url longer than ${ITEM_LIMITS.url} characters`;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return `has a url that isn't an address (${JSON.stringify(url.slice(0, 60))})`;
  }
  if (u.protocol !== "https:") return "must be at an https address, so that any world can fetch it";
  if (u.username || u.password) return "has a name or password in its url";
  if (!isHex64(sha256)) return "needs its sha256: 64 lower-case hex characters, the hash of the file's bytes";
  return null;
}

const isPoint = (p: unknown): p is [number, number, number] => itemPoint(p);
const isSize = (v: unknown): v is [number, number, number] => Array.isArray(v) && v.length === 3 && v.every((x) => typeof x === "number" && within(x));
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const SIDES = `three numbers, width, height and depth in metres, each more than 0 and at most ${ITEM_LIMITS.metres}`;

/**
 * Everything wrong with an item's description, word by word, in words for its maker (protocol/17-items.md). `errors`
 * are what stop it being signed at all: `buildItem` is null exactly where there is one. `warnings` are what a reader
 * would leave out alone and the rest kept: an unknown behaviour, more sounds than it may have, words cut to fit. It
 * never throws, whatever it is given.
 */
export function itemProblems(input: unknown): { errors: Issue[]; warnings: Issue[] } {
  const errors: Issue[] = [];
  const warnings: Issue[] = [];
  const bad = (path: string, code: string, message: string) => void errors.push({ code, path, message: `${path} ${message}` });
  const warn = (path: string, code: string, message: string) => void warnings.push({ code, path, message: `${path} ${message}` });
  if (!isObject(input)) return (bad("item", "not-an-item", "must be an object: { d, title, model, size, … }"), { errors, warnings });
  const o = input as Partial<Record<keyof ItemInput, unknown>>;
  const cut = (path: string, text: unknown, chars: number) => {
    if (typeof text === "string" && cleanLine(text, chars) !== text.replace(/\s+/g, " ").trim()) warn(path, "cut", `is cut to ${chars} characters, one line, nothing unseen`);
  };
  const list = (path: string, v: unknown, most: number): unknown[] => {
    if (v === undefined) return [];
    if (!Array.isArray(v)) return (bad(path, "not-a-list", "must be a list"), []);
    if (v.length > most) warn(path, "too-many", `has ${v.length}, and only the first ${most} are read`);
    return v.slice(0, most);
  };
  const object = (path: string, v: unknown): Record<string, unknown> => {
    if (v === undefined) return {};
    if (!isObject(v)) return (bad(path, "not-an-object", "must be an object"), {});
    return v;
  };

  if (typeof o.d !== "string" || !NAME.test(o.d)) bad("d", "name", "is its name among its maker's items: lower-case letters, digits and hyphens, at most 64, starting with a letter or digit");
  if (!cleanLine(o.title, ITEM_LIMITS.title)) bad("title", "title", "is what it is called, and it has none");
  else cut("title", o.title, ITEM_LIMITS.title);
  if (o.summary !== undefined && typeof o.summary !== "string") warn("summary", "not-words", "isn't words, and is left out");
  else cut("summary", o.summary, ITEM_LIMITS.summary);
  const modelWhy = fileProblem(o.model);
  if (modelWhy) bad("model", "file", modelWhy);
  if (o.thumb !== undefined) {
    const why = fileProblem(o.thumb);
    if (why) bad("thumb", "file", why);
  }
  const sized = isSize(o.size);
  if (!sized) bad("size", "size", `is its box: ${SIDES}`);

  list("colliders", o.colliders, ITEM_LIMITS.colliders).forEach((c, i) => {
    const at = `colliders[${i}]`;
    const ok =
      isObject(c) &&
      isPoint(c.centre) &&
      (c.shape === "box" ? isSize(c.size) : c.shape === "sphere" ? typeof c.radius === "number" && within(c.radius) : c.shape === "capsule" && typeof c.radius === "number" && within(c.radius) && typeof c.height === "number" && within(c.height));
    if (!ok) bad(at, "collider", `must be a box (centre, size), a sphere (centre, radius) or a capsule (centre, radius, height), every number in metres within ${ITEM_LIMITS.metres}`);
  });

  const clips = object("clips", o.clips);
  for (const [moment, clip] of Object.entries(clips)) {
    if (!(ITEM_MOMENTS as readonly string[]).includes(moment)) warn(`clips.${moment}`, "unknown", `isn't a moment (${ITEM_MOMENTS.join(", ")}), and is left out`);
    else if (typeof clip !== "string" || !clipOk(moment, clip)) bad(`clips.${moment}`, "clip", moment === "rounds" ? "names an animation with one # for how many are left, at most 64 characters" : "names an animation in its model: letters, digits, spaces, dots, hyphens and _, at most 64");
  }
  for (const [path, v, known] of [
    ["behaviors", o.behaviors, ITEM_BEHAVIORS],
    ["fits", o.fits, ITEM_FITS],
  ] as const) {
    list(path, v, Infinity).forEach((b, i) => {
      if (!(known as readonly unknown[]).includes(b)) warn(`${path}[${i}]`, "unknown", `${JSON.stringify(b)} isn't one a reader knows (${known.join(", ")}), and is left out`);
    });
  }
  if (o.use !== undefined && o.use !== "anyone" && o.use !== "granted") warn("use", "unknown", "is anyone or granted; anything else is read as anyone");
  if (o.guests !== undefined && typeof o.guests !== "boolean") warn("guests", "unknown", "is false, or left out; anything else is read as left out");
  if (o.script !== undefined) {
    const why = fileProblem(o.script);
    if (why) bad("script", "file", why);
  }

  const soundsGiven = object("sounds", o.sounds);
  const soundNames = Object.keys(soundsGiven);
  if (soundNames.length > ITEM_LIMITS.sounds) warn("sounds", "too-many", `has ${soundNames.length}, and only the first ${ITEM_LIMITS.sounds} are read`);
  for (const name of soundNames.slice(0, ITEM_LIMITS.sounds)) {
    if (!PLAIN.test(name)) bad(`sounds.${name}`, "plain-name", "is named by a short plain word: a lower-case letter, then letters, digits and hyphens, at most 24");
    const why = fileProblem(soundsGiven[name]);
    if (why) bad(`sounds.${name}`, "file", why);
  }

  const sendsGiven = list("sends", o.sends, ITEM_LIMITS.sends);
  sendsGiven.forEach((x, i) => {
    const at = `sends[${i}]`;
    if (!isObject(x)) return bad(at, "send", "must be { name, model, size, … }");
    if (typeof x.name !== "string" || !PLAIN.test(x.name)) bad(`${at}.name`, "plain-name", "is a short plain word: a lower-case letter, then letters, digits and hyphens, at most 24");
    const why = fileProblem(x.model);
    if (why) bad(`${at}.model`, "file", why);
    if (!isSize(x.size)) bad(`${at}.size`, "size", `is its box: ${SIDES}`);
    for (const m of SEND_MOMENTS) if (x[m] !== undefined && (typeof x[m] !== "string" || !PLAIN.test(x[m] as string))) bad(`${at}.${m}`, "plain-name", "names one of its own sounds by its plain word");
    if (x.trail !== undefined && !(typeof x.trail === "number" && x.trail > 0 && x.trail <= ITEM_LIMITS.trail)) bad(`${at}.trail`, "range", `is seconds of its flight, more than 0 and at most ${ITEM_LIMITS.trail}`);
    for (const k of FLIGHT_KEYS) if (x[k] !== undefined && !flightOk(k, x[k])) bad(`${at}.${k}`, "range", k === "speed" ? `is metres a second, more than 0 and at most ${SEND_FLIGHT_LIMITS.speed}` : k === "lift" ? `is radians, from -${SEND_FLIGHT_LIMITS.lift} to ${SEND_FLIGHT_LIMITS.lift}` : `is from 0 to ${SEND_FLIGHT_LIMITS[k]}`);
    if (x.bullet !== undefined && !bulletOk(x.bullet)) bad(`${at}.bullet`, "bullet", `is { speed: up to ${SEND_BULLET_LIMITS.speed} m/s, slows: ${SEND_BULLET_LIMITS.slows[0]} to ${SEND_BULLET_LIMITS.slows[1]}, lift: -${SEND_BULLET_LIMITS.lift} to ${SEND_BULLET_LIMITS.lift} radians, spread: 0 to ${SEND_BULLET_LIMITS.spread} radians }, all four`);
  });
  const sentNames = new Set(Array.isArray(o.sends) ? o.sends.map((x) => (isObject(x) ? x.name : undefined)) : []);
  const roundsOf = new Set<unknown>();
  list("rounds", o.rounds, Infinity).forEach((r, i) => {
    const at = `rounds[${i}]`;
    if (!isObject(r)) return bad(at, "rounds", "must be { of, count, reload?, every?, by?, from?, dropped? }");
    if (!sentNames.has(r.of)) bad(`${at}.of`, "rounds-of", "names one of the things it sends (sends[].name)");
    else if (roundsOf.has(r.of)) bad(`${at}.of`, "rounds-twice", "says rounds for a thing it already has rounds for: one each at most");
    roundsOf.add(r.of);
    if (!roundsOk(r as unknown as ItemRounds)) bad(at, "range", `holds 1 to ${ROUNDS_LIMITS.count}, with a reload of ${ROUNDS_LIMITS.reload[0]} to ${ROUNDS_LIMITS.reload[1]} s and at least ${ROUNDS_LIMITS.every[0]} to ${ROUNDS_LIMITS.every[1]} s between two; ${RELOAD_KEYS.map((k) => `${k}, where said, is ${RELOAD_WORDS[k].join(" or ")}`).join("; ")}`);
  });
  const plays = object("plays", o.plays);
  for (const [moment, sound] of Object.entries(plays)) {
    if (moment === "rounds" || !(ITEM_MOMENTS as readonly string[]).includes(moment)) {
      warn(`plays.${moment}`, "unknown", "isn't a moment a sound goes with, and is left out");
      continue;
    }
    if (typeof sound !== "string" || !PLAIN.test(sound) || !isObject(soundsGiven) || soundsGiven[sound] === undefined) bad(`plays.${moment}`, "sound", "names one of its own sounds (sounds) by its plain word");
  }
  list("effects", o.effects, ITEM_LIMITS.sends).forEach((e, i) => {
    if (!isObject(e) || typeof e.of !== "string" || !PLAIN.test(e.of) || e.state !== "health" || !Number.isInteger(e.take) || (e.take as number) < 1 || (e.take as number) > 5) bad(`effects[${i}]`, "effect", 'is { of: a thing it sends, state: "health", take: 1 to 5 }');
  });
  const does = object("does", o.does);
  for (const press of ["use", "second"] as const) cut(`does.${press}`, does[press], ITEM_LIMITS.label);
  if (o.aim !== undefined) {
    const a = o.aim as { at?: unknown; zoom?: unknown };
    if (!isObject(a) || !isPoint(a.at) || typeof a.zoom !== "number" || !(a.zoom > 0 && a.zoom <= 1)) bad("aim", "aim", `is { at: a point within ${ITEM_LIMITS.metres} m, zoom: more than 0 and at most 1 }`);
  }
  list("tints", o.tints, ITEM_LIMITS.tints).forEach((t, i) => {
    if (!isObject(t) || typeof t.slot !== "string" || !PLAIN.test(t.slot) || !cleanLine(t.label, ITEM_LIMITS.label) || typeof t.color !== "string" || !HEX.test(t.color)) bad(`tints[${i}]`, "tint", "is { slot: a plain word, label: a few words, color: \"#rrggbb\" }");
  });
  if (o.grips !== undefined || o.carry !== undefined || o.muzzle !== undefined) {
    // Held against its box: only once its size and shapes can be read.
    const colliders = Array.isArray(o.colliders) ? o.colliders : [];
    const box = sized && !errors.some((e) => e.path.startsWith("colliders")) ? itemBox({ size: o.size as [number, number, number], colliders: colliders.slice(0, ITEM_LIMITS.colliders) as ItemCollider[] }) : null;
    if (o.grips !== undefined) {
      if (!Array.isArray(o.grips) || o.grips.length < 1 || o.grips.length > ITEM_LIMITS.grips) bad("grips", "grips", `is one grip, or two`);
      else
        o.grips.forEach((g, i) => {
          if (!isObject(g) || !(ITEM_CLOSES as readonly unknown[]).includes(g.close) || !box || !gripOk(g as unknown as ItemGrip, box)) bad(`grips[${i}]`, "grip", `is { at, palm, fingers, close: ${ITEM_CLOSES.join(" | ")} }, at most ${ITEM_LIMITS.gripReach} m outside its box, its palm and fingers at least ${ITEM_LIMITS.gripApart}° apart`);
        });
    }
    if (o.carry !== undefined && !(ITEM_CARRIES as readonly unknown[]).includes(o.carry)) bad("carry", "carry", `is one of ${ITEM_CARRIES.join(", ")}`);
    if (o.muzzle !== undefined && !(isPoint(o.muzzle) && box && nearItemBox(o.muzzle, box) && sendsGiven.length > 0)) bad("muzzle", "muzzle", `is a point at most ${ITEM_LIMITS.gripReach} m outside its box, on an item that sends something`);
  }
  cut("license", o.license, 40);
  if (o.sale !== undefined) {
    const why = saleProblem(o.sale);
    if (why) bad("sale", "not-a-sale", why);
  }
  return { errors, warnings };
}

/**
 * An item's description, ready to be signed by its maker. Null if anything in it couldn't be used: a name that
 * isn't one, no title, a file that isn't an `https` address with a hash, or a size out of bounds.
 */
export function buildItem(o: ItemInput & { now: number; maker?: string }): EventTemplate | null {
  // Whatever stops it, said word by word by itemProblems: null exactly where that finds an error.
  if (itemProblems(o).errors.length) return null;
  const title = cleanLine(o.title, ITEM_LIMITS.title);
  const model = cleanFile(o.model?.url, o.model?.sha256);
  if (typeof o.d !== "string" || !NAME.test(o.d) || !title || !model || !Array.isArray(o.size) || o.size.length !== 3 || !o.size.every(within)) return null;
  const tags: string[][] = [
    ["d", o.d],
    ["title", title],
  ];
  const summary = cleanLine(o.summary ?? "", ITEM_LIMITS.summary);
  if (summary) tags.push(["summary", summary]);
  tags.push(["model", model.url, "glb", model.sha256]);
  if (o.thumb) {
    const thumb = cleanFile(o.thumb.url, o.thumb.sha256);
    if (!thumb) return null;
    tags.push(["thumb", thumb.url, thumb.sha256]);
  }
  tags.push(["size", said(o.size)]);
  for (const c of (o.colliders ?? []).slice(0, ITEM_LIMITS.colliders)) {
    const tag = colliderTag(c);
    if (!tag) return null;
    tags.push(tag);
  }
  for (const moment of ITEM_MOMENTS) {
    const clip = o.clips?.[moment];
    if (clip === undefined) continue;
    if (!clipOk(moment, clip)) return null;
    tags.push(["clip", moment, clip]);
  }
  for (const b of ITEM_BEHAVIORS) if (o.behaviors?.includes(b)) tags.push(["behavior", b]);
  const fits = ITEM_FITS.filter((f) => o.fits?.includes(f));
  if (fits.length) tags.push(["fits", ...fits]);
  if (o.use === "granted") tags.push(["use", "granted"]);
  if (o.guests === false) tags.push(["guests", "no"]);
  if (o.script) {
    const script = cleanFile(o.script.url, o.script.sha256);
    if (!script) return null;
    tags.push(["script", script.url, script.sha256]);
  }
  for (const [name, file] of Object.entries(o.sounds ?? {}).slice(0, ITEM_LIMITS.sounds)) {
    const sound = cleanFile(file?.url, file?.sha256);
    if (!PLAIN.test(name) || !sound) return null;
    tags.push(["sound", name, sound.url, sound.sha256]);
  }
  for (const s of (o.sends ?? []).slice(0, ITEM_LIMITS.sends)) {
    const model = cleanFile(s?.model?.url, s?.model?.sha256);
    if (!s || !PLAIN.test(s.name) || !model || !Array.isArray(s.size) || s.size.length !== 3 || !s.size.every(within)) return null;
    const when = SEND_MOMENTS.filter((m) => s[m] !== undefined);
    if (when.some((m) => !PLAIN.test(s[m]!))) return null;
    if (s.trail !== undefined && !(typeof s.trail === "number" && s.trail > 0 && s.trail <= ITEM_LIMITS.trail)) return null;
    if (FLIGHT_KEYS.some((k) => s[k] !== undefined && !flightOk(k, s[k]))) return null;
    if (s.bullet !== undefined && !bulletOk(s.bullet)) return null;
    tags.push(["sends", s.name, model.url, "glb", model.sha256, said(s.size), ...when.map((m) => `${m}=${s[m]}`), ...(s.trail === undefined ? [] : [`trail=${said([s.trail])}`]), ...FLIGHT_KEYS.filter((k) => s[k] !== undefined).map((k) => `${k}=${said([s[k]!])}`), ...(s.bullet === undefined ? [] : [`bullet=${saidBullet(s.bullet)}`])]);
  }
  // How many of a thing it holds: one `rounds` for each thing it sends, at most.
  const sentNames = new Set((o.sends ?? []).map((x) => x.name));
  const roundsOf = new Set<string>();
  for (const r of o.rounds ?? []) {
    if (!r || !sentNames.has(r.of) || roundsOf.has(r.of) || !roundsOk(r)) return null;
    roundsOf.add(r.of);
    tags.push(["rounds", r.of, String(r.count), ...(r.reload === undefined ? [] : [`reload=${said([r.reload])}`]), ...(r.every === undefined ? [] : [`every=${said([r.every])}`]), ...RELOAD_KEYS.filter((k) => r[k] !== undefined).map((k) => `${k}=${r[k]}`)]);
  }
  // Which of its own sounds goes with which moment.
  for (const moment of ITEM_MOMENTS) {
    if (moment === "rounds") continue;
    const sound = o.plays?.[moment];
    if (sound === undefined) continue;
    if (!PLAIN.test(sound) || !o.sounds?.[sound]) return null;
    tags.push(["plays", moment, sound]);
  }
  for (const e of (o.effects ?? []).slice(0, ITEM_LIMITS.sends)) {
    if (!e || !PLAIN.test(e.of) || e.state !== "health" || !Number.isInteger(e.take) || e.take < 1 || e.take > 5) return null;
    tags.push(["effect", e.of, e.state, String(-e.take)]);
  }
  for (const press of ["use", "second"] as const) {
    const label = cleanLine(o.does?.[press] ?? "", ITEM_LIMITS.label);
    if (label) tags.push(["does", press, label]);
  }
  if (o.aim) {
    const ok = Array.isArray(o.aim.at) && o.aim.at.length === 3 && o.aim.at.every((x) => Number.isFinite(x) && Math.abs(x) <= ITEM_LIMITS.metres) && typeof o.aim.zoom === "number" && o.aim.zoom > 0 && o.aim.zoom <= 1;
    if (!ok) return null;
    tags.push(["aim", said(o.aim.at), said([o.aim.zoom])]);
  }
  for (const t of (o.tints ?? []).slice(0, ITEM_LIMITS.tints)) {
    const label = cleanLine(t?.label ?? "", ITEM_LIMITS.label);
    if (!t || !PLAIN.test(t.slot) || !label || !HEX.test(t.color)) return null;
    tags.push(["tint", t.slot, label, t.color]);
  }
  // How it is held: refused out of the limits, as a bad `aim` is.
  if (o.grips !== undefined || o.carry !== undefined || o.muzzle !== undefined) {
    const box = itemBox({ size: o.size, colliders: o.colliders ?? [] });
    if (o.grips !== undefined && (!Array.isArray(o.grips) || o.grips.length < 1 || o.grips.length > ITEM_LIMITS.grips || !o.grips.every((g) => g && (ITEM_CLOSES as readonly string[]).includes(g.close) && gripOk(g, box)))) return null;
    if (o.carry !== undefined && !(ITEM_CARRIES as readonly string[]).includes(o.carry)) return null;
    if (o.muzzle !== undefined && !(itemPoint(o.muzzle) && nearItemBox(o.muzzle, box) && (o.sends?.length ?? 0) > 0)) return null;
    for (const g of o.grips ?? []) tags.push(gripTag(g));
    if (o.carry) tags.push(["carry", o.carry]);
    if (o.muzzle) tags.push(["muzzle", said(o.muzzle)]);
  }
  const license = cleanLine(o.license ?? "", 40);
  if (license) tags.push(["license", license]);
  // A thing for sale: its sale's tags, the maker's share under the key that signs it. Never signed without them.
  if (o.sale !== undefined) {
    const sold = isHex64(o.maker) ? thingForSaleTags(o.sale, o.maker) : [];
    if (!sold.length) return null;
    tags.push(...sold);
  }
  tags.push(["alt", `Item: ${title}`]);
  return { kind: ITEM_KIND, created_at: Math.floor(o.now), tags, content: "" };
}

/**
 * Read an item's description. Null for anything that isn't one, or names no usable model. What it doesn't
 * understand, it leaves out: an unknown behaviour, a shape that isn't one, a place it can't go. The signature is
 * the caller's to check (`verifyEvent`), and every file is checked against its hash by whoever fetches it.
 */
export function parseItem(event: NostrEvent | null | undefined): Item | null {
  if (!event || event.kind !== ITEM_KIND || !isHex64(event.pubkey) || !Array.isArray(event.tags)) return null;
  const tag = (name: string) => getTags(event, name)[0];
  const d = tag("d")?.[1];
  const title = cleanLine(tag("title")?.[1], ITEM_LIMITS.title);
  const m = tag("model");
  const model = m && m[2] === "glb" ? cleanFile(m[1], m[3]) : null;
  const size = numbers(tag("size")?.[1], 3) as [number, number, number] | null;
  if (typeof d !== "string" || !NAME.test(d) || !title || !model || !size || !size.every(within)) return null;
  const th = tag("thumb");
  const sc = tag("script");
  const clips: Partial<Record<ItemMoment, string>> = {};
  for (const t of getTags(event, "clip").slice(0, ITEM_LIMITS.clips)) {
    if ((ITEM_MOMENTS as readonly string[]).includes(t[1] ?? "") && clipOk(t[1]!, t[2] ?? "")) clips[t[1] as ItemMoment] = t[2]!;
  }
  const behaviors = ITEM_BEHAVIORS.filter((b) => getTags(event, "behavior").some((t) => t[1] === b));
  const fitsTag = tag("fits")?.slice(1) ?? [];
  const colliders = getTags(event, "collider")
    .slice(0, ITEM_LIMITS.colliders)
    .map(readCollider)
    .filter((c): c is ItemCollider => c !== null);
  const sends = getTags(event, "sends").slice(0, ITEM_LIMITS.sends).map(readSend).filter((s): s is ItemSend => s !== null);
  const itemSounds: Record<string, ItemFile> = Object.fromEntries(
    getTags(event, "sound")
      .slice(0, ITEM_LIMITS.sounds)
      .map((t) => [t[1], cleanFile(t[2], t[3])] as const)
      .filter((s): s is [string, ItemFile] => typeof s[0] === "string" && PLAIN.test(s[0]) && s[1] !== null),
  );
  // How many of a thing it holds: a `rounds` that names nothing it sends, says a second for one, or is out of the
  // limits is left out, that tag alone.
  const rounds: ItemRounds[] = [];
  for (const t of getTags(event, "rounds").slice(0, ITEM_LIMITS.sends)) {
    const r: ItemRounds = { of: t[1] ?? "", count: Number(t[2]) };
    for (const word of t.slice(3)) {
      const [key, value] = word.split("=");
      if (key === "reload" || key === "every") r[key] = Number(value);
      // A word this reader doesn't know is as none said: the count and its times still hold.
      const how = RELOAD_KEYS.find((k) => k === key);
      if (how && reloadWordOk(how, value)) Object.assign(r, { [how]: value });
    }
    if (sends.some((x) => x.name === r.of) && !rounds.some((x) => x.of === r.of) && roundsOk(r)) rounds.push(r);
  }
  // Which of its own sounds goes with which moment: one it has, at a moment on the list.
  const plays: Partial<Record<ItemSoundMoment, string>> = {};
  for (const t of getTags(event, "plays").slice(0, ITEM_MOMENTS.length)) {
    const moment = t[1] as ItemSoundMoment;
    if ((ITEM_MOMENTS as readonly string[]).includes(moment) && moment !== ("rounds" as string) && typeof t[2] === "string" && itemSounds[t[2]] && !plays[moment]) plays[moment] = t[2];
  }
  // How it is held: a tag out of the limits is dropped, that tag alone, and never the note.
  const box = itemBox({ size, colliders });
  const grips = mainGripFirst(
    getTags(event, "grip")
      .slice(0, ITEM_LIMITS.grips)
      .map((t) => readGrip(t, box))
      .filter((g): g is ItemGrip => g !== null),
  );
  const carryWord = tag("carry")?.[1];
  const muzzle = numbers(tag("muzzle")?.[1], 3) as [number, number, number] | null;
  return {
    maker: event.pubkey,
    id: `${ITEM_KIND}:${event.pubkey}:${d}`,
    d,
    title,
    summary: cleanLine(tag("summary")?.[1], ITEM_LIMITS.summary),
    model,
    thumb: th ? cleanFile(th[1], th[2]) : null,
    size,
    colliders,
    clips,
    behaviors,
    fits: ITEM_FITS.filter((f) => fitsTag.includes(f)),
    use: tag("use")?.[1] === "granted" ? "granted" : "anyone",
    // Only exactly "no" keeps guests from it: a word that can't be read shuts nobody out.
    guests: tag("guests")?.[1] !== "no",
    // Named, and run by nothing yet: where it runs, and what it may ask for, is protocol/17-items.md.
    script: sc ? cleanFile(sc[1], sc[2]) : null,
    sounds: itemSounds,
    sends,
    rounds,
    plays,
    effects: getTags(event, "effect")
      .slice(0, ITEM_LIMITS.sends)
      .map((t): ItemEffect | null => {
        const take = -Number(t[3]);
        return typeof t[1] === "string" && PLAIN.test(t[1]) && t[2] === "health" && Number.isInteger(take) && take >= 1 && take <= 5 ? { of: t[1], state: "health", take } : null;
      })
      .filter((e): e is ItemEffect => e !== null),
    does: Object.fromEntries(
      getTags(event, "does")
        .filter((t) => t[1] === "use" || t[1] === "second")
        .map((t) => [t[1], cleanLine(t[2], ITEM_LIMITS.label)] as const)
        .filter((d) => d[1]),
    ),
    aim: readAim(tag("aim")),
    tints: getTags(event, "tint")
      .slice(0, ITEM_LIMITS.tints)
      .map((t) => ({ slot: t[1] ?? "", label: cleanLine(t[2], ITEM_LIMITS.label), color: t[3] ?? "" }))
      .filter((t, i, all) => PLAIN.test(t.slot) && t.label !== "" && HEX.test(t.color) && all.findIndex((x) => x.slot === t.slot) === i),
    grips,
    carry: (ITEM_CARRIES as readonly string[]).includes(carryWord ?? "") ? (carryWord as ItemCarry) : null,
    muzzle: muzzle && itemPoint(muzzle) && nearItemBox(muzzle, box) && sends.length > 0 ? muzzle : null,
    license: cleanLine(tag("license")?.[1], 40),
    at: Number.isInteger(event.created_at) ? event.created_at : 0,
  };
}
