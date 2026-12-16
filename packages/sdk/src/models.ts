/**
 * The pieces the reference places are made of, modelled with mesh.ts: the
 * doorway's frame, walls, furniture, and a few things to look at.
 *
 * Each is a function that adds itself to a builder, standing at the builder's
 * current place. So a whole room is still one mesh, however much is in it.
 * Sizes are in metres and match what a home layout expects (spec §4.5).
 */
import * as THREE from "three";
import type { Frame, MeshBuilder, P2, V3 } from "./mesh.js";
import type { Footprint, Seat } from "./solids.js";

import { MAIN_DOOR_SPRING, PORTAL_HEIGHT, PORTAL_SPRING as SPRING, PORTAL_WIDTH } from "./gate-size.js";
import { hypot } from "@nswp/core";

/** The doorway's opening, in metres. */
export { PORTAL_HEIGHT, PORTAL_WIDTH };

/**
 * The outline of the doorway's moulding, to sweep along a path: `hw` half its
 * width across the opening, `hd` half its depth, its corners cut by `bev`, and
 * a channel `c` to each side of the middle and `cd` deep let into its front and
 * its back. Paint it with `mouldingPaint`, which puts the light in the channels.
 */
export function mouldingProfile(hw: number, hd: number, bev: number, c: number, cd: number): P2[] {
  return [
    [-hw, -hd + bev], [-hw + bev, -hd], [-c, -hd], [-c, -hd + cd], [c, -hd + cd], [c, -hd], [hw - bev, -hd], [hw, -hd + bev],
    [hw, hd - bev], [hw - bev, hd], [c, hd], [c, hd - cd], [-c, hd - cd], [-c, hd], [-hw + bev, hd], [-hw, hd - bev],
  ];
}

export function mouldingPaint(side: number): { glow?: number; shade?: number } {
  if (side === 3 || side === 11) return { glow: 1 };
  if (side === 2 || side === 4 || side === 10 || side === 12) return { shade: 0.55 };
  if (side === 0 || side === 6 || side === 8 || side === 14) return { shade: 1.35 };
  return side === 15 ? { shade: 0.8 } : {};
}

/**
 * The doorway's frame: a moulding swept up one side, over the arch and down
 * the other, with a channel of light let into its face. It stands on two
 * blocks and a threshold, and has a keystone at the top.
 */
/**
 * A piece's footprint where the builder has placed it (`at`): its middle on the floor in the piece's own frame, its
 * size before it is turned, and its height, made into the builder's coordinates (solids.ts). For a builder at the
 * scene's origin, as a world's own is, that is where it stands in the world.
 */
function footprintOf(b: MeshBuilder, x: number, z: number, w: number, d: number, height: number): Footprint {
  const [px, , pz] = b.placedAt([x, 0, z]);
  const k = b.placedScale();
  const r = (n: number) => Math.round(n * 1000) / 1000;
  return { at: [r(px), r(pz)], w: r(w * k), d: r(d * k), facing: b.placedFacing(), height: r(height * k) };
}

export function addArchFrame(b: MeshBuilder): void {
  const hw = 0.09; // half the moulding's width, across the opening
  const hd = 0.11; // half its depth, front to back
  const bev = 0.028;
  const R = PORTAL_WIDTH / 2 + hw;
  const foot = 0.2;
  const profile = mouldingProfile(hw, hd, bev, 0.017, 0.022);
  const frames: Frame[] = [];
  let t = 0;
  const add = (p: V3, x: V3) => {
    const prev = frames[frames.length - 1];
    if (prev) t += hypot(p[0] - prev.p[0], p[1] - prev.p[1]);
    frames.push({ p, x, y: [0, 0, 1], t });
  };
  add([-R, foot, 0], [-1, 0, 0]);
  const STEPS = 30;
  for (let i = 0; i <= STEPS; i++) {
    const a = Math.PI - (i / STEPS) * Math.PI;
    add([Math.cos(a) * R, SPRING + Math.sin(a) * R, 0], [Math.cos(a), Math.sin(a), 0]);
  }
  add([R, foot, 0], [1, 0, 0]);
  b.sweep(profile, frames, mouldingPaint);

  // What it stands on: a block under each side, and a threshold between them with a line of light along its edge.
  for (const x of [-R, R]) {
    b.box([0.3, foot, 0.36], [x, foot / 2, 0], { bevel: 0.025, panel: { margin: 0.05, depth: 0.018, faces: "z+ z-" } });
    b.box([0.34, 0.03, 0.4], [x, foot + 0.005, 0], { bevel: 0.01, shade: 1.3 });
  }
  b.box([PORTAL_WIDTH + 0.02, 0.05, 0.42], [0, 0.025, 0], { bevel: 0.015 });
  b.line([-PORTAL_WIDTH / 2, 0.051, 0.17], [PORTAL_WIDTH / 2, 0.051, 0.17], 0.03, [0, 1, 0]);
  b.line([-PORTAL_WIDTH / 2, 0.051, -0.17], [PORTAL_WIDTH / 2, 0.051, -0.17], 0.03, [0, 1, 0]);

  // A block where each side's arch begins, and the keystone, marked with a point of light.
  for (const x of [-R, R]) b.box([0.24, 0.1, 0.28], [x, SPRING, 0], { bevel: 0.02, shade: 1.2 });
  const top = SPRING + R;
  b.box([0.24, 0.26, 0.28], [0, top + 0.02, 0], { bevel: 0.03, shade: 1.15 });
  for (const z of [0.141, -0.141])
    b.quad([0, top + 0.09, z], [0.05, top + 0.02, z], [0, top - 0.05, z], [-0.05, top + 0.02, z], { glow: 1 }, [0, 0, z > 0 ? 1 : -1]);
}

