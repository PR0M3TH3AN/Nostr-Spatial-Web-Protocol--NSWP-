/**
 * Items in play: what an item's own logic may ask for, the things it sends out, and what happens to a person one
 * of them reaches (protocol/17-items.md, "What an item does" and "People as part of the game").
 *
 * This file is the pure part, the same for every engine: what is said between the people in a room, the arc a
 * thing flies on, the ceilings on all of it, and what a person's state is. It draws nothing and runs nothing.
 *
 * Who decides what:
 * - **The item's script** (on its carrier's device only) decides when it sends something out.
 * - **Everyone's kit** flies the same arc from the same few numbers, so everyone sees the same flight.
 * - **The person it reaches** decides that it reached them, by their own device, and says so.
 * - **The world** decides what that means. Where it says nothing, these are the rules.
 */
import { isHex64 } from "./event.js";
import { itemCoordinate } from "./bag.js";
import { hypot3 } from "./hypot.js";

/** How fast things fall, in metres a second, each second. The same everywhere, so an arc is the same for all. */
export const GRAVITY = 9.8;

export const PLAY_LIMITS = {
  /** The fastest anything may be sent out, in metres a second. */
  speed: 40,
  /** The longest a thing may stay stuck where it landed, in seconds. */
  stick: 10,
  /** The most a thing's aim may be thrown off at random, in radians either way: about six degrees. */
  spread: 0.1,
  /** The longest a thing may fly before it is gone, in seconds. */
  life: 5,
  /** How far from the middle of a world anything may be said to start, in metres. */
  far: 10000,
  /** How many things one person may send out: a burst, and then so many a second. */
  burst: 8,
  perSecond: 6,
  /**
   * How many of anyone's things are flown or left lying at once, by default: safe on a headset in a full room. The
   * oldest go first. A world may raise it by its own code, to `flownTop` at most; and no one sender, a visitor or a
   * world's own body, has more than `flownEach` of them at once.
   */
  flown: 48,
  flownEach: 12,
  flownTop: 192,
  /** How long a hit may wait for the person hit to say so, in seconds, before the thing drops off them. */
  agree: 0.6,
  /** The most an item's own words may be: its counter. */
  words: 24,
} as const;

const NAME = /^[a-z][a-z0-9-]{0,23}$/;
const num = (x: number) => String(Math.round(x * 1000) / 1000);
const finite = (xs: number[], most: number) => xs.every((x) => Number.isFinite(x) && Math.abs(x) <= most);

/** One thing sent out: which of its item's things it is, where it started, and how it was going. */
export interface Shot {
  /** Its number among the things its sender has sent out on this visit. */
  id: number;
  /** Which of the item's described things it is. */
  name: string;
  from: [number, number, number];
  /** Metres a second. */
  velocity: [number, number, number];
  /** How long it stays where it lands, in seconds. */
  stick: number;
  /**
   * How much the air slows it, where its item says it is a bullet (`ItemSend.bullet`). Never said to a room: whoever
   * draws it takes it from the item (`flownAs`). Left out, nothing slows it.
   */
  slows?: number;
}

/**
 * What a bullet may be (`ItemSend.bullet`; protocol/17-items.md, "A bullet"): how fast, how much the air slows it, and
 * when it is gone, in seconds and in metres of its way. How often one may be sent is as for anything else (`PLAY_LIMITS`).
 */
export const BULLET_LIMITS = { speed: 1000, slows: [0.001, 1], life: 2, way: 800 } as const;

/**
 * A thing sent out, as it is said to a room. Null if it couldn't be: no name, a place or a speed that isn't a
 * number. Speed and stick are brought within their ceilings here, and again by whoever reads it.
 */
export function buildShot(o: Shot): string | null {
  const shot = cleanShot(o, o?.slows ? BULLET_LIMITS.speed : PLAY_LIMITS.speed);
  return shot ? `shot:${shot.id},${shot.name},${[...shot.from, ...shot.velocity, shot.stick].map(num).join(",")}` : null;
}

