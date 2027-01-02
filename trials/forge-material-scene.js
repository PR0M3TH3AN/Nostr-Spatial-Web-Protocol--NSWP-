import * as T from 'three';
import { Particles } from '../sites/forge/src/particles.ts';
import { styleOf } from '../sites/forge/src/effect-style.ts';
import { setSoftParticles } from '../sites/forge/src/particle-contacts.ts';
import { studioTransmission } from '../sites/forge/src/studio-transmission.ts';
import { LocalReflection } from '../sites/forge/src/local-reflection.ts';
import { finish } from '../sites/forge/src/glazing.ts';
import { glazing, lighting } from '../sites/forge/src/fx-data.ts';
import { setWaterGlass } from '../sites/forge/src/water-glass-options.ts';
import { ParticleLight } from '../sites/forge/src/particle-light.ts';
import { PlaceLight } from '../sites/forge/src/place-light.ts';
import { placeLow, placeSpan } from '../sites/forge/src/place-bake.ts';
const r=new T.WebGLRenderer({antialias:true, preserveDrawingBuffer:true});
const gl=r.getContext(), shots={};
r.setSize(960,640);
let scene,cam;
function reset(){
 scene=new T.Scene();
 cam=new T.PerspectiveCamera(39,1.5,.03,42);
 cam.position.set(0,.62,1.85);
 cam.lookAt(0,.49,0);
 scene.background=new T.Color(0x121920);
 scene.add(new T.HemisphereLight(0xb1d5ff,0xffbda1,1.1));
}
function key(x,y,z,color,strength) {
 const l=new T.DirectionalLight(color,strength);
 l.position.set(x,y,z);scene.add(l);
}
function item(g,m,x,y,z){
 const obj=new T.Mesh(g,typeof m==='number'? new T.MeshStandardMaterial({color:m,roughness:.57}):m);
 obj.position.set(x,y,z);scene.add(obj);return obj;
}
const box=(x,y,z,w,h,d,m)=>item(new T.BoxGeometry(w,h,d),m,x,y,z);
const cylinder=(x,y,z,rad,h,m)=>item(new T.CylinderGeometry(rad,rad,h,64),m,x,y,z);
function room(){
 box(0,-.065,0,5,.13,5,0x394654);
 box(0,1,-1.1,6,2.5,.1,0x293342);
 for(let i=-10;i<=10;i++)box(i*.24,1,-1,.018,2,.07,0x192230);
 for(let i=0;i<8;i++)box(0,.05+i*.25,-1,5,.01,.05,0x20262b);
}
function take(name){
 r.render(scene,cam);shots[name]=r.domElement.toDataURL();
}
function pixels(){
 const data=new Uint8Array(960*640*4);gl.readPixels(0,0,960,640,gl.RGBA,gl.UNSIGNED_BYTE,data);
 return data;
}
function steam(){
 reset();room();
 key(.3,1,-.6,0xffb77a,4);key(-.9,.6,.7,0x9fceeb,2.15);
 const iron=new T.MeshStandardMaterial({color:0x5b625f,roughness:.48,metalness:.37});
 const brass=new T.MeshStandardMaterial({color:0xbf6b35,roughness:.52,metalness:.41});
 for(const x of [-.95,.85]) {
   cylinder(x,.65,-.42,.1,1.7,iron);
   for(const y of [.17,.88])cylinder(x,y,-.42,.13,.085,brass);
 }
 for(const [y,rad,len] of [[.085,.14,.17],[.19,.21,.045],[.23,.16,.05],[.26,.205,.04]]){
   cylinder(-.16,y,.04,rad,len,y===.19||y===.26?brass:iron);
 }
 cylinder(-.16,.282,.04,.145,.01,0x20272c);
 for(let i=0;i<10;i++)cylinder(-.16+.18*Math.sin(i*.628),.29,.04+.18*Math.cos(i*.628),.013,.022,iron);
 // The inclined metal housing and a crossing pipe intersect the moving plume.
 const beam=box(.40,.6,-.063,.76,1.35,.38,0x4a6270);
 beam.rotation.y=-.53;
 const pipe=cylinder(-.69,.73,-.22,.082,1.46,brass);
 pipe.rotation.z=Math.PI/2;pipe.rotation.y=-.33;
 const smoke=new Particles(); scene.add(smoke.mesh);
 const fog=styleOf({},'Steam').layers[0];
 const layer={...fog,shape:'Point',area:0,high:0,lift:0,speed:0,opacity:30,start:490,end:510,varySize:0,varyLife:0};
 for(let i=0;i<19;i++){
   const t=i/18;
   smoke.add(layer,new T.Vector3(-.16+.21*t+.052*Math.sin(t*9),.29+t*.83,.02+.085*Math.sin(t*4.7)),undefined,1,i);
 }
 smoke.configureView(null);
 smoke.tick(.06,0,0);
 setSoftParticles(false);smoke.tick(0,0,0);take('steam-before');const before=pixels();
 setSoftParticles(true);smoke.tick(0,0,0);take('steam-after');const after=pixels();
 const stats={...smoke.contacts.stats};
 setSoftParticles(false);smoke.tick(0,0,0);take('steam-restored');const again=pixels();
 let changed=0,leaks=0;
 for(let i=0;i<before.length;i+=4){
   if(before[i]!==after[i]||before[i+1]!==after[i+1]||before[i+2]!==after[i+2])changed++;
   if(before[i]!==again[i]||before[i+1]!==again[i+1]||before[i+2]!==again[i+2])leaks++;
 }
 return {smoke,changed,leaks,stats};
}
function wax(){
 reset();room();cam.position.set(.1,.59,1.42);cam.lookAt(0,.39,0);
 key(.28,.64,-1,0xffd6a5,5.1);
 const finish=new T.MeshStandardMaterial({color:0xffdeb4,roughness:.59});
 for(const [x,h,z,rad] of [[-.37,.4,.09,.115],[0,.69,-.05,.145],[.34,.29,.15,.139]]) {
  cylinder(x,.026,z,rad+.038,.052,0x9b602b);
  const profile=[[0,0],[rad-.007,0],[rad,.01],[rad,h-.01],[rad-.005,h],[rad*.85,h-.002],[rad*.7,h-.016],[0,h-.025]];
  item(new T.LatheGeometry(profile.map(v=>new T.Vector2(...v)),80),finish,x,.052,z);
  cylinder(x,h+.049,z,.004,.046,0x211512);
  const flame=item(new T.SphereGeometry(.022,28,20),new T.MeshBasicMaterial({color:0xffdea1}),x,h+.108,z);
  flame.scale.y=2.24;flame.rotation.z=-.15;
 }
 take('wax-before');
 studioTransmission(finish,{profile:'candle',strength:86,thickness:4,distance:9,tint:0xff982d,wrap:12});
 take('wax-after');
}
function pane(){
 reset();room();key(.9,1,.5,0xffd0a5,2.2);
 const panel=item(new T.PlaneGeometry(1.4,.92),finish(new LocalReflection(),new T.Color(0xaad7fa),
   {...glazing,scale:6,tint:0x8ab5c6,opacity:24},lighting,false,{value:1.2}),0,.53,.25);
 for(let i=0;i<5;i++){
  const x=(i-2)*.42;
  box(x,.65,-.6,.115,1.38,.12,i%2?0xe99846:0x447692);
  box(x,.95,-.51,.065,.25,.05,new T.MeshBasicMaterial({color:0xffce81}));
 }
 for(const x of [-.72,.72])box(x,.53,.25,.06,1.04,.075,0x8d755c);
 for(const y of [.04,1.02])box(0,y,.25,1.49,.065,.075,0x826b57);
 take('glass-before');
 for(const k of ['wet','thick','fracture'])setWaterGlass(k,true);
 take('glass-after');
}
window.study=async()=>{
 const {smoke,changed,leaks,stats}=steam();
 const count=smoke.count; const timing=await timeSmoke(smoke);
 cam.position.z=6;cam.lookAt(0,.5,0);
 const distant=await timeSmoke(smoke);
 cam.position.z=1.85;cam.lookAt(0,.49,0);
 const layouts=targets(smoke);const lighting=lightSteam(smoke);
 smoke.dispose();
 wax();pane();
 return {timing,distant,layouts,lighting,shots,changed,leaks,stats,count,gl:gl.getError()};
};

