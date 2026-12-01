// A visitor's own held thing in a headset, by its grip (piece B, step 3): in the palm by the grip's point, aimed along
// the holding hand's ray or hanging upright, and mirrored for the left hand.
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { howHeld, type HeldGrip } from "@nswp/core";
import { heldInPalm, heldTurn, mirroredGrip, palmOnGrip } from "../src/held.js";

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
});
