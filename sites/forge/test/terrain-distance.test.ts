import "../place-switches.js";
import * as T from "three";
import { expect,it,vi } from "vitest";
import { original,type Paint } from "../src/catalog.js";
import { packLand,LAYER_FLOATS } from "../src/terrain-rules.js";
import { TerrainDistance } from "../src/terrain-distance.js";
import { weathered } from "../src/weathering.js";

vi.hoisted(()=>{vi.stubGlobal("__roomFittings",true);vi.stubGlobal("__questTour",true);});
vi.mock("../src/quest-budget.js",async importOriginal=>({
  ...await importOriginal<typeof import("../src/quest-budget.js")>(),questBudget:true,
}));

function compile(material:T.Material){
  const shader={...T.ShaderLib.lambert,uniforms:{} as Record<string,T.IUniform>};
  material.onBeforeCompile(shader as never,{getContext:()=>({})} as never);
  return shader;
}

it("uses the guard palette at distance with one existing texture slot, preserving the live region and near passes",async()=>{
  const {b,studio}=await (await import("../bake-place-scene.js")).guardScene();
  const {uniforms,fragmentShader:s}=compile(b.terrainMaterial(false));
  expect(uniforms.coatOn.value).toBe(false);
  expect(uniforms.forgeDistant.value).toBe(true);
  expect(uniforms.forgeBakeOn.value).toBe(false);
  const t=uniforms.forgeBakeIndex.value as T.DataTexture;
  expect(t.magFilter).toBe(T.LinearFilter);
  expect(t.minFilter).toBe(T.LinearFilter);
  expect(t.generateMipmaps).toBe(false);
  expect(s).toContain("textureLod(forgeBakeIndex,maskUV,0.)");
  expect(s).not.toMatch(/sampler\w*\s+forgeDistant/);
  expect(s).toContain("forgeDistant&&!coatOn&&closeUp==0.");
  expect(s).toContain("smoothstep(22.,34.,length(vViewPosition))");
  expect(s).toContain("1.-smoothstep(0.,.004,landW)");
  expect(s).toContain("vec3 sets=textureLod(forgeRegions,regionUV,0.)");
  expect(s.indexOf("vec3 sets=textureLod(forgeRegions")).toBeLessThan(s.indexOf("if(distant<1.)"));
  expect(s.indexOf("if(distant>0.)")).toBeLessThan(s.indexOf("if(forgePainted)"));
  expect(s).toContain("if(forgeRoadOn && forgeInside(p.xz,forgeRoadBox))");
  expect(s).toContain("oGround*=1.-.19*exposure");

  // Emulate linear filtering between texel centers and compare it with
  // the continuous slope rule at both positive and negative normals.
  const d=packLand(studio.paint!,()=>0);
  const {width,height,data}=t.image;
  const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
  let worst=0,squares=0,total=0;
  for(let i=0;i<d[0]-1;i++){
    const j=4+i*LAYER_FLOATS;
    for(let k=0;k<8192;k++){
      const up=2*(k+.5)/8192-1,edge=.84*(2*((k*3011)%8192)/8192-1);
      const x=(up+1)*(width-1)/2,y=(edge+1)*(height-1)/2;
      const u=Math.floor(x),v=Math.floor(y);
      const at=(a:number,b:number)=>data[(b*width+a)*4+i]/255;
      const sample=mix(mix(at(u,v),at(u+1,v),x-u),mix(at(u,v+1),at(u+1,v+1),x-u),y-v);
      const a=up+edge*d[j+11],b=Math.min(1,Math.abs(a));
      const r=Math.sqrt(1-b)*(89.9962+b*(-12.1533+b*(4.2548-1.0731*b))),deg=a<0?180-r:r;
      const h=Math.max(0,Math.min(1,Math.min(deg-d[j],d[j+1]-deg)*d[j+2]+.5));
      const error=Math.abs(sample-h*h*(3-2*h));
      worst=Math.max(error,worst);squares+=error*error;total++;
    }
  }
  expect(total).toBeGreaterThan(0);
  expect(worst).toBeLessThan(.025);
  expect(Math.sqrt(squares/total)).toBeLessThan(.003);
});

