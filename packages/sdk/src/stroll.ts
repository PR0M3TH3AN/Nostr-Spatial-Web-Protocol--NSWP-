/**
 * Walking to a spot on a flat screen.
 *
 * A tap or a click on the floor used to be a jump of up to five metres, which
 * is how a headset moves (a slide there turns stomachs) and is wrong for a
 * phone or a desk: the room lurches, and a visitor loses where they were. So
 * on a flat screen a tap is a walk, at the pace the keys walk, to a spot no
 * further than a few metres away.
 *
 * **A path, clicked out.** A tap while they are already walking doesn't start
 * again from their feet: it adds a stretch to the way they are going, from
 * where the last tap ended. So a visitor taps out a path as they walk it,
 * round a corner or between things, and the line on the floor is that path.
 *
 * **They face the way they walk.** While a walk is on, the view turns to
 * look along the stretch being walked, at an easy rate (`face`). Tapping
 * ahead is then always tapping where they are looking.
 *
 * **An edge is walked along, not stuck to.** Where they may not stand, the walk slides along the edge as the keys do,
 * for as long as that brings them nearer. Where it doesn't, it looks once for a short way round (a pillar, a table).
 * With none, it stops there, and the marks on the floor go.
 *
 * Two taps close together are a run, straight to that spot, whatever was
 * planned: the way to change one's mind, and the only way to run for a
 * visitor with no keys to hold. Each tap after that keeps them running until
 * they arrive somewhere.
 *
 *   const stroll = createStroll({ where: () => [head.x, head.z], canStand, move: (dx, dz) => { rig.position.x += dx; rig.position.z += dz; } });
 *   // a tap on the floor, outside a headset:
 *   stroll.tap(spot.x, spot.z);
 *   // every frame:
 *   stroll.update(dt);
 *   if (stroll.going && !dragging) rig.rotation.y = stroll.face(rig.rotation.y, dt);
 *   // a key was pressed, a door was taken, a headset session began:
 *   stroll.stop();
 */
import { CROUCH_PACE } from "./crouch.js";
import { hypot } from "@nswp/core";

/** Metres a second: the pace the keys walk at, and so the pace a tap walks at. */
export const WALK_SPEED = 2.4;
/** How much faster a run is than a walk, however it is asked for: Shift, two taps, or a stick pressed in. */
export const RUN = 1.75;
/**
 * Radians a second: how fast the left and right arrow keys turn someone, the casual way on a flat screen. A
 * quarter turn in a little under a second: quick enough to look about, slow enough to stop where they meant.
 */
export const KEY_TURN = 1.9;
/**
 * The fastest anyone goes on foot, in metres a second: a run. Nobody in a room covers ground faster than this,
 * whatever they hold or wear: keys, a mouse, a finger on a phone, or a headset's sticks and steps.
 */
export const TOP_SPEED = WALK_SPEED * RUN;
/** Two taps within this many milliseconds are a run. */
export const DOUBLE_TAP = 400;
/**
 * How far one tap or click takes a visitor on a flat screen, in metres: two and a half seconds of walking.
 *
 * It was three. But a visitor standing up, looking level, can't see the floor nearer than about 2.8 metres: it is
 * below the bottom of their screen. So the mark for where a press would take them, and the line to it, were never
 * on screen. At six they are in the lower part of the view, where a press on the floor is made. It is still a walk
 * at the keys' pace and never a jump, and it is shown before it is taken, so it surprises nobody.
 */
export const TAP_REACH = 6;

/** How many stretches a path may have waiting. More taps than this are not added until some are walked. */
export const PATH_MOST = 12;
/** How fast the view turns to face the way they walk, at most, in radians a second: a little under half a turn. */
export const FACE_RATE = 2.8;

/** How far dragging turns a visitor on a flat screen, in radians a pixel. Dragging right brings what was on the left round. */
export const DRAG_LOOK = 0.005;

