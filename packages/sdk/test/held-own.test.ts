// A visitor's own held thing in a headset, by its grip (piece B, step 3): in the palm by the grip's point, aimed along
// the holding hand's ray or hanging upright, mirrored for the left hand, and the artist's held hand closed round it.
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { howHeld, type HeldGrip } from "@nswp/core";
import { heldInPalm, heldTurn, holdInHand, mirroredGrip, palmOnGrip } from "../src/held.js";
import * as three from "../src/three.js";
import { buildHeldHand, heldModelOn } from "../src/held-hands.js";
import { heldUntilWarm } from "../src/warm.js";

const blaster = howHeld({ size: [0.075, 0.24, 0.306], colliders: [], aim: { at: [0, 0.217, -0.076], zoom: 0.6 } });
const deg = (r: number) => (r * 180) / Math.PI;

describe("a thing in a palm by its grip", () => {
  /** A grip somewhere, turned somehow, with a palm on it. */
  const grip = () => {
    const g = new THREE.Group();
    g.position.set(0.3, 1.2, -0.4);
    g.quaternion.setFromEuler(new THREE.Euler(0.6, -0.8, 0.3));
    const scene = new THREE.Scene();
    scene.add(g);
    return g;
  };
  const front = (o: THREE.Object3D) => new THREE.Vector3(0, 0, -1).applyQuaternion(o.getWorldQuaternion(new THREE.Quaternion()));

  it("puts the grip's point on the palm, turned as the grip says", () => {
    const palm = palmOnGrip("right");
    grip().add(palm);
    const thing = new THREE.Group();
    palm.add(thing);
    const g = blaster.grips[0]!;
    heldInPalm(thing, palm, g);
    thing.updateWorldMatrix(true, false);
    expect(thing.localToWorld(new THREE.Vector3(...g.at)).distanceTo(palm.getWorldPosition(new THREE.Vector3()))).toBeLessThan(1e-6);
    expect(thing.getWorldQuaternion(new THREE.Quaternion()).angleTo(palm.getWorldQuaternion(new THREE.Quaternion()).multiply(heldTurn(g)))).toBeLessThan(1e-6);
  });

  it("aims a thing along a way, its grip's point still on the palm; hangs one upright facing a way", () => {
    const palm = palmOnGrip("right");
    grip().add(palm);
    const thing = new THREE.Group();
    palm.add(thing);
    const g = blaster.grips[0]!;
    const ray = new THREE.Vector3(0.2, -0.1, -1).normalize();
    heldInPalm(thing, palm, g, { along: ray });
    thing.updateWorldMatrix(true, false);
    expect(deg(front(thing).angleTo(ray))).toBeLessThan(0.01);
    expect(thing.localToWorld(new THREE.Vector3(...g.at)).distanceTo(palm.getWorldPosition(new THREE.Vector3()))).toBeLessThan(1e-6);
    heldInPalm(thing, palm, g, { facing: ray });
    thing.updateWorldMatrix(true, false);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(thing.getWorldQuaternion(new THREE.Quaternion()));
    expect(deg(up.angleTo(new THREE.Vector3(0, 1, 0)))).toBeLessThan(0.01);
    expect(deg(front(thing).setY(0).angleTo(ray.clone().setY(0)))).toBeLessThan(0.01);
  });

  it("puts a palm on a grip as the Docent's is: the fingers along -Y, facing -X on a right hand and +X on a left", () => {
    const way = (side: "left" | "right", v: THREE.Vector3) => v.applyQuaternion(palmOnGrip(side).quaternion).toArray().map((n) => Math.round(n * 1000) / 1000 + 0);
    expect(way("right", new THREE.Vector3(0, 0, -1))).toEqual([0, -1, 0]);
    expect(way("right", new THREE.Vector3(0, -1, 0))).toEqual([-1, 0, 0]);
    expect(way("left", new THREE.Vector3(0, 0, -1))).toEqual([0, -1, 0]);
    expect(way("left", new THREE.Vector3(0, -1, 0))).toEqual([1, 0, 0]);
  });

  it("turns a grip over for the left hand", () => {
    const g: HeldGrip = { at: [0.02, 0.05, 0.1], palm: [-1, 0, 0], fingers: [0.1, -0.25, -1], close: "wrap", closed: 0.48, trigger: [0.01, 0.09, 0.05] };
    expect(mirroredGrip(g)).toEqual({ ...g, at: [-0.02, 0.05, 0.1], palm: [1, 0, 0], fingers: [-0.1, -0.25, -1], trigger: [-0.01, 0.09, 0.05] });
  });

  it("holds a world's own thing in either hand by one call (holdInHand): the grip mirrored for the left, aimed or hung", () => {
    const ray = new THREE.Vector3(0.2, -0.1, -1).normalize();
    for (const side of ["right", "left"] as const) {
      const palm = palmOnGrip(side);
      grip().add(palm);
      const thing = new THREE.Group();
      // Not yet in the palm: holdInHand puts it there.
      const used = holdInHand(thing, palm, blaster, side, ray);
      expect(thing.parent).toBe(palm);
      expect(used).toEqual(side === "left" ? mirroredGrip(blaster.grips[0]!) : blaster.grips[0]!);
      thing.updateWorldMatrix(true, false);
      expect(thing.localToWorld(new THREE.Vector3(...used.at)).distanceTo(palm.getWorldPosition(new THREE.Vector3()))).toBeLessThan(1e-6);
      // The blaster is carried aimed: along the ray.
      expect(deg(front(thing).angleTo(ray))).toBeLessThan(0.01);
      // With no way given, turned as its grip says.
      holdInHand(thing, palm, blaster, side);
      thing.updateWorldMatrix(true, false);
      expect(thing.getWorldQuaternion(new THREE.Quaternion()).angleTo(palm.getWorldQuaternion(new THREE.Quaternion()).multiply(heldTurn(used)))).toBeLessThan(1e-6);
    }
    // Something hung from a hand is upright, facing the way the hand points.
    const bag = { grips: [{ ...blaster.grips[0]!, close: "wrap" as const }], carry: "side" as const };
    const palm = palmOnGrip("left");
    grip().add(palm);
    const thing = new THREE.Group();
    holdInHand(thing, palm, bag, "left", ray);
    thing.updateWorldMatrix(true, false);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(thing.getWorldQuaternion(new THREE.Quaternion()));
    expect(deg(up.angleTo(new THREE.Vector3(0, 1, 0)))).toBeLessThan(0.01);
  });

  it("are a world's to use from the kit's three entry: what the playground had to copy", () => {
    for (const name of ["holdInHand", "heldInPalm", "heldTurn", "mirroredGrip", "palmOnGrip", "heldModelOn", "howHeld"]) expect(typeof (three as Record<string, unknown>)[name]).toBe("function");
  });
});