// The main place's door frame's measures, in metres (addMainDoorFrame).
const MD_HW = 0.09; // half the arch's moulding, across
const MD_HD = 0.12; // half its depth, front to back
const MD_R = PORTAL_WIDTH / 2 + MD_HW; // the arch's middle line
const MD_FOOT = 0.2;
const MD_WING_R = MD_R + MD_HW + 0.2; // the wings' middle line, outside the arch
const MD_WING_SPRING = 1.02;
const MD_WING_HW = 0.05;
const MD_WING_HD = 0.08;

/**
 * The door to the visitor's main place (main-door.ts; docs/plans/the-cyberspace-door.md): a round arch 1.25 times as
 * tall as the standard door's, its moulding with a line of neon round the opening front and back; a lower arch either
 * side like wings, curving in to meet its sides; three stepped spires on its crown, each with neon up its face; and
 * the blocks and threshold it stands on. Its lights are the alloy's: drawn in the door's warm neon.
 */
export function addMainDoorFrame(b: MeshBuilder): void {
  b.tone.set(0x323a44); // brushed steel: the neon carries the warmth
  // The arch: the standard door's moulding, swept up its taller sides and round its head.
  const arch: Frame[] = [];
  let t = 0;
  const add = (path: Frame[], p: V3, x: V3) => {
    const prev = path[path.length - 1];
    if (prev) t += Math.hypot(p[0] - prev.p[0], p[1] - prev.p[1]);
    path.push({ p, x, y: [0, 0, 1], t });
  };
  add(arch, [-MD_R, MD_FOOT, 0], [-1, 0, 0]);
  // 20 steps round the head: within 3 mm of round, at 1,144 triangles fewer than 32 made it a door of 3,000 (2026-12-15).
  const STEPS = 20;
  for (let i = 0; i <= STEPS; i++) {
    const a = Math.PI - (i / STEPS) * Math.PI;
    add(arch, [Math.cos(a) * MD_R, MAIN_DOOR_SPRING + Math.sin(a) * MD_R, 0], [Math.cos(a), Math.sin(a), 0]);
  }
  add(arch, [MD_R, MD_FOOT, 0], [1, 0, 0]);
  b.sweep(mouldingProfile(MD_HW, MD_HD, 0.028, 0.017, 0.022), arch, mouldingPaint);
  // An inner line of neon round the opening, front and back.
  for (const z of [MD_HD + 0.001, -MD_HD - 0.001]) {
    const r = PORTAL_WIDTH / 2 + 0.012;
    let prev: V3 = [-r, MD_FOOT, z];
    const lit = (to: V3) => {
      b.line(prev, to, 0.014, [0, 0, Math.sign(z)]);
      prev = to;
    };
    lit([-r, MAIN_DOOR_SPRING, z]);
    for (let i = 1; i <= STEPS; i++) {
      const a = Math.PI - (i / STEPS) * Math.PI;
      lit([Math.cos(a) * r, MAIN_DOOR_SPRING + Math.sin(a) * r, z]);
    }
    lit([r, MD_FOOT, z]);
  }
  // The wings: a lower arch either side, rising from the floor and curving in to meet the arch's side.
  const meet = Math.acos(-(MD_R + MD_HW) / MD_WING_R); // where the wing's middle line reaches the arch's outside
  for (const side of [-1, 1]) {
    // The left one is swept up from the floor and in; the right one, as the arch's own right side is, from the top down,
    // so that both face outward.
    const points: [V3, V3][] = [[[-MD_WING_R, 0.06, -0.02], [-1, 0, 0]]];
    // 8 steps up each wing's curve: within 7 mm of round.
    const W = 8;
    for (let i = 0; i <= W; i++) {
      const a = Math.PI - (i / W) * (Math.PI - meet);
      points.push([[Math.cos(a) * MD_WING_R, MD_WING_SPRING + Math.sin(a) * MD_WING_R, -0.02], [Math.cos(a), Math.sin(a), 0]]);
    }
    const placed = side < 0 ? points : points.map(([p, x]): [V3, V3] => [[-p[0], p[1], p[2]], [-x[0], x[1], x[2]]]).reverse();
    const wing: Frame[] = [];
    t = 0;
    for (const [p, x] of placed) add(wing, p, x);
    b.sweep(mouldingProfile(MD_WING_HW, MD_WING_HD, 0.016, 0.01, 0.014), wing, mouldingPaint);
    b.box([0.3, 0.06, 0.3], [side * MD_WING_R, 0.03, -0.02], { bevel: 0.012, shade: 1.2 });
  }
  // What the arch stands on: a block under each side, a threshold between them with a line of light along its edge.
  for (const x of [-MD_R, MD_R]) {
    b.box([0.3, MD_FOOT, 0.4], [x, MD_FOOT / 2, 0], { bevel: 0.025, panel: { margin: 0.05, depth: 0.018, faces: "z+ z-" } });
    b.box([0.34, 0.03, 0.44], [x, MD_FOOT + 0.005, 0], { bevel: 0.01, shade: 1.3 });
  }
  b.box([PORTAL_WIDTH + 0.02, 0.05, 0.46], [0, 0.025, 0], { bevel: 0.015 });
  for (const z of [0.19, -0.19]) b.line([-PORTAL_WIDTH / 2, 0.051, z], [PORTAL_WIDTH / 2, 0.051, z], 0.03, [0, 1, 0]);
  // Three stepped spires on the crown, the middle one tallest, each with a line of neon up its face.
  const crown = MAIN_DOOR_SPRING + MD_R + MD_HW;
  for (const [x, w, h] of [[-0.1, 0.05, 0.3], [0, 0.07, 0.46], [0.1, 0.05, 0.3]] as const) {
    b.box([w, h, 0.12], [x, crown - 0.05 + h / 2, 0], { bevel: 0.01, shade: 1.1 });
    for (const z of [0.0605, -0.0605]) b.line([x, crown - 0.02, z], [x, crown - 0.05 + h - 0.015, z], 0.012, [0, 0, Math.sign(z)]);
  }
}

