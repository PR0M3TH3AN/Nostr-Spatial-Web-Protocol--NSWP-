// A held thing in the Docent's palm (docs/backlog/how-things-are-held.md, the kit's turn, piece A): the grip worked
// out from what an item already says (held.ts), the thing on the right palm by it, the arm carrying it at a desk and
// the hand where it grips in a headset, the hand closed round it, and the far levels of detail.
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import * as THREE from "three";
import { generatedLook, type ItemCollider, type ItemGrip } from "@nswp/core";
import { createDocent, docentStance, resetDocentFiles, setDocentFile } from "../src/docent.js";
import { itemBox as heldBox } from "@nswp/core";
import { howHeld, HELD_CLOSED, HELD_ONE_HAND } from "../src/held.js";
import { docentForTests } from "./docent-file.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";

let file: Awaited<ReturnType<typeof docentForTests>>;
beforeAll(async () => {
  file = await docentForTests();
});
afterEach(() => resetDocentFiles());
const ready = () => setDocentFile(file.scene, file.animations, undefined, file.extras)!;

type Said = { size: [number, number, number]; colliders: ItemCollider[]; aim: { at: [number, number, number]; zoom: number } | null };
const box = (centre: [number, number, number], size: [number, number, number]): ItemCollider => ({ shape: "box", centre, size });
/** The six starter items as their notes describe them (sites/items/*.event.json). */
const STARTERS: Record<string, Said> = {
  "dart blaster": { size: [0.075, 0.24, 0.306], colliders: [], aim: { at: [0, 0.217, -0.076], zoom: 0.6 } },
  "tin mug": { size: [0.118, 0.097, 0.086], colliders: [box([0.016, 0.049, 0], [0.118, 0.097, 0.086])], aim: null },
  "brass lantern": { size: [0.16, 0.4, 0.16], colliders: [box([0, 0.2, 0], [0.16, 0.4, 0.16])], aim: null },
  "lantern seedling": { size: [0.22, 0.42, 0.191], colliders: [box([0, 0.21, 0], [0.22, 0.42, 0.191])], aim: null },
  "old book": { size: [0.17, 0.24, 0.046], colliders: [box([0, 0.12, 0], [0.17, 0.24, 0.046])], aim: null },
  "paper pinwheel": { size: [0.223, 0.452, 0.028], colliders: [box([0, 0.226, 0.008], [0.223, 0.452, 0.028])], aim: null },
};
/** A thing to hold, its box as the item says: the middle of its base at its origin. */
const thingFor = (said: Said) => {
  const b = heldBox(said);
  const size = new THREE.Vector3(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y, size.z), new THREE.MeshBasicMaterial());
  mesh.position.set((b.max[0] + b.min[0]) / 2, (b.max[1] + b.min[1]) / 2, (b.max[2] + b.min[2]) / 2);
  const thing = new THREE.Group();
  thing.add(mesh);
  return thing;
};
const PLACES = [
  { x: 0, z: 0, yaw: 0 },
  { x: 4, z: -3, yaw: 1.1 },
  { x: -6, z: 5, yaw: -2.4 },
] as const;
const docentAt = (place: (typeof PLACES)[number]) => {
  ready();
  const d = createDocent(generatedLook("held-test-seed"));
  const scene = new THREE.Scene();
  scene.add(d.group);
  return { d, at: () => new THREE.Vector3(place.x, 1.6, place.z), yaw: () => place.yaw };
};
const walk = (d: ReturnType<typeof createDocent>, seconds: number, at: (t: number) => THREE.Vector3, yaw: (t: number) => number, level: 0 | 1 | 2 = 0) => {
  const dt = 1 / 60;
  for (let t = 0; t < seconds; t += dt) {
    d.head.position.copy(at(t));
    d.head.quaternion.setFromEuler(new THREE.Euler(0, yaw(t), 0, "YXZ"));
    d.step(dt, level);
    d.group.updateMatrixWorld(true);
  }
};
const world = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());

