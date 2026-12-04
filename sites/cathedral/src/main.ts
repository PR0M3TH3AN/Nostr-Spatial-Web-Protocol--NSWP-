/**
 * The Cathedral, a graybox (docs/plans/worlds-cathedral.md): a cyber cathedral whose form is the Sagrada Família's
 * stone forest, in black glass and light. A nave of branching columns, windows warm on the west and cool on the
 * east, a stage at the north for a choir and an orchestra, snow and fir trees outside the windows. It exists to be
 * sat in and listened in: the door is shut, and any lit cushion on a pew is a seat. Not finished: no performers,
 * no acoustics.
 *
 * Metres: x east, z south, y up; the middle of the hall is (0, 0). The way in is at the south, the stage at the north.
 * Everything is made by rule from the numbers below, so a device with less can be given fewer levels and the same hall.
 */
import * as THREE from "three";
import { MeshBuilder, type Paint } from "nswp-sdk/home";
import { startWorld } from "../../shared/world.js";

type V3 = [number, number, number];

/** The hall: half its width, half its length, how high its walls stand and how high its ridge. */
const HALL = { x: 15, z: 30, wall: 15, ridge: 24 };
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
  // What this world offers to put in a visitor's bag (the dart blaster everywhere, the owner's word of 2026-12-02),
  // as its world.json's items_offered says: the build checks the two agree.
  itemsOffered: ["37303:546f9f791aba0984777051d93605b66e87ce0dc88fb0053fbe8475eec19aa00c:dart-blaster"],
  items: "allowed",
  purpose: "A hall for music. Walk the nave to the stage at the far end, and stop on any lit cushion to sit and listen. It is snowing outside.",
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
  build(kit) {
    const hall = kit.builder;
    // Everything that glows in a colour of its own (glass, tubes, stars, marks): one mesh, lit by nothing, and drawn
    // a second time upside down under the floor as its reflection.
    const lights = new MeshBuilder().at();
    // What is outside: the snowfield and the fir trees.
    const outside = new MeshBuilder().at();
    hall.at();
    const dark: Paint = { shade: 0.9 };

    // ---- The walls, a window in each bay: open below to the snow, glass above, pointed as a parabola.
    const halfAt = (y: number): number => WINDOW.half * Math.sqrt(Math.max(0, 1 - (y - WINDOW.sill) / (WINDOW.top - WINDOW.sill + 0.4)));
    for (const side of [-1, 1]) {
      const X = side * HALL.x;
      const edges = [HALL.z, ...BAYS.flatMap((z) => [z + WINDOW.half, z - WINDOW.half]), -HALL.z];
      for (let i = 0; i < edges.length; i += 2) hall.box([0.6, HALL.wall, edges[i]! - edges[i + 1]!], [X, HALL.wall / 2, (edges[i]! + edges[i + 1]!) / 2], dark);
      BAYS.forEach((zc, bay) => {
        hall.box([0.6, WINDOW.sill, WINDOW.half * 2], [X, WINDOW.sill / 2, zc], dark);
        hall.box([0.6, HALL.wall - WINDOW.top, WINDOW.half * 2], [X, (HALL.wall + WINDOW.top) / 2, zc], dark);
        // What is wall beside the narrowing glass, set just behind it; then two bars and a transom in the opening.
        hall.quad([X + side * 0.06, WINDOW.open, zc - WINDOW.half], [X + side * 0.06, WINDOW.open, zc + WINDOW.half], [X + side * 0.06, WINDOW.top, zc + WINDOW.half], [X + side * 0.06, WINDOW.top, zc - WINDOW.half], { shade: 0.6 }, [-side, 0, 0]);
        for (const dz of [-0.6, 0.6]) hall.box([0.16, WINDOW.open - WINDOW.sill, 0.08], [X, (WINDOW.open + WINDOW.sill) / 2, zc + dz], dark);
        hall.box([0.2, 0.12, WINDOW.half * 2], [X, WINDOW.open, zc], { glow: 0.5 });
        // The glass: bands of light, warm on the west and cool on the east, running south to north through its colours.
        // By one rule, twice: an arch is two lancets and an eye; each lancet below is two lights again.
        const bands = 12;
        const [low, high] = [WINDOW.open + 0.1, WINDOW.top - 1.7];
        const base = side < 0 ? WARM : COOL;
        for (let k = 0; k < bands; k++) {
          const y0 = low + ((high - low) * k) / bands;
          const y1 = low + ((high - low) * (k + 1)) / bands - 0.06;
          for (const half of [-1, 1]) {
            const [w0, w1] = [halfAt(y0), Math.max(0.07, halfAt(y1))];
            const lightsAcross = k < bands * 0.6 ? 2 : 1;
            for (let j = 0; j < lightsAcross; j++) {
              const f = (v: number, w: number) => 0.07 + ((w - 0.07) * (j + v)) / lightsAcross + (v ? -0.035 : j ? 0.035 : 0);
              const color = ramp(base, bay / (BAYS.length - 1) + (k / bands - 0.5) * 0.25).multiplyScalar(0.62 + 0.38 * (((k * 7 + bay * 3 + j * 5 + (half > 0 ? 2 : 0)) % 6) / 5));
              color.offsetHSL((((k * 5 + j * 3 + bay) % 7) - 3) * 0.012, 0, 0);
              lights.quad([X, y0, zc + half * f(0, w0)], [X, y0, zc + half * f(1, w0)], [X, y1, zc + half * f(1, w1)], [X, y1, zc + half * f(0, w1)], { color }, [-side, 0, 0]);
            }
          }
        }
        // The eye at its head: cells set as a sunflower's seeds, kept inside the arch.
        for (let n = 1; n <= 46; n++) {
          const r = 0.72 * Math.sqrt(n / 46);
          const [dz, y] = [Math.cos(n * GOLDEN + bay) * r, high + 0.72 + Math.sin(n * GOLDEN + bay) * r];
          if (Math.abs(dz) > halfAt(y) - 0.09) continue;
          const c = 0.05 + 0.035 * Math.sqrt(n / 46);
          lights.quad([X, y, zc + dz - c], [X, y - c, zc + dz], [X, y, zc + dz + c], [X, y + c, zc + dz], { color: ramp(base, bay / (BAYS.length - 1)).lerp(new THREE.Color(0xffffff), 0.25 + 0.3 * ((n % 5) / 4)) }, [-side, 0, 0]);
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
    for (const z of [HALL.z, -HALL.z]) hall.tri([-HALL.x, HALL.wall, z], [HALL.x, HALL.wall, z], [0, HALL.ridge, z], { shade: 0.7 }, [0, 0, -Math.sign(z)]);
    for (const side of [-1, 1]) hall.quad([side * HALL.x, HALL.wall, HALL.z], [side * HALL.x, HALL.wall, -HALL.z], [0, HALL.ridge, -HALL.z], [0, HALL.ridge, HALL.z], { shade: 0.5 }, [-side, -1, 0]);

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

    // ---- The floor is the kit's own lit ground. Down the nave, two lines of light to the stage.
    for (const x of [-0.4, 0.4]) hall.line([x, 0.012, HALL.z - 1], [x, 0.012, STAGE.pit + 0.6], 0.05, [0, 1, 0], { glow: 0.8 });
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
      // Twelve places to begin with: six on each of the first two risers.
      if (k < 2) for (let i = 0; i < 6; i++) lights.lathe([[0.2, top + 0.01], [0.13, top + 0.01]], [-4.4 + i * 1.76, 0, zc], 10, () => ({ color: new THREE.Color(GOLD) }));
    }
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
    const boards = [kit.sign("The stage", "Four risers for a choir, an orchestra's ground before them, a conductor's stand. Nobody performs yet.", [-10.4, 2.6, STAGE.pit], 3)];

    // ---- The pews: eleven rows either side of a middle aisle, facing the stage.
    const seats: [number, number][] = [];
    for (let r = 0; r < PEWS.rows; r++) {
      const z = PEWS.first - r * PEWS.apart;
      for (const side of [-1, 1]) {
        const x = (side * (PEWS.from + PEWS.to)) / 2;
        const long = PEWS.to - PEWS.from;
        hall.box([long, 0.07, 0.5], [x, 0.45, z], { shade: 1.15 });
        hall.box([long, 0.55, 0.07], [x, 0.72, z + 0.27], { shade: 1.05 });
        for (const end of [-1, 1]) hall.box([0.07, 0.45, 0.5], [x + (end * (long - 0.07)) / 2, 0.225, z], dark);
        // A cushion for every seat, dimly lit: any of them may be sat on.
        for (let j = 0; j < SEATS; j++) {
          const sx = side * (PEWS.from + ((j + 0.5) * long) / SEATS);
          seats.push([sx, z - 0.02]);
          lights.quad([sx - 0.25, 0.492, z - 0.2], [sx + 0.25, 0.492, z - 0.2], [sx + 0.25, 0.492, z + 0.16], [sx - 0.25, 0.492, z + 0.16], { color: new THREE.Color(0xff3fa8).multiplyScalar(0.3 + 0.08 * ((j + r) % 2)) }, [0, 1, 0]);
        }
      }
    }

    // ---- Outside: a snowfield over the kit's lit ground, fir trees with lights beyond four windows a side, snow.
    const field = new THREE.Color(0x1b2436);
    for (const [x0, x1, z0, z1] of [[-140, -HALL.x - 0.3, -140, 140], [HALL.x + 0.3, 140, -140, 140], [-HALL.x - 0.3, HALL.x + 0.3, -140, -HALL.z - 0.3], [-HALL.x - 0.3, HALL.x + 0.3, HALL.z + 0.3, 140]] as const)
      outside.quad([x0, 0.01, z0], [x0, 0.01, z1], [x1, 0.01, z1], [x1, 0.01, z0], { color: field }, [0, 1, 0]);
    const firs: V3[] = [17.5, 3.5, -3.5, -17.5].flatMap((z) => [[-21.5, 0, z], [21.5, 0, z]] as V3[]);
    const bulbs = [0xff3b3b, 0xffd166, CYAN, 0xffffff];
    firs.forEach(([x, , z], f) => {
      outside.lathe([[0.16, 0], [0.16, 1.1]], [x, 0, z], 6, () => ({ color: 0x1a120c }));
      for (let tier = 0; tier < 4; tier++) outside.lathe([[1.75 - tier * 0.36, 1 + tier * 1.2], [0.12, 2.9 + tier * 1.2]], [x, 0, z], 9, (_, s) => ({ color: new THREE.Color(0x0d3a24).multiplyScalar(0.8 + (s % 3) * 0.2) }));
      // Its lights wind up it by the golden angle, as seeds are set; a star on top.
      for (let n = 0; n < 34; n++) {
        const t = (n + 0.5) / 34;
        const [y, r] = [1.2 + t * 5, 1.75 * (1 - t) + 0.14];
        outside.lathe([[0.0005, -0.07], [0.07, 0], [0.0005, 0.07]], [x + Math.cos(n * GOLDEN + f) * r, y, z + Math.sin(n * GOLDEN + f) * r], 4, () => ({ color: bulbs[(n + f) % bulbs.length]! }));
      }
      outside.lathe([[0.0005, -0.22], [0.2, 0], [0.0005, 0.22]], [x, 6.8, z], 4, () => ({ color: 0xffe08a }));
    });
    const lit = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
    const glow = lights.geometry();
    const lightsMesh = new THREE.Mesh(glow, lit);
    lightsMesh.name = "cathedral-lights";
    // The mirror: the same lit things upside down. It is drawn straight after the kit's ground and only where it lies
    // behind what is already drawn, which is then only the ground: so it shows on the floor as a reflection, and
    // everything drawn after it (trees, pews, walls) stands in front. No second view is made, so a headset pays
    // nothing extra for it.
    const mirror = new THREE.Mesh(glow, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, color: 0x6a6a6a, depthFunc: THREE.GreaterDepth, depthWrite: false, blending: THREE.AdditiveBlending }));
    mirror.name = "cathedral-mirror";
    mirror.scale.y = -1;
    mirror.renderOrder = -1;
    const outsideMesh = new THREE.Mesh(outside.geometry(), lit);
    outsideMesh.name = "cathedral-outside";
    kit.scene.add(lightsMesh, mirror, outsideMesh);

    // Snow: one cloud of points round the hall, each falling at its own pace and drifting a little, wrapped from the
    // ground back to the top. Its fall is worked out where it is drawn, so it costs the same on every device.
    const flakes = 2600;
    const where = new Float32Array(flakes * 3);
    const seeds = new Float32Array(flakes);
    for (let i = 0, n = 0; i < flakes; n++) {
      // The same flakes for everyone: places taken in turn from two turning numbers, and none inside the hall.
      const [x, z] = [((n * 0.754877666) % 1) * 110 - 55, ((n * 0.569840291) % 1) * 150 - 75];
      if (Math.abs(x) < HALL.x + 0.6 && Math.abs(z) < HALL.z + 0.6) continue;
      where.set([x, ((n * 0.362437) % 1) * 30, z], i * 3);
      seeds[i++] = (n * 0.137) % 1;
    }
    const cloud = new THREE.BufferGeometry();
    cloud.setAttribute("position", new THREE.BufferAttribute(where, 3));
    cloud.setAttribute("seed", new THREE.BufferAttribute(seeds, 1));
    const falling = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: "attribute float seed; uniform float uTime; varying float vFade; void main(){ vec3 p = position; p.y = mod(position.y - uTime * (0.9 + seed * 0.9), 30.0); p.x += sin(uTime * 0.4 + seed * 40.0) * 0.5; vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp((70.0 + seed * 70.0) / max(1.0, -mv.z), 1.5, 7.0); vFade = clamp(1.0 + mv.z / 95.0, 0.2, 1.0); }",
      fragmentShader: "varying float vFade; void main(){ float a = smoothstep(0.5, 0.12, length(gl_PointCoord - 0.5)); gl_FragColor = vec4(0.86, 0.93, 1.0, a * vFade * 0.9); }",
      transparent: true,
      depthWrite: false,
    });
    const snow = new THREE.Points(cloud, falling);
    snow.name = "cathedral-snow";
    snow.frustumCulled = false;
    kit.scene.add(snow);
    kit.note("cathedral", { trees: trees.length, windows: BAYS.length * 2, flakes, seats: seats.length, lit: lights.triangles, outside: outside.triangles });

    // ---- Sitting. The kit has no call that seats a visitor, so a seat is taken by coming to rest on its cushion:
    // the view is then lowered by the kit's own crouch, meant here for them, and let go as they walk on. In a
    // headset nothing is lowered: there a visitor sits down themselves. The cushion they are on is lit.
    const sitting = kit.controls.means([{ meaning: "crouch", says: "Sit" }]);
    const cushion = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.36), new THREE.MeshBasicMaterial({ color: 0xffc7e6 }));
    cushion.name = "cathedral-seat";
    cushion.rotation.x = -Math.PI / 2;
    cushion.visible = false;
    kit.scene.add(cushion);
    let seat = -1;
    let stillSince = 0;
    const was = new THREE.Vector3();
    /** The pew's back, and its ends: a seat itself may be stood on, which is how it is taken. */
    const inPew = (x: number, z: number): boolean => {
      const ax = Math.abs(x);
      if (ax < PEWS.from - 0.25 || ax > PEWS.to + 0.25) return false;
      const row = Math.round((PEWS.first + 0.3 - z) / PEWS.apart);
      if (row < 0 || row >= PEWS.rows) return false;
      const rz = PEWS.first - row * PEWS.apart;
      return z > rz + 0.08 && z < rz + 0.56;
    };
    return {
      canStand: (x, z) => {
        // Inside the walls and nowhere else: the door is shut.
        if (!(Math.abs(x) < HALL.x - 0.95 && Math.abs(z) < HALL.z - 0.6)) return false;
        // Not in a tree, a pew's back, the risers or the conductor's stand.
        if (trees.some(([tx, tz]) => Math.hypot(x - tx, z - tz) < 1.05)) return false;
        if (inPew(x, z)) return false;
        if (z < STAGE.front + 0.3 && Math.abs(x) < STAGE.wide / 2 + 1.4) return false;
        if (Math.abs(x) < 0.85 && Math.abs(z - (STAGE.pit + 0.9)) < 0.85) return false;
        return true;
      },
      update(t) {
        falling.uniforms.uTime!.value = t;
        // Come to rest on a cushion for half a second and it is taken; walk on and it is left.
        const head = kit.head;
        if (Math.hypot(head.x - was.x, head.z - was.z) > 0.02) stillSince = t;
        was.copy(head);
        if (seat >= 0) {
          const [sx, sz] = seats[seat]!;
          if (Math.abs(head.x - sx) > 0.6 || head.z < sz - 1.15 || head.z > sz + 0.35) {
            seat = -1;
            cushion.visible = false;
            sitting.mean("crouch", false);
            kit.note("seat", -1);
          }
        } else if (t - stillSince > 0.5) {
          const found = seats.findIndex(([sx, sz]) => Math.abs(head.x - sx) < 0.34 && head.z > sz - 0.95 && head.z < sz + 0.2);
          if (found >= 0) {
            seat = found;
            cushion.position.set(seats[found]![0], 0.496, seats[found]![1]);
            cushion.visible = true;
            sitting.mean("crouch", true);
            kit.controls.say("Seated. Walk on to stand up.");
            kit.note("seat", found);
          }
        }
      },
      get hideFromPreview() {
        return boards;
      },
    };
  },
});