/**
 * How far a drag tilts the view up or down on a flat screen moving the casual way, at most, in radians: about sixty
 * degrees either way (the owner, 2026-11-22: "B, as recommended", with the tilt "about 60 degrees up and down").
 * Enough to look at someone on a balcony or something at their feet; never so far that up and down are lost.
 */
export const TILT_LIMIT = (60 * Math.PI) / 180;
/** How fast the view comes back to level once they walk, in radians a second: from the full tilt in under a second. */
export const LEVEL_RATE = 1.6;

/**
 * Where a visitor looks after a drag of (dx, dy) pixels on a flat screen, moving the casual way: a drag sideways
 * turns them as it always has, and a drag up or down tilts the view, held within `TILT_LIMIT`. The drag takes the
 * world with it, as the sideways one does: dragging down brings what was above into view.
 */
export function dragTurn(yaw: number, pitch: number, dx: number, dy: number, speed = DRAG_LOOK): { yaw: number; pitch: number } {
  const clean = (v: number) => (Number.isFinite(v) ? v : 0);
  // A view taken over from the mouse look may be tilted further: it goes no further, and doesn't jump back.
  const most = Math.max(TILT_LIMIT, Math.abs(clean(pitch)));
  return { yaw: yaw + clean(dx) * speed, pitch: Math.min(most, Math.max(-most, clean(pitch) + clean(dy) * speed)) };
}

/** The tilt a moment later while they walk: eased back towards level, never past it. */
export function levelled(pitch: number, dt: number, rate = LEVEL_RATE): number {
  const step = Math.max(0, dt) * rate;
  return Math.abs(pitch) <= step ? 0 : pitch - Math.sign(pitch) * step;
}

/** What a camera's tilt is read from: how it is turned about its own three axes. */
type Turned = { x: number; y?: number; z?: number };
/** How far a flat view is tilted, or 0 for one a headset turned: that is a head's pose, and never only a tilt. */
export const flatTilt = (r: Turned): number => (Number.isFinite(r.x) && !r.y && !r.z ? r.x : 0);
/**
 * Cameras whose tilt goes from the casual look to the mouse's as it stands, since the client's window has gone (fps.ts
 * says so, `createDragLook` asks once). Any other hand-over is level.
 */
export const tiltKept = new WeakSet<object>();

/**
 * Looking round by dragging, on a flat screen moving the casual way: the rig turns, the camera tilts. While it isn't
 * theirs to move (the intense way of moving holds the view to the mouse, a headset holds it to the head), it leaves
 * the view alone, and hands it over level. Only a window of the client's that comes and goes (mouse-free.ts) leaves the
 * tilt as it stands, both ways: the view is the visitor's then too.
 */
export function createDragLook(o: { rig: { rotation: { y: number } }; camera: { rotation: { x: number; y?: number; z?: number } }; scale?: () => number }): {
  /** A drag of (dx, dy) pixels. */
  drag(dx: number, dy: number): void;
  /** Call every frame: `walking` while a walk is under way (a tap's, or the keys'); `active` while the view is the drag's to move. */
  update(dt: number, s: { walking: boolean; active: boolean }): void;
  /** Bring the view level now. */
  level(): void;
  readonly pitch: number;
} {
  let pitch = 0;
  let active = true;
  return {
    drag(dx, dy) {
      if (!active) return;
      const next = dragTurn(o.rig.rotation.y, pitch, dx, dy, DRAG_LOOK * (o.scale?.() ?? 1));
      o.rig.rotation.y = next.yaw;
      pitch = next.pitch;
      o.camera.rotation.x = pitch;
    },
    update(dt, s) {
      if (!s.active) {
        // Handed over: level, so whatever holds the view now starts from where it expects.
        if (active && !tiltKept.delete(o.camera) && pitch !== 0) o.camera.rotation.x = 0;
        active = false;
        pitch = 0;
        return;
      }
      // Taken over tilted, from the mouse look: it goes on from there, and comes back level as they walk.
      if (!active) pitch = flatTilt(o.camera.rotation);
      active = true;
      if (s.walking && pitch !== 0) {
        pitch = levelled(pitch, dt);
        o.camera.rotation.x = pitch;
      }
    },
    level() {
      pitch = 0;
      o.camera.rotation.x = 0;
    },
    get pitch() {
      return pitch;
    },
  };
}