describe("how a thing is held, worked out from what it says", () => {
  it("takes a thing with an aim in the right hand round a handle under its back, the index along the frame, the left cupped under: aimed", () => {
    const h = howHeld(STARTERS["dart blaster"]!);
    expect(h).toMatchObject({ carry: "aimed", guessed: true });
    expect(h.grips).toHaveLength(2);
    const [main, support] = h.grips;
    expect(main).toMatchObject({ close: "wrap", closed: HELD_CLOSED.trigger, palm: [-1, 0, 0] });
    expect(main!.trigger).toBeDefined();
    // Toward its back (+z), low on it; the index ahead of the hand and above it.
    expect(main!.at[2]).toBeGreaterThan(0);
    expect(main!.at[1]).toBeLessThan(0.24 / 2);
    expect(main!.trigger![2]).toBeLessThan(main!.at[2]);
    expect(main!.trigger![1]).toBeGreaterThan(main!.at[1]);
    expect(support).toMatchObject({ close: "flat", closed: HELD_CLOSED.cupped, palm: [0, 1, 0] });
    expect(support!.at[1]).toBeLessThan(0);
  });

  it("hangs every other starter item from the right hand, as by a handle on its top, the fist just above it", () => {
    for (const [name, said] of Object.entries(STARTERS)) {
      if (said.aim) continue;
      const h = howHeld(said);
      const b = heldBox(said);
      expect(h.carry, name).toBe("side");
      expect(h.grips, name).toHaveLength(1);
      expect(h.grips[0], name).toMatchObject({ close: "wrap", closed: HELD_CLOSED.wrap, palm: [-1, 0, 0], fingers: [0, -1, 0] });
      expect(h.grips[0]!.at[1], name).toBeGreaterThan(b.max[1]);
      expect(h.grips[0]!.at[0], name).toBeCloseTo((b.min[0] + b.max[0]) / 2, 3);
    }
  });

  it("reads its box from its colliders, else its size about the middle of its base", () => {
    const mug = heldBox(STARTERS["tin mug"]!);
    [...mug.min, ...mug.max].forEach((n, i) => expect(n).toBeCloseTo([-0.043, 0.0005, -0.043, 0.075, 0.0975, 0.043][i]!, 6));
    expect(heldBox(STARTERS["dart blaster"]!)).toEqual({ min: [-0.0375, 0, -0.153], max: [0.0375, 0.24, 0.153] });
  });

  it("takes a thing wider than one hand in two flat hands under it, the right hand's first: before the body", () => {
    const h = howHeld({ size: [0.5, 0.3, 0.4], colliders: [], aim: null });
    expect(0.5).toBeGreaterThan(HELD_ONE_HAND);
    expect(h.carry).toBe("front");
    expect(h.grips.map((g) => g.close)).toEqual(["flat", "flat"]);
    expect(h.grips[0]!.at[0]).toBeGreaterThan(h.grips[1]!.at[0]);
    expect(h.grips.every((g) => g.at[1] === 0 && g.palm[1] === 1)).toBe(true);
  });
});

