/**
 * The Cathedral, a graybox (docs/plans/worlds-cathedral.md): a cyber cathedral whose form is the Sagrada Família's
 * stone forest, in black glass and light. A nave of branching columns, windows warm on the west and cool on the
 * east, a stage at the north for a choir and an orchestra, snow and fir trees outside. It exists to be stood in and
 * listened in. Nothing here is finished: one level of branching, plain glass, no performers, no acoustics.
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
  purpose: "A hall for music, as a graybox. Walk the nave to the stage at the far end. It is snowing outside.",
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
        const bands = 9;
        for (let k = 0; k < bands; k++) {
          const y0 = WINDOW.open + 0.1 + ((WINDOW.top - WINDOW.open - 0.1) * k) / bands;
          const y1 = WINDOW.open + 0.1 + ((WINDOW.top - WINDOW.open - 0.1) * (k + 1)) / bands - 0.06;
          const color = ramp(side < 0 ? WARM : COOL, bay / (BAYS.length - 1) + (k / bands - 0.5) * 0.25).multiplyScalar(0.72 + 0.28 * ((k * 7 + bay * 3) % 5) / 4);
          for (const half of [-1, 1]) {
            // Two lancets, a bar's width apart.
            const [a0, a1] = [0.07, 0.07];
            lights.quad([X, y0, zc + half * a0], [X, y0, zc + half * halfAt(y0)], [X, y1, zc + half * Math.max(a1, halfAt(y1))], [X, y1, zc + half * a1], { color }, [-side, 0, 0]);
          }
        }
      });
    }
    // The south wall and its door; the north wall; both gables; the vault as two dark slopes.
    hall.box([HALL.x - 1.6, HALL.wall, 0.6], [-(HALL.x + 1.6) / 2, HALL.wall / 2, HALL.z], dark);
    hall.box([HALL.x - 1.6, HALL.wall, 0.6], [(HALL.x + 1.6) / 2, HALL.wall / 2, HALL.z], dark);
    hall.box([3.2, HALL.wall - 4.6, 0.6], [0, (HALL.wall + 4.6) / 2, HALL.z], dark);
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
        for (let k = 0; k < 4; k++) {
          const a = index * GOLDEN + (k / 4) * Math.PI * 2;
          const lean = 0.42;
          const tip = split.clone().add(new THREE.Vector3(Math.cos(a) * Math.sin(lean), Math.cos(lean), Math.sin(a) * Math.sin(lean)).multiplyScalar(7.4));
          limb(hall, split, tip, 0.3, 0.16, 8, (s) => ({ shade: 0.85 + (s % 2) * 0.2 }));
          // A lamp at each tip.
          lights.lathe([[0.0005, -0.22], [0.16, 0], [0.0005, 0.22]], [tip.x, tip.y, tip.z], 4, () => ({ color: CYAN }));
        }
        // The vault opens over each tree in a star, its points counted from the tree's place in the row.
        const points = 5 + (index % 4);
        const y = vault(x) - 0.25;
        for (let k = 0; k < points; k++) {
          const at = (j: number, r: number): V3 => [x + Math.cos((j / points) * Math.PI * 2) * r, y, z + Math.sin((j / points) * Math.PI * 2) * r];
          const color = new THREE.Color(0xbfe9ff).multiplyScalar(0.8);
          lights.tri([x, y, z], at(k, 1.7), at(k + 0.5, 0.7), { color }, [0, -1, 0]);
          lights.tri([x, y, z], at(k + 0.5, 0.7), at(k + 1, 1.7), { color }, [0, -1, 0]);
        }
      }
    });

    // ---- The floor is the kit's own lit ground. Down the nave, two lines of light to the stage.
    for (const x of [-0.4, 0.4]) hall.line([x, 0.012, HALL.z - 1], [x, 0.012, STAGE.pit + 0.6], 0.05, [0, 1, 0], { glow: 0.8 });

    // ---- The front: four risers for a choir, an orchestra's ground before them, a conductor's stand, places marked.
    // Laid out to the agents session's stage format (rows with how far back and how high, +z toward the audience);
    // no performers stand here yet.
    for (let k = 0; k < STAGE.risers; k++) {
      const top = STAGE.rise * (k + 1);
      const zc = STAGE.front - STAGE.deep / 2 - k * STAGE.deep;
      const wide = STAGE.wide + k * 0.66;
      hall.box([wide, top, STAGE.deep], [0, top / 2, zc], { bevel: 0.02, shade: 1.1 });
      hall.line([-wide / 2, top + 0.004, zc + STAGE.deep / 2 - 0.05], [wide / 2, top + 0.004, zc + STAGE.deep / 2 - 0.05], 0.05, [0, 1, 0], { glow: 0.7 });
      // Twelve places to begin with: six on each of the first two risers.
      if (k < 2) for (let i = 0; i < 6; i++) lights.lathe([[0.14, top + 0.01], [0.0005, top + 0.01]], [-4.4 + i * 1.76, 0, zc], 8, () => ({ color: new THREE.Color(0xffd9f0).multiplyScalar(0.7) }));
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
      const cells = 144;
      for (let n = 1; n <= cells; n++) {
        const r = 1.9 * Math.sqrt(n / cells);
        const [cx, cy] = [Math.cos(n * GOLDEN) * r, 19.4 + Math.sin(n * GOLDEN) * r];
        const s = 0.07 + 0.05 * Math.sqrt(n / cells);
        lights.quad([cx - s, cy, z], [cx, cy - s, z], [cx + s, cy, z], [cx, cy + s, z], { color: ramp([APSE[1]!, APSE[0]!, CYAN], (n % 13) / 12) }, [0, 0, 1]);
      }
    }
    const boards = [kit.sign("The stage", "Four risers for a choir, an orchestra's ground before them, a conductor's stand. Nobody performs yet.", [-10.4, 2.6, STAGE.pit], 3)];

    // ---- The pews: eleven rows either side of a middle aisle, facing the stage.
    for (let r = 0; r < PEWS.rows; r++) {
      const z = PEWS.first - r * PEWS.apart;
      for (const side of [-1, 1]) {
        const x = (side * (PEWS.from + PEWS.to)) / 2;
        const long = PEWS.to - PEWS.from;
        hall.box([long, 0.07, 0.5], [x, 0.45, z], { shade: 1.15 });
        hall.box([long, 0.55, 0.07], [x, 0.72, z + 0.27], { shade: 1.05 });
        for (const end of [-1, 1]) hall.box([0.07, 0.45, 0.5], [x + (end * (long - 0.07)) / 2, 0.225, z], dark);
      }
    }

    // ---- Outside: a snowfield over the kit's lit ground, fir trees with lights beyond four windows a side, snow.
    const field = new THREE.Color(0x1b2436);
    for (const [x0, x1, z0, z1] of [[-140, -HALL.x - 0.3, -140, 140], [HALL.x + 0.3, 140, -140, 140], [-HALL.x - 0.3, HALL.x + 0.3, -140, -HALL.z - 0.3], [-HALL.x - 0.3, HALL.x + 0.3, HALL.z + 0.3, 140]] as const)
      outside.quad([x0, 0.01, z0], [x0, 0.01, z1], [x1, 0.01, z1], [x1, 0.01, z0], { color: field }, [0, 1, 0]);
    const firs: V3[] = [...[17.5, 3.5, -3.5, -17.5].flatMap((z) => [[-21.5, 0, z], [21.5, 0, z]] as V3[]), [-4.5, 0, 36], [4.5, 0, 36]];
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
    kit.note("cathedral", { trees: trees.length, windows: BAYS.length * 2, flakes, lit: lights.triangles, outside: outside.triangles });

    const inPew = (x: number, z: number): boolean => {
      const ax = Math.abs(x);
      if (ax < PEWS.from - 0.25 || ax > PEWS.to + 0.25) return false;
      const row = Math.round((PEWS.first - z) / PEWS.apart);
      return row >= 0 && row < PEWS.rows && Math.abs(z - (PEWS.first - row * PEWS.apart) - 0.13) < 0.5;
    };
    return {
      canStand: (x, z) => {
        // Inside the walls; through the door; and a porch of snow outside it.
        const inside = Math.abs(x) < HALL.x - 0.6 && Math.abs(z) < HALL.z - 0.6;
        const door = Math.abs(x) < 1.25 && z >= HALL.z - 0.6 && z <= HALL.z + 0.6;
        const porch = Math.abs(x) < 3.4 && z > HALL.z + 0.6 && z < HALL.z + 5;
        if (!inside && !door && !porch) return false;
        // Not in a tree, a pew, the risers or the conductor's stand.
        if (trees.some(([tx, tz]) => Math.hypot(x - tx, z - tz) < 1.05)) return false;
        if (inPew(x, z)) return false;
        if (z < STAGE.front + 0.3 && Math.abs(x) < STAGE.wide / 2 + 1.4) return false;
        if (Math.abs(x) < 0.85 && Math.abs(z - (STAGE.pit + 0.9)) < 0.85) return false;
        return true;
      },
      update(t) {
        falling.uniforms.uTime!.value = t;
      },
      get hideFromPreview() {
        return boards;
      },
    };
  },
});
