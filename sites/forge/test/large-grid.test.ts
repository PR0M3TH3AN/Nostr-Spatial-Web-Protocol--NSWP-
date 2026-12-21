import {expect,it} from "vitest";
import * as T from "three";
import {soil} from "../src/support.js";
import {Shade} from "../src/shade.js";
import {Crags} from "../src/crags.js";
import {waterGeometry} from "../src/water.js";
import {checked} from "../src/library.js";
import {Landscape,DRY} from "../src/landscape.js";
import {Roads} from "../src/roads.js";
import {newRecipe,LARGE_BOUNDS,recipeText} from "../src/voxel/recipe.js";
import {fieldReader,sculptedBasin} from "../src/voxel/field.js";
import {bedAt} from "../src/voxel/basins.js";
import {activeFocus,streamedPlan,terrainPlan,generatePatch,tilePlan} from "../src/voxel/residency.js";
import {studio,type Mark} from "../src/voxel/studio.js";

const blank=newRecipe(14,640);
it("round trips a 640 m world and still checks each saved map's edges",()=>{
  expect(blank.boundsMm).toEqual(LARGE_BOUNDS);
  const layout={...studio(),plants:[{kind:"oak",x:319000,z:-319000}]};
  const recipe=checked({...blank,studio:layout});
  expect(checked(JSON.parse(recipeText(recipe)))).toEqual(recipe);
  expect(()=>checked({...newRecipe(14,320),studio:layout})).toThrow();
  expect(()=>checked({...blank,studio:{...layout,plants:[{kind:"oak",x:320001,z:0}]}})).toThrow();
});

it("balances all 6400 columns and refreshes both sides of an outer tile crossing",()=>{
  const focus=activeFocus({x:0,z:0},{x:-192,z:256,radius:8});
  const patches=terrainPlan(blank,[focus]);
  expect(patches.some(p=>p.span===128)).toBe(true);
  expect(patches.length).toBeLessThan(300);
  const cells=new Map<number,number>();
  for(const p of patches)for(let x=p.x;x<p.x+p.span;x+=8)for(let z=p.z;z<p.z+p.span;z+=8){
    const k=1024*x+z;
    if(cells.has(k))throw Error("Overlapping columns");
    cells.set(k,p.span);
  }
  expect(cells.size).toBe(6400);
  for(const [k,n] of cells)for(const i of [k+8192,k+8]){
    const m=cells.get(i)??n;
    if(n>2*m||m>2*n)throw Error("Unbalanced patches");
  }
  const {tiles}=streamedPlan(blank,focus,undefined,[],true);
  const {keys}=streamedPlan(blank,focus,tiles,["-25,0,31","-24,0,32"],false);
  expect(new Set(keys.map(k=>tiles.get(k)!.x))).toEqual(new Set([-200,-192]));
  expect(keys.every(k=>tiles.get(k)!.span===8)).toBe(true);
});

it("keeps distant ponds sparse and sculpts a continuous river across four corners",()=>{
  const marks:Mark[]=[
    {kind:"river",natural:true,after:0,radius:1750,depth:700,points:[[250000,250000,4900],[262000,262000,4100]]},
    {kind:"pond",natural:true,radius:1250,depth:700,points:[[-313000,-313000,4000]]},
    {kind:"rock",radius:1700,points:[[256000,256000,0]]},
  ];
  const recipe=checked({...blank,terrain:{heightMm:0},studio:{...studio(),marks},
    edits:[{id:1,op:"add",radiusMm:1200,pointsMm:[[256000,3800,256000]]}]});
  const bed=sculptedBasin(recipe)!;
  expect(bed.pages?.size).toBe(5);
  const reader=fieldReader(recipe);
  expect(reader.top(-313000,-313000)).toBe(3300);
  expect(reader.top(0,0)).toBe(4000);
  expect(reader.top(256000,256000)).toBeGreaterThan(3800);
  for(let d=-250;d<=250;d+=125){
    const x=256000+d;
    const y=bedAt(bed.cut,x,x);
    for(const k of [357,358,377,378])expect(bedAt(bed.pages!.get(k)!.cut,x,x)).toBe(y);
  }
  const plan=new Landscape(2560);
  plan.compile(recipe.studio!,[],()=>true);
  expect(plan.pages.water).toBe(5);
  expect(plan.pages.maskBytes).toBeLessThan(1_000_000);
  expect(plan.level(0,0)).toBe(DRY);
  expect(plan.level(256000,256000)).toBeGreaterThan(4400);
  const a=4*(18+18*plan.atlasWidth);
  expect(plan.atlas[a]+plan.atlas[a+1]).toBeGreaterThan(0);
  expect(plan.atlas[a+2]+plan.atlas[a+3]).toBeGreaterThan(0);
});

it("preserves 25 cm lane shading across road page boundaries without a dense mask",()=>{
  const road:Mark={kind:"road",radius:2100,road:{surface:"dirt",line:"Dashed",walk:1000},
    points:[[-25000,-3000,4000],[0,0,4000],[38000,5000,4000]]};
  const wide=new Roads(160000), large=new Roads(320000);
  wide.update([road]);
  large.update([{...road,points:road.points.map(([x,z,y])=>[x+256000,z-256000,y])}]);
  expect(large.data!.length).toBeLessThan(1_000_000);
  for(let x=-26000;x<40000;x+=250)for(let z=-8000;z<10000;z+=250){
    if(wide.verge(x,z)!==large.verge(x+256000,z-256000))throw Error("Road seam at "+[x,z]);
  }
  expect(large.has(256000,-256000)).toBe(true);
  large.update([]);
  expect(large.has(256000,-256000)).toBe(false);
});