describe("a Docent holding a thing", () => {
  for (const place of PLACES) {
    it(`at a desk, at (${place.x}, ${place.z}) turned ${place.yaw}, hangs a small thing upright at its side from its right palm, the hand closed round it`, () => {
      const { d, at, yaw } = docentAt(place);
      const said = STARTERS["brass lantern"]!;
      const thing = thingFor(said);
      d.hold(thing, howHeld(said));
      walk(d, 0.5, at, yaw);
      const s = docentStance(d)!.held!;
      expect(s.palmOff).toBeLessThan(0.001);
      expect(s.tilt).toBeLessThan(12);
      expect(s.facing).toBeLessThan(12);
      // Off the floor, and at the right side: further right of the body's middle than the right hand rests.
      expect(s.lowest).toBeGreaterThan(0.05);
      const right = new THREE.Vector3(1, 0, 0).applyEuler(new THREE.Euler(0, place.yaw, 0, "YXZ"));
      const middle = new THREE.Box3().setFromObject(thing).getCenter(new THREE.Vector3()).sub(at(0)).dot(right);
      expect(middle).toBeGreaterThan(0.15);
      expect(d.closing.right).toEqual({ pose: "wrap", amount: HELD_CLOSED.wrap });
      expect(d.closing.left.pose).toBe("relaxed");
      // Its own size, whatever size the Docent is drawn to.
      d.setSize({ eye: 1.9, reach: 0.7, sitting: false });
      walk(d, 0.2, at, yaw);
      expect(thing.getWorldScale(new THREE.Vector3()).x).toBeCloseTo(1, 5);
      expect(docentStance(d)!.held!.palmOff).toBeLessThan(0.001);
    });

    it(`at a desk, at (${place.x}, ${place.z}) turned ${place.yaw}, carries a thing with an aim level before it, facing ahead, the left hand cupped under`, () => {
      const { d, at, yaw } = docentAt(place);
      const said = STARTERS["dart blaster"]!;
      d.hold(thingFor(said), howHeld(said));
      walk(d, 0.5, at, yaw);
      const s = docentStance(d)!.held!;
      expect(s.palmOff).toBeLessThan(0.001);
      expect(s.tilt).toBeLessThan(5);
      expect(s.facing).toBeLessThan(5);
      expect(s.support).not.toBeNull();
      expect(s.support!).toBeLessThan(0.03);
      expect(d.closing.right).toEqual({ pose: "trigger", amount: HELD_CLOSED.trigger });
      expect(d.closing.left).toEqual({ pose: "flat", amount: HELD_CLOSED.cupped });
    });
  }

  it("in a headset holds it where the hand grips, turned with the hand, the other hand its own", () => {
    const { d, at, yaw } = docentAt(PLACES[1]);
    const said = STARTERS["dart blaster"]!;
    const thing = thingFor(said);
    d.hold(thing, howHeld(said));
    walk(d, 0.3, at, yaw);
    const right = d.hands[1];
    right.visible = true;
    const shoulder = world(d.model.getObjectByName("rightUpperArm")!);
    right.position.copy(shoulder).add(new THREE.Vector3(0.05, -0.15, -0.3));
    right.quaternion.setFromEuler(new THREE.Euler(0.4, 1.1, 0.2));
    walk(d, 0.2, at, yaw);
    const s = docentStance(d)!.held!;
    expect(s.palmOff).toBeLessThan(0.001);
    // Turned with the hand: the hand turned again turns the thing as far.
    const before = thing.getWorldQuaternion(new THREE.Quaternion());
    right.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.5));
    walk(d, 0.1, at, yaw);
    expect(thing.getWorldQuaternion(new THREE.Quaternion()).angleTo(before)).toBeGreaterThan(0.3);
    // The left hand isn't put on it while the right is where its visitor's hand is.
    expect(d.closing.left.pose).toBe("relaxed");
    // Aimed where the visitor's own copy points: along a held controller's ray (a Quest's, in its grip's space).
    const turn = right.getWorldQuaternion(new THREE.Quaternion());
    const ray = new THREE.Vector3(-0.1219, -0.7018, -0.7018).normalize().applyQuaternion(turn);
    const front = new THREE.Vector3(...docentStance(d)!.held!.front).normalize();
    expect((front.angleTo(ray) * 180) / Math.PI).toBeLessThan(2);
  });

  it("in a headset, a controller held level before the body: the palm on its grip, the elbow under the shoulder", () => {
    for (const place of PLACES) {
      const { d, at, yaw } = docentAt(place);
      d.setSize({ eye: 1.8, reach: 0.66, sitting: false });
      walk(d, 0.3, at, yaw);
      // A Quest controller's grip (iwer's numbers) from a ray level and ahead, before the right shoulder.
      const turnAt = new THREE.Matrix4().makeRotationY(place.yaw);
      const ray = new THREE.Matrix4().makeTranslation(place.x, 1.4, place.z).multiply(turnAt).multiply(new THREE.Matrix4().makeTranslation(0.22, 0, -0.35));
      const grip = ray.multiply(new THREE.Matrix4().fromArray([0.9925461411476135, 3.688163374704345e-8, 0.12186937034130096, 0, -0.08617469668388367, 0.7071066498756409, 0.7018361687660217, 0, -0.0861746147274971, -0.7071068286895752, 0.7018359899520874, 0, 0.003979853354394436, -0.01585787907242775, 0.04964182525873184, 1]));
      const right = d.hands[1];
      right.visible = true;
      grip.decompose(right.position, right.quaternion, new THREE.Vector3());
      walk(d, 0.3, at, yaw);
      const s = docentStance(d)!;
      expect(s.reaching[0]!.to).toBeLessThan(s.reaching[0]!.arm);
      expect(s.handsOff[1]).toBeLessThan(0.01);
      expect(world(d.model.getObjectByName("rightLowerArm")!).y).toBeLessThan(world(d.model.getObjectByName("rightUpperArm")!).y);
    }
  });

  it("in a headset hangs anything else upright from the palm where the hand grips, facing the way the body does", () => {
    const { d, at, yaw } = docentAt(PLACES[2]);
    const said = STARTERS["tin mug"]!;
    d.hold(thingFor(said), howHeld(said));
    walk(d, 0.3, at, yaw);
    const right = d.hands[1];
    right.visible = true;
    const shoulder = world(d.model.getObjectByName("rightUpperArm")!);
    right.position.copy(shoulder).add(new THREE.Vector3(0.1, -0.2, -0.25).applyEuler(new THREE.Euler(0, PLACES[2].yaw, 0)));
    right.quaternion.setFromEuler(new THREE.Euler(0.9, PLACES[2].yaw, -0.4));
    walk(d, 0.2, at, yaw);
    const s = docentStance(d)!.held!;
    expect(s.palmOff).toBeLessThan(0.001);
    expect(s.tilt).toBeLessThan(1);
    expect(s.facing).toBeLessThan(1);
  });

  it("closes round it as its grip says, unless its visitor presses something else; the same clip pressed further closes further", () => {
    const { d, at, yaw } = docentAt(PLACES[0]);
    d.hold(thingFor(STARTERS["tin mug"]!), howHeld(STARTERS["tin mug"]!));
    d.setHands({ left: { trigger: 0, squeeze: 0 }, right: { trigger: 0, squeeze: 0 } });
    walk(d, 0.1, at, yaw);
    expect(d.closing.right).toEqual({ pose: "wrap", amount: HELD_CLOSED.wrap });
    // The squeeze alone points, as part two's hands do.
    d.setHands({ left: { trigger: 0, squeeze: 0 }, right: { trigger: 0, squeeze: 0.9 } });
    walk(d, 0.1, at, yaw);
    expect(d.closing.right.pose).toBe("point");
    // A blaster's trigger pressed all the way closes past its grip; a little, no less far than its grip.
    d.hold(thingFor(STARTERS["dart blaster"]!), howHeld(STARTERS["dart blaster"]!));
    d.setHands({ left: { trigger: 0, squeeze: 0 }, right: { trigger: 0.9, squeeze: 0 } });
    walk(d, 0.1, at, yaw);
    expect(d.closing.right).toEqual({ pose: "trigger", amount: 1 });
    d.setHands({ left: { trigger: 0, squeeze: 0 }, right: { trigger: 0.1, squeeze: 0 } });
    walk(d, 0.1, at, yaw);
    expect(d.closing.right).toEqual({ pose: "trigger", amount: HELD_CLOSED.trigger });
  });

  it("far off (level 2) keeps it in the palm with no finger pose and no second hand", () => {
    const { d, at, yaw } = docentAt(PLACES[2]);
    const said = STARTERS["dart blaster"]!;
    d.hold(thingFor(said), howHeld(said));
    walk(d, 0.5, at, yaw, 2);
    const s = docentStance(d)!.held!;
    expect(s.palmOff).toBeLessThan(0.001);
    expect(d.closing.left.pose).toBe("relaxed");
    // The fingers left as they were: the right hand's index as at rest.
    const index = d.model.getObjectByName("rightIndexProximal")!;
    const rested = index.quaternion.clone();
    walk(d, 0.3, at, yaw, 2);
    expect(index.quaternion.angleTo(rested)).toBeLessThan(1e-6);
  });

  it("at a desk, holds a thing by the grip it says: a mug pinched by its handle, carried level before it", () => {
    for (const place of PLACES) {
      const { d, at, yaw } = docentAt(place);
      const said = { ...STARTERS["tin mug"]!, grips: [{ at: [0.095, 0.053, 0.05], palm: [-1, 0, 0], fingers: [0, 0, -1], close: "pinch" } as ItemGrip], carry: "level" as const };
      const how = howHeld(said);
      expect(how.guessed).toBe(false);
      d.hold(thingFor(said), how);
      walk(d, 0.5, at, yaw);
      const s = docentStance(d)!.held!;
      expect(s.palmOff).toBeLessThan(0.001);
      expect(s.tilt).toBeLessThan(3);
      expect(s.facing).toBeLessThan(3);
      expect(d.closing.right).toEqual({ pose: "pinch", amount: HELD_CLOSED.pinch });
      // Before the body, not hanging at its side: higher than a hanging hand, ahead of the hips.
      expect(s.lowest).toBeGreaterThan(0.8);
    }
  });

  it("draws a thing carried at the shoulder as it would one at the side, which it can't draw yet", () => {
    const { d, at, yaw } = docentAt(PLACES[1]);
    const said = { ...STARTERS["old book"]!, carry: "shoulder" as const };
    d.hold(thingFor(said), howHeld(said));
    walk(d, 0.5, at, yaw);
    const shoulder = docentStance(d)!.held!;
    const { d: d2 } = docentAt(PLACES[1]);
    d2.hold(thingFor(STARTERS["old book"]!), howHeld(STARTERS["old book"]!));
    walk(d2, 0.5, at, yaw);
    expect(shoulder).toEqual(docentStance(d2)!.held!);
  });

  it("puts it down: out of its palm, and nothing held", () => {
    const { d, at, yaw } = docentAt(PLACES[0]);
    const thing = thingFor(STARTERS["old book"]!);
    d.hold(thing, howHeld(STARTERS["old book"]!));
    walk(d, 0.1, at, yaw);
    expect(d.model.getObjectByName("rightPalm")!.getObjectById(thing.id)).toBeDefined();
    d.hold(null);
    expect(thing.parent).toBeNull();
    expect(d.held).toBeNull();
    expect(docentStance(d)!.held).toBeNull();
    walk(d, 0.1, at, yaw);
    expect(d.closing.right.pose).toBe("relaxed");
  });
});

