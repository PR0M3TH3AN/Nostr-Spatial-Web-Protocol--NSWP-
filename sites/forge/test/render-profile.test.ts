import { expect, it, vi } from "vitest";
import * as T from "three";
import { original } from "../src/catalog.js";
import { x10Try } from "../src/address.js";
import { questPace, reducedTerrain } from "../src/quest-budget.js";
import { groundLayers, maxGroundLayers } from "../src/terrain-layers.js";
import { weathered } from "../src/weathering.js";

// Promote the profile as a Forge default in this test only. No example world,
// tour flags, URL parameters, preset palette or special material names.
vi.mock("../src/render-defaults.js", async load => {
  const { renderDefaults } = await load<typeof import("../src/render-defaults.js")>();
  return { renderDefaults: { ...renderDefaults, questPace: "72" } };
});

it("specializes every editor layer count through the shared renderer profile outside X10", () => {
  expect(x10Try).toBe(false);
  expect(questPace).toBe("72");
  expect(reducedTerrain).toBe(true);
  const m = weathered(new T.MeshLambertMaterial());
  const source = () => {
    const shader = { ...T.ShaderLib.lambert, uniforms: {} };
    m.onBeforeCompile(shader as never, {getContext: () => ({})} as never);
    return shader.fragmentShader;
  };
  m.paint(original);
  const legacy = source();
  expect(legacy).toContain("if(forgeLandOn)");
  const variants = new Set<string>();
  for (let n = 1; n <= maxGroundLayers; n++) {
    const layers = groundLayers(Array.from({length:n}, (_, i) => i === 0
      ? {material:"humus"}
      : {material:"slate", slope:[5*i,90], coverage:75}));
    m.land({...original, layers});
    const key = m.customProgramCacheKey(), version = m.version, stack = source();
    variants.add(key);
    expect(stack).toContain(`const int layers=${n};`);
    expect(stack).not.toContain("if(forgeLandOn)");
    expect(stack).toContain("int area=landSet;");
    // Changing the finish or color at fixed count only updates data.
    m.land({...original, layers:groundLayers(layers.map(l => ({...l, material:"talus", color:0x445566})))});
    expect(m.version).toBe(version);
    expect(m.customProgramCacheKey()).toBe(key);
    expect(source()).toBe(stack);
  }
  expect(variants.size).toBe(maxGroundLayers);
  m.land(original);
  expect(source()).toBe(legacy);
  m.dispose();
});

it("reuses the slope cache without baking grain and restores live finishes on edits", async () => {
  const {highland} = await import("../src/geology.js");
  const m = weathered(new T.MeshLambertMaterial());
  const source = () => {
    const shader = { ...T.ShaderLib.lambert, uniforms: {} };
    m.onBeforeCompile(shader as never, {getContext: () => ({})} as never);
    return shader.fragmentShader;
  };
  const palette = {...original, geology:highland, layers:groundLayers([
    {material:"limestone"}, {material:"clay", slope:[28,90], coverage:65},
    {material:"snow", slope:[0,55], height:[12000,384000]},
  ])};
  m.paint(palette);
  const plain = m.customProgramCacheKey(), v=m.version, code=source();
  expect(code).toContain("const bool coatOn=false;");
  expect(code).toContain("w*=masks[1];");
  expect(code).not.toContain("w*=masks[2];");
  expect(code).toContain("if(forgeDistant)");
  // The bake fallback uses the same fixed offsets and sequential stack.
  expect(code).not.toContain("int area=0;");
  expect(code).toContain("vec2 ragged=edgeNoise*vec2(forgeLand[3].w,forgeLand[9].w);");
  expect(code.match(/w\*=masks\[1\];/g)).toHaveLength(1);
  expect(code).toContain("masks=textureLod(forgeBakeIndex,maskUV,0.);");
  expect(code.match(/vec4 masks\b/g)).toHaveLength(1); // the cached branch must assign the outer masks
  expect(code).toContain("int area=landSet;");
  expect(code).toContain("grainHeight=textureGrad(");
  expect(code).toContain("bump+=w*f.y;");
  expect(code).toContain("rippled+=w*forgeLand[at+4].w;");
  m.paint({...palette, finishes:{gray:{bump:45}}});
  expect(m.version).toBe(v);
  m.landMasks(false);
  expect(source()).toContain("int area=0;");
  m.landMasks(true);
  expect(source()).toBe(code);
  expect(m.version).toBe(v+2);
  for (const paint of [
    {...palette, finishes:{rock:{bump:45}}},
    {...palette, finishes:{asphalt:{shine:22}}},
    {...palette, geology:undefined},
  ]) {
    m.paint(paint);
    expect(m.customProgramCacheKey()).not.toBe(plain);
    expect(source()).toContain("uniform bool coatOn;");
    m.paint(palette);
    expect(m.customProgramCacheKey()).toBe(plain);
    expect(source()).toBe(code);
  }
  const before=m.version;
  m.land({...palette,layers:palette.layers.map((l,i)=>i===1?{...l,worn:30}:l)});
  expect(m.version).toBeGreaterThan(before);
  expect(m.customProgramCacheKey()).not.toBe(plain);
  expect(source()).not.toContain("w*=masks[1];");
  m.land(palette);
  expect(source()).toBe(code);
  m.landFast(false);
  expect(source()).not.toContain("w*=masks[1];");
  m.dispose();
});

it("lets the compiler discard absent map inputs and restores them independently on first paint",()=>{
  const m=weathered(new T.MeshLambertMaterial());
  m.paint({...original,layers:groundLayers([{material:"slate"}])});
  const source=()=>{
    const shader={...T.ShaderLib.lambert,uniforms:{}};
    m.onBeforeCompile(shader as never,{getContext:()=>({})} as never);
    return shader.fragmentShader;
  };
  const names=["forgeRoadOn","forgePainted","forgeRegionOn"];
  const apply=[m.roads,m.layers,m.regions];
  const a=new T.DataTexture(),b=new T.DataTexture();
  const keys=new Set<string>(), empty=m.customProgramCacheKey();
  for(let mask=0;mask<8;mask++){
    apply.forEach((set,i)=>set(mask&(1<<i)?a:null));
    const key=m.customProgramCacheKey(),v=m.version,src=source();
    keys.add(key);
    names.forEach((name,i)=>expect(src).toContain(mask&(1<<i)?"uniform bool "+name+";":"const bool "+name+"=false;"));
    apply.forEach((set,i)=>set(mask&(1<<i)?b:null));
    expect(m.version).toBe(v);
    expect(m.customProgramCacheKey()).toBe(key);
  }
  expect(keys.size).toBe(8);
  for(const set of apply){
    const v=m.version;
    set(null);
    expect(m.version).toBeGreaterThan(v);
  }
  expect(m.customProgramCacheKey()).toBe(empty);
  m.landFast(false);
  for(const name of names)expect(source()).toContain("uniform bool "+name+";");
  m.dispose();a.dispose();b.dispose();
});
