/**
 * The names of far doors, large enough to read (docs/controls-kit.md, "Names on far doors").
 *
 * A door's sign is 2.2 m wide with letters 12 cm tall: right from a few steps off, a few pixels from across a hall. So
 * from `FAR_NAMES.from` metres on, the nearest doors in each direction show their name alone in the sign's place, at one
 * size in the visitor's view however far off they are. Walking up, it shrinks to the sign's own letters, and the sign
 * with its address is back before the door can be gone through by a press (`DOOR_REACH` is half as far).
 *
 * The rule is in angles, so it is one for a phone, a desk and a headset, and it goes by where the visitor stands, never
 * by where they look: turning the head changes nothing. A name gets the room to its neighbours: two lines at most, then
 * a little smaller, then cut with "…". Where there isn't room for a few letters, the door keeps its sign. Two names never
 * meet, a far sign that a name would run into is left out meanwhile, and a name hangs where the sign does, over every
 * doorway.
 *
 * Every hall in a scene shares one reckoning, so names of two halls don't run into each other either. Each name is a
 * label in the shared atlas: no draw of its own.
 */
import * as THREE from "three";
import { PORTAL_SIGN_HEIGHT, PORTAL_WIDTH } from "./gate-size.js";
import type { PortalGate } from "./home.js";

export const FAR_NAMES = {
  /** Metres from the eyes to a sign from which its door shows its name alone. Nearer, the sign as ever. */
  from: 6,
  /** And back to the sign only this much nearer: a step to and fro changes nothing. */
  hold: 0.4,
  /** Metres at which the name has grown from the sign's own letters to `letter`. */
  grown: 8.5,
  /** The letters' size in the view, in degrees (their font size: a capital is about 0.7 of it). */
  letter: 1.55,
  /** How much smaller they may be before a name is cut. */
  smaller: 0.8,
  lines: 2,
  /** The least and the most room a line has, in letters' sizes. With less than the least, the door keeps its sign. */
  roomLeast: 4,
  roomMost: 11,
  /** Kept free between two names, in degrees: more than a walk brings them together between two reckonings. */
  gap: 0.8,
  /** A far sign goes when a name comes this near to it, in degrees, and is back once the name is twice as far off. */
  clear: 1.5,
  /** A cut name says at least this many letters, or its door keeps its sign. A third name is shown whole or not at all. */
  cutLeast: 6,
  /** The most names within `around` degrees to either side of each other. */
  most: 3,
  around: 45,
  /** How often it is reckoned, and how long a name takes to come, and to go: it is gone before a neighbour takes its room. */
  lookS: 0.1,
  fadeS: 0.2,
  goneS: 0.1,
  /** How long its letters take to grow or shrink where its room changed, in seconds. */
  sizeS: 0.5,
} as const;

/** A sign's width, and its letters' size, in metres (presence.ts, `textSprite` at 2.2 m). */
const SIGN_WIDE = 2.2;
const SIGN_LETTER = (56 / 1024) * SIGN_WIDE;
/** Space beside and between a name's lines, in letters' sizes. */
export const FAR_NAME_PAD = 0.3;
const DEG = 180 / Math.PI;

/** How large a name's letters are in the view at a distance, in degrees: the sign's own at `from`, `letter` from `grown` on. */
export function farLetter(metres: number): number {
  const { from, grown, letter } = FAR_NAMES;
  const own = Math.atan(SIGN_LETTER / Math.max(0.1, metres)) * DEG;
  const k = Math.min(1, Math.max(0, (metres - from) / (grown - from)));
  return Math.max(own, own + (letter - own) * k * k * (3 - 2 * k));
}

/** A name laid out: its lines, the widest of them with its padding (in letters' sizes), its letters' share of full size. */
export interface FarWords {
  lines: string[];
  wide: number;
  share: number;
  cut: boolean;
}

