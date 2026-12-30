/**
 * What the hands mean in a headset, for a world made with another engine.
 *
 * An engine reads its own controllers. What a stick, a trigger and a button mean is not the engine's to decide: it
 * is the kit's (actions.ts, `Locomotion`), the same in every world, by the visitor's own settings (casual or
 * intense, the turn, which hand moves them, narrowing, the fade). So an engine hands what it read to `hands()` each
 * frame of a headset session, and does what comes back: turn by so much, walk so far, show where a step would
 * land, step, darken the edge. Nothing here draws or touches a headset.
 *
 *   // each frame of a session:
 *   const intent = JSON.parse(NSWP.hands(JSON.stringify({ dt, pads: [{ index: 0, hand: "left", stick: [x, y], trigger, squeeze, primary, secondary, press }, ...] })));
 *   // intent.turn (degrees, positive to the left), intent.walk ([right, ahead] in metres, as the head faces),
 *   // intent.aiming / intent.stepFrom (which hands are choosing where to step, and which let go),
 *   // intent.menu, intent.summon, intent.jump, intent.narrow (0 to 1), intent.fade, intent.mayStep, intent.stepping
 *
 * **The menu on the arm.** An engine that gives each pad its `grip` (`{ at: [x, y, z], palm: [x, y, z] }`: where the
 * grip is in the room and the way its palm faces) and the `head` (`{ at, facing }`) is answered with `arm`: the hand
 * turned palm up, near and in view, held a moment, whose forearm the arch and the world's tile go on, or "" (arm-up.ts,
 * the same test as the kit's own worlds). `armDropped` is true the frame it went: a menu opened there is put away. A
 * pad with `pointing: true` has its ray on the menu, the arch or the world's tile: that hand, and one that pressed, for
 * a second after (`ARM_UP.heldAfter`), doesn't take the menu to its own arm. A pad may also say its `ray` (`{ at, toward }`:
 * where it starts and the way it goes) and `holds: true` while that hand holds something of the world's (what the kit put
 * in a hand it knows): then a hand that reaches for the other's wrist finds the arch there, however that arm is turned
 * (engine script 34; `createPointedArm`), `armPointed` says so, and the menu opened there stays while that arm is near and
 * in view. Such
 * an engine opens the menu from the arch, never from a button: `menu` is then the world's. One that gives no grips is
 * answered without `arm`, and opens the menu on `menu` (B or Y) as it always has.
 *
 * A stick is `[x, y]`, x to the right and y forward, each -1 to 1, as it was read: the dead middle is taken out
 * here. `stepped`, in the next call, says how many metres a step that was just made covered, so that the next is
 * paced as in every world: no sooner than someone running would have covered the same ground.
 */
import { BACK_STEP, deadzone, isIntense, Locomotion, type Comfort, type Handedness, type HeldPad, type Intent } from "./actions.js";
import { keepComfort, type ComfortKeeper } from "./comfort-controls.js";
import { createStepPace, type StepPace } from "./stroll.js";
import type { Controls } from "./ui/model.js";
import { hypot, hypot3 } from "@nswp/core";
import { ARM_POINT, armPlace, createArmKeeper, createHandsInUse, createPointedArm, FIND_ARM_LINE, FOUND_ARM, palmUpNow, type ArmHand, type ArmKept, type ArmPlace, type PointingArmHand, type Vec3 } from "./arm-up.js";
import { handHolds } from "./hand-holds.js";

