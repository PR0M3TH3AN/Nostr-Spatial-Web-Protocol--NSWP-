import { expect, it } from "vitest";
import * as T from "three";
import { Blockout } from "../src/blockout.js";
import { slots, textures, type Finishes } from "../src/environment.js";
import { allPatterns, wallMask, wallStack } from "../src/wall-patterns.js";

function program(m: T.Material, defines = m.defines) {
  const lib = T.ShaderLib.lambert;
  const shader = { ...lib, defines, uniforms: T.UniformsUtils.clone(lib.uniforms) };
  m.onBeforeCompile(shader as never, undefined as never);
  return shader.fragmentShader;
}

function scene() {
  const b = new Blockout(new T.Scene(), new T.Group(), new T.MeshBasicMaterial());
  const { boxes, wornGrid } = b as unknown as { boxes: T.Mesh<T.BoxGeometry, T.Material>; wornGrid: T.Material };
  return { b, walls: [boxes.material, b.sketches.mesh.material as T.Material], ground: wornGrid };
}

it("omits unused pattern, warp and atlas reads on both kinds of wall only", () => {
  const { b, walls, ground } = scene();
  const terrain = program(ground), stock = walls.map(m => program(m));
  b.coatings.apply({finishes:{gray:{pattern:"brick"},bed:{pattern:"wood"}}});
  for (const [i, m] of walls.entries()) {
    const f = program(m);
    expect(stock[i]).toContain("coatTileAt");
    expect(f).toContain("if(k.x>9.5)");
    expect(f).toContain("else if(k.x>6.5)");
    expect(f).toContain("fract(dot(floor(cell)");
    expect(f).not.toMatch(/coatTileAt|coatReady|coatStack|uvStack|if\(m.w>0.|if\(freq.y>0.|float board=fract/);
    expect(f.length).toBeLessThan(stock[i]!.length);
  }
  expect(program(ground)).toBe(terrain);
  b.skins.on = b.skins.own = true;
  for (const m of walls) {
    const f = program(m);
    expect(f).toContain("ownOne");
    expect(f).toContain("coatTileAt");
    expect(f).toContain("!ownOne&&coatReady");
    expect(f).toContain("if(m.w>0.)");
  }
});

it("keeps scalars out of program identity and uses generic after four distinct masks", () => {
  const { b, walls } = scene();
  const keys = () => walls.map(m => [m.customProgramCacheKey(), m.defines?.FG_WALL_PATTERNS]);
  const versions = () => walls.map(m => m.version);
  const stock = keys(), before = versions();
  b.coatings.apply({finishes:{gray:{pattern:"image",warp:2,octave:4}},tile:"0".repeat(256)});
  const image = keys(), changed = versions();
  const pending = { ...walls[0]!.defines };
  expect(image).not.toEqual(stock);
  expect(changed.every((v,i) => v > before[i]!)).toBe(true);
  for (const m of walls) {
    expect(program(m)).toContain("coatTileAt");
    expect(program(m)).toContain("if(m.w>0.)");
    expect(program(m)).toContain("if(freq.y>0.)");
  }
  b.coatings.apply({finishes:{gray:{pattern:"image",warp:67,octave:22,scale:75,rotate:13,seed:3,mix:0,bump:0}},tile:"a".repeat(256)});
  expect(keys()).toEqual(image);
  expect(versions()).toEqual(changed);
  for (const pattern of ["brick","planks","cells"] as const) {
    b.coatings.apply({finishes:{rock:{pattern}}});
    expect(keys()).not.toEqual(stock);
  }
  expect(program(walls[0]!, pending)).toContain("coatTileAt");
  expect(program(walls[0]!)).not.toContain("coatTileAt");
  b.coatings.apply({finishes:{rock:{pattern:"strata"}}});
  expect(keys()).toEqual(stock);
  b.coatings.apply({finishes:{rock:{pattern:"brick"}}});
  expect(keys()).not.toEqual(stock);
  b.coatings.apply({finishes:{rock:{pattern:"unknown"}}} as unknown as Finishes);
  expect(keys()).toEqual(stock);
});

it("covers every palette slot, including late layer bakes and disabled layers", () => {
  for (const slot of slots) {
    for (const [i, pattern] of textures.entries()) {
      expect(wallMask({ finishes: { [slot]: { pattern } } })).toBe(1 | 1 << i);
    }
    for (const [off, opacity, on] of [[true, 100, false], [undefined, 0, false], [undefined, 1, true]] as const) {
      const p = { finishes: { [slot]: { layers: [{ off, opacity }] } } };
      expect(wallMask(p)).toBe(1 | (on ? wallStack : 0));
    }
  }
  expect(wallMask({})).toBe(allPatterns);
  expect(wallMask({ finishes: { gray: { warp: NaN } } })).toBe(allPatterns);
});

it("retains both baked samples while a layer is pending and never reuses a narrower pattern after a reset", () => {
  const { b, walls } = scene();
  const m = walls[0]!;
  const stage = b.coatings.atlas.apply;
  b.coatings.atlas.apply = () => {}; // hold the worker before its first upload
  b.coatings.apply({ finishes: { gray: { pattern: "cells", layers: [{
    noise: [1,2,3,4,5,6,7], ramp: [[0,0],[100,0xffffff]], blend: "Normal", opacity: 90,
  }] } } });
  b.coatings.atlas.apply = stage;
  const f = program(m);
  expect(f.match(/textureGrad\(coatStack/g)).toHaveLength(2);
  expect(f).toContain("if(coatReady[coatSlot]>.5)");
  expect(f).toContain("if(k.x>7.5)");
  b.coatings.apply({});
  expect(program(m)).toBe(f);
  b.coatings.apply({finishes:{gray:{pattern:"strata"}}});
  expect(program(m)).toContain("if(k.x>1.5)");
  expect(program(m)).not.toContain("coatStack");
});
