import { it, expect } from "vitest";
import * as T from "three";
import { Overview } from "../src/overview.js";
import { readFeedback, feedback, viewpoint, limits, type Mark } from "../src/comments.js";
import { Notebook } from "../src/comment-book.js";
import { memory } from "./device-memory.js";

const root = "a".repeat(64),
  world = "b".repeat(24);
const view = viewpoint(new T.Group(), new T.PerspectiveCamera(), false);
const pin: Mark = { mode: "surface", pointsMm: [[12, 55, 197]] };
function fixture() {
  const { raw, store } = memory();
  return { raw, store, open: (p = "forge:", r = root, w: string | null = world) => new Notebook(store, p, r, w) };
}
it("preserves recipe coordinates and camera direction across a scaled rotated overview", () => {
  const model = new T.Group(),
    eye = new T.PerspectiveCamera();
  model.position.set(-2, 4, -8);
  model.rotation.y = 0.9;
  model.scale.setScalar(0.017);
  eye.position.set(4, 2, 3);
  eye.rotation.x = -0.6;
  model.add(eye);
  const v = viewpoint(model, eye, true);
  expect(v.positionMm).toEqual([4000, 2000, 3000]);
  expect(Math.abs(eye.quaternion.dot(new T.Quaternion().fromArray(v.xyzw)))).toBeCloseTo(1);
  expect(v.xr).toBe(true);
});
it("faces the tabletop and records the comment from the same rotated XR rig", () => {
  const model = new T.Group(), camera = new T.ArrayCamera();
  camera.position.set(0, 1.6, 0);
  const head = new T.Vector3(6, 1.6, 4);
  camera.matrixWorld.makeRotationY(Math.PI / 2).setPosition(head);
  const frame = camera.matrixWorld.clone();
  new Overview(model).fit(camera, true, head);
  expect(model.position.x).toBeCloseTo(head.x - 0.86);
  expect(model.position.z).toBeCloseTo(head.z);
  const view = viewpoint(model, camera, true);
  expect(view.positionMm[0]).toBeCloseTo(0);
  expect(view.positionMm[2]).toBe(Math.round(860 / model.scale.x));
  expect(Math.abs(view.xyzw[3])).toBeCloseTo(1);
  expect(camera.matrixWorld.equals(frame)).toBe(true);
});
it("restores drawings and keeps saved notes apart by account and world, not by version", () => {
  const { open } = fixture();
  const n = open();
  n.append(pin, view, "Aqua");
  const d = open();
  expect(d.draft?.marks).toEqual([pin]);
  d.append(
    {
      mode: "tip",
      pointsMm: [
        [12, 13, 14],
        [24, 26, 28],
      ],
    },
    view,
    "Amber",
  );
  d.undo();
  expect(d.draft?.marks).toHaveLength(1);
  d.redo();
  d.save("  Face the porch toward the pond.  ");
  expect(open().saved[0].ink).toBe("Aqua");
  expect(open().draft).toBeNull();
  expect(open("forge:user:alice:").saved).toEqual([]);
  expect(open("forge:", "c".repeat(64)).saved).toEqual(open().saved);
  expect(open("forge:", "c".repeat(64)).saved[0].root).toBe(root);
  expect(open("forge:", root, "d".repeat(24)).saved).toEqual([]);
  expect(open("forge:", root, null).saved).toEqual([]);
  const item = open().saved[0];
  expect(JSON.parse(feedback(item))).toMatchObject({
    world,
    root,
    anchorMm: [12, 55, 197],
    color: "#1beaff",
    text: "Face the porch toward the pond.",
    marks: item.marks,
  });
  d.remove(item);
  expect(open().saved).toEqual([]);
});
it("protects prior drafts after write failure and stale tabs", () => {
  const { open, store } = fixture();
  const n = open();
  n.append(pin, view, "White");
  const stale = open();
  n.append(pin, view, "White");
  expect(() => stale.append(pin, view, "White")).toThrow(/another tab/);
  expect(() => stale.save("hello")).toThrow(/another tab/);
  expect(() => n.save(" ")).toThrow();
  store.setItem = () => {
    throw Error("quota");
  };
  expect(() => n.save("hello")).toThrow("quota");
  expect(n.draft).toEqual(open().draft);
  expect(n.saved).toHaveLength(0);
});
it("rejects oversized drawings and non-finite points, and leaves damaged storage as it is", () => {
  const { raw, open } = fixture(),
    n = open();
  expect(() => n.append({ ...pin, pointsMm: Array(limits.points + 1).fill([0, 1, 2]) }, view, "White")).toThrow();
  expect(() => n.append({ ...pin, pointsMm: [[NaN, 1, 2]] }, view, "White")).toThrow();
  n.append(pin, view, "White");
  const key = [...raw.keys()].find((k) => k.includes(":draft:"))!;
  raw.set(key, "bad");
  const again = open();
  expect([again.unread, again.draft]).toEqual([1, null]);
  // Going on beside it doesn't touch it either.
  again.append(pin, view, "White");
  again.save("Another one");
  expect(raw.get(key)).toBe("bad");
  expect(open().saved.map((c) => c.text)).toEqual(["Another one"]);
});

it("limits an agent handoff to one drawing, checks the anchor and derives its bounds", () => {
  const book = fixture().open();
  book.append(pin, view, "Amber");
  book.save("Separate private drawing");
  book.append(
    {
      mode: "plane",
      pointsMm: [
        [0, 40, 100],
        [20, 10, -3],
      ],
    },
    view,
    "Rose",
    2,
  );
  book.save("Porch");
  const raw = feedback(book.saved[0]);
  expect(raw).not.toContain("Separate private drawing");
  expect(readFeedback(raw)).toMatchObject({
    count: 2,
    boundsMm: [0, 10, -3, 20, 40, 100],
    comment: { text: "Porch", weight: 2 },
  });
  for (const patch of [{ anchorMm: [0, 0, 0] }, { root: "bad" }, { world: "../test" }, { version: 2 }, { view: {} }]) {
    expect(() => readFeedback(JSON.stringify({ ...JSON.parse(raw), ...patch }))).toThrow();
  }
});
it("recolors a draft and every restored stroke without changing its geometry", () => {
  const { open } = fixture();
  const n = open();
  n.append(pin, view, "Aqua");
  n.append(pin, view, "Aqua");
  n.undo();
  n.recolor("Mint");
  n.redo();
  expect(open().draft).toMatchObject({ ink: "Mint", marks: [pin, pin] });
});
