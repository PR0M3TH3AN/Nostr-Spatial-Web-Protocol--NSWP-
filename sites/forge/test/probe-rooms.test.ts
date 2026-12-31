// The light that comes back in a room goes in through its openings and stops at its walls, its shutter and its stained glass. The same rooms
// and spots as room-openings.test.ts, which asks the room's own field: here it is the probes', which every world has.
import { expect, it, vi } from "vitest";
import * as T from "three";
import { roomPane, roomSkylight, roomFrame } from "../../../trials/forge-room-scene.mjs";
import { AirVolume } from "../src/air-volume.js";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { EditorPreview } from "../src/editor-preview.js";
import { site } from "../src/fx-data.js";
import { checked } from "../src/library.js";
import { LightingProbes } from "../src/lighting-probes.js";
import { across, high, byteOf, sight, siteAt, sites, type ProbeAnswer, type ProbeJob } from "../src/probe-field.js";
import { ProbeSolver } from "../src/probe-solve.js";
import type { Workshop } from "../src/fx.js";
import { lift, Motion } from "../src/timeline.js";

type At = readonly [number, number, number];
/** What fgProbeField reads at `p`, 16 cm off a face that looks along `lobe`: what comes back, and how much of the open sky is left. */
function sample({ probes: f }: ProbeJob, data: Uint8Array, p: At, lobe: number) {
  const axis = lobe >> 1, off = (lobe % 2 ? -1 : 1) * .25, first = siteAt(f, 0, 0), q = p.map((v, k) => (v + (k === axis ? (lobe % 2 ? -.16 : .16) : 0) - first[k]!) / f.pitch), g = q.map((v, k) => v + (k === axis ? off : 0));
  const cell = g.map(Math.floor), sum = [0, 0, 0, 0];
  let share = 0;
  // The cells the chip blends by itself, without asking who sees what.
  const smooth = data[byteOf(0, 6, cell[0]! + across * (cell[1]! + high * cell[2]!)) + 1]! >= 128;
  for (let i = 0; i < 8; i++) {
    const at = cell.map((v, k) => v + (i >> k & 1)), n = at[0]! + across * (at[1]! + high * at[2]!), sees = byteOf(0, 6, n);
    let w = 1;
    for (let k = 0; k < 3; k++) {
      if (smooth) { w *= 1 - Math.abs(g[k]! - at[k]!); continue; }
      const delta = g[k]! - at[k]!, v = q[k]! - at[k]!, s = sees + (v < 0 ? 2 : 0), reach = ((data[s]! + 256 * data[s + 1]!) >> 5 * k & 31) / sight;
      w *= (1 - Math.abs(delta)) * T.MathUtils.smoothstep(reach - Math.abs(v) + .09 / f.pitch, 0, .06);
    }
    share += w;
    for (let c = 0; c < 4; c++) sum[c]! += w * data[byteOf(0, lobe, n) + c]! / 255;
  }
  const [r, g_, b, open] = sum.map((v) => v / Math.max(share, .0001));
  return { rgb: [r! ** 2, g_! ** 2, b! ** 2], open: open!, share };
}

function page(recipe: ReturnType<typeof roomFrame>, fixtures = new Map<number, T.Object3D>()) {
  let time = 1;
  const clock = vi.spyOn(performance, "now").mockImplementation(() => time), jobs: ProbeJob[] = [];
  let answer: ((e: { data: ProbeAnswer }) => void) | undefined;
  vi.stubGlobal("document", { baseURI: "https://forge.test/" });
  vi.stubGlobal("Worker", class { set onmessage(f: typeof answer) { answer = f; } postMessage(j: ProbeJob) { jobs.push(j); } terminate() {} });
  const model = new T.Group(), b = new Blockout(new T.Scene(), model, groundMaterial()), studio = checked(recipe).studio!;
  b.apply(studio);
  const probes = new LightingProbes(new AirVolume()), p = new EditorPreview(), camera = new T.PerspectiveCamera(), fx = { fixtures, list: studio.effects ?? [] } as unknown as Workshop, solver = new ProbeSolver();
  camera.position.set(0, 1.7, 0); camera.updateMatrixWorld();
  let read = 0, data = new Uint8Array(0);
  return { jobs, fx,
    /** The page's own pictures for this long, with every question answered. */
    pass(ms: number, move?: () => void) {
      for (const end = time + ms; time < end;) {
        time += 50; move?.();
        probes.render(p, b, model, camera, true, false, undefined, 1, undefined, fx);
        for (; read < jobs.length; read++) { const said = solver.solve(jobs[read]!); data = said.data.slice(); answer!({ data: said }); }
      }
      return this;
    },
    /** Every place within these bounds that light comes to. */
    inside(half: number, low: number, top: number) {
      const f = jobs.at(-1)!.probes, lit: string[] = [];
      for (let i = 0; i < sites; i++) {
        const [x, y, z] = siteAt(f, 0, i);
        if (Math.abs(x) > half || Math.abs(z) > half || y < low || y > top) continue;
        for (let lobe = 0; lobe < 6; lobe++) { const k = byteOf(0, lobe, i); if (data.slice(k, k + 4).some(Boolean)) lit.push(`${x},${y},${z} ${lobe}`); }
      }
      return lit;
    },
    at: (spot: At, lobe = 2) => sample(jobs.at(-1)!, data, spot, lobe),
    end() { probes.here = false; probes.render(p, b, model, camera, true, false); clock.mockRestore(); vi.unstubAllGlobals(); },
  };
}
/** All that arrives there. */
const light = ({ rgb, open }: ReturnType<typeof sample>) => Math.max(...rgb, open);
const field = (recipe: ReturnType<typeof roomFrame>, fixtures?: Map<number, T.Object3D>) => { const it = page(recipe, fixtures); it.pass(1000); it.end(); return it; };

