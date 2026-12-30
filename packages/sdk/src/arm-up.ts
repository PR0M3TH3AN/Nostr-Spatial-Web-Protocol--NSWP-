/**
 * Which forearm the arch is on in a headset: the one hand turned palm up, or with the back of its wrist turned to the
 * eyes as to read a watch, near and in view, held a moment (docs/backlog/headset-menu-on-the-arm.md). The same test and the same timing in every world: the kit's own
 * (console.ts) and a world of another engine, which hands its grips to `hands()` (engine-hands.ts) and draws what
 * comes back. Nothing here draws or touches a headset: it is numbers in, a side out.
 */
import { hypot3 } from "@nswp/core";

/** A point or a way in the room, in metres: `[x, y, z]`, y up. */
export type Vec3 = readonly [number, number, number];

/** A tracked hand, as this test needs it: where its grip is, the way its palm faces, and whether it is busy. */
export interface ArmHand {
  side: "left" | "right";
  at: Vec3;
  /** The way the palm faces, a unit vector. */
  palm: Vec3;
  /**
   * Pressing anything, or a moment after (`createHandsInUse`), pointing at the menu, or holding something of the
   * world's: such a hand doesn't bring the arch up, nor take it from the other hand.
   */
  busy: boolean;
}

/**
 * How near, how much in view and how far turned a hand must be: its palm up (`up`, of the palm's way, straight up being
 * 1), or the back of its wrist to the eyes (`back`, straight at them being 1: held thumb up with the back of the hand
 * seen, the owner's drawing, about 0.4 to 0.6; a watch checked, 0.8 or more), or the inside of it (`inside`: held
 * further, since a hand held naturally a little to the left of the eyes, palm in, is about 0.4 that way). A hand that
 * is the arm already is held on to more loosely (`keep`, either face), so the arch doesn't flicker at the edge, and the
 * menu stays as the forearm is turned from palm up to be read.
 */
export const ARM_UP = {
  far: 0.7,
  inView: 0.5,
  up: 0.6,
  back: 0.5,
  inside: 0.75,
  keep: { far: 0.8, inView: 0.35, up: 0.35, back: 0.35, inside: 0.35 },
  /** Seconds a palm is up before the arch comes, and down before it goes. */
  showAfter: 0.3,
  hideAfter: 0.5,
  /**
   * Seconds a hand counts as busy after it pressed, or after its ray was last on the menu, the arch or the world's
   * tile: so a hand pressing the menu doesn't take it to its own arm (BitPortal, 2026-12-16: the right hand pressed a
   * row, its wrist turned to the eyes; the left palm turned down, and the menu went to the right wrist and stayed open).
   * Longer than `hideAfter`: the menu on the wrist goes with the forearm as it falls, so the ray leaves it at once, and
   * the arm must have gone before the hand counts as free (at 0.5 s the two raced, and the hand took it in the trial).
   */
  heldAfter: 1,
  /** How far from a hand's grip a ray may start and still be that hand's, in metres. */
  rayFrom: 0.2,
} as const;

/**
 * The arch and the world's tile on the forearm: each 3.1 cm wide, 1 cm apart, as the owner set them by hand
 * (2026-12-21; 4.5 cm before). At the 45 cm or so a forearm turned up is from the eyes, that is 3.9° across. What a ray
 * can press is as large as it was, `press` wide about each one's middle and not drawn; where the two areas meet, the
 * tile whose middle is nearer has it.
 */
export const ARM_TILE = { width: 0.031, gap: 0.01, press: 0.045 } as const;
/**
 * The menu opened on the arm: the same horizontal menu with its bar, at 0.26 of its floating size, so 0.26 m wide, about
 * the forearm's length (the owner's drawing, 2026-12-11; set by hand 2026-12-21, 0.3 before), lying flat beside the
 * forearm in its own plane, within 1.5° (`armPlace`). At the 40 to 50 cm a forearm turned to the eyes is from them,
 * that is 29° to 36° across: its words about six tenths the size of the floating menu's. `above` and `towardEyes` are what an engine script before version 30 placed
 * it by (12 cm above the forearm, a fifth of the way to the eyes); `hands()` now answers `armPlace` instead.
 *
 * Opened before a hand's pose is tracked (the first frames after a crossing, 2026-12-16: "The menus got very large"),
 * it is drawn at this size `ahead` of the eyes and `below` them, about where a forearm turned up holds it, until a
 * forearm is there to put it on. `waitS`: how long a session with no hand or controller at all is taken for one whose
 * hands haven't come yet; after that, nothing having come, the menu is a floating one (gaze and pinch).
 */