// Frozen pose. Timers bracket both eyes including the depth copies. The
// readbacks for the pictures run outside this loop. No compositor or foveation.
async function timeSmoke(smoke){
 const timer=gl.getExtension('EXT_disjoint_timer_query_webgl2');
 const debug=gl.getExtension('WEBGL_debug_renderer_info');
 const gpu=debug && gl.getParameter(debug.UNMASKED_RENDERER_WEBGL);
 const width=1680,height=1760;
 r.setSize(width*2,height);
 const stereo=new T.ArrayCamera([0,1].map(i=>{
  const eye=cam.clone();eye.position.x+=(i-.5)*.064;
  eye.aspect=width/height;eye.updateProjectionMatrix();eye.updateMatrixWorld();
  eye.viewport=new T.Vector4(i*width,0,width,height);
  return eye;
 }));
 const samples=gl.getParameter(gl.SAMPLES);
 const rows=[];
 async function wait(test){
  const start=performance.now();
  while(!test()){
   if(performance.now()-start>5000)throw Error('GPU timed out');
   await new Promise(done=>setTimeout(done,3));
  }
 }
 for(let i=-4;i<20;i++){
  const pending=[];
  for(const on of [false,true,true,false]){
   setSoftParticles(on);
   const t=performance.now();
   smoke.tick(0,0,0);
   const q=timer && gl.createQuery();
   if(timer)gl.beginQuery(timer.TIME_ELAPSED_EXT,q);
   r.render(scene,stereo);
   if(timer)gl.endQuery(timer.TIME_ELAPSED_EXT);
   const cpu=performance.now()-t;
   pending.push({on,cpu,q,calls:r.info.render.calls,...smoke.contacts.stats});
  }
  const sync=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
  gl.flush();
  await wait(()=>gl.getSyncParameter(sync,gl.SYNC_STATUS)===gl.SIGNALED);
  gl.deleteSync(sync);
  if(timer)await wait(()=>pending.every(row=>gl.getQueryParameter(row.q,gl.QUERY_RESULT_AVAILABLE)));
  const disjoint=timer && gl.getParameter(timer.GPU_DISJOINT_EXT);
  for(const row of pending){
   if(timer){
    row.ms=gl.getQueryParameter(row.q,gl.QUERY_RESULT)/1e6;
    gl.deleteQuery(row.q);delete row.q;
   }
   if(i>=0 && !disjoint)rows.push(row);
  }
 }
 const median=a=>{a.sort((a,b)=>a-b);const mid=a.length>>1;return (a[mid]+a[a.length-1-mid])/2};
 function summary(on){
  const subset=rows.filter(row=>row.on===on);
  if(!subset.length || subset.some(row=>row.copies!==(on?2:0)))throw Error('Missing stereo data');
  const {calls,pixels,copies,bytes}=subset[0];
  return {calls,pixels,copies,bytes,frames:subset.length,cpu:median(subset.map(v=>v.cpu)),gpu:timer && median(subset.map(v=>v.ms))};
 }
 r.setSize(960,640);
 return {gpu,samples,width,height,off:summary(false),on:summary(true),rows};
}