it("lets light through a roof's opening onto what is beneath, and none once it is closed", () => {
  const r = roomSkylight(), open = field(r);
  expect(light(open.at([0, .1, 0]))).toBeGreaterThan(.1);
  // The patch of sun on the floor lights the ceiling over it.
  expect(open.at([0, 3.1, 0], 3).rgb[1]).toBeGreaterThan(.1);
  r.studio.blocks.push({ ...r.studio.blocks[2]!, x: -750, z: -750, w: 1500, d: 1500 });
  const shut = field(r);
  // No place in it has any, not even one that looks right into a corner.
  expect(shut.inside(2.7, .1, 3)).toEqual([]);
  for (const [spot, lobe] of [[[0, .1, 0], 2], [[0, 3.1, 0], 3], [[-2.8, 1.5, 0], 0]] as const) expect(light(shut.at(spot, lobe))).toBe(0);
});

it("goes with the shutter: dark behind it, light once it stands open", () => {
  const shutter = new T.Mesh();
  shutter.position.set(0, 1.675, -2.83); shutter.scale.set(2.76, 1.82, .1);
  const motion = new Motion({ ...site("Gate"), track: { ...lift, dx: 2850, dy: 0 } }, shutter.position, shutter.rotation), it = page(roomFrame(true), new Map([[0, shutter]]));
  try {
    it.pass(1000);
    expect(light(it.at([0, .1, -2]))).toBe(0); expect(light(it.at([0, 3.1, -2], 3))).toBe(0);
    motion.update(3, true);
    it.pass(1500);
    expect(light(it.at([0, .1, -2]))).toBeGreaterThan(.1); expect(it.at([0, 3.1, -2], 3).rgb[1]).toBeGreaterThan(.02);
  } finally { it.end(); }
});

it("asks for a moving shutter when it rests, and now and then where it never does", () => {
  const shutter = new T.Mesh();
  shutter.position.set(0, 1.675, -2.83); shutter.scale.set(2.76, 1.82, .1);
  const it = page(roomFrame(true), new Map([[0, shutter]]));
  try {
    it.pass(1000); expect(it.jobs).toHaveLength(1);
    it.pass(1500, () => { shutter.position.x += .05; }); expect(it.jobs.length).toBeLessThan(3);
    const before = it.jobs.length;
    it.pass(1500); expect(it.jobs).toHaveLength(before + 1);
    it.pass(3000); expect(it.jobs).toHaveLength(before + 1);
    let t = 0;
    it.pass(12000, () => { shutter.position.x = Math.sin(t += .3); });
    expect(it.jobs.length - before - 1).toBeGreaterThanOrEqual(3); expect(it.jobs.length - before - 1).toBeLessThanOrEqual(5);
  } finally { it.end(); }
});

it("dyes the light that comes back through a stained pane, and not through a clear one", () => {
  const mesh = new T.Mesh();
  mesh.position.set(0, 1.675, -2.89); mesh.scale.set(2.7, 1.75, .1);
  const fixtures = new Map([[0, mesh]]), clear = field(roomPane("Clear"), fixtures), stained = field(roomPane(), fixtures);
  expect(clear.jobs[0]!.light.glass).toBeUndefined(); expect(stained.jobs[0]!.light.glass).toBeDefined();
  // The ceiling over the patch of sun.
  const a = clear.at([0, 3.1, -2], 3).rgb, b = stained.at([0, 3.1, -2], 3).rgb;
  expect(Math.max(...b)).toBeGreaterThan(.02);
  expect(Math.max(...b)).toBeLessThan(Math.max(...a) * .75);
  expect(Math.min(...b)).toBeGreaterThan(Math.min(...a) * .3);
});