/** A run of wall, `length` long and `height` high, standing along x with its face to +Z. Bays of panels between posts with a seam of light. */
export function addWall(b: MeshBuilder, length: number, height: number, o: { color?: THREE.ColorRepresentation } = {}): void {
  const bays = Math.max(1, Math.round(length / 2));
  const bay = length / bays;
  const paint = { color: o.color };
  b.box([length, 0.2, 0.3], [0, 0.1, 0], { ...paint, bevel: 0.03, shade: 1.15 });
  b.box([length, 0.14, 0.34], [0, height - 0.07, 0], { ...paint, bevel: 0.03, shade: 1.2 });
  b.line([-length / 2, 0.205, 0.13], [length / 2, 0.205, 0.13], 0.025, [0, 1, 0], { glow: 0.9 });
  for (let i = 0; i < bays; i++) {
    const x = -length / 2 + bay * (i + 0.5);
    b.box([bay - 0.16, height - 0.34, 0.16], [x, height / 2, 0], { ...paint, bevel: 0.02, panel: { margin: 0.16, depth: 0.035, faces: "z+" } });
    // A smaller panel within the first, and a short bar of light near the top of each bay.
    b.box([bay - 0.9, 0.05, 0.02], [x, height - 0.62, 0.062], { glow: 0.55 });
  }
  for (let i = 0; i <= bays; i++) {
    const x = -length / 2 + bay * i;
    b.box([0.16, height - 0.3, 0.26], [x, height / 2, 0.02], { ...paint, bevel: 0.025, shade: 1.1 });
    b.line([x, 0.24, 0.151], [x, height - 0.2, 0.151], 0.022, [0, 0, 1], { glow: 0.8 });
  }
}

/** A plinth for a thing on show. Returns its footprint (solids.ts), for a world to make solid. */
export function addPlinth(b: MeshBuilder): { footprint: Footprint } {
  b.box([0.7, 0.08, 0.7], [0, 0.04, 0], { bevel: 0.02, shade: 1.15 });
  b.box([0.54, 0.76, 0.54], [0, 0.46, 0], { bevel: 0.02, panel: { margin: 0.07, depth: 0.02 } });
  b.box([0.46, 0.04, 0.46], [0, 0.86, 0], { glow: 0.85 });
  b.box([0.66, 0.1, 0.66], [0, 0.95, 0], { bevel: 0.03, shade: 1.2 });
  return { footprint: footprintOf(b, 0, 0, 0.7, 0.7, 1) };
}

/** How long a kit bench is, left unsaid: two places. */
export const BENCH_LENGTH = 1.4;
/** The shortest and the longest a kit bench is made, in metres: one place, and a long row. */
export const BENCH_SHORTEST = 0.6;
export const BENCH_LONGEST = 12;
/** How far apart a bench's legs may be before it gets another pair under its middle. */
const BENCH_SPAN = 1.6;

