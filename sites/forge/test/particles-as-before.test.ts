import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import * as T from "three";
import { expect, it } from "vitest";
import { Particles } from "../src/particles.js";

// What the engine from before the particle editor (release 70) sent to the graphics card for each effect it had.
const before = JSON.parse(readFileSync(new URL("./particles-before-the-editor.json", import.meta.url), "utf8")) as Record<string, Record<string, [number, string]>>;
const scenes = { "3 m away": [3, 4, 0], "1 m away": [1, 4, 0], "crowded, 1 m away": [1, 40, 0], "crowded, on a busy headset": [3, 40, 1] } as const;
const eye = (x: number) => { const c = new T.PerspectiveCamera(80, 1.2, 0.05, 100); c.position.x = x; c.updateMatrixWorld(); return c; };

export function sent(batch: Particles, key: string, [away, amount, pressure]: readonly [number, number, number]): [number, string] {
  const hash = createHash("sha256"), view = new T.ArrayCamera([eye(-0.032), eye(0.032)]);
  let drawn = 0;
  for (let i = 0; i < 90; i++) {
    batch.pressure = pressure;
    batch.configureView(view);
    if (i % 3 === 0) batch.emit({}, key as "Fire", new T.Vector3(0.1, -0.8, -away), undefined, amount, i);
    batch.tick(1 / 72, 0.4, 0.9);
    drawn += batch.count;
    for (const name of ["centerFX", "pigment", "diameter"]) {
      const a = batch.mesh.geometry.getAttribute(name);
      hash.update(Buffer.from(a.array.buffer, a.array.byteOffset, batch.count * a.itemSize * 4));
    }
  }
  return [drawn, hash.digest("hex").slice(0, 16)];
}
for (const [scene, how] of Object.entries(scenes))
  it("draws every effect of an older world as it always did: " + scene, () => {
    expect(Object.fromEntries(Object.keys(before[scene]).map((key) => [key, sent(new Particles(), key, how)]))).toEqual(before[scene]);
  });
