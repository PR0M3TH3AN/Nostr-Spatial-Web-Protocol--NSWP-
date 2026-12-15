/**
 * The Docent: the standard figure the kit draws for a person (docs/backlog/docent-as-the-player.md, phase 1;
 * docs/plans/docent-figure.md). The 3D artist's robot, made for the owner of this project (assets/docent/
 * PROVENANCE.md), in the person's look's colours, walked from where their head is.
 *
 *   const docent = createDocent(look);          // at once; its body arrives when the file has (`ready`)
 *   scene.add(docent.group);
 *   docent.head.position.copy(eyes);  docent.head.quaternion.copy(facing);
 *   docent.step(dt);                            // every frame: the body stands, walks and looks from the head
 *
 * One file for everyone, fetched once from where the world serves the kit's docentFiles (`docent/kit/`) and never from
 * anyone else. Each figure is a copy of it sharing its shapes and its pictures, with three materials of its own
 * (body, eye, chest), whose programs are shared. Its bones, lengths and materials are read from the file by name,
 * never by place, so a newer file from the artist drops in.
 *
 * As a `Figure` (figure.ts) it has a head, a torso and two hands: places the kit already hangs a person's name,
 * picture and what they hold on. The head is where their eyes are, facing -Z. A hand made visible is a hand being
 * tracked: the arm on that side reaches for it, at the Docent's own size, and a hand past reach is drawn at full
 * reach.
 */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { shareSkeletons } from "./skeletons.js";
import { accessoryInOneDraw, farDocentMaterial, oneFarMesh } from "./docent-far.js";
import { hypot, emojiOnly, generatedLook, type HandsClosed, type Look, type PlayerSize } from "@nswp/core";
import { docentPaint, paintedBody } from "./docent-paint.js";
import { limitArm, limitLeg, NECK, twoBone, Walker, WALK_STANDING, type ArmShape, type LegShape, type Torso, type TorsoSlice, type Vec } from "./docent-walk.js";
import type { Figure } from "./figure.js";
import { docentPixelsPerMetre } from "./docent-view.js";
import { heldTurn, mirroredGrip, type HowHeld, type HeldGrip } from "./held.js";
import { CHEST_DOTS, chestPicture, dotsTexture, EYE_DOTS, faceAtlas, ledPanel, personFace, type LedPanel } from "./docent-screens.js";

/**
 * How many Docents move fully at once, and how far off each level of detail starts, in metres: the nearest first.
 * Under `lod1` the finest; to `lod2` the middle one; beyond, or past the first `rigs`, the plainest, its limbs set
 * `farHz` times a second; beyond `glide`, it glides without stepping.
 *
 * Read afresh every frame, so a world may lower them while it runs, with no Docent made again: in a headset,
 * `DOCENT_LIMITS.rigs = 8`, say, where sixteen cost too much (measured on a laptop only, so far).
 */
export const DOCENT_LIMITS: { rigs: number; lod1: number; lod2: number; glide: number; farHz: number } = { rigs: 16, lod1: 4, lod2: 12, glide: 30, farHz: 5 };

/**
 * Which of its three meshes a Docent is drawn with, by how tall it is on the screen, in the screen's pixels (a
 * headset's: its eye buffer's). What it wears and does keeps to `DOCENT_LIMITS` by distance: its hat, its accessory,
 * its hands closing, how often its limbs are set. Only the mesh is chosen here, and never finer than its level.
 * From `finest` pixels tall the finest mesh, from `middle` the middle one, under that the plainest: a Docent across
 * the room is a hundred pixels tall, where the plainest mesh draws as the finest does (the Cathedral's stage,
 * 2026-12-14), and one up close keeps the middle mesh at least. A mesh changes only once its size is `hysteresis`
 * past the threshold, so a Docent standing at one, or a head swaying in a headset, doesn't flip between two.
 * `height` is the Docent's own standing height in metres. Read afresh each frame, as the limits are.
 */
export { docentPixelsPerMetre, watchDocentView } from "./docent-view.js";

export const DOCENT_MESH: { height: number; finest: number; middle: number; hysteresis: number } = { height: 1.75, finest: 600, middle: 160, hysteresis: 0.1 };

/** The mesh for a Docent this many pixels tall, given the mesh it was last drawn with (the size's own choice). */
export function docentMeshBySize(pixels: number, previous?: 0 | 1 | 2, m: { finest: number; middle: number; hysteresis: number } = DOCENT_MESH): 0 | 1 | 2 {
  if (!(pixels >= 0)) return previous ?? 0;
  const at = (k: 0 | 1 | 2) => (k === 0 ? m.finest : m.middle);
  if (previous === undefined) return pixels >= m.finest ? 0 : pixels >= m.middle ? 1 : 2;
  let k: 0 | 1 | 2 = previous;
  while (k > 0 && pixels >= at((k - 1) as 0 | 1) * (1 + m.hysteresis)) k = (k - 1) as 0 | 1 | 2;
  while (k < 2 && pixels < at(k) * (1 - m.hysteresis)) k = (k + 1) as 0 | 1 | 2;
  return k;
}


/** What an agent's chest says it is (the agents' `designation`): drawn on its chest screen. A person never has one. */
export interface DocentDesignation {
  emoji: string;
  title?: string;
}

export interface DocentOptions {
  /** Where the world serves the kit's Docent docentFiles. Left out, "/docent/kit/". */
  at?: string;
  /** For an agent a world draws: what its chest shows. Never for a person. */
  designation?: DocentDesignation | null;
  /** Their pass checked out, so the mark they wear is their identity key's. Never set on anyone's say-so. */
  proven?: boolean;
}

/** The artist's hand clips (`hand-<pose>-<side>`, each from open at 0 s to closed at 1 s; the fingers only). */
export type DocentHandPose = "relaxed" | "wrap" | "pinch" | "point" | "trigger" | "flat";
/** A hand at rest: the relaxed clip, half way. */
const DOCENT_HAND_REST = { pose: "relaxed" as DocentHandPose, amount: 0.5 };

/**
 * What a hand does for how closed it is said to be (`hands`, in tenths up to 0.9, so 0.9 is fully closed), and
 * whether it holds a thing whose first press is a trigger.
 */
export function docentHandPose(c: { trigger: number; squeeze: number }, holdsTrigger = false): { pose: DocentHandPose; amount: number } {
  const t = Math.min(1, Math.max(0, c.trigger / 0.9));
  const q = Math.min(1, Math.max(0, c.squeeze / 0.9));
  if (holdsTrigger) return { pose: "trigger", amount: t };
  if (q > 0 && t > 0) return { pose: "wrap", amount: q };
  if (q > 0) return { pose: "point", amount: q };
  if (t > 0) return { pose: "pinch", amount: t };
  return { ...DOCENT_HAND_REST };
}

/** How a Docent moves this frame: fully, its limbs set a few times a second, or gliding without a step. */
export type DocentMoves = "full" | "far" | "glide";

export interface DocentFigure extends Figure {
  /** The Docent's own copy of the model, once its file has arrived: what hides it while its wearer has a model of their own. */
  readonly model: THREE.Object3D;
  /** True once the body is drawn; false where the file couldn't be had, and the figure stays empty. */
  readonly ready: Promise<boolean>;
  /** Every material of its own, for fading it as someone comes close. */
  readonly materials: readonly THREE.Material[];
  /**
   * Where something worn on the head hangs, as a held thing hangs at a hand (docs/backlog/hats.md): on the file's
   * `headTop`, -Z forward and +Y up, so a hat's file sits on it as it is, the middle of its base at the origin.
   * What `wear` puts on goes here; the look's accessory is the file's own, beside it.
   */
  readonly headSocket: THREE.Object3D;
  /**
   * Put a hat on (protocol/17-items.md, "Worn things"), in place of the look's own accessory, or take it off with
   * null and the accessory is back. Its `idle` clip loops, unless `still` says they want no motion: then it stands
   * as its file has it. A far Docent (level 2) draws no hat, as it draws no accessory.
   */
  wear(hat: THREE.Object3D | null, o?: { clips?: readonly THREE.AnimationClip[]; idle?: string; still?: () => boolean }): void;
  /** The hat it wears, or null. */
  readonly worn: THREE.Object3D | null;
  readonly options: DocentOptions;
  /**
   * Stand, walk and look from where the head is now, `dt` seconds on. `level` is the level of detail to draw, 0 the
   * finest; `moves` how much of it to work out; `onScreen` how many pixels tall it is, which chooses its mesh where
   * given (`docentPlan`, `DOCENT_MESH`).
   */
  step(dt: number, level?: 0 | 1 | 2, moves?: DocentMoves, onScreen?: number): void;
  /**
   * What its eye shows: a picture already in dots (24 by 24: their profile picture, `loadPictureDots`), or null for
   * the face from the artist's set their mark chooses.
   */
  setFace(picture: HTMLCanvasElement | null): void;
  /**
   * Show a named face from the artist's set on its eye (the same atlas as the faces a mark chooses: "happy",
   * "surprised", "shouting" and the rest in docent-faces.json), over whatever it shows; null gives back what it showed
   * before (the picture, or the face its mark chooses). For figures a world makes, its performers and the people it
   * draws: the kit never calls it on a visitor's own Docent, and a visitor's own face (`/face`) stays theirs. A name
   * the atlas doesn't have shows the set's `idle`.
   */
  showFace(name: string | null): void;
  /**
   * Speak for `seconds`: the eye shows the set's speaking faces in turn (`DOCENT_SPEAKING`: its mouth shut, then
   * open), then settles back to what it showed. Each call starts the time again; 0 stops at once. For figures a world
   * makes (a character talking, `addTalk`'s `face`), as `showFace`; a named face shown while it speaks comes after.
   */
  speaking(seconds: number): void;
  /** Whether it is speaking now. */
  readonly isSpeaking: boolean;
  /**
   * A performer's body over the step, from a world's own reading of its music (nswp-sdk/music): each number eased in
   * over a few frames, laid on the bones' stepped pose every step so nothing piles up from one frame to the next, and
   * nothing at all at null. `sway`: the chest's roll, radians, + to its left, within ±0.25. `breath`: 0 to 1, the chest
   * lifting (up to 0.08 rad back; the upper chest instead, and the shoulders rising up to 0.1 rad each, where a file has
   * those bones: the kit's Docent has neither). `nod`: the neck forward, radians,
   * within ±0.3, over where it looks. `lean`: the spine forward, radians, within ±0.3, over the walker's own lean.
   * Not on a seated Docent, nor on one whose limbs aren't posed this step (far, or gliding).
   */
  perform(p: DocentPerform | null): void;
  /**
   * What its chest shows: their banner already in dots (36 by 24), their mark small in its corner; or null for their
   * mark, large.
   */
  setChest(banner: HTMLCanvasElement | null): void;
  /**
   * Draw it to a visitor's size (docs/plans/docent-figure.md, phase 2), or at its own with null: its legs from the
   * eye height, the rest as the whole body, its arms from the reach, each within the file's ranges (`docentFit`).
   * Its feet go `eye` below its head, on the floor its visitor stands on. With `ease`, it grows or shrinks to the
   * size at 2 cm a second at most (from the standard Docent, where it had none), never at a jump: a room's word.
   */
  setSize(size: PlayerSize | null, o?: { ease?: boolean }): void;
  /** The size it is drawn to, or null for its own. */
  readonly size: PlayerSize | null;
  /**
   * Close its hands as its visitor's are (the room word `hands`, docs/plans/docent-figure.md, phase 2, slice 3), or
   * open them at rest with null. Each hand takes the artist's clip for what it is doing, sampled at how far: holding
   * a thing whose first press is a trigger in that hand (`trigger`), `hand-trigger` at the trigger; the squeeze with
   * no trigger, `hand-point` at the squeeze; both, `hand-wrap` at the squeeze; the trigger alone, `hand-pinch` at the
   * trigger; neither, `hand-relaxed`. It closes toward that over a few frames, never at a jump.
   */
  setHands(hands: HandsClosed | null, o?: { trigger?: "left" | "right" | null }): void;
  /** What each hand is doing and how far, as it closes toward it: for tests. */
  readonly closing: Record<"left" | "right", { pose: DocentHandPose; amount: number }>;
  /**
   * Hold a thing in its palm (docs/backlog/how-things-are-held.md, the kit's turn, piece A), by how it is held
   * (`howHeld`), or put it down with null. The thing goes in the right palm by the main grip: where the palm goes on
   * it, the way the palm faces and the way the fingers run; a second grip is the left hand's. With `side` "left" (its
   * visitor said they hold things in their left hand, the room word `hand`) all of it is mirrored: the left palm by
   * the main grip mirrored, the right hand on the second. The hand closes round
   * it by the artist's clip for the grip (`trigger` for a grip with one), unless its visitor's said `hands` press
   * something else. At a desk the arm carries it as `carry` says, bent by the two-bone solve; with that hand
   * tracked it is where the hand grips: a thing `aimed` pointing along the visitor's ray (`DOCENT_RAY_IN_GRIP`),
   * anything else hanging upright from the palm. It stays its own size whatever size the Docent is drawn to.
   *
   * By level of detail: the nearest two hold it in the palm, the fingers closed round it and a second hand on its
   * grip; the far one (level 2) holds it in the palm, its limbs set a few times a second, with no finger pose and
   * the second hand left at its side; one gliding keeps it where its hand was last posed.
   */
  hold(thing: THREE.Object3D | null, how?: HowHeld | null, side?: "left" | "right"): void;
  /** What it holds, how (as said, not mirrored), and in which hand, or null. */
  readonly held: { thing: THREE.Object3D; how: HowHeld; side: "left" | "right" } | null;
  /**
   * The floor its visitor sits over, in the world, while their size says they are seated (docs/plans/docent-figure.md,
   * phase 2, slice 4): where its feet go and where the small seat under it stands. Null for its own: as low as its
   * shins put its feet.
   */
  setFloor(y: number | null): void;
  /**
   * The top of a world's seat its visitor sits on, in the world (docs/plans/seats.md, part 3), or null for none: while
   * their size says seated, its hips go onto that seat, at its height, and its own small seat (`seatUnder`) is not shown.
   */
  setSeat(top: number | null): void;
  /**
   * The small seat it sits on while seated with no seat of the world's under it (`seatUnder`): a plain low pedestal in
   * its look's glow colour, from the floor to its hips, gone when it stands. Shown or not, for tests and engines.
   */
  readonly seatUnder: THREE.Object3D;
  /** How that size is drawn (`docentFit`), or null: for tests. */
  readonly fit: DocentFit | null;
  /** What it shows now, for tests: a picture or the face its mark chooses; a banner or its mark; a hat, its look's accessory or nothing on its head. */
  readonly showing: { face: "picture" | "set" | "named"; chest: "banner" | "mark" | "designation"; head: "hat" | "accessory" | "none" };
  /** Steps taken: for tests. */
  readonly steps: number;
}

