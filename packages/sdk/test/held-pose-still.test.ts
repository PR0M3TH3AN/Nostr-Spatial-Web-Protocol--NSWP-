// A held hand posed from a controller held just as it was last time (src/held-hands.ts, `pose`): nothing is done, and
// the hand and controller stand exactly as they would had it been posed again. A still controller is most frames.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { buildHeldHand, type HeldModel } from "../src/held-hands.js";

const glb = async (name: string) => {
  const bytes = readFileSync(join(__dirname, "..", "assets", "hands", `${name}.glb`));
  const gltf = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) as ArrayBuffer, "");
  return { scene: gltf.scene, animations: gltf.animations };
};
const build = async () => buildHeldHand(await glb("controller-right"), await glb("hand-right"), "right", () => {});

/** A pad as a headset gives one: buttons by value (pressed and touched where not 0), and the four axes. */
const pad = (buttons: number[], axes: number[] = [0, 0, 0, 0]) => ({ buttons: buttons.map((n) => ({ pressed: n > 0.5, touched: n > 0, value: n })), axes }) as never;
const REST = [0, 0, 0, 0, 0, 0, 0];
const PULLED = [0.6, 0.2, 0, 0, 1, 0, 0];

/** Every bone and every node of the hand and controller, where it stands. */
const stance = (m: HeldModel): number[] => {
  const out: number[] = [];
  m.group.updateMatrixWorld(true);
  m.group.traverse((o) => out.push(...o.matrixWorld.elements));
  return out;
};

describe("a held hand posed from a controller held as it was", () => {
  it("does nothing, and stands exactly as one posed every time from the same", async () => {
    const still = await build();
    const every = await build();
    const mixed = vi.spyOn(THREE.AnimationMixer.prototype, "update");
    // Pulled, pulled again (the same, in new objects, as a headset gives each frame), then at rest, then pulled.
    const run = [pad(PULLED, [0, 0, 0.4, -0.2]), pad(PULLED, [0, 0, 0.4, -0.2]), pad(PULLED, [0, 0, 0.4, -0.2]), pad(REST), pad(REST), pad(PULLED, [0, 0, 0.4, -0.2])];
    const counts: number[] = [];
    // Long enough between them for a thumb that takes its time (held-thumb.ts) to be there.
    let now = 0;
    for (const p of run) {
      const before = mixed.mock.calls.length;
      still.pose(p, false, (now += 200));
      counts.push(mixed.mock.calls.length - before);
    }
    // Posed only when it changed: the first, at rest, pulled again.
    expect(counts).toEqual([1, 0, 0, 1, 0, 1]);
    // The other posed from each change alone: the same stance.
    for (const p of [pad(PULLED, [0, 0, 0.4, -0.2]), pad(REST), pad(PULLED, [0, 0, 0.4, -0.2])]) every.pose(p, false, (now += 200));
    expect(stance(still)).toEqual(stance(every));
    mixed.mockRestore();
  });

  it("is posed again for any one control changed, and for a thing taken up or put down", async () => {
    const m = await build();
    const mixed = vi.spyOn(THREE.AnimationMixer.prototype, "update");
    m.pose(pad(REST));
    const posed = () => {
      const before = mixed.mock.calls.length;
      return { after: (p: never) => (m.pose(p), mixed.mock.calls.length - before) };
    };
    // Every button the pose reads (xr-standard 2 is no control).
    for (const i of [0, 1, 3, 4, 5, 6]) {
      const b = [...REST];
      b[i] = i < 2 ? 0.3 : 1;
      expect(posed().after(pad(b)), `button ${i}`).toBe(1);
      expect(posed().after(pad(REST))).toBe(1);
    }
    expect(posed().after(pad(REST, [0, 0, 0.1, 0]))).toBe(1);
    expect(posed().after(pad(REST, [0, 0, 0.1, 0.1]))).toBe(1);
    expect(posed().after(pad(REST))).toBe(1);
    // Taking a thing up closes the hand round it, however the controls are; its controls then change nothing.
    m.hold({ pose: "wrap", amount: 0.8 });
    expect(posed().after(pad(REST))).toBe(1);
    expect(posed().after(pad(PULLED))).toBe(0);
    m.hold({ pose: "wrap", amount: 0.5 });
    expect(posed().after(pad(PULLED))).toBe(1);
    m.hold(null);
    expect(posed().after(pad(PULLED))).toBe(1);
    mixed.mockRestore();
  });
});

it("changes editor opacity without moving the controller or replacing the hand material", async () => {
  const model = await build();
  const skin = model.group.getObjectByProperty("isSkinnedMesh", true) as THREE.SkinnedMesh;
  const material = skin.material as THREE.Material;
  model.pose(pad(REST));
  expect(material.opacity).toBe(.55);
  model.pose(pad(REST), true);
  expect(material.opacity).toBe(1);
  expect(material.depthTest).toBe(true);
  expect(material.depthWrite).toBe(false);
  model.pose(pad(REST));
  expect(material.opacity).toBe(.55);
  expect(skin.material).toBe(material);
});
