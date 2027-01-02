import * as T from "three";
import { createPresence, createXrInput, type OwnHold } from "nswp-sdk/three";
import { createPlayerHands, handFit, openCover, HELD_HOLD_SHOULDER, HELD_HOLD_TOUCH, heldSize, placeInView, type HeldByMe } from "nswp-sdk/own-hands";
import { lamp, scanner, rifle, type Tool, type ToolId } from "./tools";
import { art, decal } from "./paint";
import { workshop } from "./workshop";

type Side = "left"|"right";
const looks=["work","bulky","bare"] as const;
type Look = typeof looks[number];
const names={work:"Leather",bulky:"Bulky",bare:"Bare"};
const ids:ToolId[]=["lamp","scanner","rifle"];
const el=(id:string)=>document.getElementById(id)!;
const btn=(id:string)=>el(id) as HTMLButtonElement;
const pressed=(b:HTMLElement,on:boolean)=>b.setAttribute("aria-pressed",String(on));
const canvas=el("view") as HTMLCanvasElement;
const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false});
renderer.xr.enabled=true;
const scene=new T.Scene(), rig=new T.Group(), camera=new T.PerspectiveCamera(61,1,.018,40);
scene.add(rig);rig.add(camera);camera.position.y=1.6;
const resize=()=>{
  if(renderer.xr.isPresenting)return;
  camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(1.65,devicePixelRatio));
  renderer.setSize(innerWidth,innerHeight,false);
};
resize();
window.addEventListener("resize",resize);
const bay=workshop(scene);
const controllers=[renderer.xr.getController(0),renderer.xr.getController(1)];
const presence=createPresence({camera,rig,scene,renderer,controllers});
const hands=createPlayerHands({camera,rig,at:"./gloves/",look:"work",sleeves:true});
const input=createXrInput({
  camera,rig,scene,renderer,handsAt:"./controllers/",
  canStand:(x,z)=>Math.abs(x)<1.7&&Math.abs(z)<1.3,
  onJump:()=>equip(ids[(ids.indexOf(item.id)+1)%ids.length]),
  onUpper:()=>cycleLook(),
});

const tools:Partial<Record<ToolId,Tool>>={lamp:lamp(),scanner:scanner()};
let item:Tool, hold:OwnHold, held:HeldByMe, look:Look="work";
let aim=false,focus=0,support=false,frame=0,action=0,pull=0,open=0;
let motion:{from:number,to:number,progress:number}|null=null;
let yaw=0,pitch=0,clock=0,noticeEnd=0,ready=false;
const other=():Side=>hold.side==="left"?"right":"left";
const vr=()=>renderer.xr.isPresenting;
const say=(msg:string,duration=1.25)=>{
  el("notice").textContent=msg;el("notice").hidden=false;noticeEnd=clock+duration;
};
const toolButtons=document.querySelectorAll<HTMLButtonElement>("[data-tool]");
const lookButtons=document.querySelectorAll<HTMLButtonElement>("[data-look]");
function paint(){
  for(const b of toolButtons)pressed(b,item.id===b.dataset.tool);
  for(const b of lookButtons)pressed(b,look===b.dataset.look);
  btn("use").querySelector("span")!.textContent=item.id==="lamp"?(item.light?.intensity?"Light off":"Light on"):
    item.id==="scanner"?(open>=.5?"Close lid":"Open lid"):"Fire";
  btn("use").disabled=!!motion;
  el("support").hidden=!item.support;
  el("support").querySelector("span")!.textContent=support?"Release":"Support";
  pressed(btn("support"),support);
  el("cancel").hidden=el("meter").hidden=!motion;
  pressed(btn("aim"),aim);
  pressed(btn("sleeves"),hands.sleeves);
  btn("baseline").lastChild!.textContent=hands.enabled?" Hands on":" Hands off";
  btn("help").textContent="VR guide · "+({near:"Near",distance:"Distance",always:"Always",never:"Off"})[hands.help];
}

function equip(id:ToolId){
  const next=tools[id];
  if(!next||item===next)return;
  if(item){
    hold.release();item.model.removeFromParent();
    item.mixer?.stopAllAction();motion=null;
  }
  item=next;aim=false;focus=pull=0;
  support=!!item.support;
  if(!vr())camera.add(item.model);
  hold=presence.holdOwn(item.model,{grips:item.grips,carry:"aimed"},{
    use:({lamp:"Light",scanner:"Cover",rifle:"Fire"})[id],
    onSide:side=>{support=false;paint();say(side==="left"?"Left hand":"Right hand");},
    // Only an equipped rifle has a support volume. The lamp exercises legacy proximity.
    contacts:id==="lamp"?undefined:{
      support:item.support,moving:item.moving,
      available:()=>!!motion&&motion.progress>=.2&&motion.progress<.8
    }
  });
  held={model:item.model,side:hold.side,size:item.size,grips:item.grips};
  paint();
}