let keeper: ComfortKeeper | null = null;
let loco = new Locomotion();
let pace: StepPace = createStepPace();
let inSession = false;
let armKeeper = createArmKeeper();
/** A hand that pressed a moment ago (the engine's menu, say) doesn't take the menu to its own arm: as in the kit's console. */
let handsInUse = createHandsInUse();
/** The face of the arm's forearm seen in the last answer and the edge its menu was beside, and on which arm (`armPlace`'s `was`). */
let armSeen: { on: string; kept: ArmKept } | undefined;
/** How wide the open menu's bar is on the arm, in metres, or undefined while no menu is open (`armPlace`'s `bar`). */
let armBar: number | undefined;
/** Said by the engine's console (engine-console.ts) each time it answers. */
export const sayArmBar = (wide: number | undefined): void => void (armBar = wide);
let saidArm = false;
/** The arm the other hand reaches for, however it is turned (`createPointedArm`), where the engine gives rays. */
const reach = createPointedArm();
/** The rig the kit's own held thing hangs on in an engine's world, said by engine-presence.ts: whose hand it is in. */
let heldRig: object | null = null;
export const sayHeldRig = (rig: object): void => void (heldRig = rig);
let handsControls: Controls | undefined;

/**
 * Keep how the visitor moves in a headset, with the rows in Moving that change it, for this world's controls. Called
 * once, as the engine script makes its menu. Without it `hands()` still answers, by what was kept and carried.
 */
export function meetHands(controls: Controls | undefined, arrivedIntense = false): void {
  keeper?.dispose();
  starts.clear();
  handsControls = controls;
  // The first-time note ("you move smoothly; steps are a press away") is shown in the headset's console, the first
  // time they are in a headset. So it is shown once an engine shows that it draws the console (`askHowTheyMove`,
  // called from engine-console.ts), and never by a world whose engine draws none: there nobody could press it. Such
  // a visitor moves the intense way, the default, unless they chose otherwise, here or where they came from.
  keeper = keepComfort({
    ...(controls ? { controls } : {}),
    ...(arrivedIntense ? { arrivedIntense: true } : {}),
    presenting: () => inSession,
    onSessionStart: (fn) => {
      starts.add(fn);
      return () => void starts.delete(fn);
    },
  });
}

/** What asks the one question, once a console is there to ask it in. */
const starts = new Set<() => void>();
/** The engine draws the console, and a headset session is running: ask how they would like to move, if never asked. */
export function askHowTheyMove(): void {
  for (const fn of [...starts]) fn();
}

/** The engine said whether a headset session is running (`NSWP.headset`). */
export function handsPresenting(on: boolean): void {
  if (on === inSession) return;
  inSession = on;
  // Nothing held over from the last session: a stick that was forward then steps nobody now, no arm turned up.
  loco = new Locomotion();
  armKeeper = createArmKeeper();
  handsInUse.reset();
  reach.reset();
  armSeen = undefined;
}

const num = (v: unknown, least: number, most: number): number => (typeof v === "number" && Number.isFinite(v) ? Math.min(most, Math.max(least, v)) : 0);

/** One controller as an engine read it, made safe: at most two, each in its own slot. */
function readPads(input: unknown): HeldPad[] {
  const out: HeldPad[] = [];
  for (const raw of Array.isArray(input) ? input.slice(0, 4) : []) {
    if (!raw || typeof raw !== "object") continue;
    const p = raw as Record<string, unknown>;
    const index = p.index === 0 || p.index === 1 ? p.index : null;
    if (index === null || out.some((x) => x.index === index)) continue;
    const hand: Handedness = p.hand === "left" || p.hand === "right" ? p.hand : "none";
    const at = Array.isArray(p.stick) ? p.stick : [];
    const stick = deadzone(num(at[0], -1, 1), num(at[1], -1, 1));
    out.push({ index, hand, pad: { stick, from: "thumbstick", trigger: num(p.trigger, 0, 1), squeeze: num(p.squeeze, 0, 1), primary: p.primary === true, secondary: p.secondary === true, press: p.press === true } });
  }
  return out;
}

const vec = (v: unknown): Vec3 | null => (Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === "number" && Number.isFinite(n)) ? [v[0], v[1], v[2]] : null);

/** Where a pad's ray starts and the way it goes, made unit, or null where the engine gave none. */
function readRay(input: unknown): PointingArmHand["ray"] {
  const r = input && typeof input === "object" ? (input as Record<string, unknown>) : {};
  const at = vec(r.at);
  const toward = vec(r.toward);
  const n = toward ? hypot3(toward[0], toward[1], toward[2]) : 0;
  return at && toward && n > 0.5 ? { at, toward: [toward[0] / n, toward[1] / n, toward[2] / n] } : null;
}