/** What a performer's body does over the step (`DocentFigure.perform`): radians, but `breath` 0 to 1. */
export interface DocentPerform {
  sway: number;
  breath: number;
  nod: number;
  lean: number;
}

/** The most of each, whatever a world asks: radians (`breath` is 0 to 1). */
export const DOCENT_PERFORM_MOST = { sway: 0.25, breath: 1, nod: 0.3, lean: 0.3 } as const;

const clampTo = (v: number, most: number) => Math.max(-most, Math.min(most, Number.isFinite(v) ? v : 0));

/** Where a person's eyes are above the floor they stand on, as worlds set it: the Docent's feet go this far below. */
export const DOCENT_STANDING_EYES = 1.6;

/** The set's faces a speaking Docent's eye shows in turn (its mouth shut, then open), and how long each stays, seconds. */
export const DOCENT_SPEAKING = { faces: ["smile", "curious"], flip: 0.16 } as const;
/** How fast a Docent grows or shrinks to a size its visitor said, in metres a second: never at a jump. */
const DOCENT_EASE = 0.02;
/** The neck takes this share of a turn; the head the rest. */
const DOCENT_NECK_SHARE = 0.3;
/** Standing still, the body turns to follow the head once it is turned this far from the front. */
const DOCENT_TURN_AT = (45 * Math.PI) / 180;
/**
 * The small seat a seated Docent sits on (`seatUnder`): its radius, and how far its top is below the hips, in metres
 * at the Docent's own size. Where its feet go from the hips: forward by this share of the thigh.
 */
export const DOCENT_SEAT = { radius: 0.17, belowHips: 0.06, feetForward: 0.9 };
/**
 * Where a thing carried `aimed` or `level` is held at a desk: the right palm this share of the shoulder's way out
 * from the middle, this share of the upper arm below the shoulders, and this far before the belly's front (model
 * units). Found by trying: the nearest the left palm comes to cupping the right hand (2 cm) with neither hand in the
 * body.
 */
const DOCENT_AIMED_AT = { out: 0.1, down: 0.4, before: 0.08 };
/** How far forward a hand a thing hangs from rests, as a share of the forearm (an empty one rests 0.3 forward). */
const DOCENT_HANG_FORWARD = 0.05;
/**
 * A thing hanging from a hand hangs nearly plumb, as by a handle: its hand turned this share of the way from down its
 * forearm to straight down, so it still swings a little with the arm as the Docent walks.
 */
const DOCENT_HANG_PLUMB = 0.7;
const DOCENT_DOWN = new THREE.Vector3(0, -1, 0);
/** A grip whose fingers run within this of down (the cosine: 30°) keeps a little of the forearm's swing. */
const DOCENT_HANG_DOWN = Math.cos(Math.PI / 6);
/** A half turn about the up: a held thing's front (-Z) the way the model faces (+Z). */
const DOCENT_TURNED_ROUND = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
/**
 * The way a held controller's target ray points in its right grip's space (WebXR's): a Quest's Touch controllers, by
 * iwer's own numbers for them, 45° from the grip's -Y (the way the fingers run) toward its -Z, and 7° toward its -X.
 * A thing aimed from a tracked right hand is turned so its front runs along it, where the visitor's own copy points.
 * In the right palm node's space (its -Z the grip's -Y, its -Y the grip's -X, its X the grip's Z).
 */
const DOCENT_RAY_IN_GRIP: [number, number, number] = [-0.1219, -0.7018, -0.7018];
const DOCENT_RAY_IN_PALM = new THREE.Vector3(DOCENT_RAY_IN_GRIP[2], DOCENT_RAY_IN_GRIP[0], DOCENT_RAY_IN_GRIP[1]).normalize();
/** A move this far in one step is a jump, not a walk: the legs start again where they land. */
const DOCENT_JUMP = 1.5;

const DOCENT_LIMBS = {
  legs: [
    { side: 1, up: "leftUpperLeg", low: "leftLowerLeg", end: "leftFoot" },
    { side: -1, up: "rightUpperLeg", low: "rightLowerLeg", end: "rightFoot" },
  ],
  arms: [
    { side: 1, up: "leftUpperArm", low: "leftLowerArm", end: "leftHand" },
    { side: -1, up: "rightUpperArm", low: "rightLowerArm", end: "rightHand" },
  ],
} as const;

/** The file, read once, and what is measured from it once. */
interface DocentFile {
  scene: THREE.Object3D;
  clips: THREE.AnimationClip[];
  legs: LegShape;
  arms: ArmShape;
  torso: Torso;
  /** Where the ankles are above the floor, the eyes above the floor and before the body's middle. */
  ankleY: number;
  eyes: number;
  eyeZ: number;
  /** How far each limb segment may be lengthened or shortened, as a factor of what it is (`extras.bitportal.limbs`). */
  ranges: DocentRanges;
}

/** Each segment's range, and the two bones a change to it moves (`<side>` for "left" or "right"). */
export interface DocentRange {
  kmin: number;
  kmax: number;
  moves: readonly string[];
}
export interface DocentRanges {
  upper_arm: DocentRange;
  forearm: DocentRange;
  thigh: DocentRange;
  shin: DocentRange;
}
/** The artist's ranges (bitportal-art PLAYER.md), for a file that doesn't say its own. */
const DOCENT_RANGES: DocentRanges = {
  upper_arm: { kmin: 0.8, kmax: 1.25, moves: ["<side>LowerArm", "<side>UpperArmSlide"] },
  forearm: { kmin: 0.8, kmax: 1.341, moves: ["<side>Hand", "<side>LowerArmSlide"] },
  thigh: { kmin: 0.78, kmax: 1.294, moves: ["<side>LowerLeg", "<side>UpperLegSlide"] },
  shin: { kmin: 0.78, kmax: 1.22, moves: ["<side>Foot", "<side>LowerLegSlide"] },
};
/** How far past its limbs' ranges the whole body is scaled, either way (the orchestrator, on the artist's advice). */
export const DOCENT_BODY_SCALE = [0.92, 1.075] as const;

/** The file's own ranges where it says them whole, else the artist's. */
function docentRanges(extras: unknown): DocentRanges {
  const limbs = (extras as { bitportal?: { limbs?: Record<string, unknown> } } | null | undefined)?.bitportal?.limbs;
  const one = (name: keyof DocentRanges): DocentRange => {
    const r = limbs?.[name] as { kmin?: unknown; kmax?: unknown; moves?: unknown } | undefined;
    const ok = r && typeof r.kmin === "number" && typeof r.kmax === "number" && r.kmin > 0 && r.kmin <= 1 && r.kmax >= 1 && r.kmax < 3 && Array.isArray(r.moves) && r.moves.length === 2 && r.moves.every((m) => typeof m === "string" && /^<side>[A-Za-z]+$/.test(m));
    return ok ? { kmin: r.kmin as number, kmax: r.kmax as number, moves: r.moves as string[] } : DOCENT_RANGES[name];
  };
  return { upper_arm: one("upper_arm"), forearm: one("forearm"), thigh: one("thigh"), shin: one("shin") };
}

/** How a Docent is drawn to a size: each segment's factor, and the whole body's. */
export interface DocentFit {
  legs: { thigh: number; shin: number };
  upperArm: number;
  forearm: number;
  body: number;
  /** The eye height and the reach it comes to, drawn: short of what was asked only past every range. */
  eye: number;
  reach: number;
}

/**
 * Fit the Docent to a size, by the artist's rule (docs/plans/docent-figure.md, phase 2): the legs from the eye, the
 * remainder as the whole body, then the arms from the reach. Two segments share a factor until one reaches the end
 * of its range, and the other carries on alone. Worked out from the file's own lengths and ranges, never constants.
 */