/** Along the window, 5 mm apart: the wall beneath it, the wall above it, and the floor before it. */
function rows() {
  const frame = roomFrame(true);
  frame.studio.atmosphere.minutes = 960;
  return [frame, roomPane()].map((r) => {
    const fixture = new T.Mesh(), s = r.studio.effects![0]!;
    fixture.scale.set(s.w, s.h, s.d).multiplyScalar(.001);
    fixture.position.set(r === frame ? 2850 : s.x, s.y, s.z).multiplyScalar(.001);
    const { at } = field(r, new Map([[0, fixture]]));
    return ([[.38, -2.8, 4], [2.8, -2.8, 4], [.1, -2.74, 2]] as const).map(([y, z, lobe]) => Array.from({ length: 61 }, (_, i) => light(at([(i - 30) * .005, y, z], lobe))));
  });
}

it("goes smoothly along the wall beneath and above a window", () => {
  for (const [beneath, above, floor] of rows()) {
    for (const row of [beneath!, above!, floor!]) for (let i = 1; i < row.length; i++) expect(Math.abs(row[i]! - row[i - 1]!)).toBeLessThan(.01);
    expect(Math.min(...above!)).toBeGreaterThan(.01); expect(Math.min(...floor!)).toBeGreaterThan(.045);
  }
});

// The room's own field has it (room-openings.test.ts). The probes reckon with light that was thrown back once, and what that wall faces is lit
// only by light that was thrown back before: until they know a second time, it has the least that a room has and no more.
it("lights the wall beneath a window too", () => { for (const [beneath] of rows()) expect(Math.min(...beneath!)).toBeGreaterThan(.02); });

it("shows no edge of a cell on a wall, whichever way it is read there", () => {
  const { at } = field(roomFrame(true)), lines = [2, 1, 0].map((along) => Array.from({ length: 520 }, (_, i) => {
    const t = (i / 519 - .5) * 5.2, spot: At = along === 2 ? [-2.8, 1.62, t] : along === 1 ? [-2.8, 1.65 + t * .5, .37] : [t, 1.62, 2.8];
    return light(at(spot, along === 0 ? 5 : 0));
  }));
  // 1 cm (5 mm upwards) from one to the next.
  for (const line of lines) for (let i = 1; i < line.length; i++) expect(Math.abs(line[i]! - line[i - 1]!)).toBeLessThan(.012);
});

it("keeps the same exterior sky light on both sides of the fine probe transition under a gutter", () => {
  const r = roomFrame();
  r.studio.atmosphere.minutes = 1080;
  const piece = r.studio.blocks[1]!;
  r.studio.blocks.push(
    { ...piece, x:-2800, y:3860, z:3420, w:5600, h:110, d:360, thickness:100 },
    { ...piece, x:-1000, y:100, z:3000, w:150, h:2580, d:320, thickness:150 },
    { ...piece, x:480, y:1000, z:3000, w:2040, h:170, d:290, thickness:150 },
  );
  const walk = field(r), job = walk.jobs[0]!;
  expect(job.light.lamps).toHaveLength(0);
  expect(job.light.day).toBeDefined();
  // Outside the wall the sky is already present. Keep ordinary bounced light
  // in the reference and isolate only the daylight restored through windows.
  const plain = new ProbeSolver().solve({ ...job, light:{ ...job.light, day:undefined } }).data;
  for (const at of [[-1.5,1.5,3],[-.925,1.5,3.32],[1.5,1.085,3.29]] as const) {
    const near = walk.at(at,4), base = sample(job,plain,at,4);
    expect(near.share).toBeGreaterThan(.12);
    const gain = (z:number) => 1 - T.MathUtils.smoothstep(z-at[2]-.16,4.3,6);
    const extra = (z:number) => near.rgb.map((v,i) => (v-base.rgb[i]!)*gain(z));
    expect.soft(extra(7), String(at)).toEqual(extra(9.5));
  }
  // Daylight still reaches the inside of this very wall from the window opposite.
  expect(walk.at([0,1.5,2.8],5).rgb[1]).toBeGreaterThan(sample(job,plain,[0,1.5,2.8],5).rgb[1]!);
});
