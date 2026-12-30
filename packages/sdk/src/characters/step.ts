// Host-facing simulation only. All times are accepted ticks and all lengths
// integer millimetres. Collision queries and gameplay effects belong to the world.
export const chrHz = 20;
export type ChrTriple = [number, number, number];
export const chrBody = {
  standing: { radius: 280, height: 1780, eyes: [0, 1640, 65], hand: [-235, 1210, 170] },
  crouching: { radius: 280, height: 1150, eyes: [0, 1030, 90], hand: [-235, 780, 190] },
} as const;
export const chrRecipes = {
  "swing.v1": {
    revision: 1,
    claim: "hand0",
    interrupts: ["stun", "cancel"],
    markers: [
      { id: "swing.ready", edge: 4 },
      { id: "swing.contact", window: [6, 9] },
      { id: "swing.close", edge: 9 },
      { id: "swing.complete", edge: 14 },
    ],
    cancel: "swing.cancel",
    // Consecutive centres in root space, swept once per contact tick.
    shape: {
      kind: "sphere",
      radius: 90,
      reach: 920,
      centres: [
        [-620, 1210, 370],
        [-300, 1180, 730],
        [195, 1150, 800],
        [560, 1100, 470],
      ],
    },
  },
} as const;
const chrSwing = chrRecipes["swing.v1"];
const [chrReady, chrContact, chrClose, chrDone] = chrSwing.markers;
type ChrMarker = (typeof chrSwing.markers)[number]["id"] | typeof chrSwing.cancel;
type ChrPosture = keyof typeof chrBody;
type ChrBodyState = {
  position: ChrTriple;
  velocity: ChrTriple;
  facing: number;
  support: number;
  posture: ChrPosture;
  teleport: boolean;
};
export type ChrAccepted = { seq: number; aim: ChrTriple; request: "swing.v1" | "aim" | "cancel"; equipment: number };
export type ChrTick = ChrBodyState & {
  step: number;
  inputs: ChrAccepted[];
  stun: boolean;
  targets: number[];
  pending: number[];
};
type ChrPhase = "windup" | "ready" | "contact" | "recovery" | "complete" | "cancelled";
type ChrAction = {
  id: "swing.v1";
  revision: 1;
  instance: number;
  start: number;
  phase: ChrPhase;
  cancelled: null | "stun" | "cancel";
  hits: number[];
  socket: "hand0" | null;
  equipment: number;
};
export type ChrState = ChrBodyState & {
  actor: number;
  step: number;
  lastSeq: number;
  aim: ChrTriple;
  action: ChrAction | null;
  readyAt: number;
  pending: number[];
};
export type ChrEvent = { actor: number; instance: number; marker: ChrMarker; step: number; target: number | null };
export type ChrCheckpoint = { version: 1; after: ChrState };
export const chrEventKey = (e: ChrEvent) => [e.actor, e.instance, e.marker, e.step, e.target ?? 0].join("/");
const chrMaximum = 2147483647;
function chrInt(v: number, min = 0, max = chrMaximum) {
  if (!Number.isInteger(v) || v < min || v > max) throw Error("Use an integer between " + min + " and " + max + ".");
  return v === 0 ? 0 : v;
}
function chrBool(v: boolean) {
  if (typeof v !== "boolean") throw Error("Use true or false.");
  return v;
}
function chrVector(p: ChrTriple, bound = 1000000): ChrTriple {
  if (!Array.isArray(p) || p.length !== 3) throw Error("Supply x, y and z.");
  return [chrInt(p[0], -bound, bound), chrInt(p[1], -bound, bound), chrInt(p[2], -bound, bound)];
}
function chrList(ids: number[], limit: number) {
  if (!Array.isArray(ids) || ids.length > limit) throw Error("Give up to " + limit + " ids.");
  const out: number[] = [];
  for (const id of ids) out.push(chrInt(id, 1));
  return out;
}
function chrBodyAt(body: ChrBodyState): ChrBodyState {
  if (body.posture !== "standing" && body.posture !== "crouching") throw Error("Choose standing or crouching.");
  return {
    position: chrVector(body.position),
    velocity: chrVector(body.velocity, 100000),
    facing: chrInt(body.facing, 0, 35999),
    support: chrInt(body.support),
    posture: body.posture,
    teleport: chrBool(body.teleport),
  };
}
export function chrInitial(actor: number, after = 0): ChrState {
  return {
    actor: chrInt(actor, 1),
    step: chrInt(after),
    lastSeq: 0,
    position: [0, 0, 0],
    velocity: [0, 0, 0],
    facing: 0,
    support: 0,
    posture: "standing",
    teleport: false,
    aim: [0, 0, 0],
    action: null,
    readyAt: 0,
    pending: [],
  };
}
function chrPhase(age: number): ChrPhase {
  return age >= chrDone.edge
    ? "complete"
    : age >= chrClose.edge
      ? "recovery"
      : age >= chrContact.window[0]
        ? "contact"
        : age >= chrReady.edge
          ? "ready"
          : "windup";
}
function chrCopy(s: ChrState): ChrState {
  const state: ChrState = {
    actor: chrInt(s.actor, 1),
    step: chrInt(s.step),
    lastSeq: chrInt(s.lastSeq),
    ...chrBodyAt(s),
    aim: chrVector(s.aim),
    action: null,
    readyAt: chrInt(s.readyAt),
    pending: chrList(s.pending, 8),
  };
  const a = s.action;
  if (a !== null) {
    const start = chrInt(a.start, 1, state.step),
      instance = chrInt(a.instance, 1, state.lastSeq);
    if (
      a.id !== "swing.v1" ||
      a.revision !== 1 ||
      ![null, "stun", "cancel"].includes(a.cancelled) ||
      a.phase !== (a.cancelled ? "cancelled" : chrPhase(state.step - start)) ||
      a.socket !== (a.cancelled || a.phase === "complete" ? null : chrSwing.claim) ||
      state.readyAt !== start + chrDone.edge
    )
      throw Error("Use a matching swing.v1 checkpoint after the step.");
    const hits = chrList(a.hits, 24);
    if (new Set(hits).size !== hits.length) throw Error("Record each target once.");
    state.action = {
      id: a.id,
      revision: a.revision,
      instance,
      start,
      phase: a.phase,
      cancelled: a.cancelled,
      hits,
      socket: a.socket,
      equipment: chrInt(a.equipment),
    };
  }
  return state;
}
export const chrCheckpoint = (state: ChrState): ChrCheckpoint => ({ version: 1, after: chrCopy(state) });
export function chrRestore(c: ChrCheckpoint) {
  if (c.version !== 1) throw Error("Use checkpoint version 1.");
  return chrCopy(c.after);
}
// The host supplies already approved contacts for this exact sweep. It can
// derive the sweep from the previous state and the new accepted body transform.
export function chrSweep(previous: ChrState) {
  const a = previous.action;
  if (!a?.socket) return null;
  const i = previous.step + 1 - a.start - chrContact.window[0],
    shape = chrSwing.shape;
  return i < 0 || i >= shape.centres.length - 1
    ? null
    : { instance: a.instance, from: shape.centres[i], to: shape.centres[i + 1], radius: shape.radius };
}
export function chrAdvance(previous: ChrState, tick: ChrTick) {
  const step = chrInt(tick.step, 1);
  if (step !== previous.step + 1) throw Error("Advance one accepted tick at a time.");
  if (!Array.isArray(tick.inputs) || tick.inputs.length > 8) throw Error("Supply up to eight accepted inputs.");
  const state = chrCopy(previous);
  Object.assign(state, chrBodyAt(tick));
  state.step = step;
  state.pending = chrList(tick.pending, 8);
  const targets = chrList(tick.targets, 8);
  const stun = chrBool(tick.stun);
  const events: ChrEvent[] = [];
  let cancel = false;
  for (const input of tick.inputs) {
    const seq = chrInt(input.seq, state.lastSeq + 1);
    state.lastSeq = seq;
    state.aim = chrVector(input.aim);
    const equipment = chrInt(input.equipment);
    if (input.request === "cancel") cancel = true;
    else if (input.request === "swing.v1") {
      if (state.action?.socket || step < state.readyAt) throw Error("Wait for the current swing to finish.");
      state.readyAt = chrInt(step + chrDone.edge);
      state.action = {
        id: "swing.v1",
        revision: chrSwing.revision,
        instance: seq,
        start: step,
        phase: "windup",
        cancelled: null,
        hits: [],
        socket: chrSwing.claim,
        equipment,
      };
    } else if (input.request !== "aim") throw Error("Choose swing.v1, aim or cancel.");
  }
  const a = state.action;
  if (a?.socket) {
    const emit = (marker: ChrMarker, target: number | null = null) =>
      events.push({ actor: state.actor, instance: a.instance, marker, step, target });
    if (stun || cancel) {
      a.cancelled = stun ? "stun" : "cancel";
      a.socket = null;
      a.phase = "cancelled";
      emit(chrSwing.cancel);
    } else {
      const age = step - a.start;
      a.phase = chrPhase(age);
      if (age === chrReady.edge) emit(chrReady.id);
      if (age >= chrContact.window[0] && age < chrContact.window[1]) {
        for (const id of targets)
          if (id !== state.actor && !a.hits.includes(id)) {
            if (a.hits.length >= 24) throw Error("A swing can record at most 24 targets.");
            a.hits.push(id);
            emit(chrContact.id, id);
          }
      }
      if (age === chrClose.edge) emit(chrClose.id);
      if (age === chrDone.edge) {
        a.socket = null;
        emit(chrDone.id);
      }
    }
  }
  return { state, events };
}