/** A name in the room it has. `measure` gives a text's width in letters' sizes. */
export function farWords(name: string, room: number, measure: (text: string) => number): FarWords {
  const words = name.split(/\s+/).filter(Boolean);
  const lay = (most: number): { lines: string[]; cut: boolean } => {
    const lines: string[] = [];
    let line = "";
    const cutTo = (text: string): string => {
      const letters = [...text];
      while (letters.length > 1 && measure(`${letters.join("").trimEnd()}…`) > most) letters.pop();
      return `${letters.join("").trimEnd()}…`;
    };
    for (let i = 0; i < words.length; i++) {
      const longer = line ? `${line} ${words[i]}` : words[i]!;
      if (measure(longer) <= most) {
        line = longer;
        continue;
      }
      // The last line, or a word that fits no line: as much of it as there is room for.
      if (lines.length === FAR_NAMES.lines - 1 || !line) return { lines: [...lines, cutTo(longer)], cut: true };
      lines.push(line);
      line = "";
      i--;
    }
    if (line) lines.push(line);
    return { lines, cut: false };
  };
  const inner = Math.min(room, FAR_NAMES.roomMost) - 2 * FAR_NAME_PAD;
  let laid = lay(inner);
  let share = 1;
  const smaller = () => {
    const small = lay(inner / FAR_NAMES.smaller);
    if (!small.cut) [laid, share] = [small, FAR_NAMES.smaller];
  };
  if (laid.cut) smaller();
  if (laid.cut && words.length > 1 && /^the$/i.test(words[0]!)) {
    // Its article first, before any of its name: "Clockmaker's Workshop".
    words.shift();
    laid = lay(inner);
    if (laid.cut) smaller();
  }
  return { ...laid, share, wide: (Math.max(0, ...laid.lines.map(measure)) + 2 * FAR_NAME_PAD) * share };
}

/** A door as the reckoning sees it: its sign's middle from the eyes, in metres. */
export interface FarDoor {
  x: number;
  y: number;
  z: number;
  name: string;
  /** What it shows now, so that a step to and fro changes nothing. */
  now?: { words: FarWords; room: number } | null;
  /** Its sign is left out now, for a name that would run into it. */
  out?: boolean;
  /** It keeps its sign whatever happens (the door to the main place). */
  keeps?: boolean;
}

/** What each door shows: its sign, nothing (a name runs across where its sign would be), or its name. */
export type FarShows = { is: "sign" } | { is: "none" } | { is: "name"; words: FarWords; room: number };

const apart = (a: number, b: number): number => Math.abs(((((a - b) % 360) + 540) % 360) - 180);

export function farNames(doors: readonly FarDoor[], measure: (text: string) => number): FarShows[] {
  const { from, hold, gap, clear, most, around, roomLeast, roomMost } = FAR_NAMES;
  const shows: FarShows[] = doors.map(() => ({ is: "sign" }));
  const seen = doors.map((d, i) => {
    const far = Math.hypot(d.x, d.y, d.z);
    const flat = Math.max(0.1, Math.hypot(d.x, d.z));
    return {
      i,
      d,
      far,
      at: Math.atan2(d.x, -d.z) * DEG,
      sign: Math.atan(SIGN_WIDE / 2 / flat) * DEG,
      frame: Math.atan((PORTAL_WIDTH / 2 + 0.1) / flat) * DEG,
      letter: farLetter(far),
      isFar: !d.keeps && far > from - (d.now ? hold : 0),
      wants: 0,
      room: 0,
    };
  });
  type Seen = (typeof seen)[number];
  const near = seen.filter((s) => !s.isFar);
  const far = seen.filter((s) => s.isFar && s.d.name).sort((a, b) => a.far - (a.d.now ? hold : 0) - (b.far - (b.d.now ? hold : 0)) || a.i - b.i);
  const chosen: Seen[] = [];
  /** Doors nearer than a name that got none: a name keeps clear of their doorways. */
  const passed: Seen[] = [];
  /** The room a name has among these others, in its own letters' sizes. */
  const roomOf = (s: Seen, others: readonly Seen[]): number => {
    let half = (roomMost * s.letter) / 2;
    for (const o of others) {
      if (o === s) continue;
      const to = apart(s.at, o.at);
      // Half the way between them each, and what the other leaves of its half.
      half = Math.min(half, Math.max(to / 2, to - o.wants / 2) - gap / 2);
      // Over a much nearer neighbour, a name would hang in front of its doorway's top.
      if (s.far > o.far * 1.5) half = Math.min(half, to - o.frame);
    }
    for (const o of near) half = Math.min(half, apart(s.at, o.at) - o.sign - gap);
    for (const o of passed) if (o.far < s.far) half = Math.min(half, apart(s.at, o.at) - o.frame);
    return (2 * half) / s.letter;
  };
  for (const s of far) {
    const beside = chosen.filter((o) => apart(o.at, s.at) <= around).length;
    if (beside >= most) {
      passed.push(s);
      continue;
    }
    s.wants = farWords(s.d.name, roomMost, measure).wide * s.letter;
    const next = [...chosen, s];
    // Nothing one could tell it by: its sign, and the room for the others.
    const says = farWords(s.d.name, roomOf(s, next), measure);
    const poor = says.cut && (beside > 1 || says.lines.join("").length - 1 < FAR_NAMES.cutLeast);
    if (poor || next.some((o) => roomOf(o, next) < roomLeast - (o.d.now ? 0.4 : 0))) passed.push(s);
    else chosen.push(s);
  }
  const said = new Map<string, string>();
  const spans: { at: number; half: number }[] = [];
  for (const s of chosen) {
    s.room = roomOf(s, chosen);
    const now = s.d.now;
    // The words it has, while they fit and there isn't clearly more room for them.
    const keep = now && now.words.wide <= s.room && s.room < now.room + 0.75;
    const words = keep ? now.words : farWords(s.d.name, s.room, measure);
    const key = words.lines.join("\n");
    // Cut, two worlds could read the same: the further one keeps its sign, whose rest is a few steps nearer.
    if ((said.get(key) ?? s.d.name) !== s.d.name) continue;
    said.set(key, s.d.name);
    shows[s.i] = { is: "name", words, room: keep ? now.room : s.room };
    spans.push({ at: s.at, half: (words.wide * s.letter) / 2 });
  }
  for (const s of far) if (shows[s.i]!.is === "sign" && spans.some((n) => apart(n.at, s.at) < n.half + s.sign + clear * (s.d.out ? 2 : 1))) shows[s.i] = { is: "none" };
  return shows;
}

