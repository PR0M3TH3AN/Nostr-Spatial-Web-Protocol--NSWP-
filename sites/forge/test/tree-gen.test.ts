import { createHash } from "node:crypto";
import { expect,it } from "vitest";
import { Group } from "three";
import { buildPlant, maxTriangles } from "../src/tree-worker.js";
import { models, variants, woodDesigns, woods } from "../src/tree-design.js";
import { mixWeights } from "../src/tree-tools.js";
import { growth } from "../src/growth.js";
import { original } from "../src/catalog.js";
import { Wind } from "../src/wind.js";
import { Landscape } from "../src/landscape.js";
import { normalize } from "../src/voxel/recipe.js";
import { studio, type Mark, type Plant } from "../src/voxel/studio.js";
import { prepareRoots } from "../src/prepared-roots.js";
import { Planting,treeBudget } from "../src/planting.js";
import { species } from "../src/flora.js";

it("preserves packed rows, model IDs and the tree and ground-cover boundary",()=>{
  expect(species.slice(11)).toHaveLength(52);
  expect(species[11]).toBe("treeA");
  expect(species[37]).toBe("plantA");
  for(const [model,[,kind]] of models.entries()){
    const slot=kind==="tree"?"treeA":"plantA";
    expect(()=>growth({model,variant:variants(model).length-1},slot)).not.toThrow();
    expect(()=>growth({model,variant:variants(model).length},slot)).toThrow();
  }
  expect(growth({rule:1},"treeA")).toEqual({});
  expect(()=>growth({rule:2},"treeA")).toThrow();
  expect(models.length).toBeGreaterThanOrEqual(2058);
  expect(models[0][0]).toBe("English Oak");
  expect(models[101][0]).toBe("Blue Blossom");
  expect(variants(0)).toContain("winter");
  for(const f of [{model:101},{model:-1},{model:models.length},{variant:14},{yaw:360},{limbs:21},{fixed:2},{style:3}])
    expect(()=>growth(f,"treeA")).toThrow();
  expect(()=>growth({model:0},"plantB")).toThrow();
  expect(()=>growth({model:3},"oak")).toThrow();
  expect(()=>growth({model:113,variant:13},"plantB")).toThrow();
});
it("saves a mixed wood as one stroke, reopens it and lets one tree leave and rejoin",()=>{
  const plants=mixWeights([["treeA",1],["treeB",2],["plantA",1],["grass",0]]);
  expect(plants).toEqual([["treeA",34],["treeB",66],["plantA",100]]);
  const m:Mark={kind:"forest",radius:15000,points:[[0,0,0]],sow:{v:1,seed:907,plants}};
  const r=normalize({seed:3,studio:{...studio(),marks:[m],paint:{...original,garden:{treeA:{model:0},treeB:{model:3},plantA:{model:121}}}}} as never);
  expect(r.format).toBe(25);
  expect(r.studio!.plants).toBeUndefined();
  const s=normalize(JSON.parse(JSON.stringify(r))).studio!;
  const scatter=(manual:Plant[]=[])=>new Landscape().compile({...s,plants:manual},manual,()=>true);
  const wood=scatter();
  expect(new Set(wood.map(p=>p.kind)).size).toBe(3);
  const tree=wood.find(p=>p.kind==="treeA")!;
  const unique={...tree,form:{model:1,seed:812,fixed:1,yaw:41},detached:true as const};
  const changed=scatter([unique]);
  expect(changed.filter(p=>p.x===tree.x&&p.z===tree.z)).toEqual([unique]);
  expect(scatter()).toEqual(wood);
  expect(normalize({seed:3,studio:{...studio(),marks:[m]}} as never).format).toBe(25);
  expect(normalize({seed:3,studio:{...studio(),plants:[tree]}} as never).format).toBe(25);
});
it("holds one generated oak for 1000 instances and reuses it through near, far, return and a forced low setting",()=>{
  const plants:Plant[]=Array.from({length:1000},(_,i)=>({kind:"treeA",x:1000*(i%40),z:1000*Math.floor(i/40)}));
  const paint={...original,garden:{treeA:{model:0,seed:73,lean:8,fixed:1}}};
  const roots=prepareRoots(plants,undefined,()=>true,paint);
  expect(roots.designs).toHaveLength(1);
  const {key,form}=roots.designs[0];
  const result=buildPlant({key,form,kind:"treeA"});
  const mesh=result.shape.index.length/3;
  expect(mesh).toBeGreaterThan(100);
  expect(mesh).toBeLessThanOrEqual(maxTriangles(false));
  const p=new Planting(new Group(),new Wind());
  p.apply(plants,undefined,paint,()=>true);
  p.generated.add(key,result);
  const show=(z:number)=>{
    p.viewer(0,z,false,1.6);
    const batches=[...p.batches.values()].filter(m=>m.visible);
    // One that blends into the next level is there twice, once with each sign.
    expect(batches.reduce((n,m)=>{
      const edge=m.geometry.getAttribute("forgeLevel");
      for(let i=0;i<m.count;i++)if(edge.getX(i)>=0)n++;
      return n;
    },0)).toBe(1000);
    const card=batches.find(m=>!m.userData.detail)!;
    expect(card.geometry.drawRange.count).toBe(6);
    const near=batches.find(m=>m.userData.detail===2);
    expect((near?.count??0)*mesh).toBeLessThanOrEqual(treeBudget);
    return near;
  };
  const first=show(-2);
  expect(first).toBeDefined();
  expect(show(-300)).toBeUndefined();
  expect(show(-2)).toBe(first);
  p.lowPoly=true;
  expect(show(-2)).toBeUndefined();
  p.apply([],undefined,original,()=>true);
  expect(p.generated.ready.size).toBe(0);
  expect(p.batches.size).toBe(0);
},20000);
it("retains thin bamboo, flowering plants and a changed tree in the far atlas",()=>{
  for(const [model,kind] of [[432,"plantA"],[121,"plantB"],[3,"treeA"]] as const){
    const {shape,card}=buildPlant({key:"sample",kind,form:{model,seed:41,hue:27,height:90}});
    expect(card.data.some((a,i)=>i%4===3&&a>102)).toBe(true);
    expect(shape.index.length/3).toBeLessThanOrEqual(maxTriangles(kind!=="treeA"));
    expect(Math.max(...shape.position.filter((_,i)=>i%3===1))).toBeCloseTo(kind==="treeA"?9:.9);
  }
},20000);

