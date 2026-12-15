// The Docent as the kit's figure (packages/sdk/src/docent.ts, docent-walk.ts, docent-paint.ts;
// docs/plans/docent-figure.md, slice 1): measured from the artist's own file, painted in a look, walked and turned
// from where the head is, an arm reaching a tracked hand within its own reach, and the cap on how many move fully.
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import * as THREE from "three";
import { generatedLook } from "@nswp/core";
import { createDocent, docentFile, docentFit, docentMeshBySize, docentPixelsPerMetre, docentPlan, docentStance, DOCENT_BODY_SCALE, DOCENT_LIMITS, DOCENT_MESH, resetDocentFiles, setDocentFile } from "../src/docent.js";
import { twoBone, Walker } from "../src/docent-walk.js";
import { inPalette } from "../src/docent-paint.js";
import { docentForTests } from "./docent-file.js";
import { SIZE_READING, sizeBody } from "../src/size-reader.js";

let file: Awaited<ReturnType<typeof docentForTests>>;
beforeAll(async () => {
  file = await docentForTests();
});
afterEach(() => resetDocentFiles());

const ready = () => setDocentFile(file.scene, file.animations, undefined, file.extras)!;
const look = generatedLook("docent-test-seed");
/**
 * Where the rig's checks stand and which way they face (the agents session's rule, D158: a rig test stands at the
 * origin facing -Z only once): there, and twice away from the origin, facing elsewhere. A hand turned by the body's
 * own turn twice over, or a point left in the wrong space, shows only away from there.
 */
const PLACES = [
  { name: "at the origin, facing -Z", x: 0, z: 0, yaw: 0 },
  { name: "at (4, -3), turned 1.1", x: 4, z: -3, yaw: 1.1 },
  { name: "at (-6, 5), turned -2.4", x: -6, z: 5, yaw: -2.4 },
] as const;
/** The way a head at `yaw` faces, flat. */
const ahead = (yaw: number) => new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(0, yaw, 0, "YXZ"));
/** Each hand's angle off its forearm, as a test expects it: the fingers along the forearm, within a few degrees. */
const HAND_ANGLE_MOST = 5;
const world = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
/** Moves a Docent's head as a room would, frame by frame: `at(t)` its eyes, `yaw(t)` which way it faces. */
const walk = (d: ReturnType<typeof createDocent>, seconds: number, at: (t: number) => THREE.Vector3, yaw: (t: number) => number = () => 0) => {
  const dt = 1 / 60;
  for (let t = 0; t < seconds; t += dt) {
    d.head.position.copy(at(t));
    d.head.quaternion.setFromEuler(new THREE.Euler(0, yaw(t), 0, "YXZ"));
    d.step(dt);
    d.group.updateMatrixWorld(true);
  }
};

describe("the Docent's file", () => {
  it("is measured from its own bones, read by name", () => {
    const f = ready();
    // The artist's measurements (bitportal-art DELIVERY.md): thigh 0.33, shin 0.345, elbow 0.234 out, forearm 0.266.
    expect(f.legs.thigh).toBeCloseTo(0.33, 2);
    expect(f.legs.shin).toBeCloseTo(0.345, 2);
    expect(f.arms.upper).toBeCloseTo(0.234, 2);
    expect(f.arms.fore).toBeCloseTo(0.266, 2);
    // The torso from the skin: about as wide as the shoulders reach in, and deep enough for the round belly.
    expect(f.torso.halfX).toBeGreaterThan(0.15);
    expect(f.torso.halfX).toBeLessThan(0.36);
    expect(f.torso.halfZ).toBeGreaterThan(0.1);
    // Its eyes, standing as the walker stands it, a little under the artist's 1.567 m.
    expect(f.eyes).toBeGreaterThan(1.45);
    expect(f.eyes).toBeLessThan(1.6);
  });
  it("is fetched once, and a file that can't be had leaves the figure empty", async () => {
    expect(await docentFile("/nowhere/")).toBeNull();
    const d = createDocent(look, { at: "/nowhere/" });
    expect(await d.ready).toBe(false);
    expect(d.model.children).toHaveLength(0);
    expect(docentFile("/nowhere/")).toBe(docentFile("/nowhere/"));
  });
});

