// node --import tsx sites/forge/wayfarer-cost.mjs
// Two 90 degree views with a 64 mm separation. Count the static colour
// draws for both eyes, using the shared list like WebGLRenderer. See
// trials/forge-preview.mjs headset lantern for the whole renderer.
import * as T from "three";
import {Blockout,groundMaterial} from "./src/blockout.ts";
import {Visibility} from "./src/visibility.ts";
import {PlacedModels} from "./src/studio-instances.ts";
import {terrainMesh} from "./src/terrain-batches.ts";
import {terrainDetail} from "./src/detail.ts";
import {meshChunk} from "./src/voxel/mc.ts";
import {terrainLevels} from "./src/voxel/distant.ts";
import {surfaceWeights} from "./src/voxel/surface.ts";
import {lampCount} from "./src/voxel/placed.ts";
import {fieldReader,chunkField,candidateChunks,keyOf} from "./src/voxel/field.ts";
import {previewLevel} from "./src/preview-levels.ts";
import {stops} from "./src/preview-speed.ts";
import {roomFittings,faceCuts} from "./src/new-kinds.ts";
import {wayfarer} from "./wayfarer.mjs";
import {innViews} from "../../trials/forge-inn-views.mjs";

async function count(recipe,views){
  const scene=new T.Scene(),group=new T.Group(),visibility=new Visibility();
  scene.add(group);
  const b=new Blockout(scene,group,groundMaterial()),s=recipe.studio;
  const field=fieldReader(recipe);
  b.soil=b.terrain=field.top;
  b.apply(s);
  b.refreshPlants(true);
  const terrain=[];
  for(const key of candidateChunks(recipe)){
    const chunk=chunkField(recipe,key);
    if(!chunk.crosses)continue;
    const shape=meshChunk(chunk,recipe.grid.cellMm,true);
    if(!shape.indices.length)continue;
    const paint=surfaceWeights(s.marks,key,shape.positions,shape.normals);
    const levels=await terrainLevels(shape,paint,undefined,false);
    const mesh=terrainMesh(keyOf(key),{...shape,paint,...levels,fullCount:shape.indices.length},recipe.grid,b.terrainMaterial(false));
    terrain.push(mesh);
    group.add(mesh);
  }
  const models=new PlacedModels(group);
  const f=Object.assign(Object.create(Forge.prototype),{blockout:b,reader:()=>field,tops:new WeakMap(),
    fx:{platform:(_x,_z,_limit,y)=>y}});
  models.apply(s.models,(x,z,from)=>f.groundBelow(recipe,x,z,from)??f.groundBelow(recipe,x,z,recipe.boundsMm[4]/1000,from));
  const eye=new T.Vector3(),camera=new T.ArrayCamera([-1,1].map(side=>{
    const lens=new T.PerspectiveCamera(90,1,.05,100);
    lens.position.x=side*.032;
    return lens;
  }));
  camera.add(...camera.cameras);
  return views.map(({name,x,y,z,yaw})=>{
    eye.set(x,y+1.6,z);
    camera.position.copy(eye);
    camera.rotation.y=yaw*Math.PI/180;
    camera.updateMatrixWorld();
    b.arrive();
    b.viewer(eye);
    models.viewer(eye);
    b.planting.viewer(x,z,false,eye.y,eye,1/72,camera);
    b.water.coast.viewer(eye);
    for(const mesh of terrain)terrainDetail(mesh.geometry,eye);
    group.updateMatrixWorld(true);
    const frustum=visibility.begin(group,camera);
    let draws=0,triangles=0,buildCalls=0,buildTris=0;
    group.traverseVisible(m=>{
      if(!m.isMesh||!m.layers.test(camera.layers))return;
      const studio=m.name.startsWith("forge-object-")||m.name==="studio-contact";
      const building=studio||m===b.boxes||m===b.near.mesh||m===b.details.mesh||m===b.sketches.mesh||b.roofs.meshes.includes(m);
      if(m.frustumCulled&&!m.intersectsFrustum(frustum))return;
      const n=m.isInstancedMesh?m.count:1;
      if(!n)return;
      const g=m.geometry, end=Math.min(g.index?.count??g.attributes.position.count,g.drawRange.start+g.drawRange.count);
      function draw(mat,start=0,length=Infinity){
        if(!mat?.visible)return;
        const elements=Math.min(start+length,end)-Math.max(start,g.drawRange.start);
        if(elements<=0)return;
        const passes=mat.transparent&&mat.side===T.DoubleSide&&!mat.forceSinglePass?4:2;
        draws+=passes;
        triangles+=passes*n*elements/3;
        if(building){buildCalls+=passes;buildTris+=passes*n*elements/3;}
      }
      if(Array.isArray(m.material))for(const part of g.groups)draw(m.material[part.materialIndex],part.start,part.count);
      else draw(m.material);
    });
    visibility.end(group);
    return {name,draws,triangles,buildCalls,buildTris,lamps:b.roomLamps.filter(l=>l.visible&&l.intensity>0).length,
      authored:lampCount(s)};
  });
}
roomFittings.open=faceCuts.open=true;
const inn=await wayfarer();
const {Forge}=await import("./src/forge.ts");
console.table([...await count(inn,innViews),...await count(await previewLevel("bunker"),stops.filter(p=>p.level==="bunker"))]);