export function docentFit(file: Pick<DocentFile, "eyes" | "legs" | "arms" | "ranges">, size: Pick<PlayerSize, "eye" | "reach">): DocentFit {
  const fitWithin = (k: number, r: DocentRange) => Math.min(r.kmax, Math.max(r.kmin, k));
  /** Lengthen two segments by `want` metres between them: alike, then the one with range left alone. */
  const share = (want: number, a: number, ra: DocentRange, b: number, rb: DocentRange): [number, number] => {
    const k = 1 + want / (a + b);
    let ka = fitWithin(k, ra);
    let kb = fitWithin(k, rb);
    const left = want - (ka - 1) * a - (kb - 1) * b;
    if (Math.abs(left) > 1e-9) {
      if (ka === fitWithin(ka + left / a, ra)) kb = fitWithin(kb + left / b, rb);
      else ka = fitWithin(ka + left / a, ra);
    }
    return [ka, kb];
  };
  const eye = Number.isFinite(size.eye) && size.eye > 0 ? size.eye : file.eyes;
  // The hips stand at `WALK_STANDING` of the legs' reach, so the eye rises by that share of what the legs gain.
  const [thigh, shin] = share((eye - file.eyes) / WALK_STANDING, file.legs.thigh, file.ranges.thigh, file.legs.shin, file.ranges.shin);
  const legsEye = file.eyes + ((thigh - 1) * file.legs.thigh + (shin - 1) * file.legs.shin) * WALK_STANDING;
  const body = Math.min(DOCENT_BODY_SCALE[1], Math.max(DOCENT_BODY_SCALE[0], eye / legsEye));
  const built = file.arms.upper + file.arms.fore;
  const reach = Number.isFinite(size.reach) && size.reach > 0 ? size.reach : built * body;
  const [upperArm, forearm] = share(reach / body - built, file.arms.upper, file.ranges.upper_arm, file.arms.fore, file.ranges.forearm);
  return { legs: { thigh, shin }, upperArm, forearm, body, eye: legsEye * body, reach: (upperArm * file.arms.upper + forearm * file.arms.fore) * body };
}

let docentLoader: GLTFLoader | null = null;
const docentFiles = new Map<string, Promise<DocentFile | null>>();
const docentLoaded = new Map<string, DocentFile | null>();

const docentFolder = (at: string | undefined): string => {
  const a = at ?? "/docent/kit/";
  return a.endsWith("/") ? a : `${a}/`;
};

/**
 * The Docent's file from `at`, fetched once for every figure on the page and measured. Null where it couldn't be
 * had or isn't the Docent: then the kit's simple figure is drawn instead.
 */
export function docentFile(at?: string): Promise<DocentFile | null> {
  const base = docentFolder(at);
  let got = docentFiles.get(base);
  if (!got) {
    got = (docentLoader ??= new GLTFLoader())
      .loadAsync(`${base}docent.glb`)
      .then((gltf) => measureDocent(gltf.scene, gltf.animations, gltf.userData))
      .catch(() => null)
      .then((file) => {
        docentLoaded.set(base, file);
        return file;
      });
    docentFiles.set(base, got);
  }
  return got;
}

/** The file from `at` if it has already arrived (null if it couldn't be had), or undefined while it hasn't. */
export function docentFileNow(at?: string): DocentFile | null | undefined {
  return docentLoaded.get(docentFolder(at));
}

/** For tests: hand in a file as if it had been fetched from `at`. */
export function setDocentFile(scene: THREE.Object3D, clips: THREE.AnimationClip[], at?: string, extras?: unknown): DocentFile | null {
  const base = docentFolder(at);
  const file = measureDocent(scene, clips, extras);
  docentLoaded.set(base, file);
  docentFiles.set(base, Promise.resolve(file));
  return file;
}

/** For tests: forget every file. */
export function resetDocentFiles(): void {
  docentFiles.clear();
  docentLoaded.clear();
}

/**
 * The torso as an ellipse, from the skin the hips, spine and chest move: as wide as it is where it is widest, and as
 * deep in front, over the height where it is nearly that wide (the playground's D150: a guess from the shoulders
 * left the Docent's belly 6 cm outside it). Null where the body has no such skin.
 */
function docentTorso(model: THREE.Object3D): Torso | null {
  let mesh: THREE.SkinnedMesh | null = null;
  let most = 0;
  model.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (m.isSkinnedMesh && m.geometry.attributes.position!.count > most) {
      most = m.geometry.attributes.position!.count;
      mesh = m;
    }
  });
  const skinned = mesh as THREE.SkinnedMesh | null;
  if (!skinned) return null;
  const torsoBones = new Set(skinned.skeleton.bones.flatMap((b, i) => (/^(hips|spine|chest|upperChest)$/i.test(b.name) ? [i] : [])));
  const geo = skinned.geometry;
  const pos = geo.attributes.position!;
  const si = geo.attributes.skinIndex;
  const sw = geo.attributes.skinWeight;
  if (!torsoBones.size || !si || !sw) return null;
  const toModel = new THREE.Matrix4().copy(model.matrixWorld).invert().multiply(skinned.matrixWorld).multiply(skinned.bindMatrix);
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < pos.count; i++) {
    let best = -1;
    let w = 0;
    for (let k = 0; k < 4; k++)
      if (sw.getComponent(i, k) > w) {
        w = sw.getComponent(i, k);
        best = si.getComponent(i, k);
      }
    if (torsoBones.has(best)) pts.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(toModel));
  }
  if (pts.length < 20) return null;
  const halfX = Math.max(...pts.map((p) => Math.abs(p.x)));
  const ys = pts.filter((p) => Math.abs(p.x) >= halfX * 0.85).map((p) => p.y);
  const [lo, hi] = [Math.min(...ys), Math.max(...ys)];
  // Its front, at the wide height, the furthest few left out: a screen or a badge standing proud.
  const fronts = pts
    .filter((p) => p.y >= lo && p.y <= hi)
    .map((p) => p.z)
    .sort((a, b) => b - a);
  const halfZ = fronts[Math.min(fronts.length - 1, Math.floor(fronts.length * 0.02))]!;
  // The body's own shape, height by height, from the lowest skin the hips move up to the top of the widest band: the
  // widest band alone left the hips open, and a hand at a figure's side or behind its back sank into them.
  const bottom = Math.min(...pts.map((p) => p.y));
  const BANDS = 10;
  const near = (q: number[], f: number) => q.sort((a, b) => b - a)[Math.min(q.length - 1, Math.floor(q.length * f))]!;
  const slices: TorsoSlice[] = [];
  for (let i = 0; i <= BANDS; i++) {
    const y = bottom + ((hi - bottom) * i) / BANDS;
    const h = ((hi - bottom) / BANDS) * 0.75;
    const band = pts.filter((p) => Math.abs(p.y - y) <= h);
    if (band.length < 6) continue;
    slices.push({ y, halfX: near(band.map((p) => Math.abs(p.x)), 0.02), front: Math.max(0.02, near(band.map((p) => p.z), 0.02)), back: Math.max(0.02, near(band.map((p) => -p.z), 0.02)) });
  }
  return { halfX, minY: lo, maxY: hi, halfZ, ...(slices.length >= 2 ? { slices } : {}) };
}

/** The Docent's measurements, from its own bones. Null for a file without the bones a Docent has. */
function measureDocent(scene: THREE.Object3D, clips: THREE.AnimationClip[], extras?: unknown): DocentFile | null {
  const names: string[] = [...DOCENT_LIMBS.legs, ...DOCENT_LIMBS.arms].flatMap((l) => [l.up, l.low, l.end]);
  names.push("hips", "spine", "neck", "head");
  if (names.some((n) => !scene.getObjectByName(n))) return null;
  // Measured from the file as it came, every time: the hips are lowered below (the walker's stance), and the ankles
  // come down with them, so measuring the same file twice would lower them twice.
  const hipsBone = scene.getObjectByName("hips")!;
  if (typeof hipsBone.userData.nswpRestY === "number") hipsBone.position.y = hipsBone.userData.nswpRestY;
  else hipsBone.userData.nswpRestY = hipsBone.position.y;
  scene.updateMatrixWorld(true);
  const at = (name: string) => scene.worldToLocal(scene.getObjectByName(name)!.getWorldPosition(new THREE.Vector3()));
  const hipY = at("leftUpperLeg").y;
  const ankleY = at("leftFoot").y;
  const thigh = at("leftUpperLeg").distanceTo(at("leftLowerLeg"));
  const shin = at("leftLowerLeg").distanceTo(at("leftFoot"));
  const legs: LegShape = { thigh, shin, hipWidth: Math.abs(at("leftUpperLeg").x), lift: 0.08 };
  const arms: ArmShape = {
    upper: at("leftUpperArm").distanceTo(at("leftLowerArm")),
    fore: at("leftLowerArm").distanceTo(at("leftHand")),
    shoulderWidth: Math.abs(at("leftUpperArm").x),
    shoulderHeight: at("leftUpperArm").y - hipY,
  };
  // The walker stands with its knees a touch bent: the hips come down to meet it, so its feet land where its steps
  // put them. Done to the file once, so every copy stands so.
  const hips = scene.getObjectByName("hips")!;
  hips.position.y -= hipY - ((thigh + shin) * WALK_STANDING + ankleY);
  // How high its ankles stand above its soles, for reading where its feet are (`docentStance`).
  scene.userData.ankleY = ankleY;
  scene.updateMatrixWorld(true);
  const shoulder = at("leftUpperArm");
  const torso = docentTorso(scene) ?? {
    halfX: Math.abs(shoulder.x) * 0.72,
    minY: hipY - (hipY - ankleY) * 0.15,
    maxY: shoulder.y + 0.06,
    halfZ: Math.max(0.12, Math.abs(shoulder.x) * 0.62),
  };
  const eye = scene.getObjectByName("eye") ? at("eye") : at("head");
  return { scene, clips, legs, arms, torso, ankleY, eyes: eye.y, eyeZ: Math.max(0, eye.z), ranges: docentRanges(extras) };
}

/**
 * Which level of detail each Docent is drawn at and how much of it moves, given how far each is from the viewer, in
 * the same order: the nearest `rigs` within `lod2` move fully, the rest a few times a second, and the far ones glide.
 * Where the view is known (`watchDocentView`; or `perMetre`, `docentPixelsPerMetre`'s), `onScreen` says how many
 * pixels tall each is, for `step` to choose its mesh by (`DOCENT_MESH`).
 */
export function docentPlan(
  distances: readonly number[],
  limits: { rigs: number; lod1: number; lod2: number; glide: number } = DOCENT_LIMITS,
  perMetre: number = docentPixelsPerMetre(),
): { level: 0 | 1 | 2; moves: DocentMoves; onScreen?: number }[] {
  const order = distances.map((d, i) => [d, i] as const).sort((a, b) => a[0] - b[0]);
  const plan = new Array<{ level: 0 | 1 | 2; moves: DocentMoves; onScreen?: number }>(distances.length);
  const tall = (d: number) => (perMetre > 0 ? { onScreen: d > 0 ? (DOCENT_MESH.height * perMetre) / d : Infinity } : {});
  let full = 0;
  for (const [d, i] of order) {
    if (d < limits.lod2 && full < limits.rigs) {
      full++;
      plan[i] = { level: d < limits.lod1 ? 0 : 1, moves: "full", ...tall(d) };
    } else plan[i] = { level: 2, moves: d < limits.glide ? "far" : "glide", ...tall(d) };
  }
  return plan;
}

const docQ = new THREE.Quaternion();
const docP = new THREE.Vector3();
const docD = new THREE.Vector3();
const headEuler = new THREE.Euler();
const wrapTurn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const docVec = (v: Vec) => new THREE.Vector3(v.x, v.y, v.z);

const docS = new THREE.Vector3();
/**
 * Where an object is and which way it turns in the world, from matrices already worked out this frame: three's own
 * `getWorldPosition` works out every ancestor's again on each call, which was most of what posing a Docent cost.
 */
const docentPlaceOf = (o: THREE.Object3D, v = new THREE.Vector3()) => v.setFromMatrixPosition(o.matrixWorld);
const docentTurnOf = (o: THREE.Object3D, q = new THREE.Quaternion()) => (o.matrixWorld.decompose(docP, q, docS), q);