export const ARM_MENU = { scale: 0.26, above: 0.12, towardEyes: 0.2, ahead: 0.45, below: 0.14, waitS: 4 } as const;

/**
 * The menu stays with the arm (the owner, 2026-12-28: "i like when the large panel is open connected to the arm and not
 * floating in space"). Something that opens it while no wrist is up waits there for one: `line` says so once it has waited
 * `sayAfterS`, so never to somebody whose arm is just coming up, and after `forS` seconds nothing waits any more. On the
 * arm, the menu stands still from the pull of the other hand's trigger to its release, `stillS` at the most.
 */
export const ON_THE_WRIST = { line: "It's on your wrist.", sayAfterS: 0.6, forS: 20, stillS: 1 } as const;

/**
 * The forearm, from a hand's grip (docs/backlog/headset-menu-on-the-arm.md, "Where it sits, from the owner's Quest").
 * In WebXR's grip space, which the artist's hands are authored in (packages/sdk/assets/hands): x runs across the palm,
 * out of the left palm and into the right; the fingers close round z, and -z is the way the thumb points, as a sword
 * held in the fist would; the wrist is 5.6 cm along +y from the grip and 3.8 cm toward the back of the hand. The
 * forearm runs from the wrist back along the controller's ray, which Meta lines up with it: in a Quest's grip space
 * (its grip turned 45° down from its ray) that is 0.70 of +y and 0.70 of +z, a little toward the back of the hand.
 * Until 2026-12-11 the kit started from the grip and went 10 cm along +z: that put the arch below the knuckles, on the
 * controller's underside (the owner's Quest 3S, in BitBrowser), and pulled the menu toward the face.
 *
 * Everything on the arm lies in the forearm's own plane, on the face of it the eyes see (the back of the wrist, or
 * the inside of it turned up), and turns with the forearm's roll, like a screen strapped along the arm: never turned
 * to the eyes (the owner, 2026-12-11: "it should be aligned with the arm. Not angled to the face").
 */
export const FOREARM = {
  /** The wrist from the grip, in the grip's own space: toward the back of the hand (against `palm`), along y, along z. */
  wrist: { back: 0.021, y: 0.0335, z: 0.0335 },
  /** The way up the forearm from the wrist, in the grip's own space: against `palm`, along y, along z. */
  elbow: { back: 0.122, y: 0.702, z: 0.702 },
  /**
   * The arch, a watch face just behind the wrist: this far up the forearm from the wrist, and this far off its
   * middle, on the face seen.
   */
  tiles: { up: 0.0805, off: 0.035 },
  /**
   * The menu, beside the forearm on its edge that is up as the eyes see it (the owner's drawing: up and away from the
   * arm), its bar along that edge and the sheet beyond it, so its words are upright: the middle of its lower edge this
   * far up the forearm from the wrist (`along`), this far from the forearm's middle toward that edge (`edge`, past
   * half a forearm's width), and this far off its middle on the face seen (`lift`: with the turns, about as high as the
   * arch, as the owner set it on 2026-12-22). Then two turns, in degrees, the same on both arms: `around`, the whole menu round the forearm as one piece, about the
   * line up it through the wrist, from the face seen (0) toward the edge the menu is on (90); and `tip`, about its own
   * right through the middle of its lower edge, its top edge toward the eyes.
   */
  menu: { along: 0.103, edge: 0.031, lift: 0.0265, around: -13, tip: -11.5 },
  /**
   * The open menu on the edge toward the hand that presses (the little finger's with the palm up, the thumb's with the
   * back up; docs/backlog/arch-covered-by-the-menu.md): its bar's keys stood before the arch and the world's tile, which
   * only the eyes saw free. There it is slid along the forearm toward the hand, until its bar ends this far up it from
   * the wrist (`end`), and stands this much farther out (`out`), so that the fingers don't cover the bar. Measured with
   * one to six keys: the least with both buttons free and every key seen. Not where the menu stands up over the arm
   * rather than beside it (its up more than `over` upward): slid there, it would be behind the hand.
   */
  aside: { end: 0.008, out: 0.045, over: 0.55 },
  /**
   * How far past edge-on the other face must be turned to the eyes before everything moves to it; and how far the
   * other edge must be seen above the one the menu is on before it moves there.
   */
  turnOver: 0.2,
} as const;

