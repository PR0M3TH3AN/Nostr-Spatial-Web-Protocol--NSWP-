/**
 * Items in play, drawn (protocol/17-items.md): the things an item sends out, what they do to the people they
 * reach, and the item's own logic.
 *
 * Who decides what, here:
 * - **The item's script** runs in its locked box on the device of whoever carries it (`item-box.ts`). It asks for
 *   one of a few things; this file does them, or doesn't.
 * - **Every device flies a thing the same way,** from the few numbers its sender said (`shotAt` in the core):
 *   straight on and falling, so it has to be aimed higher to go further.
 * - **It sticks to whatever solid shape it meets:** any mesh of the world. Nothing of the world has to be an
 *   item. It lets go after a few seconds, drops, and is gone.
 * - **The person a thing reaches decides that it did,** on their own device, and says so. Until they have, it
 *   only looks stuck to them, and drops off if they never say so.
 * - **What it does to them is the world's rule.** Where the world has none, it takes from their health
 *   (`HEALTH`), which comes back by itself.
 *
 * Nothing here runs anything of an item on anyone's device but its carrier's. What the others get is words: a
 * thing was sent out from here, going this way.
 */
import {
  hypot3,
  bulletAt,
  bulletTakes,
  BULLET_LIMITS,
  buildDid,
  buildHit,
  buildShot,
  buildState,
  cleanItemsRule,
  itemAllowed,
  isPose,
  createRate,
  flownAs,
  GRAVITY,
  HEALTH,
  howHeld,
  meetsPerson,
  parseDid,
  parseHit,
  parseShot,
  parseState,
  PERSON_SHAPE,
  PLAY_LIMITS,
  shotAt,
  struck,
  type Item,
  type ItemBullet,
  type ItemLists,
  type ItemSend,
  type ItemSoundMoment,
  type Shot,
} from "@nswp/core";
import * as THREE from "three";
import { heldCounter } from "./held-view.js";
import type { HeldLamp, HeldLamps } from "./held-lamp.js";
import { firstShape, readyShapes } from "./first-shape.js";
import { createLaserSeen, LASER, laserTurn, laserWait, type LaserSeen } from "./laser.js";
import { onSceneFrame } from "./scene-frame.js";
import { createBulletHeard, PASSING, SHOT_CARRIES, SOUND_SPEED, type BulletHeard } from "./bullet-heard.js";
import { BULLET_STREAK, createBulletStreak, createStrikes, madeOf, type BulletStreak, type MadeOf, type Strikes, type Tracers } from "./bullets.js";
import { allowScript, mayHold, scriptAllowed } from "./hold.js";
import { runInBox, type BoxAsk, type BoxRun, type ItemBoxOptions } from "./item-box.js";
import { showsItems } from "./item-store.js";
import type { Items } from "./items.js";
import type { ForeignSound, Sounds } from "./sound.js";

/** Someone else in the room, as this needs them: where they are, what to stick things to, what they hold. */
export interface PlayPerson {
  pubkey: string;
  /** Where their head is, in the world. */
  head: THREE.Vector3;
  /** Something of theirs that moves with them, for a thing to stay stuck to. */
  body: THREE.Object3D;
  /** Their head, to put a bar over. */
  over: THREE.Object3D;
  /** The whole of their figure, which blinks while they have nothing left. */
  root?: THREE.Object3D;
  /** The item they say they hold, by its coordinate, and what is drawn for it. */
  holding: string;
  held: THREE.Object3D | null;
  /** Which way their head is turned, where known: for where on them a thing struck (`Landed.part`). */
  turn?: THREE.Quaternion;
}

/**
 * A thing sent come to rest, as a world's page is told (`PlayOptions.onLanded`, `play.on("landed")`;
 * docs/plans/games-with-items.md, 2): whose and what (`by`, the item's coordinate, the thing's name and id), where,
 * and on what: `"world"`, a person's key, or a world's own body. `part`: `head` where it passed within a ball the
 * size of that person's head (`HEAD_BALL`), else `body`; null on the world. `how`: `flown`, worked out by this page
 * from its flight; `said`, a person saying it reached them (or this visitor, on their own page). A person's say-so is
 * final for whether they were reached; a world that keeps score counts only `said` for people.
 */
export interface Landed {
  by: string;
  item: string;
  name: string;
  id: number;
  at: [number, number, number];
  on: string;
  object: THREE.Object3D | null;
  part: "head" | "body" | null;
  how: "flown" | "said";
}

/**
 * A world's own body (an NPC, an agent's figure) holding an item (`play.bodyHolds`; docs/plans/games-with-items.md, 4),
 * run by each page itself: its id (what `Landed.by` and `Landed.on` name it by), its head (where its eyes are and which
 * way it looks: for where it stands, and where on it a thing struck), and what is drawn of the item in its hand, which
 * the world draws (`DocentFigure.hold`): for its muzzle and its clips. `eye` is how high its eyes stand above its feet
 * (1.5 m left out), so things reach it as they would a person of that height.
 */
export interface PlayBody {
  id: string;
  head: THREE.Object3D;
  held: THREE.Object3D | null;
  eye?: number;
}

/**
 * Where a person's head is, for `Landed.part`: a ball this big about it, its middle so far behind and above their eyes,
 * turned with their head (docs/plans/games-with-items.md, 2: "a head is where the head is").
 */
export const HEAD_BALL = { radius: 0.14, back: 0.06, up: 0.04 } as const;

/**
 * How near a thing's flight must have passed a person for their saying it reached them to be taken: within this many
 * metres of their shape, at any moment of its flight up to this many seconds on from now. Poses come about fifteen
 * times a second and pages disagree by a frame or two, so it is wide.
 */
export const HIT_MARGIN = { metres: 1, seconds: 0.5 } as const;

export interface PlayOptions {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** What the visitor stands on: its height is the floor under them. */
  rig: THREE.Object3D;
  items: Items;
  sounds?: Sounds | null;
  /** What this place does with items. Nothing happens here where it is "none". */
  rule(): string;
  /**
   * This world's own lists of the items it takes (protocol/17-items.md, "A world's lists"). Nothing an item they
   * refuse sends out, sounds or plays is taken from anyone. Left out, every item the rule allows.
   */
  itemLists?(): ItemLists;
  /** Whether an item's own logic runs in this world, and where its box is served. Left out, items are shapes. */
  scripts?: boolean | ItemBoxOptions;
  /** Who this visitor is in the room, or null while they are in none. */
  me(): string | null;
  people(): PlayPerson[];
  /** Whether this visitor has muted what that person's items do. Asked only where items are allowed, not where they are the game. */
  itemsMuted?(pubkey: string): boolean;
  /** Say something of an item in play to the room. */
  tell(said: string): void;
  /**
   * Where a thing is aimed from and toward when this visitor sends one out. Left out, from beside their view, to where
   * it looks. Either way it leaves from the muzzle of what they hold where that is drawn in the scene, toward the same
   * point.
   */
  aim?: () => { from: THREE.Vector3; to: THREE.Vector3 } | null;
  /** Whether a shape of the world is solid to things sent out. Left out, every mesh that can be seen is. */
  solid?: (mesh: THREE.Mesh) => boolean;
  /** Be told when a thing sticks to a shape of the world: the world's own rule decides what that means. */
  onStruck?: (what: { object: THREE.Object3D; point: THREE.Vector3; by: string; name: string }) => void;
  /** Be told of every thing sent that comes to rest, by anyone, on anything (`Landed`). `onStruck` is kept beside it. */
  onLanded?: (landed: Landed) => void;
  /**
   * How many things are flown or left lying at once, everyone's together, where a world wants more than the default
   * (`PLAY_LIMITS.flown`, 48: safe on a headset in a full room), up to `PLAY_LIMITS.flownTop` (192). No one sender has
   * more than `PLAY_LIMITS.flownEach` (12) either way.
   */
  flownMost?: number;
  /**
   * Which bullets glow as they fly (`ItemSend.bullet`): every one, every fourth and the last three of a magazine (left
   * out), or none. The others are seen by their flash and by what they strike.
   */
  tracers?: Tracers;
  /** Where the card with its count is on what this visitor holds, in the thing's own space. Left out, over its top. */
  counterAt?: () => [number, number, number];
  /** The lamps and lasers on what is held here (held-lamp.ts): the lasers' dots and beams are drawn from it. */
  lamps?: HeldLamps;
  /** Be told when this visitor's state changes, or what their item shows. */
  onChange?: () => void;
  /** Whether they are in a headset now: there, a thing goes where the hand points, and no ring is drawn. */
  presenting?: () => boolean;
  /** The world's own colour, for what is drawn of how the visitor is, and whether things may move for them. */
  theme?: () => { accent?: string; motion?: boolean };
  /** Whether they are aiming along their item's sight now: then its own mark is what they aim by, and no ring is drawn. */
  sighting?: () => boolean;
  /**
   * The world is drawn by something else (another engine), which is the one that knows its shapes. Then nothing
   * here looks for what a thing ran into: each frame `snapshot()` says where each thing went, whatever draws the
   * world tests that, and says what it met with `met()` and where the floor is with `floored()`, a frame later.
   * Everything else is exactly as it is for a world drawn here: one flight, one set of rules.
   */
  deferred?: boolean;
  /**
   * The colours someone chose for what they hold: the visitor's own for their own key (or null, outside a room),
   * anyone else's as they said them. Left out, everything is the colour its maker gave it.
   */
  tintsOf?: (pubkey: string | null) => Record<string, string>;
}

export interface Play {
  /** This visitor took an item in hand, with what is drawn for it; or put it away, with nulls. */
  held(item: Item | null, model: THREE.Object3D | null): Promise<void>;
  /**
   * The item's first press, and its second: what they do is its own to say. With `toward`, whatever the first
   * press sends out goes that way: where a visitor tapped or clicked.
   */
  use(toward?: THREE.Vector3): void;
  second(): void;
  /** Whether what they hold does anything on a press, and what its presses are called. */
  readonly does: { use: string; second: string } | null;
  /** What their item shows of itself: its counter. */
  readonly words: string;
  /** How they are, by the rules of this place. */
  readonly health: { value: number; full: number };
  /** A member said something of an item in play. */
  heard(from: string, said: string): void;
  /** A member left: what was theirs goes with them. */
  left(pubkey: string): void;
  update(dt: number): void;
  /** Be told of every thing sent that comes to rest (`Landed`), as `onLanded` is; returns a way to stop. */
  on(event: "landed", fn: (landed: Landed) => void): () => void;
  /** An item is drawn here that somebody else holds, or that lies here to be taken: what its bullets sound like is made ahead. */
  seen(item: Item): void;
  /**
   * A world's own body takes an item in hand, or puts it away with null (`PlayBody`): no script is run for it, ever (an
   * item's script runs only for the visitor carrying it); it fires by the item's note (`sendFor`). Each page runs the
   * world's bodies itself, so nothing of them is said to the room.
   */
  bodyHolds(body: PlayBody, item: Item | null): void;
  /**
   * A world's body sends one of what its item sends (the first, or `name`) toward `at`: from the muzzle on what is drawn
   * in its hand, flying by the item's note, counting its rounds and any supply the world gave it (`supply` with its id),
   * and playing the moments its note ties to sounds and clips. False where it isn't sent: none loaded, reloading, too
   * soon, or none carried.
   */
  sendFor(id: string, o: { at: THREE.Vector3; name?: string }): boolean;
  /**
   * A world's say over how many of a thing this visitor carries beyond what is loaded (docs/plans/games-with-items.md,
   * 3): `carried`, and the most they may carry; null for no end of them, as an item has unless a world says. Kept in
   * this page only: nothing in the item, the bag or the room. Where its note says how many it holds (`rounds`), a
   * reload draws on what is carried, and with none carried a dry one can't reload; where it doesn't, each one sent
   * takes one, and with none it isn't sent. Either way its script is told `empty`.
   */
  supply(name: string, o: { carried: number; most: number } | null, body?: string): void;
  /** So many more carried (a pack picked up), up to the most; nothing where no supply was said. For a body, by its id. */
  refill(name: string, n: number, body?: string): void;
  /** For tests and trials: what a bullet leaves that flies from one place straight to another. What it struck, or null. */
  strike(from: readonly [number, number, number], to: readonly [number, number, number]): MadeOf | null;
  /** The switch of the lamp or the laser on what this visitor holds: heard by them. */
  clicked(what: "switch" | "laser"): void;
  /** Whether the dot of this visitor's own laser can be seen now: drawn, inside a flat screen's view, and with nothing before it. */
  readonly laserDotSeen: boolean;
  /** How many things a member of the room has sent out since this page began: for a world that counts what it gave. */
  sentBy(pubkey: string): number;
  /** For tests: what is in the air, stuck and lying, and what has happened. */
  info(): PlayInfo;
  /** Everything there is to draw this frame, as plain numbers: for a world drawn by another engine (`deferred`). */
  snapshot(): PlaySnapshot;
  /** A thing met a shape of the world, part of the way along a step `snapshot()` asked to have tested. */
  met(key: string, step: number, fraction: number, point: [number, number, number], ref?: string): void;
  /** Where the floor is under a thing that has let go. */
  floored(key: string, y: number): void;
  dispose(): void;
}

export interface PlayInfo {
  flying: number;
  stuck: number;
  falling: number;
  /** Where each thing is, and what it is stuck to: "world", a person's key, or "" in the air. */
  things: { by: string; id: number; state: string; on: string; onto: string; at: [number, number, number] }[];
  sent: number;
  /** How many of this visitor's things reached someone who said so. */
  landed: number;
  /** How many of other people's things reached this visitor. */
  taken: number;
  health: { value: number; full: number };
  words: string;
  script: "none" | "running" | "stopped";
  /** Why the script last stopped, where it did: "silent", "asked", "no box", "failed". */
  stoppedBecause: string;
  /** Whether the mark that says "you hit someone" is showing. */
  marked: boolean;
  bars: Record<string, { value: number; full: number }>;
  /** The last things to come to rest, as a world was told (`Landed`, without the object), newest last. */
  landings: (Omit<Landed, "object"> & { object: string | null })[];
  /** What a world gives this visitor of each thing (`supply`): carried, and the most. */
  supply: Record<string, { carried: number; most: number }>;
  /** A world's own bodies and what each holds: its item, how many are loaded, and whether it is reloading. */
  bodies: { id: string; item: string; left: number | null; reloading: boolean }[];
  /**
   * People saying a thing reached them: taken; not taken because nothing flew near them (`HIT_MARGIN`); and not taken
   * because their word came after the thing was gone and forgotten (10 s on). And every other way a word that a
   * thing reached them goes untaken: said again (each is said twice: `again`), this page not in play (`away`), the
   * sayer muted here (`muted`), or not among the people this page knows just then (`unknown`).
   */
  hits: { kept: number; dropped: number; late: number; again: number; away: number; muted: number; unknown: number };
  /** Marks left where bullets struck, bits thrown off, and what was struck last. Null before the first. */
  strikes: Strikes["info"] | null;
  /** The lasers that are on: whose, whether it meets anything, where its dot is and how wide. */
  lasers: { who: string; lands: boolean; at: [number, number, number]; wide: number }[];
  /**
   * Milliseconds one piece of a search for what a laser meets took, of the last thirty-one: the middle one, and the
   * longest; one at most in a picture. And all that is done for lasers in a picture, of the last 240: the mean, and the longest.
   */
  lasersTake: { usual: number; most: number };
  /** The last sounds played of bullets, the kit's by their names and an item's own as "shot". */
  heard: string[];
}