function wear(next:Look){
  look=next;paint();
  void hands.wear(next).then(()=>{
    if(next!==look)return;
    ready=hands.loaded;
    if(!ready||hands.look!==next){
      look=hands.look;paint();say("Glove unavailable",4);return;
    }
    say(names[next],.8);
  }).catch(()=>say("Glove unavailable",4));
}
function cycleLook(){ wear(looks[(looks.indexOf(look)+1)%looks.length]); }
const rayStart=new T.Vector3(),rayDir=new T.Vector3(),orientation=new T.Quaternion();
function use(){
  if(motion||!item.model.visible)return;
  if(vr()&&!hands.actions.grip(hold.side))return;
  pull=.16;action++;
  if(item.light){
    item.light.intensity=item.light.intensity?0:48;
    item.indicator!.visible=!!item.light.intensity;
  }else if(item.cover){
    motion={from:open,to:open>=.5?0:1,progress:0};

  }else if(item.shot){
    item.shot.reset().play();
    const ray=vr()?controllers[presence.holdingHand]:camera;
    if(ray){
      ray.getWorldPosition(rayStart);
      rayDir.set(0,0,-1).applyQuaternion(ray.getWorldQuaternion(orientation));
      const score=bay.fire(rayStart,rayDir);
      say(score?"Hit  +"+score:"Miss",.8);
    }
  }
  paint();
}

function endMotion(){
  motion=null;held.contact=undefined;
  paint();
}
function moveCover(dt:number){
  if(!motion||!item.cover)return;
  motion.progress=Math.min(1,motion.progress+dt/1.6);
  const t=motion.progress;
  const k=T.MathUtils.smoothstep(t,.4,.8);
  open=T.MathUtils.lerp(motion.from,motion.to,k);
  item.cover.rotation.x=-1.97*open;
  if(!vr())el("meter").firstElementChild!.setAttribute("style","transform:scaleX("+t+")");
  if(t===1)endMotion();
}

const hip=new T.Vector3(),sight=new T.Vector3();
function desktop(dt:number){
  if(item.model.parent!==camera)camera.add(item.model);
  camera.rotation.set(pitch,yaw,0,"YXZ");
  const sign=hold.side==="left"?-1:1;
  const long=item.id==="rifle",narrow=camera.aspect<1;
  const toolHold={
    across:.657,down:narrow?.58:.665,depth:narrow?.49:.435,widest:.53,tallest:.64,
    turn:[item.id==="scanner"?.33:.09,.31,-.074] as [number,number,number]
  };
  const pose=long?(narrow?HELD_HOLD_TOUCH:HELD_HOLD_SHOULDER):toolHold;
  const p=placeInView(camera,pose,heldSize(item.size));
  const shift=long&&!narrow?.025:0;
  hip.set(sign*Math.min(p.x,.19),p.y-item.size[1]*.5+shift,p.z);
  focus=T.MathUtils.damp(focus,aim?1:0,17,dt);
  if(Math.abs(focus-Number(aim))<.0001)focus=Number(aim);
  item.model.position.lerpVectors(hip,sight.set(...item.sight),focus);
  const [x,y,z]=pose.turn;
  item.model.rotation.set(T.MathUtils.lerp(x,item.id==="scanner"?.66:0,focus),y*sign*(1-focus),z*sign*(1-focus),"YXZ");
}