function cleanShot(o: Shot, most: number): Shot | null {
  if (!o || !Number.isInteger(o.id) || o.id < 0 || o.id > 0xffffffff || typeof o.name !== "string" || !NAME.test(o.name)) return null;
  if (!Array.isArray(o.from) || o.from.length !== 3 || !finite(o.from, PLAY_LIMITS.far)) return null;
  if (!Array.isArray(o.velocity) || o.velocity.length !== 3 || !finite(o.velocity, 1e6)) return null;
  const speed = hypot3(o.velocity[0], o.velocity[1], o.velocity[2]);
  if (speed < 0.01) return null;
  const k = Math.min(1, most / speed);
  const stick = Number.isFinite(o.stick) ? Math.min(PLAY_LIMITS.stick, Math.max(0, o.stick)) : 0;
  return { id: o.id, name: o.name, from: [...o.from] as Shot["from"], velocity: o.velocity.map((v) => v * k) as Shot["velocity"], stick };
}

/**
 * Read what a member said they sent out. Null for anything that isn't one. `most`: the fastest it may be, where the
 * reader looks at the item afterwards (`flownAs`); left out, the fastest anything but a bullet may be.
 */
export function parseShot(text: unknown, most: number = PLAY_LIMITS.speed): Shot | null {
  if (typeof text !== "string" || !text.startsWith("shot:") || text.length > 200) return null;
  const parts = text.slice(5).split(",");
  if (parts.length !== 9) return null;
  const n = parts.slice(2).map(Number);
  return cleanShot({ id: Number(parts[0]), name: parts[1]!, from: [n[0]!, n[1]!, n[2]!], velocity: [n[3]!, n[4]!, n[5]!], stick: n[6]! }, most);
}

/** A thing sent as its own item lets it fly: a bullet up to its own speed, slowed by the air; anything else as ever. */
export function flownAs(shot: Shot, bullet?: { speed: number; slows: number }): Shot {
  const flown = cleanShot(shot, bullet ? Math.min(bullet.speed, BULLET_LIMITS.speed) : PLAY_LIMITS.speed) ?? shot;
  return bullet ? { ...flown, slows: bullet.slows } : flown;
}

/**
 * How far a bullet has flown along the way it was sent, how far it has fallen below it, and how fast it still goes,
 * `t` seconds after it was sent at `speed`. The air slows it by `slows` times its speed to the power 1.5, which is near
 * enough to what is measured from 900 to 300 metres a second, and has an answer in one step: so everyone gets the same,
 * however often they draw. With u = 1 / √speed, u grows evenly with time.
 */
export function bulletAt(speed: number, slows: number, t: number): { way: number; fall: number; speed: number } {
  const u0 = 1 / Math.sqrt(speed);
  const u = u0 + (slows * t) / 2;
  return {
    way: (2 / slows) * (1 / u0 - 1 / u),
    fall: ((4 * GRAVITY) / (3 * slows * slows)) * ((u * u - u0 * u0) / 2 + (u0 * u0 * u0) / u - u0 * u0),
    speed: 1 / (u * u),
  };
}

/** How long a bullet takes to fly so many metres of its way: endless where the air stops it before that. */
export function bulletTakes(speed: number, slows: number, way: number): number {
  const left = Math.sqrt(speed) - (way * slows) / 2;
  return left > 0 ? (2 / slows) * (1 / left - 1 / Math.sqrt(speed)) : Infinity;
}