describe("a Docent", () => {
  it("is a copy of the one file, in its own look's paint", async () => {
    ready();
    const a = createDocent(look);
    const b = createDocent({ ...generatedLook("someone else"), accessory: look.accessory });
    expect(await a.ready).toBe(true);
    const meshes = (d: typeof a) => {
      const all: THREE.Mesh[] = [];
      d.model.traverse((o) => (o as THREE.Mesh).isMesh && all.push(o as THREE.Mesh));
      return all;
    };
    // The same shapes, never copied (each level's one shape made once, for every Docent with that accessory; each draws
    // its own copy of it, its buffers shared); materials of its own: body, eye and chest (holding their pictures), and
    // the one every level draws with.
    expect(meshes(a).map((m) => m.geometry.attributes.position)).toEqual(meshes(b).map((m) => m.geometry.attributes.position));
    for (const [i, m] of meshes(a).entries()) expect(m.geometry.attributes.position).toBe(meshes(b)[i]!.geometry.attributes.position);
    expect(a.materials.map((m) => m.name).sort()).toEqual(["body", "eye", "one", "screen"]);
    for (const m of a.materials) expect(b.materials).not.toContain(m);
    const paint = (a.metal.userData as { paint: Record<string, { value: THREE.Color }> }).paint;
    expect(`#${paint.pShell!.value.getHexString()}`).toBe(look.color);
    expect(`#${paint.pTrim!.value.getHexString()}`).toBe(look.accent);
    expect(`#${paint.pGlow!.value.getHexString()}`).toBe(look.light);
    // One program for every Docent's body.
    expect((a.metal as THREE.Material).customProgramCacheKey()).toBe((b.metal as THREE.Material).customProgramCacheKey());
  });
  it("is one mesh at every level of detail, body, eye and chest told apart by each point, its shapes every Docent's", async () => {
    ready();
    const a = createDocent(look);
    const b = createDocent({ ...generatedLook("someone else"), accessory: look.accessory });
    expect(await a.ready).toBe(true);
    await b.ready;
    const at = (d: typeof a, level: string) => d.model.getObjectByName(level)!.children.filter((o) => (o as THREE.Mesh).isMesh) as THREE.SkinnedMesh[];
    const shapes = new Set<THREE.BufferAttribute>();
    for (const level of ["LOD0", "LOD1", "LOD2"]) {
      expect(at(a, level)).toHaveLength(1);
      const one = at(a, level)[0]!;
      expect(one.material).toBe(at(a, "LOD2")[0]!.material);
      expect((one.material as THREE.Material).name).toBe("one");
      expect(one.geometry.attributes.position).toBe(at(b, level)[0]!.geometry.attributes.position);
      expect(one.geometry.index).toBe(at(b, level)[0]!.geometry.index);
      shapes.add(one.geometry.attributes.position as THREE.BufferAttribute);
      // The body's points first, then the eye's, then the chest's: what lies on the body is drawn after it. Then the
      // look's accessory, painted as the body is.
      const part = [...one.geometry.attributes.part!.array];
      const accessoryFrom = part.lastIndexOf(2) + 1;
      expect(new Set(part)).toEqual(new Set([0, 1, 2]));
      expect(part.slice(0, accessoryFrom)).toEqual(part.slice(0, accessoryFrom).sort((x, y) => x - y));
      expect(part.slice(accessoryFrom).every((p) => p === 0)).toBe(true);
      expect(one.skeleton).toBe(at(a, "LOD2")[0]!.skeleton);
    }
    // The eye's and the chest's own materials hold their pictures (what an engine's Docent reads, engine-people.ts),
    // and the one material reads those very uniforms: a new face shows at every level.
    const one = at(a, "LOD0")[0]!.material as THREE.Material;
    const uniforms = one.userData.uniforms as Record<string, unknown>;
    const ledOf = (name: string) => a.materials.find((m) => m.name === name)!.userData.led as Record<string, unknown>;
    expect(uniforms.eAtlas).toBe(ledOf("eye").ledAtlas);
    expect(uniforms.eTile).toBe(ledOf("eye").ledTile);
    expect(uniforms.cAtlas).toBe(ledOf("screen").ledAtlas);
    // Finer up close: three shapes, each level its own.
    expect(shapes.size).toBe(3);
    const points = ["LOD0", "LOD1", "LOD2"].map((l) => at(a, l)[0]!.geometry.attributes.position!.count);
    expect(points[0]).toBeGreaterThan(points[1]!);
    expect(points[1]).toBeGreaterThan(points[2]!);
  });

  it("moves its skinned meshes with one skeleton, its own", async () => {
    ready();
    const a = createDocent(look);
    const b = createDocent(generatedLook("someone else"));
    expect(await a.ready).toBe(true);
    const skeletons = (d: typeof a) => {
      const all: THREE.Skeleton[] = [];
      d.model.traverse((o) => (o as THREE.SkinnedMesh).isSkinnedMesh && all.push((o as THREE.SkinnedMesh).skeleton));
      return all;
    };
    // Three levels of detail, one mesh each, on the file's 57 bones: worked out and sent once a frame, not three times.
    // Never another Docent's.
    expect(skeletons(a)).toHaveLength(3);
    expect(new Set(skeletons(a)).size).toBe(1);
    expect(skeletons(a)[0]!.bones).toHaveLength(57);
    expect(skeletons(b)[0]).not.toBe(skeletons(a)[0]);
    expect(skeletons(a)[0]!.bones[0]).not.toBe(skeletons(b)[0]!.bones[0]);
  });
  it("changes level of detail mid-walk with no jump: the level it changes to draws from the bones as they are that frame", () => {
    ready();
    const d = createDocent(look);
    const scene = new THREE.Scene();
    scene.add(d.group);
    const lod = (n: number) => {
      const all: THREE.SkinnedMesh[] = [];
      d.model.getObjectByName(`LOD${n}`)!.traverse((o) => (o as THREE.SkinnedMesh).isSkinnedMesh && all.push(o as THREE.SkinnedMesh));
      return all;
    };
    // What a mesh would draw with a skeleton of its own, worked out now from the same bones and rests.
    const ownSkeleton = (m: THREE.SkinnedMesh) => {
      const own = new THREE.Skeleton(m.skeleton.bones, m.skeleton.boneInverses.map((x) => x.clone()));
      own.update();
      return own;
    };
    const drawn = (m: THREE.SkinnedMesh, i: number, s = m.skeleton) => {
      const was = m.skeleton;
      m.skeleton = s;
      const p = m.applyBoneTransform(i, new THREE.Vector3().fromBufferAttribute(m.geometry.attributes.position as THREE.BufferAttribute, i));
      m.skeleton = was;
      return p;
    };
    // Walking: level 0 for half a second, then level 1, then level 0 again. Each frame, as the renderer does, the
    // skeleton of what is shown is worked out once, and only that one.
    const dt = 1 / 60;
    let most = 0;
    for (let f = 0; f < 90; f++) {
      const level = f >= 30 && f < 60 ? 1 : 0;
      d.head.position.set(f * 0.02, 1.6, -f * 0.02);
      d.head.quaternion.setFromEuler(new THREE.Euler(0, f * 0.01, 0, "YXZ"));
      d.step(dt, level);
      d.group.updateMatrixWorld(true);
      const shown = lod(level);
      for (const s of new Set(shown.map((m) => m.skeleton))) s.update();
      // Every shown piece, at every corner a tenth of the way along, draws as one with a skeleton of its own would:
      // the frame it is first shown again too, never from the bones as they were when it was last shown.
      for (const m of shown) {
        const own = ownSkeleton(m);
        const n = (m.geometry.attributes.position as THREE.BufferAttribute).count;
        for (let i = 0; i < n; i += Math.max(1, Math.floor(n / 10))) most = Math.max(most, drawn(m, i).distanceTo(drawn(m, i, own)));
      }
    }
    expect(most).toBeLessThan(1e-6);
  });
  it("works out each matrix a step needs once: no more than 160 products a full step, its fingers left to the renderer", () => {
    // Aiming a bone used to work out everything under it, so every finger again for each bone down the arm: 261
    // products a full step for a body of 95 parts, before the renderer worked out all 95 again that frame.
    ready();
    const d = createDocent(look);
    const scene = new THREE.Scene();
    scene.add(d.group);
    const product = THREE.Matrix4.prototype.multiplyMatrices;
    let products = 0;
    THREE.Matrix4.prototype.multiplyMatrices = function (a, b) {
      products++;
      return product.call(this, a, b);
    };
    try {
      for (let f = 0; f < 30; f++) {
        d.head.position.set(f * 0.02, 1.6, 0);
        if (f === 29) products = 0;
        d.step(1 / 60, 0, "full");
        scene.updateMatrixWorld();
      }
      const stepped = products;
      products = 0;
      scene.updateMatrixWorld();
      expect(stepped - products).toBeLessThanOrEqual(160);
    } finally {
      THREE.Matrix4.prototype.multiplyMatrices = product;
    }
  });
  it("shows one level of detail at a time", () => {
    ready();
    const d = createDocent(look);
    d.head.position.set(0, 1.6, 0);
    for (const level of [0, 1, 2] as const) {
      d.step(1 / 60, level);
      expect(["LOD0", "LOD1", "LOD2"].map((n) => d.model.getObjectByName(n)!.visible)).toEqual([0, 1, 2].map((i) => i === level));
    }
  });
  it("draws the mesh its size on the screen chooses, never finer than its level, and keeps what it wears to the level", () => {
    ready();
    const d = createDocent(look);
    d.head.position.set(0, 1.6, 0);
    const shown = () => ["LOD0", "LOD1", "LOD2"].map((n) => d.model.getObjectByName(n)!.visible).indexOf(true);
    d.step(1 / 60, 0, "full", 900);
    expect(shown()).toBe(0);
    d.step(1 / 60, 0, "full", 300); // near, but a few hundred pixels tall: the middle mesh
    expect(shown()).toBe(1);
    d.step(1 / 60, 0, "full", 100); // its level is still 0: what it wears is a near one's, the mesh the plainest
    expect(shown()).toBe(2);
    d.step(1 / 60, 2, "far", 900); // big on the screen but far by its level: never finer than the level
    expect(shown()).toBe(2);
    d.step(1 / 60, 1); // no size given: the level's own mesh, as before
    expect(shown()).toBe(1);
  });
  for (const place of PLACES)
    it(`walks under its head, its feet on the floor, facing the way it goes: ${place.name}`, () => {
      ready();
      const d = createDocent(look);
      // Walking the way the head faces at 1.2 m/s, eyes 1.6 m above the floor at y = 0.
      const from = new THREE.Vector3(place.x, 1.6, place.z);
      const way = ahead(place.yaw);
      walk(d, 3, (t) => from.clone().addScaledVector(way, 1.2 * t), () => place.yaw);
      expect(d.steps).toBeGreaterThan(4);
      const feet = ["leftFoot", "rightFoot"].map((n) => world(d.model.getObjectByName(n)!));
      // The ankles near the floor (the Docent's own 0.105 m), and the body where the head is, facing the way it walks.
      for (const f of feet) expect(f.y).toBeGreaterThan(-0.02);
      for (const f of feet) expect(f.y).toBeLessThan(0.3);
      const body = d.model.children[0]!;
      expect(new THREE.Vector3(body.position.x - place.x, 0, body.position.z - place.z).dot(way)).toBeGreaterThan(3);
      const s = docentStance(d)!;
      expect(s.bodyOffHead).toBeLessThan(5);
      expect(Math.max(...s.handAngle)).toBeLessThan(HAND_ANGLE_MOST);
    });
  it("stands upright when still, whatever its head's pitch: hips over feet, knees near straight, feet on the floor, arms down", async () => {
    ready();
    for (const pitch of [-0.5, 0, 0.5]) {
      const d = createDocent(look);
      await d.ready;
      const dt = 1 / 60;
      for (let t = 0; t < 1.5; t += dt) {
        d.head.position.set(2, 1.6, -3);
        d.head.quaternion.setFromEuler(new THREE.Euler(pitch, 0.3, 0, "YXZ"));
        d.step(dt);
      }
      const s = docentStance(d)!;
      expect(Math.max(...s.knees)).toBeLessThan(15);
      expect(s.hipsOff).toBeLessThan(0.03);
      expect(Math.abs(s.feetUp)).toBeLessThan(0.02);
      expect(Math.max(...s.arms)).toBeLessThan(-60);
      expect(Math.max(...s.handAngle)).toBeLessThan(HAND_ANGLE_MOST);
      // The pitch is the neck's and the head's, never the body's.
      expect(d.model.getObjectByName("docent")!.rotation.x).toBe(0);
      expect(Math.abs(d.model.getObjectByName("spine")!.rotation.x)).toBeLessThan(0.01);
    }
  });
  it("is never left in the bind pose, arms out, however far off or capped it is first seen", async () => {
    ready();
    for (const place of PLACES)
      for (const moves of ["glide", "far"] as const) {
        const d = createDocent(look);
        await d.ready;
        d.head.position.set(place.x, 1.6, place.z - 40);
        d.head.quaternion.setFromEuler(new THREE.Euler(0, place.yaw, 0, "YXZ"));
        d.step(1 / 60, 2, moves);
        const s = docentStance(d)!;
        expect(Math.max(...s.arms), place.name).toBeLessThan(-60);
        expect(Math.max(...s.handAngle), place.name).toBeLessThan(HAND_ANGLE_MOST);
      }
  });
  it("turns its body to follow its head once the head is turned well round, and not before", () => {
    ready();
    const d = createDocent(look);
    walk(d, 0.5, () => new THREE.Vector3(0, 1.6, 0));
    const body = d.model.children[0]!;
    const facing = body.rotation.y;
    walk(d, 1, () => new THREE.Vector3(0, 1.6, 0), () => 0.4);
    expect(body.rotation.y).toBeCloseTo(facing, 3);
    // The head's turn goes to the neck and head instead.
    expect(Math.abs(d.model.getObjectByName("head")!.rotation.y)).toBeGreaterThan(0.2);
    walk(d, 3, () => new THREE.Vector3(0, 1.6, 0), () => Math.PI / 2);
    expect(Math.abs(Math.atan2(Math.sin(body.rotation.y - (Math.PI / 2 + Math.PI)), Math.cos(body.rotation.y - (Math.PI / 2 + Math.PI))))).toBeLessThan(0.1);
  });
  for (const place of PLACES)
    it(`reaches a tracked hand within its own reach, its fingers along its forearm, and stops at full reach past it: ${place.name}`, () => {
      ready();
      const d = createDocent(look);
      const at = () => new THREE.Vector3(place.x, 1.6, place.z);
      const yaw = () => place.yaw;
      walk(d, 0.3, at, yaw);
      const right = d.hands[1];
      right.visible = true;
      const shoulder = world(d.model.getObjectByName("rightUpperArm")!);
      // Held as a person holds a controller (WebXR's grip space): +Y back along the forearm, the back of the right
      // hand out, the grip a hand's length past the wrist (the file's palm: 6.35 cm on, 3 cm out of the palm).
      const way = ahead(place.yaw);
      const out = new THREE.Vector3(1, 0, 0).applyEuler(new THREE.Euler(0, place.yaw, 0, "YXZ"));
      const grip = (wrist: THREE.Vector3, along: THREE.Vector3) => {
        const y = along.clone().normalize().negate();
        const x = out.clone().addScaledVector(y, -out.dot(y)).normalize();
        right.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)));
        // The palm faces -X: in, toward the body.
        right.position.copy(wrist).addScaledVector(y, -0.0635).addScaledVector(x, -0.03);
      };
      // Within reach: the upper arm down, the forearm ahead, the elbow bent square.
      const f0 = ready();
      const elbowAt = shoulder.clone().add(new THREE.Vector3(0, -f0.arms.upper, 0)).addScaledVector(out, 0.03);
      grip(elbowAt.clone().addScaledVector(way, f0.arms.fore), way);
      walk(d, 0.2, at, yaw);
      // Its palm on the grip, and its hand along its forearm.
      expect(world(d.model.getObjectByName("rightPalm")!).distanceTo(right.position)).toBeLessThan(0.02);
      const s = docentStance(d)!;
      expect(s.handsOff[1]).toBeLessThan(0.02);
      expect(Math.max(...s.handAngle)).toBeLessThan(HAND_ANGLE_MOST);
      // Two metres ahead: the arm straight toward it, never stretched.
      grip(shoulder.clone().addScaledVector(way, 2), way);
      walk(d, 0.2, at, yaw);
      const f = ready();
      const reach = world(d.model.getObjectByName("rightHand")!).distanceTo(world(d.model.getObjectByName("rightUpperArm")!));
      expect(reach).toBeLessThan(f.arms.upper + f.arms.fore + 0.005);
      expect(reach).toBeGreaterThan(f.arms.upper + f.arms.fore - 0.05);
      expect(Math.max(...docentStance(d)!.handAngle)).toBeLessThan(HAND_ANGLE_MOST);
    });
  it("never turns a limb's slide, and reads its limbs' lengths from its own bones on every step", async () => {
    ready();
    const d = createDocent(look);
    await d.ready;
    const named = (n: string) => d.model.getObjectByName(n)!;
    // The artist's player file: eight slides beside the humanoid bones.
    const slides = ["UpperArmSlide", "LowerArmSlide", "UpperLegSlide", "LowerLegSlide"].flatMap((n) => [`left${n}`, `right${n}`]);
    expect(slides.every((n) => d.model.getObjectByName(n))).toBe(true);
    walk(d, 1.5, (t) => new THREE.Vector3(0, 1.6, -t));
    for (const n of slides) expect(named(n).quaternion.angleTo(new THREE.Quaternion())).toBeLessThan(1e-6);
    // Phase 2's way to lengthen a thigh: its next joint and its slide moved together, by the same k.
    const thigh = world(named("leftLowerLeg")).distanceTo(world(named("leftUpperLeg")));
    for (const side of ["left", "right"]) for (const n of [`${side}LowerLeg`, `${side}UpperLegSlide`]) named(n).position.multiplyScalar(1.2);
    walk(d, 0.5, (t) => new THREE.Vector3(0, 1.6, -1.5 - t));
    expect(world(named("leftLowerLeg")).distanceTo(world(named("leftUpperLeg")))).toBeCloseTo(thigh * 1.2, 3);
    // The knee still where a thigh that long puts it: the foot on the floor, not pulled up short.
    expect(world(named("leftFoot")).y).toBeLessThan(0.3);
  });
  it("keeps a place on its head for something worn there: the file's own `headTop`", async () => {
    ready();
    const d = createDocent(look);
    await d.ready;
    expect(d.headSocket.parent).toBe(d.model.getObjectByName("headTop"));
    expect(d.headSocket.parent!.parent).toBe(d.model.getObjectByName("head"));
  });
  it("wears the look's accessory, and only that one, and none far off", async () => {
    ready();
    // Shown: every mesh of it drawn, it and each of its parents visible.
    const drawn = (o: THREE.Object3D) => {
      for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) return false;
      return true;
    };
    // Drawn in its body's one draw (`accessoryInOneDraw`): every level's draw goes on past the body's own triangles.
    const inTheBody = (d: ReturnType<typeof createDocent>) =>
      ["LOD0", "LOD1", "LOD2"].every((l) => {
        const g = (d.model.getObjectByName(l)!.children[0] as THREE.Mesh).geometry;
        return g.drawRange.count >= g.index!.count;
      });
    const shown = (d: ReturnType<typeof createDocent>) =>
      ["antenna", "halo", "hat", "crest", "fins"].filter((n) => {
        const node = d.model.getObjectByName(`accessory-${n}`)!;
        const meshes: THREE.Object3D[] = [];
        node.traverse((o) => (o as THREE.Mesh).isMesh && meshes.push(o));
        return meshes.length > 0 && (meshes.every(drawn) || (drawn(node) && inTheBody(d)));
      });
    for (const accessory of ["antenna", "halo", "hat", "crest", "fins", "none"] as const) {
      const d = createDocent({ ...look, accessory });
      await d.ready;
      d.head.position.set(0, 1.6, 0);
      d.step(1 / 60, 0);
      expect(shown(d)).toEqual(accessory === "none" ? [] : [accessory]);
      d.step(1 / 60, 2);
      expect(shown(d)).toEqual([]);
    }
    // Painted as the body is: the same material as its body.
    const d = createDocent({ ...look, accessory: "hat" });
    const hat = d.model.getObjectByName("accessory-hat")!;
    const mats = new Set<THREE.Material>();
    hat.traverse((o) => (o as THREE.Mesh).isMesh && mats.add((o as THREE.Mesh).material as THREE.Material));
    expect([...mats]).toEqual([d.metal]);
  });
  it("draws its accessory in its body's one draw, where the accessory's own meshes put it, as the head turns", async () => {
    ready();
    for (const accessory of ["halo", "crest"] as const) {
      const d = createDocent({ ...look, accessory });
      await d.ready;
      d.head.position.set(0, 1.6, 0);
      d.step(1 / 60, 0);
      const node = d.model.getObjectByName(`accessory-${accessory}`)!;
      const own: THREE.Mesh[] = [];
      node.traverse((o) => (o as THREE.Mesh).isMesh && own.push(o as THREE.Mesh));
      // Its own meshes no longer drawn: one draw for each level.
      expect(own.every((m) => !m.visible)).toBe(true);
      const check = () => {
        d.model.updateMatrixWorld(true);
        for (const l of ["LOD0", "LOD1", "LOD2"]) {
          const one = d.model.getObjectByName(l)!.children[0] as THREE.SkinnedMesh;
          let k = one.geometry.attributes.part!.array.length - own.reduce((n, m) => n + m.geometry.attributes.position!.count, 0);
          let worst = 0;
          for (const m of own)
            for (let i = 0; i < m.geometry.attributes.position!.count; i++, k++) {
              const want = new THREE.Vector3().fromBufferAttribute(m.geometry.attributes.position as THREE.BufferAttribute, i).applyMatrix4(m.matrixWorld);
              const got = one.getVertexPosition(k, new THREE.Vector3()).applyMatrix4(one.matrixWorld);
              worst = Math.max(worst, got.distanceTo(want));
            }
          expect(worst).toBeLessThan(1e-5);
        }
      };
      check();
      // The head turned and the body bent: still where its own would be.
      const head = d.model.getObjectByName("head")!;
      head.rotation.set(0.4, -0.7, 0.2);
      d.model.getObjectByName("spine")!.rotation.x = 0.3;
      check();
      // A hat in its place, and far off: the body's own triangles alone.
      const lod0 = (d.model.getObjectByName("LOD0")!.children[0] as THREE.Mesh).geometry;
      d.wear(new THREE.Group());
      d.step(1 / 60, 0);
      expect(lod0.drawRange.count).toBeLessThan(lod0.index!.count);
      d.wear(null);
      d.step(1 / 60, 0);
      expect(lod0.drawRange.count).toBeGreaterThanOrEqual(lod0.index!.count);
      d.step(1 / 60, 2);
      expect(lod0.drawRange.count).toBeLessThan(lod0.index!.count);
    }
  });
  it("wears a hat at its head in place of the accessory, none far off, and its idle clip turns but under reduced motion", async () => {
    ready();
    // A hat as the artist makes one: its origin the middle of its base, a part of its own that turns.
    const hat = new THREE.Group();
    const blades = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.01, 0.02), new THREE.MeshStandardMaterial());
    blades.name = "blades";
    hat.add(blades);
    const idle = new THREE.AnimationClip("idle", 1, [new THREE.QuaternionKeyframeTrack("blades.quaternion", [0, 0.5, 1], [0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1])]);
    const d = createDocent({ ...look, accessory: "antenna" });
    await d.ready;
    d.head.position.set(0, 1.6, 0);
    let still = false;
    d.wear(hat, { clips: [idle], still: () => still });
    expect(d.worn).toBe(hat);
    // On the file's headTop, as it is: no offset and no turn.
    expect(hat.parent).toBe(d.headSocket);
    expect(hat.position.toArray()).toEqual([0, 0, 0]);
    const antenna = d.model.getObjectByName("accessory-antenna")!;
    d.step(1 / 60, 0);
    expect([hat.visible, antenna.visible]).toEqual([true, false]);
    expect(d.showing.head).toBe("hat");
    d.step(0.25, 0);
    expect(Math.abs(blades.quaternion.y)).toBeGreaterThan(0.1);
    // They want no motion: it stands as it is.
    still = true;
    const at = blades.quaternion.clone();
    d.step(0.2, 1);
    expect(blades.quaternion.equals(at)).toBe(true);
    // Far off, neither the hat nor the accessory.
    d.step(1 / 60, 2);
    expect([hat.visible, antenna.visible]).toEqual([false, false]);
    // Taken off: the look's own accessory is back.
    d.wear(null);
    d.step(1 / 60, 0);
    expect([d.worn, hat.parent, antenna.visible]).toEqual([null, null, true]);
    expect(d.showing.head).toBe("accessory");
  });
  it("takes a world's palette as the nearest of its colours", () => {
    const p = inPalette(look, ["#000000", "#ffffff"]);
    expect([p.color, p.accent, p.light].every((c) => c === "#000000" || c === "#ffffff")).toBe(true);
    expect(p.mark).toBe(look.mark);
  });
});