function lightSteam(smoke){
 const fill=scene.children.find(c=>c.isHemisphereLight);
 fill.intensity=.3;
 for(const l of scene.children)if(l.isDirectionalLight)l.intensity=0;
 const warm=new T.PointLight(0xff621c,.86,1.5), cool=new T.PointLight(0x4abbff,1.15,1.6);
 warm.position.set(-.26,.34,.22);
 cool.position.set(-.25,1.05,.18);
 scene.add(warm,cool);
 const lights=new ParticleLight().set(fill,null,[warm,cool]);
 setSoftParticles(true);
 const shot=(name,light)=>{
  smoke.lighting=light;smoke.tick(0,0,0);take(name);
 };
 shot('lighting-before');
 shot('lighting-after',lights);
 const {y}=warm.position;
 warm.position.y=cool.position.y;cool.position.y=y;
 shot('lighting-moved',lights);
 cool.position.y=warm.position.y;warm.position.y=y;
 // A synthetic room with two levels of colored irradiance stored in
 // Forge's actual six-face air layout. Time the CPU work separately.
 const place=new PlaceLight();
 const room={key:'test',min:[-1,0,-1],max:[1,1.3,1],pitch:.1,main:0,lamp:[0,1,0],air:[2,2,2],airAt:[0,0,0]};
 const book={mood:'mixed',key:'study',rooms:[room],walls:[1,1,1],furniture:[1,1,1],air:[2,2,12],sheets:[],pieces:[]};
 const air=new Uint8Array(4*8*6);
 for(let i=0;i<48;i++){
  const tint=(i&2)?[.1,.4,.82]:[.7,.15,.04];
  for(let c=0;c<3;c++)air[4*i+c]=Math.round(Math.log2(1+tint[c]/placeLow)*255/placeSpan);
 }
 place.add({book,air,walls:new Uint8Array(4),furniture:new Uint8Array(4)});
 place.show('mixed');
 const baked=new ParticleLight().set(fill,null,[],1,{place,uniforms:{fgRoomOn:{value:true},fgRoomFade:{value:1}}});
 if(baked.at(new T.Vector3(0,.1,0)).r<.4)throw Error('Missing baked tint');
 shot('lighting-baked',baked);
 function cpu(light){
  smoke.lighting=light;
  const times=[];
  for(let j=0;j<13;j++){
   const start=performance.now();
   for(let i=0;i<160;i++)smoke.tick(0,0,0);
   if(j>=2)times.push((performance.now()-start)/160);
  }
  return times.sort((a,b)=>a-b)[5];
 }
 return {cpuMs:{off:cpu(undefined),live:cpu(lights),baked:cpu(baked)}};
}

