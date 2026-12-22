import { describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { createPortalThreshold, createPortalProbe, createPortalWalk, type DoorSurface, type Sample } from "../src/portal-threshold.js";
import type { PortalGate } from "../src/home.js";

function door(key = "a"): DoorSurface {
  return { key, revision: 1, frame: new THREE.Group(), profile: { width: 1.5, height: 2.1, spring: 1.35 }, sides: "both", eligible: true };
}
const sample = (a: number, b: number): Sample => ({
  previous: new THREE.Vector3(0,1,a), current: new THREE.Vector3(0,1,b), nearPoints: [], intent: "move", continuous: true, marginM: 0.02,
});

// Wormhole crossing v1, S01–S14. Local anchor sweep, optional overrides and expected impact.
const cases: [string, number[], number[], Partial<Pick<Sample,"intent"|"continuous"> & Pick<DoorSurface,"sides"|"eligible"> & {otherBlockers:boolean}>, number[] | null][] = [
  ["S01",[0,1,0.3],[0,1,0.12],{},null],
  ["S02",[0,1,0.1],[0,1,0.6],{},null],
  ["S03",[-0.2,1,0.7],[0.2,1,-0.7],{},[0,1,0]],
  ["S04",[0,0.81,-0.31],[0,0.81,0.31],{},[0,0.81,0]],
  ["S05",[0,1,-0.31],[0,1,0.31],{"sides":"front"},null],
  ["S06",[0.95,1,0.31],[0.95,1,-0.31],{},null],
  ["S07",[0.55,2,0.5],[0.55,2,-0.5],{},null],
  ["S08",[0,1,0.5],[0,1,-0.5],{"intent":"lean"},null],
  ["S09",[0,1,0.5],[0,1,-0.5],{"continuous":false},null],
  ["S10",[0,1,0.5],[0,1,-0.5],{"eligible":false},null],
  ["S11",[0,1,0.24],[0,1,0],{},[0,1,0]],
  ["S12",[-0.55,0.92,1.5],[0.45,0.92,-1],{},[0.05,0.92,0]],
  ["S13",[0.03,0.8,0.6],[0.03,0.8,-0.1],{"otherBlockers":true},null],
  ["S14",[0,1,0.16],[0,1,-0.16],{"intent":"none"},null],
];

describe("door plane", () => {
  it.each(cases)("%s", (_id, a, b, changes, hit) => {
    const d = door();
    const input = sample(0,0);
    Object.assign(input, changes);
    if (changes.otherBlockers) input.blockedAt = 0.1;
    Object.assign(d, changes);
    input.previous.fromArray(a);
    input.current.fromArray(b);
    const result = createPortalThreshold().sample([d],input);
    if (!hit) expect(result.commit).toBeUndefined();
    else {
      expect(result.cover).toBe(true);
      expect(result.commit!.point.distanceTo(new THREE.Vector3().fromArray(hit))).toBeLessThan(0.0001);
    }
  });
  it("V01 covers both views on a lean and releases on retreat, including edge-only contact", () => {
    const t = createPortalThreshold(), d = door(), s = sample(.22,.22);
    s.intent = "lean";
    s.nearPoints = [new THREE.Vector3(-1,1,-.01), new THREE.Vector3(1,1,-.01)];
    expect(t.sample([d],s)).toMatchObject({cover:true});
    expect(t.sample([d],s).commit).toBeUndefined();
    expect(t.sample([d],sample(.22,.6)).cover).toBe(false);
  });
  it("V02 chooses the first plane once, keeps a snapshot and re-arms only when clear", () => {
    const t = createPortalThreshold(), a = door(), b = door("b");
    b.frame.position.z = .2;
    const hit = t.sample([a,b],sample(.6,-.6)).commit!;
    expect(hit.key).toBe("b");
    expect(t.sample([a,b],sample(.6,-.6)).commit).toBeUndefined();
    t.sample([a,b],sample(-.6,2));
    expect(t.sample([b,a],sample(2,0)).commit?.key).toBe("b");
    expect(hit.point.z).toBeCloseTo(.2);
  });
  it("V03 rejects moved, rebound and hidden frames, then permits a fresh approach", () => {
    const t = createPortalThreshold(), d = door();
    t.sample([d], sample(.9,.4));
    d.frame.position.z = .5;
    expect(t.sample([d],sample(.4,.4)).commit).toBeUndefined();
    d.revision++;
    expect(t.sample([d],sample(.9,.2)).commit).toBeUndefined();
    d.frame.visible = false;
    expect(t.sample([d],sample(.9,.2)).commit).toBeUndefined();
    d.frame.visible = true;
    t.sample([d],sample(2,1));
    expect(t.sample([d],sample(1,.4)).commit?.side).toBe(1);
  });
  it("handles scale, rotation and a nearer blocking wall", () => {
    const d = door();
    d.frame.rotation.y = Math.PI/2;
    d.frame.scale.set(2,1,.5);
    const s = sample(0,0);
    s.previous.set(1,1,-1);
    s.current.set(-1,1,-1);
    expect(createPortalThreshold().sample([d],{ ...s, blockedAt: .3 }).commit).toBeUndefined();
    expect(createPortalThreshold().sample([d],s).commit?.u).toBeCloseTo(5/6);
  });
  it("reuses a mono view sample, resetting history on a jump", () => {
    const probe = createPortalProbe(), camera = new THREE.PerspectiveCamera(80,1,.1,100);
    const renderer = { xr: { isPresenting:false } } as THREE.WebGLRenderer;
    const at = new THREE.Vector3();
    const a = probe.read(camera,renderer,at,"move",.016);
    expect(a.continuous).toBe(false);
    expect(a.nearPoints.length).toBe(5);
    expect(a.nearPoints[1]!.z).toBeCloseTo(-.1);
    expect(probe.read(camera,renderer,at,"move",.016)).toBe(a);
    expect(a.continuous).toBe(true);
    probe.reset();
    expect(probe.read(camera,renderer,at,"move",.016).continuous).toBe(false);
  });
});

it("blends at either face of a thick use-only door without crossing or holding cover", () => {
  const gate = { ...door(), useOnly: { faceOffset: 1 } };
  for (const side of [-1, 1]) {
    const threshold = createPortalThreshold();
    const near = threshold.sample([gate], sample(side * 2, side * 1.25));
    expect(near.mix).toBeGreaterThan(.9);
    expect(near.contact?.side).toBe(side);
    const through = threshold.sample([gate], sample(side * 1.25, -side * .12));
    expect(through.commit).toBeUndefined();
    expect(through.cover).toBe(false);
    expect(threshold.sample([gate], sample(-side * .12, -side * 3)).active).toBeUndefined();
  }
});

/** A made-up headset: a visitor's camera under a turned, moved rig, and two eyes whose view poses the session set. */
function headset() {
  const rig = new THREE.Group(), camera = new THREE.PerspectiveCamera(80, 1, .1, 100);
  rig.position.set(3, .2, -4); rig.rotation.y = .7; rig.scale.setScalar(1.25);
  rig.add(camera);
  const hud = new THREE.Group(); camera.add(hud);
  const eyes = [-1, 1].map((s) => {
    const eye = new THREE.PerspectiveCamera(90, .9, .1, 100);
    eye.matrix.compose(new THREE.Vector3(s * .032, 1.6, .05), new THREE.Quaternion().setFromEuler(new THREE.Euler(-.1, .2 * s, .03)), new THREE.Vector3(1, 1, 1));
    eye.matrixWorld.makeTranslation(99, 99, 99); // last frame's, stale until the camera is updated
    return eye;
  });
  const array = new THREE.ArrayCamera(eyes);
  const updateCamera = vi.fn((c: THREE.PerspectiveCamera) => {
    // three's own (WebXRManager.updateCamera): each eye under the camera's parent, then the camera and all under it.
    for (const eye of eyes) eye.matrixWorld.multiplyMatrices(c.parent!.matrixWorld, eye.matrix);
    c.matrix.copy(c.parent!.matrixWorld).invert().multiply(eyes[0]!.matrixWorld);
    c.matrix.decompose(c.position, c.quaternion, c.scale);
    c.updateMatrixWorld(true);
  });
  const session = {} as XRSession;
  const renderer = { xr: { isPresenting: true, getSession: () => session, getCamera: () => array, updateCamera } } as unknown as THREE.WebGLRenderer;
  return { rig, camera, eyes, renderer, updateCamera };
}

describe("in a headset", () => {
  it("puts both eyes' points exactly where three's camera update would, without running it", () => {
    const { rig, camera, eyes, renderer, updateCamera } = headset();
    const got = createPortalProbe().read(camera, renderer, new THREE.Vector3(3, 1.6, -4), "move", .016).nearPoints.map((v) => v.toArray());
    expect(updateCamera).not.toHaveBeenCalled();
    rig.updateWorldMatrix(true, false);
    const want: number[][] = [];
    for (const eye of eyes) {
      eye.matrixWorld.multiplyMatrices(rig.matrixWorld, eye.matrix);
      want.push(new THREE.Vector3().setFromMatrixPosition(eye.matrixWorld).toArray());
      for (let i = 0; i < 4; i++) want.push(new THREE.Vector3(i & 1 ? 1 : -1, i & 2 ? 1 : -1, -1).unproject(eye).toArray());
    }
    expect(got).toEqual(want); // the same arithmetic, so the same numbers to the last bit
    expect(got.length).toBe(10);
  });

  it("brings the visitor's camera to this frame's pose only at a door, before the crossing acts on it", () => {
    const { rig, camera, eyes, renderer, updateCamera } = headset();
    const group = new THREE.Group();
    const gate = { group, main: false } as unknown as PortalGate;
    const scene = new THREE.Scene(); scene.add(rig, group);
    const walk = createPortalWalk();
    const at = (x: number, z: number) => { rig.position.set(x, 0, z); rig.rotation.y = 0; rig.scale.setScalar(1); for (const e of eyes) e.matrix.makeTranslation(0, 1.6, 0); };
    at(0, 6);
    walk.update([gate], camera, renderer, rig, .016, true);
    walk.update([gate], camera, renderer, rig, .016, true);
    expect(updateCamera).not.toHaveBeenCalled(); // far from any door: drawing updates it, as before
    at(0, .9);
    const near = walk.update([gate], camera, renderer, rig, .016, true);
    expect(near.active).toBe(0);
    expect(updateCamera).toHaveBeenCalledTimes(1);
    expect(new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld).z).toBeCloseTo(.9); // the pose the crossing reads
    at(0, -.4);
    const through = walk.update([gate], camera, renderer, rig, .016, true);
    expect(through.index).toBe(0);
    expect(updateCamera).toHaveBeenCalledTimes(2);
    (renderer.xr as { isPresenting: boolean }).isPresenting = false;
    walk.reset();
    at(0, .9);
    walk.update([gate], camera, renderer, rig, .016, true);
    expect(updateCamera).toHaveBeenCalledTimes(2); // no headset, no XR camera to update
  });
});