describe("the artist's held hand holding a thing", () => {
  /** A held hand and its controller, as their files come: the hand with a palm and a grip clip moving one finger. */
  const files = (withClip: boolean) => {
    const ctl = { scene: new THREE.Group(), animations: [] as THREE.AnimationClip[] };
    ctl.scene.add(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1, 0.05)));
    const scene = new THREE.Group();
    const finger = new THREE.Bone();
    finger.name = "index";
    const palm = new THREE.Object3D();
    palm.name = "palm";
    scene.add(finger, palm);
    const closed = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 1.2);
    // The controller's clips are poses held as they are; a grip clip goes from open at 0 s to closed at 1 s.
    const pose = (to: THREE.Quaternion) => new THREE.QuaternionKeyframeTrack("index.quaternion", [0], to.toArray());
    const closing = (to: THREE.Quaternion) => new THREE.QuaternionKeyframeTrack("index.quaternion", [0, 1], [0, 0, 0, 1, ...to.toArray()]);
    const animations = [new THREE.AnimationClip("hold", 1, [pose(new THREE.Quaternion())]), new THREE.AnimationClip("fingers-squeezed", 1, [pose(closed)]), new THREE.AnimationClip("fingers-open", 1, [pose(new THREE.Quaternion())])];
    if (withClip) animations.push(new THREE.AnimationClip("hand-trigger-right", 1, [closing(closed)]));
    return { ctl, hand: { scene, animations }, finger };
  };

  it("hides its controller and closes by the grip's clip, at how far the grip closes; puts it down again", () => {
    const { ctl, hand, finger } = files(true);
    const model = buildHeldHand(ctl, hand, "right", () => {});
    expect(model.palm?.name).toBe("palm");
    const grip = new THREE.Group();
    grip.add(model.group);
    expect(heldModelOn(grip)).toBe(model);
    model.hold({ pose: "trigger", amount: 0.48 });
    model.pose(null);
    expect(ctl.scene.visible).toBe(false);
    expect(model.holding).toEqual({ pose: "trigger", amount: 0.48, clip: true });
    // Held at 0.48 of the clip: the finger part way closed, toward its pose at the clip's end.
    expect(finger.quaternion.angleTo(new THREE.Quaternion())).toBeGreaterThan(0.1);
    model.hold(null);
    model.pose(null);
    expect(ctl.scene.visible).toBe(true);
    expect(model.holding).toBeNull();
  });

  it("closes by its own squeeze where its file has no grip clip", () => {
    const { ctl, hand, finger } = files(false);
    const model = buildHeldHand(ctl, hand, "right", () => {});
    model.pose(null);
    const open = finger.quaternion.clone();
    model.hold({ pose: "wrap", amount: 1 });
    model.pose(null);
    expect(model.holding).toEqual({ pose: "wrap", amount: 1, clip: false });
    expect(finger.quaternion.angleTo(open)).toBeGreaterThan(0.3);
  });
});