/** The spot a tap leads to: the one tapped, or the point `reach` metres towards it when it is further off. */
export function reachOf(fromX: number, fromZ: number, toX: number, toZ: number, reach = TAP_REACH): [number, number] {
  const dx = toX - fromX;
  const dz = toZ - fromZ;
  const far = hypot(dx, dz);
  if (!Number.isFinite(far) || far <= reach || far === 0) return [toX, toZ];
  return [fromX + (dx / far) * reach, fromZ + (dz / far) * reach];
}

/**
 * The spots of a dotted line over the floor from one place to another: evenly spaced, starting a little way out
 * from under the visitor's feet and stopping short of where they are going, which has a mark of its own.
 */
export function dotsBetween(fromX: number, fromZ: number, toX: number, toZ: number, opts: { gap?: number; clear?: number; short?: number; most?: number } = {}): [number, number][] {
  const gap = opts.gap ?? 0.4;
  const clear = opts.clear ?? 0.45;
  const short = opts.short ?? 0.3;
  const most = opts.most ?? 40;
  const dx = toX - fromX;
  const dz = toZ - fromZ;
  const far = hypot(dx, dz);
  const out: [number, number][] = [];
  if (!Number.isFinite(far) || far <= clear + short || !(gap > 0)) return out;
  // Counted back from where they are going, so the dots stay put on the floor as the visitor walks along them.
  for (let d = far - short; d >= clear && out.length < most; d -= gap) out.push([fromX + (dx / far) * d, fromZ + (dz / far) * d]);
  return out;
}

/**
 * The pace of stepping. In a headset the casual way to move is a step that lands at once, because a slide there
 * turns stomachs. Left unpaced, a press is a jump of five metres and a visitor who presses fast enough outruns
 * everybody. So each step is paid for after it is taken: the next may not land until someone running would have
 * covered the same ground. A short step is ready again almost at once; a long one takes about a second.
 *
 *   const pace = createStepPace();
 *   // a step of `far` metres is asked for:
 *   if (pace.take(far)) moveThere();
 *   // each frame, to show whether a press would do anything:
 *   reticle.material.opacity = pace.ready ? 0.8 : 0.25;
 */
export interface StepPace {
  /** Take a step of this many metres, if one may be taken now. False, and nothing is spent, if it is too soon. */
  take(metres: number): boolean;
  /** Whether a step may be taken now. */
  readonly ready: boolean;
  /** Seconds until one may. 0 when ready. */
  readonly wait: number;
}

export function createStepPace(o: { speed?: number; now?: () => number } = {}): StepPace {
  const speed = o.speed && o.speed > 0 ? o.speed : TOP_SPEED;
  const now = o.now ?? (() => performance.now());
  let readyAt = -Infinity;
  return {
    take(metres) {
      const t = now();
      if (t < readyAt) return false;
      const far = Number.isFinite(metres) ? Math.max(0, metres) : 0;
      readyAt = t + (far / speed) * 1000;
      return true;
    },
    get ready() {
      return now() >= readyAt;
    },
    get wait() {
      return Math.max(0, (readyAt - now()) / 1000);
    },
  };
}

/** How far ahead a slide has to be clear, in metres: more than a doorway in a wall is deep, so passing one is never going in. */
export const EDGE_CLEAR = 1.5;
/** Between two spots looked at along a line, in metres. */
const EDGE_GAP = 0.15;
const EDGE_TURNS = [10, 20, 30, 40, 50, 60, 70, 80, 88].map((d) => (d * Math.PI) / 180);

type MayStand = (x: number, z: number) => boolean;

/**
 * A look over the floor that can be put down between any two spots and taken up again: in a world with much sculpted
 * ground, one "may one stand here?" can cost a fifth of a millisecond, and a look asks hundreds.
 */
