// A local prop in a read-only scene. No portable item, bag, relay or remote
// hit messages. Reuse the same Studio model and effect targets as Forge.
import * as T from "three";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import { styleOf } from "./effect-style.js";
import { practiceHands } from "./practice-hands.js";
import { Parts } from "./studio-mesh.js";
import { readModel } from "./studio-file.js";

// Same ragged flame, hot heart and ember shader as authored fire. The
// burst is in level space so the smoke hangs behind when the hand moves.
const flame=styleOf({},"Fire").layers[0]!;
const jet={...flame,instant:true,fadeIn:0,area:8,high:16,lift:0,life:96,varyLife:15,speed:490,spread:18,wind:0,
  pull:0,weave:0,cool:0,opacity:100,tint:0xfffbb0,fade:0xffb321,start:112,end:6,fadeOut:68};
const tongues=[98,74,48].map((start,i)=>({...jet,start,tint:0xffed64,life:90-i*9,speed:630}));
const wisp={...styleOf({},"Smoke").layers[0]!,life:440,opacity:23,start:45,end:185,speed:350,area:10,gravity:0};
export function muzzleFire(fx:Forge["fx"],at:T.Vector3,way:T.Vector3,seed:number){
  fx.batch.add(jet,at,way,2,seed);
  // Short, broken tongues of fire radiate around the barrel. Seed their
  // full length immediately so even a single rendered frame has the flare.
  const axis=Math.abs(way.y)>.94 ? new T.Vector3(1,0,0) : new T.Vector3(0,1,0);
  const side=axis.cross(way).normalize(),up=new T.Vector3().crossVectors(way,side);
  const out=new T.Vector3(),dir=new T.Vector3();
  for(let i=0;i<4;i++){
    const angle=(i+.5)*Math.PI/2+.17*Math.sin(seed*13+i);
    out.copy(side).multiplyScalar(Math.cos(angle)).addScaledVector(up,Math.sin(angle));
    dir.copy(out).addScaledVector(way,.48).normalize();
    const reach=.118+.015*Math.sin(seed*7+i*3);
    for(const [j,layer] of tongues.entries()){
      const p=at.clone().addScaledVector(out,reach*(j+1)/3).addScaledVector(way,.026+j*.021);
      fx.batch.add(layer,p,dir,1,seed+3*i+j+1);
    }
  }
  fx.batch.add(wisp,at,way,2,seed+43);
}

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
  const view=practiceHands(camera as T.PerspectiveCamera,gun);
  const muzzle=new T.Vector3(.005,.191,-.443);
  let shots=0;
  const ray=new T.Raycaster();
  ray.far=80;
  let hand=-1,desk=false,next=0;
  const available=()=>f.playing && !f.standingTest && !f.transitioning && !f.view.active && f.blockout.state.visitors?.items!=="none";
  const home=()=>{
    view.stop();
    f.group.add(gun);
    gun.rotation.set(0,181*Math.PI/180,-Math.PI/2,"YXZ");
    gun.position.set(6.49,.809,6.21).add(new T.Vector3(0,-.1375,-.055).applyQuaternion(gun.quaternion));
    desk=false;
    f.torch.primeFlash=false;
    f.torch.clearFlash();
    hand=-1;
  };
  home();
  const fire=()=>{
    if(!available() || performance.now()<next || !view.fire())return;
    next=performance.now()+105;
    const world=gun.localToWorld(muzzle.clone());
    const at=f.group.worldToLocal(world.clone());
    const along=f.group.worldToLocal(world.clone().add(ray.ray.direction)).sub(at).normalize();
    if(!f.blockout.obstructed(f.localEye,at)){
      if(f.fx.display.flash && f.fx.display.particles) muzzleFire(f.fx,at,along,++shots);
      if(f.fx.display.flashLight && kit.controls.theme.motion) f.torch.flash(gun,world,ray.ray.direction);
    }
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
    presentsGrip:side=>view.grip(side),
    onGrab(slot) {
      hand=slot;
      const controller=renderer.xr.getController(slot);
      controller.add(gun);
      gun.position.set(0,-.086,-.168);
      gun.quaternion.identity();
      view.take(false);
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
    if(renderer.xr.isPresenting || !available() || hand>=0)return;
    if(event.button===2 && desk){view.aim(true);return;}
    if(event.button!==0)return;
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
      view.take(true);
      kit.controls.say("Click to shoot · Hold right mouse to aim · R reload · G return");
    }
  };
  const key=(e:KeyboardEvent)=>{
    if(!desk || e.repeat || e.ctrlKey || e.metaKey || e.altKey || (e.target instanceof HTMLElement &&
      (e.target.isContentEditable || e.target.matches("input,textarea,select"))))return;
    if(e.code==="KeyR")view.reload();
    if(e.code==="KeyG")view.lower();
  };
  const relax=()=>view.aim(false);
  const up=(e:PointerEvent)=>{if(e.button===2)relax();};
  const menu=(e:Event)=>{if(desk)e.preventDefault();};
  canvas.addEventListener("contextmenu",menu);
  window.addEventListener("pointerup",up);
  window.addEventListener("pointercancel",relax);
  window.addEventListener("blur",relax);
  canvas.addEventListener("pointerdown",click);
  window.addEventListener("keydown",key);
  window.addEventListener("pagehide",e=>{
    if(e.persisted)return;
    unregister();
    view.dispose();
    canvas.removeEventListener("contextmenu",menu);
    window.removeEventListener("pointerup",up);
    window.removeEventListener("pointercancel",relax);
    window.removeEventListener("blur",relax);
    canvas.removeEventListener("pointerdown",click);
    window.removeEventListener("keydown",key);
    gun.removeFromParent();
    for(const mesh of gun.children)if(mesh instanceof T.Mesh)mesh.geometry.dispose();
    parts.dispose();
  },{once:true});
  return (dt:number)=>{
    // The torch prepares one shader at a time. Begin on approach so
    // even the first press can borrow its shadow tile. Never warm on a tour.
    f.torch.primeFlash=f.torch.testFlash || available() && f.fx.display.flashLight && kit.controls.theme.motion &&
      (desk || hand>=0 || f.localEye.distanceToSquared(gun.position)<25);
    if(hand>=0 && (!available() || !renderer.xr.isPresenting))kit.letGo(gun);
    if(desk && (!available() || renderer.xr.isPresenting))home();
    if((desk||hand>=0) && view.frame(dt,kit.controls.theme.motion))home();
  };
}
