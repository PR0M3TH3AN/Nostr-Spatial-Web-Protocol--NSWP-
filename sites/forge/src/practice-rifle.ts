// A local prop in a read-only scene. No portable item, bag, relay or remote
// hit messages. Reuse the same Studio model and effect targets as Forge.
import * as T from "three";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import { Parts } from "./studio-mesh.js";
import { readModel } from "./studio-file.js";

export function practiceHit(f:Forge,ray:T.Raycaster) {
  const {fx,blockout:b,group}=f;
  const candidates:T.Object3D[]=[...b.captureObjects()];
  for(const [i,obj] of fx.fixtures) {
    const s=fx.list[i];
    if(obj.visible && obj.parent && s && ["Glass","Gate","Lift","Valve","Crate"].includes(s.kind))candidates.push(obj);
  }
  for(const m of group.children)if(m.visible && m.name.startsWith("forge-object-"))candidates.push(m);
  const hit=ray.intersectObjects(candidates,false)[0];
  if(!hit)return;
  const origin=group.worldToLocal(ray.ray.origin.clone()),p=group.worldToLocal(hit.point.clone());
  if(b.obstructed(f.localEye,origin) || b.obstructed(origin,p))return;
  const direction=p.clone().sub(origin).normalize();
  f.impact(hit.object,hit.point.clone(),origin);
  for(const [id,obj] of fx.fixtures)if(obj===hit.object){
    const site=fx.list[id]!;
    if(site.kind!=="Crate" && site.kind!=="Glass" && !site.onHit)fx.hit(p,direction.clone().negate(),"Metal",undefined,false);
    return site.kind;
  }
  const prop=hit.object.name.startsWith("forge-object-");
  const normal=hit.normal?.clone() ?? hit.face?.normal.clone();
  if(normal) {
    const world=hit.object.matrixWorld.clone();
    if(hit.instanceId!==undefined && hit.object instanceof T.InstancedMesh){
      const local=new T.Matrix4();
      hit.object.getMatrixAt(hit.instanceId,local);
      world.multiply(local);
    }
    normal.applyNormalMatrix(new T.Matrix3().getNormalMatrix(world.premultiply(group.matrixWorld.clone().invert())));
    if(normal.dot(direction)>0)normal.negate();
  }
  fx.hit(p,normal??direction.negate(),prop?"Metal":"Concrete",undefined,!prop);
  return prop?"Prop":"Concrete";
}

export function practiceRifle(kit:WorldKit,f:Forge,file:string) {
  const {renderer,camera}=kit.drawnWith!;
  const parts=new Parts(true);
  parts.draw(readModel(file,true).model);
  const gun=parts.compact();
  gun.name="guard-desk-rifle";
  const flare=new T.Mesh(new T.OctahedronGeometry(.044),new T.MeshBasicMaterial({color:0xffdc86,toneMapped:false}));
  flare.position.set(0,.192,-.49);
  flare.visible=false;
  flare.userData.nswpNoHit=true;
  gun.add(flare);
  const ray=new T.Raycaster();
  ray.far=80;
  let hand=-1,desk=false,next=0;
  const available=()=>f.playing && !f.standingTest && !f.transitioning && !f.view.active && f.blockout.state.visitors?.items!=="none";
  const home=()=>{
    f.group.add(gun);
    gun.rotation.set(0,181*Math.PI/180,-Math.PI/2,"YXZ");
    gun.position.set(6.49,.76,6.21).add(new T.Vector3(0,-.1375,-.055).applyQuaternion(gun.quaternion));
    gun.position.y=.809;
    flare.visible=desk=false;
    hand=-1;
  };
  home();
  const fire=()=>{
    if(!available() || performance.now()<next)return;
    next=performance.now()+105;
    flare.visible=true;
    kit.sound("press");
    practiceHit(f,ray);
  };
  const trigger=()=>{
    if(hand<0 || kit.editorRayBlocked?.(hand) || kit.editorPaletteOpen?.())return;
    const controller=renderer.xr.getController(hand);
    controller.getWorldPosition(ray.ray.origin);
    controller.getWorldDirection(ray.ray.direction).negate();
    fire();
  };
  const unregister=kit.grabbable(gun,{
    attach:false,farReach:3,grips:[{x:0,y:.086,z:.168}],
    may:()=>available() && !desk && hand<0 && !f.blockout.obstructed(f.localEye,gun.position) ? true : "",
    onGrab(slot) {
      hand=slot;
      const controller=renderer.xr.getController(slot);
      controller.add(gun);
      gun.position.set(0,-.086,-.168);
      gun.quaternion.identity();
      controller.addEventListener("selectstart",trigger);
      kit.controls.say("Trigger to shoot. Release grip to return the rifle.");
    },
    onRelease(slot){
      renderer.xr.getController(slot).removeEventListener("selectstart",trigger);
      home();
    },
  });
  const canvas=renderer.domElement;
  const click=(event:PointerEvent)=>{
    if(event.button!==0 || renderer.xr.isPresenting || !available() || hand>=0)return;
    const rect=canvas.getBoundingClientRect();
    const uv=document.pointerLockElement===canvas ? new T.Vector2() :
      new T.Vector2(2*(event.clientX-rect.left)/rect.width-1,1-2*(event.clientY-rect.top)/rect.height);
    ray.setFromCamera(uv,camera);
    if(desk)fire();
    else {
      const hit=ray.intersectObject(gun,true)[0];
      if(!hit || hit.distance>3 || f.blockout.obstructed(f.localEye,gun.position))return;
      desk=true;
      camera.add(gun);
      gun.position.set(.155,-.26,-.2);
      gun.rotation.set(0,.06,0);
      kit.controls.say("Click to shoot. Press R to return the rifle.");
    }
  };
  const key=(e:KeyboardEvent)=>{if(desk && e.code==="KeyR" && !e.ctrlKey && !e.metaKey)home();};
  canvas.addEventListener("pointerdown",click);
  window.addEventListener("keydown",key);
  window.addEventListener("pagehide",e=>{
    if(e.persisted)return;
    unregister();
    canvas.removeEventListener("pointerdown",click);
    window.removeEventListener("keydown",key);
    gun.removeFromParent();
    for(const mesh of gun.children)if(mesh instanceof T.Mesh)mesh.geometry.dispose();
    flare.material.dispose();
    parts.dispose();
  },{once:true});
  return ()=>{
    if(flare.visible && performance.now()>next-45)flare.visible=false;
    if(hand>=0 && (!available() || !renderer.xr.isPresenting))kit.letGo(gun);
    if(desk && (!available() || renderer.xr.isPresenting))home();
  };
}
