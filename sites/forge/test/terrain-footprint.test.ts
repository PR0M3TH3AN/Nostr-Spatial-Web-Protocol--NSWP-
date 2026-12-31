import {expect,it,vi} from "vitest";
import * as T from "three";
import {Roads} from "../src/roads.js";
import {GroundRegions} from "../src/region-paint.js";
import {Landscape,waterCode} from "../src/landscape.js";
import {studio,type Mark} from "../src/voxel/studio.js";
import {original} from "../src/catalog.js";
import {weathered} from "../src/weathering.js";

vi.mock("../src/quest-budget.js",async original=>({
  ...await original<typeof import("../src/quest-budget.js")>(),questBudget:true,reducedTerrain:true,
}));

const road:Mark={kind:"road",radius:2100,road:{surface:"dirt",line:"Dashed",walk:1000},
  points:[[-7000,-4000,0],[-500,1000,0],[1000,-1000,0],[7000,3000,0]]};
const area:Mark={kind:"region",radius:1350,set:3,points:road.points};

it.each([32000,160000,320000])("bounds every filtered texel across road and region seams at half extent %i",half=>{
  const roads=new Roads(half),regions=new GroundRegions(half);
  roads.update([road]);regions.update([area]);
  for(const map of [roads,regions]){
    const [x,z,u,v]=map.footprint!,step=half*2/map.side/1000;
    const shift=map===regions ? .8 : 0;
    const width=map===roads?roads.atlasWidth:map.side;
    const bytes=map.data!;
    let hits=0;
    for(let j=0;j<map.side;j++)for(let i=0;i<map.side;i++){
      let at=4*(i+width*j);
      if(map===roads&&half===320000){
        const slot=4*(Math.floor(i/128)+width*Math.floor(j/128));
        at=4*(bytes[slot]*130+i%128+1+width*(bytes[slot+1]*130+j%128+21));
      }
      if(!bytes[at+(map===roads?1:2)])continue;
      hits++;
      const cx=(i+.5)*step-half/1000,cz=(j+.5)*step-half/1000;
      if(cx-step-shift<x||cx+step+shift>u||cz-step-shift<z||cz+step+shift>v)
        throw Error("Excluded painted footprint at "+[cx,cz]);
    }
    expect(hits).toBeGreaterThan(0);
    expect(u-x).toBeLessThan(30);
    map.update([]);
    expect(map.footprint).toBeUndefined();
  }
});

it("tracks the highest covered water texel on recut, rebuild and worker transfer",()=>{
  const l=new Landscape(1280);
  const scene={...studio(),marks:[{kind:"pond" as const,radius:2200,points:[[0,0,2500]] as Mark["points"]}]};
  l.compile(scene,[],()=>true);
  expect(l.maxWaterCode).toBe(waterCode(2500));
  scene.marks[0]!.points[0]![2]=4500;
  l.refreshChannels(scene)?.();
  expect(l.maxWaterCode).toBe(waterCode(4500));
  scene.marks[0]!.points[0]![2]=500;
  l.compile(scene,[],()=>true);
  expect(l.maxWaterCode).toBe(waterCode(500));
  const copy=Landscape.restore(structuredClone(l,{transfer:l.transferCover()}));
  expect(copy.maxWaterCode).toBe(waterCode(500));
});

it("preserves the texture gradients and opens stale map bounds until the next binding",()=>{
  const m=weathered(new T.MeshLambertMaterial()),t=new T.DataTexture();
  m.paint({...original,layers:[{material:"humus"}]});
  m.roads(t,[0,0,1,1]);m.regions(t,320,[1,1,2,2]);m.layers(t,57);
  const shader={...T.ShaderLib.lambert,uniforms:{} as Record<string,T.IUniform>};
  m.onBeforeCompile(shader as never,{getContext:()=>({})} as never);
  const {forgeRoadBox,forgeRegionBox,forgeDryAbove}=shader.uniforms,s=shader.fragmentShader;
  expect(forgeRoadBox.value).toEqual([0,0,1,1]);
  expect(forgeRegionBox.value).toEqual([1,1,2,2]);
  expect(forgeDryAbove.value).toBeCloseTo(.325);
  expect(s).toContain("!paged||forgeTurns!=0.||p.y<=forgeDryAbove");
  expect(s).toContain("textureLod(forgeRegions,regionUV,0.)");
  expect(s).toContain("textureLod(forgeRoads,roadUV,0.)");
  expect(s.indexOf("vec2 roadDx=dFdx")).toBeLessThan(s.indexOf("if(forgeRoadOn && forgeInside"));
  const key=m.customProgramCacheKey();
  t.needsUpdate=true;
  expect(forgeRoadBox.value[0]).toBeLessThan(-320);
  expect(forgeRegionBox.value[2]).toBeGreaterThan(320);
  expect(forgeDryAbove.value).toBeGreaterThan(384);
  m.roads(t,[10,0,20,1]);m.layers(t,64);
  expect(forgeRoadBox.value).toEqual([10,0,20,1]);
  expect(forgeDryAbove.value).toBeCloseTo(1.2);
  expect(m.customProgramCacheKey()).toBe(key);
  m.dispose();t.dispose();
});