describe("the held controller in a few draws", () => {
  /** A controller of a shell and a button that goes down 4 mm under its pressed_value node, as the file has them. */
  const controller = () => {
    const ctl = { scene: new THREE.Group(), animations: [] as THREE.AnimationClip[] };
    ctl.scene.add(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1, 0.05)));
    const value = new THREE.Object3D();
    value.name = "a_button_pressed_value";
    const min = new THREE.Object3D();
    min.name = "a_button_pressed_min";
    const max = new THREE.Object3D();
    max.name = "a_button_pressed_max";
    max.position.set(0, -0.004, 0);
    const button = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.002, 0.01));
    button.position.set(0, 0.051, 0);
    value.add(button);
    ctl.scene.add(value, min, max);
    const model = buildHeldHand(ctl, { scene: new THREE.Group(), animations: [] }, "right", () => {});
    const one = model.group.getObjectByName("nswp-held-controller") as THREE.Mesh;
    const lines = one.children[0] as THREE.LineSegments;
    /** As a frame draws it: the matrices worked out, then the parts' places asked for just before the draw. */
    const draw = () => {
      model.group.updateMatrixWorld(true);
      one.onBeforeRender(null as never, null as never, null as never, null as never, null as never, null as never);
    };
    /** Where a point of the one mesh is drawn now, as the graphics card puts it: by its part's matrix. */
    const drawnAt = (k: number) => {
      const g = one.geometry;
      return new THREE.Vector3().fromBufferAttribute(g.getAttribute("position") as THREE.BufferAttribute, k).applyMatrix4((one.userData.nswpHeldParts as THREE.Matrix4[])[g.getAttribute("heldPart")!.getX(k)]!);
    };
    const pad = (a: number) => ({ buttons: [0, 0, 0, 0, a].map((n) => ({ pressed: !!n, touched: !!n, value: n })), axes: [0, 0, 0, 0] }) as never;
    return { ctl, model, one, lines, draw, drawnAt, pad };
  };

  it("draws its parts as one mesh and their edges as one set of lines, each part where the file moves it", () => {
    const { model, one, draw, drawnAt, pad } = controller();
    const drawn: string[] = [];
    // What it draws once shown: the group itself is held undrawn until its programs are made (holdUntilWarm, warm.ts).
    expect(heldUntilWarm()).toBeGreaterThan(0);
    for (const c of model.group.children) c.traverseVisible((o) => ((o as THREE.Mesh).isMesh || (o as THREE.LineSegments).isLineSegments) && drawn.push((o as THREE.LineSegments).isLineSegments ? "lines" : o.name));
    expect(drawn).toEqual(["nswp-held-controller", "lines"]);
    expect(one.geometry.getAttribute("position").count).toBe(48);
    // The button's lowest points (its part's, after the shell's 24) sit on the shell's top, and go down 4 mm pressed.
    const lowest = () => Math.min(...Array.from({ length: 24 }, (_, k) => drawnAt(24 + k).y));
    draw();
    expect(lowest()).toBeCloseTo(0.05, 5);
    model.pose(pad(1));
    draw();
    expect(lowest()).toBeCloseTo(0.046, 5);
    // The shell where it was.
    expect(Math.min(...Array.from({ length: 24 }, (_, k) => drawnAt(k).y))).toBeCloseTo(-0.05, 5);
  });

  it("writes no points again when a part moves, or when nothing moves: only the moved part's matrix changes", () => {
    const { model, one, lines, draw, pad } = controller();
    const attrs = [...Object.values(one.geometry.attributes), one.geometry.index!, ...Object.values(lines.geometry.attributes)];
    const versions = () => attrs.map((a) => a.version);
    const sent = versions();
    const at = one.userData.nswpHeldParts as THREE.Matrix4[];
    draw();
    const still = at.map((m) => m.clone());
    model.pose(pad(0));
    draw();
    expect(at.every((m, k) => m.equals(still[k]!))).toBe(true);
    model.pose(pad(1));
    draw();
    expect(at[0]!.equals(still[0]!)).toBe(true);
    expect(at[1]!.equals(still[1]!)).toBe(false);
    expect(versions()).toEqual(sent);
  });
});

