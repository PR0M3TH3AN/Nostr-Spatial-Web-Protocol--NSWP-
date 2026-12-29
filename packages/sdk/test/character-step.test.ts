import { it, expect } from "vitest";
import {
  chrBetween,
  chrAdvance,
  chrCheckpoint,
  chrRestore,
  chrInitial,
  chrSweep,
  chrEventKey,
  chrHz,
  type ChrTick,
  type ChrAccepted,
} from "../src/characters/index.js";

const chrStart: ChrAccepted = { seq: 41, aim: [0, 1200, 660], request: "swing.v1", equipment: 9 };
const chrTick = (step: number): ChrTick => ({
  step,
  position: [12, 0, 8],
  velocity: [0, 0, 0],
  support: 2,
  facing: 0,
  posture: "standing",
  teleport: false,
  inputs: step === 100 ? [chrStart] : [],
  targets: step === 106 ? [5, 5] : step === 107 ? [5, 6] : [5],
  pending: [71],
  stun: false,
});
function chrAfterHit() {
  let state = chrInitial(1, 99);
  for (let i = 100; i <= 106; i++) state = chrAdvance(state, chrTick(i)).state;
  return state;
}
it("steps at 20 Hz, restores after 106, and never reissues a contact", () => {
  expect(chrHz).toBe(20);
  let s = chrInitial(1, 99);
  const keys: string[] = [];
  for (let i = 100; i <= 106; i++) {
    const r = chrAdvance(s, chrTick(i));
    s = r.state;
    keys.push(...r.events.map(chrEventKey));
  }
  const snapshot = chrCheckpoint(s);
  let copy = chrRestore(JSON.parse(JSON.stringify(snapshot)));
  expect(copy).toEqual(s);
  expect(copy.action!.hits).not.toBe(s.action!.hits);
  expect(copy.aim).toEqual(chrStart.aim);
  expect(copy.action?.socket).toBe("hand0");
  expect(copy.pending).toEqual([71]);
  expect(copy.readyAt).toBe(114);
  for (let step = 107; step <= 115; step++) {
    expect(!!chrSweep(s)).toBe(step <= 108);
    const tick = chrTick(step);
    const a = chrAdvance(s, tick),
      b = chrAdvance(copy, tick);
    expect(b).toEqual(a);
    expect(b.events.map(chrEventKey)).toEqual(a.events.map(chrEventKey));
    keys.push(...b.events.map(chrEventKey));
    s = a.state;
    copy = b.state;
  }
  expect(keys).toEqual([
    "1/41/swing.ready/104/0",
    "1/41/swing.contact/106/5",
    "1/41/swing.contact/107/6",
    "1/41/swing.close/109/0",
    "1/41/swing.complete/114/0",
  ]);
  expect(copy.action?.socket).toBeNull();
  expect(snapshot.after.action?.hits).toEqual([5]);
});
it("stun wins over cancel and the opening contact, teleport is a one-step flag", () => {
  let s = chrInitial(1, 99);
  for (let i = 100; i <= 105; i++) s = chrAdvance(s, chrTick(i)).state;
  const r = chrAdvance(s, {
    ...chrTick(106),
    stun: true,
    teleport: true,
    inputs: [{ ...chrStart, seq: 42, request: "cancel" }],
  });
  expect(r.state.action?.cancelled).toBe("stun");
  expect(r.state.teleport).toBe(true);
  expect(r.events.map(chrEventKey)).toEqual(["1/41/swing.cancel/106/0"]);
  expect(chrSweep(r.state)).toBeNull();
  const t = chrAdvance(chrRestore(chrCheckpoint(r.state)), chrTick(107));
  expect(t.state.teleport).toBe(false);
  expect(t.events).toEqual([]);
});
it("rejects skipped ticks, replayed inputs, malformed checkpoints and oversized lists", () => {
  const state = chrAfterHit();
  expect(() => chrAdvance(state, chrTick(109))).toThrow();
  expect(() => chrAdvance(state, { ...chrTick(107), inputs: [chrStart] })).toThrow();
  expect(() => chrAdvance(state, { ...chrTick(107), targets: Array(9).fill(1) })).toThrow();
  expect(() => chrRestore({ version: 1, after: { ...state, position: [1.1, 0, 0] } })).toThrow();
  expect(() => chrRestore({ version: 1, after: { ...state, action: { ...state.action!, hits: [5, 5] } } })).toThrow();
  expect(state).toEqual(chrAfterHit());
});
function chrSize(obj: unknown) {
  const leaves = (v: unknown): number =>
    v === null || typeof v !== "object" ? 1 : Object.values(v).reduce((n, x) => n + leaves(x), 0);
  return [leaves(obj), new TextEncoder().encode(JSON.stringify(obj)).length];
}
it("counts fixture scalar fields and compact JSON bytes", () => {
  const hi = 2147483647,
    start = hi - 14;
  const large: ChrAccepted = { seq: hi - 7, request: "swing.v1", aim: [-1000000, -1000000, -1000000], equipment: hi };
  const tick: ChrTick = {
    ...chrTick(start),
    inputs: Array.from({ length: 8 }, (_, i) => ({ ...large, seq: large.seq + i, request: i ? "cancel" : "swing.v1" })),
    position: large.aim,
    velocity: [-100000, -100000, -100000],
    facing: 35999,
    posture: "crouching",
    support: hi,
    pending: Array(8).fill(hi),
    targets: Array(8).fill(hi),
  };
  let s = chrInitial(hi, start - 1);
  let largest;
  for (let i = 0; i <= 9; i++) {
    largest = chrAdvance(s, {
      ...tick,
      inputs: i === 0 ? [large] : [],
      step: start + i,
      targets: Array.from({ length: 8 }, (_, j) => hi - i * 8 - j),
    });
    s = largest.state;
    if (i === 8) break;
  }
  const max = chrAdvance(s, { ...tick, inputs: [{ ...large, seq: hi, request: "cancel" }], step: start + 9 }).state;
  expect(max.action?.hits.length).toBe(24);
  const typical = chrAfterHit(),
    event = chrAdvance(typical, chrTick(107)).events[0];
  const sizes = [
    chrStart,
    large,
    chrTick(100),
    tick,
    typical,
    max,
    chrCheckpoint(typical),
    chrCheckpoint(max),
    event,
    largest!.events[0],
    largest!.events,
  ].map(chrSize);
  expect(sizes).toEqual([
    [6, 64],
    [6, 97],
    [20, 230],
    [76, 1165],
    [27, 326],
    [57, 799],
    [28, 348],
    [58, 821],
    [5, 72],
    [5, 105],
    [40, 849],
  ]);
});

it("interpolates locally through north and resets on discontinuities", () => {
  const a = chrAfterHit(),
    b = chrAdvance(a, chrTick(107)).state;
  a.facing = 35900;
  b.facing = 100;
  b.position[0] = 1012;
  const out = { x: 0, y: 0, z: 0, yaw: 0 };
  expect(chrBetween(out, a, b, 0.5)).toBe(false);
  expect(out.x).toBeCloseTo(0.512);
  expect(out.yaw).toBeCloseTo(0);
  b.teleport = true;
  expect(chrBetween(out, a, b, 0.5)).toBe(true);
  expect(out.x).toBeCloseTo(1.012);
  b.teleport = false;
  b.step++;
  expect(chrBetween(out, a, b, 0.1)).toBe(true);
});