/**
 * Turns `bone` (resting unrotated) so its child lies toward `target`, in the world. Its parent's matrix is this
 * frame's: the model's were worked out as the step began, and each limb is aimed from its root down. Only the bone's
 * own matrix is worked out, before and after: the next bone down works out its own as it is aimed, the hand its own
 * and its fingers' as it is turned, and the renderer the rest once a frame. Working out everything under each bone
 * as it was aimed was most of what posing a Docent's arms cost: every finger, again for each bone down the arm.
 */
function aimBone(bone: THREE.Object3D, rest: THREE.Vector3, target: THREE.Vector3) {
  bone.updateWorldMatrix(false, false);
  docD.subVectors(target, docentPlaceOf(bone, new THREE.Vector3()));
  if (docD.lengthSq() < 1e-10) return;
  docD.normalize().applyQuaternion(docentTurnOf(bone.parent!, docQ).invert());
  bone.quaternion.setFromUnitVectors(rest, docD);
  bone.updateWorldMatrix(false, false);
}

/** A way in a held thing's own space (its front toward -z) in a Docent's (its front toward +z), as a unit. */
const heldWay = (way: readonly number[]) => new THREE.Vector3(-way[0]!, way[1]!, -way[2]!).normalize();

/** Whether a held thing hangs at the side: carried `side`, or `shoulder`, which the Docent can't draw yet. */
const hangsAtSide = (how: HowHeld) => how.carry === "side" || how.carry === "shoulder";

/**
 * Where a hand carrying a held thing at a desk puts its palm, and which way the palm faces and the fingers run, in
 * the model's own space and units. The right hand by the main grip, the thing upright and facing the way the body
 * does: `aimed` and `level` with the forearm level before the body, `front` before the chest (`side` and `shoulder`
 * hang at the side, from the arm as it swings). The left by the second grip, on the thing where the right hand has
 * put it.
 */
function carriedGrip(side: number, grip: HeldGrip, inPalm: { thing: THREE.Object3D; how: HowHeld; box: THREE.Box3; by: number }, shoulder: THREE.Vector3, b: Body, model: THREE.Object3D, scale: number, socket: THREE.Object3D): { at: THREE.Vector3; fingers: THREE.Vector3; palm: THREE.Vector3 } {
  if (side !== inPalm.by) {
    socket.updateWorldMatrix(true, true);
    const toModel = docentTurnOf(model, new THREE.Quaternion()).invert();
    const way = (wayIn: readonly number[]) => new THREE.Vector3(...(wayIn as [number, number, number])).transformDirection(inPalm.thing.matrixWorld).applyQuaternion(toModel);
    return { at: model.worldToLocal(inPalm.thing.localToWorld(new THREE.Vector3(...grip.at))), fingers: way(grip.fingers), palm: way(grip.palm) };
  }
  const fingers = heldWay(grip.fingers);
  const palm = heldWay(grip.palm);
  const { upper } = b.arms;
  if (inPalm.how.carry === "front") {
    const depth = (inPalm.box.max.z - inPalm.box.min.z) / scale;
    const place = new THREE.Vector3(0, shoulder.y - upper - 0.06, b.file.torso.halfZ + 0.04 + depth * 0.25);
    return { at: place.add(new THREE.Vector3(-grip.at[0], grip.at[1], -grip.at[2]).divideScalar(scale)), fingers, palm };
  }
  // Aimed or level: before the chest, a little right of its middle and a little under the shoulders, clear of the
  // round belly, where the other arm still reaches to cup the hand (the Docent's arms reach 0.5 m).
  return { at: new THREE.Vector3(shoulder.x * DOCENT_AIMED_AT.out, shoulder.y - upper * DOCENT_AIMED_AT.down, b.file.torso.halfZ + DOCENT_AIMED_AT.before), fingers, palm };
}

/** A place a figure hangs things on, drawing nothing itself. */
const DOCENT_UNSEEN = new THREE.MeshBasicMaterial({ visible: false });
const docentPlace = () => {
  const m = new THREE.Mesh(new THREE.BufferGeometry(), DOCENT_UNSEEN);
  m.userData.nswpNoHit = true;
  return m;
};

/** A Docent posed by its own bones: made once the file is here. */
interface Body {
  model: THREE.Object3D;
  file: DocentFile;
  limbs: { legs: Limb[]; arms: Limb[] };
  spine: THREE.Object3D;
  neck: THREE.Object3D;
  head: THREE.Object3D;
  lods: (THREE.Object3D | undefined)[];
  /** The look's accessory, the file's own node for it (none for `none`), shown but on a far Docent. */
  accessory: THREE.Object3D | null;
  /** Where the accessory is drawn in the body's one draw (`accessoryInOneDraw`): show it or not. Null where it is drawn on its own. */
  accessoryDrawn: ((shown: boolean) => void) | null;
  materials: THREE.Material[];
  /** Its eye's and its chest's screens, where the file has them. */
  eye: LedPanel | null;
  chest: LedPanel | null;
  /**
   * Its legs and arms as they are now, read from its own bones on every step: phase 2 lengthens a limb by moving
   * the next joint and its slide along it (bitportal-art PLAYER.md), and nothing here assumes they are as built.
   */
  legs: LegShape;
  arms: ArmShape;
  measure(): void;
  /** Draw it to a fit (`docentFit`), or as built with null: the slides and next joints set, the hips raised, the body scaled. */
  fit(fit: DocentFit | null): void;
  /** Turns a hand so its fingers run and its palm faces as asked, in the model's space. */
  turnHand(side: number, fingers: THREE.Vector3, palm: THREE.Vector3): void;
  /**
   * Where each hand's palm is from its wrist, by side, in the model's space as the hand rests: how far on along the
   * hand and how far out of the palm (the file's `leftPalm` and `rightPalm`). A tracked hand's grip goes there.
   */
  palms: Record<number, { along: number; out: number }>;
  /** Close a hand's fingers toward the artist's clip for `pose` at `amount` (0 open to 1 closed), by `k` of the way. */
  closeHand(side: number, pose: DocentHandPose, amount: number, k: number): void;
  /**
   * Each hand's palm node, by side: the file's `leftPalm` and `rightPalm` (-Y out of the palm, -Z the way the fingers
   * run), or one put where they would be where the file has none. A held thing hangs from the right one.
   */
  palmNodes: Record<number, THREE.Object3D>;
}
interface Limb {
  side: number;
  up: THREE.Object3D;
  low: THREE.Object3D;
  end: THREE.Object3D;
  upRest: THREE.Vector3;
  lowRest: THREE.Vector3;
}

function makeDocentBody(file: DocentFile, look: Look): Body {
  const model = cloneSkinned(file.scene);
  // Its skinned meshes (three levels of detail, each one mesh once its body, eye and chest are joined below) move with
  // the same bones: one skeleton for them all, so the bones are worked out and sent to the graphics card once a frame, not three times.
  shareSkeletons(model);
  model.name = "docent";
  model.userData.nswpNoHit = true;
  const bone = (name: string) => model.getObjectByName(name)!;
  // Every joint rests unrotated, so a bone's own axes are the model's: the way from one joint to the next, measured
  // where they are, is the way the bone points at rest, whatever lies between them (a limb's slides, PLAYER.md).
  model.updateMatrixWorld(true);
  const at = (name: string) => model.worldToLocal(docentPlaceOf(bone(name)));
  const limb = (l: (typeof DOCENT_LIMBS.legs)[number] | (typeof DOCENT_LIMBS.arms)[number]): Limb => ({
    side: l.side,
    up: bone(l.up),
    low: bone(l.low),
    end: bone(l.end),
    upRest: at(l.low).sub(at(l.up)).normalize(),
    lowRest: at(l.end).sub(at(l.low)).normalize(),
  });
  // Its own materials, by their names: the body in their paint, the eye and the chest its own to fade.
  const own = new Map<string, THREE.Material>();
  const paint = docentPaint(look);
  model.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.userData.nswpNoHit = true;
    if (Array.isArray(mesh.material)) return;
    const name = mesh.material.name;
    if (!own.has(name)) own.set(name, name === "body" ? paintedBody(mesh.material as THREE.MeshStandardMaterial, paint) : mesh.material.clone());
    mesh.material = own.get(name)!;
  });
  // The artist's hand clips, by side and pose: each finger bone's track, sampled at an amount (open 0 s, closed 1 s).
  const fingerTracks: Record<number, Partial<Record<DocentHandPose, { bone: THREE.Object3D; at: THREE.Interpolant; duration: number }[]>>> = { 1: {}, [-1]: {} };
  for (const [sideNum, side] of [[1, "left"], [-1, "right"]] as const) {
    for (const pose of ["relaxed", "wrap", "pinch", "point", "trigger", "flat"] as const) {
      const clip = file.clips.find((c) => c.name === `hand-${pose}-${side}`);
      if (!clip) continue;
      fingerTracks[sideNum]![pose] = clip.tracks.flatMap((t) => {
        const [name, path] = t.name.split(".");
        const b = name ? model.getObjectByName(name) : undefined;
        // Three's types leave out a track's own interpolant.
        return b && path === "quaternion" ? [{ bone: b, at: (t as unknown as { createInterpolant(): THREE.Interpolant }).createInterpolant(), duration: clip.duration }] : [];
      });
    }
  }
  const fingerWant = new THREE.Quaternion();
  const closeHand = (side: number, pose: DocentHandPose, amount: number, k: number) => {
    const tracks = fingerTracks[side]?.[pose] ?? fingerTracks[side]?.relaxed ?? [];
    for (const t of tracks) {
      fingerWant.fromArray(t.at.evaluate(t.duration * Math.min(1, Math.max(0, amount))) as unknown as number[]);
      if (k >= 1) t.bone.quaternion.copy(fingerWant);
      else t.bone.quaternion.slerp(fingerWant, k);
    }
  };
  // The hands at rest, a little curled.
  closeHand(1, DOCENT_HAND_REST.pose, DOCENT_HAND_REST.amount, 1);
  closeHand(-1, DOCENT_HAND_REST.pose, DOCENT_HAND_REST.amount, 1);
  const hands: Record<number, THREE.Object3D> = { 1: bone("leftHand"), [-1]: bone("rightHand") };
  // The palm from the wrist, as built (the playground's palm node: 6.35 cm on along the hand, 3 cm out of the palm).
  const palmOf = (side: number, name: string) => {
    const node = model.getObjectByName(name);
    if (!node) return { along: 0.0635, out: 0.03 };
    const off = at(name).sub(at(side === 1 ? "leftHand" : "rightHand"));
    return { along: off.x * side, out: -off.y };
  };
  const palms = { 1: palmOf(1, "leftPalm"), [-1]: palmOf(-1, "rightPalm") };
  const palmNodes: Record<number, THREE.Object3D> = {};
  for (const [side, name] of [[1, "leftPalm"], [-1, "rightPalm"]] as const) {
    let node = model.getObjectByName(name);
    if (!node) {
      node = new THREE.Group();
      node.name = name;
      node.position.set(side * palms[side].along, -palms[side].out, 0);
      node.rotation.y = (-side * Math.PI) / 2;
      hands[side]!.add(node);
    }
    palmNodes[side] = node;
  }
  const limbs = { legs: DOCENT_LIMBS.legs.map(limb), arms: DOCENT_LIMBS.arms.map(limb) };
  // The look's accessory: the file has each under `headTop`, painted from the body; one shows, the rest are hidden.
  let accessory: THREE.Object3D | null = null;
  model.traverse((o) => {
    // The nodes themselves: a node of two parts is loaded as a group of meshes named `accessory-hat_1` and so on.
    if (!/^accessory-[a-z]+$/.test(o.name)) return;
    o.visible = o.name === `accessory-${look.accessory}`;
    if (o.visible) accessory = o;
  });
  const legs: LegShape = { ...file.legs };
  const arms: ArmShape = { ...file.arms };
  // Where each joint a fit moves rests, as built: a segment is lengthened by moving its next joint and its slide
  // along it, both to their rest translation times its factor, and a slide is never turned (PLAYER.md).
  const hipsBone = bone("hips");
  const hipsRest = hipsBone.position.y;
  const rests = new Map<THREE.Object3D, THREE.Vector3>();
  const moved = (r: DocentRange) => ["left", "right"].flatMap((side) => r.moves.map((m) => model.getObjectByName(m.replace("<side>", side))).filter((o): o is THREE.Object3D => !!o));
  for (const r of Object.values(file.ranges)) for (const o of moved(r)) rests.set(o, o.position.clone());
  // Its eye, a face in its ring that glows the look's light; its chest, 36 by 24 dots.
  const eye = own.get("eye") ? ledPanel(own.get("eye") as THREE.MeshStandardMaterial, EYE_DOTS, 0.75, new THREE.Color(look.light)) : null;
  const chest = own.get("screen") ? ledPanel(own.get("screen") as THREE.MeshStandardMaterial, CHEST_DOTS) : null;
  // At every level of detail, its body, eye and chest in one draw: one mesh, one material painting each as its own
  // does (the far level first, 2026-12-10; the near two since Worlds' count of the Cathedral's stage, 2026-12-11, where
  // a near Docent was three draws). The eye's and the chest's own materials stay, holding their pictures' uniforms,
  // which the one material reads.
  let far: THREE.MeshPhysicalMaterial | null = null;
  let accessoryDrawn: ((shown: boolean) => void) | null = null;
  if (eye && chest && own.get("body") instanceof THREE.MeshPhysicalMaterial) {
    far = farDocentMaterial(own.get("body") as THREE.MeshPhysicalMaterial, own.get("eye") as THREE.MeshStandardMaterial, own.get("screen") as THREE.MeshStandardMaterial);
    const joined: THREE.SkinnedMesh[] = [];
    for (const name of ["LOD0", "LOD1", "LOD2"]) {
      const level = model.getObjectByName(name);
      const one = far && level ? oneFarMesh(level, far) : null;
      if (one) joined.push(one);
    }
    if (far && !joined.length) {
      far.dispose();
      far = null;
    }
    // And its accessory in the same draw, at each of its levels (`accessoryInOneDraw`).
    const one = accessory && joined.length === 3 ? accessoryInOneDraw(joined, accessory) : null;
    if (one) {
      accessory = one.node;
      accessoryDrawn = one.show;
      one.show(one.node.visible);
    }
  }
  return {
    model,
    file,
    limbs,
    legs,
    arms,
    fit(f) {
      const set = (r: DocentRange, k: number) => {
        for (const o of moved(r)) o.position.copy(rests.get(o)!).multiplyScalar(k);
      };
      set(file.ranges.thigh, f?.legs.thigh ?? 1);
      set(file.ranges.shin, f?.legs.shin ?? 1);
      set(file.ranges.upper_arm, f?.upperArm ?? 1);
      set(file.ranges.forearm, f?.forearm ?? 1);
      // The hips stand as high over the longer legs as they did over the built ones.
      hipsBone.position.y = hipsRest + (f ? ((f.legs.thigh - 1) * file.legs.thigh + (f.legs.shin - 1) * file.legs.shin) * WALK_STANDING : 0);
      model.scale.setScalar(f?.body ?? 1);
      model.updateMatrixWorld(true);
    },
    // A segment's length is how far its next joint sits along it: the translation phase 2 sets.
    measure() {
      legs.thigh = limbs.legs[0]!.low.position.length();
      legs.shin = limbs.legs[0]!.end.position.length();
      arms.upper = limbs.arms[0]!.low.position.length();
      arms.fore = limbs.arms[0]!.end.position.length();
    },
    spine: bone("spine"),
    neck: bone("neck"),
    head: bone("head"),
    lods: ["LOD0", "LOD1", "LOD2"].map((n) => model.getObjectByName(n)),
    palms,
    palmNodes,
    closeHand,
    accessory,
    accessoryDrawn,
    materials: [...own.values(), ...(far ? [far] : [])],
    eye,
    chest,
    // At rest a left hand's fingers run along +x and a right hand's along -x, the palms down.
    turnHand(side, fingers, palm) {
      const f = fingers.clone().normalize();
      const p = palm.clone().sub(f.clone().multiplyScalar(palm.dot(f)));
      if (p.lengthSq() < 1e-9) return;
      p.normalize();
      const restX = new THREE.Vector3(side, 0, 0);
      const rest = new THREE.Matrix4().makeBasis(restX, new THREE.Vector3(0, -1, 0), restX.clone().cross(new THREE.Vector3(0, -1, 0)));
      const want = new THREE.Matrix4().makeBasis(f, p, f.clone().cross(p));
      const inModel = new THREE.Quaternion().setFromRotationMatrix(want.multiply(rest.transpose()));
      const h = hands[side]!;
      const world = docentTurnOf(model).multiply(inModel);
      h.quaternion.copy(docentTurnOf(h.parent!).invert().multiply(world));
      h.updateWorldMatrix(false, false);
    },
  };
}