describe("the walker", () => {
  it("keeps a planted foot where it was planted", () => {
    const w = new Walker({ x: 0, z: 0 }, 0, { thigh: 0.33, shin: 0.345, hipWidth: 0.15, lift: 0.08 });
    let last: { x: number; z: number; planted: boolean }[] | null = null;
    let slid = 0;
    for (let i = 0; i < 300; i++) {
      const pose = w.follow({ x: 0, z: i * 0.02 }, 0, 1 / 60);
      const now = pose.legs.map((l) => ({ x: l.foot.x, z: l.foot.z, planted: l.planted }));
      if (last) now.forEach((f, k) => f.planted && last![k]!.planted && (slid += Math.hypot(f.x - last![k]!.x, f.z - last![k]!.z)));
      last = now;
    }
    expect(w.steps).toBeGreaterThan(6);
    // Six metres walked: a planted foot slides a few centimetres in all, where a leg swung by a clock slides metres.
    expect(slid).toBeLessThan(0.02 * 6);
  });
  it("solves two bones, and says how far an end is out of reach", () => {
    const s = twoBone({ x: 0, y: 0, z: 0 }, { x: 0, y: -2, z: 0 }, 0.5, 0.5, { x: 0, y: 0, z: 1 });
    expect(s.short).toBeCloseTo(1, 3);
    expect(Math.hypot(s.end.x, s.end.y, s.end.z)).toBeCloseTo(1, 3);
  });
});