/**
 * Someone who said they hold things in their left hand (the room word `hand`, protocol/06-rooms.md): their Docent holds
 * it in its left palm by the main grip mirrored, with the right hand on a second grip, as the right hand does it above.
 */
describe("a Docent holding a thing in its left hand", () => {
  it("holds it on its left palm by the main grip mirrored, at its left side, the left hand closed round it", () => {
    const place = PLACES[1];
    const { d, at, yaw } = docentAt(place);
    const said = STARTERS["brass lantern"]!;
    const thing = thingFor(said);
    d.hold(thing, howHeld(said), "left");
    walk(d, 0.5, at, yaw);
    const s = docentStance(d)!.held!;
    expect(s.side).toBe("left");
    expect(s.palmOff).toBeLessThan(0.001);
    expect(s.tilt).toBeLessThan(12);
    expect(s.facing).toBeLessThan(12);
    expect(s.lowest).toBeGreaterThan(0.05);
    // At the left side: further left of the body's middle than the left hand rests.
    const right = new THREE.Vector3(1, 0, 0).applyEuler(new THREE.Euler(0, place.yaw, 0, "YXZ"));
    const middle = new THREE.Box3().setFromObject(thing).getCenter(new THREE.Vector3()).sub(at(0)).dot(right);
    expect(middle).toBeLessThan(-0.15);
    expect(d.closing.left).toEqual({ pose: "wrap", amount: HELD_CLOSED.wrap });
    expect(d.closing.right.pose).toBe("relaxed");
    // What it holds is said as it was, not mirrored.
    expect(d.held!.how).toEqual(howHeld(said));
  });

  it("carries a thing with an aim with the right hand cupped under it, on its second grip mirrored", () => {
    const { d, at, yaw } = docentAt(PLACES[2]);
    const said = STARTERS["dart blaster"]!;
    d.hold(thingFor(said), howHeld(said), "left");
    walk(d, 0.5, at, yaw);
    const s = docentStance(d)!.held!;
    expect(s.palmOff).toBeLessThan(0.001);
    expect(s.tilt).toBeLessThan(5);
    expect(s.facing).toBeLessThan(5);
    expect(s.support).not.toBeNull();
    expect(s.support!).toBeLessThan(0.03);
    expect(d.closing.left).toEqual({ pose: "trigger", amount: HELD_CLOSED.trigger });
    expect(d.closing.right).toEqual({ pose: "flat", amount: HELD_CLOSED.cupped });
  });

  it("in a headset holds it where the left hand grips, the right hand its own", () => {
    const { d, at, yaw } = docentAt(PLACES[0]);
    const said = STARTERS["dart blaster"]!;
    d.hold(thingFor(said), howHeld(said), "left");
    walk(d, 0.3, at, yaw);
    const left = d.hands[0];
    left.visible = true;
    const shoulder = world(d.model.getObjectByName("leftUpperArm")!);
    left.position.copy(shoulder).add(new THREE.Vector3(-0.05, -0.15, -0.3));
    left.quaternion.setFromEuler(new THREE.Euler(0.4, -1.1, -0.2));
    walk(d, 0.2, at, yaw);
    expect(docentStance(d)!.held!.palmOff).toBeLessThan(0.001);
    expect(d.closing.right.pose).toBe("relaxed");
  });

  it("moves from one hand to the other when told, and back", () => {
    const { d, at, yaw } = docentAt(PLACES[0]);
    const said = STARTERS["tin mug"]!;
    const thing = thingFor(said);
    d.hold(thing, howHeld(said));
    walk(d, 0.3, at, yaw);
    expect(docentStance(d)!.held!.side).toBe("right");
    d.hold(thing, howHeld(said), "left");
    walk(d, 0.3, at, yaw);
    expect(docentStance(d)!.held!).toMatchObject({ side: "left" });
    expect(docentStance(d)!.held!.palmOff).toBeLessThan(0.001);
    expect(d.closing.left.pose).toBe("wrap");
    d.hold(thing, howHeld(said), "right");
    walk(d, 0.3, at, yaw);
    expect(docentStance(d)!.held!).toMatchObject({ side: "right" });
    expect(docentStance(d)!.held!.palmOff).toBeLessThan(0.001);
    expect(d.closing.right.pose).toBe("wrap");
  });
});