for(const b of toolButtons)b.onclick=()=>equip(b.dataset.tool as ToolId);
for(const b of lookButtons)b.onclick=()=>wear(b.dataset.look as Look);
btn("use").onclick=use;
btn("aim").onclick=()=>{aim=!aim;paint();};
btn("swap").onclick=()=>presence.swapHands();
btn("support").onclick=()=>{if(item.support){support=!support;paint();}};
btn("cancel").onclick=()=>{if(motion){endMotion();say("Cover stopped");}};
btn("baseline").onclick=()=>{hands.enabled=!hands.enabled;resetTiming();paint();say(hands.enabled?"Hands enabled":"Baseline · hands off");};
btn("sleeves").onclick=()=>{hands.sleeves=!hands.sleeves;paint();};
btn("help").onclick=()=>{hands.help=hands.help==="near"?"distance":hands.help==="distance"?"always":hands.help==="always"?"never":"near";paint();};
btn("diagnostics").onclick=()=>{el("info").hidden=!el("info").hidden;pressed(btn("diagnostics"),!el("info").hidden);};
function options(on:boolean){
  btn("options").setAttribute("aria-expanded",String(on));el("panel").hidden=!on;
}
btn("options").onclick=()=>options(!!el("panel").hidden);
btn("restore").onclick=btn("hide").onclick=()=>{
  el("hud").hidden=!el("hud").hidden;el("restore").hidden=!el("hud").hidden;
};
const bindings:Record<string,string>={f:"use",r:"aim",x:"swap",e:"support",c:"cancel",b:"baseline",d:"diagnostics",h:"hide"};
window.addEventListener("keydown",e=>{
  if(e.repeat||e.ctrlKey||e.altKey||e.metaKey||vr())return;
  const key=e.key.toLowerCase();
  if(key==="escape"){options(false);aim=false;paint();}
  if(key==="g")cycleLook();
  if(["1","2","3"].includes(key))equip(ids[Number(key)-1]);
  if(bindings[key])btn(bindings[key]).click();
});
canvas.oncontextmenu=e=>e.preventDefault();
let drag:{x:number,y:number,id:number,moved:boolean}|null=null;
canvas.onpointerdown=e=>{
  if(vr()||!e.isPrimary)return;
  if(!el("panel").hidden){options(false);return;}
  if(e.button===2){btn("aim").click();return;}
  if(e.button!==0)return;
  drag={x:e.clientX,y:e.clientY,id:e.pointerId,moved:false};
  canvas.setPointerCapture(e.pointerId);
};
canvas.onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId||vr())return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(!drag.moved&&Math.hypot(dx,dy)<4)return;
  drag.moved=true;drag.x=e.clientX;drag.y=e.clientY;
  yaw+=dx*.004;pitch=T.MathUtils.clamp(pitch+dy*.004,-1.37,1.37);
};
canvas.onpointerup=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  if(!drag.moved&&!vr())use();
  drag=null;
};
canvas.onpointercancel=()=>drag=null;

const vrButton=btn("vr");
navigator.xr?.isSessionSupported("immersive-vr").then(ok=>vrButton.disabled=!ok).catch(()=>{});
vrButton.onclick=async()=>{
  if(!navigator.xr)return;
  try{
    const session=await navigator.xr.requestSession("immersive-vr",{requiredFeatures:["local-floor"]});
    await renderer.xr.setSession(session);
  }catch{
    say("VR needs a headset and floor tracking",4);
  }
};
renderer.xr.addEventListener("sessionstart",()=>{
  document.body.classList.add("xr");
  item.model.removeFromParent();drag=null;aim=false;focus=0;support=false;
  options(false);paint();resetTiming();
});
renderer.xr.addEventListener("sessionend",()=>{
  document.body.classList.remove("xr");
  camera.position.set(0,1.6,0);camera.fov=61;
  rig.position.set(0,0,0);rig.quaternion.identity();resize();
  resetTiming();paint();
});

// Use the primary controller trigger once per fresh edge. Source changes,
// lost tracking and focus loss require a release before a new action.
let source:XRInputSource|null=null, armed=false;
function trigger(){
  const next=vr()&&hands.actions.grip(hold.side)?hands.actions.source(hold.side):null;
  if(source!==next){source=next;armed=false;}
  if(!source||source.hand)return;
  const button=source.gamepad?.buttons[0];
  if(!button)return;
  if(!button.pressed)armed=true;
  else if(armed){armed=false;use();}
}

