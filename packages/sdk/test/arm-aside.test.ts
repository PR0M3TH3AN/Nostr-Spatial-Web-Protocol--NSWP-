import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { armPlace, type ArmKept } from "../src/arm-up.js";
import { createConsole } from "../src/console.js";
import { buildHeldHand } from "../src/held-hands.js";
import { drawnLast, HANDS_ORDER } from "../src/input.js";
import { SAID_LINE } from "../src/said-line.js";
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
  // Where a tracked hand's joints hang, as input.ts draws them: one of each hand.
  const joints = [new THREE.Group(), new THREE.Group()] as const;
  for (const j of joints) {
    j.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.01), new THREE.MeshBasicMaterial()));
    drawnLast(j);
    rig.add(j);
  }
  const renderer = { xr: { isPresenting: true, getControllerGrip: (i: number) => grips[i], getHand: (i: number) => joints[i], getSession: () => session } } as unknown as THREE.WebGLRenderer;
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
  const held = buildHeldHand((await load(`controller-${side}.glb`)) as never, (await load(`hand-${side}.glb`)) as never, side, drawnLast);
  // In its pose, as input.ts draws it every frame: out of it, its wrist points away from the forearm.
  held.pose(undefined);
  own.add(held.group);
  const pressing = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.1), new THREE.MeshBasicMaterial());
  drawnLast(pressing);
  grips[side === "left" ? 1 : 0].add(pressing);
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
  /** Whether the hand or its controller is over a point, from the eyes, and drawn after what is there (`drawnAt`), near or far. */
  const parts: { t: THREE.Triangle; of: THREE.Mesh }[] = [];
  held.group.updateMatrixWorld(true);
  held.group.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    // The controller as drawn in one piece moves its corners on the graphics card; its parts are here beside it.
    if (!m.isMesh || !m.geometry.index || m.name === "nswp-held-controller") return;
    if (m.isSkinnedMesh) m.skeleton.update();
    const at = Array.from({ length: m.geometry.getAttribute("position").count }, (_, i) => m.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(m.matrixWorld));
    const index = m.geometry.index;
    for (let i = 0; i < index.count; i += 3) parts.push({ t: new THREE.Triangle(at[index.getX(i)], at[index.getX(i + 1)], at[index.getX(i + 2)]), of: m });
  });
  const spot = new THREE.Vector3();
  const hidden = (p: THREE.Vector3, drawnAt = bar.renderOrder) => {
    const ray = new THREE.Ray(EYES.clone(), p.clone().sub(EYES).normalize());
    return parts.some(({ t, of }) => of.renderOrder > drawnAt && ray.intersectTriangle(t.a, t.b, t.c, false, spot) !== null);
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
    return { at: along[2]!.clone().sub(middle("nswp-arch")).dot(up), hidden: along.filter((p) => hidden(p, mesh.renderOrder)).length, covered: along.filter((p) => hidden(p, -1)).length };
  };
  /** The place in the order of drawing of everything drawn under `of`, lowest and highest (the menu's own shown or not). */
  const orders = (...of: THREE.Object3D[]) => {
    const all: number[] = [];
    for (const o of of) o.traverse((x) => void (((x as THREE.Mesh).isMesh || (x as THREE.LineSegments).isLineSegments) && x.name !== "nswp-said" && (x.visible || of[0] === con.group) && all.push(x.renderOrder)));
    return [Math.min(...all), Math.max(...all)] as const;
  };
  const drawn = () => ({
    menu: orders(con.group),
    line: con.group.getObjectByName("nswp-said")!.renderOrder,
    wearing: orders(held.group, joints[side === "left" ? 0 : 1]),
    pressing: orders(pressing, joints[side === "left" ? 1 : 0]),
  });
  return { con, controls, pose, measure, middle, line, drawn, leave: () => con.update(0.02, camera, false) };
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
        // With the palm up the wrist is really there, between them and the eyes: it is the order that keeps them clear.
        if (arm !== PALM_DOWN) expect(got.covered, `${side} ${arm}`).toBeGreaterThan(0);
        // Where it was before the menu slid: the menu's own middle there is 10.3 cm up the arm, the arch 8 cm.
        expect(got.at, `${side} ${arm}`).toBeGreaterThan(0);
        expect(got.at, `${side} ${arm}`).toBeLessThan(0.04);
      }
  });

  it("only the said line is over the wrist that wears the menu; the menu is under both hands, and the other hand is over all", async () => {
    const LAST = [HANDS_ORDER, HANDS_ORDER + 1];
    for (const side of ["left", "right"] as const) {
      const w = await worn(side, 4, PALM_UP(0.1));
      const usual = w.drawn();
      expect([usual.wearing, usual.pressing], side).toEqual([LAST, [HANDS_ORDER, HANDS_ORDER]]);
      w.line("You are in the room", "Everybody here hears you.");
      const said = w.drawn();
      expect(said.menu, side).toEqual(usual.menu);
      expect(said.wearing[0], `${side}: over the menu`).toBeGreaterThan(said.menu[1]);
      expect(said.line, `${side}: over the wrist`).toBeGreaterThan(said.wearing[1]);
      expect(said.pressing, `${side}: over the line`).toEqual([HANDS_ORDER, HANDS_ORDER]);
      expect(said.pressing[0]).toBeGreaterThan(said.line);
      // The menu put away, the line is low in front of the eyes, under both hands. Open again: over the wrist.
      w.con.press("open");
      w.pose(PALM_UP(0.1), 0.1);
      expect(w.drawn().wearing, `${side}: put away`).toEqual(LAST);
      w.con.press("open");
      w.pose(PALM_UP(0.1), 0.1);
      expect(w.drawn().wearing[1], `${side}: open again`).toBeLessThan(said.line);
      // The headset left with a line up.
      w.leave();
      expect(w.drawn().wearing, `${side}: left`).toEqual(LAST);
    }
  });

  it("the hand is last again once the line is gone, and with the switch off it always is", async () => {
    const now = vi.spyOn(performance, "now");
    const w = await worn("left", 4, PALM_UP(0.1));
    w.line("You are in the room");
    expect(w.drawn().wearing[0]).toBeLessThan(HANDS_ORDER);
    now.mockReturnValue(performance.now() + 60_000);
    w.pose(PALM_UP(0.1), 0.1);
    now.mockRestore();
    expect(w.drawn().wearing[0]).toBe(HANDS_ORDER);
    const kept = SAID_LINE.overWrist;
    (SAID_LINE as { overWrist: boolean }).overWrist = false;
    try {
      expect(w.line("You are in the room").hidden).toBeGreaterThan(0);
      expect(w.drawn().wearing[0]).toBe(HANDS_ORDER);
    } finally {
      (SAID_LINE as { overWrist: boolean }).overWrist = kept;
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