/**
 * Each pad's grip, where the engine gave one: its side, where it is, the way its palm faces, whether it is busy, and
 * whether its ray is on the menu (`pointing`); its own z axis (`along`), where given, for `armPlace`; and where it points
 * (`ray`) and whether it holds something of the world's (`holds`), where given, for `createPointedArm`.
 */
function readGrips(input: unknown): (PointingArmHand & { pointing: boolean })[] {
  const out: (PointingArmHand & { pointing: boolean })[] = [];
  for (const raw of Array.isArray(input) ? input.slice(0, 4) : []) {
    if (!raw || typeof raw !== "object") continue;
    const p = raw as Record<string, unknown>;
    const g = p.grip as Record<string, unknown> | undefined;
    if ((p.hand !== "left" && p.hand !== "right") || !g || typeof g !== "object" || out.some((x) => x.side === p.hand)) continue;
    const at = vec(g.at);
    const palm = vec(g.palm);
    const n = palm ? hypot3(palm[0], palm[1], palm[2]) : 0;
    if (!at || !palm || n < 0.5) continue;
    const busy = num(p.trigger, 0, 1) > 0.5 || num(p.squeeze, 0, 1) > 0.5 || p.primary === true || p.secondary === true || p.press === true;
    const along = vec(g.along);
    const zn = along ? hypot3(along[0], along[1], along[2]) : 0;
    out.push({ side: p.hand, at, palm: [palm[0] / n, palm[1] / n, palm[2] / n], busy, z: along && zn > 0.5 ? [along[0] / zn, along[1] / zn, along[2] / zn] : null, pointing: p.pointing === true,
      ray: readRay(p.ray), holds: p.holds === true || (!!heldRig && handHolds(heldRig, p.hand)), pressing: busy || (Array.isArray(p.stick) && p.stick.some((n) => Math.abs(num(n, -1, 1)) > ARM_POINT.stick)) });
  }
  return out;
}

/** What `hands()` answers with: the kit's `Intent`, and what an engine needs beside it to do the same as every world. */
export interface HandsAnswer extends Intent {
  /** Whether a jump the kit makes (a step, a step back) fades to black and back for this visitor. */
  fade: boolean;
  /** Whether a step may be taken now: false while the last one is still being paid for. The ring is dim until then. */
  mayStep: boolean;
  /** Whether they move the intense way: walking and turning smoothly. */
  intense: boolean;
  /**
   * Whether they move in steps. Then what `walk` says is one step, landing at once (a step back): a jump, faded for
   * someone who fades. Otherwise `walk` is how far to walk this frame, and is never faded.
   */
  stepping: boolean;
  /** Given grips: the hand whose forearm the arch is on, or "". Absent where no grip was given. */
  arm?: "left" | "right" | "";
  /** Given a `ray` with the grips (engine script 34): the other hand reaches for that arm now. Show it the way to the arch. */
  armPointed?: boolean;
  /** Given grips: the arch went this frame, and a menu opened on that arm is put away. */
  armDropped?: boolean;
  /**
   * Where the arch and the menu go on that forearm (arm-up.ts `armPlace`; engine script 30), where the arm's grip
   * came with its `along` (the grip's own z). Everything lies flat on the face of the forearm the eyes see (`seen`,
   * its way out `top`) and turns with it, never toward the eyes: the arch at `tiles` and the world's tile at `world`,
   * each turned by `arch` (`right`, `up` toward the thumb's side, `face`); the menu beside the forearm, its lower
   * edge's middle at `menu.foot`, turned by `menu.right`, `up` and `face`, at `kit().armMenu.scale`. Draw them there,
   * as every world of the kit's own does. `aside` (engine script 33) is null until the menu is known to
   * be open: only then is `menu.foot` where it opens, so draw a menu just opened from the first answer with a number.
   */
  armPlace?: ArmPlace;
}

