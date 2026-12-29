import { afterEach, expect, it, vi } from "vitest";
import * as T from "three";
import { CoatingShader } from "../src/coating-shader.js";
import { cornersCarry, pixelWork } from "../src/pixel-work.js";

// What a wall's pixel is spared must not show. trials/forge-pixel-work.mjs holds the pictures against each other.
afterEach(() => { cornersCarry(undefined); vi.unstubAllGlobals(); });

/** A material's program as three.js would get it. */
const program = (m: T.Material) => {
  const lib = T.ShaderLib.standard, shader = { uniforms: T.UniformsUtils.clone(lib.uniforms), vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader };
  m.onBeforeCompile(shader as never, undefined as never);
  return { v: shader.vertexShader, f: shader.fragmentShader };
};
const passed = (glsl: string) => [...glsl.matchAll(/flat varying (vec[24]) ([^;]+);/g)].flatMap((m) => m[2]!.split(",").map((name) => m[1] + " " + name)).filter((name) => /coat|fgLamp/.test(name)).sort();

it("hands a wall its finish and its room's lamp from the corners, and leaves the ground as it was", async () => {
  vi.stubGlobal("__roomFittings", true);
  const { Blockout } = await import("../src/blockout.js"), b = new Blockout(new T.Scene(), new T.Group(), new T.MeshBasicMaterial());
  const { boxes, ground, wornGrid } = b as unknown as { boxes: T.Mesh<T.BoxGeometry, T.Material>; ground: T.Material; wornGrid: T.Material }, walls = [boxes.material, b.sketches.mesh.material as T.Material];
  b.coatings.shade.rooms.enabled = true;
  b.coatings.shade.programs.touch();
  const all = () => [ground, wornGrid].map(program);
  cornersCarry(15);
  const before = walls.map(program), under = all();
  cornersCarry(30);
  for (const [i, m] of walls.entries()) {
    const { v, f } = program(m);
    expect(f).not.toContain("texelFetch(coatTable,ivec2(max(slotId,0),kind),0)");
    expect(passed(f)).toEqual(expect.arrayContaining(["vec2 coatFreq", "vec4 coatKnobs", "vec4 coatLight", "vec4 coatPattern", "vec4 coatTint"]));
    // Both stages have to name the same, or the program isn't made at all.
    expect(passed(v)).toEqual(passed(f));
    // The finish is looked up only once the corner knows its surface.
    expect(v.lastIndexOf("surfaceKind=")).toBeLessThan(v.indexOf("coatKnobs=texelFetch"));
    expect(passed(before[i]!.f)).toEqual([]);
    expect(before[i]!.f).toContain("texelFetch(coatTable,ivec2(max(slotId,0),kind),0)");
  }
  expect(all()).toEqual(under);
}, 20000);

it("leaves it to the pixels where a device can't hand that much from the corners", () => {
  for (const [vectors, so] of [[undefined, false], [15, false], [16, false], [27, false], [28, true], [30, true], [31, true]] as const) { cornersCarry(vectors); expect([pixelWork.finishRows, pixelWork.lampRows]).toEqual([so, so]); }
});

it("finds the four points of a drawn tile around a pixel in one read, in all three sizes", () => {
  const coats = new CoatingShader(), shader = { uniforms: {} as Record<string, T.IUniform>, vertexShader: "", fragmentShader: "" };
  coats.bind(shader as never, new T.Texture());
  let seed = 7; const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  coats.apply({ finishes: { gray: { pattern: "image" } }, tile: Array.from({ length: 256 }, () => Math.floor(random() * 16).toString(16)).join("") } as never);
  const data = (shader.uniforms.coatTable!.value as T.DataTexture).image.data as unknown as Float32Array, read = (x: number, y: number) => [...data.slice(4 * (y * 16 + x), 4 * (y * 16 + x) + 4)];
  const places = /level==0\?ivec2\((\d+),(\d+)\):level==1\?ivec2\((\d+),(\d+)\):ivec2\((\d+),(\d+)\)/.exec(shader.fragmentShader)!.slice(1).map(Number);
  for (const level of [0, 1, 2]) {
    const n = 16 >> level;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const r = (x + 1) % n, d = (y + 1) % n, was = [[x, y], [r, y], [x, d], [r, d]].map(([u, v]) => read(u!, 5 + v!)[level]);
      expect(read(places[2 * level]! + x, places[2 * level + 1]! + y)).toEqual(was);
    }
  }
});

/** The number a stage of a program ends up with for a surface, by its own lines up to where a finish is first read. */
function slotOf(glsl: string, until: string, surfaceKind: number) {
  const from = glsl.indexOf("int coatSlot="), to = glsl.indexOf(until, from), lines = [...glsl.slice(from, to).replace(/\/\/.*$/gm, "").matchAll(/(?:int |if\([^;{}]*\))?coatSlot-?=[^;{}]+;/g)].map(([line]) => line);
  expect([from >= 0, to > from, lines.length > 0]).toEqual([true, true, true]);
  const js = lines.join("").replace(/\bint coatSlot/g, "let coatSlot").replace(/\bint\(/g, "Math.trunc(").replace(/\bmod\(([^,()]+),([^()]+?)\)/g, "(($1)%($2))");
  return new Function("surfaceKind", "styleId", js + "return coatSlot;")(surfaceKind, surfaceKind % 8) as number;
}
it("reads the finish at a corner that the pixel would read, for every kind of piece, door leaves too", async () => {
  vi.stubGlobal("__roomFittings", true);
  const { Blockout } = await import("../src/blockout.js"), { wallSlots } = await import("../src/voxel/skins.js"), b = new Blockout(new T.Scene(), new T.Group(), new T.MeshBasicMaterial());
  const walls = [(b as unknown as { boxes: T.Mesh<T.BoxGeometry, T.Material> }).boxes.material, b.sketches.mesh.material as T.Material];
  for (const [on, own, kinds] of [[false, false, 16], [true, false, 8 * wallSlots.length], [true, true, 8 * wallSlots.length]] as const) {
    Object.assign(b.skins, { on, own });
    for (const m of walls) {
      cornersCarry(15);
      const pixels = program(m).f;
      cornersCarry(30);
      const corners = program(m).v, all = Array.from({ length: kinds }, (_, kind) => kind);
      const at = all.map((kind) => slotOf(corners, "coatKnobs=texelFetch", kind));
      // The pixel's first reading of a finish. A leaf loses its slot only after that.
      expect(at).toEqual(all.map((kind) => slotOf(pixels, "vec4 k=", kind)));
      expect([at[7], at[15]]).toEqual([7, 8]);
    }
  }
}, 20000);
