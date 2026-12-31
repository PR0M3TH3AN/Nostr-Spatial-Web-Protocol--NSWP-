import * as T from "three";
import { afterEach, expect, it, vi } from "vitest";
import { CoatingShader } from "../src/coating-shader.js";
import { concrete, tieHole } from "../src/bunker-materials.js";
import { slots } from "../src/environment.js";
import { side } from "../src/material-bake.js";

vi.mock("../src/quest-budget.js", async (original) => ({
  ...await original<typeof import("../src/quest-budget.js")>(), questBudget: true,
}));
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

const tile = Array.from({ length: 256 }, (_, i) => ((i * 7 + (i >> 4)) % 16).toString(16)).join("");

it("uses the same tile on land, walls and sketches without adding a sampler", () => {
  const coats = new CoatingShader();
  for (const kind of ["ground", "building", "traced"] as const) {
    const shader = { uniforms: {} as Record<string, T.IUniform>, vertexShader: "", fragmentShader: "" };
    coats.bind(shader as never, new T.Texture(), kind);
    expect(shader.uniforms.coatStack).toBe(coats.atlas.texture);
    expect(shader.uniforms.coatTable!.value.image.height).toBe(5);
    const src = shader.fragmentShader;
    expect(src.match(/uniform highp sampler2DArray coatStack;/g)).toHaveLength(1);
    expect(src).not.toContain("coatTileAt");
    expect(src).toContain("textureLod(coatStack,vec3(uv*(16./float(dim.x)),float(dim.z-1)),level)");
    expect(src).toContain("clamp(log2(16.*max(max(length(dx),length(dy)),.0001)),0.,2.)");
    expect(src).toContain("freq.y>0.");
  }
});

it("represents every 16², 8² and 4² tile mean exactly in a byte", () => {
  const coats = new CoatingShader();
  coats.apply({ tile, finishes: { gray: { pattern: "image", warp: 70, octave: 55 } } });
  const t = coats.atlas.texture.value;
  expect(t.image).toMatchObject({ width: 16, height: 16, depth: 1 });
  expect([t.wrapS, t.wrapT, t.minFilter, t.generateMipmaps]).toEqual([T.RepeatWrapping, T.RepeatWrapping, T.LinearMipmapLinearFilter, true]);
  for (const size of [1, 2, 4]) for (let y = 0; y < 16; y += size) for (let x = 0; x < 16; x += size) {
    let sum = 0, expected = 0;
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
      const at = x + i + (y + j) * 16;
      sum += t.image.data![4 * at]!;
      expected += parseInt(tile[at]!, 16);
    }
    expect(sum % (size * size)).toBe(0);
    expect(sum / 240).toBe(expected / 15);
  }
});

it("moves the latest image into the stack on a late bake, then updates only that slice on edit and undo", () => {
  vi.useFakeTimers();
  let finish!: (data: Uint8Array) => void;
  vi.stubGlobal("document", { baseURI: "https://forge.test/" });
  vi.stubGlobal("Worker", class {
    onmessage!: (e: { data: Uint8Array }) => void;
    postMessage() { finish = data => this.onmessage({ data }); }
    terminate() {}
  });
  const coats = new CoatingShader(), stack = coats.atlas.texture;
  const layer = (tile: string) => coats.apply({ tile, finishes: { gray: concrete } });
  const blank = vi.spyOn(stack.value, "dispose");
  layer(tieHole);
  const first = vi.spyOn(stack.value, "dispose");
  layer(tile);
  finish(new Uint8Array(side * side * 8).fill(93));
  expect(blank).toHaveBeenCalledOnce();
  expect(first).toHaveBeenCalledOnce();
  const t = stack.value, last = 2 * slots.indexOf("water"), start = last * side * side * 4;
  expect(t.image.depth).toBe(last + 1);
  expect(t.layerUpdates).toEqual(new Set([14, 15, last]));
  expect(t.image.data![start + 4 * (side * 31 + 66)]).toBe(16 * parseInt(tile[15 * 16 + 2]!, 16));
  t.clearLayerUpdates();
  const before = t.version;
  layer(tile);
  expect(t.version).toBe(before);
  layer(tieHole);
  expect(stack.value).toBe(t);
  expect(t.layerUpdates).toEqual(new Set([last]));
  expect(t.image.data![start + 4 * (side * 31 + 66)]).toBe(16 * parseInt(tieHole[15 * 16 + 2]!, 16));
  expect(t.image.data![14 * side * side * 4]).toBe(93);
  vi.runAllTimers();
});
