/**
 * The Cathedral (docs/plans/worlds-cathedral.md): a cyber cathedral whose form is the Sagrada Família's stone
 * forest, in black glass and light. A nave of branching columns, windows warm on the west and cool on the east, a
 * stage at the north for a choir and an orchestra, snow and fir trees outside the windows. It exists to be sat in and
 * listened in: the door is shut, every pew is the kit's seat (a lit cushion marks each place), and the hall rings for five seconds (its
 * world.json's `acoustics`, and a shorter echo at the front: ./acoustics.ts). No performers yet.
 *
 * Metres: x east, z south, y up; the middle of the hall is (0, 0). The way in is at the south, the stage at the north.
 * Everything is made by rule from the numbers below, so a device with less can be given fewer levels and the same hall.
 */
import * as THREE from "three";
import { MeshBuilder, type Paint } from "nswp-sdk/home";
import { startWorld } from "../../shared/world.js";
import { cutAcross } from "../../shared/cut-across.js";
import world from "../world.json";
import { FRONT, FRONT_LINE } from "./acoustics.js";
import { openChoir, type HallChoir } from "./choir.js";
import { hypot } from "@nswp/core";

type V3 = [number, number, number];

/** The hall: half its width, half its length, how high its walls stand and how high its ridge. */
const HALL = { x: 15, z: 30, wall: 15, ridge: 24 };
/**
 * Where the hall's big merged meshes are cut in two (`cut-across.ts`): a visitor near the stage, facing it, has the
 * nave behind them, and the piece beyond this line (38,577 triangles of 50,294) isn't drawn then. A stand at −14
 * still has it wholly behind; at −10 some of it is in view, and it is drawn.
 */
const HALL_CUT = -12;
/** The nave's columns: two rows at this x, one at each of these z. */
const ROW_X = 6;
const ROWS = [21, 14, 7, 0, -7, -14];
/** A window in each bay of both walls. */
const BAYS = [17.5, 10.5, 3.5, -3.5, -10.5, -17.5];
const WINDOW = { half: 1.8, sill: 1.2, open: 5, top: 14.2 };
/** The golden angle: what each branching turns by from the one before, and what a sunflower's seeds turn by. */
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
/** The stage: its risers' front edge, how deep and high each is, and where the orchestra's ground ends. */
const STAGE = { front: -24.35, deep: 1.1, rise: 0.3, risers: 4, wide: 14, pit: -18.3 };
/** The pews: the first row's z, how far apart, how many, and where each side's bench begins and ends across. */
const PEWS = { first: 16, apart: 2.2, rows: 11, from: 1.5, to: 5.5 };

const WARM = [0xff2fa0, 0xff3030, 0xff8a1f];
const COOL = [0x24e0ff, 0x2f6bff, 0x8a4dff];
const APSE = [0x9a4dff, 0xff5fd0];
const CYAN = 0x39e6ff;
/** What each bay's glass is cut by, south to north: all of them rules of growing things, and two bays left clear. */
const GLASS = ["honeycomb", "clear", "spiral", "leaf", "clear", "honeycomb"] as const;
const GOLD = 0xffe2a8;
/** Seats: so many to a pew, each this far across. */
const SEATS = 6;

/** A colour along a run of colours, 0 at the first and 1 at the last. */
const ramp = (stops: number[], k: number): THREE.Color => {
  const at = Math.min(0.9999, Math.max(0, k)) * (stops.length - 1);
  return new THREE.Color(stops[Math.floor(at)]!).lerp(new THREE.Color(stops[Math.floor(at) + 1]!), at - Math.floor(at));
};
/** How high the vault is over a place across the hall. */
const vault = (x: number): number => HALL.ridge - ((HALL.ridge - HALL.wall) * Math.abs(x)) / HALL.x;

/** A limb: a round bar from one point to another, as thick at each end as it is told. A trunk, a branch, a tube. */
function limb(b: MeshBuilder, from: THREE.Vector3, to: THREE.Vector3, r0: number, r1: number, sides: number, paint: (side: number) => Paint): void {
  const along = to.clone().sub(from).normalize();
  const u = Math.abs(along.x) > 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
  u.sub(along.clone().multiplyScalar(u.dot(along))).normalize();
  const v = along.clone().cross(u);
  const out = (s: number): THREE.Vector3 => u.clone().multiplyScalar(Math.cos((s / sides) * Math.PI * 2)).add(v.clone().multiplyScalar(Math.sin((s / sides) * Math.PI * 2)));
  const at = (p: THREE.Vector3, r: number, s: number): V3 => {
    const o = out(s);
    return [p.x + o.x * r, p.y + o.y * r, p.z + o.z * r];
  };
  for (let s = 0; s < sides; s++) {
    const o = out(s + 0.5);
    b.quad(at(from, r0, s), at(from, r0, s + 1), at(to, r1, s + 1), at(to, r1, s), paint(s), [o.x, o.y, o.z]);
  }
}