/**
 * A bench with a slatted back, sat on facing +z in its own frame. Returns its footprint and its seat (solids.ts), where
 * the builder placed it: one place for every 0.6 m of its length (`SEAT_PLACE`), at its seat's height. `length` is
 * across, in metres (1.4 left out, which seats two; kept to 0.6 to 12): its slats, its glow and its legs follow it.
 * `back: false` leaves the back off, as an organ's or a piano's bench is: its legs all stop under the seat.
 */
export function addBench(b: MeshBuilder, soft: THREE.ColorRepresentation, options: { length?: number; back?: boolean } = {}): { footprint: Footprint; seat: Seat } {
  const back = options.back !== false;
  const r = (n: number) => Math.round(n * 1000) / 1000;
  const asked = options.length;
  const L = r(typeof asked === "number" && Number.isFinite(asked) ? Math.min(BENCH_LONGEST, Math.max(BENCH_SHORTEST, asked)) : BENCH_LENGTH);
  b.box([L, 0.07, 0.46], [0, 0.45, 0], { bevel: 0.02, color: soft });
  const glow = r(L / 2 - 0.04);
  b.line([-glow, 0.412, 0.2], [glow, 0.412, 0.2], 0.018, [0, -1, 0], { glow: 0.9 });
  // The back is on the far side, so someone sitting faces +Z like everything else: slats under a rail, 0.23 m apart.
  const slats = Math.max(2, Math.floor((L - 0.19) / 0.23 + 1e-9) + 1);
  if (back) {
    for (let i = 0; i < slats; i++) b.box([0.17, 0.3, 0.03], [r((i - (slats - 1) / 2) * 0.23), 0.69, -0.2], { bevel: 0.008, color: soft });
    b.box([L, 0.05, 0.06], [0, 0.88, -0.2], { bevel: 0.015, shade: 1.2 });
  }
  // A pair of legs at each end, and more under the middle of a long one.
  const end = r(L / 2 - 0.06);
  const pairs = Math.max(2, Math.ceil((2 * end) / BENCH_SPAN - 1e-9) + 1);
  for (let i = 0; i < pairs; i++) {
    const x = r(-end + (2 * end * i) / (pairs - 1));
    if (back) b.box([0.05, 0.86, 0.05], [x, 0.45, -0.2], { bevel: 0.012 });
    else b.box([0.05, 0.42, 0.05], [x, 0.21, -0.18], { bevel: 0.012 });
    b.box([0.05, 0.42, 0.05], [x, 0.21, 0.18], { bevel: 0.012 });
    b.box([0.06, 0.04, 0.46], [x, 0.02, 0], { bevel: 0.01, shade: 1.2 });
    b.box([0.05, 0.035, 0.36], [x, 0.4, 0], { bevel: 0.008 });
  }
  const [sx, sy, sz] = b.placedAt([0, 0.485, 0.03]);
  const k = b.placedScale();
  return { footprint: footprintOf(b, 0, -0.01, L, 0.48, back ? 0.9 : 0.5), seat: { at: [r(sx), r(sy), r(sz)], facing: b.placedFacing(), height: r(0.485 * k), w: r(L * k) } };
}

/** A tall stool's seat height by default: a double bass player's, perched to reach the strings standing up. */
export const STOOL_HEIGHT = 0.72;

/**
 * A tall stool, sat on facing +z in its own frame, in the kit's furniture's style: a square seat with its line of light
 * underneath, four legs and a ring to rest the feet on. `height` is its seat's top (0.72 m left out, kept to 0.45 to
 * 0.9). Returns its footprint and its seat (solids.ts), one place, as a bench does.
 */
export function addStool(b: MeshBuilder, soft: THREE.ColorRepresentation, options: { height?: number } = {}): { footprint: Footprint; seat: Seat } {
  const r = (n: number) => Math.round(n * 1000) / 1000;
  const asked = options.height;
  const h = r(typeof asked === "number" && Number.isFinite(asked) ? Math.min(0.9, Math.max(0.45, asked)) : STOOL_HEIGHT);
  b.box([0.38, 0.05, 0.38], [0, h - 0.025, 0], { bevel: 0.015, color: soft });
  b.line([-0.15, h - 0.056, 0.17], [0.15, h - 0.056, 0.17], 0.014, [0, -1, 0], { glow: 0.9 });
  for (const [x, z] of [[-0.15, -0.15], [0.15, -0.15], [-0.15, 0.15], [0.15, 0.15]] as const) b.box([0.04, h - 0.05, 0.04], [x, (h - 0.05) / 2, z], { bevel: 0.01 });
  // The footrest, a hand's width under a seated player's knee.
  const foot = r(Math.min(0.32, h - 0.3));
  b.box([0.34, 0.025, 0.03], [0, foot, 0.15], { bevel: 0.006, shade: 1.2 });
  b.box([0.34, 0.025, 0.03], [0, foot, -0.15], { bevel: 0.006, shade: 1.2 });
  b.box([0.03, 0.025, 0.34], [0.15, foot, 0], { bevel: 0.006, shade: 1.2 });
  b.box([0.03, 0.025, 0.34], [-0.15, foot, 0], { bevel: 0.006, shade: 1.2 });
  const [sx, sy, sz] = b.placedAt([0, h, 0]);
  const k = b.placedScale();
  return { footprint: footprintOf(b, 0, 0, 0.4, 0.4, h), seat: { at: [r(sx), r(sy), r(sz)], facing: b.placedFacing(), height: r(h * k), w: r(0.4 * k) } };
}