/**
 * The Docent for a look (or a key or seed to generate one from). It is made at once; its body is drawn when the
 * file has arrived (`ready`). Moved by its head and hands, as a `Figure` is, and `step` each frame.
 */
export function createDocent(look: Look | string, options: DocentOptions = {}): DocentFigure {
  const wearing = typeof look === "string" ? generatedLook(look) : look;
  const group = new THREE.Group();
  const head = new THREE.Group();
  const torso = docentPlace();
  const hands: [THREE.Mesh, THREE.Mesh] = [docentPlace(), docentPlace()];
  hands.forEach((h) => (h.visible = false));
  const holder = new THREE.Group();
  holder.userData.nswpNoHit = true;
  const headSocket = new THREE.Group();
  headSocket.name = "head-socket";
  group.add(head, torso, ...hands, holder);
  let body: Body | null = null;
  let walker: Walker | null = null;
  let heading = 0;
  let turning = false;
  let wait = 0;
  /** Posed once at least: until then it stands in the file's bind pose, arms out, so the first step always poses it. */
  let posed = false;
  /** Where the walker last walked the body to. */
  const walkedAt = new THREE.Vector3();
  let disposed = false;
  const materials: THREE.Material[] = [];
  /** The size it is drawn to and how; and its legs and arms in the world's metres, which its walker steps with. */
  let sized: PlayerSize | null = null;
  /** The floor its visitor sits over, where known (`setFloor`). */
  let floorSaid: number | null = null;
  /** The top of the world's seat it sits on, where it is on one (`setSeat`). */
  let seatSaid: number | null = null;
  // The small seat it sits on while seated (`seatUnder`): a plain pedestal in its look's glow, a unit tall, scaled to fit.
  const seatUnder = new THREE.Mesh(new THREE.CylinderGeometry(DOCENT_SEAT.radius, DOCENT_SEAT.radius * 1.15, 1, 24), new THREE.MeshStandardMaterial({ color: new THREE.Color(wearing.light), emissive: new THREE.Color(wearing.light), emissiveIntensity: 0.25, roughness: 0.6 }));
  seatUnder.name = "seat-under";
  seatUnder.userData.nswpNoHit = true;
  seatUnder.visible = false;
  group.add(seatUnder);
  /** How closed its visitor's hands are, as said, and which hand holds a thing with a trigger. */
  let handsSaid: HandsClosed | null = null;
  let triggerIn: "left" | "right" | null = null;
  const closing: Record<"left" | "right", { pose: DocentHandPose; amount: number }> = { left: { ...DOCENT_HAND_REST }, right: { ...DOCENT_HAND_REST } };
  /**
   * What it holds (`hold`): the thing in a socket on its right palm, turned so its main grip's palm and fingers are
   * the palm node's (`turn`), or for a thing aimed from a tracked hand turned on along the palm to where the visitor's
   * ray points (`aimTurn`), and moved so the grip's point (`at`, in metres) is on the palm. Its box in its own space,
   * for keeping it clear of the leg.
   */
  let inPalm: { thing: THREE.Object3D; how: HowHeld; said: HowHeld; by: -1 | 1; box: THREE.Box3; at: THREE.Vector3; turn: THREE.Quaternion; aimTurn: THREE.Quaternion } | null = null;
  /** The tracked hand of a side (-1 the right, 1 the left): the figure's own hands are [left, right]. */
  const trackedOf = (side: number) => hands[side === 1 ? 0 : 1];
  /** The socket turned by `q` in the palm node's space, the grip's point on the palm, the thing its own size. */
  const socketBy = (turnedBy: THREE.Quaternion) => {
    if (!inPalm) return;
    heldSocket.quaternion.copy(turnedBy);
    heldSocket.position.copy(inPalm.at).applyQuaternion(turnedBy).negate().divideScalar(scale);
    heldSocket.scale.setScalar(1 / scale);
  };
  const heldSocket = new THREE.Group();
  heldSocket.name = "held-socket";
  heldSocket.userData.nswpNoHit = true;
  let fitted: DocentFit | null = null;
  let scale = 1;
  /** The size it is growing or shrinking to, eased, or null. */
  let easingTo: PlayerSize | null = null;
  const refit = () => {
    fitted = sized && body ? docentFit(body.file, sized) : null;
    scale = fitted?.body ?? 1;
    body?.fit(fitted);
  };
  const worldLegs: LegShape = { thigh: 0, shin: 0, hipWidth: 0, lift: 0 };
  const worldArms: ArmShape = { upper: 0, fore: 0, shoulderWidth: 0, shoulderHeight: 0 };
  const toWorld = (b: Body) => {
    worldLegs.thigh = b.legs.thigh * scale;
    worldLegs.shin = b.legs.shin * scale;
    worldLegs.hipWidth = b.legs.hipWidth * scale;
    worldLegs.lift = b.legs.lift * scale;
    worldArms.upper = b.arms.upper * scale;
    worldArms.fore = b.arms.fore * scale;
    worldArms.shoulderWidth = b.arms.shoulderWidth * scale;
    worldArms.shoulderHeight = b.arms.shoulderHeight * scale;
  };
  /** The hat it wears, what moves it, and the level it was last drawn at. */
  let hat: THREE.Object3D | null = null;
  let hatMoves: THREE.AnimationMixer | null = null;
  let hatStill: () => boolean = () => false;
  let drawnAt: 0 | 1 | 2 = 0;
  /** The mesh its size on the screen last chose (`docentMeshBySize`), for the next frame's hysteresis. */
  let sizedMesh: 0 | 1 | 2 | undefined;
  /** A hat in place of the accessory; neither on a far Docent. */
  const showWorn = (level: 0 | 1 | 2) => {
    if (body?.accessory) {
      body.accessory.visible = level < 2 && !hat;
      body.accessoryDrawn?.(body.accessory.visible);
    }
    if (hat) hat.visible = level < 2;
  };
  // What its screens show: pictures in dots, or null for its own (the face its mark chooses; its mark).
  let faceWanted: HTMLCanvasElement | null = null;
  /** A named face from the set a world shows over the rest (`showFace`), or null. */
  let faceNamed: string | null = null;
  /** Speaking (`speaking`): how long is left, how long it has spoken, and the named face to give back after. */
  let speakingLeft = 0;
  let spokenFor = 0;
  let faceAfter: string | null = null;
  let bannerWanted: HTMLCanvasElement | null = null;
  /** An agent's designation, from the world that draws it: one emoji, or "" for a person. */
  const designated = emojiOnly(options.designation?.emoji ?? "")?.[0] ?? "";
  const shown: { face: THREE.Texture | null; chest: THREE.Texture | null } = { face: null, chest: null };
  const swap = (which: "face" | "chest", next: THREE.Texture | null) => {
    shown[which]?.dispose();
    shown[which] = next;
  };
  const showFace = () => {
    const b = body;
    if (!b?.eye) return;
    if (faceNamed) {
      const named = faceNamed;
      swap("face", null);
      void faceAtlas(docentFolder(options.at)).then((atlas) => {
        if (!atlas || body !== b || faceNamed !== named || disposed) return;
        b.eye!.tile(atlas.texture, atlas.columns, atlas.first[named] ?? atlas.first.idle ?? 0);
      });
      return;
    }
    if (faceWanted) {
      const t = dotsTexture(faceWanted);
      swap("face", t);
      return b.eye.picture(t);
    }
    swap("face", null);
    void faceAtlas(docentFolder(options.at)).then((atlas) => {
      if (!atlas || body !== b || faceWanted || faceNamed || disposed) return;
      b.eye!.tile(atlas.texture, atlas.columns, atlas.first[personFace(wearing.mark)] ?? atlas.first.idle ?? 0);
    });
  };
  const showChest = () => {
    const b = body;
    if (!b?.chest || typeof document === "undefined") return;
    // An agent's chest is its designation, and never a banner or a mark: a person's never has one.
    const t = dotsTexture(chestPicture(wearing.mark, wearing.light, bannerWanted, designated));
    swap("chest", t);
    b.chest.picture(t);
  };

  const dress = (file: DocentFile | null): boolean => {
    if (!file || disposed) return false;
    body = makeDocentBody(file, wearing);
    (body.model.getObjectByName("headTop") ?? body.head).add(headSocket);
    body.palmNodes[inPalm?.by ?? -1]!.add(heldSocket);
    showWorn(drawnAt);
    if (sized) refit();
    holder.add(body.model);
    materials.push(...body.materials);
    figure.metal = body.materials.find((m) => m.name === "body") ?? body.materials[0]!;
    showFace();
    showChest();
    return true;
  };
  const now = docentFileNow(options.at);
  const ready = now !== undefined ? Promise.resolve(now !== null) : docentFile(options.at).then(dress);

  // A point the walker gives, in the world's metres, in the model's own space: turned to its heading, and divided by
  // the body's scale, since the model's joints are in its own units.
  const local = (v: Vec, at: THREE.Vector3, rise: number) => docVec(v).sub(at).setY(v.y - rise).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -heading).divideScalar(scale);

  /** What a world asks of its body over the step (`perform`), and where it is now, eased toward it. */
  let performWant: DocentPerform | null = null;
  const performNow: DocentPerform = { sway: 0, breath: 0, nod: 0, lean: 0 };
  /** The bones `perform` lays its sway and breath on, and each one's own rest, found once a body is here. */
  let performBones: { body: Body; bones: { bone: THREE.Object3D; rest: THREE.Quaternion; name: string }[] } | null = null;
  const performOn = (b: Body, dt: number, seated: boolean) => {
    const want = performWant && !seated ? performWant : { sway: 0, breath: 0, nod: 0, lean: 0 };
    const k = 1 - Math.exp(-Math.max(0, dt) / 0.08);
    // Eased toward what is asked, and landing on it exactly: at null, back to the stepped pose itself.
    for (const key of ["sway", "breath", "nod", "lean"] as const) {
      performNow[key] += (want[key] - performNow[key]) * k;
      if (Math.abs(want[key] - performNow[key]) < 1e-4) performNow[key] = want[key];
    }
    if (!performBones || performBones.body !== b) {
      const bones = ["chest", "upperChest", "leftShoulder", "rightShoulder"].flatMap((name) => {
        const bone = b.model.getObjectByName(name);
        return bone ? [{ bone, rest: bone.quaternion.clone(), name }] : [];
      });
      performBones = { body: b, bones };
    }
    // The chest, upper chest and shoulders are not posed by the step: each is set from its own rest every step, with
    // what is asked laid on it, so ten steps leave the pose one does.
    const turn = new THREE.Quaternion();
    const upper = performBones.bones.some((x) => x.name === "upperChest");
    for (const { bone, rest, name } of performBones.bones) {
      const e =
        name === "chest"
          ? new THREE.Euler(upper ? 0 : -0.08 * performNow.breath, 0, performNow.sway)
          : name === "upperChest"
            ? new THREE.Euler(-0.08 * performNow.breath, 0, 0)
            : new THREE.Euler(0, 0, (name === "leftShoulder" ? 1 : -1) * 0.1 * performNow.breath);
      bone.quaternion.copy(rest).multiply(turn.setFromEuler(e));
    }
    // The neck and the spine the step has just set: what is asked goes over them.
    b.neck.rotation.x += performNow.nod;
    b.spine.rotation.x += performNow.lean;
  };

  const stopSpeaking = () => {
    speakingLeft = 0;
    faceNamed = faceAfter;
    faceAfter = null;
    showFace();
  };
  const step = (dt: number, level: 0 | 1 | 2 = 0, moves: DocentMoves = "full", onScreen?: number) => {
    if (speakingLeft > 0) {
      speakingLeft -= dt;
      spokenFor += dt;
      if (speakingLeft <= 0) stopSpeaking();
      else {
        const face = DOCENT_SPEAKING.faces[Math.floor(spokenFor / DOCENT_SPEAKING.flip) % DOCENT_SPEAKING.faces.length]!;
        if (face !== faceNamed) {
          faceNamed = face;
          showFace();
        }
      }
    }
    const b = body;
    if (!b) return;
    const { file, model } = b;
    // The mesh by its size on the screen, never finer than its level; what it wears and does keeps to the level.
    if (onScreen !== undefined) sizedMesh = docentMeshBySize(onScreen, sizedMesh);
    const mesh = onScreen === undefined ? level : (Math.max(level, sizedMesh!) as 0 | 1 | 2);
    b.lods.forEach((l, i) => l && (l.visible = i === mesh));
    drawnAt = level;
    showWorn(level);
    if (hatMoves && level < 2 && !hatStill()) hatMoves.update(dt);
    // Toward the size its visitor said, a little each frame.
    if (easingTo && sized) {
      const by = DOCENT_EASE * dt;
      const toward = (from: number, to: number) => from + Math.max(-by, Math.min(by, to - from));
      sized = { eye: toward(sized.eye, easingTo.eye), reach: toward(sized.reach, easingTo.reach), sitting: easingTo.sitting };
      if (sized.eye === easingTo.eye && sized.reach === easingTo.reach) easingTo = null;
      refit();
    }
    b.measure();
    toWorld(b);
    // Which way the head faces, and so which way the body does: a person turns their body to follow their head
    // once it is turned well round, and walks the way they look.
    headEuler.setFromQuaternion(head.quaternion, "YXZ");
    const want = headEuler.y + Math.PI;
    const turned = wrapTurn(want - heading);
    const moving = (walker?.speed ?? 0) > 0.3;
    if (!walker) heading = want;
    else if (moving) heading += turned * (1 - Math.exp(-dt * 6));
    else {
      if (Math.abs(turned) > DOCENT_TURN_AT) turning = true;
      if (turning) heading += turned * (1 - Math.exp(-dt * 5));
      if (Math.abs(turned) < 0.08) turning = false;
    }
    heading = wrapTurn(heading);
    // Where it stands: under its eyes, its feet on the floor they stand on.
    // A visitor drawn to their size stands their own eye height below their head: the floor they stand on.
    const eyes = sized ? sized.eye : DOCENT_STANDING_EYES;
    const at = new THREE.Vector3(head.position.x - Math.sin(heading) * file.eyeZ * scale, head.position.y - eyes, head.position.z - Math.cos(heading) * file.eyeZ * scale);
    if (!walker || hypot(at.x - walkedAt.x, at.z - walkedAt.z) > DOCENT_JUMP) {
      walker = new Walker({ x: at.x, z: at.z }, heading, worldLegs);
      walkedAt.copy(at);
    }
    // Never left in the bind pose: a Docent first seen far off, or past the cap, is posed fully once, then rests.
    if (!posed) moves = "full";
    if (moves === "glide") {
      model.position.copy(at);
      model.rotation.set(0, heading, 0);
      return;
    }
    if (moves === "far") {
      wait += dt;
      if (wait < 1 / DOCENT_LIMITS.farHz) {
        model.position.set(at.x, model.position.y, at.z);
        model.rotation.set(0, heading, 0);
        return;
      }
      dt = wait;
    }
    wait = 0;
    posed = true;
    const pose = walker.follow({ x: at.x, z: at.z }, heading, dt);
    walkedAt.copy(at);
    // Seated (their size says so): the body as it stands, its eye at their head, and its legs folded down onto the
    // floor they sit over, on the small seat under it. Never bobbing, never leaning, never on nothing.
    const seated = sized?.sitting === true;
    // The body bobs with its hips; the joints are given from its own floor.
    const rise = seated ? 0 : pose.pelvis.y - walker.standing;
    model.position.set(at.x, at.y + rise, at.z);
    model.rotation.set(0, heading, 0);
    b.spine.rotation.x = seated ? 0 : pose.lean;
    model.updateWorldMatrix(true, true);
    const ground = new THREE.Vector3(at.x, 0, at.z);
    const lift = new THREE.Vector3(0, file.ankleY, 0);
    const jointAt = (o: THREE.Object3D) => model.worldToLocal(docentPlaceOf(o));

    seatUnder.visible = seated && seatSaid === null;
    if (seated) {
      let hipsWorld = docentPlaceOf(b.limbs.legs[0]!.up).add(docentPlaceOf(b.limbs.legs[1]!.up)).multiplyScalar(0.5);
      // On a world's seat: the body comes down (or up) so its hips are on the seat's top, whatever height its visitor's
      // head is at (in a headset they may be standing in their own room).
      if (seatSaid !== null) {
        model.position.y += seatSaid - (hipsWorld.y - DOCENT_SEAT.belowHips * scale);
        model.updateWorldMatrix(true, true);
        hipsWorld = docentPlaceOf(b.limbs.legs[0]!.up).add(docentPlaceOf(b.limbs.legs[1]!.up)).multiplyScalar(0.5);
      }
      // The floor: as said, else as low as its shins put its feet; never above its own seat.
      const seatTop = hipsWorld.y - DOCENT_SEAT.belowHips * scale;
      const natural = seatTop - (b.legs.shin + file.ankleY) * scale;
      const floor = Math.min(seatTop - 0.05 * scale, floorSaid ?? natural);
      // In the model's own space as it now is: brought down (or up) onto its seat, so not where it would stand.
      const floorLocal = model.worldToLocal(new THREE.Vector3(hipsWorld.x, floor, hipsWorld.z)).y;
      b.limbs.legs.forEach((m) => {
        const hip = jointAt(m.up);
        // The foot on the floor ahead of its hip, the knee bent up and forward.
        const foot = new THREE.Vector3(hip.x, Math.min(hip.y - 0.05, floorLocal + file.ankleY), hip.z + b.legs.thigh * DOCENT_SEAT.feetForward);
        const solved = twoBone(hip, foot, b.legs.thigh, b.legs.shin, { x: 0, y: 1, z: 1 });
        aimBone(m.up, m.upRest, model.localToWorld(docVec(solved.mid)));
        aimBone(m.low, m.lowRest, model.localToWorld(docVec(solved.end)));
        m.end.quaternion.copy(docentTurnOf(m.low, docQ).invert()).multiply(docentTurnOf(model));
      });
      // The seat under it, from the floor to just below its hips.
      const tall = Math.max(0.05, seatTop - floor);
      seatUnder.scale.set(scale, tall, scale);
      seatUnder.position.copy(group.worldToLocal(new THREE.Vector3(hipsWorld.x, floor + tall / 2, hipsWorld.z)));
      seatUnder.rotation.set(0, heading, 0);
    } else pose.legs.forEach((l, i) => {
      // The walker's legs are its right then its left.
      const m = b.limbs.legs.find((x) => x.side === (i === 0 ? -1 : 1))!;
      const knee = local(l.knee, ground, rise).add(lift);
      const foot = local(l.foot, ground, rise).add(lift);
      limitLeg(m.side, jointAt(m.up), knee, foot, b.legs.thigh, b.legs.shin);
      aimBone(m.up, m.upRest, model.localToWorld(knee.clone()));
      aimBone(m.low, m.lowRest, model.localToWorld(foot.clone()));
      // The foot stays level with the body.
      m.end.quaternion.copy(docentTurnOf(m.low, docQ).invert()).multiply(docentTurnOf(model));
    });
    const swung = walker.arms(worldArms);
    // What it holds stays its own size, its grip on the right palm: aimed along the visitor's ray where their hand
    // is tracked.
    if (inPalm) socketBy(trackedOf(inPalm.by).visible && inPalm.how.carry === "aimed" ? inPalm.aimTurn : inPalm.turn);
    // The holding arm first (the walker gives the right first): what it holds is then where the other hand's grip is.
    const by = inPalm?.by ?? -1;
    (by === -1 ? [0, 1] : [1, 0]).forEach((i) => {
      const a = swung[i]!;
      const m = b.limbs.arms.find((x) => x.side === (i === 0 ? -1 : 1))!;
      // A tracked hand, the figure's own [left, right]: the arm reaches for it.
      const tracked = hands[m.side === 1 ? 0 : 1];
      const shoulder = jointAt(m.up);
      let elbow: THREE.Vector3;
      let hand: THREE.Vector3;
      /** Where a tracked hand grips, turned as it is: its fingers and its palm, in the model's space. */
      let gripped: { fingers: THREE.Vector3; palm: THREE.Vector3 } | null = null;
      /** Where a hanging thing's palm faces: the hand then runs on down the forearm, as at rest. */
      let hangsPalm: THREE.Vector3 | null = null;
      let hangsFingers: THREE.Vector3 | null = null;
      // A held thing carried at a desk: the holding hand by its main grip; the other by the second, only while the
      // holding hand isn't tracked either, and not on a far Docent.
      const grip = inPalm ? (inPalm.how.grips[m.side === by ? 0 : 1] ?? null) : null;
      const carrying = grip && inPalm && !tracked.visible && (m.side === by || (!trackedOf(by).visible && level < 2)) ? { grip, inPalm } : null;
      if (carrying && !(m.side === by && hangsAtSide(carrying.inPalm.how))) {
        // Where the palm goes, and which way it faces and the fingers run, in the model's space (its own units).
        const palmTo = carriedGrip(m.side, carrying.grip, carrying.inPalm, shoulder, b, model, scale, heldSocket);
        const reach = b.palms[m.side]!;
        const to = palmTo.at.clone().addScaledVector(palmTo.fingers, -reach.along).addScaledVector(palmTo.palm, -reach.out);
        // The elbow down and a little out and back, as an arm holding something before it bends.
        const solved = twoBone(shoulder, to, b.arms.upper, b.arms.fore, { x: m.side * 0.3, y: -1, z: -0.3 });
        elbow = docVec(solved.mid);
        hand = docVec(solved.end);
        gripped = { fingers: palmTo.fingers, palm: palmTo.palm };
      } else if (tracked.visible) {
        // The palm on the grip (WebXR's grip space: the middle of the curled fingers, +Y back along the arm, the
        // back of a right hand toward +X and of a left toward -X), so the wrist is the hand's own length back.
        const toModel = docentTurnOf(model, new THREE.Quaternion()).invert().multiply(docentTurnOf(group)).multiply(tracked.quaternion);
        const fingers = new THREE.Vector3(0, -1, 0).applyQuaternion(toModel);
        const palm = new THREE.Vector3(m.side, 0, 0).applyQuaternion(toModel);
        gripped = { fingers, palm };
        const reach = b.palms[m.side]!;
        const to = model
          .worldToLocal(group.localToWorld(tracked.position.clone()))
          .addScaledVector(fingers, -reach.along)
          .addScaledVector(palm, -reach.out);
        // The elbow bent toward where the grip says the forearm runs: one forearm back from the wrist along the
        // fingers, so the hand lies along its forearm as a person's does. (A little of the usual bend breaks a tie
        // where the arm is straight.)
        const elbowAt = to.clone().addScaledVector(fingers, -b.arms.fore).sub(shoulder);
        // Never above the shoulder: a controller held level before the body says its forearm runs up and back (WebXR's
        // grip +Y), and an elbow bent up there was put back by the arm's limits, moving the hand 0.3 to 0.4 m off its
        // grip.
        const solved = twoBone(shoulder, to, b.arms.upper, b.arms.fore, { x: elbowAt.x + m.side * 0.035, y: Math.min(elbowAt.y, 0) - 0.05, z: elbowAt.z - 0.02 });
        elbow = docVec(solved.mid);
        hand = docVec(solved.end);
      } else {
        elbow = local(a.elbow, ground, rise).add(lift);
        hand = local(a.hand, ground, rise).add(lift);
        // An arm at rest hangs a little out from the body, the elbow a little bent.
        elbow.x += m.side * 0.03;
        hand.x += m.side * 0.05;
        // A hand with a thing hanging from it hangs straighter, so the thing does.
        hand.z += b.arms.fore * (carrying ? DOCENT_HANG_FORWARD : 0.3);
        if (carrying) {
          // Hanging at the side as it swings: the hand on down the forearm, the palm as the grip says, and out from
          // the leg by as much as the thing is wider than the hand.
          const out = Math.max(0, (carrying.inPalm.box.max.x - carrying.inPalm.box.min.x) / 2 - 0.03) / scale;
          hand.x += m.side * out;
          elbow.x += m.side * out * 0.5;
          hangsPalm = heldWay(carrying.grip.palm);
          hangsFingers = heldWay(carrying.grip.fingers);
        }
      }
      limitArm(m.side, shoulder, elbow, hand, b.arms.upper, b.arms.fore, file.torso);
      aimBone(m.up, m.upRest, model.localToWorld(elbow.clone()));
      aimBone(m.low, m.lowRest, model.localToWorld(hand.clone()));
      // A tracked hand turned as it grips; one at rest, the fingers on down the forearm, the palm toward the body and
      // a little back.
      if (gripped) b.turnHand(m.side, gripped.fingers, gripped.palm);
      else if (hangsPalm && hangsFingers) {
        // Turned as its grip says, the thing upright and facing the way the body does; where its fingers run down, a
        // little of the forearm's swing kept, so it swings with the walk.
        const fingers = hangsFingers.dot(DOCENT_DOWN) > DOCENT_HANG_DOWN ? hand.clone().sub(elbow).normalize().lerp(hangsFingers, DOCENT_HANG_PLUMB) : hangsFingers;
        b.turnHand(m.side, fingers, hangsPalm);
      }
      else b.turnHand(m.side, hand.clone().sub(elbow), new THREE.Vector3(-m.side, 0, -0.35));
    });
    // Anything else held in a tracked hand hangs upright from the palm, facing the way the body does, its grip's point
    // on the palm: a hand round a controller is turned as a pistol is held, and a mug or a lantern would otherwise
    // stand out along the forearm.
    if (inPalm && trackedOf(inPalm.by).visible && inPalm.how.carry !== "aimed") {
      const palm = b.palmNodes[inPalm.by]!;
      palm.updateWorldMatrix(true, false);
      const upright = docentTurnOf(model, new THREE.Quaternion()).multiply(DOCENT_TURNED_ROUND);
      const place = docentPlaceOf(palm).sub(inPalm.at.clone().applyQuaternion(upright));
      heldSocket.quaternion.copy(docentTurnOf(palm, new THREE.Quaternion()).invert().multiply(upright));
      heldSocket.position.copy(palm.worldToLocal(place));
      heldSocket.updateMatrixWorld(true);
    }
    // Its hands close as its visitor's do, toward the artist's clip for it over a few frames.
    const closeBy = 1 - Math.exp(-dt * 14);
    // A hand on what it holds closes round it as its grip says, unless its visitor presses something else: the
    // same clip pressed further closes further, never less far than the grip. A far Docent's fingers aren't posed.
    const secondOn = !!inPalm?.how.grips[1] && !hands[0].visible && !hands[1].visible && level < 2;
    for (const [side, name] of [[1, "left"], [-1, "right"]] as const) {
      const grip = inPalm ? (side === inPalm.by ? inPalm.how.grips[0] : secondOn ? inPalm.how.grips[1] : undefined) : undefined;
      const saidHand = handsSaid?.[name];
      let handPose = saidHand ? docentHandPose(saidHand, triggerIn === name || !!grip?.trigger) : { ...DOCENT_HAND_REST };
      if (grip) {
        const gripPose = { pose: (grip.trigger ? "trigger" : grip.close) as DocentHandPose, amount: grip.closed };
        const pressing = !!saidHand && (saidHand.trigger > 0 || saidHand.squeeze > 0);
        handPose = !pressing ? gripPose : handPose.pose === gripPose.pose ? { pose: gripPose.pose, amount: Math.max(gripPose.amount, handPose.amount) } : handPose;
      }
      closing[name] = handPose;
      if (level < 2) b.closeHand(side, handPose.pose, handPose.amount, closeBy);
    }
    // Where it looks: the rest of the head's turn, and its tilt, within what a neck does.
    const yaw = THREE.MathUtils.clamp(wrapTurn(want - heading), (-NECK.turn * Math.PI) / 180, (NECK.turn * Math.PI) / 180);
    const pitch = THREE.MathUtils.clamp(headEuler.x, (-NECK.down * Math.PI) / 180, (NECK.up * Math.PI) / 180);
    b.neck.rotation.set(-pitch * DOCENT_NECK_SHARE, yaw * DOCENT_NECK_SHARE, 0);
    b.head.rotation.set(-pitch * (1 - DOCENT_NECK_SHARE), yaw * (1 - DOCENT_NECK_SHARE), 0);
    // A performer's body over it, last (`perform`).
    if (performWant || performNow.sway || performNow.breath || performNow.nod || performNow.lean) performOn(b, dt, seated);
  };

  const figure: DocentFigure = {
    group,
    head,
    torso,
    hands,
    metal: DOCENT_UNSEEN,
    look: wearing,
    options,
    ready,
    headSocket,
    get model() {
      return holder;
    },
    get materials() {
      return materials;
    },
    get steps() {
      return walker?.steps ?? 0;
    },
    step,
    setSeat(top) {
      seatSaid = top !== null && Number.isFinite(top) ? top : null;
    },
    setFloor(y) {
      floorSaid = y;
    },
    get seatUnder() {
      return seatUnder;
    },
    setHands(next, o = {}) {
      handsSaid = next;
      triggerIn = o.trigger ?? null;
    },
    get closing() {
      return { left: { ...closing.left }, right: { ...closing.right } };
    },
    hold(thing, said, side = "right") {
      if (inPalm && inPalm.thing !== thing && inPalm.thing.parent === heldSocket) heldSocket.remove(inPalm.thing);
      inPalm = null;
      if (!thing || !said?.grips.length) return;
      // In the left hand, every grip mirrored: the main one is the left palm's, the second the right's.
      const by = side === "left" ? 1 : -1;
      const how: HowHeld = by === 1 ? { ...said, grips: said.grips.map(mirroredGrip) } : said;
      if (body && heldSocket.parent !== body.palmNodes[by]) body.palmNodes[by]!.add(heldSocket);
      thing.removeFromParent();
      thing.position.set(0, 0, 0);
      thing.quaternion.identity();
      thing.scale.setScalar(1);
      thing.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(thing);
      const turn = heldTurn(how.grips[0]!);
      // Its front turned, the least way, to where a held controller's ray points from its grip.
      const front = new THREE.Vector3(0, 0, -1).applyQuaternion(turn);
      const aimTurn = new THREE.Quaternion().setFromUnitVectors(front, DOCENT_RAY_IN_PALM).multiply(turn);
      heldSocket.add(thing);
      inPalm = { thing, how, said, by, box, at: new THREE.Vector3(...how.grips[0]!.at), turn, aimTurn };
      socketBy(turn);
    },
    get held() {
      return inPalm ? { thing: inPalm.thing, how: inPalm.said, side: inPalm.by === 1 ? ("left" as const) : ("right" as const) } : null;
    },
    setSize(next, o = {}) {
      if (o.ease && next) {
        // From the standard Docent where it had no size: its own reach, at the eye height worlds stand it at.
        sized ??= { eye: DOCENT_STANDING_EYES, reach: body ? body.file.arms.upper + body.file.arms.fore : 0.5, sitting: false };
        easingTo = { ...next };
        refit();
        return;
      }
      easingTo = null;
      sized = next ? { ...next } : null;
      refit();
    },
    get size() {
      return sized;
    },
    get fit() {
      return fitted;
    },
    wear(next, o = {}) {
      if (hat === next) return;
      hatMoves?.stopAllAction();
      hatMoves = null;
      hat?.removeFromParent();
      hat = next;
      if (next) {
        headSocket.add(next);
        hatStill = o.still ?? (() => false);
        const idle = o.clips?.find((c) => c.name === (o.idle ?? "idle"));
        if (idle) {
          hatMoves = new THREE.AnimationMixer(next);
          hatMoves.clipAction(idle).play();
        }
      }
      showWorn(drawnAt);
    },
    get worn() {
      return hat;
    },
    get showing() {
      return {
        face: faceNamed ? ("named" as const) : faceWanted ? ("picture" as const) : ("set" as const),
        chest: designated ? ("designation" as const) : bannerWanted ? ("banner" as const) : ("mark" as const),
        head: hat?.visible ? ("hat" as const) : body?.accessory?.visible ? ("accessory" as const) : ("none" as const),
      };
    },
    setFace(picture) {
      faceWanted = picture;
      showFace();
    },
    showFace(name) {
      if (speakingLeft > 0) return void (faceAfter = name);
      if (name === faceNamed) return;
      faceNamed = name;
      showFace();
    },
    speaking(seconds) {
      const s = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
      if (s === 0) return void (speakingLeft > 0 && stopSpeaking());
      if (speakingLeft <= 0) {
        faceAfter = faceNamed;
        spokenFor = 0;
        faceNamed = DOCENT_SPEAKING.faces[0];
        showFace();
      }
      speakingLeft = s;
    },
    get isSpeaking() {
      return speakingLeft > 0;
    },
    perform(p) {
      performWant = p ? { sway: clampTo(p.sway, DOCENT_PERFORM_MOST.sway), breath: Math.max(0, Math.min(1, p.breath)), nod: clampTo(p.nod, DOCENT_PERFORM_MOST.nod), lean: clampTo(p.lean, DOCENT_PERFORM_MOST.lean) } : null;
    },
    setChest(banner) {
      bannerWanted = banner;
      showChest();
    },
    tick() {},
    dispose() {
      disposed = true;
      hatMoves?.stopAllAction();
      hat?.removeFromParent();
      swap("face", null);
      swap("chest", null);
      for (const m of materials) m.dispose();
      materials.length = 0;
      holder.clear();
      body = null;
      torso.geometry.dispose();
      for (const h of hands) h.geometry.dispose();
    },
  };
  if (now) dress(now);
  return figure;
}