describe("many at once", () => {
  it("moves the nearest sixteen fully, the rest a few times a second, and lets the far ones glide", () => {
    const far = Array.from({ length: 50 }, (_, i) => i * 0.7);
    const plan = docentPlan(far);
    expect(plan.filter((p) => p.moves === "full")).toHaveLength(DOCENT_LIMITS.rigs);
    expect(plan.slice(0, 16).every((p) => p.moves === "full")).toBe(true);
    expect(plan.slice(0, 6).every((p) => p.level === 0)).toBe(true);
    expect(plan[7]).toEqual({ level: 1, moves: "full" });
    expect(plan[20]).toEqual({ level: 2, moves: "far" });
    expect(plan[49]).toEqual({ level: 2, moves: "glide" });
    // A headset may lower the cap while it runs: read afresh on each choice.
    DOCENT_LIMITS.rigs = 4;
    try {
      expect(docentPlan(far).filter((p) => p.moves === "full")).toHaveLength(4);
    } finally {
      DOCENT_LIMITS.rigs = 16;
    }
    // Order doesn't matter: the nearest are chosen wherever they are in the list.
    expect(docentPlan([40, 1, 13])).toEqual([{ level: 2, moves: "glide" }, { level: 0, moves: "full" }, { level: 2, moves: "far" }]);
  });
  it("says how tall each is on the screen where the view is known", () => {
    const plan = docentPlan([2, 10, 0], DOCENT_LIMITS, 500);
    expect(plan.map((p) => p.onScreen)).toEqual([(DOCENT_MESH.height * 500) / 2, (DOCENT_MESH.height * 500) / 10, Infinity]);
    expect(plan.map((p) => p.level)).toEqual([0, 1, 0]);
  });
});

