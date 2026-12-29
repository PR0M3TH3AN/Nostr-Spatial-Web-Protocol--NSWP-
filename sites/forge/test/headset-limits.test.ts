import { expect, it } from "vitest";
import * as T from "three";
import { CoatingShader } from "../src/coating-shader.js";
import { slots } from "../src/environment.js";
import { placePars } from "../src/place-light.js";

// A headset has 224 vectors of uniforms for a whole fragment program. What every wall carries for each finish or each room
// is read from a small picture instead. trials/forge-headset-limits.mjs counts the finished programs.
const vectors = (glsl: string) => [...glsl.matchAll(/uniform (?:\w+ )?(?:float|int|bool|[biu]?vec[234]) ([^;]+);/g)].flatMap((m) => m[1]!.split(",")).reduce((n, name) => n + Number(/\[(\d+)\]/.exec(name)?.[1] ?? 1), 0);

const bound = (coats: CoatingShader) => {
  const shader = { uniforms: {} as Record<string, T.IUniform>, vertexShader: "", fragmentShader: "" };
  coats.bind(shader as never, new T.Texture());
  return shader;
};

it("keeps what a wall carries for each finish out of the uniforms", () => {
  const head = bound(new CoatingShader()).fragmentShader;
  expect(head).toContain("uniform highp sampler2D coatTable;");
  expect(head).not.toMatch(/uniform vec[234] coat(K|L|Pattern|Tint|Freq)\b/);
  // Nor a picture more than before: every wall is near the sixteen it may read.
  expect([...head.matchAll(/uniform (?:highp )?sampler2D (coat\w+)/g)].map((m) => m[1])).toEqual(["coatTable", "coatNoise"]);
  expect(vectors(placePars)).toBeLessThan(16);
});

it("sends a finish to the graphics chip when it changes, and only then", () => {
  const coats = new CoatingShader(), table = bound(coats).uniforms.coatTable!.value as T.DataTexture, at = slots.indexOf("gray"), read = (row: number) => [...(table.image.data as unknown as Float32Array).slice(4 * (row * 16 + at), 4 * (row * 16 + at) + 4)];
  const finish = { finishes: { gray: { pattern: "grain", rough: 60, bump: 40, contrast: 100, seed: 51 } } } as never;
  coats.apply(finish);
  const sent = table.version;
  expect(read(1)[0]).toBeCloseTo(.6);
  expect(read(2)[2]).toBeCloseTo(.2);
  expect(read(4)[0]).toBe(2);
  coats.apply(finish);
  expect(table.version).toBe(sent);
  coats.apply({ finishes: { gray: { pattern: "grain", rough: 30 } } } as never);
  expect(table.version).toBe(sent + 1);
  expect(read(1)[0]).toBeCloseTo(.3);
});

it("keeps the tile a visitor drew, and two smaller ones of it, under the finishes", () => {
  const coats = new CoatingShader(), table = bound(coats).uniforms.coatTable!.value as T.DataTexture, read = (x: number, y: number, k: number) => (table.image.data as unknown as Float32Array)[4 * ((5 + y) * 16 + x) + k];
  coats.apply({ finishes: { gray: { pattern: "image" } }, tile: Array.from({ length: 256 }, (_, i) => (i % 16 < 2 ? "f" : "0")).join("") } as never);
  expect([read(1, 9, 0), read(2, 9, 0), read(0, 4, 1), read(1, 4, 1), read(0, 2, 2)]).toEqual([1, 0, 1, 0, .5]);
});