/** A grip, as `armPlace` needs it: where it is, the way its palm faces (unit), and its own z axis (unit). */
export interface ArmGrip {
  at: Vec3;
  palm: Vec3;
  z: Vec3;
}

/** Which face of the forearm the eyes see: the back of the wrist (a watch's side), or the inside of it. */
export type ArmFace = "back" | "inside";
/** Which edge of the forearm the menu is beside: its thumb's, or its little finger's. */
export type ArmEdge = "thumb" | "little";
/** What `armPlace` keeps from one frame to the next, so that neither the face nor the edge flickers. */
export interface ArmKept {
  seen: ArmFace;
  edge: ArmEdge;
  /** While the menu is open: how wide the bar is that it was slid aside for (`FOREARM.aside`), or 0 where it wasn't. */
  aside?: number | null;
  /** Of an arm that may use all four sides (`allRound`): whether it was on one of the two narrow ones. */
  sideways?: boolean;
}

/** Where the arch and the menu go on a forearm, in the room. Every way is a unit vector. */
export interface ArmPlace {
  /** The wrist, and the way up the forearm from it, toward the elbow. */
  wrist: Vec3;
  elbow: Vec3;
  /** The face of the forearm the eyes see (`seen`): the way out of it, square to the forearm. */
  top: Vec3;
  seen: ArmFace;
  /** Across the forearm, in its plane, toward the edge the menu is beside (`edge`): up, as the eyes see it. */
  out: Vec3;
  edge: ArmEdge;
  /** As in `ArmKept`: null while no menu is open. */
  aside: number | null;
  /** Given `allRound`: they are on a narrow side of the forearm, toward the thumb or the little finger (`top` says which way). */
  sideways?: boolean;
  /** Where the arch goes, and where the world's tile goes beside it, toward the elbow. */
  tiles: Vec3;
  world: Vec3;
  /**
   * The arch's own ways, and the world's tile's: flat on the face seen (`face` is `top`), its up `out`, as a watch
   * face is read.
   */
  arch: { right: Vec3; up: Vec3; face: Vec3 };
  /**
   * The menu lying beside the forearm in its plane (the owner's drawing, 2026-12-11): flat on the face seen, its
   * bar along the forearm's edge that is up as seen and its sheet beyond, its words upright. `foot` is the middle of
   * its lower edge: a world puts its own menu there, its lower edge along `right`. Then its right (along the
   * forearm), its up (`out`), and its face (`top`).
   */
  menu: { foot: Vec3; right: Vec3; up: Vec3; face: Vec3 };
}

const armSub = (a: Vec3, b: Vec3): [number, number, number] => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const armDot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const armCross = (a: Vec3, b: Vec3): [number, number, number] => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const armNorm = (a: Vec3, or: Vec3): [number, number, number] => {
  const n = hypot3(a[0], a[1], a[2]);
  return n > 1e-6 ? [a[0] / n, a[1] / n, a[2] / n] : [or[0], or[1], or[2]];
};
const armOff = (from: Vec3, by: Vec3, k: number): [number, number, number] => [from[0] + by[0] * k, from[1] + by[1] * k, from[2] + by[2] * k];
/** `v` with its share along the unit `along` taken out, made unit: or `or`. */
const armAcross = (v: Vec3, along: Vec3, or: Vec3) => armNorm(armOff(v, along, -armDot(v, along)), or);