/** Where a thing is, `t` seconds after it was sent out: straight on, and falling; a bullet slower as it goes. */
export function shotAt(shot: Pick<Shot, "from" | "velocity" | "slows">, t: number): [number, number, number] {
  if (shot.slows) {
    const speed = hypot3(shot.velocity[0], shot.velocity[1], shot.velocity[2]);
    const { way, fall } = bulletAt(speed, shot.slows, t);
    const k = way / speed;
    return [shot.from[0] + shot.velocity[0] * k, shot.from[1] + shot.velocity[1] * k - fall, shot.from[2] + shot.velocity[2] * k];
  }
  return [shot.from[0] + shot.velocity[0] * t, shot.from[1] + shot.velocity[1] * t - 0.5 * GRAVITY * t * t, shot.from[2] + shot.velocity[2] * t];
}

/** Someone saying a thing reached them: whose it was, which, and where on them (from their feet, in metres). */
export interface Hit {
  /** Who sent it out. */
  by: string;
  id: number;
  /** Where it struck, from the middle of where they stand, at floor height. */
  at: [number, number, number];
}

export function buildHit(o: Hit): string | null {
  if (!o || !isHex64(o.by) || !Number.isInteger(o.id) || o.id < 0 || !Array.isArray(o.at) || o.at.length !== 3 || !finite(o.at, 4)) return null;
  return `hit:${o.by},${o.id},${o.at.map(num).join(",")}`;
}

export function parseHit(text: unknown): Hit | null {
  if (typeof text !== "string" || !text.startsWith("hit:") || text.length > 160) return null;
  const parts = text.slice(4).split(",");
  if (parts.length !== 5) return null;
  const at = parts.slice(2).map(Number) as Hit["at"];
  const hit = { by: parts[0]!, id: Number(parts[1]), at };
  return buildHit(hit) ? hit : null;
}

/** Something an item did that the others see or hear: one of its own sounds, or one of its own animations. */
export interface Did {
  kind: "sound" | "clip";
  name: string;
}
const CLIP = /^[\w .-]{1,64}$/;
/**
 * A movement of an item's that is a pose and not a moment: its name begins with this. A pose stays as it ended,
 * until another pose is played: the darts left in a magazine, a lid that is open. Any other movement is played
 * once and the thing is as it was. Which is which is its maker's to say, in the name they give it in the model.
 */
export const POSE = "pose";
export const isPose = (clip: string): boolean => clip.startsWith(POSE);

export function buildDid(o: Did): string | null {
  if (!o || (o.kind !== "sound" && o.kind !== "clip") || typeof o.name !== "string") return null;
  if (o.kind === "sound" ? !NAME.test(o.name) : !CLIP.test(o.name)) return null;
  return `did:${o.kind},${o.name}`;
}

export function parseDid(text: unknown): Did | null {
  if (typeof text !== "string" || !text.startsWith("did:") || text.length > 90) return null;
  const at = text.indexOf(",");
  const did = { kind: text.slice(4, at) as Did["kind"], name: text.slice(at + 1) };
  return at > 0 && buildDid(did) ? did : null;
}

// ---------------------------------------------------------------- a holder's own colours

/**
 * The colours a visitor is offered for an item's tints. Whoever reads a colour takes any that is written as one;
 * these are only what the kit's own menu steps through.
 */
export const TINT_PALETTE: readonly { name: string; color: string }[] = [
  { name: "Orange", color: "#f2691c" },
  { name: "Red", color: "#e8362c" },
  { name: "Pink", color: "#f04f9a" },
  { name: "Purple", color: "#8b5cf6" },
  { name: "Blue", color: "#2f7df6" },
  { name: "Cyan", color: "#35f0e0" },
  { name: "Green", color: "#46d95a" },
  { name: "Lime", color: "#b6ea2e" },
  { name: "Yellow", color: "#f8c62c" },
  { name: "White", color: "#f4f1ea" },
];

/** A holder's choice of colours, kept to the tints the item says it has and to colours written as colours. */
export function cleanTints(item: { tints: readonly { slot: string }[] } | null | undefined, chosen: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!item || !chosen || typeof chosen !== "object" || Array.isArray(chosen)) return out;
  for (const { slot } of item.tints) {
    const color = (chosen as Record<string, unknown>)[slot];
    if (typeof color === "string" && /^#[0-9a-f]{6}$/.test(color)) out[slot] = color;
  }
  return out;
}

