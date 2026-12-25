import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { armPlace, type ArmKept } from "../src/arm-up.js";
import { createConsole } from "../src/console.js";
import { buildHeldHand } from "../src/held-hands.js";
import { createControls } from "../src/ui/model.js";

/**
 * The open menu on the arm's edge toward the hand that presses (docs/backlog/arch-covered-by-the-menu.md): slid aside,
 * so that the arch, the world's tile and every key of its bar can be pressed, and the fingers don't cover the bar. The
 * whole console, with the kit's own hands on it, without a browser: what a ray meets is what `pick` says.
 */
const GRIP_OFFSET_LEFT = new THREE.Matrix4().fromArray([0.9925461411476135, 1.0736208366779465e-8, -0.12186933308839798, 0, 0.08617459982633591, 0.70710688829422, 0.7018360495567322, 0, 0.08617466688156128, -0.7071067094802856, 0.7018362283706665, 0, -0.003979803062975407, -0.015857873484492302, 0.04964183, 1]);
const DEG = Math.PI / 180;
const turn = (yaw: number, pitch: number, roll: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch * DEG, yaw * DEG, roll * DEG, "YXZ"));
const MIRROR = new THREE.Matrix4().makeScale(-1, 1, 1);
type Arm = readonly [x: number, up: number, ahead: number, yaw: number, pitch: number, roll: number];
/** The left controller's ray, from the eyes; the right arm is its mirror. */
const PALM_UP = (x: number): Arm => [x, -0.3, 0.32, 0, 0, 90];
const PALM_DOWN: Arm = [0.1, -0.3, 0.32, 0, 15, -90];
const gripOf = (arm: Arm, side: "left" | "right") => {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(arm[0], 1.6 + arm[1], -arm[2]), turn(arm[3], arm[4], arm[5]), new THREE.Vector3(1, 1, 1)).multiply(GRIP_OFFSET_LEFT);
  return side === "left" ? m : m.premultiply(MIRROR).multiply(MIRROR);
};
const EYES = new THREE.Vector3(0, 1.6, 0);

const load = async (name: string) => {
  const b = readFileSync(new URL(`../assets/hands/${name}`, import.meta.url));
  return new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer, "");
};