/** A table. Returns its footprint (solids.ts). */
export function addTable(b: MeshBuilder, soft: THREE.ColorRepresentation): { footprint: Footprint } {
  b.box([1.2, 0.05, 0.7], [0, 0.725, 0], { bevel: 0.018, color: soft });
  // A line of light let into the top, a hand's width in from the edge.
  const y = 0.751;
  const [x, z] = [0.5, 0.25];
  b.line([-x, y, z], [x, y, z], 0.014, [0, 1, 0]);
  b.line([x, y, z], [x, y, -z], 0.014, [0, 1, 0]);
  b.line([x, y, -z], [-x, y, -z], 0.014, [0, 1, 0]);
  b.line([-x, y, -z], [-x, y, z], 0.014, [0, 1, 0]);
  b.box([1.06, 0.07, 0.56], [0, 0.665, 0], { bevel: 0.012, shade: 0.8 });
  for (const [lx, lz] of [[-0.5, -0.24], [0.5, -0.24], [-0.5, 0.24], [0.5, 0.24]] as const)
    b.lathe([[0.022, 0], [0.03, 0.04], [0.04, 0.63]], [lx, 0, lz], 4, () => ({ shade: 1.1 }), { turn: Math.PI / 4 });
  return { footprint: footprintOf(b, 0, 0, 1.2, 0.7, 0.75) };
}

/** A standing lamp. Returns its footprint (solids.ts): its base. */
export function addLamp(b: MeshBuilder): { footprint: Footprint } {
  b.lathe([[0.21, 0], [0.21, 0.03], [0.1, 0.07], [0.035, 0.11]], [0, 0, 0], 8, (row) => ({ shade: row === 1 ? 1.3 : 1 }));
  b.lathe([[0.03, 0.11], [0.022, 1.42]], [0, 0, 0], 6);
  b.lathe([[0.022, 1.42], [0.15, 1.46], [0.15, 1.49], [0.13, 1.49]], [0, 0, 0], 8, () => ({ shade: 1.2 }));
  // The lantern: a cage of four ribs round a light, under a cap.
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    b.box([0.022, 0.3, 0.022], [Math.cos(a) * 0.13, 1.64, Math.sin(a) * 0.13], { bevel: 0.005 });
  }
  b.lathe([[0.001, 1.5], [0.085, 1.64], [0.001, 1.78]], [0, 0, 0], 4, () => ({ glow: 1 }), { turn: Math.PI / 4 });
  b.lathe([[0.16, 1.79], [0.16, 1.82], [0.06, 1.88], [0.001, 1.9]], [0, 0, 0], 8, () => ({ shade: 1.2 }));
  return { footprint: footprintOf(b, 0, 0, 0.42, 0.42, 1.9) };
}

/**
 * A planter with a spray of blades growing from it, their tips lit.
 * A plant in a pot. Returns its footprint (solids.ts): its pot.
 */
