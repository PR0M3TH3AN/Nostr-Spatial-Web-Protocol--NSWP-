import { expect, it } from "vitest";
import * as T from "three";
import { openCover, validContact } from "../src/hand-contact.js";

it("samples the current part under its live parent without moving either", () => {
  const model = new T.Group(), joint = new T.Group(), latch = new T.Group();
  model.add(joint);
  joint.add(latch);
  model.position.set(7, 3, -2);
  joint.position.set(.1, .2, -.3);
  joint.scale.setScalar(.001);
  latch.position.set(0, 0, 100);
  const contact = openCover(latch, .55, [10, 0, 0]);
  const m = new T.Matrix4();
  expect(validContact(model, contact, m)).toBe(true);
  expect(new T.Vector3().setFromMatrixPosition(m).distanceTo(new T.Vector3(.11, .2, -.2))).toBeLessThan(1e-8);
  joint.rotation.x = Math.PI / 2;
  expect(validContact(model, contact, m)).toBe(true);
  expect(new T.Vector3().setFromMatrixPosition(m).distanceTo(new T.Vector3(.11, .1, -.3))).toBeLessThan(1e-8);
  expect(joint.rotation.x).toBe(Math.PI / 2);
  expect(latch.position.z).toBe(100);
  expect(contact.progress).toBe(.55);
});

it("rejects broken bindings and phases, including an invisible or invalid ancestor", () => {
  const model = new T.Group(), joint = new T.Group(), latch = new T.Group();
  model.add(joint);
  joint.add(latch);
  const c = openCover(latch, .5);
  for (const t of [0, .2, .4, .8, 1]) expect(validContact(model, openCover(latch, t))).toBe(true);
  for (const t of [NaN, -1, Infinity, 1.1]) expect(validContact(model, openCover(latch, t))).toBe(false);
  expect(validContact(model, { ...c, at: [NaN, 0, 0] })).toBe(false);
  expect(validContact(model, { ...c, turn: [0, 0, 0, 0] })).toBe(false);
  joint.visible = false;
  expect(validContact(model, c)).toBe(false);
  joint.visible = true;
  joint.scale.y = 0;
  expect(validContact(model, c)).toBe(false);
  joint.scale.y = 1;
  joint.removeFromParent();
  expect(validContact(model, c)).toBe(false);
});
