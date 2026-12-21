import { expect, it } from "vitest";
import { ElevationDraft, segments, sketchGrid } from "../src/elevation-draft.js";
import { checked, fileOf, fromFile, thumbnail } from "../src/library.js";
import { generateLandscape } from "../src/landscape-generation.js";
import { identityCurve } from "../src/voxel/elevation-curve.js";
import { hillsHeight } from "../src/voxel/field.js";
import { stateRoot } from "../src/voxel/recipe.js";

const options={erosion:60,rivers:false,vegetation:false};
const curve={...identityCurve(),scale:145,terraces:8};

it("matches the same seed edited after creation, including erosion and sea",async()=>{
  const original=generateLandscape(13,640,"islands",100,60,options);
  const draft=new ElevationDraft(original);
  const root=await stateRoot(original);
  draft.curve=curve;
  draft.sea=2350;
  expect(checked(draft.recipe())).toEqual(generateLandscape(13,640,"islands",100,60,{...options,curve,sea:2350}));
  draft.sea=undefined;
  expect(checked(draft.recipe())).toEqual(generateLandscape(13,640,"islands",100,60,{...options,curve,sea:null}));
  expect(draft.recipe().studio?.ocean).toBeUndefined();
  draft.sea=4000;
  draft.curve=identityCurve();
  expect(await stateRoot(draft.recipe())).toBe(root);
  expect(await stateRoot(original)).toBe(root);
});

it("covers a fast drag, keeps separate strokes apart and reopens editable layers",async()=>{
  const original=generateLandscape(19,320,"fold");
  const draft=new ElevationDraft(original);
  draft.add();
  draft.curve=curve;
  expect(checked(draft.recipe())).toEqual(original);
  draft.dab(-80000,0);
  draft.dab(80000,0);
  draft.join=false;
  draft.dab(80000,100000);
  const recipe=checked(draft.recipe());
  const grid=sketchGrid({recipe,selected:0}),n=segments+1,center=(n*n-1)/2;
  expect(grid.length).toBe(n*n*2);
  expect(grid[center]).toBeCloseTo(hillsHeight(recipe,0,0)/1000,4);
  expect(grid[n*n+center]).toBe(1);
  expect(grid[n*n+center+32+20*n]).toBe(0);
  expect(sketchGrid({recipe,selected:-1})).toHaveLength(n*n);
  const info={world:"2".repeat(24),name:"New relief",root:await stateRoot(recipe),parent:null,
    count:0,date:1,seed:recipe.seed,thumb:thumbnail([],recipe)};
  const restored=(await fromFile(fileOf({info,recipe}))).recipe;
  const edit=new ElevationDraft(restored);
  edit.selected=0;
  expect(edit.curve).toEqual(curve);
  edit.dab(0,90000);
  edit.curve=identityCurve();
  edit.remove();
  expect(checked(edit.recipe())).toEqual(original);
  expect(await stateRoot(restored)).toBe(info.root);
});

it("hits the same surface as full triangle picking on a tilted, miniature world",async()=>{
  const T=await import("three");
  const { GridPicker }=await import("../src/elevation-preview.js");
  const picker=new GridPicker();
  const group=new T.Group();
  group.rotation.set(.38,-.75,.1);
  group.scale.setScalar(.004);
  group.position.set(1,1,-1);
  const g=new T.PlaneGeometry(640,640,32,32).rotateX(-Math.PI/2);
  const mesh=new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide}));
  const p=g.attributes.position;
  for(let k=0;k<p.count;k++)p.setY(k,42*Math.cos(k*.421)+9*Math.sin(k*.933));
  group.add(mesh);
  group.updateMatrixWorld();
  const cast=new T.Raycaster();
  for(let i=0;i<90;i++){
    const origin=group.localToWorld(new T.Vector3(475*Math.cos(i),i%2?320:15,340*Math.sin(i)));
    const target=group.localToWorld(new T.Vector3(360*Math.sin(i*1.1),0,353*Math.cos(i*.7)));
    const dir=target.sub(origin).normalize();
    cast.set(origin,dir);
    const real=cast.intersectObject(mesh,false)[0];
    const result=picker.hit(mesh,origin,dir);
    if(real)expect(result!.distanceTo(group.worldToLocal(real.point))).toBeLessThan(.0001);
    else expect(result).toBeNull();
  }
  group.rotation.set(0,0,0);
  group.position.setScalar(0);
  group.scale.setScalar(1);
  expect(picker.hit(mesh,new T.Vector3(0,100,0),new T.Vector3(0,-1,0))!.y).toBeCloseTo(p.getY(544));
  expect(picker.hit(mesh,new T.Vector3(330,100,0),new T.Vector3(0,-1,0))).toBeNull();
  g.dispose();
  mesh.material.dispose();
});