/** The colours someone chose for what they hold, as they say them to a room: "tint:accent=f2691c,dart=35f0e0". */
export function buildTints(chosen: Record<string, string>): string {
  const parts = Object.entries(chosen ?? {})
    .filter(([slot, color]) => NAME.test(slot) && /^#[0-9a-f]{6}$/.test(color))
    .slice(0, 4)
    .map(([slot, color]) => `${slot}=${color.slice(1)}`);
  return `tint:${parts.join(",")}`;
}

/** Read them. Null for anything that isn't that; an empty choice is "as its maker made it". */
export function parseTints(text: unknown): Record<string, string> | null {
  if (typeof text !== "string" || !text.startsWith("tint:") || text.length > 120) return null;
  const out: Record<string, string> = {};
  for (const part of text.slice(5).split(",").filter(Boolean).slice(0, 4)) {
    const [slot, color] = part.split("=");
    if (!slot || !NAME.test(slot) || !/^[0-9a-f]{6}$/.test(color ?? "")) return null;
    out[slot] = `#${color}`;
  }
  return out;
}

/** What is on, of a held thing's own lamp and laser (protocol/17-items.md, "A lamp and a laser"). */
export interface Lit {
  lamp: boolean;
  laser: boolean;
}
/** As its holder says it to a room: "lit:lamp,laser", "lit:lamp", "lit:laser", and "lit:" for both off. */
export function buildLit(lit: Lit): string {
  return `lit:${[lit?.lamp ? "lamp" : "", lit?.laser ? "laser" : ""].filter(Boolean).join(",")}`;
}
/** Read it. Null for anything that isn't one of those four. */
export function parseLit(text: unknown): Lit | null {
  if (typeof text !== "string" || !/^lit:(lamp|laser|lamp,laser)?$/.test(text)) return null;
  const on = text.slice(4).split(",");
  return { lamp: on.includes("lamp"), laser: on.includes("laser") };
}

/**
 * What someone wears on their head, as they say it to a room (protocol/17-items.md, "Worn things"): the hat's
 * coordinate and the colours they chose for it, as a held thing's are said: "wear:37303:<maker>:party
 * tint:cone=ff5fa2,pom=ffe14d". "wear:" alone is wearing nothing. Everyone who hears it fetches and checks the hat
 * for themselves, or draws none.
 */
export function buildWear(item: string, tints: Record<string, string> = {}): string {
  const coordinate = itemCoordinate(item);
  if (!coordinate) return "wear:";
  const chosen = buildTints(tints);
  return chosen === "tint:" ? `wear:${coordinate}` : `wear:${coordinate} ${chosen}`;
}

/** Read it: the hat ("" for none) and its colours. Null for anything that isn't that. */
export function parseWear(text: unknown): { item: string; tints: Record<string, string> } | null {
  if (typeof text !== "string" || !text.startsWith("wear:") || text.length > 300) return null;
  const [said, colours, ...more] = text.slice(5).split(" ");
  if (more.length) return null;
  const item = itemCoordinate(said);
  if (said && !item) return null;
  const tints = colours === undefined ? {} : parseTints(colours);
  return tints && (item || !colours) ? { item, tints } : null;
}

// ---------------------------------------------------------------- a person's state

/**
 * The state a world keeps of a person, where it keeps none of its own: health. It is theirs to say, as a hit is.
 * A world with a game of its own defines what it likes; this is what a place that only allows items has.
 */
export const HEALTH = {
  /** How much someone has when nothing has reached them. */
  full: 5,
  /** The most one thing may take at once. */
  most: 5,
  /** After this long with nothing reaching them, it begins to come back, in seconds. */
  restSeconds: 4,
  /** And then one comes back every so many seconds, until they are full. */
  regenSeconds: 1,
  /** How long they stay at nothing before they are back to full, in seconds. Nothing reaches them meanwhile. */
  downSeconds: 3,
} as const;

/** How much of something a person has, as they say it to the room: "st:health,3,5". */
export interface PersonState {
  name: "health";
  value: number;
  full: number;
}

export function buildState(o: PersonState): string | null {
  if (!o || o.name !== "health" || !Number.isInteger(o.value) || !Number.isInteger(o.full) || o.full < 1 || o.full > 1000 || o.value < 0 || o.value > o.full) return null;
  return `st:${o.name},${o.value},${o.full}`;
}

export function parseState(text: unknown): PersonState | null {
  if (typeof text !== "string" || !text.startsWith("st:") || text.length > 40) return null;
  const [name, value, full] = text.slice(3).split(",");
  const state = { name: name as "health", value: Number(value), full: Number(full) };
  return buildState(state) ? state : null;
}

/**
 * What a person has after something reached them, by the rules of a place with none of its own: `by` is taken
 * (never more than `HEALTH.most` at once, never below nothing).
 */
export function struck(value: number, by: number): number {
  const take = Math.min(HEALTH.most, Math.max(0, Math.round(Math.abs(by))));
  return Math.max(0, Math.round(value) - take);
}

// ---------------------------------------------------------------- reaching a person

/**
 * Where along the way from `a` to `b` a thing first meets a person: a standing capsule of `radius`, from their feet
 * at `feet` up to `height`. Returns how far along (0 at `a`, 1 at `b`), or null if it passes them by. A person is
 * a simple shape that things can hit, and never the drawn figure.
 */
export function meetsPerson(a: readonly number[], b: readonly number[], feet: readonly number[], height: number, radius: number): number | null {
  // The capsule's spine runs from one radius above the floor to one radius below the top.
  const lo = feet[1]! + radius;
  const hi = Math.max(lo, feet[1]! + height - radius);
  const d = [b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!];
  let best: number | null = null;
  // Nowhere on its way over the floor as near as their width: passed by at once, however long the way (a bullet's step).
  const flat = d[0]! * d[0]! + d[2]! * d[2]!;
  const [ex, ez] = [feet[0]! - a[0]!, feet[2]! - a[2]!];
  const near = flat > 0 ? Math.min(1, Math.max(0, (ex * d[0]! + ez * d[2]!) / flat)) : 0;
  if ((ex - d[0]! * near) ** 2 + (ez - d[2]! * near) ** 2 > radius * radius * 1.000001) return null;
  // Walked in small steps: a dart's step in one frame is short, and this needs no more than that.
  const length = hypot3(d[0]!, d[1]!, d[2]!);
  // No way at all, where a number on it isn't one: nobody is met on it, and nothing is counted by it.
  if (!Number.isFinite(length)) return null;
  const steps = Math.max(1, Math.ceil(length / (radius / 2)));
  // Of those steps only the ones over the floor within their width: a long way is looked at only where it passes them.
  const beside = flat > 0 ? (radius * 1.001) / Math.sqrt(flat) : 1;
  const last = Math.min(steps, Math.ceil((near + beside) * steps));
  for (let i = Math.max(0, Math.floor((near - beside) * steps)); i <= last; i++) {
    const t = i / steps;
    const p = [a[0]! + d[0]! * t, a[1]! + d[1]! * t, a[2]! + d[2]! * t];
    const y = Math.min(hi, Math.max(lo, p[1]!));
    if (hypot3(p[0]! - feet[0]!, p[1]! - y, p[2]! - feet[2]!) <= radius) {
      best = t;
      break;
    }
  }
  return best;
}

/** A person's shape for things to hit: how tall, and how wide, in metres. */
export const PERSON_SHAPE = { radius: 0.28 } as const;

// ---------------------------------------------------------------- what an item's logic may ask for

/**
 * Everything an item's script may ask of the kit, and how often (protocol/17-items.md, "An item's own logic").
 * A closed list: a script that asks for anything else is asking for nothing. Each is `burst` at once, and then
 * `perSecond`.
 */
export const ITEM_ASKS = {
  /** Play one of its own sounds, by name. */
  play: { burst: 6, perSecond: 6 },
  /** Play one of its own animations, by name. */
  clip: { burst: 8, perSecond: 8 },
  /** Send out one of the things it has described. */
  send: { burst: PLAY_LIMITS.burst, perSecond: PLAY_LIMITS.perSecond },
  /** Show its own words: a counter. */
  show: { burst: 8, perSecond: 8 },
  /** Begin a reload, where its note says how many it holds (`rounds`): the kit keeps the count. */
  reload: { burst: 2, perSecond: 2 },
} as const;
export type ItemAsk = keyof typeof ITEM_ASKS;

/**
 * What an item's script is told of: its own item, and the passing of time. Nothing of the visitor or the world.
 * Where its note says how many it holds (`rounds`), the kit keeps the count and tells it: `sent` (with how many are
 * left), `empty` (one was asked for with none left), `reloading` and `reloaded`.
 */
export const ITEM_EVENTS = ["held", "away", "use", "second", "tick", "sent", "empty", "reloading", "reloaded"] as const;
export type ItemEvent = (typeof ITEM_EVENTS)[number];

/** The longest an item's script may be, in bytes, and how long it may go without answering before it is stopped. */
export const SCRIPT_LIMITS = { bytes: 64_000, silentMs: 3000 } as const;

/** A gate that lets `burst` through at once and then `perSecond`: for what one person, or one script, may ask. */
export function createRate(burst: number, perSecond: number): { take(nowMs: number): boolean } {
  let have = burst;
  let last: number | null = null;
  return {
    take(nowMs) {
      if (last !== null) have = Math.min(burst, have + ((nowMs - last) / 1000) * perSecond);
      last = nowMs;
      if (have < 1) return false;
      have -= 1;
      return true;
    },
  };
}

/** An ask as the kit takes it from a script: its name on the list, and what goes with it, tidied. Null otherwise. */
export function cleanAsk(name: unknown, args: unknown): { ask: "play" | "clip"; name: string } | { ask: "send"; name: string; speed: number; stick: number; lift: number; spread: number } | { ask: "show"; text: string } | { ask: "reload" } | null {
  const a = Array.isArray(args) ? args : [];
  if (name === "reload") return { ask: "reload" };
  if (name === "play") return typeof a[0] === "string" && NAME.test(a[0]) ? { ask: "play", name: a[0] } : null;
  if (name === "clip") return typeof a[0] === "string" && CLIP.test(a[0]) ? { ask: "clip", name: a[0] } : null;
  if (name === "show") {
    if (typeof a[0] !== "string") return null;
    // Its own few words: plain letters, digits and a little punctuation, so nothing can pass for the kit's own.
    return { ask: "show", text: [...a[0].replace(/[^\p{L}\p{N} /:.,+\-·]/gu, "")].slice(0, PLAY_LIMITS.words).join("") };
  }
  if (name === "send") {
    const o = (a[1] && typeof a[1] === "object" ? a[1] : {}) as Record<string, unknown>;
    const within = (x: unknown, least: number, most: number, otherwise: number) => (typeof x === "number" && Number.isFinite(x) ? Math.min(most, Math.max(least, x)) : otherwise);
    return typeof a[0] === "string" && NAME.test(a[0]) ? { ask: "send", name: a[0], speed: within(o.speed, 1, PLAY_LIMITS.speed, 12), stick: within(o.stick, 0, PLAY_LIMITS.stick, 3), lift: within(o.lift, -0.5, 0.5, 0), spread: within(o.spread, 0, PLAY_LIMITS.spread, 0) } : null;
  }
  return null;
}