async function worn(side: "left" | "right", keys: number, arm: Arm) {
  const other = side === "left" ? 1 : -1;
  const scene = new THREE.Scene();
  const rig = new THREE.Group();
  const camera = new THREE.PerspectiveCamera();
  camera.position.copy(EYES);
  camera.rotation.x = -30 * DEG;
  const grips = [new THREE.Group(), new THREE.Group()] as const;
  rig.add(camera, ...grips);
  scene.add(rig);
  const session = { inputSources: [] };
  const renderer = { xr: { isPresenting: true, getControllerGrip: (i: number) => grips[i], getSession: () => session } } as unknown as THREE.WebGLRenderer;
  const controls = createControls({ title: "The Gallery" });
  controls.addSection({ id: "travel", label: "Travel", icon: "door" });
  controls.add({ id: "grove", section: "travel", icon: "door", label: "The Grove", act: () => {} });
  controls.addSection({ id: "play", label: "Play", icon: "bag" });
  for (let i = 0; i < keys; i++) controls.add({ id: `k${i}`, section: "play", icon: "door", label: `Key ${i}`, hotbar: true, act: () => {} });
  controls.addSection({ id: "loadout", label: "Loadout", icon: "bag" });
  controls.add({ id: "rifle", section: "loadout", icon: "check", label: "Rifle", act: () => {} });
  controls.worldMenu({ name: "The Range", icon: "trophy", tabs: ["loadout"] });
  const con = createConsole(controls, { renderer, rig });
  scene.add(con.group);
  const own = grips[side === "left" ? 0 : 1];
  ["left", "right"].forEach((handedness, i) => grips[i]!.dispatchEvent({ type: "connected", data: { handedness } } as never));
  grips[side === "left" ? 1 : 0].position.set(0.25 * other, 0.9, -0.2);
  const held = buildHeldHand((await load(`controller-${side}.glb`)) as never, (await load(`hand-${side}.glb`)) as never, side, () => {});
  own.add(held.group);
  const pose = (to: Arm, seconds = 1) => {
    gripOf(to, side).decompose(own.position, own.quaternion, new THREE.Vector3());
    for (let t = 0; t < seconds; t += 0.02) {
      scene.updateMatrixWorld(true);
      con.update(0.02, camera, true);
    }
    scene.updateMatrixWorld(true);
  };
  pose(arm);
  con.press("open");
  pose(arm);
  const middle = (name: string) => con.group.getObjectByName(name)!.getWorldPosition(new THREE.Vector3());
  const pick = (from: THREE.Vector3, to: THREE.Vector3) => con.pick(new THREE.Raycaster(from, to.clone().sub(from).normalize()));
  /** Where the pressing hand may be: 15 to 35 cm to its side of the arm, 10 to 35 cm below the eyes, up to 25 cm ahead. */
  const hands: THREE.Vector3[] = [];
  for (let x = 0.15; x < 0.351; x += 0.05) for (let y = 1.25; y < 1.501; y += 0.05) for (let z = -0.25; z < 0.001; z += 0.05) hands.push(new THREE.Vector3((arm[0] + x) * other, y, z));
  const facing = (o: THREE.Object3D) => new THREE.Vector3(0, 0, 1).transformDirection(o.matrixWorld);
  /** Of the hands a drawn thing faces, how many have a ray at `at` that is on `what`, in percent, rounded down. */
  const free = (at: THREE.Vector3, face: THREE.Vector3, what: string) => {
    const seen = hands.filter((h) => h.clone().sub(at).normalize().dot(face) > 0.1);
    return Math.floor((100 * seen.filter((h) => pick(h, at) === what).length) / seen.length);
  };
  const bar = con.group.getObjectByName("bar") as THREE.Mesh;
  /** The middle of each key of the bar, and its left and right, found by a ray straight at the bar. */
  const keysAt = () => {
    const n = facing(bar);
    const found: THREE.Vector3[][] = Array.from({ length: keys }, () => []);
    for (let u = -0.5; u <= 0.5; u += 0.004) {
      const p = bar.localToWorld(new THREE.Vector3(u, 0.1, 0));
      const k = /^bar:act:k(\d+)$/.exec(con.pick(new THREE.Raycaster(p.clone().addScaledVector(n, 0.004), n.clone().negate())) ?? "");
      if (k) found[Number(k[1])]!.push(p);
    }
    return found.map((f) => [0.15, 0.5, 0.85].map((k) => f[Math.floor(f.length * k)]!));
  };
  /** Whether the hand or its controller is drawn over a point, from the eyes: both are drawn over the menu, near or far. */
  const parts: THREE.Triangle[] = [];
  held.group.updateMatrixWorld(true);
  held.group.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    // The controller as drawn in one piece moves its corners on the graphics card; its parts are here beside it.
    if (!m.isMesh || !m.geometry.index || m.name === "nswp-held-controller") return;
    if (m.isSkinnedMesh) m.skeleton.update();
    const at = Array.from({ length: m.geometry.getAttribute("position").count }, (_, i) => m.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(m.matrixWorld));
    const index = m.geometry.index;
    for (let i = 0; i < index.count; i += 3) parts.push(new THREE.Triangle(at[index.getX(i)], at[index.getX(i + 1)], at[index.getX(i + 2)]));
  });
  const spot = new THREE.Vector3();
  const hidden = (p: THREE.Vector3) => {
    const ray = new THREE.Ray(EYES.clone(), p.clone().sub(EYES).normalize());
    return parts.some((t) => ray.intersectTriangle(t.a, t.b, t.c, false, spot) !== null);
  };
  const measure = () => {
    const [arch, world] = ["nswp-arch", "nswp-world-tile"] as const;
    const k = keysAt();
    return {
      mount: con.describe().mount,
      arch: free(middle(arch), facing(con.group.getObjectByName(arch)!), "open"),
      world: free(middle(world), facing(con.group.getObjectByName(world)!), "world"),
      eyes: [pick(EYES, middle(arch)), pick(EYES, middle(world))].join(),
      keys: Math.min(...k.map((key, i) => free(key[1]!, facing(bar), `bar:act:k${i}`))),
      seen: k.flat().filter((p) => !hidden(p)).length === keys * 3,
    };
  };
  /** A line said with the menu open: where its middle is along the arm from the arch (toward the elbow), and the share of it the hand hides. */
  const line = (words: string, more?: string) => {
    controls.say(words, more);
    pose(arm);
    const mesh = con.group.getObjectByName("nswp-said") as THREE.Mesh;
    const up = middle("nswp-world-tile").sub(middle("nswp-arch")).normalize();
    const w = mesh.geometry.boundingBox ?? (mesh.geometry.computeBoundingBox(), mesh.geometry.boundingBox!);
    const along = [0.27, 0.38, 0.5, 0.62, 0.73].map((u) => mesh.localToWorld(new THREE.Vector3(w.min.x + (w.max.x - w.min.x) * u, w.max.y - 0.012, 0)));
    return { at: along[2]!.clone().sub(middle("nswp-arch")).dot(up), hidden: along.filter(hidden).length };
  };
  return { con, controls, pose, measure, middle, line };
}
const ALL = { mount: "wrist", arch: 100, world: 100, eyes: "open,world", keys: 100, seen: true };

