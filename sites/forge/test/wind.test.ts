import { expect, it, vi } from "vitest";
import { Group, Scene } from "three";
import { WindAudio } from "../src/wind-audio.js";
import type { WorldKit } from "../../shared/world.js";
import { Wind } from "../src/wind.js";
import { windSounds, woodlandSounds } from "../src/wind-settings.js";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { layout, studio } from "../src/voxel/studio.js";
import { normalize, stateRoot } from "../src/voxel/recipe.js";
import { applyEdit, difference } from "../src/collaboration.js";
import { collections, encodeKit, decodeKit } from "../src/catalog.js";
const east = { heading: 90, strength: 80, gust: 75 };
it("advects the same gust east and turns smoothly across north", () => {
  const w = new Wind();
  w.setBase(east);
  w.advance(0.1, true);
  const force = w.sample(0, 0);
  w.advance(0.5, true);
  expect(w.sample((0.5 * 1.46) / 0.46, 0)).toBeCloseTo(force, 10);
  expect(w.drift.value.x).toBeGreaterThan(0);
  expect(w.drift.value.y).toBeCloseTo(0);
  w.setBase({ ...east, heading: 350 });
  w.reset(12);
  w.advance(0.1, true);
  w.direct({ heading: 10 });
  w.advance(Math.log(2) / 2.2, true);
  expect(w.vector.value.x).toBeCloseTo(0);
  expect(w.vector.value.y).toBeCloseTo(-1);
});
it("keeps authored values through transient direction and strength overrides", async () => {
  const s = layout({ ...studio(), wind: east, sounds: woodlandSounds });
  const base = normalize({ seed: 3, studio: studio() }),
    r = applyEdit(base, difference(studio(), s));
  const root = await stateRoot(r);
  const w = new Wind();
  w.setBase(r.studio!.wind);
  w.direct({ strength: 100 });
  w.advance(0.1, true);
  expect(w.target).toEqual({ ...east, strength: 100 });
  expect(await stateRoot(r)).toBe(root);
  w.direct(null);
  expect(w.target).toEqual(east);
  w.direct({ heading: 180 });
  w.reset(1);
  expect(w.target).toEqual(east);
  expect(applyEdit(r, difference(s, studio()))).toEqual(base);
  expect(() => w.direct({ strength: 101 })).toThrow();
  expect(() => layout({ ...s, wind: { ...east, heading: 360 } })).toThrow();
  expect(() => layout({ ...s, wind: { ...east, gust: -1 } })).toThrow();
  expect(() => windSounds({ ...woodlandSounds, air: "https://example.test/" as never })).toThrow();
  const kit = { ...collections[2], name: "X".repeat(28), sounds: { ...woodlandSounds, creak: "Off" as const } };
  const code = await encodeKit(kit);
  expect(code.length).toBeLessThanOrEqual(500);
  expect(await decodeKit(code)).toEqual(kit);
});
it("honours motion off without stopping other wind consumers", () => {
  const w = new Wind();
  w.setBase({ ...east, gust: 0 });
  w.advance(0.5, false);
  expect(w.sample(1, 5)).toBeCloseTo(0.8);
  expect(w.vector.value.z).toBe(0);
  expect(w.clock.value).toBe(0);
  expect(w.drift.value.length()).toBe(0);
  w.advance(0.1, true);
  expect(w.vector.value.z).toBeCloseTo(0.8);
});
it("anchors all four species and measures audible vegetation only near the listener", () => {
  const b = new Blockout(new Scene(), new Group(), groundMaterial());
  b.terrain = () => 4000;
  b.apply({
    ...studio(),
    wind: east,
    plants: (["fern", "pine", "oak", "grass"] as const).map((kind, i) => ({ kind, x: i * 2000, z: 0 })),
  });
  b.refreshPlants(true);
  const plants = b.planting;
  expect(plants.batches.size).toBe(4);
  for (const mesh of plants.batches.values()) {
    const pos = mesh.geometry.getAttribute("position"),
      flex = mesh.geometry.getAttribute("forgeFlex");
    let most = 0,
      roots = 0;
    for (let i = 0; i < pos.count; i++) {
      if (pos.getY(i) <= 0) {
        expect(flex.getX(i)).toBe(0);
        roots++;
      }
      most = Math.max(most, flex.getX(i));
    }
    expect(roots).toBeGreaterThan(0);
    expect(most).toBeGreaterThan(0.05);
  }
  plants.proximity(2, 0);
  expect(plants.trees).toBe(1);
  expect(plants.brush).toBe(1);
  plants.proximity(-20, 0);
  expect(plants.trees + plants.brush).toBe(0);
});

it("fades wind effects under water, resumes on surfacing and leaves overview free of foliage sounds", () => {
  const w = new Wind(),
    plants = new Blockout(new Scene(), new Group(), groundMaterial()).planting;
  const kit = {
    head: { x: 0, z: 0 },
    controls: { theme: { motion: true } },
    audio: { context: { state: "running" } },
  } as unknown as WorldKit;
  const audio = vi.spyOn(WindAudio.prototype, "update").mockImplementation(() => {});
  const nearby = vi.spyOn(plants, "proximity").mockImplementation(() => {
    plants.trees = plants.brush = 1;
  });
  try {
    w.setBase({ ...east, gust: 0 });
    w.touch();
    w.update(kit, 0.2, plants, false, false);
    expect(audio).toHaveBeenLastCalledWith(kit.audio, woodlandSounds, 0.8, 1, 1);
    w.update(kit, 0.2, plants, false, true);
    expect(audio.mock.calls.at(-1)![2]).toBe(0);
    w.update(kit, 0.2, plants, true, false);
    expect(audio).toHaveBeenLastCalledWith(kit.audio, woodlandSounds, 0.8 * 0.32, 0, 0);
    w.update(kit, 0.2, plants, false, false);
    expect(audio).toHaveBeenLastCalledWith(kit.audio, woodlandSounds, 0.8, 1, 1);
    expect(nearby).toHaveBeenCalledTimes(2);
  } finally {
    audio.mockRestore();
    nearby.mockRestore();
  }
});