/** What there is to draw, with nothing of any renderer in it. Distances are metres; a turn is x, y, z, w. */
export interface PlaySnapshot {
  things: {
    key: string;
    /** Which model: the hash its file is named by, and its box. */
    model: string;
    size: [number, number, number];
    /** The colours whoever sent it chose. */
    tints: Record<string, string>;
    state: "flying" | "stuck" | "falling" | "lying";
    /** What it is stuck to: "world", a person's key, or "". And what the engine said it met, where it said. */
    on: string;
    ref: string;
    at: [number, number, number];
    turn: [number, number, number, number];
    scale: number;
    /**
     * A step to test against the world's shapes: from `a` to `b`. Null where there is nothing to test. A thing
     * falls as it flies, so a step that took a while is a curve: `via` is then the places it passed between the
     * two, evenly spaced in time. Test from `a` through each to `b`, in order, and say how far along the whole
     * step the first meeting was (a meeting half way along the second of four pieces is 0.375).
     */
    test: { step: number; a: [number, number, number]; b: [number, number, number]; via?: [number, number, number][] } | null;
    /** It has let go and is falling: where is the floor under it? */
    down: boolean;
  }[];
  /** A streak of light behind a thing: points along its middle, each with how bright it is there, from 0 to 1. */
  trails: { key: string; color: string; width: number; points: [number, number, number, number][] }[];
  own: {
    /** The ring that says where a thing will go, and the mark that says one reached someone. */
    cross: boolean;
    mark: boolean;
    /** How they are, and how much of the bar to show, from 0 to 1. */
    health: { value: number; full: number; growing: number; down: boolean; shown: number };
    /** How red the edge of the view is, from 0 to 1, and whether the view is breaking up. */
    red: number;
    glitch: boolean;
    /** What their item shows of itself. */
    words: string;
  };
  /** Animations of an item's own that began since the last snapshot: whose ("" for the visitor's own), and which. */
  clips: { who: string; name: string }[];
}

interface Thing {
  by: string;
  shot: Shot;
  send: ItemSend;
  item: Item;
  object: THREE.Object3D;
  t: number;
  state: "flying" | "stuck" | "falling" | "lying";
  /** What it is stuck to: "world", or a person's key. */
  on: string;
  /** While it is stuck to someone who hasn't yet said it reached them: when to give up, in seconds of its life. */
  agreeBy: number | null;
  /** Whether the person it reached has said so. */
  agreed: boolean;
  /** The streak of light behind it, where its item gives it one, and how far into its flight it stopped. */
  trail: THREE.Mesh | null;
  trailSeconds: number;
  /** A bullet's streak, where it glows. */
  streak: BulletStreak | null;
  /**
   * One's own, from the muzzle of what they hold: where that was as it was sent, and how far it had moved on by the first
   * picture it is seen in (null before that). It is seen to leave the muzzle; what it flies and strikes is `shot` alone.
   */
  muzzle: THREE.Vector3 | null;
  lead: THREE.Vector3 | null;
  /** Whether this visitor heard it go past. */
  passed: boolean;
  landedAt: number | null;
  /** The colours it was sent in. */
  tints: Record<string, string>;
  /** In a world drawn by another engine: the steps it has taken that are still to be answered for, what it was
   * said to have met, and whether the floor under it has been said. */
  steps: { n: number; t0: number; t1: number }[];
  stepNo: number;
  late: { t: number; point: THREE.Vector3; ref: string } | null;
  ref: string;
  flooredAt: boolean;
  /** By whom it was said to have reached them and wasn't believed, and how often. */
  refused: Map<string, number>;
  until: number;
  fall: number;
  floor: number;
}

export { allowScript, mayHold, scriptAllowed };

/**
 * Something just sent is seen to leave the muzzle as that is drawn: how far on it is seen beside its way (metres, and
 * seconds for something slow), and past how many metres the muzzle has not moved but gone elsewhere.
 */
const LEAD = { far: 8, seconds: 0.25, most: 0.6 } as const;

/** How far the view climbs with a bullet's shot, in radians (0.6 degrees), and how soon it is back, in seconds. */
export const BULLET_KICK = { climbs: 0.0105, seconds: 0.15 } as const;

/** A flat picture that always faces the viewer, drawn by a small function. */
function drawn(width: number, height: number, paint: (g: CanvasRenderingContext2D) => void): THREE.Sprite {
  if (typeof document === "undefined") {
    // Nothing to draw on (a test): the thing is there, and blank.
    const blank = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false }));
    blank.userData.nswpNoHit = true;
    return blank;
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext("2d");
  if (g) paint(g);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false }));
  sprite.renderOrder = 999;
  sprite.userData.nswpNoHit = true;
  return sprite;
}
const repaint = (sprite: THREE.Sprite, paint: (g: CanvasRenderingContext2D, w: number, h: number) => void): void => {
  const map = sprite.material.map as THREE.CanvasTexture | null;
  if (!map) return;
  const canvas = map.image as HTMLCanvasElement;
  const g = canvas.getContext("2d");
  if (!g) return;
  g.clearRect(0, 0, canvas.width, canvas.height);
  paint(g, canvas.width, canvas.height);
  map.needsUpdate = true;
};
/**
 * How someone is, drawn the way the rest of the kit's controls are: a dark glass pill with an edge of the world's
 * own colour, a small heart, and a block for each of what they have. The block that is coming back fills as it
 * comes. With nothing left it says so, in the colour of a warning.
 */