describe("the mesh by size on the screen", () => {
  it("chooses by the thresholds where nothing was drawn before", () => {
    expect(docentMeshBySize(DOCENT_MESH.finest)).toBe(0);
    expect(docentMeshBySize(DOCENT_MESH.finest - 1)).toBe(1);
    expect(docentMeshBySize(DOCENT_MESH.middle)).toBe(1);
    expect(docentMeshBySize(DOCENT_MESH.middle - 1)).toBe(2);
    expect(docentMeshBySize(Infinity)).toBe(0);
    expect(docentMeshBySize(0)).toBe(2);
    expect(docentMeshBySize(NaN, 1)).toBe(1);
  });
  it("changes a mesh only once the size is 10% past a threshold, so a sway doesn't flip it", () => {
    const { middle, finest, hysteresis: h } = DOCENT_MESH;
    expect(h).toBe(0.1);
    // At 160 px drawn plainest: to 175 px it stays, at 176 the middle mesh.
    expect(docentMeshBySize(middle + 1, 2)).toBe(2);
    expect(docentMeshBySize(middle * (1 + h) - 0.5, 2)).toBe(2);
    expect(docentMeshBySize(middle * (1 + h), 2)).toBe(1);
    // Drawn with the middle mesh: down to 145 px it stays, under 144 the plainest.
    expect(docentMeshBySize(middle - 1, 1)).toBe(1);
    expect(docentMeshBySize(middle * (1 - h), 1)).toBe(1);
    expect(docentMeshBySize(middle * (1 - h) - 0.5, 1)).toBe(2);
    // And at 600 px likewise.
    expect(docentMeshBySize(finest + 10, 1)).toBe(1);
    expect(docentMeshBySize(finest * (1 + h), 1)).toBe(0);
    expect(docentMeshBySize(finest - 10, 0)).toBe(0);
    expect(docentMeshBySize(finest * (1 - h) - 0.5, 0)).toBe(1);
    // A head swaying either side of 160 px, frame by frame, never flips it.
    let m = docentMeshBySize(165);
    const seen = new Set<number>();
    for (let i = 0; i < 200; i++) seen.add((m = docentMeshBySize(160 + 12 * Math.sin(i / 3), m)));
    expect([...seen]).toEqual([1]);
    // Crossing two thresholds at once goes straight there.
    expect(docentMeshBySize(5000, 2)).toBe(0);
    expect(docentMeshBySize(10, 0)).toBe(2);
  });
  it("reads a metre's pixels from the page's view, and from the eye buffer in a headset", () => {
    expect(docentPixelsPerMetre(null)).toBe(0);
    const camera = new THREE.PerspectiveCamera(70, 1100 / 700, 0.1, 100);
    const flat = { xr: { isPresenting: false }, domElement: { clientHeight: 700 } };
    expect(docentPixelsPerMetre({ renderer: flat as never, camera })).toBeCloseTo(350 / Math.tan((35 * Math.PI) / 180), 3);
    const eye = new THREE.PerspectiveCamera(96, 1, 0.1, 100);
    const headset = { xr: { isPresenting: true, getCamera: () => ({ cameras: [eye] }), getBaseLayer: () => ({ framebufferHeight: 1920 }) }, domElement: { clientHeight: 700 } };
    expect(docentPixelsPerMetre({ renderer: headset as never, camera })).toBeCloseTo(960 / Math.tan((48 * Math.PI) / 180), 3);
  });
});