/** Two ways square to each other, turned `degrees` in their own plane, `a` toward `b`. */
const armTurned = (a: Vec3, b: Vec3, degrees: number): { a: Vec3; b: Vec3 } => {
  const [c, s] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
  return { a: [a[0] * c + b[0] * s, a[1] * c + b[1] * s, a[2] * c + b[2] * s], b: [b[0] * c - a[0] * s, b[1] * c - a[1] * s, b[2] * c - a[2] * s] };
};

/**
 * Where the arch and the menu go on the forearm of the hand whose grip this is, seen from `head`. The same in every
 * world: console.ts places by it, and `hands()` answers it to an engine. `was` is what it chose last frame (`seen`
 * and `edge`): the other face is taken only once it is turned `turnOver` past edge-on to the eyes, and the other edge
 * once it is seen that much higher, so nothing flickers between them; on the other face the edge is chosen
 * afresh. Which face and which edge are the only things the eyes choose: the plane and its turn are the forearm's.
 *
 * `bar`, while the menu is open, is how wide its bar is on the arm, in metres (0 without one). Whether the menu is slid
 * aside, and for how wide a bar, is settled as it opens or changes sides, and kept: it never slides under a press.
 *
 * `allRound`, for an arm the other hand reached for (`createPointedArm`): it may be held any way, so all four sides of the
 * forearm count and not only its two broad ones, which both stand edge-on to the eyes with the thumb up. What is on it lies
 * as flat on that side as it does on the broad ones.
 */
export function armPlace(grip: ArmGrip, side: "left" | "right", head: Vec3, before?: ArmKept, bar?: number, allRound = false): ArmPlace {
  // The grip's x, out of the left palm and into the right; its y from z and x (x × y = z).
  const x: Vec3 = side === "left" ? grip.palm : [-grip.palm[0], -grip.palm[1], -grip.palm[2]];
  let z = grip.z;
  const y = armNorm(armCross(z, x), [0, 1, 0]);
  const w = FOREARM.wrist;
  const wrist = armOff(armOff(armOff(grip.at, grip.palm, -w.back), y, w.y), z, w.z);
  const e = FOREARM.elbow;
  const elbow = armNorm(armOff(armOff(armOff([0, 0, 0], grip.palm, -e.back), y, e.y), z, e.z), y);
  // The back of the wrist, square to the forearm; and how far it is turned to the eyes.
  let back = armAcross([-grip.palm[0], -grip.palm[1], -grip.palm[2]], elbow, y);
  const toEyes = armNorm(armSub(head, wrist), back);
  let turned = armDot(back, toEyes);
  // A narrow side, where it is the one the eyes see: everything below a quarter turn round the forearm.
  const narrow = armCross(elbow, back);
  const past = before?.sideways === undefined ? 0 : before.sideways ? -FOREARM.turnOver : FOREARM.turnOver;
  const sideways = allRound && Math.abs(armDot(narrow, toEyes)) > Math.abs(turned) + past;
  if (sideways) {
    back = narrow;
    turned = armDot(narrow, toEyes);
    z = armCross(elbow, z);
  }
  const was = (before?.sideways ?? false) === sideways ? before : undefined;
  const t = FOREARM.turnOver;
  const seen: ArmFace = was?.seen === "inside" ? (turned > t ? "back" : "inside") : was?.seen === "back" ? (turned < -t ? "inside" : "back") : turned >= 0 ? "back" : "inside";
  const top: Vec3 = seen === "back" ? back : [-back[0], -back[1], -back[2]];
  // Across the forearm in its plane, toward the thumb (-z, the way the thumb points along the fist); and how far up
  // that edge is as the eyes see it (up, made square to the line of sight).
  const across = armNorm(armCross(top, elbow), y);
  const thumb: Vec3 = armDot(across, z) <= 0 ? across : [-across[0], -across[1], -across[2]];
  const seenUp = armAcross([0, 1, 0], toEyes, [0, 1, 0]);
  const thumbUp = armDot(thumb, seenUp);
  // Kept only while the same face is seen: as everything moves to the other face, the edge is chosen afresh there. An arm
  // whose tracking jumped from a watch checked to palm up kept the far edge, and the menu's keys stood before the arch.
  const kept = was?.seen === seen ? was.edge : undefined;
  const edge: ArmEdge = kept === "little" ? (thumbUp > t ? "thumb" : "little") : kept === "thumb" ? (thumbUp < -t ? "little" : "thumb") : thumbUp >= 0 ? "thumb" : "little";
  const out: Vec3 = edge === "thumb" ? thumb : [-thumb[0], -thumb[1], -thumb[2]];
  // Flat on that face, up toward that edge: right is up × face.
  const right = armCross(out, top);
  const flat = { right, up: out, face: top };
  const tiles = armOff(armOff(wrist, elbow, FOREARM.tiles.up), top, FOREARM.tiles.off);
  const world = armOff(tiles, elbow, ARM_TILE.width + ARM_TILE.gap);
  const m = FOREARM.menu;
  // Round the forearm, both ways turned together; then tipped about its own right, its foot where it was.
  const round = armTurned(top, out, m.around);
  const tipped = armTurned(round.b, round.a, m.tip);
  const a = FOREARM.aside;
  const stays = was?.seen === seen && was.edge === edge ? was.aside : null;
  const aside = bar === undefined ? null : (stays ?? ((seen === "inside") === (edge === "little") && tipped.a[1] <= a.over ? bar : 0));
  const foot = armOff(armOff(armOff(wrist, elbow, aside ? a.end - aside / 2 : m.along), round.b, aside ? m.edge + a.out : m.edge), round.a, m.lift);
  return { wrist, elbow, top, seen, out, edge, aside, ...(allRound && { sideways }), tiles, world, arch: flat, menu: { foot, right, up: tipped.a, face: tipped.b } };
}