/** What a hall's doors show now, and how far each has come (0 to 1). */
interface Kept {
  shows: FarShows;
  /** What it last showed as a name, while that fades. */
  words: FarWords | null;
  /** Wider words it is to have, if the next reckoning says so too: a name that gives way has gone by then. */
  wider: string | null;
  /** Its letters' share of full size now (`FarWords.share`), on its way to the words'. */
  share: number;
  name: number;
  sign: number;
}
interface Owner {
  gates: PortalGate[];
  /** Seconds since its doors were last reckoned. */
  since: number;
  kept: Map<PortalGate, Kept>;
}
/** Every owner of doors in a scene, by what stands at the top of it. */
const scenes = new WeakMap<THREE.Object3D, Set<Owner>>();

let ruler: CanvasRenderingContext2D | null = null;
const widths = new Map<string, number>();
/** A text's width in letters' sizes, in the font the names are drawn in. */
const measured = (text: string): number => {
  const was = widths.get(text);
  if (was !== undefined) return was;
  ruler ??= document.createElement("canvas").getContext("2d");
  if (!ruler) return text.length * 0.6;
  ruler.font = "bold 56px system-ui, sans-serif";
  const wide = ruler.measureText(text).width / 56;
  if (widths.size > 2000) widths.clear();
  widths.set(text, wide);
  return wide;
};

export interface FarNames {
  /** A frame's step: the doors standing, and where the visitor's eyes are in the world. */
  update(dt: number, gates: Iterable<PortalGate>, eyes: THREE.Vector3): void;
  /** For trials: each door that shows its name alone, or nothing. */
  info(): { name: string; shows: "name" | "none"; lines: string[]; letter: number }[];
  dispose(): void;
}

