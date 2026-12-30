import * as T from "three";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import { MeshJobs } from "./jobs.js";
import { terrainMesh } from "./terrain-batches.js";
import { TerrainMesh } from "./visibility.js";
import { candidateChunks, keyOf, adjustedStudio } from "./voxel/field.js";
import { tilePlan } from "./voxel/residency.js";
import { toPlan } from "./voxel/frame.js";
import type { Recipe } from "./voxel/recipe.js";
import { isSpecies } from "./flora.js";
import { original } from "./catalog.js";
import { layerPanel } from "./layer-panel.js";
import { drawingRecipe } from "./layers-drawing.js";
import type { LayerView, Place, LayerName } from "./layers-ground.js";

// Temporary drawing under the same table transform. The editor keeps the
// original meshes, history and canonical recipe throughout the comparison.
function drawing(f:Forge,source:Recipe) {
  const b=f.blockout, table=f.group;
  const models=new WeakMap<LayerView,T.Group>();
  let pool:MeshJobs|undefined, idle:ReturnType<typeof setTimeout>|undefined;
  let shown:T.Group|undefined, installed:LayerView|undefined, moved=false, recut=false;
  let ring:T.LineSegments|undefined, timer:ReturnType<typeof setTimeout>|undefined;
  const terrain=new Map<T.Object3D,boolean>();
  const masks=new Map<T.Object3D,number>();
  const position=table.position.clone(),rotation=table.quaternion.clone(),scale=table.scale.clone();
  let looking=false, zonesMoved=false;
  let watchChild:((event:{child:T.Object3D})=>void)|undefined;
  function warm(){
    clearTimeout(idle);
    if(pool?.failed)pool=undefined;
    idle=setTimeout(stop,20000);
    return pool??=new MeshJobs(2,()=>true);
  }
  const stop=()=>{clearTimeout(idle);pool?.dispose();pool=undefined;};
  async function model(r:Recipe) {
    const jobs=warm();
    clearTimeout(idle);
    const tiles=r.boundsMm[3]>32000 ? tilePlan(r,[{x:0,z:0,far:true}]) : undefined;
    const keys=tiles?[...tiles.keys()]:candidateChunks(r).map(keyOf);
    const answers=await jobs.run(r,keys,false,undefined,undefined,true,tiles).finally(()=>{
      if(jobs===pool)idle=setTimeout(stop,8000);
    });
    const group=new T.Group();
    group.name="Ground comparison";
    for(const {key,mesh} of answers)if(mesh)
      group.add(terrainMesh(key,mesh,r.grid,b.terrainMaterial(mesh.worn)));
    return group;
  }
  function remove(group?:T.Group){
    if(!group)return;
    group.removeFromParent();
    for(const node of group.children)if(node instanceof T.Mesh)node.geometry.dispose();
  }
  function resetEyes(){
    if(watchChild)table.removeEventListener("childadded",watchChild);
    watchChild=undefined;
    for(const [node,visible] of terrain)node.visible=visible;
    terrain.clear();
    for(const [node,mask] of masks)node.layers.mask=mask;
    masks.clear();
  }
  function hide(node:T.Object3D){
    // Terrain batches test .visible before combining several chunks.
    if(node instanceof TerrainMesh){
      if(!terrain.has(node))terrain.set(node,node.visible);
      node.visible=false;
    }
    if(!masks.has(node))masks.set(node,node.layers.mask);
    node.layers.mask=0;
  }
  function clearMark(){
    clearTimeout(timer);
    if(!ring)return;
    ring.removeFromParent();
    ring.geometry.dispose();
    (ring.material as T.Material).dispose();
    ring=undefined;
  }
  function mark(world:Recipe,point?:Place){
    clearMark();
    const lines:number[]=[];
    function circle(x:number,z:number,y:number,r:number) {
      if(lines.length>24000)return;
      for(let i=0;i<24;i++){
        const a=i*Math.PI/12,c=(i+1)*Math.PI/12;
        lines.push((x+r*Math.cos(a))/1000,y/1000,(z+r*Math.sin(a))/1000,
          (x+r*Math.cos(c))/1000,y/1000,(z+r*Math.sin(c))/1000);
      }
    }
    if(point)circle(point.x,point.z,point.y??4000,1500);
    else {
      for(const z of world.studio?.zones??[])circle(z.x,z.z,z.y+z.h,Math.max(z.w,z.d)*.6);
      for(const block of world.studio?.blocks??[]){
        const p=toPlan(block.frame,block.x+block.w/2,block.z+block.d/2);
        circle(p.x,p.z,block.y+block.h,Math.max(block.w,block.d)*.72);
      }
      for(const m of world.studio?.marks??[]){
        for(let i=1;i<m.points.length && lines.length<24000;i++){
          for(const [x,z,y] of [m.points[i-1]!,m.points[i]!])lines.push(x/1000,y/1000,z/1000);
        }
        const p=m.points[0];
        if(p)circle(p[0],p[1],p[2],m.radius);
      }
      for(const stroke of world.edits){
        const [x,y,z]=stroke.pointsMm[0]!;
        circle(x,z,y,stroke.radiusMm);
      }
      for(const p of world.studio?.plants??[])circle(p.x,p.z,4000,450);
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute("position",new T.Float32BufferAttribute(lines,3));
    ring=new T.LineSegments(geometry,new T.LineBasicMaterial({color:point?0xffbb55:0x6fffd3,
      transparent:true,opacity:.94,depthTest:false,depthWrite:false,toneMapped:false}));
    ring.name="Hand work";
    ring.renderOrder=29;
    table.add(ring);
    timer=setTimeout(clearMark,point?3600:1800);
  }
  function finish(){
    clearMark();
    if(looking){
      table.position.copy(position);table.scale.copy(scale);table.quaternion.copy(rotation);
      table.updateMatrixWorld(true);
      looking=false;
    }
  }
  function point(p:Place){
    if(!looking){
      position.copy(table.position);rotation.copy(table.quaternion);scale.copy(table.scale);looking=true;
    }
    f.view.stopArrival();
    f.view.zoom(p.x/1000,(p.y??4000)/1000,p.z/1000,Math.max(scale.x,f.inXR ? .065 : .11),[0,4,0]);
    mark(source,p);
  }
  function layout(view:LayerView|undefined){
    const draw=view?drawingRecipe(view):source, s=draw.studio;
    const lift=!!s && s.blocks.some((part,i)=>part.y!==source.studio?.blocks[i]?.y);
    const water=!!s && s.marks?.some((m,i)=>(m.kind==="river"||m.kind==="pond") &&
      m.points[0]?.[2]!==source.studio?.marks?.[i]?.points[0]?.[2])===true;
    if(s&&(lift||moved||water||recut)){
      // Restrict the temporary layout to the synchronous drawing calls.
      // No command, save or subsequent edit can see the moved copy.
      const saved=b.state;
      try {
        b.apply(s,true);
        b.resolvedLand(adjustedStudio(draw),water||recut);
        if(water||recut)b.refreshPlants(false);
      } finally { b.state=saved; }
    }
    const zones=!!s?.zones?.some((zone,i)=>zone.y!==source.studio?.zones?.[i]?.y);
    if(zones||zonesMoved)f.volumes.apply(s?.zones);
    zonesMoved=zones;
    moved=lift;recut=water;
    // The comparison stands the plants on heights it worked out itself, the editor on the ground as it is drawn. Those can be a
    // centimetre apart, so going back asks the editor for its own again.
    if(!view)b.refreshPlants();
    else if(view.roots)b.planting.apply(undefined,undefined,s?.paint??original,()=>true,undefined,view.roots);
  }
  let bare:T.Group|undefined,revision=0;
  function show(view:LayerView|undefined,hidden:ReadonlySet<LayerName>,first:LayerView|undefined,baseOnly:boolean) {
    const id=++revision;
    resetEyes();
    remove(bare);bare=undefined;
    if(installed!==view){
      const next=view&&models.get(view);
      // On the tour even vertical contact is held. Leave the original
      // plant batches, rooms, water and doors in the scene throughout.
      if(!baseOnly)layout(view);
      remove(shown);
      installed=view;shown=next;
      if(shown)table.add(shown);
      if(view)mark(view.world);else clearMark();
    }
    function filter(node:T.Object3D){
      if(node instanceof TerrainMesh && (shown||bare||hidden.has("Ground")))hide(node);
      if(hidden.has("Game")&&/^(Level door|BitPortal door|BitPortal water door|Door frames)$/.test(node.name))hide(node);
      if(hidden.has("Water")&&/^forge-(water|ocean|sea|ribbons)/.test(node.name))hide(node);
      if(hidden.has("Plants")&&node.name.startsWith("forge-")&&isSpecies(node.name.slice(6)))hide(node);
    }
    for(const node of table.children)filter(node);
    if(shown||hidden.size){
      watchChild=({child})=>filter(child);
      table.addEventListener("childadded",watchChild);
    }
    if(hidden.has("Buildings"))for(const node of b.captureObjects())hide(node);
    if(hidden.has("Game"))f.volumes.overlays.traverse(hide);
    if(shown)shown.visible=!hidden.has("Ground");
    if(hidden.has("Sculpting")&&!hidden.has("Ground")){
      void model({...view?.world??source,edits:[]}).then(group=>{
        if(id!==revision||source!==f.recipe())return remove(group);
        for(const node of table.children)if(node instanceof TerrainMesh)hide(node);
        if(shown)shown.visible=false;
        table.add(bare=group);
      }).catch(()=>{if(id===revision)f.refuse("Couldn't hide the sculpting.");});
    }
  }
  return {show,point,finish,warm,async prepare(view:LayerView,valid:()=>boolean){
    const group=await model(drawingRecipe(view));
    // Entering the table from the ground finishes after the comfort fade.
    // Start work on the press and wait only if the drawing beats the fade.
    while(valid() && !f.view.active && f.transitioning)await new Promise(resolve=>setTimeout(resolve,16));
    if(!valid())remove(group);
    else if(!f.view.active||!group.children.length){remove(group);throw Error("No ground to show.");}
    else models.set(view,group);
  },dispose(){
    revision++;
    resetEyes();remove(shown);remove(bare);finish();stop();
    if(zonesMoved)f.volumes.apply(f.recipe().studio?.zones);
  }};
}

export function installLayers(kit:WorldKit,f:Forge){
  const c=kit.controls;
  function open(){
    const source=f.recipe(), scene=drawing(f,source);
    const panel=layerPanel(location.search,{
      source:()=>f.recipe(),selected:()=>[],refresh:()=>c.add(),say:s=>c.say(s),
      start(){
        if(!f.ready||f.unfinished||f.transitioning||f.placing||f.pen?.unsaved||f.playing||f.team?.active||source.district||f.stream||source.studio?.motion?.ground===false){
          c.say("Finish editing and open a whole landscape on your own first.");return false;
        }
        f.setMode("off");
        if(!f.view.active)f.toggleView(true);
        if(!f.view.active&&!f.transitioning)return false;
        scene.warm();
        return true;
      },
      ...scene,
    })!;
    return {source,scene,panel};
  }
  let live=open(),watch:ReturnType<typeof setInterval>|undefined;
  function monitor(){
    if(watch)return;
    watch=setInterval(()=>{
      const p=current();
      if(p.active && (f.playing||f.editing||(!f.view.active&&!f.transitioning)||f.team?.active))p.restore();
      if(!p.active){clearInterval(watch);watch=undefined;}
    },80);
  }
  function current(){
    if(live.source!==f.recipe()){
      live.panel.dispose();live.scene.dispose();
      live=open();
    }
    return live.panel;
  }
  f.wrist.groundUndo=press=>live.source===f.recipe() && (press?live.panel.undo():live.panel.canUndo);
  c.add(...live.panel.actions.map((row,i)=>({
    ...row,id:row.id.replace("fg-layers-","fg-access-layers-"),section:"world-settings",
    hidden:()=>f.playing||!!current().actions[i]!.hidden?.(),
    label:()=>{const text=current().actions[i]!.label;return typeof text==="function"?text():text;},
    on:row.on?()=>!!current().actions[i]!.on?.():undefined,
    act:()=>{monitor();return current().actions[i]!.act();},
  })));
}