describe("the Docent's screens", () => {
  it("are panels of lit dots on its own eye and chest, every Docent's the same program", async () => {
    const { ledPanel, EYE_DOTS } = await import("../src/docent-screens.js");
    const a = new THREE.MeshStandardMaterial();
    const b = new THREE.MeshStandardMaterial();
    const pa = ledPanel(a, EYE_DOTS, 0.75, new THREE.Color("#47f561"));
    ledPanel(b, EYE_DOTS, 0.75, null);
    expect(a.customProgramCacheKey()).toBe(b.customProgramCacheKey());
    const u = a.userData.led as { ledCols: { value: number }; ledTile: { value: number }; ledRimOn: { value: number }; ledFaceU: { value: number } };
    expect([u.ledRimOn.value, u.ledFaceU.value]).toEqual([1, 0.75]);
    // A face of the set: one tile of the atlas's sixteen columns. A picture: all of it, a dot to a pixel.
    const atlas = new THREE.Texture();
    pa.tile(atlas, 16, 22);
    expect([u.ledCols.value, u.ledTile.value]).toEqual([16, 22]);
    pa.picture(new THREE.Texture());
    expect([u.ledCols.value, u.ledTile.value]).toEqual([1, 0]);
  });
  it("are drawn, and the body in its paint, where its own pictures weren't had (a page's rules refused them)", async () => {
    const { ledPanel, EYE_DOTS } = await import("../src/docent-screens.js");
    const { paintedBody, docentPaint, docentPlainPicture } = await import("../src/docent-paint.js");
    // Its paint and its dots are read from where on its picture each point is: a shader that reads that needs a
    // picture, so one refused is a plain dot in its place, never none (which failed the shader, and the Docent with it).
    const eye = new THREE.MeshStandardMaterial();
    ledPanel(eye, EYE_DOTS, 0.75, null);
    expect(eye.map).toBe(docentPlainPicture());
    const body = paintedBody(new THREE.MeshStandardMaterial(), docentPaint(look));
    expect(body.map).toBe(docentPlainPicture());
    // Its own picture, where it was had, is kept.
    const own = new THREE.Texture();
    expect(paintedBody(new THREE.MeshStandardMaterial({ map: own }), docentPaint(look)).map).toBe(own);
    const had = new THREE.MeshStandardMaterial({ map: own });
    ledPanel(had, EYE_DOTS);
    expect(had.map).toBe(own);
  });
  it("show a face from the artist's set chosen by the mark, the same for the same mark, and every one of them in the atlas", async () => {
    const { personFace, PERSON_FACES } = await import("../src/docent-screens.js");
    const { readFileSync } = await import("node:fs");
    const atlas = JSON.parse(readFileSync(new URL("../assets/docent/docent-faces.json", import.meta.url), "utf8")) as { faces: Record<string, unknown> };
    for (const face of PERSON_FACES) expect(atlas.faces[face], face).toBeDefined();
    expect(personFace("0003")).toBe(personFace("0003"));
    const seen = new Set(["0000", "0001", "0002", "0003", "0004", "0005", "0006", "0007"].map(personFace));
    expect(seen.size).toBe(PERSON_FACES.length);
  });
  it("say what they show, and go back to the face set and the mark", async () => {
    ready();
    const d = createDocent(look);
    await d.ready;
    expect(d.showing).toMatchObject({ face: "set", chest: "mark" });
    expect(d.model.getObjectByName("docent")).toBeTruthy();
    // Its own eye and chest are the panels: their materials hold the pictures, which the one material every level
    // draws with reads.
    const eye = d.materials.find((m) => m.name === "eye")!;
    const chest = d.materials.find((m) => m.name === "screen")!;
    expect(eye.userData.led).toBeDefined();
    expect(chest.userData.led).toBeDefined();
    d.setFace(null);
    d.setChest(null);
    expect(d.showing).toMatchObject({ face: "set", chest: "mark" });
  });

  it("show a named face of the set over what they showed, for a world's own figures, and give it back at null", async () => {
    ready();
    const d = createDocent(look, { designation: { emoji: "🎵", title: "Soprano 1" } });
    await d.ready;
    d.showFace("surprised");
    expect(d.showing.face).toBe("named");
    d.showFace("happy");
    expect(d.showing.face).toBe("named");
    d.showFace(null);
    expect(d.showing.face).toBe("set");
  });

  it("speaks for as long as it is told, its eye in the set's speaking faces, then gives back what it showed", async () => {
    ready();
    const d = createDocent(look, { designation: { emoji: "👋", title: "Guide" } });
    await d.ready;
    d.showFace("happy");
    d.speaking(1);
    expect(d.isSpeaking).toBe(true);
    expect(d.showing.face).toBe("named");
    // A face the world shows meanwhile comes after.
    d.showFace("curious");
    d.step(0.5);
    expect(d.isSpeaking).toBe(true);
    d.speaking(1);
    d.step(0.6);
    expect(d.isSpeaking).toBe(true);
    d.step(0.5);
    expect(d.isSpeaking).toBe(false);
    expect(d.showing.face).toBe("named");
    d.showFace(null);
    expect(d.showing.face).toBe("set");
    // 0 stops at once, and gives back what it showed.
    d.speaking(3);
    d.speaking(0);
    expect(d.isSpeaking).toBe(false);
    expect(d.showing.face).toBe("set");
    for (const bad of [Number.NaN, -1]) {
      d.speaking(bad);
      expect(d.isSpeaking).toBe(false);
    }
  });
});

