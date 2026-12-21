import { expect, it, vi } from "vitest";
import * as THREE from "three";
import { arrivalOpacity, doorPrivacy, transitPose } from "../src/door-privacy.js";
import type { DoorSurface } from "../src/portal-threshold.js";
import type { Pose } from "@nswp/core";

it("M05 never samples a hidden pose, even after 12 seconds, or sends it into the next room", () => {
  const outbound = transitPose();
  const head: Pose["head"] = { position:[0,1,1], quaternion:[0,0,0,1] };
  const read = vi.fn(() => ({ head, right:head }));
  expect(outbound.next(true, read)).toBeUndefined();
  expect(outbound.next(false, read)?.right).toBe(head);
  for (let i=0;i<12*16;i++) expect(outbound.next(true, read)).toEqual({head});
  outbound.reset();
  expect(outbound.next(true, read)).toBeUndefined();
  expect(read).toHaveBeenCalledTimes(1);
});

it("M01 / M03 conservatively masks an attachment or a skipped plane, without touching shared materials", () => {
  const mask = doorPrivacy();
  const gate: DoorSurface = { frame:new THREE.Group(), key:"door", revision:1, sides:"both", eligible:true, profile:{width:1.5,height:2.1,spring:1.35} };
  const root = new THREE.Group();
  const held = new THREE.Mesh(new THREE.BoxGeometry(.2,.2,.2),new THREE.MeshBasicMaterial());
  held.position.set(0,1,.5);
  root.add(held);
  const head = new THREE.Vector3(0,1,1);
  expect(mask(root,head,[gate])).toBe(false);
  held.position.z = .02;
  expect(mask(root,head,[gate])).toBe(true);
  expect(held.material.clippingPlanes).toBeNull();
  held.position.x = 1;
  expect(mask(root,head,[gate])).toBe(false);
  expect(mask(root,head.setZ(-1),[gate])).toBe(true);
  gate.eligible = false;
  expect(mask(root,head.setZ(1),[gate])).toBe(false);
});

function observer() {
  const gate: DoorSurface = { frame:new THREE.Group(), key:"door", revision:1, sides:"both", eligible:true, profile:{width:1.5,height:2.1,spring:1.35} };
  const root = new THREE.Group(), head = new THREE.Vector3(0,1,1);
  const body = new THREE.Mesh(new THREE.BoxGeometry(.3,.3,.3),new THREE.MeshStandardMaterial());
  body.position.set(0,1,.05);
  root.add(body);
  const mask = doorPrivacy();
  return { gate, root, body, head, mask };
}

it("M03 keeps a skipped or exactly-on-plane peer hidden until a safe return or revision", () => {
  const {gate,root,body,head,mask} = observer();
  body.position.z = .5;
  expect(mask(root,head,[gate])).toBe(false);
  expect(mask(root,head.setZ(0),[gate])).toBe(true);
  expect(mask(root,head.setZ(-1),[gate])).toBe(true);
  expect(mask(root,head,[gate])).toBe(true);
  expect(mask(root,head.setZ(1),[gate])).toBe(false);
  expect(mask(root,head.setZ(-1),[gate])).toBe(true);
  body.position.z = -.5;
  gate.revision++;
  expect(mask(root,head,[gate])).toBe(false);
});

it("M03 masks a wholly protruding attachment and skips doors under invisible groups", () => {
  const { gate, root, body, head, mask } = observer();
  const hall = new THREE.Group();
  hall.add(gate.frame);
  body.position.z = -.5;
  expect(mask(root, head, [gate])).toBe(true);
  hall.visible = false;
  expect(mask(root, head, [gate])).toBe(false);
  expect(body.material.clippingPlanes).toBeNull();
});

it("arrival waits out the cover, fades once and respects reduced motion", () => {
  const peer = {};
  expect(arrivalOpacity(peer, 0, true, true)).toBe(0);
  expect(arrivalOpacity(peer, 12, false, true)).toBe(0);
  expect(arrivalOpacity(peer, 12.15, false, true)).toBeCloseTo(.5);
  expect(arrivalOpacity(peer, 13, false, true)).toBe(1);
  expect(arrivalOpacity(peer, 14, true, true)).toBe(0);
  expect(arrivalOpacity(peer, 15, false, true)).toBe(1);
  expect(arrivalOpacity({}, 0, false, false)).toBe(1);
});
