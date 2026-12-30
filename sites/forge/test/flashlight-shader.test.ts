import { ShaderChunk } from "three";
import { expect, it } from "vitest";
import shadowCode from "three/src/renderers/shaders/ShaderChunk/shadowmap_pars_fragment.glsl.js";
import "../src/flashlight-shader.js";
import { fadedShadow } from "../src/shadow-edge.js";
import { forgeLighting } from "../src/light-lod.js";
import { roomProjection } from "../src/room-capture.js";

/** The sun's shadow code before the flashlight came to it. */
const alone = fadedShadow(shadowCode);

/** A chunk as the program without a spotlight has it: what stands under `#if NUM_SPOT_LIGHTS > 0`, or needs FG_TORCH, taken out. */
function without(text: string) {
  const out: string[] = [], open: ("skip" | "keep" | "other")[] = [];
  for (const line of text.split("\n")) {
    const l = line.trim();
    if (/^#\s*if/.test(l)) open.push(/^#if NUM_SPOT_LIGHTS > 0$|^#if NUM_SPOT_LIGHTS > 0 &&|^#ifdef FG_TORCH$|^#if defined\( FG_TORCH \)/.test(l) ? "skip" : "other");
    else if (/^#\s*else/.test(l) && open.at(-1) !== "other") { open.push(open.pop() === "skip" ? "keep" : "skip"); continue; }
    else if (/^#\s*endif/.test(l)) { if (open.pop() !== "other") continue; }
    if (open.at(-1) === "keep" || !open.some(o => o === "skip")) if (l && !(open.at(-1) === "skip")) out.push(l);
  }
  return out.join("\n");
}

it("leaves no line of the flashlight in a program without one", () => {
  for (const chunk of [ShaderChunk.shadowmap_pars_fragment, ShaderChunk.lights_fragment_begin, ShaderChunk.dithering_fragment, forgeLighting])
    expect(without(chunk).replace("#define FG_TORCH_END - vViewPosition", "")).not.toMatch(/torch|fgSun/i);
  // And the sun reads its picture as it does by itself.
  const lines = (text: string) => text.split("\n").map((l) => l.replace(/\/\/.*/, "").trim()).filter(Boolean).join("\n");
  expect(lines(without(ShaderChunk.shadowmap_pars_fragment))).toBe(lines(without(alone)));
});

it("keeps every point the sun asks for within the sun's part of the picture they share", () => {
  const chunk = ShaderChunk.shadowmap_pars_fragment;
  const solid = chunk.slice(chunk.indexOf("float sunFilter("), chunk.indexOf("float sunSolid("));
  const smooth = chunk.slice(chunk.indexOf("float sunTent("), chunk.indexOf("float sunSmooth("));
  expect(chunk).toContain("clamp(p,vec2(.5),vec2(size-.5))");
  expect(solid.match(/texture\([^;]*/g)).toEqual([expect.stringContaining("sunPixel(point*size,size,start,whole)")]);
  expect(smooth.match(/sunPixel\(/g)).toHaveLength(2);
  expect(smooth.match(/texture\(/g)).toHaveLength(4);
  for (const [name, filter] of [["sunSolid","sunFilter"],["sunSmooth","sunTent"]]) {
    const fn = chunk.slice(chunk.indexOf("float " + name + "(")).split("\n}")[0];
    expect(fn).toMatch(/if \((intensity|strength) <= 0\..*return 1\.;/);
    expect(fn.match(new RegExp(filter+"\\(", "g"))).toHaveLength(2);
    expect(fn).toContain("sunRegion.z,size");
  }
});

it("is in the Forge's own lights as well, and leaves every other spotlight to three", () => {
  for (const chunk of [ShaderChunk.lights_fragment_begin, forgeLighting]) {
    expect(chunk).toContain("if ( spotLight.decay < 0.0 ) {");
    expect(chunk).toContain("getSpotLightInfo( spotLight, geometryPosition, directLight );");
  }
});

it("asks for no picture and no row of its own", () => {
  for (const chunk of [ShaderChunk.shadowmap_pars_fragment, ShaderChunk.dithering_fragment]) expect(chunk).not.toMatch(/uniform[^;]*torch/i);
});

it("frees the one picture it needs: a wall it lights doesn't fetch the room that was just left", () => {
  // As the program has it: three writes the number of lights in the place of its name.
  const lit = roomProjection.replace(/#if !\( NUM_SPOT_LIGHTS > 0[^\n]*\n[^#]*#endif/g, "");
  expect(roomProjection).toContain("textureLod(roomPrior");
  expect(lit).not.toContain("roomPrior");
  expect(lit).toContain("return mix(sky,a,here.w*roomMix);");
  expect(lit.split("{").length).toBe(lit.split("}").length);
});