void startWorld({
  site: "cathedral",
  title: "The Cathedral",
  // Nothing carried is drawn or works in the hall (the owner, 2026-12-04: "lets disable items in the cathedral. So we
  // dont get distracting shootings with the dart gun lol"). It offers nothing to take, and what visitors carry stays in
  // their bag. It must be what the world's announcement says, and the build checks that it is.
  items: "none",
  // A great stone church: a five-second echo on every sound, as its world.json says (the visitor may turn it off).
  acoustics: world.acoustics,
  // No music of its own yet: the hall is for listening, and a piece for it is to be made and heard by the owner first.
  // Asking for none keeps it from asking for files it doesn't have; the kit's hum still plays, and every sound rings.
  sounds: { music: null },
  purpose: "A hall for music. Walk the nave to the stage at the far end, or press a pew to sit and listen. It is snowing outside.",
  palette: { ground: 0x05040a, accent: 0xff3fa8, text: "#ffe6f4" },
  // Inside a hall: no skyline, no figures among the stars. The kit's own lit ground is the hall's floor.
  environment: { skyline: false, constellations: false },
  entryPoints: { "main-entrance": { position: [0, 0, 25], yaw: 0, places: [{ position: [-1.2, 0, 25], yaw: 0 }, { position: [1.2, 0, 25], yaw: 0 }, { position: [-2.4, 0, 25], yaw: 0 }, { position: [2.4, 0, 25], yaw: 0 }, { position: [0, 0, 26.2], yaw: 0 }, { position: [-1.2, 0, 26.2], yaw: 0 }, { position: [1.2, 0, 26.2], yaw: 0 }] } },
  doors: [
    { to: "grove", label: "The Grove", position: [-10.5, 0, 26.5] },
    { to: "arcade", label: "The Arcade", position: [10.5, 0, 26.5] },
  ],
  middle: [0, 0],
  reach: 40,
  welcome: [-3.6, 2.6, 20.5],
  // The hall built with the kit cut in two there too (HALL_CUT).
  cutAcross: HALL_CUT,
  // In pieces, with a frame of the stars between, where someone waits behind them in a headset (`kit.pause`).
  async build(kit) {
    const hall = kit.builder;
    // Everything that glows in a colour of its own (glass, tubes, stars, marks): one mesh, lit by nothing, and drawn
    // a second time upside down under the floor as its reflection.
    const lights = new MeshBuilder().at();
    // What glows and is not mirrored: the cushions (a cushion lies on a bench, and the floor below sees the bench's
    // underside), and what is outside, the snowfield and the fir trees. Drawn in one with the lights (the kit's budget
    // of 50 draws at a desk and on a phone).
    const unmirrored = new MeshBuilder().at();
    hall.at();
    const dark: Paint = { shade: 0.62 };

    // ---- The walls, a window in each bay: open below to the snow, glass above, pointed as a parabola.
    const halfAt = (y: number): number => WINDOW.half * Math.sqrt(Math.max(0, 1 - (y - WINDOW.sill) / (WINDOW.top - WINDOW.sill + 0.4)));
    for (const side of [-1, 1]) {
      const X = side * HALL.x;
      const edges = [HALL.z, ...BAYS.flatMap((z) => [z + WINDOW.half, z - WINDOW.half]), -HALL.z];
      for (let i = 0; i < edges.length; i += 2) hall.box([0.6, HALL.wall, edges[i]! - edges[i + 1]!], [X, HALL.wall / 2, (edges[i]! + edges[i + 1]!) / 2], dark);
      BAYS.forEach((zc, bay) => {
        const kind = GLASS[bay]!;
        // A clear bay is open to the snow almost to its head; the rest are open only at the foot.
        const open = kind === "clear" ? 10.6 : WINDOW.open;
        const base = side < 0 ? WARM : COOL;
        const hue = (k: number, lift = 0): THREE.Color => ramp(base, bay / (BAYS.length - 1) + k * 0.25).lerp(new THREE.Color(0xffffff), lift);
        hall.box([0.6, WINDOW.sill, WINDOW.half * 2], [X, WINDOW.sill / 2, zc], dark);
        hall.box([0.6, HALL.wall - WINDOW.top, WINDOW.half * 2], [X, (HALL.wall + WINDOW.top) / 2, zc], dark);
        // What is wall beside the narrowing glass, set just behind it; then bars and transoms in the opening.
        hall.quad([X + side * 0.06, open, zc - WINDOW.half], [X + side * 0.06, open, zc + WINDOW.half], [X + side * 0.06, WINDOW.top, zc + WINDOW.half], [X + side * 0.06, WINDOW.top, zc - WINDOW.half], { shade: 0.45 }, [-side, 0, 0]);
        for (const dz of [-0.6, 0.6]) hall.box([0.14, open - WINDOW.sill, 0.06], [X, (open + WINDOW.sill) / 2, zc + dz], dark);
        for (let y = WINDOW.open; y <= open + 0.01; y += 2.8) hall.box([0.2, y > open - 0.1 ? 0.12 : 0.07, WINDOW.half * 2], [X, y, zc], y > open - 0.1 ? { glow: 0.5 } : dark);
        const [low, high] = [open + 0.12, WINDOW.top - 0.15];
        const within = (dz: number, y: number, margin: number): boolean => y > low && y < high && Math.abs(dz) < halfAt(y) - margin;
        const cell = (pts: [number, number][], color: THREE.Color): void => {
          // A cell of glass: a fan of triangles from its first corner, each corner given across (z) and up (y).
          for (let k = 1; k < pts.length - 1; k++) lights.tri([X, pts[0]![1], zc + pts[0]![0]], [X, pts[k]![1], zc + pts[k]![0]], [X, pts[k + 1]![1], zc + pts[k + 1]![0]], { color }, [-side, 0, 0]);
        };
        if (kind === "honeycomb" || kind === "clear") {
          // Honeycomb: six-sided cells in rows, each row set half a cell across from the last, as bees build.
          const r = 0.27;
          for (let row = 0; low + row * r * 1.5 < high; row++) for (let col = -8; col <= 8; col++) {
            const [dz, y] = [(col + (row % 2) * 0.5) * r * 1.732, low + r + row * r * 1.5];
            if (!within(dz, y, r * 0.8)) continue;
            const color = hue(((row * 3 + col * 5 + 60) % 9) / 9 - 0.5, 0).multiplyScalar(0.5 + 0.5 * (((row * 7 + col * 11 + 80) % 5) / 4));
            cell(Array.from({ length: 6 }, (_, k) => [dz + Math.sin((k / 6) * Math.PI * 2) * r * 0.9, y + Math.cos((k / 6) * Math.PI * 2) * r * 0.9] as [number, number]), color);
          }
        } else if (kind === "spiral") {
          // A sunflower's head the height of the window: each cell turned by the golden angle from the last.
          const mid = (low + high) / 2 - 1;
          for (let n = 1; n <= 420; n++) {
            const k = Math.sqrt(n / 420);
            const [dz, y] = [Math.cos(n * GOLDEN) * 4.6 * k, mid + Math.sin(n * GOLDEN) * 4.6 * k];
            const c = 0.07 + 0.11 * k;
            if (!within(dz, y, c)) continue;
            cell([[dz - c, y], [dz, y - c], [dz + c, y], [dz, y + c]], hue(k - 0.5, 0.35 * (1 - k)).multiplyScalar(0.55 + 0.45 * ((n % 5) / 4)));
          }
        } else {
          // A leaf: glass in bands, and over it a midrib with veins leaving it by turns, each vein with veins of its own.
          const bands = 14;
          for (let k = 0; k < bands; k++) {
            const [y0, y1] = [low + ((high - low) * k) / bands, low + ((high - low) * (k + 1)) / bands];
            for (const half of [-1, 1]) cell([[0, y0], [half * halfAt(y0), y0], [half * Math.max(0, halfAt(y1)), y1], [0, y1]], hue(k / bands - 0.5).multiplyScalar(0.6 + 0.4 * (((k * 3 + (half > 0 ? 1 : 0)) % 4) / 3)));
          }
          const vein = (dz: number, y: number, turn: number, long: number, deep: number): void => {
            const [dz1, y1] = [dz + Math.sin(turn) * long, y + Math.cos(turn) * long];
            if (!within(dz1, y1, 0.02)) return;
            hall.line([X - side * 0.03, y, zc + dz], [X - side * 0.03, y1, zc + dz1], 0.03 + deep * 0.025, [-side, 0, 0], { glow: 0, shade: 0.35 });
            if (deep > 0) for (const way of [-1, 1]) vein(dz + (dz1 - dz) * 0.6, y + (y1 - y) * 0.6, turn + way * 0.75, long * 0.55, deep - 1);
          };
          hall.line([X - side * 0.03, low, zc], [X - side * 0.03, high, zc], 0.09, [-side, 0, 0], { glow: 0, shade: 0.35 });
          for (let y = low + 0.5; y < high - 1; y += 1.05) for (const way of [-1, 1]) vein(0, y, way * 0.95, 1.5, 2);
        }
      });
    }
    // The south wall, whole: the doors in it are shut and stay shut (the owner, 2026-12-04: "no way to get to the
    // outside. Keep the front door closed"). A tree of light grows across both leaves, each bough splitting in two.
    hall.box([HALL.x * 2, HALL.wall, 0.6], [0, HALL.wall / 2, HALL.z], dark);
    const doorZ = HALL.z - 0.44;
    for (const s2 of [-1, 1]) hall.box([1.55, 4.6, 0.14], [s2 * 0.8, 2.3, HALL.z - 0.37], { bevel: 0.03, shade: 1.25 });
    const bough = (x: number, y: number, turn: number, long: number, deep: number): void => {
      const [x1, y1] = [x + Math.sin(turn) * long, y + Math.cos(turn) * long];
      lights.line([x, y, doorZ], [x1, y1, doorZ], 0.012 + deep * 0.012, [0, 0, -1], { glow: 0, color: new THREE.Color(GOLD).lerp(new THREE.Color(0xff3fa8), 1 - deep / 6) });
      if (deep > 0) for (const way of [-1, 1]) bough(x1, y1, turn + way * (0.42 + 0.05 * deep), long * 0.72, deep - 1);
    };
    bough(0, 0.25, 0, 1.25, 6);
    for (let k = 0; k <= 20; k++) {
      // The doorway's arch, pointed as the windows are.
      const at = (j: number): [number, number] => [1.75 * Math.sqrt(Math.max(0, 1 - j / 20.5)), 0.1 + (5.3 * j) / 20];
      if (k === 20) break;
      const [[w0, y0], [w1, y1]] = [at(k), at(k + 1)];
      for (const s2 of [-1, 1]) lights.line([s2 * w0, y0, doorZ + 0.1], [s2 * w1, y1, doorZ + 0.1], 0.05, [0, 0, -1], { glow: 0, color: new THREE.Color(0xff3fa8).multiplyScalar(0.8) });
    }
    hall.box([HALL.x * 2, HALL.wall, 0.6], [0, HALL.wall / 2, -HALL.z], dark);
    for (const z of [HALL.z, -HALL.z]) hall.tri([-HALL.x, HALL.wall, z], [HALL.x, HALL.wall, z], [0, HALL.ridge, z], { shade: 0.45 }, [0, 0, -Math.sign(z)]);
    for (const side of [-1, 1]) hall.quad([side * HALL.x, HALL.wall, HALL.z], [side * HALL.x, HALL.wall, -HALL.z], [0, HALL.ridge, -HALL.z], [0, HALL.ridge, HALL.z], { shade: 0.3 }, [-side, -1, 0]);

    await kit.pause();
    // ---- The trees: a trunk with four tubes of light, a boss where it splits, and four branches turned by the
    // golden angle from the tree before. One level of branching here; the rule takes more.
    const trees: [number, number][] = [];
    ROWS.forEach((z, row) => {
      for (const side of [-1, 1]) {
        const x = side * ROW_X;
        const index = row * 2 + (side > 0 ? 1 : 0);
        trees.push([x, z]);
        const foot = new THREE.Vector3(x, 0, z);
        const split = new THREE.Vector3(x - side * 0.25, 9, z);
        limb(hall, foot, split, 0.55, 0.42, 12, (s) => ({ shade: 0.85 + (s % 2) * 0.2 }));
        hall.lathe([[0.78, 0], [0.78, 0.12], [0.6, 0.3], [0.56, 0.42]], [x, 0, z], 12, (r) => (r === 1 ? { glow: 0.7 } : { shade: 1 }));
        hall.lathe([[0.42, -0.5], [0.66, -0.12], [0.66, 0.12], [0.4, 0.5]], [split.x, split.y, split.z], 10, (r) => (r === 1 ? { glow: 0.85 } : { shade: 1.1 }));
        for (let k = 0; k < 4; k++) {
          const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
          const off = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
          limb(lights, foot.clone().addScaledVector(off, 0.58).setY(0.5), split.clone().addScaledVector(off, 0.45).setY(8.4), 0.035, 0.03, 4, () => ({ color: CYAN }));
        }
        // A thread of light winds up the trunk, one way on this tree and the other on the next.
        const wind = index % 2 ? 1 : -1;
        let last: THREE.Vector3 | null = null;
        for (let n = 0; n <= 30; n++) {
          const t = n / 30;
          const middle = foot.clone().lerp(split, t).setY(0.6 + t * 7.9);
          const a = wind * t * Math.PI * 5 + index;
          const at = middle.add(new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(0.585 - t * 0.13));
          if (last) limb(lights, last, at, 0.02, 0.02, 3, () => ({ color: new THREE.Color(0xff3fa8).multiplyScalar(0.85) }));
          last = at;
        }
        for (let k = 0; k < 4; k++) {
          const a = index * GOLDEN + (k / 4) * Math.PI * 2;
          const lean = 0.42;
          const tip = split.clone().add(new THREE.Vector3(Math.cos(a) * Math.sin(lean), Math.cos(lean), Math.sin(a) * Math.sin(lean)).multiplyScalar(7.4));
          limb(hall, split, tip, 0.3, 0.16, 8, (s) => ({ shade: 0.85 + (s % 2) * 0.2 }));
          hall.lathe([[0.16, -0.2], [0.27, -0.05], [0.27, 0.05], [0.12, 0.2]], [tip.x, tip.y, tip.z], 6, (r) => (r === 1 ? { glow: 0.85 } : { shade: 1.1 }));
          // Each branch splits again, into three twigs that reach the vault, with a lamp where each arrives.
          for (let j = 0; j < 3; j++) {
            const a2 = a + (j - 1) * 1.15 + GOLDEN * k;
            const tx = Math.max(-HALL.x + 0.9, Math.min(HALL.x - 0.9, tip.x + Math.cos(a2) * 1.9));
            const end = new THREE.Vector3(tx, vault(tx) - 0.12, tip.z + Math.sin(a2) * 1.9);
            limb(hall, tip, end, 0.14, 0.06, 6, (s) => ({ shade: 0.85 + (s % 2) * 0.2 }));
            lights.lathe([[0.0005, -0.3], [0.11, -0.12], [0.0005, 0]], [end.x, end.y, end.z], 4, () => ({ color: CYAN }));
          }
        }
        // Where the tree meets the vault: a rosette of cells set as a sunflower's seeds are, pale at its eye and
        // running through cyan and violet to magenta at its rim, lying on the vault's slope.
        const cells = 120;
        for (let n = 1; n <= cells; n++) {
          const k = Math.sqrt(n / cells);
          const [px, pz] = [x + Math.cos(n * GOLDEN + index) * 3.7 * k, z + Math.sin(n * GOLDEN + index) * 3.7 * k];
          if (Math.abs(px) > HALL.x - 0.4) continue;
          const c = 0.08 + 0.17 * k;
          const on = (qx: number, qz: number): V3 => [qx, vault(qx) - 0.1, qz];
          lights.quad(on(px - c, pz), on(px, pz - c), on(px + c, pz), on(px, pz + c), { color: ramp([GOLD, CYAN, 0x8a4dff, 0xff3fa8], k).multiplyScalar(0.65 + 0.35 * ((n % 4) / 3)) }, [0, -1, 0]);
        }
      }
    });
    await kit.pause();
    // ---- The vault's ribs: a line of light along the ridge, an arch over every column and every window, and
    // between them a net of crossing ribs, as a leaf's veins cross between its midrib and its edge.
    const under = (x: number, z: number): V3 => [x, vault(x) - 0.07, z];
    lights.line(under(0, HALL.z - 0.4), under(0, -HALL.z + 0.4), 0.14, [0, -1, 0], { glow: 0, color: new THREE.Color(0xff3fa8) });
    for (const side of [-1, 1]) {
      const face: V3 = [-side * 0.5, -1, 0];
      for (const z of [...ROWS, ...BAYS]) lights.line(under(side * (HALL.x - 0.35), z), under(0, z), ROWS.includes(z) ? 0.09 : 0.05, face, { glow: 0, color: new THREE.Color(CYAN).multiplyScalar(ROWS.includes(z) ? 0.8 : 0.5) });
      for (let z = -HALL.z + 2; z <= HALL.z - 2; z += 3.5) for (const way of [-1, 1]) {
        const to = z + way * 3.5;
        if (Math.abs(to) > HALL.z - 0.4) continue;
        lights.line(under(side * (HALL.x - 0.35), z), under(0, to), 0.04, face, { glow: 0, color: new THREE.Color(0x8a4dff).multiplyScalar(0.6) });
      }
    }
    // A small sunflower on the ridge over every bay.
    for (const [i, zc] of BAYS.entries()) for (let n = 1; n <= 40; n++) {
      const k = Math.sqrt(n / 40);
      const [px, pz] = [Math.cos(n * GOLDEN + i) * 1.3 * k, zc + Math.sin(n * GOLDEN + i) * 1.3 * k];
      const c = 0.06 + 0.08 * k;
      lights.quad(under(px - c, pz), under(px, pz - c), under(px + c, pz), under(px, pz + c), { color: ramp([GOLD, 0xff8a1f, 0xff3fa8], k) }, [0, -1, 0]);
    }
    // ---- Against each pier of the walls, a slim half-tree with a tube of light, fanning to the aisle's vault.
    for (const side of [-1, 1]) for (const z of [...ROWS, -21]) {
      const X = side * (HALL.x - 0.62);
      const [foot, top] = [new THREE.Vector3(X, 0, z), new THREE.Vector3(X - side * 0.1, 8.2, z)];
      limb(hall, foot, top, 0.3, 0.22, 8, (s2) => ({ shade: 0.85 + (s2 % 2) * 0.2 }));
      limb(lights, new THREE.Vector3(X - side * 0.33, 0.5, z), new THREE.Vector3(X - side * 0.36, 7.8, z), 0.03, 0.03, 4, () => ({ color: CYAN }));
      for (const dz of [-2.3, 0, 2.3]) {
        const tx = X - side * (dz ? 2.2 : 3.4);
        limb(hall, top, new THREE.Vector3(tx, vault(tx) - 0.1, z + dz), 0.16, 0.06, 6, (s2) => ({ shade: 0.85 + (s2 % 2) * 0.2 }));
      }
    }

    await kit.pause();
    // ---- The floor is the kit's own lit ground. Down the nave, two lines of light to the stage.
    // Down the nave, a carpet of circuit inlaid in it: two rails and a spine, and from the spine traces that leave by
    // turns to one side and the other, each running out at a slant, along, and out again to a pad, and each bearing a
    // smaller one of its own. The same rule as a branch, held flat and square.
    const [carpetS, carpetN, rail] = [HALL.z - 1.2, STAGE.pit + 0.7, 1.3];
    const trace = (a: [number, number], b: [number, number], wide: number, glow: number): void => hall.line([a[0], 0.012, a[1]], [b[0], 0.012, b[1]], wide, [0, 1, 0], { glow });
    const pad = ([x, z]: [number, number], r: number): void => hall.quad([x - r, 0.013, z], [x, 0.013, z - r], [x + r, 0.013, z], [x, 0.013, z + r], { glow: 1 }, [0, 1, 0]);
    for (const x of [-rail, 0, rail]) trace([x, carpetS], [x, carpetN], x ? 0.045 : 0.07, x ? 0.6 : 0.9);
    for (let i = 0, z = carpetS - 0.7; z > carpetN + 2; i++, z -= 0.92) {
      const way = i % 2 ? 1 : -1;
      const out = 0.26 + ((i * 7) % 5) * 0.08;
      const run = 0.4 + ((i * 3) % 4) * 0.2;
      const reach = Math.min(rail - 0.14, out + 0.3 + ((i * 5) % 3) * 0.2);
      const p1: [number, number] = [way * out, z - out];
      const p2: [number, number] = [way * out, z - out - run];
      const p3: [number, number] = [way * reach, z - out - run - (reach - out)];
      trace([0, z], p1, 0.03, 0.8);
      trace(p1, p2, 0.03, 0.8);
      trace(p2, p3, 0.03, 0.8);
      pad(p3, 0.07);
      const p4: [number, number] = [way * Math.max(0.1, out - 0.16), p2[1] - 0.16 - ((i * 2) % 3) * 0.1];
      trace(p2, p4, 0.02, 0.55);
      pad(p4, 0.045);
    }
    await kit.pause();
    // From them a vein runs to each tree's foot, and smaller veins leave each of those, as in a leaf.
    for (const [x, z] of trees) {
      const s2 = Math.sign(x);
      const [from, to]: [V3, V3] = [[s2 * 0.4, 0.012, z + 2.4], [x - s2 * 0.85, 0.012, z]];
      hall.line(from, to, 0.04, [0, 1, 0], { glow: 0.55 });
      for (const t of [0.35, 0.65]) for (const way of [-1, 1]) {
        const at: V3 = [from[0] + (to[0] - from[0]) * t, 0.012, from[2] + (to[2] - from[2]) * t];
        hall.line(at, [at[0] + s2 * 0.7, 0.012, at[2] + way * 0.9], 0.025, [0, 1, 0], { glow: 0.4 });
      }
    }
    // Before the stage, where the pews end: a sunflower of light set in the floor.
    for (let n = 1; n <= 233; n++) {
      const k = Math.sqrt(n / 233);
      const [px, pz] = [Math.cos(n * GOLDEN) * 2.9 * k, -12.2 + Math.sin(n * GOLDEN) * 2.9 * k];
      const c = 0.035 + 0.075 * k;
      hall.quad([px - c, 0.012, pz], [px, 0.012, pz - c], [px + c, 0.012, pz], [px, 0.012, pz + c], { glow: 0.35 + 0.6 * (1 - k) }, [0, 1, 0]);
    }

    await kit.pause();
    // ---- The front: four risers for a choir, an orchestra's ground before them, a conductor's stand, places marked.
    // Laid out to the agents session's stage format (rows with how far back and how high, +z toward the audience);
    // no performers stand here yet.
    for (let k = 0; k < STAGE.risers; k++) {
      const top = STAGE.rise * (k + 1);
      const zc = STAGE.front - STAGE.deep / 2 - k * STAGE.deep;
      const wide = STAGE.wide + k * 0.66;
      hall.box([wide, top, STAGE.deep], [0, top / 2, zc], { bevel: 0.02, shade: 1.1 });
      hall.line([-wide / 2, top + 0.004, zc + STAGE.deep / 2 - 0.05], [wide / 2, top + 0.004, zc + STAGE.deep / 2 - 0.05], 0.05, [0, 1, 0], { glow: 0.7 });
      // A footlight along each riser's face.
      lights.line([-wide / 2 + 0.2, top - 0.13, zc + STAGE.deep / 2 + 0.012], [wide / 2 - 0.2, top - 0.13, zc + STAGE.deep / 2 + 0.012], 0.05, [0, 0, 1], { glow: 0, color: new THREE.Color(GOLD).multiplyScalar(0.8) });
      // Twelve places to begin with: six on each of the second and third risers (one up from the first, so the band
      // before them hides no one), the back row between the front's.
      const marks = k === 1 ? [-4.4, -2.64, -0.88, 0.88, 2.64, 4.4] : k === 2 ? [-3.52, -1.98, -0.44, 0.44, 1.98, 3.52] : [];
      for (const x of marks) lights.lathe([[0.2, top + 0.01], [0.13, top + 0.01]], [x, 0, zc], 10, () => ({ color: new THREE.Color(GOLD) }));
    }
    // Where sixty would be: a choir of forty across the four risers, and an orchestra of nineteen in three arcs before
    // the conductor. Faint marks, so the stage can be read before anyone stands on it.
    [9, 10, 10, 11].forEach((count, k) => {
      const top = STAGE.rise * (k + 1) + 0.012;
      const zc = STAGE.front - STAGE.deep / 2 - k * STAGE.deep + 0.25;
      const wide = STAGE.wide + k * 0.66 - 1.6;
      for (let i = 0; i < count; i++) {
        const x = -wide / 2 + (wide * i) / (count - 1);
        lights.quad([x - 0.07, top, zc], [x, top, zc - 0.07], [x + 0.07, top, zc], [x, top, zc + 0.07], { color: new THREE.Color(0x8a4dff).multiplyScalar(0.7) }, [0, 1, 0]);
      }
    });
    [[2.3, 5], [3.5, 6], [4.7, 8]].forEach(([r, count]) => {
      for (let i = 0; i < count!; i++) {
        const a = -1.05 + (2.1 * i) / (count! - 1);
        const [x, z] = [Math.sin(a) * r!, STAGE.pit + 0.9 - Math.cos(a) * r!];
        lights.quad([x - 0.09, 0.014, z], [x, 0.014, z - 0.09], [x + 0.09, 0.014, z], [x, 0.014, z + 0.09], { color: new THREE.Color(CYAN).multiplyScalar(0.55) }, [0, 1, 0]);
      }
    });
    for (const [a, b] of [[[-7, STAGE.front], [-7, STAGE.pit]], [[-7, STAGE.pit], [7, STAGE.pit]], [[7, STAGE.pit], [7, STAGE.front]]] as const) hall.line([a[0], 0.012, a[1]], [b[0], 0.012, b[1]], 0.04, [0, 1, 0], { glow: 0.4 });
    hall.box([1.1, 0.25, 1.1], [0, 0.125, STAGE.pit + 0.9], { bevel: 0.03, glow: 0.15 });
    // The window behind the choir, violet and pink, and above it a rose of cells set as a sunflower's seeds are.
    {
      const [z, half, sill, top] = [-HALL.z + 0.34, 2.5, 2.4, 16.5];
      const bands = 12;
      for (let k = 0; k < bands; k++) {
        const [y0, y1] = [sill + ((top - sill) * k) / bands, sill + ((top - sill) * (k + 1)) / bands - 0.07];
        const w = (y: number) => half * Math.sqrt(Math.max(0, 1 - (y - sill) / (top - sill + 0.5)));
        for (const s of [-1, 1]) lights.quad([s * 0.08, y0, z], [s * w(y0), y0, z], [s * Math.max(0.08, w(y1)), y1, z], [s * 0.08, y1, z], { color: ramp(APSE, (k % 4) / 3).multiplyScalar(0.7 + 0.3 * ((k * 3) % 4) / 3) }, [0, 0, 1]);
      }
      // Round the window an arch of gold; from its head, rays; either side, pipes of light stepping down, as an organ's.
      const w = (y: number) => half * Math.sqrt(Math.max(0, 1 - (y - sill) / (top - sill + 0.5)));
      for (let k = 0; k < 24; k++) {
        const [y0, y1] = [sill + ((top - sill + 0.3) * k) / 24, sill + ((top - sill + 0.3) * (k + 1)) / 24];
        for (const s2 of [-1, 1]) lights.line([s2 * (w(y0) + 0.28), y0, z], [s2 * (Math.max(0, w(y1)) + 0.28), y1, z], 0.07, [0, 0, 1], { glow: 0, color: new THREE.Color(GOLD).multiplyScalar(0.85) });
      }
      for (let k = 0; k < 17; k++) {
        const a = Math.PI * (0.08 + (0.84 * k) / 16);
        const [r0, r1] = [3.1, 5.2 + (k % 2) * 1.5];
        lights.line([Math.cos(a) * r0, 13.2 + Math.sin(a) * r0 * 0.75, z], [Math.cos(a) * r1, 13.2 + Math.sin(a) * r1 * 0.75, z], 0.035, [0, 0, 1], { glow: 0, color: new THREE.Color(0x8a4dff).multiplyScalar(0.55) });
      }
      for (const s2 of [-1, 1]) for (let i = 0; i < 10; i++) {
        const x = s2 * (4 + i * 0.86);
        const tall = 12.4 - i * 0.85 - (i % 2) * 0.5;
        limb(lights, new THREE.Vector3(x, 2.3, z + 0.2), new THREE.Vector3(x, tall, z + 0.2), 0.13, 0.13, 6, (f) => ({ color: ramp([CYAN, 0x2f6bff, 0x8a4dff], i / 9).multiplyScalar(f % 2 ? 0.34 : 0.6) }));
        lights.lathe([[0.0005, -0.22], [0.13, 0]], [x, tall + 0.22, z + 0.2], 6, () => ({ color: GOLD }));
      }
      // A rose at each end of the hall, each a sunflower's head: violet and pink over the choir, warm over the door.
      for (const [rz, face, stops] of [[z, 1, [APSE[1]!, APSE[0]!, CYAN]], [HALL.z - 0.34, -1, [GOLD, 0xff8a1f, 0xff2fa0]]] as [number, number, number[]][]) {
        const cells = 233;
        for (let n = 1; n <= cells; n++) {
          const r = 2.15 * Math.sqrt(n / cells);
          const [cx, cy] = [Math.cos(n * GOLDEN) * r, 19.3 + Math.sin(n * GOLDEN) * r];
          const c = 0.05 + 0.06 * Math.sqrt(n / cells);
          lights.quad([cx - c, cy, rz], [cx, cy - c, rz], [cx + c, cy, rz], [cx, cy + c, rz], { color: ramp(stops, (n % 21) / 20).multiplyScalar(0.7 + 0.3 * ((n % 3) / 2)) }, [0, 0, face]);
        }
      }
    }
    const boards: THREE.Object3D[] = [kit.sign("The stage", "Four risers for a choir, an orchestra's ground before them, a conductor's stand.", [-10.4, 2.6, STAGE.pit], 3)];
    // The choir, where the hall has a work's files: on the stage's front edge, singing the hall's programme through the
    // kit's jukebox (./choir.ts). Its board hangs over the orchestra's ground, its foot 4.2 m up, so the choir is still
    // seen under it: what plays now and the next three, with who asked.
    let hallChoir: HallChoir | null = null;
    let choirBoard: THREE.Sprite | null = null;
    let choirSaid = "";
    void openChoir(kit, STAGE.front).then((c) => {
      hallChoir = c;
      if (!c) return;
      // Its foot 4.2 m up, above the line from the pews to the singers' heads, however tall the kit makes it.
      const { height } = c.board.userData.size as { height: number };
      c.board.position.set(0, 4.2 + height / 2, STAGE.pit - 1);
      kit.scene.add(c.board);
      boards.push(c.board);
    });
    const showChoir = () => {
      if (!hallChoir) return;
      const { heading, text } = hallChoir.words();
      if (`${heading}${text}` === choirSaid) return;
      choirSaid = `${heading}${text}`;
      if (choirBoard) {
        kit.scene.remove(choirBoard);
        choirBoard.material.map?.dispose();
        choirBoard.material.dispose();
        boards.splice(boards.indexOf(choirBoard), 1);
      }
      choirBoard = kit.sign(heading, text, [10.4, 2.6, STAGE.pit], 3);
      boards.push(choirBoard);
    };
    // Which way the visitor faces, for where each voice is heard from: the page's camera, found once in the scene.
    let eye: THREE.Camera | null = null;
    const forward = new THREE.Vector3();
    let shownAt = -1;

    // ---- The pews: eleven rows either side of a middle aisle, facing the stage.
    const seats: [number, number][] = [];
    await kit.pause();
    for (let r = 0; r < PEWS.rows; r++) {
      const z = PEWS.first - r * PEWS.apart;
      for (const side of [-1, 1]) {
        const x = (side * (PEWS.from + PEWS.to)) / 2;
        const long = PEWS.to - PEWS.from;
        hall.box([long, 0.07, 0.5], [x, 0.45, z], { shade: 1.15 });
        hall.box([long, 0.45, 0.07], [x, 0.675, z + 0.27], { shade: 1.05 });
        for (const end of [-1, 1]) hall.box([0.07, 0.45, 0.5], [x + (end * (long - 0.07)) / 2, 0.225, z], dark);
        // Its back and its ends are solid, and its seat is the kit's: one press sits a visitor in a free place, faces
        // them to the stage, and others see them seated (docs/plans/seats.md). Six places, one to each cushion.
        kit.seat({ at: [x, 0.485, z - 0.02], facing: 180, height: 0.485, w: long }, { says: "Sit in the pew" });
        kit.solid({ at: [x, z + 0.27], w: long, d: 0.07, facing: 0, height: 0.9 });
        for (const end of [-1, 1]) kit.solid({ at: [x + (end * (long - 0.07)) / 2, z], w: 0.07, d: 0.5, facing: 0, height: 0.45 });
        // A cushion for each place, dimly lit.
        for (let j = 0; j < SEATS; j++) {
          const sx = side * (PEWS.from + ((j + 0.5) * long) / SEATS);
          seats.push([sx, z - 0.02]);
          unmirrored.quad([sx - 0.25, 0.492, z - 0.2], [sx + 0.25, 0.492, z - 0.2], [sx + 0.25, 0.492, z + 0.16], [sx - 0.25, 0.492, z + 0.16], { color: new THREE.Color(0xff3fa8).multiplyScalar(0.3 + 0.08 * ((j + r) % 2)) }, [0, 1, 0]);
        }
      }
    }

    // ---- Outside: a snowfield over the kit's lit ground, fir trees with lights beyond four windows a side, snow.
    const field = new THREE.Color(0x1b2436);
    for (const [x0, x1, z0, z1] of [[-140, -HALL.x - 0.3, -140, 140], [HALL.x + 0.3, 140, -140, 140], [-HALL.x - 0.3, HALL.x + 0.3, -140, -HALL.z - 0.3], [-HALL.x - 0.3, HALL.x + 0.3, HALL.z + 0.3, 140]] as const)
      unmirrored.quad([x0, 0.01, z0], [x0, 0.01, z1], [x1, 0.01, z1], [x1, 0.01, z0], { color: field }, [0, 1, 0]);
    await kit.pause();
    // A tall fir close beyond each clear bay, a smaller one further off beyond the others: [x, z, how tall].
    const firs: [number, number, number][] = BAYS.flatMap((z, bay) => ([-1, 1] as const).map((s2) => (GLASS[bay] === "clear" ? [s2 * 20, z, 1.5] : [s2 * (22 + (bay % 2) * 1.5), z + (bay % 2 ? 1.2 : -1.2), 0.9]) as [number, number, number]));
    const bulbs = [0xff3b3b, 0xffd166, CYAN, 0xffffff];
    firs.forEach(([x, z, tall], f) => {
      unmirrored.lathe([[0.16 * tall, 0], [0.16 * tall, 1.1 * tall]], [x, 0, z], 6, () => ({ color: 0x1a120c }));
      for (let tier = 0; tier < 5; tier++) unmirrored.lathe([[(1.9 - tier * 0.33) * tall, (0.9 + tier * 1.05) * tall], [0.12 * tall, (2.7 + tier * 1.05) * tall]], [x, 0, z], 9, (_, s) => ({ color: new THREE.Color(0x0e4229).multiplyScalar(0.75 + (s % 3) * 0.22) }));
      // Its lights wind up it by the golden angle, as seeds are set; a star on top.
      const count = Math.round(40 * tall);
      for (let n = 0; n < count; n++) {
        const t = (n + 0.5) / count;
        const [y, r] = [(1.1 + t * 5.4) * tall, (1.9 * (1 - t) + 0.14) * tall];
        unmirrored.lathe([[0.0005, -0.11], [0.11, 0], [0.0005, 0.11]], [x + Math.cos(n * GOLDEN + f) * r, y, z + Math.sin(n * GOLDEN + f) * r], 4, () => ({ color: bulbs[(n + f) % bulbs.length]! }));
      }
      unmirrored.lathe([[0.0005, -0.3], [0.27, 0], [0.0005, 0.3]], [x, 7.25 * tall, z], 4, () => ({ color: 0xffe08a }));
    });
    await kit.pause();
    const lit = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
    // The lights and what is not mirrored share a material, so they are one mesh and one draw: the lights first, then
    // the rest. The mirror draws the same buffers only as far as the lights go (shared, so held once).
    const glow = lights.geometry();
    const rest = unmirrored.geometry();
    const allLit = new THREE.BufferGeometry();
    for (const name of ["position", "color"]) {
      const [a, b] = [glow.getAttribute(name).array as Float32Array, rest.getAttribute(name).array as Float32Array];
      const both = new Float32Array(a.length + b.length);
      both.set(a);
      both.set(b, a.length);
      allLit.setAttribute(name, new THREE.BufferAttribute(both, 3));
    }
    // Cut in two across the hall, each piece still the lights first: the near one, and the one beyond the line, drawn
    // only while some of it is in view. No triangle is cut; each goes whole to one piece, in its order.
    const lightTriangles = glow.getAttribute("position").count / 3;
    await kit.pause();
    const { near, beyond, nearFirst, beyondFirst } = cutAcross(allLit, HALL_CUT, lightTriangles);
    allLit.dispose();
    glow.dispose();
    rest.dispose();
    // The mirror: the same lit things upside down. It is drawn straight after the kit's ground and only where it lies
    // behind what is already drawn, which is then only the ground: so it shows on the floor as a reflection, and
    // everything drawn after it (trees, pews, walls) stands in front. No second view is made, so a headset pays
    // nothing extra for it.
    // Dimmed, and fading the further below the floor a thing lies (which is the higher it stands), so the floor reads
    // as polished stone that holds the light near it, and not as a second hall hung beneath.
    const mirrorMaterial = new THREE.ShaderMaterial({
        vertexColors: true,
        side: THREE.DoubleSide,
        depthFunc: THREE.GreaterDepth,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: "varying vec3 vShine; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vShine = color * 0.62 * exp(w.y * 0.14); gl_Position = projectionMatrix * viewMatrix * w; }",
        fragmentShader: "varying vec3 vShine; void main(){ gl_FragColor = vec4(vShine, 1.0);\n#include <colorspace_fragment>\n}",
    });
    // Each piece of the lights, and its mirror: the same buffers, drawn only as far as the piece's lights go.
    const both = ([piece, lightsIn]: [THREE.BufferGeometry, number], name: string): THREE.Mesh[] => {
      const lightsMesh = new THREE.Mesh(piece, lit);
      lightsMesh.name = `cathedral-lit${name}`;
      const mirrored = new THREE.BufferGeometry();
      for (const n of ["position", "color"]) mirrored.setAttribute(n, piece.getAttribute(n));
      mirrored.setDrawRange(0, lightsIn * 3);
      mirrored.computeBoundingBox();
      mirrored.computeBoundingSphere();
      const mirror = new THREE.Mesh(mirrored, mirrorMaterial);
      mirror.name = `cathedral-mirror${name}`;
      mirror.scale.y = -1;
      mirror.renderOrder = -1;
      return [lightsMesh, mirror];
    };
    const [lightsNear, mirrorNear] = both([near, nearFirst], "");
    const [lightsBeyond, mirrorBeyond] = both([beyond, beyondFirst], "-beyond");
    kit.scene.add(lightsNear!, mirrorNear!, lightsBeyond!, mirrorBeyond!);
    // The whole box of the far piece, lights and the rest, for both: its mirror is the same box upside down.
    kit.cullByBox(lightsBeyond!, beyond.boundingBox!);
    kit.cullByBox(mirrorBeyond!, beyond.boundingBox!);

    await kit.pause();
    // ---- Light lying on things, and haze. No pass is made over the picture (a headset's frame has no room for one),
    // so the spread of each light is drawn: added light that falls away to nothing at its edge. A pool on the floor
    // under each window, a faint wash on the wall beside it, a glow behind the choir. Kept low: the hall is dark, and
    // the light is what lies on it.
    const spread = { at: [] as number[], tint: [] as number[] };
    const none = new THREE.Color(0);
    const wash = (pts: [V3, V3, V3, V3], tints: [THREE.Color, THREE.Color, THREE.Color, THREE.Color], into = spread): void => {
      for (const k of [0, 1, 2, 0, 2, 3]) {
        into.at.push(...pts[k]!);
        into.tint.push(tints[k]!.r, tints[k]!.g, tints[k]!.b);
      }
    };
    for (const side of [-1, 1]) BAYS.forEach((zc, bay) => {
      const X = side * (HALL.x - 0.33);
      const c = GLASS[bay] === "clear" ? new THREE.Color(0x6f8fc4).multiplyScalar(0.09) : ramp(side < 0 ? WARM : COOL, bay / (BAYS.length - 1)).multiplyScalar(0.12);
      wash([[X, 0.02, zc - WINDOW.half], [X, 0.02, zc + WINDOW.half], [X - side * 7, 0.02, zc + 3], [X - side * 7, 0.02, zc - 3]], [c, c, none, none]);
      const w = c.clone().multiplyScalar(0.3);
      for (const way of [-1, 1]) wash([[X, WINDOW.sill, zc + way * WINDOW.half], [X, WINDOW.top, zc + way * 0.5], [X, WINDOW.top, zc + way * 3.3], [X, WINDOW.sill, zc + way * 3.3]], [w, w, none, none]);
    });
    {
      const z = -HALL.z + 0.37;
      const c = new THREE.Color(0x9a4dff).multiplyScalar(0.1);
      for (const way of [-1, 1]) wash([[way * 2.9, 2, z], [way * 1, 17, z], [way * 9, 17, z], [way * 9, 2, z]], [c, none, none, none]);
      const f = new THREE.Color(0xff5fd0).multiplyScalar(0.1);
      wash([[-7, 0.02, STAGE.front], [7, 0.02, STAGE.front], [9, 0.02, STAGE.pit + 4], [-9, 0.02, STAGE.pit + 4]], [f, f, none, none]);
    }
    // And the air itself: two veils across the nave, blue above and magenta below, so the far end is taken by haze.
    // Whole-screen light is dear on a phone and in a headset, so they are shown only at a desk.
    const veils = { at: [] as number[], tint: [] as number[] };
    for (const z of [-9, -21]) {
      const [low, mid, high] = [new THREE.Color(0x4a1238).multiplyScalar(0.13), new THREE.Color(0x2a1c52).multiplyScalar(0.13), new THREE.Color(0x16306e).multiplyScalar(0.16)];
      wash([[-HALL.x, 0, z], [HALL.x, 0, z], [HALL.x, 9, z], [-HALL.x, 9, z]], [low, low, mid, mid], veils);
      wash([[-HALL.x, 9, z], [HALL.x, 9, z], [HALL.x, HALL.ridge, z], [-HALL.x, HALL.ridge, z]], [mid, mid, high, high], veils);
    }
    // Added light writes no depth, and adds the same whichever face is drawn first: so both faces in one pass, not the
    // two three.js gives a see-through face seen from both sides.
    const added = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, forceSinglePass: true });
    const drawn = (from: { at: number[]; tint: number[] }, name: string): THREE.Mesh => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(from.at, 3));
      g.setAttribute("color", new THREE.Float32BufferAttribute(from.tint, 3));
      const mesh = new THREE.Mesh(g, added);
      mesh.name = name;
      mesh.renderOrder = 2;
      kit.scene.add(mesh);
      return mesh;
    };
    // At a desk the pools and the veils are one mesh, one draw; elsewhere the pools alone.
    const pools = drawn(spread, "cathedral-spread");
    const haze = drawn({ at: [...spread.at, ...veils.at], tint: [...spread.tint, ...veils.tint] }, "cathedral-spread-haze");
    pools.visible = false;

    await kit.pause();
    // Snow: one cloud of points round the hall, each falling at its own pace and drifting a little, wrapped from the
    // ground back to the top. Its fall is worked out where it is drawn, so it costs the same on every device.
    const flakes = 5200;
    const where = new Float32Array(flakes * 3);
    const seeds = new Float32Array(flakes);
    for (let i = 0, n = 0; i < flakes; n++) {
      // The same flakes for everyone: places taken in turn from two turning numbers, and none inside the hall.
      const [x, z] = [((n * 0.754877666) % 1) * 84 - 42, ((n * 0.569840291) % 1) * 104 - 52];
      if (Math.abs(x) < HALL.x + 0.6 && Math.abs(z) < HALL.z + 0.6) continue;
      where.set([x, ((n * 0.362437) % 1) * 30, z], i * 3);
      seeds[i++] = (n * 0.137) % 1;
    }
    const cloud = new THREE.BufferGeometry();
    cloud.setAttribute("position", new THREE.BufferAttribute(where, 3));
    cloud.setAttribute("seed", new THREE.BufferAttribute(seeds, 1));
    const falling = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: "attribute float seed; uniform float uTime; varying float vFade; void main(){ vec3 p = position; p.y = mod(position.y - uTime * (0.9 + seed * 0.9), 30.0); p.x += sin(uTime * 0.4 + seed * 40.0) * 0.5; vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp((120.0 + seed * 120.0) / max(1.0, -mv.z), 2.0, 9.0); vFade = clamp(1.0 + mv.z / 95.0, 0.2, 1.0); }",
      fragmentShader: "varying float vFade; void main(){ float a = smoothstep(0.5, 0.12, length(gl_PointCoord - 0.5)); gl_FragColor = vec4(0.86, 0.93, 1.0, a * vFade * 0.9); }",
      transparent: true,
      depthWrite: false,
    });
    const snow = new THREE.Points(cloud, falling);
    snow.name = "cathedral-snow";
    snow.frustumCulled = false;
    kit.scene.add(snow);
    kit.note("cathedral", { trees: trees.length, windows: BAYS.length * 2, flakes, seats: seats.length, lit: lights.triangles, unmirrored: unmirrored.triangles });

    let front = false;
    return {
      canStand: (x, z) => {
        // Inside the walls and nowhere else: the door is shut.
        if (!(Math.abs(x) < HALL.x - 0.95 && Math.abs(z) < HALL.z - 0.6)) return false;
        // Not in a tree, the risers or the conductor's stand. (The pews are the kit's solid things, above.)
        if (trees.some(([tx, tz]) => hypot(x - tx, z - tz) < 1.05)) return false;
        if (z < STAGE.front + 0.3 && Math.abs(x) < STAGE.wide / 2 + 1.4) return false;
        if (Math.abs(x) < 0.85 && Math.abs(z - (STAGE.pit + 0.9)) < 0.85) return false;
        return true;
      },
      update(t, dt) {
        falling.uniforms.uTime!.value = t;
        if (hallChoir) {
          if (!eye) kit.scene.traverse((o) => void (!eye && (o as THREE.PerspectiveCamera).isPerspectiveCamera && o.parent && (eye = o as THREE.Camera)));
          if (eye) eye.getWorldDirection(forward);
          hallChoir.update(dt, kit.head, forward, kit.controls.moving() === "headset");
          if (t - shownAt > 1) {
            shownAt = t;
            showChoir();
          }
        }
        const way = kit.controls.moving();
        haze.visible = way !== "headset" && way !== "touch";
        pools.visible = !haze.visible;
        // One room, heard two ways: the nave's echo, and a shorter, brighter one at the front, changed where the pews end.
        const nowFront = front ? kit.head.z < FRONT_LINE.out : kit.head.z < FRONT_LINE.into;
        if (nowFront !== front) {
          front = nowFront;
          kit.acoustics(front ? FRONT : world.acoustics);
          kit.note("room", front ? "front" : "nave");
        }
      },
      get hideFromPreview() {
        return boards;
      },
    };
  },
});