/**
 * A bare hand's wrist, as WebXR's hand tracking gives it (the joint `wrist`): where it is, and its own y and z axes (unit).
 * Its z points up the forearm, away from the fingers; its y out of the back of the hand; its x toward the thumb on a left
 * hand, and away from it on a right one.
 */
export interface ArmWrist {
  at: Vec3;
  y: Vec3;
  z: Vec3;
}

/**
 * From a bare hand's wrist joint to the point on the forearm's middle that `armPlace` measures from: metres up the forearm,
 * toward the back of the hand, and toward the thumb. COMPUTED, NOT MEASURED, and to be set on a headset. The joint is the
 * middle of the wrist, so nothing to either side; and that point is 5.6 mm farther up the forearm than the wrist of the
 * artist's hand on a controller (`FOREARM`: both in the grip's own space, their distance along `elbow`).
 */
export const WRIST_JOINT = { up: 0.0056, back: 0, thumb: 0 } as const;

/**
 * The grip a controller would have on the forearm of this bare hand, for `armPlace` and `palmUpNow`. A bare hand's own grip
 * won't do: a controller's is turned 45° from the forearm it is held by, and a bare hand's isn't (iwer's hands, recorded on
 * a Quest: placed by it, everything on the arm is 45° off the forearm, toward the little finger). The joint turns with the
 * hand, so a bent wrist turns what is on the arm a little too, as it does with a controller.
 */
export function armGripFromWrist(wrist: ArmWrist, side: "left" | "right"): ArmGrip {
  const elbow = armNorm(wrist.z, [0, 0, 1]);
  const back = armAcross(wrist.y, elbow, [0, 1, 0]);
  const x = armCross(back, elbow);
  const thumb: Vec3 = side === "left" ? x : [-x[0], -x[1], -x[2]];
  // The forearm's three ways in the grip's own space (against the palm, along y, along z), as `armPlace` finds them.
  const e = FOREARM.elbow;
  const whole = hypot3(e.back, e.y, e.z);
  const [eb, ey, ez] = [e.back / whole, e.y / whole, e.z / whole];
  const b = Math.sqrt(1 - eb * eb);
  /** A way of the grip's, from its shares against the palm, along y and along z, in the room. */
  const inRoom = (gb: number, gy: number, gz: number) =>
    armOff(armOff(armOff([0, 0, 0], elbow, gb * eb + gy * ey + gz * ez), back, gb * b - ((gy * ey + gz * ez) * eb) / b), thumb, (gy * ez - gz * ey) / b);
  const o = WRIST_JOINT;
  const from = armOff(armOff(armOff(wrist.at, elbow, o.up), back, o.back), thumb, o.thumb);
  const w = FOREARM.wrist;
  return { at: armOff(from, inRoom(w.back, w.y, w.z), -1), palm: inRoom(-1, 0, 0), z: inRoom(0, 0, 1) };
}