export function addPlant(b: MeshBuilder, soft: THREE.ColorRepresentation, seed = 1): { footprint: Footprint } {
  b.lathe([[0.17, 0], [0.25, 0.32], [0.27, 0.34], [0.27, 0.37], [0.22, 0.37]], [0, 0, 0], 4, (row) => ({ shade: row >= 2 ? 1.3 : 1 }), { turn: Math.PI / 4 });
  b.line([-0.2, 0.2, 0.211], [0.2, 0.2, 0.211], 0.016, [0, 0, 1], { glow: 0.7 });
  b.line([0.2, 0.2, -0.211], [-0.2, 0.2, -0.211], 0.016, [0, 0, -1], { glow: 0.7 });
  let s = seed * 9301 + 49297;
  const rand = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const blades = 11;
  for (let i = 0; i < blades; i++) {
    const turn = (i / blades) * Math.PI * 2 + rand() * 0.5;
    const lean = 0.18 + rand() * 0.75; // how far it falls outward
    const long = 0.55 + rand() * 0.5;
    const wide = 0.07 + rand() * 0.04;
    const [cx, cz] = [Math.cos(turn), Math.sin(turn)];
    const out = (d: number, h: number, side: number): V3 => [cx * d - cz * side, 0.37 + h, cz * d + cx * side];
    const base = out(0.05, 0, 0);
    const mid = long * 0.55;
    const [l, r] = [out(Math.sin(lean) * mid, Math.cos(lean) * mid, wide), out(Math.sin(lean) * mid, Math.cos(lean) * mid, -wide)];
    const keel = out(Math.sin(lean) * mid * 0.86, Math.cos(lean) * mid * 0.86 - 0.03, 0);
    const tip = out(Math.sin(lean * 1.25) * long, Math.cos(lean * 1.25) * long, 0);
    const up: V3 = [cx * Math.cos(lean), Math.sin(lean), cz * Math.cos(lean)];
    const down: V3 = [-up[0], -up[1], -up[2]];
    // Each blade is folded along its keel: two faces above, two below, and a lit tip.
    b.tri(base, l, keel, { color: soft, shade: 1.15 }, up);
    b.tri(base, keel, r, { color: soft, shade: 0.9 }, up);
    b.tri(l, tip, keel, { color: soft, shade: 1.3, glow: 0.12 }, up);
    b.tri(keel, tip, r, { color: soft, shade: 1.05, glow: 0.12 }, up);
    b.tri(base, l, keel, { color: soft, shade: 0.6 }, down);
    b.tri(base, keel, r, { color: soft, shade: 0.5 }, down);
    b.tri(l, tip, keel, { color: soft, shade: 0.7 }, down);
    b.tri(keel, tip, r, { color: soft, shade: 0.6 }, down);
  }
  return { footprint: footprintOf(b, 0, 0, 0.54, 0.54, 1) };
}

/** The border of a picture: `w` by `h` inside, centred on the builder's place, facing +Z. */
export function addPictureFrame(b: MeshBuilder, w: number, h: number): void {
  const bar = 0.07;
  b.box([w + bar * 2, bar, 0.06], [0, h / 2 + bar / 2, 0], { bevel: 0.014, shade: 1.15 });
  b.box([w + bar * 2, bar, 0.06], [0, -h / 2 - bar / 2, 0], { bevel: 0.014, shade: 1.15 });
  b.box([bar, h, 0.06], [-w / 2 - bar / 2, 0, 0], { bevel: 0.014, shade: 1.15 });
  b.box([bar, h, 0.06], [w / 2 + bar / 2, 0, 0], { bevel: 0.014, shade: 1.15 });
  b.box([w + 0.02, h + 0.02, 0.02], [0, 0, -0.02], { shade: 0.5 });
  b.line([-w / 2, -h / 2 - bar - 0.001, 0.02], [w / 2, -h / 2 - bar - 0.001, 0.02], 0.014, [0, -1, 0], { glow: 0.8 });
}

/** Frames for sweeping a profile round a closed curve. `at(u)` gives a point for u from 0 to 1. */
export function loopFrames(at: (u: number) => V3, steps: number): Frame[] {
  const pts = Array.from({ length: steps }, (_, i) => new THREE.Vector3(...at(i / steps)));
  const middle = pts.reduce((sum, p) => sum.add(p), new THREE.Vector3()).multiplyScalar(1 / steps);
  let length = 0;
  return pts.map((p, i) => {
    const next = pts[(i + 1) % steps]!;
    const prev = pts[(i + steps - 1) % steps]!;
    const tangent = next.clone().sub(prev).normalize();
    // Across the path: away from the middle of the whole curve, squared up to the direction of travel.
    const away = p.clone().sub(middle);
    const y = tangent.clone().cross(away).normalize();
    const x = y.clone().cross(tangent).normalize();
    if (i > 0) length += p.distanceTo(prev);
    return { p: [p.x, p.y, p.z], x: [x.x, x.y, x.z], y: [y.x, y.y, y.z], t: length };
  });
}

/** A flattened band, for a ribbon: `wide` across and `thick` through, with its edges eased and a seam of light along the outside. */
export function bandProfile(wide: number, thick: number): P2[] {
  const [w, t, e] = [wide / 2, thick / 2, Math.min(thick, wide) * 0.3];
  return [[-t, -w + e], [-t + e, -w], [t - e, -w], [t, -w + e], [t, -0.012], [t + 0.004, -0.012], [t + 0.004, 0.012], [t, 0.012], [t, w - e], [t - e, w], [-t + e, w], [-t, w - e]];
}

/** The metal a place's things are made of: a few shades up from its ground, so they stand out from it. */
export function metalTone(ground: THREE.ColorRepresentation): THREE.Color {
  return new THREE.Color(ground).multiplyScalar(2.4).lerp(new THREE.Color(0x16222e), 0.5);
}

