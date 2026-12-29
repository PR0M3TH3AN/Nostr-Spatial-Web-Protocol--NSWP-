// Fittings inspection only. No world, storage, relay, or save path.
import * as T from "three";
import {LocalReflection} from "./local-reflection.js";
import {geometry,material,texture} from "./vehicle-material.js";
import {cabPanes,glassChoices,sorted} from "./vehicle-glass.js";
import {Choices,type Edit} from "./vehicle-commands.js";
import type {Reply,Request} from "./vehicle-worker.js";
import type {BufferSet} from "./vehicle-skin.js";
import {views} from "./vehicle-views.js";

const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
const canvas=renderer.domElement,stage=document.getElementById("stage")!;
stage.appendChild(canvas);
const scene=new T.Scene(),cam=new T.PerspectiveCamera(31,1,.015,220),room=new LocalReflection();
const worker=new Worker("./vehicle-worker.js",{type:"module"});
const waiting=new Map<number,{resolve:(data:Reply)=>void,reject:(e:Error)=>void}>();
let next=0;
worker.onmessage=({data:{id,error,result}})=>{
  const pending=waiting.get(id);
  if(error)pending?.reject(Error(error));else pending?.resolve(result);
  waiting.delete(id);
};
worker.onerror=e=>{for(const p of waiting.values())p.reject(Error(e.message));waiting.clear();};
function prepare<T extends Reply>(request:Request){
  return new Promise<Reply>((resolve,reject)=>{
    const id=++next;waiting.set(id,{resolve,reject});worker.postMessage({id,request});
  }) as Promise<T>;
}
const pause=()=>new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
let longest=0,longTask=0;
if(PerformanceObserver.supportedEntryTypes.includes("longtask")){
  new PerformanceObserver(list=>{
    for(const e of list.getEntries())longTask=Math.max(longTask,e.duration);
  }).observe({type:"longtask",buffered:true});
}
function measure<T>(work:()=>T){
  const start=performance.now(),value=work();
  longest=Math.max(longest,performance.now()-start);
  return value;
}
type Body=Extract<Reply,{maps:Uint8Array[]}>;
type Site=Extract<Reply,{lot:unknown}>;
type Glazing=Extract<Reply,{map:Uint8Array}>;
const choices=new Choices(),parts=new Map<number,T.Mesh<T.BufferGeometry,T.RawShaderMaterial>>();
function put(id:number,source:BufferSet){
  let mesh=parts.get(id);
  if(mesh){mesh.geometry.dispose();mesh.geometry=geometry(source);}
  else{
    mesh=new T.Mesh(geometry(source),material(id,room));
    mesh.frustumCulled=false;scene.add(mesh);parts.set(id,mesh);
  }
  return mesh;
}
let body:Body,site:Site,glass:Glazing,level=-1,card=-1;
let maps:T.DataTexture[]=[],glassMap:T.DataTexture|undefined,flat:T.DataTexture|undefined;
let prior=choices.value,frames=0,stereo=false,view="front",hour=0,mode=0;
const quad:BufferSet={p:new Float32Array([-2.8,-1.64,0,2.8,-1.64,0,2.8,3.96,0,-2.8,3.96,0]),
 n:new Float32Array([0,0,1,0,0,1,0,0,1,0,0,1]),uv:new Float32Array([0,0,1,0,1,1,0,1]),index:new Uint32Array([0,1,2,0,2,3])};