it("invalidates edited masks and returns the index slot during baking, grid, legacy or unsupported rules",()=>{
  const m=weathered(new T.MeshLambertMaterial());
  const {uniforms:u}=compile(m);
  const paint:Paint={...original,layers:[
    {material:"humus"},{material:"talus",slope:[32,90]},{material:"snow",slope:[0,52],height:[12000,384000]},
  ]};
  m.paint(paint);
  const t=u.forgeBakeIndex.value as T.DataTexture,version=t.version;
  const layers=paint.layers!;
  m.land({...paint,layers:[layers[0],{...layers[1],coverage:44,color:0x666666},layers[2]]});
  expect(t.version).toBe(version);
  m.land({...paint,layers:[layers[0],{...layers[1],slope:[28,90]},layers[2]]});
  expect(t.version).toBeGreaterThan(version);
  const page=m.bake.index.value=new T.Texture();
  for(const flag of [m.bake.on,m.bake.out]){
    flag.value=true;
    expect(u.forgeDistant.value).toBe(false);
    expect(u.forgeBakeIndex.value).toBe(page);
    flag.value=false;
    expect(u.forgeBakeIndex.value).toBe(t);
  }
  for(const rule of [{worn:50},{height:[2000,3000] as [number,number]},{slopeFade:1}]){
    m.land({...paint,layers:[layers[0],{...layers[1],...rule},layers[2]]});
    expect(u.forgeDistant.value).toBe(false);
    expect(u.forgeBakeIndex.value).toBe(page);
    m.land(paint);
    expect(u.forgeDistant.value).toBe(true);
  }
  m.land(original);
  expect(u.forgeDistant.value).toBe(false);
  const grid=weathered(new T.MeshLambertMaterial(),true);
  grid.paint(paint);
  expect(compile(grid).fragmentShader).not.toContain("forgeDistant");
  const dispose=vi.spyOn(t,"dispose");m.dispose();
  expect(dispose).toHaveBeenCalledOnce();
});

it("specializes only a counted natural stack, and restores the legacy shader on undo",()=>{
  const m=weathered(new T.MeshLambertMaterial());
  m.paint(original);
  const legacy=m.customProgramCacheKey();
  const base=compile(m).fragmentShader;
  expect(base).toContain("if(forgeLandOn)");
  const paint:Paint={...original,layers:[{material:"humus"},{material:"talus",slope:[30,90]}]};
  m.land(paint);
  const key=m.customProgramCacheKey(),version=m.version;
  expect(key).not.toBe(legacy);
  const stack=compile(m).fragmentShader;
  expect(stack.includes("if(forgeLandOn)")).toBe(false);
  expect(stack.includes("oGround=groundColor;")).toBe(false);
  expect(stack).toContain("const int layers=2;");
  expect(stack).toContain("int area=landSet;");
  expect(stack).toContain("if(forgePainted)");
  expect(stack).toContain("if(forgeRoadOn && forgeInside(p.xz,forgeRoadBox))");
  m.land({...paint,layers:[{material:"humus"},{material:"talus",slope:[15,90]}]});
  expect(m.version).toBe(version);
  m.landFast(false);
  // The reference stack keeps the selected palette and exposes all three
  // map switches. Undo below restores the exact original program.
  const reference=base.replace("const bool forgeLandOn=false;","const bool forgeLandOn=true;")
    .replace("const bool forgePainted=false;","uniform bool forgePainted;")
    .replace("const bool forgeRoadOn=false;","uniform bool forgeRoadOn;")
    .replace("const bool forgeRegionOn=false;","uniform bool forgeRegionOn;");
  const generic=compile(m).fragmentShader;
  expect(generic).toContain("const bool forgeLandOn=true;");
  for(const map of ["forgePainted","forgeRoadOn","forgeRegionOn"])expect(generic).toContain("uniform bool "+map+";");
  expect(generic).toBe(reference);
  m.landFast(true);
  expect(m.customProgramCacheKey()).toBe(key);
  m.land(original);
  expect(m.customProgramCacheKey()).toBe(legacy);
  expect(compile(m).fragmentShader).toBe(base);
});

it("keeps undersampled slope bands live, including strong breakup and overlapping fades",()=>{
  const cache=new TerrainDistance();
  const select=(slope:[number,number],slopeFade:number,breakup:number)=>{
    cache.set(packLand({...original,layers:[
      {material:"humus"},{material:"slate",slope,slopeFade,breakup},{material:"snow",slope:[0,55]},
    ]},()=>0));
    return !!cache.active;
  };
  // At up=1 and edge=-1/512 the first rule would interpolate about
  // 22% rock in place of the live 5%. A wide fade can still be sparse
  // near a horizontal surface, particularly when the noise moves it.
  expect(select([8,90],4,100)).toBe(false);
  expect(select([14,90],6,20)).toBe(false);
  expect(select([35,39],8,20)).toBe(false);
  expect(select([28,90],6,20)).toBe(true);
  expect(select([28,90],6,100)).toBe(false);
  expect(select([28,90],6,20)).toBe(true);
  cache.dispose();
});
