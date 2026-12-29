// CPU geometry census for the authored guard room, without a browser or relay.
// From the root run node --import tsx trials/speed-guard-count.mjs
import assert from "node:assert/strict";
import {reference} from "./speed-guard-reference.mjs";
import {gunzipSync} from "node:zlib";
import * as T from "three";
import {readFileSync} from "node:fs";
globalThis.__questTour=true;
globalThis.__guardCull=true;
globalThis.location=new URL("https://forge.invalid/?tour=guard");
const src=mod=>import("../sites/forge/src/"+mod+".ts");
const {Forge}=await src("forge");
const {roomFittings, faceCuts}=await src("new-kinds");
const {previewLevel}=await src("preview-levels");
const {guardDressing}=await src("guard-dressing");
const {RoomAtmosphere,evening}=await src("room-atmosphere");
const {RoomDamage}=await src("damage");
const {guardDamage}=await src("close-room");
const stub=(o={})=>new Proxy(o,{get:(t,k)=>k in t?t[k]:k==="then"?undefined:()=>undefined});
const el=()=>stub({dataset:{},style:{},querySelector:el,attachShadow:el,getContext:()=>stub({createRadialGradient:()=>stub(),createLinearGradient:()=>stub(),measureText:()=>({width:10})})});
Object.assign(globalThis,{
  window:stub(),document:stub({baseURI:location.href,body:el(),createElement:el,querySelector:()=>null}),
  Worker:class{postMessage(){} terminate(){}}, fetch:()=>{throw Error("offline");},
});
roomFittings.open=faceCuts.open=true;
const recipe=await previewLevel("bunker"),s=recipe.studio;
Object.assign(s.entities.find(e=>e.kind==="spawn"),{x:4400,z:7200});
roomFittings.open=faceCuts.open=false;
const scene=new T.Scene(), camera=new T.ArrayCamera([0,1].map(()=>new T.PerspectiveCamera(90,1680/1760,.05,500)));
const head=new T.Vector3(4.4,1.6,7.2);
const kit={scene,head,camera,editView:c=>c(),sign:()=>new T.Sprite(),note(){},sound(){},
  controls:stub({means:()=>stub(),theme:{motion:true}}),audio:stub({context:stub({state:"suspended"})})};