/** The names of one owner's doors: a hall's, or a world's own. */
export function createFarNames(): FarNames {
  const mine: Owner = { gates: [], since: Infinity, kept: new Map() };
  let scene: THREE.Object3D | null = null;
  const at = new THREE.Vector3();
  const from = (gate: PortalGate, eyes: THREE.Vector3) => at.set(0, PORTAL_SIGN_HEIGHT, 0).applyMatrix4(gate.group.matrixWorld).sub(eyes);
  const stands = (gate: PortalGate): boolean => {
    for (let o: THREE.Object3D | null = gate.group; o; o = o.parent) if (!o.visible) return false;
    return true;
  };
  const leave = () => {
    const owners = scene && scenes.get(scene);
    owners?.delete(mine);
    scene = null;
  };
  /** Every owner's doors in the scene at once, for all of them: whoever's turn comes first does it. */
  const reckon = (eyes: THREE.Vector3) => {
    const all: { gate: PortalGate; owner: Owner; door: FarDoor }[] = [];
    for (const owner of scenes.get(scene!)!) {
      owner.since = 0;
      for (const gate of owner.gates) {
        if (!stands(gate)) continue;
        // A door just stood has no place of its own until the next frame is drawn: worked out here.
        gate.group.updateWorldMatrix(true, false);
        const { x, y, z } = from(gate, eyes);
        const shows = owner.kept.get(gate)?.shows;
        all.push({ gate, owner, door: { x, y, z, name: gate.name, now: shows?.is === "name" ? shows : null, out: shows?.is === "none", keeps: gate.main } });
      }
    }
    farNames(all.map((a) => a.door), measured).forEach((shows, i) => {
      const { gate, owner } = all[i]!;
      const k = owner.kept.get(gate);
      if (k && k.shows.is === "name" && shows.is === "name" && shows.words.wide > k.shows.words.wide) {
        const lines = shows.words.lines.join("\n");
        if (k.wider !== lines) return void (k.wider = lines);
      }
      if (k) [k.shows, k.wider] = [shows, null];
      else if (shows.is !== "sign") owner.kept.set(gate, { shows, words: null, wider: null, share: 1, name: 0, sign: 1 });
    });
  };
  return {
    update(dt, gates, eyes) {
      mine.gates = [...gates];
      const first = mine.gates[0];
      let top: THREE.Object3D | null = first?.group ?? null;
      while (top?.parent) top = top.parent;
      if (top !== scene) {
        leave();
        scene = top;
        if (scene) {
          const owners = scenes.get(scene) ?? new Set<Owner>();
          scenes.set(scene, owners.add(mine));
        }
        mine.since = Infinity;
      }
      const standing = new Set(mine.gates);
      for (const [gate, k] of mine.kept)
        if (!standing.has(gate)) {
          // Taken away: its sign as ever, for when it stands again.
          k.words = null;
          gate.setFarName(null);
          mine.kept.delete(gate);
        }
      if (!scene) return;
      mine.since += Math.max(0, dt);
      if (mine.since >= FAR_NAMES.lookS) reckon(eyes);
      const step = Math.max(0, dt) / FAR_NAMES.fadeS;
      for (const [gate, k] of mine.kept) {
        const { shows } = k;
        if (shows.is === "name") {
          const { share } = shows.words;
          const by = ((1 - FAR_NAMES.smaller) * Math.max(0, dt)) / FAR_NAMES.sizeS;
          k.share = k.name === 0 ? share : k.share + Math.min(by, Math.max(-by, share - k.share));
          k.words = shows.words;
        }
        k.name = shows.is === "name" ? Math.min(1, k.name + step) : Math.max(0, k.name - Math.max(0, dt) / FAR_NAMES.goneS);
        k.sign = shows.is === "sign" ? Math.min(1, k.sign + step) : Math.max(0, k.sign - step);
        if (shows.is === "sign" && k.name === 0 && k.sign === 1) {
          gate.setFarName(null);
          mine.kept.delete(gate);
          continue;
        }
        const far = from(gate, eyes).length();
        const { from: near, grown } = FAR_NAMES;
        gate.setFarName({
          words: k.words?.lines.join("\n") ?? "",
          letter: far * Math.tan(farLetter(far) / DEG) * k.share,
          down: Math.min(1, Math.max(0, (far - near) / (grown - near))),
          name: k.name,
          sign: k.sign,
        });
      }
    },
    info: () =>
      [...mine.kept].flatMap(([gate, { shows }]) =>
        shows.is === "sign" ? [] : [{ name: gate.name, shows: shows.is, lines: shows.is === "name" ? [...shows.words.lines] : [], letter: shows.is === "name" ? shows.words.share : 0 }],
      ),
    dispose() {
      for (const gate of mine.kept.keys()) gate.setFarName(null);
      mine.kept.clear();
      mine.gates = [];
      leave();
    },
  };
}