/**
 * A ribbon tied in a knot, `size` across, centred on the builder's place, with
 * a seam of light round its outside. `p` and `q` choose the knot: 2 and 3 is a
 * trefoil, 2 and 5 a cinquefoil, 3 and 4 something busier.
 */
export function addKnot(b: MeshBuilder, size = 0.7, p = 2, q = 3): void {
  // A torus knot: p times round the hole while q times through it.
  const [R, r] = [1, 0.48];
  const k = size / (2 * (R + r));
  const frames = loopFrames((u) => {
    const t = u * Math.PI * 2;
    const out = R + r * Math.cos(q * t);
    return [out * Math.cos(p * t) * k, out * Math.sin(p * t) * k, r * Math.sin(q * t) * k * 1.3];
  }, 60 * Math.max(p, q));
  const wide = size * (q > 3 ? 0.1 : 0.14);
  b.sweep(bandProfile(wide, size * 0.04), frames, (side) => (side === 5 ? { glow: 1 } : side === 1 || side === 9 ? { shade: 1.35 } : side === 11 || side === 0 || side === 10 ? { shade: 0.75 } : {}), { loop: true });
}

/** Two ribbons winding round each other as they rise, `size` high, centred on the builder's place. */
export function addHelix(b: MeshBuilder, size = 0.8): void {
  const radius = size * 0.2;
  const turns = 1.5;
  const steps = 64;
  for (const start of [0, Math.PI]) {
    const frames: Frame[] = [];
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const a = start + u * turns * Math.PI * 2;
      // Thinner at the ends, so the pair closes to a point top and bottom.
      const out = radius * (0.25 + 0.75 * Math.sin(u * Math.PI));
      const x = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      const travel = new THREE.Vector3(-Math.sin(a) * out * turns * Math.PI * 2, size, Math.cos(a) * out * turns * Math.PI * 2).normalize();
      const y = travel.clone().cross(x).normalize();
      frames.push({ p: [x.x * out, size * (u - 0.5), x.z * out], x: [x.x, x.y, x.z], y: [y.x, y.y, y.z], t: u * size * 3 });
    }
    b.sweep(bandProfile(size * 0.1, size * 0.03), frames, (side) => (side === 5 ? { glow: 1 } : side === 1 || side === 9 ? { shade: 1.35 } : side >= 10 || side === 0 ? { shade: 0.7 } : {}));
  }
  // Rungs between them, every so often, each a bar of light.
  for (let i = 1; i < 9; i++) {
    const u = i / 9;
    const a = u * turns * Math.PI * 2;
    const out = radius * (0.25 + 0.75 * Math.sin(u * Math.PI));
    b.place(new THREE.Matrix4().makeRotationY(-a).setPosition(0, size * (u - 0.5), 0));
    b.box([out * 2, size * 0.012, size * 0.012], [0, 0, 0], { glow: 0.8 });
  }
  b.at();
}

/** Three hoops, one inside another and each tipped a different way, round a point of light. */
export function addGyro(b: MeshBuilder, size = 0.7): void {
  const hoops: [number, V3, V3][] = [
    [0.5, [1, 0, 0], [0, 1, 0]],
    [0.39, [0, 0, 1], [0.34, 0.94, 0]],
    [0.28, [0.8, 0, 0.6], [-0.3, 0.87, 0.4]],
  ];
  for (const [radius, e1raw, e2raw] of hoops) {
    const e1 = new THREE.Vector3(...e1raw).normalize();
    const n = e1.clone().cross(new THREE.Vector3(...e2raw)).normalize();
    const e2 = n.clone().cross(e1);
    const frames: Frame[] = [];
    const steps = 48;
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const out = e1.clone().multiplyScalar(Math.cos(a)).addScaledVector(e2, Math.sin(a));
      frames.push({ p: [out.x * radius * size, out.y * radius * size, out.z * radius * size], x: [out.x, out.y, out.z], y: [-n.x, -n.y, -n.z], t: a * radius * size });
    }
    b.sweep(bandProfile(size * 0.075, size * 0.03), frames, (side) => (side === 5 ? { glow: 1 } : side === 1 || side === 9 ? { shade: 1.35 } : side >= 10 || side === 0 ? { shade: 0.7 } : {}), { loop: true });
  }
  const r = size * 0.1;
  b.lathe([[0.0005, -r * 1.5], [r, 0], [0.0005, r * 1.5]], [0, 0, 0], 4, () => ({ glow: 0.9 }));
}