const f=new Forge(kit,recipe), b=f.blockout;
f.published=f.built=true;
f.camera=camera;
f.renderer={xr:{enabled:true,isPresenting:true,getCamera:()=>camera,getSession:()=>null}};
const {readPlace}=await src("place-file");
const place=b.coatings.shade.rooms.place;
place.watch(new EventTarget());
place.add(readPlace(gunzipSync(readFileSync("sites/forge/places/guard-evening.light"))));
b.placeLit=place.show("evening");
const book=place.uniforms.fgPlaceBook.value;
const uploaded=book.image.data.slice();
book.onUpdate(book);
const lamp=place.uniforms.fgPlaceLamp.value.findIndex(p=>Math.hypot(p.x-4,p.y-2.25,p.z-6)<.3);
assert.ok(lamp>=0);
const level=4*(4*16+lamp)+3;
console.log("book",book.image.width,book.image.height,book.image.data.byteLength);
const {candidateChunks,chunkField,keyOf,HillCache}=await src("voxel/field");
const {meshChunk}=await src("voxel/mc");
const {terrainLevels}=await src("voxel/distant");
const {surfaceWeights}=await src("voxel/surface");
const cache=new HillCache(),answers=[];
for(const c of candidateChunks(recipe)){
  const field=chunkField(recipe,c,cache);
  if(!field.crosses)continue;
  const m=meshChunk(field,recipe.grid.cellMm,true);
  if(!m.indices.length)continue;
  const paint=surfaceWeights(s.marks,c,m.positions,m.normals);
  if(m.relief)for(let i=0;i<m.relief.length;i+=2){
    paint[i*4+6]=m.relief[i];paint[i*4+7]=m.relief[i+1];
  }
  const levels=await terrainLevels(m,paint,undefined,false);
  const box=new T.Box3().setFromBufferAttribute(new T.BufferAttribute(m.positions,3));
  answers.push({key:keyOf(c),mesh:{...m,paint,...levels,fullCount:m.indices.length,bounds:[...box.min,...box.max]},fieldMs:0,meshMs:0});
}
console.log("chunks",answers.length);
f.draw(answers,false);
b.apply(s);b.arrive();b.refreshPlants(true);
f.objects.previewDressing=guardDressing(readFileSync("sites/forge/rifle-trial/rifle.forge-model.json","utf8"));
f.objects.apply(s.models,(_x,_z,from)=>from-.08,s.effects);
f.volumes.apply(s.zones); f.displays.apply(s.signs,true); f.displays.play(true); f.volumes.play(true);
f.fx.apply(true); f.displays.equipment(f.fx);
const light=new RoomAtmosphere(f.group,b,f.fx);
Object.assign(light.setup,evening);
f.group.visible=true;
const damage=new RoomDamage(guardDamage,b.coatings);
f.group.add(damage.group);
console.log("Damage",damage.triangles,"plants",s.plants?.length,"marks",s.marks?.length);
const {guardGround}=await src("guard-ground");
guardGround(f.group,b,f.renderer);
console.log("guard hook", [...f.meshes.values()].filter(m=>Object.hasOwn(m,"intersectsFrustum")).length);
const dt=1/72;
for(const [x,y,z,yaw,pitch] of [[4.4,1.6,7.2,275,0],[4.4,1.6,7.2,0,0],[5,1.6,6,180,-50],[6.7,1.6,6,90,0],[4.4,1.6,7.2,275,70]]){
  head.set(x,y,z);
  camera.position.copy(head);camera.rotation.set(pitch*Math.PI/180,yaw*Math.PI/180,0,"YXZ");camera.updateMatrixWorld();
  camera.cameras.forEach((eye,i)=>{
    eye.position.copy(head); eye.quaternion.copy(camera.quaternion); eye.translateX(i?.032:-.032);
    eye.updateMatrixWorld(); RoomAtmosphere.show(eye);
  });
  RoomAtmosphere.show(camera);
  for(let i=0;i<72;i++){
    f.follow(head,dt);f.updateDetail(head,dt);f.updateEffects(dt);
    b.water.update(kit,dt,f.groundOffset,false,s.sky,false);
    b.wind.update(kit,dt,b.planting,false,b.water.submerged,s.sounds);
    b.atmosphere.update(dt,true,false,b.water.submerged,b.weather.fog,b.weather.tint,!!s.climate,b.wind.vector.value);
    light.frame(head,false,42+i*dt); damage.frame(head); place.frame(b,f.fx);
    for(const {start,count} of book.updateRanges)uploaded.set(book.image.data.subarray(start,start+count),start);
    book.clearUpdateRanges();
    assert.deepEqual(uploaded,book.image.data);
  }
  scene.updateMatrixWorld();
  console.log("vis",f.group.visible,f.group.children.length,head.toArray(),book.version);
  const view=f.visibility.begin(f.group,camera);
  const rows=[];
  let ground=0,cut=0,skipped=0,damaged=0,trimmed=0;
  scene.traverseVisible(m=>{
    if(m.name.startsWith("chunk ") && Object.getPrototypeOf(m).intersectsFrustum.call(m,view)){
      ground+=2*m.geometry.drawRange.count/3;
      if(!m.intersectsFrustum(view)){cut+=2*m.geometry.drawRange.count/3;skipped+=2;}
    }
    if(!m.isMesh || !m.layers.test(camera.layers) || (m.frustumCulled&&!m.intersectsFrustum(view)))return;
    const g=m.geometry,n=m.selected>=0?m.selected:(g.instanceCount??m.count??1);
    let count=Math.min(g.drawRange.count,g.index?.count??g.attributes.position?.count??0);
    const passes=Array.isArray(m.material)?g.groups.filter(r=>m.material[r.materialIndex]?.visible).length:+m.material.visible;
    if(Array.isArray(m.material) && passes)count=g.groups.reduce((a,r)=>a+(m.material[r.materialIndex]?.visible?Math.max(0,Math.min(count,r.start+r.count)-r.start):0),0)/passes;
    if(m.name.startsWith("forge-damage")){
      damaged+=2*count/3;
      for(const eye of camera.cameras){
        m.onBeforeRender(f.renderer,scene,eye,g,m.material,null);
        trimmed+=(count-g.drawRange.count)/3;
        m.onAfterRender(f.renderer,scene,eye,g,m.material,null);
      }
    }
    if(count*n*passes)rows.push([m.name||m.parent?.name||"mesh",n,2*passes,2*passes*n*count/3,m.id]);
  });
  const category=new Map();
  for(const [key,,draws,triangles] of rows){
    const family=key.startsWith("chunk ")?"ground":key.startsWith("forge-object")?"props":key.startsWith("forge-damage")?"damage":key;
    const [d,t]=category.get(family)??[0,0];
    category.set(family,[d+draws,t+triangles]);
  }
  console.log([...category].sort((a,b)=>b[1][1]-a[1][1]).slice(0,11));
  if(!rows.length)throw Error("No draws");
  if(process.argv[2] && pitch===0 && (yaw===275 || yaw===0)){
    for(const [i,eye] of camera.cameras.entries())reference(process.argv[2],yaw+"-"+(i?"right":"left"),scene,view,eye,f.renderer,book.image.data[level],uploaded[level]);
  }
  f.visibility.end(f.group);
  const calls=rows.reduce((a,r)=>a+r[2],0),triangles=rows.reduce((a,r)=>a+r[3],0);
  console.log(JSON.stringify({yaw,pitch,draws:[calls+skipped,calls],triangles:[triangles+cut,triangles-trimmed],
    ground:[ground,ground-cut],damage:[damaged,damaged-trimmed]}));
}