describe("a held thing and a closed hand, with one skeleton for the whole figure", () => {
  /**
   * What each of the Docent's skinned meshes draws, against the file's own copy with a skeleton for each mesh (as three
   * gives them): its bones set as the Docent's are, every fifth corner of every mesh, on every level of detail.
   */
  const againstOwnSkeletons = (d: ReturnType<typeof createDocent>) => {
    const own = cloneSkinned(file.scene);
    const named = new Map<string, THREE.Object3D>();
    own.traverse((o) => o.name && named.set(o.name, o));
    d.model.traverse((o) => {
      const there = o !== d.model && o.name ? named.get(o.name) : undefined;
      if (there) there.position.copy(o.position), there.quaternion.copy(o.quaternion), there.scale.copy(o.scale);
    });
    own.matrixAutoUpdate = false;
    own.matrix.copy(d.model.matrixWorld);
    own.updateMatrixWorld(true);
    let most = 0;
    let meshes = 0;
    d.model.traverse((o) => {
      const mesh = o as THREE.SkinnedMesh;
      if (!mesh.isSkinnedMesh) return;
      // A level's one mesh (body, eye and chest put together) against the file's three, one after another, in the
      // order it puts them: the body, the eye, the chest.
      const level = mesh.name.endsWith("-one") ? named.get(mesh.name.slice(0, -"-one".length)) : undefined;
      const order = ["body", "eye", "screen"];
      const partOf = (m: THREE.SkinnedMesh) => order.indexOf((m.material as THREE.Material).name);
      const theirsAll = level ? (level.children.filter((c) => (c as THREE.SkinnedMesh).isSkinnedMesh) as THREE.SkinnedMesh[]).sort((a, b) => partOf(a) - partOf(b)) : [named.get(mesh.name) as THREE.SkinnedMesh];
      if (level) expect(theirsAll).toHaveLength(3);
      mesh.skeleton.update();
      const at = mesh.geometry.attributes.position as THREE.BufferAttribute;
      let from = 0;
      for (const theirs of theirsAll) {
        expect(theirs.skeleton).not.toBe(mesh.skeleton);
        theirs.skeleton.update();
        const there = theirs.geometry.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < there.count; i += 5) {
          const a = mesh.applyBoneTransform(from + i, new THREE.Vector3().fromBufferAttribute(at, from + i));
          const b = theirs.applyBoneTransform(i, new THREE.Vector3().fromBufferAttribute(there, i));
          most = Math.max(most, a.distanceTo(b));
        }
        from += there.count;
      }
      // After them, the look's accessory, in the same draw (its places checked in docent.test.ts).
      let worn = 0;
      if (level) d.model.getObjectByName(`accessory-${d.look.accessory}`)?.traverse((o) => (o as THREE.Mesh).isMesh && (worn += (o as THREE.Mesh).geometry.attributes.position!.count));
      expect(from + worn).toBe(at.count);
      meshes++;
    });
    return { most, meshes };
  };
  for (const level of [0, 1, 2] as const)
    it(`moves every mesh as a skeleton of its own would, at level ${level}: the hand closed round a blaster, its trigger pressed`, () => {
      const { d, at, yaw } = docentAt(PLACES[1]);
      const said = STARTERS["dart blaster"]!;
      d.hold(thingFor(said), howHeld(said));
      d.setHands({ left: { trigger: 0, squeeze: 0 }, right: { trigger: 0.9, squeeze: 0 } });
      walk(d, 0.5, at, yaw, level);
      // The nearest two close the fingers; the far one holds it in the palm with none.
      if (level < 2) expect(d.closing.right).toEqual({ pose: "trigger", amount: 1 });
      expect(d.held?.thing).toBeDefined();
      const { most, meshes } = againstOwnSkeletons(d);
      // One mesh at each level: its body, eye and chest put together.
      expect(meshes).toBe(3);
      expect(most).toBeLessThan(1e-5);
    });
  it("moves every mesh as its own would with the thing swapped to the other hand", () => {
    const { d, at, yaw } = docentAt(PLACES[2]);
    const said = STARTERS["tin mug"]!;
    d.hold(thingFor(said), howHeld(said), "left");
    walk(d, 0.3, at, yaw, 0);
    expect(d.held?.side).toBe("left");
    expect(againstOwnSkeletons(d).most).toBeLessThan(1e-5);
  });
});