const WARN = "#ff5d52";
export const paintHealth = (g: CanvasRenderingContext2D, w: number, h: number, o: { value: number; full: number; accent: string; growing?: number; down?: boolean; heart?: boolean }): void => {
  const low = o.value <= Math.ceil(o.full / 3);
  const ink = o.down || low ? WARN : o.accent;
  g.fillStyle = "rgba(10,12,16,0.8)";
  g.beginPath();
  g.roundRect(1.5, 1.5, w - 3, h - 3, (h - 3) / 2);
  g.fill();
  g.globalAlpha = 0.5;
  g.strokeStyle = ink;
  g.lineWidth = 2.5;
  g.stroke();
  g.globalAlpha = 1;
  let x0 = h * 0.42;
  if (o.heart !== false) {
    // A heart, at the left: two rounds and a point.
    const [cx, cy, r] = [h * 0.56, h * 0.47, h * 0.13];
    g.fillStyle = ink;
    g.beginPath();
    g.arc(cx - r, cy, r, Math.PI, 0);
    g.arc(cx + r, cy, r, Math.PI, 0);
    g.lineTo(cx, cy + r * 2.5);
    g.closePath();
    g.fill();
    x0 = h * 1.02;
  }
  const x1 = w - h * 0.42;
  if (o.down) {
    g.fillStyle = WARN;
    g.font = `600 ${Math.round(h * 0.42)}px system-ui, sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("Tagged out", (x0 + x1) / 2, h / 2 + 1, x1 - x0);
    return;
  }
  const gap = h * 0.11;
  const each = (x1 - x0 - gap * (o.full - 1)) / o.full;
  const [top, tall] = [h * 0.3, h * 0.4];
  for (let i = 0; i < o.full; i++) {
    const x = x0 + i * (each + gap);
    g.fillStyle = "rgba(255,255,255,0.14)";
    g.beginPath();
    g.roundRect(x, top, each, tall, tall / 3);
    g.fill();
    const part = i < o.value ? 1 : i === o.value ? Math.max(0, Math.min(1, o.growing ?? 0)) : 0;
    if (part <= 0) continue;
    g.globalAlpha = i < o.value ? 1 : 0.55;
    g.fillStyle = ink;
    g.beginPath();
    g.roundRect(x, top, Math.max(tall / 2, each * part), tall, tall / 3);
    g.fill();
    g.globalAlpha = 1;
  }
};

/**
 * The places a thing passed between two moments of its flight, for an engine that tests its path a frame at a
 * time: none where the frame was short, and otherwise one every few hundredths of a second, so that the pieces
 * tested are as short on a device drawing five frames a second as on one drawing sixty.
 */
function viaOf(shot: Shot, t0: number, t1: number): { via?: [number, number, number][] } {
  const pieces = Math.min(24, Math.ceil((t1 - t0) / 0.03 - 1e-9));
  if (!(pieces > 1)) return {};
  return { via: Array.from({ length: pieces - 1 }, (_, i) => shotAt(shot, t0 + ((t1 - t0) * (i + 1)) / pieces)) };
}

export function createPlay(o: PlayOptions): Play {
  const things: Thing[] = [];
  /** Things said to have been sent out whose shape is still being fetched. */
  const pending = new Set<string>();
  /**
   * Things already taken from each sender, and when: by sender and number. A thing is said twice, a moment apart,
   * and one that reaches someone close by is over and gone before the second saying arrives. Without this the
   * second would be a new thing, and would reach them again.
   */
  const heardShots = new Map<string, number>();
  const rates = new Map<string, ReturnType<typeof createRate>>();
  const bars = new Map<string, { value: number; full: number; sprite: THREE.Sprite; until: number }>();
  /** How many each of the others has left of what they hold, counted from what they send and say (`countSeen`). */
  const countsOf = new Map<string, { item: string; left: number }>();
  /** Whose figure is blinking, to put it right again after. */
  const blinking = new Set<string>();
  const mixers = new Map<THREE.Object3D, THREE.AnimationMixer>();
  /** What moved last of what each other person, or body of the world's, holds: its mixer goes with it. */
  const movedOf = new Map<string, THREE.Object3D>();
  const stopMoving = (who: string): void => {
    const model = movedOf.get(who);
    movedOf.delete(who);
    if (!model) return;
    const mixer = mixers.get(model);
    mixer?.stopAllAction();
    mixer?.uncacheRoot(model);
    mixers.delete(model);
  };
  const soundsOf = new Map<string, Promise<ForeignSound | null>>();
  const ray = new THREE.Raycaster();
  const v = new THREE.Vector3();
  const w = new THREE.Vector3();
  let clock = 0;
  let lastAt: number | null = null;
  let sent = 0;
  let landed = 0;
  let taken = 0;
  let nextId = Math.floor(Math.random() * 1000);

  const active = () => cleanItemsRule(o.rule()) !== "none" && showsItems();
  /** Muting is for a place that only allows items. Where they are the game, nobody is out of their reach. */
  const muted = (pubkey: string) => cleanItemsRule(o.rule()) === "allowed" && !!o.itemsMuted?.(pubkey);

  // ---------------------------------------------------------------- what this visitor sees of themself
  const hud = new THREE.Group();
  hud.userData.nswpNoHit = true;
  // In a world drawn by another engine nothing here is drawn: these are kept as the state of what to draw there.
  if (!o.deferred) o.camera.add(hud);
  const cross = drawn(64, 64, (g) => {
    g.strokeStyle = "rgba(255,255,255,0.9)";
    g.lineWidth = 3;
    g.beginPath();
    g.arc(32, 32, 9, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = "rgba(255,255,255,0.9)";
    g.fillRect(31, 31, 2, 2);
  });
  cross.position.set(0, 0, -1);
  cross.scale.setScalar(0.035);
  cross.visible = false;
  const mark = drawn(64, 64, (g) => {
    g.strokeStyle = "#ffffff";
    g.lineWidth = 6;
    g.lineCap = "round";
    for (const [a, b, c, e] of [[10, 10, 24, 24], [54, 10, 40, 24], [10, 54, 24, 40], [54, 54, 40, 40]] as const) {
      g.beginPath();
      g.moveTo(a, b);
      g.lineTo(c, e);
      g.stroke();
    }
  });
  mark.position.set(0, 0, -1);
  mark.scale.setScalar(0.07);
  mark.visible = false;
  let markUntil = 0;
  const accent = (): string => o.theme?.().accent ?? "#7be495";
  /** Whether things may move for this visitor: not where they asked for none of it, and gently in a headset. */
  const lively = (): boolean => (o.theme?.().motion ?? true) && !isPresenting();
  const own = { value: HEALTH.full as number, full: HEALTH.full as number, struckAt: -1e9, downUntil: 0, shownUntil: 0, regenAt: 0, flash: 0, painted: -1, shown: 0 };
  const ownBar = drawn(384, 64, (g) => paintHealth(g, 384, 64, { value: own.value, full: own.full, accent: accent() }));
  ownBar.scale.set(0.3, 0.05, 1);
  ownBar.material.opacity = 0;
  ownBar.visible = false;
  // The edge of the view, reddened for a moment when something reaches them, and while they have next to nothing.
  const edge = drawn(256, 256, (g) => {
    const fade = g.createRadialGradient(128, 128, 70, 128, 128, 180);
    fade.addColorStop(0, "rgba(255,70,60,0)");
    fade.addColorStop(1, "rgba(255,70,60,0.95)");
    g.fillStyle = fade;
    g.fillRect(0, 0, 256, 256);
  });
  edge.position.set(0, 0, -0.6);
  edge.renderOrder = 997;
  edge.visible = false;
  // With nothing left, the view breaks up for a moment: bands of light that jump about. Not for anyone who has
  // asked for stillness, and not in a headset.
  const glitch = drawn(8, 128, (g) => {
    for (let y = 0; y < 128; ) {
      const tall = 1 + Math.floor(Math.random() * 7);
      const kind = Math.random();
      g.fillStyle = kind < 0.55 ? "rgba(0,0,0,0)" : kind < 0.75 ? "rgba(255,255,255,0.5)" : kind < 0.9 ? "rgba(80,240,255,0.45)" : "rgba(255,70,160,0.45)";
      g.fillRect(0, y, 8, tall);
      y += tall;
    }
  });
  if (glitch.material.map) glitch.material.map.wrapT = THREE.RepeatWrapping;
  glitch.position.set(0, 0, -0.58);
  glitch.renderOrder = 998;
  glitch.visible = false;
  hud.add(cross, mark, ownBar, edge, glitch);
  const paintOwn = (): void => {
    const down = own.downUntil > 0;
    const growing = own.regenAt ? (clock - own.regenAt) / HEALTH.regenSeconds : 0;
    repaint(ownBar, (g, cw, ch) => paintHealth(g, cw, ch, { value: own.value, full: own.full, accent: accent(), growing, down }));
    own.painted = clock;
  };

  const sayState = () => {
    const said = buildState({ name: "health", value: own.value, full: own.full });
    if (said && o.me()) o.tell(said);
    paintOwn();
    own.shownUntil = clock + 2.5;
    o.onChange?.();
  };

  // ---------------------------------------------------------------- an item's own sounds and animations
  const soundOf = (item: Item, name: string): Promise<ForeignSound | null> => {
    const named = item.sounds[name];
    if (!named || !o.sounds) return Promise.resolve(null);
    let got = soundsOf.get(named.sha256);
    if (!got) {
      got = o.items.sound(item, name).then((bytes) => (bytes && o.sounds ? o.sounds.decode(bytes) : null));
      soundsOf.set(named.sha256, got);
    }
    return got;
  };
  /**
   * A sound may have more takes than one: `impact`, and beside it `impact-2` up to `impact-4`. One is chosen each
   * time, and not the same twice running, so that five darts landing don't sound like one dart five times.
   */
  const lastTake = new Map<string, string>();
  const take = (item: Item, name: string): string => {
    const takes = [name, ...[2, 3, 4].map((n) => `${name}-${n}`)].filter((n) => item.sounds[n]);
    if (takes.length < 2) return name;
    const others = takes.filter((n) => n !== lastTake.get(`${item.id}:${name}`));
    const chosen = others[Math.floor(Math.random() * others.length)]!;
    lastTake.set(`${item.id}:${name}`, chosen);
    return chosen;
  };
  /** Where something happened, from their ears. */
  const heardAt = (at: THREE.Vector3): { distance: number; pan: number } => {
    const to = at.clone().sub(o.camera.getWorldPosition(new THREE.Vector3()));
    const distance = to.length();
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(o.camera.getWorldQuaternion(new THREE.Quaternion()));
    return { distance, pan: distance < 0.01 ? 0 : THREE.MathUtils.clamp(to.normalize().dot(right), -1, 1) * Math.min(1, distance / 1.5) };
  };
  /** A bullet's own sounds: made once something that sends them is held by anyone here. */
  let bulletHeard: BulletHeard | null = null;
  const bulletEars = (): BulletHeard | null => (o.sounds?.context ? (bulletHeard ??= createBulletHeard(o.sounds)) : null);
  const readyBullets = (holds: Item | null): void => {
    if (holds?.sends.some((s) => s.bullet)) bulletEars()?.ready();
  };
  /** What is straight up or down from there, so many metres at most. */
  const over = (at: THREE.Vector3, up: 1 | -1, far: number): THREE.Intersection | undefined => {
    if (o.deferred) return undefined;
    ray.set(at, new THREE.Vector3(0, up, 0));
    ray.far = far;
    return firstShape(worldShapes(), ray);
  };
  /**
   * How often it is looked up and down for what somebody else's shot sounds like where they stand: as often as they may
   * shoot. Their word alone brings the sound, with or without a shot, so past that it is heard without its place.
   */
  const looksFor = new Map<string, ReturnType<typeof createRate>>();
  const mayLook = (who: string): boolean => {
    let rate = looksFor.get(who);
    if (!rate) looksFor.set(who, (rate = createRate(PLAY_LIMITS.perSecond, PLAY_LIMITS.perSecond)));
    return rate.take(clock * 1000);
  };
  /** A shot of something that sends bullets, from there; this visitor's own with null. `who`: whose word it is. */
  const shotHeard = (item: Item, name: string, at: THREE.Vector3 | null, who = ""): void => {
    const ears = bulletEars();
    if (!ears) return;
    const from = at ? heardAt(at) : null;
    if (from && from.distance > SHOT_CARRIES.shot) return;
    const where = at?.clone() ?? o.camera.getWorldPosition(new THREE.Vector3());
    const looks = !who || mayLook(who);
    const place = !looks || o.sounds?.room?.reverb ? null : over(where, 1, 14) ? "closed" : "open";
    void soundOf(item, take(item, name)).then((sound) => sound && ears.shot(sound, from, place));
    if (!looks || (from && from.distance > SHOT_CARRIES.case)) return;
    const floor = over(where, -1, 4);
    if (floor) ears.falls(madeOf(floor), from);
  };
  /** Heard from where it happened: quieter and duller the further off, and not at all a long way away. */
  const hear = (item: Item, said: string | undefined, at: THREE.Vector3 | null, who = ""): void => {
    if (!said || !o.sounds || !active()) return;
    if (o.sounds.context && item.plays.use && said.replace(/-[2-4]$/, "") === item.plays.use && item.sends.some((s) => s.bullet)) return shotHeard(item, item.plays.use, at, who);
    const name = take(item, said);
    void soundOf(item, name).then((sound) => {
      if (!sound || !o.sounds) return;
      if (!at) return o.sounds.playForeign(sound);
      o.camera.getWorldPosition(v);
      const to = w.copy(at).sub(v);
      const distance = to.length();
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(o.camera.getWorldQuaternion(new THREE.Quaternion()));
      const pan = distance < 0.01 ? 0 : THREE.MathUtils.clamp(to.normalize().dot(right), -1, 1) * Math.min(1, distance / 1.5);
      o.sounds.playForeign(sound, { distance, pan });
    });
  };
  /** The pose each thing was last put in. */
  const poses = new WeakMap<THREE.Object3D, THREE.AnimationAction>();
  /** Animations begun since the last snapshot, for a world drawn by another engine to play on what it drew. */
  let clipsSaid: { who: string; name: string }[] = [];
  const animate = (item: Item, model: THREE.Object3D | null, name: string, who = ""): void => {
    if (o.deferred && clipsSaid.length < 16) clipsSaid.push({ who, name });
    if (!model) return;
    const clip = o.items.clips(item).find((c) => c.name === name);
    if (!clip) return;
    if (who && movedOf.get(who) !== model) stopMoving(who), movedOf.set(who, model);
    let mixer = mixers.get(model);
    if (!mixer) {
      mixer = new THREE.AnimationMixer(model);
      mixers.set(model, mixer);
    }
    const action = mixer.clipAction(clip);
    // A pose stays as it ended, and takes the place of the pose before it. Anything else is a moment: played
    // once, over whatever pose the thing is in, and gone.
    const pose = isPose(name);
    if (pose) {
      const was = poses.get(model);
      if (was && was !== action) was.stop();
      poses.set(model, action);
    }
    action.reset();
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = pose;
    action.play();
  };

  // ---------------------------------------------------------------- the shapes of the world
  let solids: THREE.Object3D[] = [];
  let solidsAt = -1e9;
  /** How many of them a ray can go through quickly (`readyShapes`), counted anew with every list of them. */
  let solidsReady = 0;
  /** Whether all of a list was gone through once: no laser is looked for before, so that its dot isn't first seen behind a wall. */
  let solidsMade = false;
  /** Whether the last picture did some of that. */
  let readied = false;
  const worldShapes = (): THREE.Object3D[] => {
    if (clock - solidsAt < 1.5) return solids;
    solidsAt = clock;
    const found: THREE.Object3D[] = [];
    const walk = (node: THREE.Object3D): void => {
      // Not the visitor's own rig, not a person, not anything that says it isn't solid, and nothing unseen, except what
      // says it comes and goes: this list is up to 1.5 s old, and it may be drawn by then. It is only met while it is.
      if (node === o.rig || node === o.camera || node.userData.nswpNoHit || (!node.visible && !node.userData.nswpComesAndGoes)) return;
      const mesh = node as THREE.Mesh;
      if (mesh.isMesh && mesh.geometry) {
        const material = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.Material | undefined;
        // A sky is drawn from the inside, and a glow lets what is behind it through: neither is a thing to hit.
        const shape = material && material.side !== THREE.BackSide && !(material.transparent && material.opacity < 0.35) && material.blending !== THREE.AdditiveBlending;
        if (shape && (o.solid ? o.solid(mesh) : true)) found.push(mesh);
      }
      for (const child of node.children) walk(child);
    };
    walk(o.scene);
    solids = found;
    solidsReady = 0;
    return solids;
  };
  const floorUnder = (at: THREE.Vector3): number => {
    ray.set(w.set(at.x, at.y + 0.05, at.z), new THREE.Vector3(0, -1, 0));
    ray.far = 60;
    const hit = firstShape(worldShapes(), ray);
    return hit ? hit.point.y : o.rig.getWorldPosition(new THREE.Vector3()).y;
  };

  // ---------------------------------------------------------------- things in the air
  const drop = (thing: Thing): void => {
    if (thing.state === "falling" || thing.state === "lying") return;
    // A bullet leaves nothing to fall.
    if (thing.shot.slows) return gone(thing);
    o.scene.attach(thing.object);
    thing.state = "falling";
    thing.fall = 0;
    // Where another engine draws the world it says where the floor is, a frame on: until then, the visitor's own.
    thing.floor = o.deferred ? o.rig.getWorldPosition(new THREE.Vector3()).y : floorUnder(thing.object.getWorldPosition(new THREE.Vector3()));
  };
  // ---- A streak of light behind a thing, along the arc it flew: a ribbon that always faces the viewer, bright at
  // the thing and fading to nothing behind it. It is worked out from the same arc the thing flies on, so it bends
  // exactly as the flight did, and it draws itself in after the thing has stopped.
  const TRAIL_STEPS = 14;
  const TRAIL_WIDTH = 0.026;
  const makeTrail = (color: string): THREE.Mesh => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array((TRAIL_STEPS + 1) * 6), 3));
    geometry.setAttribute("color", new THREE.BufferAttribute(new Float32Array((TRAIL_STEPS + 1) * 6), 3));
    const index: number[] = [];
    for (let i = 0; i < TRAIL_STEPS; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    geometry.setIndex(index);
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    mesh.frustumCulled = false;
    mesh.userData.nswpNoHit = true;
    mesh.userData.base = new THREE.Color(color);
    o.scene.add(mesh);
    return mesh;
  };
  const dropTrail = (thing: Thing): void => {
    thing.streak?.dispose();
    thing.streak = null;
    if (!thing.trail) return;
    thing.trail.removeFromParent();
    thing.trail.geometry.dispose();
    (thing.trail.material as THREE.Material).dispose();
    thing.trail = null;
  };
  const eye = new THREE.Vector3();
  /**
   * Where a point of its way is seen: beside the way itself by what the muzzle moved until it was drawn, all of it at the
   * muzzle, and nothing where it strikes, or 8 m on (a quarter of a second for something slow).
   */
  const asideOf = (thing: Thing): ((at: THREE.Vector3) => void) | undefined => {
    const { lead, shot } = thing;
    if (!lead || lead.lengthSq() < 1e-8) return undefined;
    const from = new THREE.Vector3().fromArray(shot.from);
    const most = Math.min(LEAD.far, Math.hypot(...shot.velocity) * LEAD.seconds);
    const over = thing.landedAt === null ? most : Math.min(most, from.distanceTo(w.fromArray(shotAt(shot, thing.landedAt))));
    return (at) => void at.addScaledVector(lead, Math.max(0, 1 - at.distanceTo(from) / (over || 1)));
  };
  /** Right before a picture: what this visitor has just sent leaves the muzzle where that is in this very picture. */
  const showSent = (): void => {
    for (const thing of things) {
      if (!thing.muzzle) continue;
      if (!thing.lead) {
        const now = thing.item === item ? muzzleNow() : null;
        thing.lead = (now ?? thing.muzzle).clone().sub(thing.muzzle);
        // Moved somewhere else in between, or put in another hand: it was sent from there, and is seen so.
        if (thing.lead.length() > LEAD.most) thing.lead.set(0, 0, 0);
      }
      const aside = asideOf(thing);
      if (!aside) {
        thing.muzzle = null;
        continue;
      }
      drawTrail(thing);
      if (thing.state !== "flying") continue;
      aside(thing.object.position.fromArray(shotAt(thing.shot, thing.t)));
      thing.object.updateMatrixWorld();
    }
  };
  const drawTrail = (thing: Thing): void => {
    if (thing.streak) {
      const head = thing.landedAt ?? thing.t;
      const tail = Math.max(0, thing.t - BULLET_STREAK.seconds);
      thing.streak.mesh.visible = tail < head - 1e-5;
      if (thing.streak.mesh.visible) thing.streak.draw(thing.shot, head, tail, o.camera, isPresenting(), o.scene.fog, asideOf(thing));
      else if (thing.landedAt !== null) dropTrail(thing);
      return;
    }
    const mesh = thing.trail;
    if (!mesh) return;
    const head = thing.landedAt ?? thing.t;
    const tail = Math.max(0, thing.t - thing.trailSeconds);
    if (tail >= head - 1e-4) return thing.landedAt === null ? void (mesh.visible = false) : dropTrail(thing);
    mesh.visible = true;
    o.camera.getWorldPosition(eye);
    const position = mesh.geometry.getAttribute("position") as THREE.BufferAttribute;
    const color = mesh.geometry.getAttribute("color") as THREE.BufferAttribute;
    const base = mesh.userData.base as THREE.Color;
    // How much of its full length is left: as it draws itself in, it dims as well.
    const left = Math.min(1, (head - tail) / thing.trailSeconds);
    const p = new THREE.Vector3();
    const q = new THREE.Vector3();
    const side = new THREE.Vector3();
    const aside = asideOf(thing);
    for (let i = 0; i <= TRAIL_STEPS; i++) {
      const f = i / TRAIL_STEPS;
      const t = head - (head - tail) * f;
      p.fromArray(shotAt(thing.shot, t));
      q.fromArray(shotAt(thing.shot, Math.max(0, t - 0.01)));
      aside?.(p);
      aside?.(q);
      side.copy(p).sub(q).cross(w.copy(eye).sub(p)).normalize().multiplyScalar((TRAIL_WIDTH / 2) * (1 - f * 0.85));
      position.setXYZ(i * 2, p.x + side.x, p.y + side.y, p.z + side.z);
      position.setXYZ(i * 2 + 1, p.x - side.x, p.y - side.y, p.z - side.z);
      const bright = (1 - f) ** 1.6 * (0.35 + 0.65 * left);
      color.setXYZ(i * 2, base.r * bright, base.g * bright, base.b * bright);
      color.setXYZ(i * 2 + 1, base.r * bright, base.g * bright, base.b * bright);
    }
    position.needsUpdate = true;
    color.needsUpdate = true;
  };
  /**
   * Things gone from here, kept a little while by who sent them and their number: so a person's word that comes late
   * (a slow page, a slow network) can still be checked against the flight and taken. 64 at most, 10 s each.
   */
  const goneThings = new Map<string, { thing: Thing; at: number }>();
  const gone = (thing: Thing): void => {
    dropTrail(thing);
    thing.object.removeFromParent();
    const at = things.indexOf(thing);
    if (at >= 0) things.splice(at, 1);
    if (!thing.agreed) {
      goneThings.set(`${thing.by}:${thing.shot.id}`, { thing, at: clock });
      for (const [key, g] of goneThings) if (goneThings.size > 64 || clock - g.at > 10) goneThings.delete(key);
    }
  };
  const launch = async (by: string, item: Item, asSaid: Shot, muzzle: THREE.Vector3 | null = null): Promise<void> => {
    const send = item.sends.find((s) => s.name === asSaid.name);
    if (!send || !active()) return;
    // As fast as its item lets it, whatever was said: a bullet, or anything else.
    const shot = flownAs(asSaid, send.bullet);
    const born = clock;
    pending.add(`${by}:${shot.id}`);
    // In the colours whoever sent it chose for the item it came from.
    const tints = o.tintsOf?.(by === (o.me() ?? "") ? null : by) ?? {};
    // A bullet is too fast to be seen as a thing: nothing is fetched, and it is flown at once.
    const inner = send.bullet ? new THREE.Group() : await o.items.sent(item, shot.name, tints);
    if (!active()) return void pending.delete(`${by}:${shot.id}`);
    // A model stands on its base. In the air it is carried by its middle, pointing the way it goes.
    inner.position.y -= send.size[1] / 2;
    const object = new THREE.Group();
    object.userData.nswpNoHit = true;
    object.add(inner);
    object.position.fromArray(shot.from);
    o.scene.add(object);
    // No one sender more than their share; everyone's together no more than the world's ceiling. The oldest go first.
    const fromSender = things.filter((t) => t.by === by);
    if (fromSender.length >= PLAY_LIMITS.flownEach) gone(fromSender[0]!);
    // A world's own ceiling, no higher than the top; anything but a number is the default, never no ceiling at all.
    const worldCeiling = typeof o.flownMost === "number" && Number.isFinite(o.flownMost) ? Math.floor(o.flownMost) : PLAY_LIMITS.flown;
    const ceiling = Math.max(1, Math.min(PLAY_LIMITS.flownTop, worldCeiling));
    while (things.length >= ceiling) gone(things[0]!);
    const trailSeconds = send.trail ?? 0;
    // Its trail is the colour of the tint that has the thing's own name: a dart's, for a dart.
    const trailColor = tints[send.name] ?? item.tints.find((t) => t.slot === send.name)?.color ?? "#ffffff";
    const thing: Thing = { by, shot, send, item, object, t: 0, state: "flying", on: "", agreeBy: null, agreed: false, until: 0, fall: 0, floor: 0, trail: trailSeconds > 0 && !send.bullet ? makeTrail(trailColor) : null, trailSeconds, streak: null, muzzle: o.deferred ? null : muzzle, lead: null, passed: false, landedAt: null, tints, steps: [], stepNo: 0, late: null, ref: "", flooredAt: false, refused: new Map() };
    if (send.bullet && (o.tracers === "every" || (o.tracers !== "none" && shot.id % 4 === 0))) o.scene.add((thing.streak = createBulletStreak(tints[send.name])).mesh);
    things.push(thing);
    pending.delete(`${by}:${shot.id}`);
    // Its shape took a moment to fetch: it is flown on to where it would be by now, a little at a time, so that it
    // can't have passed through anything on the way.
    const late = Math.min(PLAY_LIMITS.life, clock - born);
    while (thing.state === "flying" && things.includes(thing) && thing.t < late) fly(thing, Math.min(0.03, late - thing.t + 1e-6));
  };
  /** Which way it goes, and how fast, at this moment of its flight. */
  const goingAt = ({ shot, t }: Thing): THREE.Vector3 =>
    shot.slows
      ? new THREE.Vector3().fromArray(shotAt(shot, t + 1e-3)).sub(w.fromArray(shotAt(shot, t))).multiplyScalar(1e3)
      : new THREE.Vector3(shot.velocity[0], shot.velocity[1] - GRAVITY * t, shot.velocity[2]);
  const stick = (thing: Thing, at: THREE.Vector3, onto: THREE.Object3D | null, on: string): void => {
    thing.object.position.copy(at);
    const going = goingAt(thing);
    if (going.lengthSq() > 1e-6) thing.object.lookAt(w.copy(at).add(going));
    if (onto && !thing.shot.slows) onto.attach(thing.object);
    thing.state = "stuck";
    thing.on = on;
    thing.until = thing.t + thing.shot.stick;
  };

  /** This visitor, as a shape for things to reach: where their feet are, and how tall they stand. */
  const self = (): { feet: THREE.Vector3; height: number } => {
    const head = o.camera.getWorldPosition(new THREE.Vector3());
    const floor = o.rig.getWorldPosition(new THREE.Vector3()).y;
    return { feet: new THREE.Vector3(head.x, floor, head.z), height: THREE.MathUtils.clamp(head.y - floor + 0.12, 0.6, 2.4) };
  };
  /** Someone else, as far as can be told from where their head is. They are the one who really decides. */
  const shapeOf = (p: PlayPerson): { feet: THREE.Vector3; height: number } => ({ feet: new THREE.Vector3(p.head.x, p.head.y - 1.5, p.head.z), height: 1.62 });

  // ---------------------------------------------------------------- told where things land
  const landedFns = new Set<(landed: Landed) => void>();
  const landings: PlayInfo["landings"] = [];
  const hitsSeen = { kept: 0, dropped: 0, late: 0, again: 0, away: 0, muted: 0, unknown: 0 };
  /** Tell the world's page a thing came to rest (`Landed`), and keep it for a test to read. */
  const toldLanded = (came: Landed): void => {
    landings.push({ ...came, object: came.object ? `${came.object.type}:${came.object.name}` : null });
    if (landings.length > 16) landings.shift();
    o.onLanded?.(came);
    for (const fn of landedFns) fn(came);
  };
  /** The middle of a person's head (`HEAD_BALL`), from their eyes and which way their head is turned. */
  const headMiddle = (eyes: THREE.Vector3, turn: THREE.Quaternion | undefined): THREE.Vector3 => eyes.clone().add(new THREE.Vector3(0, HEAD_BALL.up, HEAD_BALL.back).applyQuaternion(turn ?? new THREE.Quaternion()));
  /**
   * Where on a person a thing struck: `head` where its flight, about the moment it struck, passed within the ball of
   * their head, as it would have gone on; else `body`. A person's shape is wider than their head, so the flight is
   * followed a little past where it met the shape.
   */
  const partOf = (thing: Thing, middle: THREE.Vector3): "head" | "body" => {
    const at = thing.landedAt ?? thing.t;
    // A bullet's flight in steps of five centimetres, two metres either side of where it struck.
    const speed = thing.shot.slows ? Math.max(1, goingAt(thing).length()) : 0;
    const [before, after, every] = speed ? [2 / speed, 2 / speed, 0.05 / speed] : [0.25, 0.1, 1 / 240];
    for (let t = Math.max(0, at - before); t <= at + after; t += every) {
      if (v.fromArray(shotAt(thing.shot, t)).distanceTo(middle) <= HEAD_BALL.radius) return "head";
    }
    return "body";
  };
  /**
   * Whether a thing's flight passed near a person who says it reached them: within `HIT_MARGIN` of their shape (a
   * capsule from their feet), at any moment of its flight up to a little after now.
   */
  const passedNear = (thing: Thing, person: PlayPerson): boolean => {
    const shape = shapeOf(person);
    const lo = shape.feet.y + PERSON_SHAPE.radius;
    const hi = Math.max(lo, shape.feet.y + shape.height - PERSON_SHAPE.radius);
    const most = PERSON_SHAPE.radius + HIT_MARGIN.metres;
    const end = Math.min(PLAY_LIMITS.life, thing.t + HIT_MARGIN.seconds);
    // Looked at often enough that it can't have gone by between two looks: a bullet, every half metre.
    const every = thing.shot.slows ? 0.5 / hypot3(...thing.shot.velocity) : 1 / 60;
    for (let t = 0; t <= end; t += every) {
      const [x, y, z] = shotAt(thing.shot, t);
      const dy = y < lo ? lo - y : y > hi ? y - hi : 0;
      if (hypot3(x - shape.feet.x, dy, z - shape.feet.z) <= most) return true;
    }
    return false;
  };

  /** How often one person's word that a thing reached them was looked into and refused: a bullet's whole flight each time. */
  const REFUSED_MOST = 3;

  /** A thing reached this visitor: by the rules of this place, it takes from their health, and they say so. */
  const reached = (thing: Thing, at: THREE.Vector3): void => {
    const me = self();
    taken++;
    const effect = thing.item.effects.find((e) => e.of === thing.shot.name && e.state === "health");
    const said = buildHit({ by: thing.by, id: thing.shot.id, at: [at.x - me.feet.x, at.y - me.feet.y, at.z - me.feet.z] });
    if (said) o.tell(said);
    thing.landedAt ??= thing.t;
    toldLanded({ by: thing.by, item: thing.item.id, name: thing.shot.name, id: thing.shot.id, at: at.toArray() as [number, number, number], on: o.me() ?? "", object: null, part: partOf(thing, headMiddle(o.camera.getWorldPosition(new THREE.Vector3()), o.camera.getWorldQuaternion(new THREE.Quaternion()))), how: "said" });
    hear(thing.item, thing.send.strikes, null);
    if (effect && clock >= own.downUntil) {
      own.value = struck(own.value, effect.take);
      own.struckAt = clock;
      own.regenAt = 0;
      own.flash = 1;
      if (own.value === 0) own.downUntil = clock + HEALTH.downSeconds;
      sayState();
    }
    // It is on them, where they can't see it: it is simply gone for them.
    gone(thing);
  };

  /** Marks and dust where bullets strike: made at the first. */
  let strikes: Strikes | null = null;
  /**
   * The first thing on the straight way from `a` to `b` a bullet of this visitor's would strike: a shape of the world,
   * someone in the room, or a body of the world's. How far along, and where; or null. `whose`: it is theirs, so it
   * passes them by, as a thing they sent does. `ready`: by what is ready of the world's shapes, nothing made for it.
   */
  const firstOn = (a: THREE.Vector3, b: THREE.Vector3, likely?: THREE.Object3D | null, whose = "", ready = false): { f: number; at: THREE.Vector3; hit: THREE.Intersection | null } | null => {
    const way = b.clone().sub(a);
    const length = way.length();
    if (length < 1e-6) return null;
    ray.set(a, way.clone().divideScalar(length));
    ray.far = length;
    const hit = o.deferred ? undefined : firstShape(ready ? solids : worldShapes(), ray, likely, ready);
    let f = hit ? hit.distance / length : 1.0001;
    let onWorld = !!hit;
    const shapes = [...o.people().filter((p) => p.pubkey !== whose).map(shapeOf), ...(bodies.size ? bodyShapes().filter((s) => s.id !== whose) : [])];
    for (const shape of shapes) {
      const t = meetsPerson(a.toArray(), b.toArray(), shape.feet.toArray(), shape.height, PERSON_SHAPE.radius);
      if (t !== null && t < f) [f, onWorld] = [t, false];
    }
    return f > 1 ? null : { f, at: a.clone().addScaledVector(way, f), hit: onWorld ? hit! : null };
  };

  const strikesNow = (): Strikes => (strikes ??= createStrikes(o.scene, (from, to) => firstOn(from, to)?.hit));

  const fly = (thing: Thing, dt: number): void => {
    const a = new THREE.Vector3().fromArray(shotAt(thing.shot, thing.t));
    const b = new THREE.Vector3().fromArray(shotAt(thing.shot, thing.t + dt));
    const step = b.clone().sub(a);
    const length = step.length();
    let first = 1.0001;
    let done: (() => void) | null = null;
    // In a world drawn by another engine, that engine said what an earlier step met: it stops there.
    if (o.deferred && thing.late) {
      const late = thing.late;
      thing.late = null;
      thing.landedAt = late.t;
      thing.ref = late.ref;
      stick(thing, late.point, null, "world");
      hear(thing.item, thing.send.lands, late.point);
      toldLanded({ by: thing.by, item: thing.item.id, name: thing.shot.name, id: thing.shot.id, at: late.point.toArray() as [number, number, number], on: "world", object: null, part: null, how: "flown" });
      return;
    }
    // The shapes of the world.
    if (!o.deferred && length > 1e-6) {
      ray.set(a, step.clone().divideScalar(length));
      ray.far = length;
      const hit = firstShape(worldShapes(), ray);
      if (hit) {
        first = hit.distance / length;
        done = () => {
          stick(thing, hit.point, hit.object, "world");
          if (thing.shot.slows) {
            const on = strikesNow().hit(hit, step);
            bulletEars()?.strikes(on, heardAt(hit.point));
          } else hear(thing.item, thing.send.lands, hit.point);
          o.onStruck?.({ object: hit.object, point: hit.point.clone(), by: thing.by, name: thing.shot.name });
          toldLanded({ by: thing.by, item: thing.item.id, name: thing.shot.name, id: thing.shot.id, at: hit.point.toArray() as [number, number, number], on: "world", object: hit.object, part: null, how: "flown" });
        };
      }
    }
    const me = o.me();
    // Only someone standing within this step's reach of where it starts can be met on it: everyone farther off is
    // passed by without the whole test, which is most of what flight costs with many about (trials/flown-cost.ts).
    const reach = length + PERSON_SHAPE.radius;
    const beyond = (x: number, z: number): boolean => (x - a.x) ** 2 + (z - a.z) ** 2 > reach * reach;
    // This visitor: they decide, here, whether somebody else's thing reached them.
    if (me && thing.by !== me && !muted(thing.by)) {
      const mine = self();
      const t = meetsPerson(a.toArray(), b.toArray(), mine.feet.toArray(), mine.height, PERSON_SHAPE.radius);
      if (t !== null && t < first) {
        first = t;
        done = () => reached(thing, a.clone().addScaledVector(step, t));
      }
    }
    // Everyone else: it looks stuck to them at once, and stays if they say it reached them.
    for (const p of o.people()) {
      if (p.pubkey === thing.by || beyond(p.head.x, p.head.z)) continue;
      const shape = shapeOf(p);
      const t = meetsPerson(a.toArray(), b.toArray(), shape.feet.toArray(), shape.height, PERSON_SHAPE.radius);
      if (t !== null && t < first) {
        first = t;
        done = () => {
          stick(thing, a.clone().addScaledVector(step, t), p.body, p.pubkey);
          thing.agreeBy = thing.t + PLAY_LIMITS.agree;
        };
      }
    }
    // A world's own bodies: this page runs them, so it decides here, as it does for the world's shapes.
    for (const shape of bodies.size ? bodyShapes() : []) {
      if (shape.id === thing.by || beyond(shape.feet.x, shape.feet.z)) continue;
      const t = meetsPerson(a.toArray(), b.toArray(), shape.feet.toArray(), shape.height, PERSON_SHAPE.radius);
      if (t !== null && t < first) {
        first = t;
        done = () => {
          const at = a.clone().addScaledVector(step, t);
          stick(thing, at, shape.body.head, shape.id);
          thing.agreed = true;
          hear(thing.item, thing.send.strikes, at);
          toldLanded({ by: thing.by, item: thing.item.id, name: thing.shot.name, id: thing.shot.id, at: at.toArray() as [number, number, number], on: shape.id, object: shape.body.head, part: partOf(thing, headMiddle(bodyAt(shape.body), shape.body.head.getWorldQuaternion(new THREE.Quaternion()))), how: "flown" });
          if (thing.by === o.me()) {
            hear(thing.item, thing.send.tells, null);
            landed++;
            mark.visible = true;
            markUntil = clock + 0.22;
            o.onChange?.();
          }
        };
      }
    }
    // Someone else's, faster than sound, close by their head: it cracks right there, before the shot itself is heard.
    if (thing.shot.slows && !thing.passed && thing.by !== me && o.sounds && !muted(thing.by)) {
      const ears = o.camera.getWorldPosition(new THREE.Vector3());
      const f = THREE.MathUtils.clamp(ears.clone().sub(a).dot(step) / (length * length || 1), 0, Math.min(1, first));
      const near = a.clone().addScaledVector(step, f);
      if (f > 0 && f < 1 && near.distanceTo(ears) < PASSING.near && length / dt > SOUND_SPEED && ears.distanceTo(w.fromArray(thing.shot.from)) > PASSING.from) {
        thing.passed = true;
        bulletEars()?.passes(heardAt(near));
      }
    }
    const before = thing.t;
    thing.t += dt;
    if (done) {
      // Where along this step it stopped: its trail ends there, and not a step further on.
      thing.landedAt = before + dt * Math.min(1, first);
      // A bullet is over with it: what is left to see of its streak is seen from there.
      if (thing.shot.slows) thing.t = thing.landedAt;
      return done();
    }
    thing.object.position.copy(b);
    const going = goingAt(thing);
    thing.object.lookAt(w.copy(b).add(going));
    if (thing.shot.slows ? thing.t > BULLET_LIMITS.life || b.distanceTo(w.fromArray(thing.shot.from)) > BULLET_LIMITS.way : thing.t > PLAY_LIMITS.life) gone(thing);
  };

  // ---------------------------------------------------------------- this visitor's own item
  let item: Item | null = null;
  let model: THREE.Object3D | null = null;
  let box: BoxRun | null = null;
  let scriptState: PlayInfo["script"] = "none";
  let stoppedBecause = "";
  let words = "";
  let wordsSprite: THREE.Sprite | null = null;
  let holdingNo = 0;
  /**
   * How many it has, for each thing it sends whose note says how many it holds (`rounds`; docs/plans/games-with-items.md,
   * 1): the kit keeps the count, whatever its script counts. Left, whether it is reloading and until when, and when the
   * last was sent.
   */
  const loads = new Map<string, { left: number; until: number; lastAt: number; taking: number }>();
  /** What a world gives this visitor of each thing they send, beyond what is loaded (`supply`); unset, no end. */
  const supplies = new Map<string, { carried: number; most: number }>();
  /** How many each member of the room has sent out, by their key, since this page began (`sentBy`). */
  const sentCount = new Map<string, number>();
  const countSent = (who: string): void => void sentCount.set(who, (sentCount.get(who) ?? 0) + 1);
  /** The script's own words, beside the kit's count where it keeps one. */
  let scriptWords = "";
  /** What the kit says of the count: "3 / 5", or "Reloading". */
  const countWords = (): string => {
    if (!item) return "";
    const r = item.rounds[0];
    const heldLoad = r ? loads.get(r.of) : undefined;
    const stock = supplies.get(r?.of ?? item.sends[0]?.name ?? "");
    const more = stock ? ` · ${stock.carried}` : "";
    if (!r || !heldLoad) return stock ? `${stock.carried}` : "";
    return (heldLoad.until ? "Reloading" : `${heldLoad.left} / ${r.count}`) + more;
  };
  const paintWords = (): void => showWords(scriptWords, true);
  const showWords = (text: string, fromKit = false): void => {
    if (!fromKit) scriptWords = text;
    text = [countWords(), scriptWords].filter((t) => t).join(" · ");
    words = text;
    if (wordsSprite) {
      repaint(wordsSprite, (g, cw, ch) => {
        if (!text) return;
        g.font = '600 44px system-ui, sans-serif';
        g.textAlign = "center";
        g.textBaseline = "middle";
        const wide = Math.min(cw - 8, g.measureText(text).width + 36);
        g.fillStyle = "rgba(8,10,14,0.72)";
        g.beginPath();
        g.roundRect((cw - wide) / 2, 6, wide, ch - 12, 18);
        g.fill();
        g.fillStyle = "#ffffff";
        g.fillText(text, cw / 2, ch / 2 + 2, cw - 24);
      });
    }
    o.onChange?.();
  };
  /**
   * Where the next thing sent out is to go, after a tap or a click said so. It belongs to that press: the next
   * thing the item sends out takes it, and the next press of any kind replaces it. It is not a moment of time.
   * The item's own logic answers from its locked box when it can, and on a device that is struggling that may be
   * a second or more later: timed (in frames at first, then on the clock), a tap there sent its thing to the
   * middle of the view instead of where it was pressed. The limit left is only so that something forgotten
   * can't aim a thing sent out long afterwards.
   */
  let pointed: { to: THREE.Vector3; until: number } | null = null;
  const wall = (): number => (typeof performance !== "undefined" ? performance.now() : Date.now());
  const aim = (lift: number, spread = 0): { from: THREE.Vector3; dir: THREE.Vector3 } => {
    const said = o.aim?.();
    let from: THREE.Vector3;
    let to: THREE.Vector3;
    const tapped = pointed && wall() < pointed.until ? pointed.to : null;
    pointed = null;
    if (said) ({ from, to } = said);
    else if (tapped || o.sighting?.()) {
      // Where they tapped or clicked; or, aiming along the sight, straight out through its mark.
      const q = o.camera.getWorldQuaternion(new THREE.Quaternion());
      const eye = o.camera.getWorldPosition(new THREE.Vector3());
      from = eye.clone().add(new THREE.Vector3(tapped ? 0.14 : 0, tapped ? -0.12 : -0.05, -0.35).applyQuaternion(q));
      to = tapped ?? eye.clone().add(new THREE.Vector3(0, 0, -18).applyQuaternion(q));
    }
    else {
      // From just beside the view, toward the middle of what it looks at: a thing lands where the ring is.
      const q = o.camera.getWorldQuaternion(new THREE.Quaternion());
      const eye = o.camera.getWorldPosition(new THREE.Vector3());
      from = eye.clone().add(new THREE.Vector3(0.14, -0.12, -0.35).applyQuaternion(q));
      to = eye.clone().add(new THREE.Vector3(0, 0, -18).applyQuaternion(q));
    }
    // From the muzzle of what they hold, as it is drawn (protocol/17-items.md, "Where it is held from": as the item
    // says, else the middle of its front at 0.7 of its height), and still toward where they aim: the middle of the view,
    // the ring, a tap, or where the hand's ray points. So a thing comes out of the barrel and lands where it was aimed.
    const muzzle = muzzleNow();
    if (muzzle) from = muzzle;
    return { from, dir: wayTo(from, to, lift, spread) };
  };
  /**
   * Where a bullet begins, of a thing with its muzzle there. A barrel put through a wall doesn't shoot what is behind it,
   * and one past somebody nose to nose doesn't miss them: from the shoulder to the muzzle first, and it starts just
   * before whichever of them comes first. `whose`: the body of the world's that holds it, which may meet this visitor too.
   * `eyes`: at a desk and on a phone the thing is drawn well out before them, all of it past a wall they stand close to,
   * so it is looked for from their eyes to its shoulder end as well. A hand in a headset may reach round a corner.
   */
  const outOfBarrel = (muzzle: THREE.Vector3, drawn: THREE.Object3D, thing: Item, whose = "", eyes?: THREE.Vector3): THREE.Vector3 => {
    const inHand = drawn.worldToLocal(muzzle.clone());
    const butt = drawn.localToWorld(new THREE.Vector3(inHand.x, inHand.y, thing.size[2] / 2));
    const before = eyes && firstOn(eyes, butt);
    if (eyes && before) return before.at.addScaledVector(butt.sub(eyes).normalize(), -0.02);
    const way = muzzle.clone().sub(butt);
    let f = firstOn(butt, muzzle, null, whose)?.f ?? null;
    if (whose && o.me() && !muted(whose)) {
      const mine = self();
      const t = meetsPerson(butt.toArray(), muzzle.toArray(), mine.feet.toArray(), mine.height, PERSON_SHAPE.radius);
      if (t !== null && (f === null || t < f)) f = t;
    }
    return f === null ? muzzle : butt.addScaledVector(way, f).addScaledVector(way.normalize(), -0.02);
  };
  /**
   * A bullet's: where it leaves from and which way. Along the sight, and with a headset along the thing itself as it is
   * held, it is sent `lift` above that line, so that it is on it again some way off (at 50 m, for the rifle). Aimed by
   * the ring or a tap, it goes to what is there: the ring is beside the barrel, not over it.
   */
  const bulletAim = (bullet: ItemBullet): { from: THREE.Vector3; dir: THREE.Vector3 } => {
    const tapped = pointed && wall() < pointed.until ? pointed.to : null;
    const hand = o.aim?.();
    const q = o.camera.getWorldQuaternion(new THREE.Quaternion());
    const eyeNow = o.camera.getWorldPosition(new THREE.Vector3());
    const muzzle = muzzleNow();
    let from = muzzle ?? hand?.from.clone() ?? eyeNow.clone().add(new THREE.Vector3(0.14, -0.12, -0.35).applyQuaternion(q));
    if (muzzle && model && item) from = outOfBarrel(muzzle, model, item, "", hand ? undefined : eyeNow);
    const ahead = (turn: THREE.Quaternion) => new THREE.Vector3(0, 0, -1).applyQuaternion(turn);
    if (hand || o.sighting?.()) {
      const along = !hand ? ahead(q) : muzzle && model ? ahead(model.getWorldQuaternion(new THREE.Quaternion())) : hand.to.clone().sub(hand.from).normalize();
      return { from, dir: wayTo(from, from.clone().add(along), bullet.lift, bullet.spread) };
    }
    const looks = tapped ? tapped.clone().sub(eyeNow).normalize() : ahead(q);
    const to = tapped ?? firstOn(eyeNow, eyeNow.clone().addScaledVector(looks, 300))?.at ?? eyeNow.clone().addScaledVector(looks, 300);
    // Something right before their eyes, nearer than the muzzle: straight on.
    if (to.clone().sub(from).dot(looks) < 0.25) to.copy(from).add(looks);
    // Sighted in at 50 m: nearer, it strikes where the ring is; farther, it falls away as it would.
    const far = Math.min(50, Math.max(0.1, from.distanceTo(to)));
    return { from, dir: wayTo(from, to, liftFor(bullet, far), bullet.spread) };
  };
  // ---------------------------------------------------------------- the lasers of what is held
  interface LaserNow {
    /** The lens it is of, as it is held now. */
    lamp: HeldLamp;
    /** What it is drawn with: only while it is on, one of the nearest, and found since it was last hidden. */
    seen: LaserSeen | null;
    far: number;
    lands: boolean;
    /** The search for it that is under way, and how many milliseconds that took so far. */
    search: Generator<void, LaserMet> | null;
    took: number;
    /** In which picture the last search began, how many are left till the next may, and when a piece of it was last looked along. */
    began: number;
    every: number;
    asked: number;
    /** The flat its dot was last found on, and the thing that is of: in between, the dot moves over it. */
    flat: THREE.Plane | null;
    on: THREE.Object3D | null;
    /** From the line on that flat to where the dot really was. */
    off: THREE.Vector3;
    /** Whether nothing stands between this visitor's eyes and the dot of their own: it is looked for from the thing, which sees round an edge. */
    clear: boolean;
    /** Where it was drawn to last, and how much of its gun's own turn is in its line (`laserTurn`). */
    to: THREE.Vector3;
    turn: number;
    /** While that is more than nothing: the way from the lens to where the dot was before, in the model's own space. */
    level: THREE.Vector3;
  }
  /**
   * One for each thing held here whose laser was drawn, and kept while it is held, on or off: turned off and on again,
   * or now among the nearest and now not, it is looked for no sooner than if it had stayed.
   */
  const lasersSeen = new Map<string, LaserNow>();
  /** What the hidden ones were drawn with, for the next: never more in all than are drawn at once. */
  const lasersSpare: LaserSeen[] = [];
  const hideLaser = (one: LaserNow): void => {
    one.search = null;
    if (!one.seen) return;
    one.seen.hide();
    lasersSpare.push(one.seen);
    one.seen = null;
  };
  const bulletOf = (thing: Item | null | undefined): ItemBullet | null => thing?.sends.find((s) => s.bullet)?.bullet ?? null;
  /** The way a model points, in its own space. */
  const LEVEL = new THREE.Vector3(0, 0, -1);
  /**
   * The line a laser is looked for along: this visitor's own, at a desk by the ring, from their eyes, since what they
   * send goes to what is under it; else from the muzzle, the way the thing points. While a reload turns the gun in the
   * hand nothing is sent, and it goes from the lens the way the gun points.
   */
  const laserLine = (one: HeldLamp, thing: Item | null | undefined): THREE.Ray => {
    const seen = lasersSeen.get(one.who);
    if (seen?.turn) {
      const turn = new THREE.Quaternion().slerp(one.turned, seen.turn);
      // At rest its beam leans a little, to meet the ring; as the gun turns away from there it comes to lie along the gun.
      return new THREE.Ray(one.at.clone(), seen.level.clone().lerp(LEVEL, seen.turn).applyQuaternion(turn).applyQuaternion(one.model.getWorldQuaternion(new THREE.Quaternion())).normalize());
    }
    if ((one.own || one.firstPerson) && !isPresenting() && !o.sighting?.())
      return new THREE.Ray(o.camera.getWorldPosition(new THREE.Vector3()), new THREE.Vector3(0, 0, -1).applyQuaternion(o.camera.getWorldQuaternion(new THREE.Quaternion())));
    const bullet = bulletOf(thing);
    const from = (bullet && muzzleOn(thing!, one.model)) || one.at.clone();
    const ahead = one.own && !isPresenting() ? new THREE.Vector3(0, 0, -1).applyQuaternion(o.camera.getWorldQuaternion(new THREE.Quaternion())) : one.way.clone();
    return new THREE.Ray(from, bullet ? wayTo(from, from.clone().add(ahead), bullet.lift, 0) : ahead);
  };
  /**
   * How far its gun is turned in the hand now. As that begins and ends its line is another: it goes on from where the dot
   * was, over the same flat, and is looked for again.
   */
  const turnLaser = (x: HeldLamp, one: LaserNow): void => {
    const was = one.turn;
    const now = laserTurn(LEVEL.angleTo(LEVEL.clone().applyQuaternion(x.turned)));
    if (now && !was) {
      one.level.copy(LEVEL);
      if (one.seen) one.level.copy(one.to).sub(x.at).applyQuaternion(x.model.getWorldQuaternion(new THREE.Quaternion()).invert()).normalize();
    }
    one.turn = now;
    if (!now === !was) return;
    Object.assign(one, { search: null, began: -1e9, far: one.seen ? one.to.distanceTo(laserLine(x, lampThing(x)).origin) : 0, off: new THREE.Vector3() });
  };
  interface LaserMet {
    /** Its line as it was when the search began, where it ends, on what, and whether that is anything. */
    line: THREE.Ray;
    to: THREE.Vector3;
    hit: THREE.Intersection | null;
    lands: boolean;
    clear: boolean;
  }
  /** The first thing along a way in pieces, one piece for each time it is asked to go on. */
  function* firstAlong(way: readonly THREE.Vector3[], likely: THREE.Object3D | null, whose: string): Generator<void, ReturnType<typeof firstOn>> {
    for (let i = 1; i < way.length; i++) {
      yield;
      const met = firstOn(way[i - 1]!, way[i]!, likely, whose, true);
      if (met) return met;
    }
    return null;
  }
  /** The ends of a laser's pieces, as far as `far`. */
  const laserPieces = (far: number): number[] => [...LASER.pieces.filter((x) => x < far), far];
  const straightOn = (from: THREE.Vector3, way: THREE.Vector3, far: number): THREE.Vector3[] => [0, ...laserPieces(far)].map((x) => from.clone().addScaledVector(way, x));
  /**
   * What a laser's line meets: where a bullet of the same thing would strike now, with nothing thrown off, or straight
   * on. A search over several pictures, a piece of the way in each (`next`), along where the line was when it began.
   * Somebody else's is looked for less far, for what it costs (`LASER.others`): past that it has no dot.
   * `nothing` is told as soon as the visitor's own eyes meet nothing: the dot goes then, though the fall is still to be
   * looked along, which now and then meets the top of a hill just under that.
   */
  function* laserSearch(one: HeldLamp, thing: Item | null | undefined, likely: THREE.Object3D | null, nothing: () => void): Generator<void, LaserMet> {
    const turned = !!lasersSeen.get(one.who)?.turn;
    const bullet = turned ? null : bulletOf(thing);
    const line = laserLine(one, thing);
    const flatOwn = (one.own || one.firstPerson) && !isPresenting();
    const byRing = flatOwn && !turned && !o.sighting?.();
    const far = one.own ? LASER.far : LASER.others;
    let way = straightOn(line.origin, line.direction, far);
    let under: ReturnType<typeof firstOn> = null;
    if (bullet) {
      let from = line.origin;
      let dir = line.direction;
      // By the ring: a bullet goes from the muzzle to what is under it.
      if (byRing) {
        from = muzzleOn(thing!, one.model) ?? one.at.clone();
        under = yield* firstAlong(way, likely, one.who);
        if (!under) nothing();
        const to = under?.at.clone() ?? way.at(-1)!;
        if (to.clone().sub(from).dot(line.direction) < 0.25) to.copy(from).add(line.direction);
        dir = wayTo(from, to, liftFor(bullet, Math.min(50, Math.max(0.1, from.distanceTo(to)))), 0);
        likely = under?.hit?.object ?? likely;
      }
      const shot: Shot = { id: 0, name: "", from: from.toArray(), velocity: dir.clone().multiplyScalar(bullet.speed).toArray(), stick: 0, slows: bullet.slows };
      // Along its fall, in pieces: nearly straight for the first of them, where nearly all of them end.
      way = [from];
      for (const piece of laserPieces(far)) {
        // No further than the bullet itself goes: the air may stop it, or its time run out, before that.
        const takes = Math.min(BULLET_LIMITS.life, bulletTakes(bullet.speed, bullet.slows, piece));
        way.push(new THREE.Vector3().fromArray(shotAt(shot, takes)));
        if (takes >= BULLET_LIMITS.life) break;
      }
    }
    const met = yield* firstAlong(way, likely, one.who);
    const end = way.at(-1)!;
    // Looked for no farther, its beam still goes on as far as anyone's.
    if (!met) return { line, to: one.own ? end : end.clone().addScaledVector(line.direction, LASER.far - far), hit: null, lands: false, clear: false };
    let clear = false;
    if (flatOwn) {
      // The dot lies a little before it, toward their eyes. Where they looked straight at it, nothing stands between.
      const eye = o.camera.getWorldPosition(new THREE.Vector3());
      const off = met.at.clone().sub(eye);
      const long = off.length();
      clear = (byRing && !bullet) || (under && under.at.distanceTo(met.at) < 0.02) || !(yield* firstAlong(straightOn(eye, off.divideScalar(long || 1), Math.max(0, long - 0.02)), met.hit?.object ?? null, one.who));
    }
    return { line, to: met.at, hit: met.hit, lands: true, clear };
  }
  /** Milliseconds all of it took in each of the last pictures, for a trial. */
  const lasersEach: number[] = [];
  /** Milliseconds the last pieces of a search took. */
  const lasersTook: number[] = [];
  const LOOKS_KEPT = 31;
  const lookUsual = (): number => [...lasersTook].sort((a, b) => a - b)[lasersTook.length >> 1] ?? 0;
  /** Milliseconds from one picture to the next, evened out, and when the last one was. */
  let pictureEvery = 16;
  let pictureAt = 0;
  let picture = 0;
  /** Where a line is on the flat its dot was last found on; along one nearly edge on, or off it, as far off as it was. */
  const laserAlong = (line: THREE.Ray, flat: THREE.Plane | null, far: number): THREE.Vector3 => {
    const at = flat ? line.intersectPlane(flat, new THREE.Vector3()) : null;
    return at && Math.abs(at.distanceTo(line.origin) - far) < 0.5 + far * 0.3 ? at : line.at(far, new THREE.Vector3());
  };
  const lampThing = (x: HeldLamp): Item | null | undefined => (x.own ? item : (bodies.get(x.who)?.item ?? o.items.known(o.people().find((p) => p.pubkey === x.who)?.holding ?? "")));
  /** The lasers drawn in this picture. */
  let lasersNear: readonly HeldLamp[] = [];
  /** Each from its lens, along its line as that is now. */
  const showLasers = (): void => {
    for (const x of lasersNear) {
      const one = lasersSeen.get(x.who);
      if (!one) continue;
      turnLaser(x, one);
      // Not drawn before it is found.
      if (!one.seen) continue;
      one.seen.draw(x.at, one.to.copy(laserAlong(laserLine(x, lampThing(x)), one.flat, one.far)).add(one.off), one.lands, o.camera, isPresenting(), o.scene);
      // Up against a wall, what is under the ring is beside the gun or behind its lens: the dot is there, and no beam goes
      // to it out of the gun's side.
      const ahead = one.to.clone().sub(x.at);
      if (ahead.dot(LEVEL.clone().applyQuaternion(x.turned).applyQuaternion(x.model.getWorldQuaternion(new THREE.Quaternion()))) < ahead.length() * LASER.aside) one.seen.beam.visible = false;
    }
  };
  let playGone = false;
  // Once more right before each picture: whatever holds them (the visitor, a walk's sway, another's hand) has moved since
  // `update`, and a beam or a tracer drawn from where the gun was then stands beside it.
  if (!o.deferred)
    onSceneFrame(o.scene, (renderer, _scene, camera) => {
      if (playGone || !(lasersNear.length || things.length)) return;
      // Not for a mirror's picture, nor a thumbnail's: it takes them as they are.
      if (renderer.xr.isPresenting ? camera !== renderer.xr.getCamera() : renderer.getRenderTarget()) return;
      showSent();
      if (!lasersNear.length) return;
      o.lamps!.update();
      showLasers();
    });
  /** `rests`: something else was done for them in this picture, and none is looked for. */
  const drawLasers = (rests: boolean): void => {
    // In a world drawn by another engine nothing here knows what a line meets: only the lens glows there.
    lasersNear = [];
    if (!o.lamps || o.deferred || (!o.lamps.lasers.length && !lasersSeen.size)) return;
    const nowMs = performance.now();
    pictureEvery += (Math.min(100, Math.max(1, nowMs - pictureAt)) - pictureEvery) * 0.1;
    pictureAt = nowMs;
    picture++;
    const on = o.lamps.lasers.filter((x) => x.on && (x.own || !muted(x.who)));
    const eyeNow = o.camera.getWorldPosition(new THREE.Vector3());
    const near = on.length <= LASER.most ? on : [...on].sort((a, b) => Number(b.own) - Number(a.own) || a.at.distanceTo(eyeNow) - b.at.distanceTo(eyeNow)).slice(0, LASER.most);
    const lamps = new Map(o.lamps.lasers.map((x) => [x.who, x]));
    for (const [who, one] of lasersSeen) {
      const lamp = lamps.get(who);
      if (!lamp || lamp !== one.lamp || !near.includes(lamp)) hideLaser(one);
      if (lamp) one.lamp = lamp;
      else lasersSeen.delete(who);
    }
    for (const x of near) if (!lasersSeen.has(x.who)) lasersSeen.set(x.who, { lamp: x, seen: null, far: 0, lands: false, search: null, took: 0, began: -1e9, every: LASER.looks, asked: 0, flat: null, on: null, off: new THREE.Vector3(), clear: false, to: new THREE.Vector3(), turn: 0, level: new THREE.Vector3(0, 0, -1) });
    // One piece of one search in a picture, for all of them together, and each begins only every few: in between, and
    // while it is under way, its dot moves over what it was on. The one that waited longest goes first.
    let next: LaserNow | null = null;
    for (const x of rests ? [] : near) {
      const one = lasersSeen.get(x.who)!;
      if ((one.search || picture - one.began >= one.every) && (!next || one.asked < next.asked)) next = one;
    }
    if (next) {
      const from = performance.now();
      next.asked = picture;
      if (!next.search) {
        const own = next;
        next.search = laserSearch(next.lamp, lampThing(next.lamp), next.on, () => Object.assign(own, { lands: false, flat: null, far: LASER.far, off: new THREE.Vector3() }));
        Object.assign(next, { began: picture, took: 0 });
        next.search.next();
      }
      const { done, value: met } = next.search.next();
      const took = performance.now() - from;
      next.took += took;
      lasersTook.push(took);
      if (lasersTook.length > LOOKS_KEPT) lasersTook.shift();
      if (done) {
        const { line, to, hit, lands, clear } = met;
        const normal = hit?.face ? hit.face.normal.clone().transformDirection((hit as { turned?: THREE.Matrix4 }).turned ?? hit.object.matrixWorld) : null;
        const flat = normal && new THREE.Plane().setFromNormalAndCoplanarPoint(normal, to);
        const far = to.distanceTo(line.origin);
        // What the line leaves out (the fall, and a muzzle beside the eye) is the same a picture later.
        Object.assign(next, { search: null, far, flat, lands, clear, every: laserWait(next.took, pictureEvery), on: hit?.object ?? null, off: to.clone().sub(laserAlong(line, flat, far)) });
        next.seen ??= lasersSpare.pop() ?? createLaserSeen(o.scene);
      }
    }
    lasersNear = near;
    showLasers();
  };
  /** How far above something so far off a bullet is sent, in radians, to have fallen to it as it gets there. */
  const liftFor = (bullet: ItemBullet, far: number): number => {
    const t = bulletTakes(bullet.speed, bullet.slows, far);
    return t < BULLET_LIMITS.life ? bulletAt(bullet.speed, bullet.slows, t).fall / far : bullet.lift;
  };
  /**
   * The next thing's number. A bullet's says whether it glows, the same for everyone: every fourth of a magazine, and its
   * last three, have one that four goes into.
   */
  const numberFor = (send: ItemSend, load: { left: number } | null | undefined, count: number): number => {
    if (send.bullet && load) {
      const glows = load.left <= 3 || (count - load.left) % 4 === 3;
      while ((nextId % 4 === 0) !== glows) nextId++;
    }
    return nextId++;
  };
  /** The way from `from` to `to`, sent `lift` above it and thrown off a little at random by up to `spread`. */
  const wayTo = (from: THREE.Vector3, to: THREE.Vector3, lift: number, spread: number): THREE.Vector3 => {
    const dir = to.clone().sub(from).normalize();
    if (lift) dir.applyAxisAngle(new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize(), lift);
    if (spread > 0) {
      // Thrown off a little, anywhere within a small circle round where it was aimed: no two go quite the same
      // way. Worked out here, once, and sent as where it really went: so everyone sees the same flight.
      const across = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0));
      if (across.lengthSq() < 1e-6) across.set(1, 0, 0);
      across.normalize();
      const over = new THREE.Vector3().crossVectors(across, dir).normalize();
      const off = spread * Math.sqrt(Math.random());
      const round = Math.random() * Math.PI * 2;
      dir.applyAxisAngle(over, off * Math.cos(round)).applyAxisAngle(across, off * Math.sin(round)).normalize();
    }
    return dir;
  };
  /** Where what they hold sends things from now, in the world: its muzzle on its model as drawn, or null where none is drawn. */
  const muzzleNow = (): THREE.Vector3 | null => muzzleOn(item, model);
  /** Where an item sends things from, on what is drawn of it, in the world: null where nothing of it is in the scene. */
  const muzzleOn = (thing: Item | null, drawn: THREE.Object3D | null): THREE.Vector3 | null => {
    if (!thing || !drawn) return null;
    let top: THREE.Object3D = drawn;
    while (top.parent) top = top.parent;
    if (top !== o.scene) return null;
    const at = howHeld(thing).muzzle;
    if (!at) return null;
    drawn.updateWorldMatrix(true, false);
    return drawn.localToWorld(new THREE.Vector3(...at));
  };
  const asked = (ask: BoxAsk): void => {
    if (!item || !active()) return;
    if (ask.ask === "show") return showWords(ask.text);
    if (ask.ask === "reload") return void reloadSoon();
    if (ask.ask === "play") {
      if (!item.sounds[ask.name]) return;
      hear(item, ask.name, null);
      const said = buildDid({ kind: "sound", name: ask.name });
      if (said && o.me()) o.tell(said);
      return;
    }
    if (ask.ask === "clip") {
      animate(item, model, ask.name);
      const said = buildDid({ kind: "clip", name: ask.name });
      if (said && o.me()) o.tell(said);
      return;
    }
    const sends = ask.ask === "send" ? item.sends.find((s) => s.name === ask.name) : undefined;
    if (ask.ask !== "send" || !sends) return;
    // Where its note says how many it holds, the kit keeps the count: none sent while it reloads, none closer than
    // `every` to the last, and with none left the script is told, and it reloads.
    const r = item.rounds.find((x) => x.of === ask.name);
    const heldLoad = r ? loads.get(r.of) : undefined;
    if (r && heldLoad) {
      if (heldLoad.until) return;
      if (heldLoad.left <= 0) {
        box?.tell("empty");
        moment("empty");
        return void reloadSoon();
      }
      if (r.every !== undefined && clock - heldLoad.lastAt < r.every) return;
    }
    // Where it holds no count of its own, what a world gives is taken one a send.
    const stock = !r ? supplies.get(ask.name) : undefined;
    if (stock && stock.carried <= 0) {
      box?.tell("empty");
      moment("empty");
      return;
    }
    // How it flies: as its note says, where it says; what the script asked fills in the rest.
    const bullet = sends.bullet;
    const { from, dir } = bullet ? bulletAim(bullet) : aim(sends.lift ?? ask.lift, sends.spread ?? ask.spread);
    if (bullet) pointed = null;
    const shot: Shot = { id: numberFor(sends, heldLoad, r?.count ?? 0), name: ask.name, from: from.toArray() as Shot["from"], velocity: dir.multiplyScalar(bullet?.speed ?? sends.speed ?? ask.speed).toArray() as Shot["velocity"], stick: sends.stick ?? ask.stick, ...(bullet ? { slows: bullet.slows } : {}) };
    const said = buildShot(shot);
    const read = said ? parseShot(said, BULLET_LIMITS.speed) : null;
    if (!said || !read) return;
    sent++;
    if (bullet) kickedAt = clock;
    // Flown here from the same words everyone else gets, so everyone sees the same flight.
    void launch(o.me() ?? "", item, read, muzzleNow());
    if (o.me()) o.tell(said);
    moment("use");
    countSent(o.me() ?? "");
    if (stock) {
      stock.carried -= 1;
      paintWords();
    }
    if (r && heldLoad) {
      heldLoad.left -= 1;
      heldLoad.lastAt = clock;
      box?.tell("sent", heldLoad.left);
      countClip(heldLoad.left);
      paintWords();
      // The last one sent: it reloads by itself.
      if (heldLoad.left <= 0) reloadSoon();
    }
  };
  /**
   * What goes with a moment, where its note says (`plays`, `clip`): played here, and didWord to the room as its script's
   * asks are, so everyone sees and hears it. Nothing where the note says nothing: its script does as it always did.
   */
  const moment = (name: ItemSoundMoment): void => {
    if (!item) return;
    const sound = item.plays[name];
    if (sound && item.sounds[sound]) {
      hear(item, sound, null);
      const didWord = buildDid({ kind: "sound", name: sound });
      if (didWord && o.me()) o.tell(didWord);
    }
    const clip = item.clips[name];
    if (clip) {
      animate(item, model, clip);
      const didWord = buildDid({ kind: "clip", name: clip });
      if (didWord && o.me()) o.tell(didWord);
    }
  };
  /**
   * A count's own clip (`["clip", "rounds", "pose#"]`), for so many left. Said to the room once a second at the most as
   * they are sent (`always` for a reload's): whoever sees them sent counts along (`countsOf`), and a room hears only so
   * many words of anyone. The one a second is for who came in since, and for a kit that doesn't count.
   */
  let countSaidAt = -1e9;
  const countClip = (left: number, always = false): void => {
    const countClipName = item?.clips.rounds;
    if (!item || !countClipName) return;
    const clip = countClipName.replace("#", String(left));
    animate(item, model, clip);
    if (!always && clock - countSaidAt < 1) return;
    countSaidAt = clock;
    const didWord = buildDid({ kind: "clip", name: clip });
    if (didWord && o.me()) o.tell(didWord);
  };
  /** Begin a reload of the first thing it holds that isn't full, where its note says how (`rounds`). */
  const reloadSoon = (): void => {
    if (!item) return;
    for (const r of item.rounds) {
      const heldLoad = loads.get(r.of);
      if (!heldLoad || heldLoad.until || heldLoad.left >= r.count) continue;
      // From what a world gives, where it gives any: what goes in is no longer carried from the moment it begins.
      const stock = supplies.get(r.of);
      if (stock && stock.carried <= 0) continue;
      heldLoad.taking = stock ? Math.min(r.count - heldLoad.left, stock.carried) : r.count - heldLoad.left;
      if (stock) stock.carried -= heldLoad.taking;
      heldLoad.until = clock + (r.reload ?? 1);
      box?.tell("reloading");
      moment("reload");
      countClip(r.count, true);
      paintWords();
      return;
    }
  };
  /** Each frame: a reload that has run its time is done. */
  const tendLoads = (): void => {
    if (!item) return;
    for (const r of item.rounds) {
      const heldLoad = loads.get(r.of);
      if (!heldLoad?.until || clock < heldLoad.until) continue;
      heldLoad.until = 0;
      heldLoad.left = Math.min(r.count, heldLoad.left + heldLoad.taking);
      heldLoad.taking = 0;
      box?.tell("reloaded");
      moment("reloaded");
      // Fewer were left to put in than it holds: said, since a reload is drawn as a full one.
      if (heldLoad.left < r.count) countClip(heldLoad.left, true);
      paintWords();
    }
  };

  /** Somebody else sent one of what they hold: one fewer is drawn in it, where its note has a clip for each count. */
  const countSeen = (person: PlayPerson, holding: Item, name: string): void => {
    const r = holding.rounds.find((x) => x.of === name);
    if (!r || !holding.clips.rounds) return;
    const was = countsOf.get(person.pubkey);
    const left = Math.max(0, (was?.item === holding.id ? was.left : r.count) - 1);
    countsOf.set(person.pubkey, { item: holding.id, left });
    animate(holding, person.held, holding.clips.rounds.replace("#", String(left)), person.pubkey);
  };
  /** They said a movement of it: where that is a count's own, it is how many they have. */
  const countSaid = (from: string, holding: Item, clip: string): void => {
    const [head, tail] = (holding.clips.rounds ?? "").split("#");
    if (tail === undefined || !clip.startsWith(head!) || !clip.endsWith(tail)) return;
    const left = clip.slice(head!.length, clip.length - tail.length);
    if (/^\d{1,4}$/.test(left)) countsOf.set(from, { item: holding.id, left: Number(left) });
  };

  // ---------------------------------------------------------------- a world's own bodies (each page runs its own)
  type BodyLoad = { left: number; until: number; lastAt: number; taking: number };
  const bodies = new Map<string, { body: PlayBody; item: Item; load: BodyLoad | null }>();
  /** What a world gives each of its bodies of each thing, by the body's id and the thing's name (`supply`). */
  const bodySupplies = new Map<string, Map<string, { carried: number; most: number }>>();
  const bodyAt = (b: PlayBody): THREE.Vector3 => b.head.getWorldPosition(new THREE.Vector3());
  /** What a body's item's note ties to a moment: heard from where the body is, played on what it holds. */
  const bodyMoment = (e: { body: PlayBody; item: Item }, name: ItemSoundMoment): void => {
    const sound = e.item.plays[name];
    if (sound && e.item.sounds[sound]) hear(e.item, sound, bodyAt(e.body));
    const clip = e.item.clips[name];
    if (clip) animate(e.item, e.body.held, clip, e.body.id);
  };
  const bodyCountClip = (e: { body: PlayBody; item: Item }, left: number): void => {
    const named = e.item.clips.rounds;
    if (named) animate(e.item, e.body.held, named.replace("#", String(left)), e.body.id);
  };
  /** A body's reload, where its item says how many it holds, drawing on what the world gives it, where it gives any. */
  const bodyReload = (e: { body: PlayBody; item: Item; load: BodyLoad | null }): void => {
    const r = e.item.rounds[0];
    const load = e.load;
    if (!r || !load || load.until || load.left >= r.count) return;
    const stock = bodySupplies.get(e.body.id)?.get(r.of);
    if (stock && stock.carried <= 0) return;
    load.taking = stock ? Math.min(r.count - load.left, stock.carried) : r.count - load.left;
    if (stock) stock.carried -= load.taking;
    load.until = clock + (r.reload ?? 1);
    bodyMoment(e, "reload");
    bodyCountClip(e, r.count);
  };
  const tendBodies = (): void => {
    for (const e of bodies.values()) {
      const load = e.load;
      if (!load?.until || clock < load.until) continue;
      load.left = Math.min(e.item.rounds[0]!.count, load.left + load.taking);
      load.taking = 0;
      load.until = 0;
      bodyMoment(e, "reloaded");
    }
  };
  /** The world's bodies, as shapes for things to reach: feet at their eye height below their eyes. */
  let bodiesShaped: { id: string; body: PlayBody; feet: THREE.Vector3; height: number }[] | null = null;
  /** Where each body stands: worked out once a frame (`update` forgets it), whatever flies past it. */
  const bodyShapes = (): { id: string; body: PlayBody; feet: THREE.Vector3; height: number }[] =>
    (bodiesShaped ??= [...bodies.values()].map(({ body }) => {
      const eyes = bodyAt(body);
      const eye = body.eye ?? 1.5;
      return { id: body.id, body, feet: new THREE.Vector3(eyes.x, eyes.y - eye, eyes.z), height: eye + 0.12 };
    }));

  /**
   * The view climbs a little with a bullet's shot, and is back within a moment: only on a flat screen, and only for one
   * who hasn't asked for stillness. In a headset the view is never moved; there the thing in hand kicks, by its own
   * movement. It is put on for the one picture and taken off right after it, so nothing that steers the view ever sees it.
   */
  let kickedAt = -1e9;
  const kick = (): void => {
    const k = (clock - kickedAt) / BULLET_KICK.seconds;
    if (k < 0 || k >= 1 || isPresenting() || o.deferred || !(o.theme?.().motion ?? true) || typeof queueMicrotask === "undefined") return;
    const was = o.camera.rotation.x;
    const kicked = was + BULLET_KICK.climbs * (k < 0.2 ? k / 0.2 : ((1 - k) / 0.8) ** 2);
    o.camera.rotation.x = kicked;
    queueMicrotask(() => {
      const now = o.camera.rotation.x;
      o.camera.rotation.x = now === kicked ? was : now - (kicked - was);
    });
  };

  /** Whether this visitor sees the dot of their own laser on a flat screen now. */
  const ownDotSeen = (): boolean => {
    const one = item && !isPresenting() ? lasersSeen.get("") : null;
    if (!one?.seen || !one.lands || !one.clear) return false;
    // Nearly gone in the fog is not seen.
    if ((one.seen.dot.material as THREE.MeshBasicMaterial).opacity < 0.2) return false;
    const { x, y, z } = one.seen.dot.position.clone().project(o.camera);
    return Math.abs(x) < 1 && Math.abs(y) < 1 && z < 1;
  };
  const refreshOwn = (): void => {
    // The ring that says where a thing will go: only while something that sends things out is in hand, and not round the
    // laser's own dot, which says it better.
    cross.visible = !!item && !!box && !!item.does.use && active() && !isPresenting() && !o.sighting?.() && !ownDotSeen();
  };
  const isPresenting = (): boolean => !!o.presenting?.();

  return {
    async held(next, drawnFor) {
      const no = ++holdingNo;
      // What it was holding is put away: its own sound for that, where its note says.
      if (item && item !== next) moment("away");
      if (box) {
        box.tell("away");
        const old = box;
        box = null;
        setTimeout(() => old.stop(), 250);
      }
      if (model) mixers.delete(model);
      wordsSprite?.removeFromParent();
      wordsSprite = null;
      item = next;
      model = drawnFor;
      scriptState = "none";
      stoppedBecause = "";
      words = "";
      scriptWords = "";
      // Taken in hand full: what it holds is counted from here, by the kit, where its note says how many.
      loads.clear();
      for (const r of next?.rounds ?? []) loads.set(r.of, { left: r.count, until: 0, lastAt: -1e9, taking: 0 });
      refreshOwn();
      o.onChange?.();
      if (!next || !drawnFor || !active()) return;
      if (next.does.use || next.script) {
        wordsSprite = drawn(256, 72, () => {});
        wordsSprite.scale.set(0.1, 0.028, 1);
        wordsSprite.position.set(...(o.counterAt?.() ?? heldCounter({ tall: next.size[1] })));
        drawnFor.add(wordsSprite);
      }
      // What it sends out and what it sounds like are fetched now, so the first one isn't late.
      for (const s of next.sends) void o.items.sent(next, s.name);
      for (const name of Object.keys(next.sounds)) void soundOf(next, name);
      readyBullets(next);
      moment("held");
      if (next.rounds.length) paintWords();
      if (!next.script || !o.scripts || !scriptAllowed(next.script.sha256)) return;
      const text = await o.items.script(next);
      if (!text || no !== holdingNo) return;
      // A box that ends is this item's box: one put away a moment ago, ending late, must not be taken for the one
      // that has just been taken in hand.
      const run = await runInBox(
        text,
        {
          ask: (ask) => void (no === holdingNo && asked(ask)),
          stopped: (why) => {
            if (no !== holdingNo) return;
            scriptState = "stopped";
            stoppedBecause = why;
            box = null;
            showWords("");
          },
        },
        typeof o.scripts === "object" ? o.scripts : {},
      );
      if (no !== holdingNo) return run?.stop();
      box = run;
      scriptState = run ? "running" : "stopped";
      if (!run) stoppedBecause = "no box";
      run?.tell("held");
      o.onChange?.();
    },
    use(toward) {
      if (!active() || !box) return;
      pointed = toward ? { to: toward.clone(), until: wall() + 10_000 } : null;
      box.tell("use");
    },
    second() {
      // Another press: whatever an earlier one pointed at is no longer where anything goes.
      pointed = null;
      if (!active()) return;
      box?.tell("second");
      // Where its note says how many it holds, the second press reloads.
      if (box && item?.rounds.length) reloadSoon();
    },
    get does() {
      return item && box && (item.does.use || item.does.second) ? { use: item.does.use ?? "", second: item.does.second ?? "" } : null;
    },
    get words() {
      return words;
    },
    get health() {
      return { value: own.value, full: own.full };
    },
    heard(from, said) {
      const hitWord = said.startsWith("hit:");
      if (!active() || muted(from)) {
        if (hitWord) hitsSeen[active() ? "muted" : "away"]++;
        return;
      }
      const person = o.people().find((p) => p.pubkey === from);
      if (!person) {
        if (hitWord) hitsSeen.unknown++;
        return;
      }
      const state = parseState(said);
      if (state) {
        let shown = bars.get(from);
        if (!shown) {
          const sprite = drawn(320, 56, () => {});
          sprite.scale.set(0.44, 0.077, 1);
          sprite.position.set(0, 0.62, 0);
          shown = { value: state.value, full: state.full, sprite, until: 0 };
          bars.set(from, shown);
        }
        shown.value = state.value;
        shown.full = Math.min(state.full, 12);
        shown.until = clock + (state.value < state.full ? 30 : 2);
        person.over.add(shown.sprite);
        repaint(shown.sprite, (g, cw, ch) => paintHealth(g, cw, ch, { value: Math.min(shown!.value, shown!.full), full: shown!.full, accent: accent(), down: shown!.value === 0, heart: false }));
        return;
      }
      const hit = parseHit(said);
      if (hit) {
        // They say one of somebody's things reached them. It stays on them; whoever sent it is told it landed.
        // Only of a thing that really was sent out and is still about, and only once: nobody can say they were
        // reached by something that never flew.
        const here = things.find((t) => t.by === hit.by && t.shot.id === hit.id);
        const thing = here ?? goneThings.get(`${hit.by}:${hit.id}`)?.thing;
        if (thing?.agreed) {
          hitsSeen.again++;
          return;
        }
        if (!thing) {
          // Their word came after the thing was gone, and long enough ago to be forgotten.
          hitsSeen.late++;
          return;
        }
        // Their word came after it had dropped off them here, or was gone (a slow page, a slow network: 0.6 s is
        // short): taken all the same, since its flight is checked below, and left where it is.
        const fell = !here || thing.state === "falling" || thing.state === "lying";
        // Only of a thing whose flight passed near them, by what this page worked out of it.
        const refused = thing.refused.get(from) ?? 0;
        if (refused >= REFUSED_MOST || !passedNear(thing, person)) {
          thing.refused.set(from, refused + 1);
          hitsSeen.dropped++;
          return;
        }
        hitsSeen.kept++;
        thing.agreed = true;
        const feet = shapeOf(person).feet;
        const at = new THREE.Vector3(feet.x + hit.at[0], feet.y + hit.at[1], feet.z + hit.at[2]);
        if (!fell && thing.on !== from) stick(thing, at, person.body, from);
        thing.agreeBy = null;
        hear(thing.item, thing.send.strikes, at);
        toldLanded({ by: thing.by, item: thing.item.id, name: thing.shot.name, id: thing.shot.id, at: at.toArray() as [number, number, number], on: from, object: person.body, part: partOf(thing, headMiddle(person.head, person.turn)), how: "said" });
        if (hit.by === o.me()) {
          hear(thing.item, thing.send.tells, null);
          landed++;
          mark.visible = true;
          markUntil = clock + 0.22;
          o.onChange?.();
        }
        return;
      }
      if (!person.holding) return;
      // An item this world refuses does nothing here: what it sends out isn't taken, and nothing of it is played.
      if (!itemAllowed({ items: o.rule(), ...o.itemLists?.() }, person.holding)) return;
      const did = parseDid(said);
      // How fast it may be is its item's to say, which may not be read yet: `launch` holds it to that.
      const shot = did ? null : parseShot(said, BULLET_LIMITS.speed);
      if (!did && !shot) return;
      if (shot) {
        // No more of them than anyone may send, and each only once.
        let rate = rates.get(from);
        if (!rate) rates.set(from, (rate = createRate(PLAY_LIMITS.burst, PLAY_LIMITS.perSecond)));
        // Said twice, because the channel may lose one: the second is the same thing, and counts for nothing.
        if (pending.has(`${from}:${shot.id}`) || heardShots.has(`${from}:${shot.id}`) || things.some((t) => t.by === from && t.shot.id === shot.id)) return;
        if (!rate.take(clock * 1000)) return;
        // It leaves from where they are: a thing said to start far from its sender isn't theirs to send.
        if (person.head.distanceTo(v.fromArray(shot.from)) > 3) return;
      }
      if (shot) {
        // Remembered for as long as a second saying could still come, and no longer.
        heardShots.set(`${from}:${shot.id}`, clock);
        countSent(from);
        if (heardShots.size > 256) for (const [key, at] of heardShots) if (clock - at > 10) heardShots.delete(key);
      }
      const does = (holding: Item | null): void => {
        if (!holding) return;
        if (did?.kind === "sound") hear(holding, holding.sounds[did.name] ? did.name : undefined, person.head, from);
        else if (did) countSaid(from, holding, did.name), animate(holding, person.held, did.name, from);
        // Only one of the things the item in their hand says it sends out.
        else if (shot) countSeen(person, holding, shot.name), void launch(from, holding, shot);
      };
      // What they hold may not have been read yet, where they have only just been seen: it is read first, then.
      const known = o.items.known(person.holding);
      if (known) does(known);
      else {
        if (shot) pending.add(`${from}:${shot.id}`);
        const born = clock;
        // Asked after this, never from inside it: the store answers a thing not found from what it kept a while.
        const holdingNow = person.holding;
        queueMicrotask(() => void o.items.describe(holdingNow).then((found) => {
          if (shot) pending.delete(`${from}:${shot.id}`);
          // A sound that is late is a wrong one: only a thing sent out is still worth showing, a little on its way.
          if (found && (shot ? clock - born < 2 : clock - born < 0.3)) does(found);
        }));
      }
    },
    left(pubkey) {
      for (const thing of [...things]) if (thing.by === pubkey || thing.on === pubkey) gone(thing);
      bars.get(pubkey)?.sprite.removeFromParent();
      bars.delete(pubkey);
      rates.delete(pubkey);
      countsOf.delete(pubkey);
      looksFor.delete(pubkey);
      stopMoving(pubkey);
      for (const key of heardShots.keys()) if (key.startsWith(`${pubkey}:`)) heardShots.delete(key);
    },
    update(frame) {
      // By the real clock, not by how the page counts its frames: a page drawing slowly, or one that caps the
      // step it hands on, would otherwise leave a dart stuck for longer than it says and health slow to return.
      const at = typeof performance === "undefined" ? null : performance.now();
      const dt = at === null || lastAt === null ? frame : Math.min(1, Math.max(0, (at - lastAt) / 1000));
      lastAt = at;
      clock += dt;
      bodiesShaped = null;
      if (movedOf.size) {
        const here = new Map(o.people().map((p) => [p.pubkey, p.held]));
        for (const [who, was] of movedOf) if ((bodies.get(who)?.body.held ?? here.get(who)) !== was) stopMoving(who);
      }
      for (const mixer of mixers.values()) mixer.update(dt);
      tendLoads();
      tendBodies();
      if (mark.visible && clock > markUntil) mark.visible = false;
      refreshOwn();
      // Health comes back by itself: one at a time after a rest, and all at once a little while after there was
      // none left. Nothing else happens to anyone here: what running out means beyond this is a world's own rule.
      if (own.downUntil) {
        if (clock >= own.downUntil) {
          own.value = own.full;
          own.downUntil = 0;
          own.regenAt = 0;
          sayState();
        }
      } else if (own.value < own.full && clock - own.struckAt >= HEALTH.restSeconds) {
        if (!own.regenAt) own.regenAt = clock;
        if (clock - own.regenAt >= HEALTH.regenSeconds) {
          own.value += 1;
          own.regenAt = own.value < own.full ? clock : 0;
          sayState();
        }
      }
      const on = active();
      const down = own.downUntil > 0;
      // Its counter is out of the way while they aim along its sight.
      if (wordsSprite) {
        wordsSprite.visible = !o.sighting?.();
        const at = o.counterAt?.();
        if (at) wordsSprite.position.set(...at);
      }
      // The pill: where the kit's other controls leave room for it, low in the middle of the view; lower still in
      // a headset, where it is out of the way. It comes and goes softly, and is redrawn as a block fills.
      const tall = Math.tan(THREE.MathUtils.degToRad(o.camera.fov / 2));
      const wide = tall * o.camera.aspect;
      ownBar.position.set(0, isPresenting() ? -0.3 : -tall * (o.camera.aspect < 1 ? 0.5 : 0.66), -1);
      const scale = Math.min(0.3, wide * 0.62);
      ownBar.scale.set(scale, scale / 6, 1);
      const want = on && (own.value < own.full || clock < own.shownUntil) ? 1 : 0;
      own.shown += (want - own.shown) * Math.min(1, dt * 9);
      ownBar.visible = own.shown > 0.02;
      ownBar.material.opacity = own.shown * (down && lively() ? 0.55 + 0.45 * Math.abs(Math.sin(clock * 9)) : 1);
      if (ownBar.visible && (own.regenAt || down) && clock - own.painted > 0.08) paintOwn();
      // The edge of the view: a flash when something reaches them, a slow pulse while they have next to nothing.
      own.flash = Math.max(0, own.flash - dt / 0.55);
      const low = !down && own.value < own.full && own.value <= 1;
      const red = on && !isPresenting() ? Math.max(own.flash * 0.8, down ? 0.5 : low ? 0.2 + (lively() ? 0.1 * Math.abs(Math.sin(clock * 3.2)) : 0) : 0) : 0;
      edge.visible = red > 0.01;
      edge.material.opacity = red;
      edge.scale.set(wide * 1.2 * 1.02, tall * 1.2 * 1.02, 1);
      // With nothing left, the view breaks up, for as long as it takes to come back.
      glitch.visible = on && down && lively() && Math.random() < 0.8;
      if (glitch.visible) {
        glitch.scale.set(wide * 1.16 * 1.02, tall * 1.16 * 1.02 * (0.6 + Math.random() * 0.8), 1);
        glitch.position.y = (Math.random() - 0.5) * tall * 0.5;
        glitch.material.opacity = 0.18 + Math.random() * 0.3;
        if (glitch.material.map) glitch.material.map.offset.y = Math.random();
      }
      // Everyone else: their bar, and their figure blinking while they have nothing left.
      const people = o.people();
      for (const [who, shown] of bars) {
        shown.sprite.visible = on && clock < shown.until && !muted(who);
        const person = people.find((x) => x.pubkey === who);
        const out = on && shown.value === 0 && clock < shown.until && !muted(who);
        if (person?.root) {
          if (out && lively()) {
            person.root.visible = person.root.visible && Math.random() > 0.3;
            person.root.scale.set(1 + (Math.random() - 0.5) * 0.14, 1, 1);
            blinking.add(who);
          } else if (blinking.delete(who)) person.root.scale.set(1, 1, 1);
        }
      }
      for (const thing of [...things]) {
        if (thing.state === "flying") {
          // Flown in short steps however slowly the page is drawing: never one so long that a thing could pass
          // through a wall between two frames, and never slower than it really goes.
          let left = Math.min(dt, 0.5);
          const from = thing.t;
          while (left > 1e-6 && thing.state === "flying" && things.includes(thing)) {
            const step = Math.min(0.03, left);
            fly(thing, step);
            left -= step;
          }
          // For a world drawn by another engine: this frame's flight is one step for it to test. A few are kept,
          // since its answer comes a frame or two on.
          if (o.deferred && thing.state === "flying" && thing.t > from) {
            thing.steps.push({ n: ++thing.stepNo, t0: from, t1: thing.t });
            if (thing.steps.length > 6) thing.steps.shift();
          }
          drawTrail(thing);
        } else if (thing.state === "stuck") {
          thing.t += dt;
          drawTrail(thing);
          // Stuck to someone who never said it reached them: it drops off.
          if (thing.agreeBy !== null && thing.t > thing.agreeBy) drop(thing);
          else if (thing.t > thing.until) drop(thing);
          // Stuck to someone, or to a world's body, no longer here: it goes with them.
          else if (thing.on !== "world" && !bodies.has(thing.on) && !o.people().some((p) => p.pubkey === thing.on)) gone(thing);
        } else if (thing.state === "falling") {
          thing.t += dt;
          drawTrail(thing);
          thing.fall += GRAVITY * dt;
          thing.object.position.y -= thing.fall * dt;
          thing.object.rotation.x += dt * 5;
          if (thing.object.position.y <= thing.floor + 0.02) {
            thing.object.position.y = thing.floor + 0.02;
            thing.state = "lying";
            thing.until = 0.6;
            hear(thing.item, thing.send.drops, thing.object.position);
          }
        } else {
          thing.until -= dt;
          thing.object.scale.setScalar(Math.max(0.01, thing.until / 0.6));
          if (thing.until <= 0) gone(thing);
        }
      }
      strikes?.update(dt);
      // Before the first shot or the first look for a laser's dot: a millisecond a picture, until all of it is ready.
      // What has come into the world since is looked for now and then, in a picture that does nothing else of this.
      const from = performance.now();
      const lasersOn = !!o.lamps?.lasers.some((x) => x.on);
      let busy = false;
      if (!o.deferred && (lasersOn || item?.sends.length)) {
        // Not before the last list was gone through: on a slow page there would be no end to it.
        if (clock - solidsAt > (lasersOn && solidsReady >= solids.length ? 1.5 : 10)) worldShapes(), (busy = true);
        // Once all of it was ready: a little of what has changed, in every other picture, and a laser in the ones between.
        else if (solidsReady < solids.length) {
          busy = !solidsMade || !readied;
          if (busy) solidsReady = readyShapes(solids, solidsReady, solidsMade ? 0.3 : 1);
        }
        solidsMade ||= solidsReady >= solids.length;
      }
      readied = busy;
      kick();
      // Where the lamps are with the kick in them, as they are drawn.
      if (clock - kickedAt < BULLET_KICK.seconds) o.lamps?.update();
      drawLasers(busy || !solidsMade);
      if (lasersSeen.size) {
        lasersEach.push(performance.now() - from);
        if (lasersEach.length > 240) lasersEach.shift();
      } else lasersEach.length = 0;
    },
    snapshot() {
      const clips = clipsSaid;
      clipsSaid = [];
      const q = new THREE.Quaternion();
      const at = new THREE.Vector3();
      const three = (x: THREE.Vector3): [number, number, number] => [x.x, x.y, x.z];
      return {
        things: things.map((t) => {
          t.object.getWorldPosition(at);
          t.object.getWorldQuaternion(q);
          const last = t.state === "flying" ? t.steps[t.steps.length - 1] : undefined;
          return {
            key: `${t.by}:${t.shot.id}`,
            model: t.send.model.sha256,
            size: t.send.size,
            tints: t.tints,
            state: t.state,
            on: t.on,
            ref: t.ref,
            at: three(at),
            turn: [q.x, q.y, q.z, q.w] as [number, number, number, number],
            scale: t.object.scale.x,
            test: last ? { step: last.n, a: shotAt(t.shot, last.t0), b: shotAt(t.shot, last.t1), ...viaOf(t.shot, last.t0, last.t1) } : null,
            down: t.state === "falling" && !t.flooredAt,
          };
        }),
        trails: things.flatMap((t) => {
          if (t.streak?.mesh.visible) return [{ key: `${t.by}:${t.shot.id}`, color: "#ffb27a", width: t.streak.width, points: t.streak.points() }];
          const mesh = t.trail;
          if (!mesh || !mesh.visible) return [];
          // The streak is kept as two edges: its middle is between them, and how bright it is there is its colour's share.
          const position = mesh.geometry.getAttribute("position");
          const color = mesh.geometry.getAttribute("color");
          const base = mesh.userData.base as THREE.Color;
          const most = Math.max(base.r, base.g, base.b, 1e-6);
          const points: [number, number, number, number][] = [];
          for (let i = 0; i < position.count; i += 2) {
            points.push([(position.getX(i) + position.getX(i + 1)) / 2, (position.getY(i) + position.getY(i + 1)) / 2, (position.getZ(i) + position.getZ(i + 1)) / 2, Math.max(color.getX(i), color.getY(i), color.getZ(i)) / most]);
          }
          return [{ key: `${t.by}:${t.shot.id}`, color: `#${base.getHexString()}`, width: TRAIL_WIDTH, points }];
        }),
        own: {
          cross: cross.visible,
          mark: mark.visible,
          health: { value: own.value, full: own.full, growing: own.regenAt ? Math.min(1, (clock - own.regenAt) / HEALTH.regenSeconds) : 0, down: own.downUntil > 0, shown: own.shown },
          red: edge.visible ? edge.material.opacity : 0,
          glitch: glitch.visible,
          words,
        },
        clips,
      };
    },
    met(key, step, fraction, point, ref = "") {
      const thing = things.find((t) => `${t.by}:${t.shot.id}` === key);
      const tested = thing?.steps.find((s) => s.n === step);
      if (!thing || !tested || thing.state !== "flying" || thing.late || !point.every((x) => Number.isFinite(x))) return;
      const f = Number.isFinite(fraction) ? Math.min(1, Math.max(0, fraction)) : 0;
      thing.late = { t: tested.t0 + (tested.t1 - tested.t0) * f, point: new THREE.Vector3().fromArray(point), ref: String(ref).slice(0, 120) };
    },
    floored(key, y) {
      const thing = things.find((t) => `${t.by}:${t.shot.id}` === key);
      if (!thing || !Number.isFinite(y) || thing.flooredAt) return;
      thing.flooredAt = true;
      thing.floor = y;
    },
    info() {
      const count = (state: Thing["state"]) => things.filter((t) => t.state === state).length;
      return {
        flying: count("flying"),
        stuck: count("stuck"),
        falling: count("falling") + count("lying"),
        things: things.map((t) => ({ by: t.by, id: t.shot.id, state: t.state, on: t.on, onto: `${t.object.parent?.type ?? ""}:${t.object.parent?.name ?? ""}`, at: t.object.getWorldPosition(new THREE.Vector3()).toArray().map((n) => Math.round(n * 100) / 100) as [number, number, number], from: t.shot.from.map((n) => Math.round(n * 1000) / 1000) as [number, number, number] })),
        // What it has left of each thing it holds a count of, whether it is reloading (seconds left), by the kit's clock.
        loads: Object.fromEntries([...loads].map(([name, l]) => [name, { left: l.left, reloading: l.until ? Math.max(0, Math.round((l.until - clock) * 100) / 100) : 0 }])),
        // Where what they hold sends things from now, in the world: its muzzle on its model as drawn.
        muzzle: muzzleNow()?.toArray().map((n) => Math.round(n * 1000) / 1000) ?? null,
        sent,
        landed,
        taken,
        health: { value: own.value, full: own.full },
        words,
        script: scriptState,
        stoppedBecause,
        marked: mark.visible,
        bars: Object.fromEntries([...bars].map(([who, b]) => [who, { value: b.value, full: b.full }])),
        landings: landings.map((l) => ({ ...l })),
        supply: Object.fromEntries([...supplies].map(([name, c]) => [name, { ...c }])),
        bodies: [...bodies.values()].map((e) => ({ id: e.body.id, item: e.item.id, left: e.load ? e.load.left : null, reloading: !!e.load?.until })),
        hits: { ...hitsSeen },
        strikes: strikes ? { ...strikes.info } : null,
        lasers: [...lasersSeen].flatMap(([who, { seen, lands }]) => (seen ? [{ who, lands, at: seen.dot.position.toArray().map((x) => Math.round(x * 1000) / 1000) as [number, number, number], wide: seen.dot.scale.x * 2 }] : [])),
        lasersTake: { usual: Math.round(lookUsual() * 100) / 100, most: Math.round(Math.max(0, ...lasersTook) * 100) / 100, each: Math.round((lasersEach.reduce((a, b) => a + b, 0) / (lasersEach.length || 1)) * 100) / 100, longest: Math.round(Math.max(0, ...lasersEach) * 100) / 100 },
        heard: bulletHeard ? [...bulletHeard.said] : [],
      };
    },
    on(_event, fn) {
      landedFns.add(fn);
      return () => void landedFns.delete(fn);
    },
    supply(name, given, body) {
      const kept = body === undefined ? supplies : (bodySupplies.get(body) ?? bodySupplies.set(body, new Map()).get(body)!);
      if (!given) kept.delete(name);
      else {
        const most = Math.max(0, Math.floor(given.most));
        kept.set(name, { most, carried: Math.max(0, Math.min(most, Math.floor(given.carried))) });
      }
      paintWords();
    },
    strike(from, to) {
      const [a, b] = [new THREE.Vector3(...from), new THREE.Vector3(...to)];
      const met = firstOn(a, b);
      return met?.hit ? strikesNow().hit(met.hit, b.sub(a).normalize()) : null;
    },
    refill(name, n, body) {
      const stock = (body === undefined ? supplies : bodySupplies.get(body))?.get(name);
      if (!stock || !(n > 0)) return;
      stock.carried = Math.min(stock.most, stock.carried + Math.floor(n));
      paintWords();
    },
    get laserDotSeen() {
      return ownDotSeen();
    },
    clicked(what) {
      if (active()) bulletEars()?.clicks(what);
    },
    sentBy(pubkey) {
      return sentCount.get(pubkey) ?? 0;
    },
    seen: (seenItem) => readyBullets(seenItem),
    bodyHolds(body, holding) {
      bodiesShaped = null;
      o.lamps?.hold(body.id, holding ? body.held : null);
      if (!holding) return void bodies.delete(body.id);
      const r = holding.rounds[0];
      const e = { body, item: holding, load: r ? { left: r.count, until: 0, lastAt: -1e9, taking: 0 } : null };
      bodies.set(body.id, e);
      for (const s of holding.sends) void o.items.sent(holding, s.name);
      readyBullets(holding);
      bodyMoment(e, "held");
    },
    sendFor(id, { at, name }) {
      const e = bodies.get(id);
      if (!e || !active()) return false;
      const send = name ? e.item.sends.find((x) => x.name === name) : e.item.sends[0];
      if (!send) return false;
      const r = e.item.rounds.find((x) => x.of === send.name);
      const load = r ? e.load : null;
      if (r && load) {
        if (load.until) return false;
        if (load.left <= 0) {
          bodyMoment(e, "empty");
          bodyReload(e);
          return false;
        }
        if (r.every !== undefined && clock - load.lastAt < r.every) return false;
      }
      const stock = !r ? bodySupplies.get(id)?.get(send.name) : undefined;
      if (stock && stock.carried <= 0) {
        bodyMoment(e, "empty");
        return false;
      }
      // From the muzzle on what it holds, by the item's note: through the same words as any thing sent, so it flies as
      // every other does. Said to nobody: each page runs the world's bodies itself.
      const bullet = send.bullet;
      const muzzle = muzzleOn(e.item, e.body.held);
      const from = muzzle && bullet ? outOfBarrel(muzzle, e.body.held!, e.item, id) : (muzzle ?? bodyAt(e.body));
      const dir = bullet ? wayTo(from, at, liftFor(bullet, Math.max(0.1, from.distanceTo(at))), bullet.spread) : wayTo(from, at, send.lift ?? 0, send.spread ?? 0);
      const said = buildShot({ id: numberFor(send, load, r?.count ?? 0), name: send.name, from: from.toArray() as Shot["from"], velocity: dir.multiplyScalar(bullet?.speed ?? send.speed ?? 12).toArray() as Shot["velocity"], stick: send.stick ?? 3, ...(bullet ? { slows: bullet.slows } : {}) });
      const read = said ? parseShot(said, BULLET_LIMITS.speed) : null;
      if (!read) return false;
      void launch(id, e.item, read);
      countSent(id);
      bodyMoment(e, "use");
      if (stock) stock.carried -= 1;
      if (r && load) {
        load.left -= 1;
        load.lastAt = clock;
        bodyCountClip(e, load.left);
        if (load.left <= 0) bodyReload(e);
      }
      return true;
    },
    dispose() {
      box?.stop();
      for (const thing of [...things]) gone(thing);
      for (const b of bars.values()) b.sprite.removeFromParent();
      strikes?.dispose();
      playGone = true;
      lasersSeen.forEach(hideLaser);
      for (const seen of lasersSpare.splice(0)) seen.dispose();
      lasersSeen.clear();
      hud.removeFromParent();
    },
  };
}