describe("the kit's held controllers, as shipped", () => {
  it("draw a plainer shell and stick with the edges of their full shapes, and nothing of the file's besides", async () => {
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
    for (const side of ["left", "right"] as const) {
      const bytes = readFileSync(join(__dirname, "..", "assets", "hands", `controller-${side}.glb`));
      const gltf = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) as ArrayBuffer, "");
      // The file's own: the shell and the stick each a mesh and its full shape's edges beside it.
      const fileLines: THREE.LineSegments[] = [];
      gltf.scene.traverse((o) => (o as THREE.LineSegments).isLineSegments && fileLines.push(o as THREE.LineSegments));
      expect(fileLines.map((l) => l.parent!.name).sort(), side).toEqual(["controller_mesh", "thumbstick"]);
      const shell = (gltf.scene.getObjectByName("controller_mesh")!.children.find((o) => (o as THREE.Mesh).isMesh) as THREE.Mesh).geometry;
      expect(shell.index!.count / 3, side).toBeLessThanOrEqual(800);
      const model = buildHeldHand({ scene: gltf.scene, animations: gltf.animations }, { scene: new THREE.Group(), animations: [] }, side, () => {});
      const drawn: THREE.Object3D[] = [];
      for (const c of model.group.children) c.traverseVisible((o) => ((o as THREE.Mesh).isMesh || (o as THREE.LineSegments).isLineSegments) && drawn.push(o));
      expect(drawn.map((o) => o.name || o.type), side).toEqual(["nswp-held-controller", "LineSegments"]);
      // Its lines hold the file's own edges for those two, every point of them.
      const lines = (drawn[1] as THREE.LineSegments).geometry.getAttribute("position");
      const own = fileLines.reduce((n, l) => n + l.geometry.getAttribute("position").count, 0);
      expect(lines.count, side).toBeGreaterThan(own);
      const triangles = (drawn[0] as THREE.Mesh).geometry.index!.count / 3;
      expect(triangles, side).toBeLessThan(2000);
    }
  });
});

describe("the kit's held hands, as shipped", () => {
  it("each have a palm and the artist's six grip clips for its side, and no picture", async () => {
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    for (const side of ["left", "right"] as const) {
      const bytes = readFileSync(join(__dirname, "..", "assets", "hands", `hand-${side}.glb`));
      const json = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString("utf8")) as { nodes: { name?: string }[]; animations: { name: string }[]; images?: unknown[]; textures?: unknown[] };
      expect(json.nodes.some((n) => n.name === "palm"), side).toBe(true);
      for (const pose of ["relaxed", "wrap", "pinch", "flat", "point", "trigger"]) expect(json.animations.map((a) => a.name), side).toContain(`hand-${pose}-${side}`);
      expect([json.images?.length ?? 0, json.textures?.length ?? 0], side).toEqual([0, 0]);
    }
  });
});