describe("the open menu on the side of the hand that presses", () => {
  beforeEach(() => {
    const context = new Proxy({ measureText: (s: string) => ({ width: s.length * 8 }) } as Record<string | symbol, unknown>, {
      get: (t, k) => (k in t ? t[k] : /^create(Linear|Radial|Conic)Gradient$/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}),
      set: () => true,
    });
    vi.stubGlobal("document", { createElement: () => ({ getContext: () => context }), documentElement: {}, addEventListener() {} });
    vi.stubGlobal("Path2D", class {});
    vi.stubGlobal("localStorage", { getItem: () => "1", setItem() {}, removeItem() {} });
  });
  afterEach(() => vi.unstubAllGlobals());

  for (const side of ["left", "right"] as const)
    for (const [name, arm] of [["6 cm across, palm up", PALM_UP(0.06)], ["10 cm across, palm up", PALM_UP(0.1)], ["16 cm across, palm up", PALM_UP(0.16)], ["the back up", PALM_DOWN]] as const)
      it(`the ${side} arm, ${name}: both buttons and every key are free and seen, with one to six keys`, async () => {
        for (let keys = 1; keys <= 6; keys++) expect((await worn(side, keys, arm)).measure(), `${keys} keys`).toEqual(ALL);
      });

  it("the arch puts BitPortal's menu away in one press, from any of its tabs; the world's it first gives way to BitPortal's", async () => {
    const { con } = await worn("left", 4, PALM_UP(0.1));
    const tabs = con.describe().sections;
    expect(tabs.length).toBeGreaterThan(1);
    for (const tab of tabs) {
      if (!con.open) con.press("open");
      con.pressLabelled(tab);
      con.press("open");
      expect(con.open, tab).toBe(false);
    }
    con.press("world");
    expect([con.open, con.describe().buttons.includes("Rifle")]).toEqual([true, true]);
    con.press("open");
    expect([con.open, con.describe().buttons.includes("Rifle")]).toEqual([true, false]);
    con.press("open");
    expect(con.open).toBe(false);
  });

  it("a line said while it is open is beside the arch, as on the other side, not along with the menu behind the fingers", async () => {
    for (const side of ["left", "right"] as const)
      for (const arm of [PALM_UP(0.1), PALM_DOWN]) {
        const got = (await worn(side, 6, arm)).line("You are in the room", "Everybody here hears you.");
        expect(got.hidden, `${side} ${arm}`).toBe(0);
        // Where it was before the menu slid: the menu's own middle there is 10.3 cm up the arm, the arch 8 cm.
        expect(got.at, `${side} ${arm}`).toBeGreaterThan(0);
        expect(got.at, `${side} ${arm}`).toBeLessThan(0.04);
      }
  });

  it("gives its place to a card: nothing of the menu is on the arm or comes up, and what asked for it does afterwards", async () => {
    for (const side of ["left", "right"] as const) {
      const w = await worn(side, 4, PALM_UP(0.1));
      const { con } = w;
      const names = ["nswp-arch", "nswp-world-tile"];
      const tiles = () => names.map((n) => con.group.getObjectByName(n)!.visible);
      const at = { ...con.forearm.at! };
      expect([con.open, con.forearm.has, con.forearm.side, tiles()]).toEqual([true, true, side, [true, true]]);
      con.forearm.lend(0.27);
      w.pose(PALM_UP(0.1));
      expect([con.open, tiles()]).toEqual([false, [false, false]]);
      // The arm is there as before, and the card's lower edge ends beside the wrist, clear of the fingers.
      const { foot, right } = con.forearm.at!;
      expect(new THREE.Vector3(...foot).distanceTo(new THREE.Vector3(...at.foot))).toBeLessThan(0.2);
      const wrist = new THREE.Vector3().setFromMatrixPosition(gripOf(PALM_UP(0.1), side));
      const ends = [-0.135, 0.135].map((x) => new THREE.Vector3(...foot).addScaledVector(new THREE.Vector3(...right), x).distanceTo(wrist));
      expect(Math.min(...ends)).toBeLessThan(0.13);
      expect(Math.abs(ends[0]! - ends[1]!)).toBeGreaterThan(0.1);
      con.press("open");
      con.press("world");
      w.controls.signal("show:travel");
      w.pose(PALM_UP(0.1));
      expect(con.open).toBe(false);
      con.forearm.lend(null);
      w.pose(PALM_UP(0.1));
      expect([con.open, con.describe().mount, tiles()]).toEqual([true, "wrist", [true, true]]);
      // Hanging down, it is no arm to read from: neither the menu's nor a card's.
      con.press("open");
      con.forearm.lend(0.27);
      w.pose([0.25, -0.85, 0, 0, -80, 0], 3);
      expect(con.forearm.at).toBeNull();
      expect(con.forearm.side).toBe(side);
    }
  });

  it("doesn't slide while it is open: not as the bar grows, nor as the arm turns and comes back", async () => {
    const w = await worn("left", 4, PALM_UP(0.1));
    const off = () => w.con.group.worldToLocal(w.middle("nswp-arch")).x;
    const at = off();
    for (const roll of [100, 110, 118, 122, 110, 90, 75, 65, 90]) {
      w.pose([0.1, -0.3, 0.32, 0, 0, roll], 1.5);
      expect(Math.abs(off() - at), `rolled ${roll}`).toBeLessThan(0.02);
    }
  });
});