/** The line said once, the first time a visitor is in a headset: how to find the menu. */
export const FIND_ARM_LINE = "Look at your wrist, as at a watch, or turn a hand palm up, to find your menu.";
/** Where it is kept that it was said, so it is said once. */
export const FOUND_ARM = "nswp.console.found-arm";

/**
 * The hand turned palm up, or with a face of its wrist to the eyes, this frame, or "": `arm` is the one the arch is
 * on now, held on to more loosely.
 */
export function palmUpNow(hands: readonly ArmHand[], head: Vec3, facing: Vec3, arm: "left" | "right" | ""): "left" | "right" | "" {
  let now: "left" | "right" | "" = "";
  for (const h of hands) {
    const keep = h.side === arm;
    const to = [h.at[0] - head[0], h.at[1] - head[1], h.at[2] - head[2]] as const;
    const far = hypot3(to[0], to[1], to[2]);
    const inView = far > 0 ? (to[0] * facing[0] + to[1] * facing[1] + to[2] * facing[2]) / far : 0;
    const up = h.palm[1];
    // The back of the wrist toward the eyes (against the palm: -palm · -to), over the distance; the inside, the other way.
    const back = far > 0 ? (h.palm[0] * to[0] + h.palm[1] * to[1] + h.palm[2] * to[2]) / far : 0;
    const t = keep ? ARM_UP.keep : ARM_UP;
    if (far < t.far && inView > t.inView && (up > t.up || back > t.back || -back > t.inside) && !(!keep && h.busy)) {
      now = h.side;
      if (keep) break;
    }
  }
  return now;
}

/**
 * When a hand reaches for the other's wrist (the owner, 2026-12-30: "if one arm gets close enough to activate the pointer
 * for the other arms wrist arch, the arch should appear on the wrist. Regardless of if it was turned correctly"): this
 * near to where the arch would be, in metres, and pointing within so many degrees of its edge, the same as the way to an
 * open menu shows from (`MENU_AIM.near`). `keep`: held on to more loosely, so that nothing flickers at the edge. `afterS`:
 * long enough that a hand passing by brings nothing, too short to be felt. `stick`: a hand pushing its stick further than
 * this is walking or choosing where to step, and reaches for nothing.
 */
export const ARM_POINT = { near: 0.45, off: 15, afterS: 0.1, stick: 0.5, keep: { near: 0.6, off: 25 } } as const;

/** A hand, as `createPointedArm` needs it. */
export interface PointingArmHand extends ArmHand {
  /** Its grip's own z axis, for `armPlace`; null where it isn't known: the grip stands for the wrist then. */
  z: Vec3 | null;
  /** Where its ray starts and the way it goes (unit), or null for a hand that points nowhere. */
  ray: { at: Vec3; toward: Vec3 } | null;
  /** It holds something: it never brings the arch, nor gets it this way. */
  holds: boolean;
  /** It is pressing, or pushing its stick, now: nothing begins with it, and what is there stays. */
  pressing: boolean;
}

/**
 * The arm the arch is on because the other hand reaches for it, however it is turned. Asked before `palmUpNow` each frame;
 * its answer goes to the arm's keeper with `atOnce`. `menu`: "away" also while it waits out of sight for an arm, "arm" on
 * the arm, "front" where it stands before the eyes or keeps its own arm: nothing comes to a wrist then.
 *
 * `round`: the arm that has it (this frame's `arm`, or the one given) got it like this, so
 * `armPlace` is asked with all four sides of the forearm for as long as that arm has it.
 *
 * It never takes the arch from an arm that has it. A menu opened on an arm that got the arch like this stays there while
 * that arm is near and in view, turned or not (`stays`); opened on a wrist turned up, it goes by that rule as ever.
 */