type Looking<T> = Generator<undefined, T, undefined>;

/** The most of one frame spent looking, in milliseconds: of a tapped walk on a flat screen, and of one headset's step. */
export const LOOK_MS = 4;
export const STEP_LOOK_MS = 2;
/** How far a headset's step goes along an edge by one heading, in metres: every heading is looked along for that at least. */
const STEP_KEPT = 0.5;
/** After a look that took more than one frame, the heading it gave is kept this long before the next, in seconds. */
const EDGE_REST = 0.15;

/** Go on with a look until this moment (`performance.now()`), one spot at least. What it found, or null: not done yet. */
function lookUntil<T>(look: Looking<T>, end: number): { value: T } | null {
  do {
    const got = look.next();
    if (got.done) return { value: got.value };
  } while (performance.now() < end);
  return null;
}

/** Whether the floor is free along `turn` (a heading, x by sine and z by cosine) for `far` metres, and at the next step. */
function* edgeClear(x: number, z: number, turn: number, far: number, may: MayStand, step = 0): Looking<boolean> {
  const sx = Math.sin(turn);
  const sz = Math.cos(turn);
  if (step > 0 && step < far) {
    if (!may(x + sx * step, z + sz * step)) return false;
    yield;
  }
  for (let d = EDGE_GAP; d < far; d += EDGE_GAP) {
    if (!may(x + sx * d, z + sz * d)) return false;
    yield;
  }
  return may(x + sx * far, z + sz * far);
}

/**
 * The heading of a slide along the edge met on the way from (x, z) to a spot `far` metres along `straight`, or null
 * where no heading brings them nearer. The least turn that is free, to either side; `was` is the slide's last one.
 */
function* edgeTurn(x: number, z: number, straight: number, far: number, step: number, was: number | null, may: MayStand): Looking<number | null> {
  const first = was !== null && Math.sin(was - straight) < 0 ? -1 : 1;
  // Near a corner nothing is free that far: then half a metre will do.
  for (const clear of [EDGE_CLEAR, 0.5]) for (const turn of EDGE_TURNS) {
    // The most of this heading that still brings them nearer.
    const gain = far * Math.cos(turn);
    if (gain < 0.02) break;
    for (const side of [first, -first]) {
      // Never less than half a metre: a doorway in a wall is less deep than that.
      const ahead = Math.min(clear, Math.max(gain, 0.5));
      yield;
      if (!(yield* edgeClear(x, z, straight + side * turn, ahead, may, Math.min(step, gain)))) continue;
      // As close along the edge as it goes.
      let free = turn;
      let shut = Math.max(0, turn - EDGE_TURNS[0]!);
      for (let i = 0; i < 4; i++) {
        const mid = (free + shut) / 2;
        yield;
        if (yield* edgeClear(x, z, straight + side * mid, ahead, may, Math.min(step, gain))) free = mid;
        else shut = mid;
      }
      return straight + side * free;
    }
  }
  // A corner closer still: on along the edge as they were.
  if (was !== null && Math.cos(was - straight) > 0.03 && (yield* edgeClear(x, z, was, step, may))) return was;
  return null;
}

/** The heading to go on by for somebody at an edge: `straight` itself once the way is free again, else as `edgeTurn`. */
function* slideLook(x: number, z: number, straight: number, far: number, step: number, was: number | null, may: MayStand): Looking<number | null> {
  if (was !== null && (yield* edgeClear(x, z, straight, Math.min(EDGE_CLEAR, far), may, step))) return straight;
  yield;
  return yield* edgeTurn(x, z, straight, far, step, was, may);
}

/** How many frames a headset's step may look for its way, about a quarter of a second: after that it lands where it has come to. */
const STEP_LOOKS = 22;