describe("where the menu goes, by armPlace alone", () => {
  const g = (arm: Arm) => {
    const m = gripOf(arm, "left");
    const [x, y, z] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    m.extractBasis(x, y, z);
    const a = (v: THREE.Vector3) => v.toArray() as [number, number, number];
    return { at: a(new THREE.Vector3().setFromMatrixPosition(m)), palm: a(x.normalize()), z: a(z.normalize()) };
  };
  const place = (arm: Arm, was?: ArmKept, bar?: number) => armPlace(g(arm), "left", [0, 1.6, 0], was, bar);

  it("on the other side, and where it stands up over the arm, it is where the owner set it", () => {
    const arms: [string, Arm][] = [["palm up at the arm's own side", PALM_UP(-0.1)], ["read across the body", [-0.05, -0.3, 0.35, -70, 0, 30]], ["a watch checked", [0.05, -0.3, 0.35, -90, 30, -120]], ["thumb up, the back seen", [0.15, -0.3, 0.3, -30, 15, -45]]];
    for (const [name, arm] of arms) {
      const p = place(arm, undefined, 0.15);
      expect([name, p.aside]).toEqual([name, 0]);
      expect(p.menu).toEqual(place(arm).menu);
    }
  });

  it("slides by the bar's width, and not at all without a bar", () => {
    const along = (bar: number) => {
      const p = place(PALM_UP(0.1), undefined, bar);
      return p.menu.foot.reduce((s, v, i) => s + (v - p.wrist[i]!) * p.elbow[i]!, 0);
    };
    expect(along(0)).toBeCloseTo(0.103, 6);
    expect(along(0.1)).toBeCloseTo(0.008 - 0.05, 6);
    expect(along(0.15)).toBeCloseTo(0.008 - 0.075, 6);
    expect(place(PALM_UP(0.1)).aside).toBeNull();
  });

  it("is settled as it opens or changes sides, and kept", () => {
    const opened = place(PALM_UP(0.1), place(PALM_UP(0.1)), 0.1);
    expect(opened.aside).toBe(0.1);
    // A key more on the bar, or the arm turned until the menu stands up over it: as it was.
    expect(place(PALM_UP(0.1), opened, 0.125).aside).toBe(0.1);
    const up = place([0.15, -0.3, 0.3, -30, 15, -45], { seen: "back", edge: "thumb", aside: 0.1 }, 0.1);
    expect([up.seen, up.edge, up.aside]).toEqual(["back", "thumb", 0.1]);
    // Over to the other side: there, where the owner set it.
    expect(place(PALM_UP(-0.1), opened, 0.1).aside).toBe(0);
    // Put away and opened again: afresh.
    expect(place(PALM_UP(0.1), place(PALM_UP(0.1), opened), 0.125).aside).toBe(0.125);
  });
});
