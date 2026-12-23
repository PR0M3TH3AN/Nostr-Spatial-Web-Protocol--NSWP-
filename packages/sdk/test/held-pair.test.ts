// The two held controllers drawn together (src/held-pair.ts): while both are shown, one mesh and one set of lines draw
// both sides, each point where its side's own would have put it; while either isn't, each side draws itself.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { buildHeldHand, type HeldModel } from "../src/held-hands.js";
import { heldPairOf } from "../src/held-pair.js";
import { drawnLast } from "../src/input.js";
import { createWearerHand } from "../src/said-over-wrist.js";

const load = async (side: "left" | "right") => {
  const bytes = readFileSync(join(__dirname, "..", "assets", "hands", `controller-${side}.glb`));
  const gltf = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) as ArrayBuffer, "");
  return buildHeldHand({ scene: gltf.scene, animations: gltf.animations }, { scene: new THREE.Group(), animations: [] }, side, drawnLast);
};
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Both controllers on grips in a scene, and a frame drawn as three draws one: what it would draw, in order. */
async function hall() {
  const scene = new THREE.Scene();
  const grips = { left: new THREE.Group(), right: new THREE.Group() };
  grips.left.position.set(-0.25, 1.1, -0.3);
  grips.right.position.set(0.22, 1.15, -0.35);
  grips.right.quaternion.setFromEuler(new THREE.Euler(0.4, -0.3, 0.2));
  scene.add(grips.left, grips.right);
  const models = { left: await load("left"), right: await load("right") };
  grips.left.add(models.left.group);
  grips.right.add(models.right.group);
  const one = (m: HeldModel) => m.group.getObjectByName("nswp-held-controller") as THREE.Mesh;
  const camera = new THREE.PerspectiveCamera();
  const r = null as unknown as THREE.WebGLRenderer;
  /** The meshes and lines drawn this frame, each asked just before it is drawn, between the scene's two hooks. */
  const frame = () => {
    scene.updateMatrixWorld(true);
    scene.onBeforeRender(r, scene, camera, null as never);
    const drawn: THREE.Object3D[] = [];
    scene.traverseVisible((o) => {
      const m = o as THREE.Mesh;
      if ((m.isMesh || (o as THREE.LineSegments).isLineSegments) && (m.material as THREE.Material).visible) {
        o.onBeforeRender(r, scene, camera, m.geometry, m.material as THREE.Material, null as never);
        drawn.push(o);
      }
    });
    const names = drawn.map((o) => o.name || o.type);
    scene.onAfterRender(r, scene, camera, null as never);
    return { drawn, names };
  };
  return { scene, grips, models, one, frame };
}

/** Where point `k` of a merged controller is drawn in the world: by its part's matrix, then the mesh's. */
const worldAt = (mesh: THREE.Mesh | THREE.LineSegments, at: THREE.Matrix4[], k: number) => {
  const g = mesh.geometry;
  return new THREE.Vector3()
    .fromBufferAttribute(g.getAttribute("position") as THREE.BufferAttribute, k)
    .applyMatrix4(at[g.getAttribute("heldPart")!.getX(k)]!)
    .applyMatrix4(mesh.matrixWorld);
};

describe("the two held controllers", () => {
  it("are drawn together while both are shown: two draws in place of four, each point where its side put it", async () => {
    const { scene, models, one, frame } = await hall();
    // Each side held undrawn until its programs are made, then drawing itself, and so listed.
    await wait(200);
    expect(frame().names).toEqual(["nswp-held-controller", "LineSegments", "nswp-held-controller", "LineSegments"]);
    // The pair made, and held undrawn until its own programs are made: the sides still draw themselves.
    expect(frame().names).toEqual(["nswp-held-controller", "LineSegments", "nswp-held-controller", "LineSegments"]);
    const pair = heldPairOf(scene)!;
    expect(pair).toBeTruthy();
    await wait(200);
    models.right.pose({ buttons: [1, 0, 0, 0, 1].map((n) => ({ pressed: !!n, touched: !!n, value: n })), axes: [0, 0, 0.5, -0.3] } as never);
    const { names } = frame();
    expect(names).toEqual(["nswp-held-controllers", "LineSegments"]);
    // Each side put back once the drawing ends.
    expect(one(models.left).visible && one(models.right).visible).toBe(true);
    // Every point of both sides, shell and lines, where that side's own draw puts it (its trigger and A pressed).
    const sides = [one(models.left), one(models.right)];
    for (const s of sides) s.onBeforeRender(null as never, null as never, null as never, null as never, null as never, null as never);
    const at = pair.userData.nswpHeldParts as THREE.Matrix4[];
    const pairLines = pair.children[0] as THREE.LineSegments;
    let k = 0;
    let e = 0;
    for (const s of sides) {
      const own = s.userData.nswpHeldParts as THREE.Matrix4[];
      const lines = s.children[0] as THREE.LineSegments;
      for (let j = 0; j < s.geometry.getAttribute("position").count; j++, k++) expect(worldAt(pair, at, k).distanceTo(worldAt(s, own, j))).toBeLessThan(1e-5);
      for (let j = 0; j < lines.geometry.getAttribute("position").count; j++, e++) expect(worldAt(pairLines, at, e).distanceTo(worldAt(lines, own, j))).toBeLessThan(1e-5);
    }
    // The same triangles: each side's, the right's after the left's.
    expect(pair.geometry.index!.count).toBe(sides[0]!.geometry.index!.count + sides[1]!.geometry.index!.count);
    expect(pair.renderOrder).toBe(sides[0]!.renderOrder);
  });

  it("are drawn one by one while either side isn't shown: holding something, or not tracked", async () => {
    const { grips, models, frame } = await hall();
    await wait(200);
    frame();
    frame();
    await wait(200);
    expect(frame().names).toEqual(["nswp-held-controllers", "LineSegments"]);
    // The right hand closes round what it holds: its controller is put away, and the left draws itself.
    models.right.hold({ pose: "handle", amount: 1 } as never);
    expect(frame().names).toEqual(["nswp-held-controller", "LineSegments"]);
    models.right.hold(null);
    expect(frame().names).toEqual(["nswp-held-controllers", "LineSegments"]);
    // The left controller not tracked (its grip hidden): the right draws itself.
    grips.left.visible = false;
    expect(frame().names).toEqual(["nswp-held-controller", "LineSegments"]);
    grips.left.visible = true;
    expect(frame().names).toEqual(["nswp-held-controllers", "LineSegments"]);
  });

  it("cost two draws more while a said line is over one wrist, and not one more once it is gone", async () => {
    const { grips, models, one, frame } = await hall();
    await wait(200);
    frame();
    frame();
    await wait(200);
    const together = ["nswp-held-controllers", "LineSegments"];
    expect(frame().names).toEqual(together);
    const wearer = createWearerHand();
    wearer.frame(null);
    expect(frame().names).toEqual(together);
    const left = [grips.left, undefined];
    wearer.frame(left);
    // Not once more each frame, however long the line is up.
    wearer.frame(left);
    expect(frame().names).toEqual(["nswp-held-controller", "LineSegments", "nswp-held-controller", "LineSegments"]);
    const places = () => [models.left, models.right].map((m) => [one(m).renderOrder, one(m).children[0]!.renderOrder]);
    expect(places()).toEqual([[33, 33], [40, 40]]);
    // From one arm to the other, and gone.
    wearer.frame([grips.right, undefined]);
    expect(places()).toEqual([[40, 40], [33, 33]]);
    wearer.frame(null);
    expect(places()).toEqual([[40, 40], [40, 40]]);
    expect(frame().names).toEqual(together);
  });
});
