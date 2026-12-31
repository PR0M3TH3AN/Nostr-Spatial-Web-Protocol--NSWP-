import { expect,it } from "vitest";
import * as T from "three";
import { original } from "../src/catalog.js";
import { renderDefaults } from "../src/render-defaults.js";
import { landGLSL,landSource } from "../src/terrain-shader.js";
import { weathered } from "../src/weathering.js";

it("uses the same mask and shading statements in order at fixed offsets, keeping the painted pass dynamic",()=>{
  const step=/vec4 c=forgeLand\[at\+2\];[^]*?if\(w>most\)\{most=w;mostSlot=f.z;\}/g;
  const [body]=landGLSL.match(step)!;
  for(let n=1;n<=8;n++){
    const src=landSource(n);
    expect(src.match(step)).toEqual(Array(n+1).fill(body));
    expect(src).toContain("if(1.-landW>=.004)");
    expect(src).toContain("if(landW>=.004)");
    expect(src).toContain("int area=landSet;");
    expect(src.match(/if\(left>=.004\)/g)).toHaveLength(n);
    const offsets=Array.from(src.matchAll(/const int i=(\d+),at=(\d+);/g),m=>[+m[1],+m[2]]);
    expect(offsets).toEqual(Array.from({length:n},(_,i)=>[i,1+6*i]));
    expect(src.match(/texture\w*\(/g)).toEqual(landGLSL.match(/texture\w*\(/g));
  }
});

it("keys a live material by its actual active count, with no stale variant after undo or a legacy palette",()=>{
  for(const grid of [true,false]){
    const m=weathered(new T.MeshLambertMaterial(),grid);
    const compile=()=>{
      const shader={...T.ShaderLib.lambert,uniforms:{}};
      m.onBeforeCompile(shader as never,{getContext:()=>({})} as never);
      return shader.fragmentShader;
    };
    expect(m.landFastEnabled).toBe(renderDefaults.landFast);
    const base=m.customProgramCacheKey();
    const layers=[{material:"humus"},{material:"slate"},{material:"snow",off:true}];
    m.landFast(false);m.paint({...original,layers});
    const ref=compile();
    expect(m.customProgramCacheKey()).toBe(base);
    m.landFast(true);
    expect(m.landFastEnabled).toBe(true);
    const direct=m.customProgramCacheKey(),v=m.version;
    expect(direct).not.toBe(base);
    expect(compile()).toContain("const int layers=2;");
    expect(compile()).toContain("if(forgeLandOn)");
    expect(compile()).not.toContain("for(int pass=0;pass<2;pass++)");
    m.land({...original,layers:[layers[0],{...layers[1],coverage:68}]});
    expect(m.version).toBe(v);
    m.land({...original,layers:[...layers,{material:"snow"}]});
    expect(m.version).toBe(v+1);
    expect(compile()).toContain("const int layers=3;");
    m.land({...original,layers});
    expect(m.customProgramCacheKey()).toBe(direct);
    m.paint(original);
    expect(m.customProgramCacheKey()).toBe(base);
    expect(compile()).toBe(ref);
    m.paint({...original,layers});m.landFast(false);
    expect(compile()).toBe(ref);
  }
});

it("keeps the terrain key live through the engine grass wrapper", async()=>{
  const {Grass}=await import("../src/grass.js");
  const m=weathered(new T.MeshLambertMaterial(),false);
  m.paint({...original,layers:[{material:"humus"},{material:"slate"}]});
  new Grass(()=>{}).ground(m);
  m.landFast(false);
  const key=m.customProgramCacheKey();
  m.landFast(true);
  expect(m.customProgramCacheKey()).toBe(key+"-layers-2");
  m.landFast(false);
  expect(m.customProgramCacheKey()).toBe(key);
});