it("shares uniform ocean data, then isolates the edited page and its halo",()=>{
  const plan=new Landscape(2560);
  const s={...studio(),sea:2900};
  plan.compile(s,[],()=>true);
  expect(plan.channels.size).toBe(400);
  expect(plan.channels.get(399)!.levels).toBe(plan.channels.get(0)!.levels);
  expect(plan.pages.maskBytes).toBeLessThan(160000);
  const ocean=waterGeometry(plan);
  expect(ocean.index!.count).toBe(6);
  ocean.dispose();
  plan.compile({...s,marks:[{kind:"drain",radius:1100,points:[[256000,256000,2900]]}]},[],()=>true);
  expect(plan.level(256000,256000)).toBe(DRY);
  expect(plan.level(-256000,-256000)).toBe(2900);
  expect(plan.channels.get(378)!.levels).not.toBe(plan.channels.get(0)!.levels);
  const coast=waterGeometry(plan);
  expect(coast.index!.count).toBeLessThan(12000);
  coast.dispose();
  const swell=waterGeometry(plan,true);
  expect(swell.index!.count/3).toBeLessThan(64000);
  expect(swell.attributes.position.count).toBeLessThan(55000);
  swell.dispose();
  plan.compile({...s,sea:3000},[],()=>true);
  expect(plan.level(256000,256000)).toBe(3000);
  expect(plan.level(-256000,-256000)).toBe(3000);
  expect(plan.pages.maskBytes).toBeLessThan(160000);
});

it("supports shelter, brush and planting probes through the last millimetre at every LOD",()=>{
  const flat=checked({...blank,terrain:{heightMm:0}});
  const tiles=tilePlan(flat,[{x:316,z:316}]);
  const meshes=new Map<string,T.Mesh>();
  const preview=new Map<string,T.Mesh|null>();
  for(const [k,tile] of tiles){
    if(!((tile.x===-320&&tile.z===-320)||(tile.x+tile.span===320&&tile.z+tile.span===320)))continue;
    const [m]=generatePatch(flat,tile);
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.BufferAttribute(m.positions,3));
    g.setIndex(new T.BufferAttribute(m.indices,1));
    meshes.set(k,new T.Mesh(g));
  }
  expect(meshes.size).toBe(2);
  for(const edge of [-1,1]){
    expect(soil(meshes,preview,edge*319900,edge*319900,Infinity,tiles)).toBe(4000);
    expect(soil(meshes,preview,edge*320000,edge*320000,Infinity,tiles)).toBe(4000);
    expect(soil(meshes,preview,edge*320001,edge*320000,Infinity,tiles)).toBeNaN();
    expect(soil(meshes,preview,edge*319900,edge*319900,3500,tiles)).toBeNaN();
  }
  for(const key of meshes.keys())preview.set(key,null);
  expect(soil(meshes,preview,319900,319900,Infinity,tiles)).toBeNaN();
});

it("retains canopy shade at an outer page corner and rebinds the small map on return",()=>{
  const shade=new Shade(),shader={uniforms:{},vertexShader:"",fragmentShader:""} as T.WebGLProgramParametersWithUniforms;
  shade.bind(shader);
  const field=shader.uniforms.roomField;
  shade.clear(640);
  shade.canopy(240,240,1.5);
  shade.finish();
  expect(field.value.image.width).toBe(512);
  expect(field.value.image.data[4*(448*512+448)+3]).toBeGreaterThan(0);
  shade.clear(64);
  expect(field.value.image.width).toBe(256);
  expect(field.value.image.data.some(Boolean)).toBe(false);
});

it("keeps rock LOD independent between valleys 512 m apart",()=>{
  const group=new T.Group(),crags=new Crags(group);
  const river=(x:number,z:number):Mark=>({kind:"river",radius:1450,falls:{rocks:100},
    points:[[x,z,7100],[x,z+2200,3000]]});
  const plan=new Landscape(2560);
  crags.rebuild([river(8000,262000),river(24000,-250000)],plan,()=>3000);
  const g=(group.children[0] as T.Mesh).geometry;
  const full=g.drawRange.count;
  crags.viewer(new T.Vector3(8,3,262));
  const mixed=g.drawRange.count;
  expect(mixed).toBeLessThan(full);
  crags.viewer(new T.Vector3(12,3,0));
  expect(g.drawRange.count).toBeLessThan(mixed);
});

it("shades clipped mountain shelters and valley floors without clamping or shading the cut corner",()=>{
  const shade=new Shade(),shader={uniforms:{},vertexShader:"",fragmentShader:""} as T.WebGLProgramParametersWithUniforms;
  shade.bind(shader);
  const field=shader.uniforms.roomField;
  for(const y of [104000,-96000]){
    shade.clear(640,undefined,true);
    shade.canopy(4,4,2);
    shade.cover(new T.Box3(new T.Vector3(0,0,0),new T.Vector3(8,3,8)),new T.Matrix4(),
      {x:0,z:0,w:8000,d:8000,y,h:3000},[[0,4000],[4000,0],[8000,0],[8000,8000],[0,8000]]);
    shade.finish();
    expect(field.value.type).toBe(T.HalfFloatType);
    const px=(i:number,c:number)=>T.DataUtils.fromHalfFloat(field.value.image.data[4*(256+i)*513+c]);
    expect(px(0,2)).toBe(0);
    expect([px(3,0),px(3,1),px(3,2)]).toEqual([y/1000,y/1000+3,1]);
    expect(px(3,3)).toBeGreaterThan(0);
  }
  shade.clear(640);
  expect(field.value.type).toBe(T.UnsignedByteType);
  expect(field.value.image.data.some(Boolean)).toBe(false);
});