// Exercise both XR depth attachment layouts against real MSAA framebuffers.
// The XR session itself and the compositor still need the headset.
function targets(smoke){
 const old=r.xr.getBaseLayer;
 const results=[];
 for(const packed of [false,true]){
  const depthTexture=new T.DepthTexture(960,640,packed ? T.UnsignedInt248Type:T.UnsignedIntType,
    undefined,undefined,undefined,T.NearestFilter,T.NearestFilter,1,packed?T.DepthStencilFormat:T.DepthFormat);
  const rt=new T.WebGLRenderTarget(960,640,{stencilBuffer:packed,samples:4,depthTexture,colorSpace:r.outputColorSpace});
  r.setRenderTarget(rt);
  const fbo=gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING);
  r.xr.isPresenting=true;
  r.xr.getBaseLayer=()=>packed?{framebuffer:fbo}:{};
  setSoftParticles(true);
  smoke.tick(0,0,0);
  r.render(scene,cam);
  if(smoke.contacts.stats.copies)throw Error('Sampled unrelated render target');
  rt.isXRRenderTarget=true;
  r.render(scene,cam);
  if(gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING)!==fbo)throw Error('Lost render target');
  const on=smoke.contacts.stats.copies;
  if(on!==1 || gl.getError())throw Error('Failed simulated XR depth copy, packed='+packed+' copies='+on);
  results.push({packed,copies:on});
  r.xr.isPresenting=false;
  r.xr.getBaseLayer=old;
  r.setRenderTarget(null);
  rt.dispose();
 }
 return results;
}