describe("a performer's body over the step (perform)", () => {
  /** The pose of the bones perform touches (the chest, and the neck and spine over the step's), after `steps` steps of `dt` at the same place. */
  const poseAfter = async (steps: number, dt: number, p: Parameters<ReturnType<typeof createDocent>["perform"]>[0]) => {
    ready();
    const d = createDocent(look, { designation: { emoji: "🎵" } });
    await d.ready;
    // Stood still first, so the walker has settled; then the same perform for every step.
    for (let i = 0; i < 90; i++) {
      d.head.position.set(1, 1.6, -2);
      d.head.quaternion.identity();
      d.step(1 / 60);
    }
    d.perform(p);
    for (let i = 0; i < steps; i++) {
      d.head.position.set(1, 1.6, -2);
      d.head.quaternion.identity();
      d.step(dt);
    }
    const q = (name: string) => d.model.getObjectByName(name)!.quaternion.toArray().map((v) => +v.toFixed(5) || 0);
    return { d, pose: ["chest", "neck", "spine"].map(q) };
  };
  const asked = { sway: 0.12, breath: 0.8, nod: 0.1, lean: 0.06 };

  it("ten steps with the same perform leave the same pose as one: nothing piles up", async () => {
    // A second's step settles the ease; then one step or ten, the same.
    const one = await poseAfter(1, 1, asked);
    const ten = await poseAfter(10, 1, asked);
    expect(ten.pose).toEqual(one.pose);
  });

  it("is laid on the body: the chest rolls and lifts with the breath, the neck nods and the spine leans; nothing at null", async () => {
    const still = await poseAfter(3, 1, null);
    const doing = await poseAfter(3, 1, asked);
    // The kit's Docent has a chest, a neck and a spine to lay it on (no upper chest or shoulders: the breath is the chest's).
    for (let i = 0; i < 3; i++) expect(doing.pose[i], ["chest", "neck", "spine"][i]).not.toEqual(still.pose[i]);
    // Back to null: eased back to the pose with none, and then that pose exactly.
    doing.d.perform(null);
    for (let i = 0; i < 3; i++) {
      doing.d.head.position.set(1, 1.6, -2);
      doing.d.head.quaternion.identity();
      doing.d.step(1);
    }
    const back = ["chest", "neck", "spine"].map((n) => doing.d.model.getObjectByName(n)!.quaternion.toArray().map((v) => +v.toFixed(5) || 0));
    expect(back).toEqual(still.pose);
  });

  it("asks no more of a body than it does: each number held to its most", async () => {
    const { DOCENT_PERFORM_MOST } = await import("../src/docent.js");
    const wild = await poseAfter(3, 1, { sway: 9, breath: 9, nod: -9, lean: 9 });
    const most = await poseAfter(3, 1, { sway: DOCENT_PERFORM_MOST.sway, breath: 1, nod: -DOCENT_PERFORM_MOST.nod, lean: DOCENT_PERFORM_MOST.lean });
    expect(wild.pose).toEqual(most.pose);
  });
});

describe("the tell between an agent and a person", () => {
  it("is the chest: an agent's shows its designation and never a banner or a mark; a person's never a designation", async () => {
    ready();
    const agent = createDocent(look, { designation: { emoji: "🍸", title: "Bartender" } });
    await agent.ready;
    expect(agent.showing.chest).toBe("designation");
    // A banner handed to an agent changes nothing: its chest is what the world made it.
    agent.setChest(null);
    expect(agent.showing.chest).toBe("designation");
    const person = createDocent(look);
    await person.ready;
    expect(person.showing.chest).toBe("mark");
    // Anything but one emoji is no designation: a person's chest, then.
    const odd = createDocent(look, { designation: { emoji: "bartender" } });
    await odd.ready;
    expect(odd.showing.chest).toBe("mark");
  });
});

