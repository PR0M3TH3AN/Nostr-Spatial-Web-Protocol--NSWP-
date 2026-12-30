import {it, expect} from "vitest";
import * as T from "three";
import {ChrActor} from "../src/character-course.js";
import {chrExample} from "../src/character-examples.js";
import {ChrBatch} from "../src/character-draw.js";
import {figure} from "../src/figure-index.js";
import {nearFade} from "../src/near-reach.js";

function shader(m:T.Material,depth=false) {
  const shader={...(depth?T.ShaderLib.depth:T.ShaderLib.phong), uniforms:{}} as T.WebGLProgramParametersWithUniforms;
  m.onBeforeCompile(shader,{} as T.WebGLRenderer);
  return shader;
}
it.each(["villager","dog","wolf","spider"])("ordinary placed %s carries its labels, geometry and shared reach on the color pass",id=>{
  const f=figure(id)!;
  const actor=new ChrActor(chrExample(id==="wolf"?"dog":id as "villager"|"dog"|"spider",f));
  const b=new ChrBatch([actor]);
  try {
    const meshes=b.skins[0].meshes;
    console.log(id,f.levels.map(l=>l.index.length/3),meshes.map(m=>m.geometry.index!.count/3),[...new Set(f.levels[0].surface)]);
    expect(meshes[0].geometry.index!.count).toBe(f.levels[0].index.length);
    expect(meshes[0].geometry.attributes.chrSurfaceId?.array).toBeInstanceOf(Uint8Array);
    const fineRange={value:new T.Vector2(2.2,1)},fineSheet={value:new T.DataArrayTexture()};
    b.wear({uniforms:{fineRange,fineSheet},observe(){}});
    const near=shader(meshes[0].material);
    expect(near.uniforms.figureRange).toBe(fineRange);
    expect(near.fragmentShader).toContain(nearFade("figureRange","length(vViewPosition)"));
    expect(near.fragmentShader).not.toContain("fabric(surfaceId");
    if(id==="villager") expect(near.uniforms.chrSheets).toBe(fineSheet);
    if(id==="dog"||id==="wolf"){
      expect(meshes.length).toBe(5);
      expect(shader(meshes[3].material).fragmentShader).toContain("seen*=");
      expect(meshes[3].castShadow).toBe(false);
    }
    for(const p of [shader(meshes[0].customDepthMaterial!,true),shader(meshes[2].material)])
      expect(p.fragmentShader+p.vertexShader).not.toMatch(/chrHair|chrSheets|figureRange|skinTransmission/);
  } finally {b.dispose();}
});
it("reads an imported finish independently of material slot, keeping metals and lights plain",async()=>{
  const {chrFinishId}=await import("../src/character-fine.js");
  expect([.55,.48,.91,.81,.86].map(roughness=>chrFinishId({roughness}))).toEqual([2,4,5,6,7]);
  expect(chrFinishId({name:"Wool",roughness:.4})).toBe(5);
  expect(chrFinishId({metalness:.6,roughness:.81})).toBe(0);
  expect(chrFinishId({emissive:.8,roughness:.55})).toBe(0);
  expect(chrFinishId({roughness:.7})).toBe(0);
});