/** A cluster of crystals growing from one root, the tallest in the middle. About `size` high, standing on the builder's place. */
export function addCrystal(b: MeshBuilder, size = 0.8, seed = 1, at: V3 = [0, 0, 0], degrees = 0): void {
  let s = seed * 9301 + 49297;
  const rand = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const base = new THREE.Matrix4().makeRotationY(THREE.MathUtils.degToRad(degrees)).setPosition(...at);
  const shard = (lean: number, turn: number, long: number, thick: number, sides: number) => {
    const m = new THREE.Matrix4().makeRotationY(turn).multiply(new THREE.Matrix4().makeRotationZ(lean));
    b.place(base.clone().multiply(m));
    const lit = 0.1 + rand() * 0.15;
    b.lathe([[0.0005, 0], [thick, long * 0.1], [thick * 0.92, long * 0.72], [0.0005, long]], [0, 0, 0], sides, (row) => (row === 2 ? { shade: 1.5, glow: lit } : row === 0 ? { shade: 0.7 } : { shade: 0.95 + rand() * 0.3 }), { turn: rand() * 3 });
  };
  shard(0.04, 0, size, size * 0.13, 6);
  const more = 6;
  for (let i = 0; i < more; i++) shard(0.35 + rand() * 0.5, (i / more) * Math.PI * 2 + rand() * 0.6, size * (0.35 + rand() * 0.4), size * (0.05 + rand() * 0.045), 5);
}

/**
 * A tower of square frames, each turned a little further than the one below
 * and widest at the middle, so its corners draw four spirals. Every third
 * frame is lit. About `size` high, centred on the builder's place.
 */
export function addSpiral(b: MeshBuilder, size = 0.8): void {
  const count = 17;
  const bar = size * 0.02;
  for (let i = 0; i < count; i++) {
    const u = i / (count - 1);
    const half = size * (0.1 + 0.2 * Math.sin(u * Math.PI));
    b.place(new THREE.Matrix4().makeRotationY(u * 2.4).setPosition(0, size * (u - 0.5), 0));
    const lit = i % 3 === 1 ? { glow: 0.9 } : { bevel: bar * 0.3, shade: 1 + (i % 2) * 0.25 };
    for (const k of [1, -1]) {
      b.box([half * 2 + bar, bar, bar], [0, 0, k * half], lit);
      b.box([bar, bar, half * 2 - bar], [k * half, 0, 0], lit);
    }
  }
  // What holds them: a thin spine up the middle, and a point of light at each end.
  b.at();
  b.lathe([[size * 0.012, -size * 0.5], [size * 0.012, size * 0.5]], [0, 0, 0], 4);
  for (const k of [1, -1]) b.lathe([[0.0005, k * size * 0.5 - size * 0.05], [size * 0.035, k * size * 0.5], [0.0005, k * size * 0.5 + size * 0.05]], [0, 0, 0], 4, () => ({ glow: 1 }));
}

/**
 * A tree: a trunk that turns a little as it rises, and tiers of leaves, each
 * edged with light and lit a little from beneath, like a lantern. `leaf` is the leaves' colour.
 */
export function addTree(b: MeshBuilder, leaf: THREE.ColorRepresentation, seed = 1, tall = 2.4): void {
  let s = seed * 9301 + 49297;
  const rand = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const turn = rand() * Math.PI;
  b.lathe([[0.2, 0], [0.13, 0.22], [0.1, tall * 0.5], [0.07, tall]], [0, 0, 0], 6, (row) => ({ shade: row === 0 ? 1.2 : 0.9 }), { twist: 0.9, turn });
  // Roots: a few low fins where the trunk meets the ground.
  for (let i = 0; i < 3; i++) {
    const a = turn + (i / 3) * Math.PI * 2;
    const [cx, cz] = [Math.cos(a), Math.sin(a)];
    const side: V3 = [-cz * 0.05, 0, cx * 0.05];
    for (const k of [1, -1])
      b.tri([cx * 0.14 + side[0] * k, 0, cz * 0.14 + side[2] * k], [cx * 0.42, 0, cz * 0.42], [cx * 0.12, 0.3, cz * 0.12], { shade: k > 0 ? 1.1 : 0.8 }, [side[0] * k, 0.02, side[2] * k]);
  }
  const tiers = 3 + (seed % 2);
  let y = tall * 0.58;
  for (let i = 0; i < tiers; i++) {
    const u = i / tiers;
    const r = (1.02 - u * 0.7) * (0.9 + rand() * 0.2);
    const high = 0.62 - u * 0.12;
    b.lathe(
      [[r * 0.2, y + 0.06], [r, y], [r * 0.985, y + 0.035], [r * 0.42, y + high * 0.6], [0.03, y + high]],
      [0, 0, 0],
      7,
      (row) => (row === 0 ? { color: leaf, glow: 0.22, shade: 1.2 } : row === 1 ? { glow: 0.9 } : { color: leaf, shade: row === 2 ? 1 : 0.7 }),
      { turn: turn + i * 0.45 },
    );
    y += high * 0.62;
  }
  b.lathe([[0.0005, y + 0.16], [0.07, y + 0.27], [0.0005, y + 0.4]], [0, 0, 0], 4, () => ({ glow: 1 }), { turn });
}