describe("drawn to a player's size (phase 2, slice 1)", () => {
  const near = (a: number, b: number, d = 0.005) => Math.abs(a - b) <= d;
  it("sits on a small seat in its look's glow while its visitor is seated, its feet on their floor, and stands again without it", () => {
    ready();
    const d = createDocent(look);
    // Cal, seated on a sofa: his eyes at 1.15 m over the floor at 0, standing as tall as his reach says.
    d.setSize({ eye: 1.7, reach: 0.6, sitting: true });
    d.setFloor(0);
    walk(d, 0.5, () => new THREE.Vector3(1, 1.15, -2));
    const s = docentStance(d)!;
    expect(s.seat.shown).toBe(true);
    // Its eye at his, its feet on the floor, the seat from the floor to just under its hips.
    // (The stance measures the eye from his head less his standing eye: 1.7 is its eye at his head.)
    expect(Math.abs(s.eye - 1.7)).toBeLessThan(0.03);
    expect(Math.abs(s.seat.feet)).toBeLessThan(0.03);
    expect([Math.abs(s.seat.bottom) < 0.005, s.seat.top < s.seat.hips, s.seat.hips - s.seat.top < 0.1]).toEqual([true, true, true]);
    // Its knees bent, its thighs near level.
    expect(Math.min(...s.knees)).toBeGreaterThan(45);
    const seatColor = ((d.seatUnder as THREE.Mesh).material as THREE.MeshStandardMaterial).color.getHexString();
    expect(seatColor).toBe(new THREE.Color(look.light).getHexString());
    // Stood up: the seat is gone.
    d.setSize({ eye: 1.7, reach: 0.6, sitting: false });
    walk(d, 0.3, () => new THREE.Vector3(1, 1.7, -2));
    expect(docentStance(d)!.seat.shown).toBe(false);
  });
  it("sits on a world's seat at the seat's own height, with no seat of its own, wherever its visitor's head is (seats part 3)", () => {
    ready();
    const d = createDocent(look);
    // Seated on a bench whose top is 0.485 m up, in a headset, standing in their own room: their head at 1.6.
    d.setSize({ eye: 1.6, reach: 0.5, sitting: true });
    d.setFloor(0);
    d.setSeat(0.485);
    walk(d, 0.5, () => new THREE.Vector3(1, 1.6, -2));
    const s = docentStance(d)!;
    expect(s.seat.shown).toBe(false);
    // Its hips on the bench: just above its top, as on its own small seat.
    expect(s.seat.hips - 0.485).toBeGreaterThan(0);
    expect(s.seat.hips - 0.485).toBeLessThan(0.1);
    // Off the seat (no longer over one): its own small seat again.
    d.setSeat(null);
    walk(d, 0.2, () => new THREE.Vector3(1, 1.15, -2));
    expect(docentStance(d)!.seat.shown).toBe(true);
  });
  it("with no floor said, sits as low as its own shins put its feet: never on nothing", () => {
    ready();
    const d = createDocent(look);
    d.setSize({ eye: 1.6, reach: 0.6, sitting: true });
    walk(d, 0.5, () => new THREE.Vector3(0, 1.1, 0));
    const s = docentStance(d)!;
    expect([s.seat.shown, Math.abs(s.seat.bottom - s.seat.feet) < 0.03, s.seat.top > s.seat.bottom]).toEqual([true, true, true]);
  });
  it("has its shoulders and its body's scale where the size reader measures a reach from", () => {
    // The reader (size-reader.ts) has no file: its numbers must be this file's, or a Docent's palm misses the grip.
    const f = ready();
    const d = createDocent(look);
    walk(d, 0.1, () => new THREE.Vector3(0, f.eyes, 0));
    const model = d.model.getObjectByName("docent")!;
    model.rotation.set(0, 0, 0);
    model.updateMatrixWorld(true);
    const local = (n: string) => model.worldToLocal(world(model.getObjectByName(n)!));
    const from = local("leftUpperArm").sub(local("eye"));
    const r = (v: number) => Math.round(v * 1000) / 1000;
    expect([r(from.x), r(-from.y), r(-from.z)]).toEqual([SIZE_READING.shoulder.out, SIZE_READING.shoulder.down, SIZE_READING.shoulder.back]);
    for (const eye of [1.31, 1.42, 1.6, 1.73, 1.8, 1.872, 2.1]) expect(Math.abs(sizeBody(eye) - docentFit(f, { eye, reach: 0.6 }).body)).toBeLessThan(0.005);
  });
  it("reads the limbs' ranges from the file, as the artist wrote them", () => {
    const f = ready();
    expect([f.ranges.thigh.kmax, f.ranges.shin.kmax, f.ranges.upper_arm.kmin, f.ranges.forearm.kmax]).toEqual([1.294, 1.22, 0.8, 1.341]);
    expect(f.ranges.thigh.moves).toEqual(["<side>LowerLeg", "<side>UpperLegSlide"]);
  });
  it("is as built at its own size, and fits the legs to the eye, then the body, then the arms to the reach", () => {
    const f = ready();
    const own = docentFit(f, { eye: f.eyes, reach: f.arms.upper + f.arms.fore });
    expect([own.legs.thigh, own.legs.shin, own.upperArm, own.forearm, own.body].every((k) => near(k, 1, 1e-9))).toBe(true);
    // A little taller: the legs alone, alike.
    const taller = docentFit(f, { eye: f.eyes + 0.08, reach: 0.5 });
    expect(near(taller.legs.thigh, taller.legs.shin, 1e-9) && taller.legs.thigh > 1 && taller.body === 1 && near(taller.eye, f.eyes + 0.08)).toBe(true);
    // Past the shin's range the thigh carries on alone, nearly to its own end: legs alone reach an eye of 1.738 m
    // here (the artist measured 1.74 with the legs straight; the walker stands with them a touch bent).
    const tallest = docentFit(f, { eye: 1.735, reach: 0.5 });
    expect([tallest.legs.shin, tallest.legs.thigh > 1.22 && tallest.legs.thigh < 1.294, tallest.body, near(tallest.eye, 1.735)]).toEqual([1.22, true, 1, true]);
    // A 2.0 m player (eye 0.936 of their height): the body by the remainder, its eye at theirs.
    const two = docentFit(f, { eye: 1.872, reach: 0.66 });
    expect([two.legs.thigh, two.legs.shin, near(two.eye, 1.872), two.body > 1 && two.body <= DOCENT_BODY_SCALE[1]]).toEqual([1.294, 1.22, true, true]);
    // A 1.4 m player: the shortest legs and the body at 0.92 or a little more.
    const small = docentFit(f, { eye: 1.31, reach: 0.44 });
    expect([small.legs.thigh, small.legs.shin, near(small.eye, 1.31), small.body >= DOCENT_BODY_SCALE[0] && small.body < 1]).toEqual([0.78, 0.78, true, true]);
    // Past every range: the body stops at 8 percent, and the eye it comes to is short of what was asked.
    const giant = docentFit(f, { eye: 2.1, reach: 0.9 });
    expect([giant.body, giant.eye < 2.0, giant.upperArm, near(giant.forearm, f.ranges.forearm.kmax, 1e-9)]).toEqual([DOCENT_BODY_SCALE[1], true, 1.25, true]);
    // The arms from the reach, at the body's scale: within range, the reach is the one asked for.
    expect(near(two.reach, 0.66) && near(small.reach, 0.44)).toBe(true);
  });
  it("moves the next joint and its slide by the same factor, never turns a slide, raises the hips and scales the body", async () => {
    ready();
    const d = createDocent(look);
    await d.ready;
    const model = d.model.getObjectByName("docent")!;
    const knee = model.getObjectByName("leftLowerLeg")!;
    const slide = model.getObjectByName("leftUpperLegSlide")!;
    const [kneeRest, slideRest, slideTurn] = [knee.position.clone(), slide.position.clone(), slide.quaternion.clone()];
    d.setSize({ eye: 1.872, reach: 0.66, sitting: false });
    const fit = d.fit!;
    expect(knee.position.distanceTo(kneeRest.clone().multiplyScalar(fit.legs.thigh))).toBeLessThan(1e-9);
    expect(slide.position.distanceTo(slideRest.clone().multiplyScalar(fit.legs.thigh))).toBeLessThan(1e-9);
    expect(model.scale.x).toBe(fit.body);
    // Standing under a 2.0 m player's head: knees near straight, feet on the floor, its eye at theirs.
    walk(d, 1.5, () => new THREE.Vector3(0, 1.872, 0));
    const s = docentStance(d)!;
    expect(Math.max(...s.knees)).toBeLessThan(15);
    expect(Math.abs(s.feetUp)).toBeLessThan(0.03);
    expect(Math.abs(s.eye - 1.872)).toBeLessThan(0.04);
    expect(slide.quaternion.equals(slideTurn)).toBe(true);
    // And walking at that size, a step at a time, its feet stay on the floor: here, and away from the origin, turned.
    walk(d, 2, (t) => new THREE.Vector3(t * 1.2, 1.872, 0), () => -Math.PI / 2);
    expect(d.steps).toBeGreaterThan(2);
    expect(Math.abs(docentStance(d)!.feetUp)).toBeLessThan(0.08);
    for (const place of PLACES.slice(1)) {
      const way = ahead(place.yaw);
      walk(d, 2, (t) => new THREE.Vector3(place.x, 1.872, place.z).addScaledVector(way, 1.2 * t), () => place.yaw);
      const s = docentStance(d)!;
      expect(Math.abs(s.feetUp), place.name).toBeLessThan(0.08);
      expect(Math.max(...s.handAngle), place.name).toBeLessThan(HAND_ANGLE_MOST);
    }
    // Back to its own size: as built.
    d.setSize(null);
    expect([knee.position.distanceTo(kneeRest) < 1e-9, model.scale.x, d.size]).toEqual([true, 1, null]);
  });
  it("is drawn to its size the moment its file arrives, if the size came first", () => {
    resetDocentFiles();
    const d = createDocent(look);
    d.setSize({ eye: 1.31, reach: 0.44, sitting: false });
    expect(d.fit).toBeNull();
    ready();
    const late = createDocent(look);
    late.setSize({ eye: 1.31, reach: 0.44, sitting: false });
    expect(late.fit?.legs.thigh).toBe(0.78);
  });
});