/** The step itself, `at` where it has come to so far. It can be put down wherever it looks along an edge. */
function* stepWay(at: [number, number], toX: number, toZ: number, may: MayStand): Looking<void> {
  let left = hypot(toX - at[0], toZ - at[1]);
  let was: number | null = null;
  let kept = 0;
  if (!Number.isFinite(left)) return;
  while (left > 0.001) {
    const [x, z] = at;
    const far = hypot(toX - x, toZ - z);
    if (far < 0.02) return;
    const straight = Math.atan2(toX - x, toZ - z);
    let step = Math.min(0.1, left, far);
    let turn = straight;
    // On along the edge by the heading last found, for as far as it was looked at.
    const by = was === null || kept <= 0 ? 0 : Math.min(step, far * Math.cos(was - straight));
    if (by >= 0.005 && may(x + Math.sin(was!) * by, z + Math.cos(was!) * by)) {
      turn = was!;
      step = by;
      kept -= by;
    } else if (was !== null || !may(x + Math.sin(straight) * step, z + Math.cos(straight) * step)) {
      const slid = yield* slideLook(x, z, straight, far, step, was, may);
      if (slid === null) return;
      turn = slid;
      was = turn === straight ? null : turn;
      kept = STEP_KEPT;
      step = Math.min(step, far * Math.cos(turn - straight));
      if (step < 0.005 || !may(x + Math.sin(turn) * step, z + Math.cos(turn) * step)) return;
    }
    at[0] = x + Math.sin(turn) * step;
    at[1] = z + Math.cos(turn) * step;
    left -= step;
  }
}

/**
 * Where a straight step from one spot towards another lands: there, or as near as sliding along an edge brings them
 * without going further than the step is long. For a step that lands at once, as a headset's does.
 *
 * Ask what it gives back at the press, and then once each frame for as long as it says null: it is the spot, as soon as
 * it is known. With nothing in the way that is at the press. At an edge it looks for `STEP_LOOK_MS` of a frame at most
 * and goes on in the next, so a slow moment makes a step a little later and never loses it.
 */
export function stepAlong(fromX: number, fromZ: number, toX: number, toZ: number, may: MayStand): () => [number, number] | null {
  const at: [number, number] = [fromX, fromZ];
  const way = stepWay(at, toX, toZ, may);
  let looks = 0;
  let done = false;
  return () => {
    done ||= lookUntil(way, performance.now() + STEP_LOOK_MS) !== null || ++looks >= STEP_LOOKS;
    return done ? [at[0], at[1]] : null;
  };
}

/** The longest way round looked for, in metres, and how many spots may be asked about in one look. */
const ROUND_MOST = 8;
const ROUND_ASKS = 6000;

/**
 * One simple way round what stands between (x, z) and a spot: along the edge to either side until they are nearer and
 * can go on from there, the shorter of the two, as few straight stretches. Null where there is none that short. It is a look
 * at some hundreds of spots, all at once: a walk makes it in pieces, a little in each frame (`roundLook`).
 */
export function wayRound(x: number, z: number, toX: number, toZ: number, may: MayStand): [number, number][] | null {
  return lookUntil(roundLook(x, z, toX, toZ, may), Infinity)!.value;
}