export function createPointedArm(): {
  frame(dt: number, hands: readonly PointingArmHand[], head: Vec3, facing: Vec3, arm: "left" | "right" | "", menu: "away" | "arm" | "front"): { arm: "left" | "right" | ""; by: "left" | "right" | ""; round: boolean };
  reset(): void;
} {
  /** The arm that has it only by being pointed at. */
  let mine: "left" | "right" | "" = "";
  /** The arm that got it so, and hasn't let it go since: turned up properly meanwhile, what is on it doesn't jump. */
  let round: "left" | "right" | "" = "";
  let stays = false;
  let next: "left" | "right" | "" = "";
  let nextFor = 0;
  const seen: { left?: ArmKept; right?: ArmKept } = {};
  const none = () => ({ arm: "", by: "", round: !!round }) as const;
  const inSight = (h: ArmHand, head: Vec3, facing: Vec3, t: { far: number; inView: number }): boolean => {
    const to = armSub(h.at, head);
    const far = hypot3(to[0], to[1], to[2]);
    return far > 0 && far < t.far && armDot(to, facing) / far > t.inView;
  };
  /** Turned up by the usual rule, whatever that hand is busy with. */
  const turnedUp = (h: ArmHand, head: Vec3, facing: Vec3, arm: "left" | "right" | "") => palmUpNow([{ ...h, busy: false }], head, facing, arm) === h.side;
  const pointedAt = (hands: readonly PointingArmHand[], head: Vec3, facing: Vec3, arm: "left" | "right" | ""): { arm: "left" | "right"; by: "left" | "right" } | null => {
    let best: { arm: "left" | "right"; by: "left" | "right" } | null = null;
    let least = Infinity;
    for (const h of hands) {
      const by = hands.find((x) => x.side !== h.side);
      const kept = h.side === arm;
      if (!by?.ray || h.holds || by.holds || (!kept && (h.pressing || by.pressing))) continue;
      // An arm that has it keeps it, and the other never takes it.
      if (arm && !kept) continue;
      if (!inSight(h, head, facing, kept ? ARM_UP.keep : ARM_UP)) continue;
      const t = kept ? ARM_POINT.keep : ARM_POINT;
      const place = h.z ? armPlace({ at: h.at, palm: h.palm, z: h.z }, h.side, head, seen[h.side], undefined, !kept || round === h.side) : null;
      if (place) seen[h.side] = { seen: place.seen, edge: place.edge, sideways: place.sideways };
      const at = place?.tiles ?? h.at;
      const hand = armSub(at, by.at);
      const way = armSub(at, by.ray.at);
      const far = hypot3(way[0], way[1], way[2]);
      // From the grip or from where it points, whichever is nearer: a bare hand points from its fingers, and its grip
      // here is worked out from its wrist, 8 cm behind them.
      if (Math.min(far, hypot3(hand[0], hand[1], hand[2])) > t.near) continue;
      if (far < 1e-6) continue;
      // From the edge of what is pressed, as the way to a menu is measured: near by, that is a good part of the view.
      const off = ((Math.acos(Math.min(1, Math.max(-1, armDot(way, by.ray.toward) / far))) - Math.atan(ARM_TILE.press / 2 / far)) * 180) / Math.PI;
      if (off > t.off || off >= least) continue;
      least = off;
      best = { arm: h.side, by: by.side };
    }
    return best;
  };
  return {
    frame(dt, hands, head, facing, arm, menu) {
      if (mine !== arm) mine = "";
      if (round !== arm) round = "";
      if (menu === "front") return (mine = ""), (stays = false), (next = ""), none();
      if (menu === "arm") {
        if (mine) stays = true;
        const h = stays ? hands.find((x) => x.side === mine) : undefined;
        return h && inSight(h, head, facing, ARM_UP.keep) ? { arm: h.side, by: "", round: !!round } : none();
      }
      stays = false;
      const now = pointedAt(hands, head, facing, arm);
      if (!now || now.arm !== next) nextFor = 0;
      next = now?.arm ?? "";
      if (!now) return none();
      // Turned up properly meanwhile, it is that rule's: what is opened then goes as it always has.
      const h = hands.find((x) => x.side === now.arm)!;
      const usual = turnedUp(h, head, facing, arm);
      if (arm) return (mine = usual ? "" : arm), { ...now, round: !!round };
      if ((nextFor += dt) < ARM_POINT.afterS) return none();
      mine = usual ? "" : now.arm;
      // Nothing is on it yet, so nothing jumps: any side of it may carry the arch, turned up or not.
      round = now.arm;
      return { ...now, round: !!round };
    },
    reset() {
      mine = round = next = "";
      stays = false;
      nextFor = 0;
      seen.left = seen.right = undefined;
    },
  };
}

