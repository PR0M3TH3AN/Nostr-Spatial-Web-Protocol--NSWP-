// The room owns the prop, input and hit test. This adapter only animates
// the local view, after the item pose has been resolved for this frame.
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { drawnOver, fitToSize } from "nswp-sdk/three";
import {createOwnHands,createHeldMoves,HELD_HOLD_SHOULDER,HELD_HOLD_TOUCH,heldSize,placeInView,takesItemLight,type HeldByMe} from "nswp-sdk/own-hands";

const size=[.098,.275,.882] as const,grips=[{at:[.036,.087,.221]},{at:[.005,.155,-.075]}];
const sight=new T.Vector3(-.005,-.256,-.297);
// Kit fits live in the centred, floor-based item frame. The raw GLB's
// authored origin is 55 mm forward of it. Fit before binding moving parts.
export function fittedPracticeModel(scene:T.Group) {
  return fitToSize(scene,size);
}
function discard(scene:T.Object3D) {
  scene.removeFromParent();
  drawnOver(scene,false);
  const materials=new Set<T.Material>();
  scene.traverse(o=>{
    if(o instanceof T.Mesh){
      o.geometry.dispose();
      for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m);
    }
  });
  for(const m of materials){
    for(const t of Object.values(m))if(t instanceof T.Texture)t.dispose();
    m.dispose();
  }
}

export function practiceHands(camera:T.PerspectiveCamera,gun:T.Group){
  const at=new URL("./gloves/",location.href).href;
  const model:HeldByMe={model:gun,side:"right",grips,size};
  const simple=gun.children.slice(),moves=createHeldMoves();
  const hands=createOwnHands(camera,{at,look:"work"});
  const hip=new T.Vector3(),last=new T.Vector3(),eye=new T.Vector3(),dimensions=heldSize(size);
  let replacement:T.Object3D|undefined,mixer:T.AnimationMixer|undefined,shot:T.AnimationAction|undefined,reload:T.AnimationAction|undefined;
  let active=false,desktop=false,leaving=false,loading=false,gone=false,aim=false,focus=0,step=0,trigger=0;
  let side:"left"|"right"|undefined;
  const show=()=>{
    if(!replacement)return;
    if(active){
      gun.add(replacement);
      drawnOver(replacement,desktop);
    }else{
      drawnOver(replacement,false);
      replacement.removeFromParent();
    }
    for(const m of simple)m.visible=!active;
  };
  async function load(){
    if(gone||loading||replacement)return;
    loading=true;
    try{
      const {scene,animations}=await new GLTFLoader().loadAsync(at+"practice.glb");
      if(gone){discard(scene);return;}
      // Keep the live, lit Forge particles. The clip also contains an old
      // mesh for pages that don't have a particle system.
      const old=scene.getObjectByName("flash");
      if(old)old.visible=false;
      scene.traverse(m=>{m.userData.nswpNoLampShadow=true;});
      takesItemLight(scene);
      const fireClip=T.AnimationClip.findByName(animations,"fire"),reloadClip=T.AnimationClip.findByName(animations,"reload");
      if(!fireClip || !reloadClip){discard(scene);return;}
      replacement=fittedPracticeModel(scene);
      mixer=new T.AnimationMixer(scene);
      const once=(clip:T.AnimationClip)=>mixer!.clipAction(clip).setLoop(T.LoopOnce,1);
      shot=once(fireClip);reload=once(reloadClip);
      gun.userData.nswpReload=reload;
      show();
    }catch{ /* The original pick-up remains usable without these local assets. */ }
    finally{loading=false;}
  }
  const stop=()=>{
    active=false;aim=false;focus=0;trigger=0;side=undefined;leaving=false;
    mixer?.stopAllAction();hands.finger(0);hands.place(null);show();
  };
  return {
    take(flat:boolean){
      active=true;desktop=flat;model.tracked=!flat;side=undefined;model.side="right";
      camera.getWorldPosition(last);step=0;
      moves.take();show();void load();void hands.wear("work");
    },
    grip(hand:"left"|"right"|"none"){
      if(hand==="none"||!active||desktop)return false;
      side=hand;
      return !!replacement && hands.shown && model.side===hand;
    },
    aim(on:boolean){aim=on;},
    reload(){
      if(desktop && !leaving && reload && !reload.isRunning()){
        aim=false;shot?.stop();reload.reset().play();
      }
    },
    fire(){
      if(leaving || reload?.isRunning())return false;
      trigger=.12;shot?.reset().play();
      return true;
    },
    lower(){aim=false;leaving=true;moves.putAway();},
    frame(dt:number,motion:boolean){
      if(!active)return;
      dt=Math.min(.1,Math.max(0,dt));
      const reloading=!!reload?.isRunning();
      if(desktop){
        camera.getWorldPosition(eye);
        const distance=Math.hypot(eye.x-last.x,eye.z-last.z);
        last.copy(eye);step+=distance*6;
        const hold=camera.aspect<1?HELD_HOLD_TOUCH:HELD_HOLD_SHOULDER;
        const p=placeInView(camera,hold,dimensions);
        const pose=moves.place(camera,{base:[p.x,p.y-size[1]!/2,p.z],turn:hold.turn},{
          dt,side:"right",reload:motion&&reloading?reload!.time:null,speed:motion&&dt?distance/dt:0,step,ready:aim||trigger>0,still:!motion});
        focus+=((aim&&!reloading?1:0)-focus)*(motion?Math.min(1,dt*14):1);
        gun.position.lerpVectors(hip.set(...pose.base),sight,focus);
        const [x,y,z]=pose.turn;
        gun.rotation.set(x*(1-focus),y*(1-focus),z*(1-focus),"YXZ");
        if(leaving && moves.gone)return true;
      }
      if(!motion)shot?.stop();
      mixer?.update(dt);
      model.side=side??"right";
      hands.finger(aim||trigger>0?1:0);
      trigger=Math.max(0,trigger-dt);
      hands.place(replacement && (desktop||side)?model:null,dt);
      return false;
    },
    stop,
    dispose(){
      gone=true;stop();hands.dispose();delete gun.userData.nswpReload;
      if(replacement){if(mixer)mixer.uncacheRoot(mixer.getRoot());discard(replacement);}
    }
  };
}