function* roundLook(x: number, z: number, toX: number, toZ: number, may: MayStand): Looking<[number, number][] | null> {
  let asks = 0;
  const ask: MayStand = (ax, az) => ++asks <= ROUND_ASKS && may(ax, az);
  const from = hypot(toX - x, toZ - z);
  if (!Number.isFinite(from)) return null;
  const most = Math.min(ROUND_MOST, from * 2 + 3);
  const step = 0.25;
  let best: [number, number][] | null = null;
  for (const side of [1, -1]) {
    let ax = x;
    let az = z;
    // Facing what is in the way: the edge is kept on the other hand.
    let turn = Math.atan2(toX - x, toZ - z);
    const way: [number, number][] = [[x, z]];
    while (way.length * step <= most && (!best || way.length < best.length)) {
      let next: number | null = null;
      // From well towards the edge, round and away from it: the first heading that is free.
      for (let i = way.length === 1 ? 0 : -6; i <= 10; i++) {
        const t = turn + side * i * (Math.PI / 12);
        yield;
        if (yield* edgeClear(ax, az, t, step, ask)) {
          next = t;
          break;
        }
      }
      if (next === null) break;
      turn = next;
      ax += Math.sin(turn) * step;
      az += Math.cos(turn) * step;
      way.push([ax, az]);
      const far = hypot(toX - ax, toZ - az);
      const on = Math.atan2(toX - ax, toZ - az);
      if (far < from - 0.1 && ((yield* edgeClear(ax, az, on, Math.min(EDGE_CLEAR, far), ask)) || (yield* edgeTurn(ax, az, on, far, 0.1, null, ask)) !== null)) {
        best = way;
        break;
      }
    }
  }
  if (!best) return null;
  // Straightened: from each spot to the furthest that can be walked to directly. A doorway the edge led into falls out.
  const out: [number, number][] = [];
  for (let i = 0; i < best.length - 1; ) {
    let j = best.length - 1;
    const [ax, az] = best[i]!;
    for (; j > i + 1; j--) {
      const [bx, bz] = best[j]!;
      yield;
      if (yield* edgeClear(ax, az, Math.atan2(bx - ax, bz - az), hypot(bx - ax, bz - az), ask)) break;
    }
    out.push(best[j]!);
    i = j;
  }
  return asks > ROUND_ASKS ? null : out;
}

/** Seconds a walk may go without getting nearer before it is over, and by how much, in metres, it has to. */
const NEARER_WITHIN = 0.5;
const NEARER_BY = 0.05;
/** How often one press may look for a way round. */
const ROUND_LOOKS = 3;

export interface Stroll {
  /**
   * Start walking to (x, z), from wherever the visitor is, and forget any path they had tapped out. Asked twice
   * close together, or while already running, or with `run` true, they run there. For a walk the page starts
   * itself (up to a door, say). A press on the floor is `tap`.
   */
  to(x: number, z: number, run?: boolean): void;
  /**
   * A press on the floor at (x, z). Standing still, it starts a walk towards it, no further than one press
   * reaches. Already walking, it adds a stretch to the path, from where the path ends, as far as one press
   * reaches from there. Two presses close together are a run straight to the spot, with the rest forgotten.
   */
  tap(x: number, z: number): void;
  /** Where a press at (x, z) would lead: for the ring under the pointer. From the end of the path while walking. */
  reach(x: number, z: number): [number, number];
  /** Whether they are running to where they are headed. */
  readonly running: boolean;
  /** Where they will end up, or null: the end of the path. */
  readonly target: readonly [number, number] | null;
  /** The way they are going: each spot still to be walked to, in order. Empty when they are standing. */
  readonly path: readonly (readonly [number, number])[];
  /**
   * The way they are walking now, as a turn about the vertical for something that looks down -Z (a three.js
   * camera's rig), in radians. Null when they are standing.
   */
  readonly heading: number | null;
  /** `yaw`, turned a little towards the way they are walking: call it every frame of a walk with their own turn. */
  face(yaw: number, dt: number): number;
  /** Stop where they are. */
  stop(): void;
  /** Call every frame with the seconds since the last. */
  update(dt: number): void;
  /** Whether they are on their way somewhere. */
  readonly going: boolean;
}