/**
 * What the hands mean this frame, as JSON, from JSON: `dt` (seconds since the last frame), `pads` (each controller
 * as the engine read it), and `stepped` (metres, where a step was just made). See the head of this file.
 */
export function hands(input: string): string {
  let o: Record<string, unknown> = {};
  try {
    const v: unknown = JSON.parse(input);
    if (v && typeof v === "object" && !Array.isArray(v)) o = v as Record<string, unknown>;
  } catch {
    /* nothing read: nothing is meant */
  }
  const comfort: Comfort = (keeper ??= keepComfort({ presenting: () => inSession })).comfort;
  // A step the engine just made is paid for, so the next is paced.
  const stepped = num(o.stepped, 0, 100);
  if (stepped > 0) pace.take(stepped);
  const intent = loco.frame(num(o.dt, 0, 0.25), readPads(o.pads), comfort);
  // Stepping, what is walked is one step backwards, landing at once: paced like any other step.
  if (comfort.move === "steps" && (intent.walk[0] !== 0 || intent.walk[1] !== 0) && !pace.take(hypot(intent.walk[0], intent.walk[1]))) intent.walk = [0, 0];
  const answer: HandsAnswer = { ...intent, fade: comfort.fade, mayStep: pace.ready, intense: isIntense(comfort), stepping: comfort.move === "steps" };
  // The menu on the arm, where the engine gave grips and a head: the same test as every world's.
  const grips = readGrips(o.pads);
  handsInUse.frame(num(o.dt, 0, 0.25));
  for (const g of grips) {
    if (g.busy || g.pointing) handsInUse.use(g.side);
    g.busy = handsInUse.busy(g.side);
  }
  const h = o.head as Record<string, unknown> | undefined;
  const head = h && typeof h === "object" ? vec(h.at) : null;
  const facing = h && typeof h === "object" ? vec(h.facing) : null;
  if (grips.length && head && facing) {
    const reached = reach.frame(num(o.dt, 0, 0.25), grips, head, facing, armKeeper.arm, armBar === undefined ? "away" : armKeeper.arm ? "arm" : "front");
    if (reached.by) {
      handsInUse.use(reached.by);
      for (const g of grips) if (g.side === reached.by) g.busy = true;
    }
    const step = armKeeper.frame(num(o.dt, 0, 0.25), reached.arm || palmUpNow(grips, head, facing, armKeeper.arm), !!reached.arm);
    if (grips.some((g) => g.ray)) answer.armPointed = !!reached.by && reached.arm === step.arm;
    answer.arm = step.arm;
    answer.armDropped = step.dropped;
    const g = step.arm ? grips.find((x) => x.side === step.arm) : undefined;
    if (g?.z) {
      const place = armPlace({ at: g.at, palm: g.palm, z: g.z }, g.side, head, armSeen?.on === g.side ? armSeen.kept : undefined, armBar, reached.round);
      armSeen = { on: g.side, kept: { seen: place.seen, edge: place.edge, aside: place.aside, sideways: place.sideways } };
      answer.armPlace = place;
    } else armSeen = undefined;
    tellOfArm();
  }
  return JSON.stringify(answer);
}

/** The first time grips are given in a headset: once ever, how to find the menu. */
function tellOfArm(): void {
  if (saidArm || !handsControls) return;
  saidArm = true;
  try {
    if (localStorage.getItem(FOUND_ARM)) return;
    localStorage.setItem(FOUND_ARM, "1");
  } catch {
    /* said each visit, then */
  }
  handsControls.say(FIND_ARM_LINE);
}

/** For tests: forget everything, and tell the time by this. */
export function resetHands(now?: () => number): void {
  keeper?.dispose();
  keeper = null;
  loco = new Locomotion();
  armKeeper = createArmKeeper();
  handsInUse = createHandsInUse();
  reach.reset();
  heldRig = null;
  armSeen = undefined;
  saidArm = false;
  pace = createStepPace(now ? { now } : {});
  inSession = false;
}

export { BACK_STEP };