/**
 * Which hands count as busy, kept a moment (`ARM_UP.heldAfter`) after they last pressed or pointed at the menu: a hand
 * that is using the menu never takes it to its own arm, though the menu's own arm keeps it as before (`palmUpNow`).
 * `frame` moves its clock on; `use` says a hand is pressing or pointing at it now.
 */
export function createHandsInUse(): { frame(dt: number): void; use(side: "left" | "right"): void; busy(side: "left" | "right"): boolean; reset(): void } {
  let clock = 0;
  const until = { left: -1, right: -1 };
  return {
    frame(dt) {
      clock += dt;
    },
    use(side) {
      until[side] = clock + ARM_UP.heldAfter;
    },
    busy(side) {
      return until[side] > clock;
    },
    reset() {
      clock = 0;
      until.left = until.right = -1;
    },
  };
}

/** The hand whose grip a ray starts nearest, within `ARM_UP.rayFrom`; or "" (a ray from the eyes: gaze and pinch). */
export function rayHand(from: Vec3, hands: readonly { side: "left" | "right"; at: Vec3 }[]): "left" | "right" | "" {
  let best: "left" | "right" | "" = "";
  let most: number = ARM_UP.rayFrom;
  for (const h of hands) {
    const d = hypot3(h.at[0] - from[0], h.at[1] - from[1], h.at[2] - from[2]);
    if (d < most) {
      most = d;
      best = h.side;
    }
  }
  return best;
}

/**
 * The arch's arm from frame to frame: up a moment and it comes, to the other hand if that one is turned up a moment,
 * down a moment and it goes. `dropped` is true the frame it went: a menu opened on that arm is put away with it.
 * `atOnce`: the arm is there without the moment's wait, where none is yet (`createPointedArm`, which has waited its own).
 */
export function createArmKeeper(): { frame(dt: number, nowUp: "left" | "right" | "", atOnce?: boolean): { arm: "left" | "right" | ""; dropped: boolean }; readonly arm: "left" | "right" | ""; take(side: "left" | "right"): void; drop(): void; reset(): void } {
  let arm: "left" | "right" | "" = "";
  let upHand: "left" | "right" | "" = "";
  let upFor = 0;
  let downFor = 0;
  return {
    get arm() {
      return arm;
    },
    frame(dt, nowUp, atOnce = false) {
      if (nowUp && nowUp === upHand) upFor += dt;
      else upFor = nowUp ? dt : 0;
      upHand = nowUp;
      if (nowUp) downFor = 0;
      else downFor += dt;
      let dropped = false;
      if (!arm && nowUp && (atOnce || upFor > ARM_UP.showAfter)) arm = nowUp;
      else if (arm && nowUp && nowUp !== arm && upFor > ARM_UP.showAfter) arm = nowUp;
      else if (arm && !nowUp && downFor > ARM_UP.hideAfter) {
        arm = "";
        dropped = true;
      }
      return { arm, dropped };
    },
    /** This arm at once, with no moment to wait: for a menu that stays on an arm whether or not it is up. */
    take(side) {
      arm = side;
    },
    /** No arm now (its hand is gone, or the session ended), the timers left as they are. */
    drop() {
      arm = "";
    },
    reset() {
      arm = "";
      upHand = "";
      upFor = 0;
      downFor = 0;
    },
  };
}