export function createStroll(o: {
  /** Where the visitor's head is over the floor. */
  where(): [number, number];
  /** May they stand at (x, z)? */
  canStand(x: number, z: number): boolean;
  /** Move them by this much. */
  move(dx: number, dz: number): void;
  /** Metres a second. */
  speed?: number;
  /** A pace of the page's own now, in metres a second, in place of `speed` (brisk.ts); undefined for the usual one. */
  pace?: (running: boolean) => number | undefined;
  /** The longest step made without asking on the way (brisk.ts). Left out, a frame's step is asked about whole. */
  part?: number;
  /** Crouched now (crouch.ts): the walk goes at `CROUCH_PACE` of a walk, and a run stops. */
  crouched?: () => boolean;
  /** How far one press reaches, in metres. `TAP_REACH` when left out. */
  reach?: number;
  /** Called when something in the way stopped the walk short: it got no nearer along the edge, and saw no way round. */
  onBlocked?: () => void;
  /** The time now, in milliseconds. For tests. */
  now?: () => number;
}): Stroll {
  const speed = o.speed ?? WALK_SPEED;
  const reach = o.reach ?? TAP_REACH;
  const now = o.now ?? (() => performance.now());
  let path: [number, number][] = [];
  let running = false;
  let asked = -Infinity;
  let heading: number | null = null;
  /** The way along the edge they are sliding on, or null. */
  let edge: number | null = null;
  /** How many spots at the head of the path are a way round, the kit's own; what was pressed comes after them. */
  let round = 0;
  let looks = 0;
  /** The nearest they came to the next spot, and how long ago. */
  let nearest = Infinity;
  let since = 0;
  /** A look for the way along the edge, where it began, and whether it has taken more than a frame; and how long until the next. */
  let along: { x: number; z: number; look: Looking<number | null>; long: boolean } | null = null;
  let rest = 0;
  /** A look for a way round, under way: they stand while it lasts. */
  let about: Looking<[number, number][] | null> | null = null;
  const afresh = () => {
    edge = along = null;
    nearest = Infinity;
    since = rest = 0;
  };
  /** A new spot pressed or reached: nothing is known of the way to it. */
  const anew = () => {
    round = looks = 0;
    about = null;
    afresh();
  };
  /** The turn that faces from one spot towards another. Kept as it was when the two are all but the same spot. */
  const aim = (fx: number, fz: number, tx: number, tz: number) => {
    const dx = tx - fx;
    const dz = tz - fz;
    if (hypot(dx, dz) > 0.3) heading = Math.atan2(-dx, -dz);
  };
  const halt = () => {
    path = [];
    running = false;
    heading = null;
    anew();
  };
  return {
    to(x, z, run) {
      const t = now();
      const again = t - asked <= DOUBLE_TAP;
      asked = t;
      const wasRunning = path.length > 0 && running;
      if (!Number.isFinite(x) || !Number.isFinite(z)) return halt();
      path = [[x, z]];
      anew();
      running = run === true || again || wasRunning;
      aim(...o.where(), x, z);
    },
    tap(x, z) {
      const t = now();
      const again = t - asked <= DOUBLE_TAP;
      asked = t;
      if (!Number.isFinite(x) || !Number.isFinite(z)) return;
      const [hx, hz] = o.where();
      if (again || path.length === 0) {
        // Standing, a walk begins. Pressed twice quickly, it is a run straight there and nothing else.
        const wasRunning = path.length > 0 && running;
        path = [reachOf(hx, hz, x, z, reach)];
        anew();
        running = again || wasRunning;
        aim(hx, hz, path[0]![0], path[0]![1]);
        return;
      }
      // Walking already: the path goes on from where it ended.
      const end = path[path.length - 1]!;
      const next = reachOf(end[0], end[1], x, z, reach);
      if (path.length < PATH_MOST && hypot(next[0] - end[0], next[1] - end[1]) > 0.3) path.push(next);
    },
    reach(x, z) {
      const from = path.length ? path[path.length - 1]! : o.where();
      return reachOf(from[0], from[1], x, z, reach);
    },
    stop: halt,
    update(dt) {
      const next = path[0];
      if (!next) return;
      const [x, z] = o.where();
      const dx = next[0] - x;
      const dz = next[1] - z;
      const far = hypot(dx, dz);
      aim(x, z, next[0], next[1]);
      // Crouched, a slower walk, and a run is over (crouch.ts).
      const crouched = o.crouched?.() ?? false;
      if (crouched) running = false;
      // A long frame (a tab that was away) is not a reason to leap.
      const step = Math.min(far, (o.pace?.(running) ?? speed * (crouched ? CROUCH_PACE : running ? RUN : 1)) * Math.min(Math.max(dt, 0), 0.1));
      /** At a spot on the path: on to the next, or done. */
      const arrived = () => {
        path.shift();
        if (path.length === 0) return halt();
        if (round > 0) {
          round--;
          afresh();
        } else anew();
      };
      if (far < 0.02 || step <= 0) {
        if (far < 0.02) arrived();
        return;
      }
      const until = performance.now() + LOOK_MS;
      /** On with the look for a way round: walk it, or the walk is over here, and the rest of the path goes too. */
      const lookAbout = () => {
        const got = lookUntil(about!, until);
        if (!got) return;
        about = null;
        if (got.value) {
          path.unshift(...got.value);
          round = got.value.length;
          return;
        }
        halt();
        o.onBlocked?.();
      };
      if (about) return lookAbout();
      const straight = Math.atan2(dx, dz);
      const go = (turn: number, by: number) => {
        if (!(by > 0)) return false;
        for (let d = o.part ?? by; d < by; d += o.part!) if (!o.canStand(x + Math.sin(turn) * d, z + Math.cos(turn) * d)) return false;
        if (!o.canStand(x + Math.sin(turn) * by, z + Math.cos(turn) * by)) return false;
        o.move(Math.sin(turn) * by, Math.cos(turn) * by);
        return true;
      };
      const goStraight = () => {
        if (!go(straight, step)) return false;
        edge = null;
        if (far - step < 0.02) arrived();
        return true;
      };
      const goAlong = () => edge !== null && go(edge, Math.min(step, far * Math.cos(edge - straight)));
      if (edge === null && goStraight()) return;
      if (far < nearest - NEARER_BY) {
        nearest = far;
        since = 0;
      } else if (!along) since += Math.min(dt, 0.1);
      if (since < NEARER_WITHIN) {
        // The heading they slide on is looked for in every frame. Where that takes more than one frame's time, they go
        // on by the last one meanwhile, and for a moment after; with none that is free, they stand until it is found.
        rest -= dt;
        const by = edge === null ? 0 : Math.min(step, far * Math.cos(edge - straight));
        const free = by > 0 && o.canStand(x + Math.sin(edge!) * by, z + Math.cos(edge!) * by);
        if (along && !free && hypot(along.x - x, along.z - z) > 0.05) along = null;
        if (!along && (!free || rest <= 0)) along = { x, z, look: slideLook(x, z, straight, far, step, edge, o.canStand), long: false };
        if (along) {
          const got = lookUntil(along.look, until);
          if (!got) along.long = true;
          else {
            rest = along.long ? EDGE_REST : 0;
            const here = hypot(along.x - x, along.z - z) <= 0.05;
            along = null;
            if (got.value === straight && goStraight()) return;
            if (got.value !== null) edge = got.value === straight ? edge : got.value;
            else if (here) edge = null;
          }
        }
        if (goAlong() || along) return;
      }
      // No nearer this way. What the kit led them round by is dropped, and one more look is made from here.
      path.splice(0, round);
      round = 0;
      afresh();
      const [goalX, goalZ] = path[0]!;
      about = looks++ < ROUND_LOOKS ? roundLook(x, z, goalX, goalZ, o.canStand) : null;
      if (about) return lookAbout();
      halt();
      o.onBlocked?.();
    },
    face(yaw, dt) {
      if (heading === null || !(dt > 0)) return yaw;
      // The short way round.
      const turn = ((((heading - yaw + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
      const most = FACE_RATE * Math.min(dt, 0.1);
      // Eased as it nears, so it settles and doesn't snap; never faster than the rate.
      return yaw + Math.max(-most, Math.min(most, turn * Math.min(1, dt * 7)));
    },
    get going() {
      return path.length > 0;
    },
    get running() {
      return running;
    },
    get target() {
      return path.length ? path[path.length - 1]! : null;
    },
    get path() {
      return path;
    },
    get heading() {
      return heading;
    },
  };
}