// World-space labels stay beside the free controller and depth-test against the bay.
function controllerLabel(side:Side){
  const left=side==="left";
  const map=art(512,184,c=>{
    c.fillStyle="#10232d";c.fillRect(0,0,512,184);
    c.fillStyle="#ffba52";c.font="bold 40px sans-serif";
    c.fillText(left?"X":"A",25,52);c.fillText(left?"Y":"B",25,105);
    c.fillStyle="#f8efe3";c.fillText("Change tool",97,52);c.fillText("Change glove",97,105);
    c.fillStyle="#9ef6fd";c.font="bold 34px sans-serif";c.fillText("Grip to take or support",25,158);
  });
  const label=decal(scene,map,.127,.046,0,0,0);
  label.visible=false;
  return ()=>{
    const grip=hands.labels(side)&&hands.actions.grip(side);
    label.visible=!!grip;
    if(!grip)return;
    grip.getWorldPosition(label.position);
    camera.getWorldQuaternion(label.quaternion);
    label.translateY(.102);label.translateX(left?.028:-.028);
  };
}
const leftLabel=controllerLabel("left"),rightLabel=controllerLabel("right");
const intervals=new Float32Array(720);
let previous=0,samples=0,lastRead=0;
function resetTiming(){samples=previous=0;}
function role(side:Side){
  if(vr())return hands.actions.role(side);
  if(hold.side===side)return "primary";
  return motion?"contact":support?"support":"free";
}
function snapshot(){
  const ordered=intervals.slice(0,Math.min(intervals.length,samples)).sort();
  const percentile=(n:number)=>Number((ordered[Math.floor(n*ordered.length)]||0).toFixed(2));
  const anchor=item.support??item.moving;
  const grip=hands.actions.grip(other());
  const distance=vr()&&anchor&&grip?anchor.getWorldPosition(new T.Vector3()).distanceTo(grip.getWorldPosition(new T.Vector3())):null;
  return {
    fit:handFit(hands.object,held),ready,frame,look,worn:hands.look,enabled:hands.enabled,sleeves:hands.sleeves,tool:item.id,instance:item.model.uuid,side:hold.side,
    aim,action,open,progress:motion?.progress??null,light:item.light?.intensity??0,help:hands.help,
    role:{left:role("left"),right:role("right")},visible:{left:hands.visible("left"),right:hands.visible("right")},
    labels:{left:hands.labels("left"),right:hands.labels("right")},
    anchorAt:anchor?.getWorldPosition(new T.Vector3()).toArray(),
    freeAt:grip?.getWorldPosition(new T.Vector3()).toArray(),
    anchor:anchor?.name??"Handle",gapMm:distance===null?null:Math.round(distance*1000),
    writer:vr()?"Presence":"Workshop",source:vr()?(hands.actions.source(hold.side)?.profiles[0]??"untracked"):"desktop",
    matrix:item.model.matrixWorld.toArray(),samples:ordered.length,p50:percentile(.5),p95:percentile(.95),p99:percentile(.99),
    calls:renderer.info.render.calls,triangles:renderer.info.render.triangles
  };
}
Object.assign(window,{handBench:snapshot});
function diagnose(){
  if(el("info").hidden||el("hud").hidden||vr()||clock-lastRead<.2)return;
  lastRead=clock;
  const s=snapshot();
  el("info").textContent=[
    "FRAME "+s.frame+"   /   "+s.source,
    s.tool+" · "+s.instance.slice(0,8)+" · "+s.writer,
    "L "+s.role.left+"   R "+s.role.right+"   "+s.anchor,
    "Grip gap "+(s.gapMm===null?"n/a":s.gapMm+" mm")+"   Guide "+s.help,
    "Palm "+(s.fit.palmMm?.toFixed(1)??"—")+" mm   Pinch "+(s.fit.padMm?.toFixed(1)??"—")+" mm",
    "Local · "+(s.enabled?names[look]:"baseline")+"   Action "+s.action,
    "p50 / 95 / 99 · "+s.samples+" frames",
    s.p50+" / "+s.p95+" / "+s.p99+" ms",
    s.calls+" calls   "+s.triangles+" tris",
    "GPU time unavailable"
  ].join("\n");
}

equip("lamp");wear("work");
void rifle().then(model=>{
  tools.rifle=model;
  document.querySelector<HTMLButtonElement>('[data-tool="rifle"]')!.disabled=false;
}).catch(()=>say("Rifle unavailable",4));
renderer.setAnimationLoop(now=>{
  const elapsed=previous?now-previous:0;
  previous=now;
  if(elapsed>0)intervals[samples++%intervals.length]=elapsed;
  const dt=Math.min(.1,Math.max(0,elapsed*.001));
  clock+=dt;frame++;
  if(noticeEnd&&clock>=noticeEnd){el("notice").hidden=true;noticeEnd=0;}
  moveCover(dt);
  input.update(dt);
  presence.update(dt);
  if(!vr())desktop(dt);
  item.model.visible=!vr()||!!hands.actions.grip(hold.side);
  trigger();
  item.mixer?.update(dt);
  held.side=hold.side;held.tracked=vr();
  held.support=vr()?hands.actions.role(other())==="support":support;
  // Resolve the live capture after Presence has handled this frame's squeeze.
  if(motion&&(!vr()||hands.actions.role(other())==="contact")){
    held.contact=openCover(item.moving!,motion.progress);
  }else held.contact=undefined;
  hands.finger(aim||pull>0?1:0);pull=Math.max(0,pull-dt);
  hands.present(item.model.visible?held:null,dt,frame);
  leftLabel();rightLabel();
  bay.draw(dt,vr());
  renderer.render(scene,camera);
  diagnose();
});
window.addEventListener("pagehide",e=>{
  if(e.persisted)return;
  renderer.setAnimationLoop(null);
  hold.release();input.dispose();hands.dispose();renderer.dispose();
});