async function detail(tier:number){
  if(level===tier)return;
  const changed=(level===0)!==(tier===0)||!maps.length;
  if(changed){
    for(const m of maps)m.dispose();
    maps=(tier===0?body.maps:body.middle).map(texture);
    for(const m of maps){await pause();measure(()=>renderer.initTexture(m));}
  }
  const mesh=measure(()=>put(0,body.levels[Math.min(2,tier)]));
  ["baseSheet","detailSheet","finishSheet"].forEach((name,i)=>mesh.material.uniforms[name].value=maps[i]);
  level=tier;
}
async function refresh(){
  const state=choices.value;
  if(!body||prior.wear!==state.wear||prior.model!==state.model){
    body=await prepare<Body>({job:"age",wear:state.wear,model:state.model});
    level=-1;card=-1;
    for(const m of maps)m.dispose();maps=[];
  }
  if(!glass||state.glass!==prior.glass||state.site!==prior.site){
    const panes=state.site==="van"?cabPanes():[site[state.site].pane];
    glass=await prepare<Glazing>({job:"glass",panes,glass:{...state.glass,wiper:state.site==="van"}});
    const pane=put(1,{...glass.geo,index:glass.geo.index.slice()});
    pane.material.uniforms.thickness.value=panes[0].thickness;
    glassMap?.dispose();glassMap=texture(glass.map);pane.material.uniforms.detailSheet.value=glassMap;
    if(state.site!=="van")put(6,site[state.site].shell);
  }
  if(prior.site!==state.site||prior.model!==state.model)view=state.site==="van"?"front":state.site;
  prior=state;
  await show(view,hour,mode);
}
function draw(){
  const pane=parts.get(1)!;
  if(pane.visible){
    const order=pane.geometry.index!;
    sorted(glass,cam.position.toArray(),order.array as Uint32Array);
    order.needsUpdate=true;
  }
  const count=stereo?2:1;
  const w=canvas.width/count,h=canvas.height;
  renderer.setScissorTest(true);
  for(let i=0;i<count;i++){
    const eye=stereo?cam.clone():cam;
    if(stereo)eye.translateX(i?.032:-.032);
    renderer.setViewport(i*w,0,w,h);renderer.setScissor(i*w,0,w,h);
    renderer.render(scene,eye);
  }
  renderer.setScissorTest(false);frames++;
}
async function show(name:string,time=0,style=0){
  if(!(name in views))throw Error("Unknown view");
  view=name;hour=time;mode=style;
  const [pos,target,fov]=views[name];
  renderer.setSize(innerWidth,innerHeight);
  cam.position.set(...pos);cam.lookAt(...target);
  cam.aspect=innerWidth/innerHeight/(stereo?2:1);cam.fov=fov??31;
  cam.updateProjectionMatrix();
  const distance=Math.hypot(pos[0],pos[2]),state=choices.value;
  const tier=state.model?0:distance>40?3:distance>20?2:distance>=9?1:0;
  const building=state.site!=="van";
  if(!building)await detail(tier);
  if(state.model&&parts.has(0)){
    const box=new T.Box3().setFromBufferAttribute(parts.get(0)!.geometry.getAttribute("position") as T.BufferAttribute);
    const span=box.getSize(new T.Vector3()).length();
    const center=box.getCenter(new T.Vector3());
    cam.position.set(.56,.28,.71).normalize().multiplyScalar(2.1*span).add(center);
    cam.lookAt(center);
  }
  if(tier===3&&!building){
    const i=(8+Math.round(4*Math.atan2(pos[0],pos[2])/Math.PI))%8;
    if(i!==card){
      const billboard=put(7,quad);
      flat?.dispose();flat=texture(body.cards[i]);
      billboard.material.uniforms.baseSheet.value=flat;
      billboard.rotation.y=Math.atan2(pos[0],pos[2]);card=i;
    }
  }
  for(const [id,m] of parts){
    m.visible=id===6?building:id===0?!building&&tier<3:id===7?!building&&tier===3:
      id===1?!state.model&&(building||tier<2)&&!style:!style&&(!building||id!==3)&&(!state.model||id===4);
    m.material.uniforms.hour.value=time;
    m.material.uniforms.own.value=!!state.model;
    m.material.uniforms.mode.value=style;
    m.material.wireframe=style===2;
  }
  scene.background=style?new T.Color(style===2?0x17202a:0x9b9b98):null;
  await pause();measure(draw);
}
function stats(){
  let triangles=0,draws=0,samplers=0;
  for(const id of [0,1,6,7]){
    const m=parts.get(id);
    if(m?.visible){triangles+=m.geometry.index!.count/3;draws++;}
  }
  const gl=renderer.getContext();
  for(const program of renderer.info.programs??[]){
    const p=program.program as WebGLProgram;
    let units=0;
    for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){
      const u=gl.getActiveUniform(p,i)!;
      if(u.type===gl.SAMPLER_2D||u.type===gl.SAMPLER_CUBE)units+=u.size;
    }
    samplers=Math.max(samplers,units);
  }
  const textures=[...maps,glassMap,flat].filter(t=>!!t);
  return {view,frames,stereo,triangles,draws,samplers,dense:body.dense,
    sceneDrawsPerEye:renderer.info.render.calls,longestMeasuredSectionMs:longest,longestObservedTaskMs:longTask,
    textureBytes:textures.reduce((sum,t)=>{for(let n=t!.image.width;n>=1;n>>=1)sum+=4*n*n;return sum;},0)};
}
const panel=document.createElement("div"),notice=document.createElement("div");
panel.style.cssText="position:absolute;bottom:12px;left:12px;background:#172220ec;color:white;padding:12px;border-radius:10px;font:16px system-ui";
stage.append(panel);panel.append(notice);
let busy=false;
async function edit(cmd:Edit){
  if(busy)throw Error("Still preparing the last change.");
  busy=true;notice.textContent="Preparing…";
  const before=choices.value;
  try{choices.edit(cmd);await refresh();notice.textContent="";}
  catch(e){choices.value=before;notice.textContent=String(e);throw e;}
  finally{busy=false;for(const [key,input] of sliders)input.value=String(choices.value.wear[key]);}
}
const row=(name:string)=>{const line=document.createElement("div");line.append(name+" ");panel.append(line);return line;};
function button(line:HTMLElement,label:string,action:()=>void){
  const b=document.createElement("button");b.textContent=label;b.onclick=action;
  b.style.cssText="padding:10px 13px;margin:4px 2px;min-height:44px;font:inherit;cursor:pointer;border:0;border-radius:6px";
  line.append(b);
}
const sliders=new Map<"rust"|"dirt"|"overgrown",HTMLInputElement>();
function controls(){
  const pick=row("Look at");
  for(const s of ["van","inn","cabin"] as const)button(pick,s,()=>{
    if(s===choices.value.site&&!choices.value.model)void show(s==="van"?"front":s);
    else void edit({do:"Inspect",site:s});
  });
  const file=document.createElement("input");
  file.type="file";file.accept=".json";
  file.onchange=async ()=>{
    const item=file.files?.[0];if(!item||busy)return;
    try{
      const {model}=await prepare<Extract<Reply,{model:unknown}>>({job:"open",file:item});
      await edit({do:"Make it old",model});
      amounts.hidden=false;
    }catch(error){notice.textContent=String(error);}
    file.value="";
  };
  button(pick,"My model",()=>file.click());
  button(pick,"Closer",()=>void show(choices.value.site==="van"?"glass":choices.value.site));
  const line=row("Glass");
  for(const look of glassChoices)button(line,look,()=>void edit({do:"Glass",look}));
  row("Drag on the cracked pane to move the impact.");
  const old=row("");
  const amounts=row("");amounts.hidden=true;
  button(old,"Make it old",()=>{amounts.hidden=!amounts.hidden;});
  button(old,"Undo",()=>void edit({do:"Undo"}));
  for(const key of ["rust","dirt","overgrown"] as const){
    const label=document.createElement("label"),input=document.createElement("input");
    input.type="range";input.min="0";input.max="1";input.step=".01";input.value=String(choices.value.wear[key]);
    sliders.set(key,input);input.style.height="38px";input.style.verticalAlign="middle";
    input.onchange=()=>void edit({do:"Make it old",wear:{[key]:+input.value}});
    label.append(key[0].toUpperCase()+key.slice(1),input);amounts.append(label);
  }
}
const ray=new T.Raycaster();
function hit(e:PointerEvent){
  if(busy||stereo||!parts.get(1)?.visible)return;
  ray.setFromCamera(new T.Vector2(2*e.clientX/innerWidth-1,1-2*e.clientY/innerHeight),cam);
  const uv=ray.intersectObject(parts.get(1)!)[0]?.uv;
  if(uv&&uv.x>=0&&uv.x<=1)return uv.toArray();
}
const marker=document.createElement("div");
marker.style.cssText="position:fixed;pointer-events:none;border:2px solid white;width:28px;height:28px;border-radius:50%;box-shadow:0 0 3px black";
marker.hidden=true;stage.appendChild(marker);
function move(e:PointerEvent){
  marker.hidden=!hit(e);marker.style.left=e.clientX-16+"px";marker.style.top=e.clientY-16+"px";
}
canvas.onpointerdown=e=>{if(hit(e)){canvas.setPointerCapture(e.pointerId);move(e);}};
canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId))move(e);};
canvas.onlostpointercapture=()=>marker.hidden=true;
canvas.onpointerup=e=>{
  if(!canvas.hasPointerCapture(e.pointerId))return;
  const point=hit(e);
  if(point)void edit({do:"Crack point",point});
};
async function main(){
  notice.textContent="Preparing survey van…";
  site=await prepare<Site>({job:"site"});
  for(const [i,g] of [site.lot.ground,site.lot.grass,site.lot.sky,site.lot.trees].entries()){
    await pause();measure(()=>put(2+i,g));
  }
  await refresh();controls();notice.textContent="";
  Object.assign(window,{vehicle:{show,edit,stats,
    async review(twoEyes:boolean){panel.hidden=true;stereo=twoEyes;await show("front");},
    sheet(i:number){
      const target=document.createElement("canvas");target.width=target.height=2048;
      const ctx=target.getContext("2d")!,im=ctx.createImageData(2048,2048);
      im.data.set(body.maps[i]);
      for(let j=3;j<im.data.length;j+=4)im.data[j]=255;
      ctx.putImageData(im,0,0);return target.toDataURL();
    }
  }});
  addEventListener("resize",()=>{if(!busy)void show(view,hour,mode);});
}
main().catch(e=>{notice.textContent=String(e);throw e;});