/**
 * Where what a Docent holds is, for tests and trials: the way its front points; how far its up is from the world's, and its front from the way
 * the body faces, flat, in degrees; how high its lowest point is over the floor under its eyes, and the holding palm
 * from its main grip, in metres; and how far the other palm is from a second grip, or null where it has none.
 */
export interface DocentHeldStance {
  /** The way its front (its -Z) points, in the world. */
  front: [number, number, number];
  tilt: number;
  facing: number;
  lowest: number;
  /** The hand it is in. */
  side: "left" | "right";
  palmOff: number;
  support: number | null;
}

/**
 * How a Docent stands now, for tests and trials: each knee's bend from straight and each upper arm's angle from
 * level (-90 hanging straight down, 0 held out level), in degrees; how far its hips are from over the middle of its
 * feet, and how far its lower sole is above the floor under its eyes (`head.y` less the standing eye height), in
 * metres. Right then left. Null before its body is drawn.
 */
export function docentStance(figure: DocentFigure): { knees: [number, number]; arms: [number, number]; hipsOff: number; feetUp: number; eye: number; handsOff: [number | null, number | null]; reaching: { to: number; arm: number }[]; handAngle: [number, number]; bodyOffHead: number; seat: { shown: boolean; top: number; bottom: number; hips: number; feet: number }; held: DocentHeldStance | null } | null {
  const model = figure.model.getObjectByName("docent");
  if (!model) return null;
  model.updateWorldMatrix(true, true);
  const at = (name: string) => docentPlaceOf(model.getObjectByName(name)!);
  const deg = (r: number) => Math.round((r * 1800) / Math.PI) / 10;
  const knee = (side: string) => {
    const [hip, knee, foot] = [at(`${side}UpperLeg`), at(`${side}LowerLeg`), at(`${side}Foot`)];
    return deg(knee.clone().sub(hip).angleTo(foot.clone().sub(knee)));
  };
  const arm = (side: string) => {
    const d = at(`${side}LowerArm`).sub(at(`${side}UpperArm`)).normalize();
    return deg(Math.asin(THREE.MathUtils.clamp(d.y, -1, 1)));
  };
  const feet = at("rightFoot").add(at("leftFoot")).multiplyScalar(0.5);
  const hips = at("hips");
  // The floor its visitor stands on: their own eye height below their head, where it is drawn to their size.
  const floor = figure.group.localToWorld(figure.head.position.clone()).y - (figure.size?.eye ?? DOCENT_STANDING_EYES);
  const eye = model.getObjectByName("eye") ?? model.getObjectByName("head")!;
  return {
    knees: [knee("right"), knee("left")],
    arms: [arm("right"), arm("left")],
    hipsOff: Math.round(hypot(hips.x - feet.x, hips.z - feet.z) * 1000) / 1000,
    feetUp: Math.round((Math.min(at("rightFoot").y, at("leftFoot").y) - (Number(model.userData.ankleY) || 0) * model.scale.y - floor) * 1000) / 1000,
    // How high its eye is above that floor: its own height, as drawn.
    eye: Math.round((docentPlaceOf(eye).y - floor) * 1000) / 1000,
    // How far each of its palms is from the grip it reaches for, [left, right] (its wrist, where the file has no
    // palm): null where no hand is tracked.
    handsOff: (["left", "right"] as const).map((side, i) => {
      const h = figure.hands[i]!;
      const palm = model.getObjectByName(`${side}Palm`) ? `${side}Palm` : `${side}Hand`;
      return h.visible ? Math.round(figure.group.localToWorld(h.position.clone()).distanceTo(at(palm)) * 1000) / 1000 : null;
    }) as [number | null, number | null],
    // Each hand's angle off its forearm, [left, right], in degrees: how far its fingers run from the line of the
    // forearm. Measured in the world, so a hand turned by the body's own turn twice over would show here.
    handAngle: (["left", "right"] as const).map((side, i) => {
      const hand = model.getObjectByName(`${side}Hand`)!;
      const fingers = new THREE.Vector3(i === 0 ? 1 : -1, 0, 0).applyQuaternion(docentTurnOf(hand, new THREE.Quaternion()));
      return deg(fingers.angleTo(at(`${side}Hand`).sub(at(`${side}LowerArm`))));
    }) as [number, number],
    // How far its body is turned from where its head faces, in degrees: the neck takes a turn up to 45° before the
    // body follows.
    bodyOffHead: (() => {
      const body = new THREE.Vector3(0, 0, 1).applyQuaternion(docentTurnOf(model, new THREE.Quaternion())).setY(0);
      const look = new THREE.Vector3(0, 0, -1).applyQuaternion(figure.head.getWorldQuaternion(new THREE.Quaternion())).setY(0);
      return body.lengthSq() && look.lengthSq() ? deg(body.angleTo(look)) : 0;
    })(),
    // The seat under it, while seated: whether it shows, and the world heights of its top and its foot, of its hips
    // (between the two hip joints) and of its lower sole.
    seat: (() => {
      const box = new THREE.Box3().setFromObject(figure.seatUnder);
      const r = (n: number) => Math.round(n * 1000) / 1000;
      const hipJoints = at("leftUpperLeg").add(at("rightUpperLeg")).multiplyScalar(0.5);
      return { shown: figure.seatUnder.visible, top: r(box.max.y), bottom: r(box.min.y), hips: r(hipJoints.y), feet: r(Math.min(at("rightFoot").y, at("leftFoot").y) - (Number(model.userData.ankleY) || 0) * model.scale.y) };
    })(),
    held: (() => {
      const h = figure.held;
      if (!h) return null;
      const r = (n: number) => Math.round(n * 1000) / 1000;
      h.thing.updateWorldMatrix(true, true);
      const turn = h.thing.getWorldQuaternion(new THREE.Quaternion());
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(turn);
      const front = new THREE.Vector3(0, 0, -1).applyQuaternion(turn).setY(0);
      const body = new THREE.Vector3(0, 0, 1).applyQuaternion(docentTurnOf(model, new THREE.Quaternion())).setY(0);
      // The grips as drawn: mirrored in the left hand.
      const grips = h.side === "left" ? h.how.grips.map(mirroredGrip) : h.how.grips;
      const gripAt = (i: number) => h.thing.localToWorld(new THREE.Vector3(...grips[i]!.at));
      const [mainPalm, otherPalm] = h.side === "left" ? ["leftPalm", "rightPalm"] : ["rightPalm", "leftPalm"];
      const second = grips[1] ? gripAt(1).distanceTo(at(otherPalm)) : null;
      const ahead = new THREE.Vector3(0, 0, -1).applyQuaternion(turn);
      return {
        front: [r(ahead.x), r(ahead.y), r(ahead.z)] as [number, number, number],
        tilt: deg(up.angleTo(new THREE.Vector3(0, 1, 0))),
        facing: front.lengthSq() && body.lengthSq() ? deg(front.angleTo(body)) : 0,
        lowest: r(new THREE.Box3().setFromObject(h.thing).min.y - floor),
        side: h.side,
        palmOff: r(gripAt(0).distanceTo(at(mainPalm))),
        support: second === null ? null : r(second),
      };
    })(),
    // For each tracked hand: how far it is from its shoulder, and how long the arm is as drawn, in metres.
    reaching: (["left", "right"] as const).flatMap((side, i) => {
      const h = figure.hands[i]!;
      if (!h.visible) return [];
      const shoulder = at(`${side}UpperArm`);
      const r = (n: number) => Math.round(n * 1000) / 1000;
      return [{ to: r(figure.group.localToWorld(h.position.clone()).distanceTo(shoulder)), arm: r(shoulder.distanceTo(at(`${side}LowerArm`)) + at(`${side}LowerArm`).distanceTo(at(`${side}Hand`))) }];
    }),
  };
}

/** Whether a figure is a Docent. */
export function isDocent(figure: Figure): figure is DocentFigure {
  return typeof (figure as Partial<DocentFigure>).step === "function";
}