it("offers woodland mixes without rewriting the artist's existing designs",()=>{
  const garden={treeA:{model:0,lean:23},treeB:{model:3,girth:70}};
  for(const name of Object.keys(woods) as (keyof typeof woods)[]){
    const {next,mix}=woodDesigns(name,garden);
    expect(next).toMatchObject(garden);
    expect(woodDesigns(name,next)).toEqual({next,mix});
    // The spruce ("pine") needs no design in the garden.
    for(const [k] of mix)if(k!=="pine")expect(()=>growth(next[k as keyof typeof next]!,k)).not.toThrow();
    expect(mix.some(([k])=>k==="pine"),name).toBe(name==="Mountain pines");
  }
  expect(Object.keys(garden)).toHaveLength(2);
});
it("keeps rule 1 shape fingerprints across upstream refreshes, including a hand-directed limb",()=>{
  const cases:[number,string][]=[
    [-1,"211c780ca45b2f7b"],
    [0,"00582c37099cd900"],
    [101,"8fdbed0fda727849"],
    [113,"5b7fbbfa1dffa815"],
    [121,"2962b0e37d42d7ae"],
    [360,"3ec99837f012e9c4"],
    [392,"f36b792ab6669b13"],
    [408,"ece1cce6bffbc78c"],
    [420,"982ea4c0ae05bd3b"],
    [432,"feaada1d391d5186"],
    [440,"042de5cc2059435e"],
    [456,"0cb2e7e95b56aeea"],
    [462,"81f0e5c9440043c1"],
    [466,"f3f6f59c079dc95b"],
    [478,"363a3e27dbf9226c"],
    [490,"6359e6650f57fb20"],
    [496,"8d7bb8bb4938f28f"],
    [499,"994e69408092de42"],
    [503,"7f24517884fc9507"],
    [511,"1e44aaf6f08306d3"],
    [525,"c613d54a2a60ffcc"],
    [541,"0fc7f7e17dff3f5d"],
    [552,"a15c4f8cae46ba14"],
    [553,"b010965b9159755c"],

  ];
  for(const [i,expected] of cases){
    const model=Math.max(0,i),kind=models[model][1]==="tree"?"treeA":"plantA";
    const form=i<0?{model,aspan:48,arise:30,barkType:5,leafForm:7,organ:2}:{model};
    const {shape,card}=buildPlant({key:"check",kind,form,compact:true});
    expect(shape.index.length/3).toBeLessThanOrEqual(maxTriangles(kind==="plantA",true));
    expect(card.data.some((a,j)=>j%4===3&&a>102)).toBe(true);
    const digest=createHash("sha256").update(shape.position).update(shape.index).digest("hex").slice(0,16);
    expect(digest,models[model][0]).toBe(expected);
  }
},60000);
