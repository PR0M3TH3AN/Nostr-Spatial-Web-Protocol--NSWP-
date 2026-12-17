// Still scenery walked once, not every frame (still.ts): a group kept still is left out of three's walk while nothing
// about it changes, and every object is always where three's own walk would put it, whatever is moved, added or said.
import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { keepStill, STILL_CHECK_EVERY } from "../src/still.js";

/** Where three would put each object, worked out from scratch: its parent's place times its own position, turn and size. */
function expectWhereThreePutsThem(scene: THREE.Object3D): void {
  const want = new Map<THREE.Object3D, THREE.Matrix4>();
  const local = new THREE.Matrix4();
  scene.traverse((o) => {
    const own = o.matrixAutoUpdate ? local.compose(o.position, o.quaternion, o.scale) : o.matrix;
    want.set(o, o.parent ? want.get(o.parent)!.clone().multiply(own) : own.clone());
  });
  for (const [o, m] of want) {
    const got = o.matrixWorld.elements;
    m.elements.forEach((v, i) => expect(Math.abs(got[i]! - v), `${o.name}[${i}]`).toBeLessThan(1e-9));
  }
}

/** A scene with a hall of rows of boxes in it, turned and raised, and the number of times anything in the hall was walked. */
function hall() {
  const scene = new THREE.Scene();
  const stand = new THREE.Group();
  stand.name = "stand";
  stand.position.set(2, 0, -3);
  scene.add(stand);
  const root = new THREE.Group();
  root.name = "hall";
  root.position.y = 1.5;
  root.rotation.y = 0.7;
  stand.add(root);
  const walked = { n: 0 };
  const box = new THREE.BoxGeometry();
  for (let r = 0; r < 4; r++) {
    const row = new THREE.Group();
    row.name = `row${r}`;
    row.position.z = -r * 2;
    root.add(row);
    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(box);
      m.name = `box${r}.${i}`;
      m.position.set(i - 2, 0.5, 0);
      m.rotation.z = i * 0.1;
      const own = m.updateMatrixWorld.bind(m);
      m.updateMatrixWorld = (force?: boolean) => {
        walked.n++;
        own(force);
      };
      row.add(m);
    }
  }
  const frame = () => scene.updateMatrixWorld();
  return { scene, stand, root, walked, frame, first: root.children[0]!.children[0]! as THREE.Mesh };
}

afterEach(() => vi.restoreAllMocks());

describe("keepStill", () => {
  it("leaves a still group out of the walk, with everything where three puts it", () => {
    const h = hall();
    keepStill(h.root);
    h.frame();
    expectWhereThreePutsThem(h.scene);
    expect(h.walked.n).toBe(20);
    for (let i = 0; i < 10; i++) h.frame();
    expect(h.walked.n).toBe(20);
    expectWhereThreePutsThem(h.scene);
  });

  it("walks it again when the group moves, or what it stands in moves", () => {
    const h = hall();
    keepStill(h.root);
    h.frame();
    h.root.rotation.y += 0.3;
    h.frame();
    expectWhereThreePutsThem(h.scene);
    expect(h.walked.n).toBe(40);
    h.stand.position.x -= 5;
    h.frame();
    expectWhereThreePutsThem(h.scene);
    expect(h.walked.n).toBe(60);
    h.frame();
    expect(h.walked.n).toBe(60);
  });

  it("walks it again after moved(), and after anything is added anywhere inside", () => {
    const h = hall();
    const kept = keepStill(h.root);
    h.frame();
    h.first.position.x += 1;
    kept.moved();
    h.frame();
    expectWhereThreePutsThem(h.scene);
    // Added three levels down, without a word: placed on the next frame.
    const lamp = new THREE.Mesh(new THREE.BoxGeometry());
    lamp.name = "lamp";
    lamp.position.set(0, 2, 0);
    h.first.add(lamp);
    h.frame();
    expectWhereThreePutsThem(h.scene);
    expect(lamp.matrixWorld.elements[13]).not.toBe(0);
    // And something added to what was added.
    const bulb = new THREE.Object3D();
    bulb.position.y = 0.2;
    lamp.add(bulb);
    h.frame();
    expectWhereThreePutsThem(h.scene);
  });

  it("finds a move made inside without a word, says so once, and walks it every frame from then on", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const h = hall();
    const kept = keepStill(h.root);
    h.frame();
    h.first.position.y += 3;
    let frames = 0;
    while (kept.kept && frames < STILL_CHECK_EVERY + 1) {
      h.frame();
      frames++;
    }
    expect(kept.kept).toBe(false);
    expect(frames).toBeLessThanOrEqual(STILL_CHECK_EVERY);
    expectWhereThreePutsThem(h.scene);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]![0])).toContain('"box0.0" moved inside "hall"');
    // Walked every frame now, as three does: a move shows on the very next frame.
    h.first.position.y -= 1;
    h.frame();
    expectWhereThreePutsThem(h.scene);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("finds a matrix set by hand inside without a word", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const h = hall();
    const kept = keepStill(h.root);
    h.frame();
    h.first.matrixAutoUpdate = false;
    h.first.matrix.makeTranslation(4, 4, 4);
    h.first.matrixWorldNeedsUpdate = true;
    for (let i = 0; i < STILL_CHECK_EVERY; i++) h.frame();
    expect(kept.kept).toBe(false);
    expectWhereThreePutsThem(h.scene);
  });

  it("says nothing and stays kept while nothing moves", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const h = hall();
    const kept = keepStill(h.root);
    for (let i = 0; i < STILL_CHECK_EVERY * 3; i++) h.frame();
    expect(kept.kept).toBe(true);
    expect(warn).not.toHaveBeenCalled();
    expect(h.walked.n).toBe(20);
  });

  it("goes back to three's own walk on release()", () => {
    const h = hall();
    const kept = keepStill(h.root);
    h.frame();
    kept.release();
    expect(Object.hasOwn(h.root, "updateMatrixWorld")).toBe(false);
    h.first.position.x += 1;
    h.frame();
    expectWhereThreePutsThem(h.scene);
    expect(h.walked.n).toBe(40);
  });

  it("keeps a root's own updateMatrixWorld, calling it on each walk and putting it back on release()", () => {
    const h = hall();
    const calls: boolean[] = [];
    const own = h.root.updateMatrixWorld.bind(h.root);
    const mine = function (this: THREE.Object3D, force?: boolean) {
      calls.push(!!force);
      own(force);
    };
    h.root.updateMatrixWorld = mine;
    const kept = keepStill(h.root);
    h.frame();
    h.frame();
    expect(calls).toEqual([true]);
    kept.release();
    expect(h.root.updateMatrixWorld).toBe(mine);
  });

  it("goes on as before when called again for the same root", () => {
    const h = hall();
    const a = keepStill(h.root);
    h.frame();
    const b = keepStill(h.root);
    h.frame();
    expect(h.walked.n).toBe(20);
    b.release();
    expect(a.kept).toBe(false);
  });
});
