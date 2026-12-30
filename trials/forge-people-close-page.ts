import * as T from "three";
import {chrFlat} from "../packages/sdk/src/characters/index.js";
import {ChrActor} from "../sites/forge/src/character-course.js";
import {ChrBatch} from "../sites/forge/src/character-draw.js";
import {chrExample,type ChrName} from "../sites/forge/src/character-examples.js";
import {chrRequest} from "../sites/forge/src/character-quest.js";
import {farIds} from "../sites/forge/src/far-sheet.js";
import {FineWalls} from "../sites/forge/src/surface-detail.js";
import {OTHERS,torch} from "../sites/forge/src/flashlight-shader.js";

const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
renderer.setSize(1280,640);
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=T.PCFShadowMap;
renderer.setScissorTest(true);
document.body.appendChild(renderer.domElement);
const scene=new T.Scene(), camera=new T.PerspectiveCamera(54,1,.025,40);
const floor=new T.Mesh(new T.PlaneGeometry(20,20).rotateX(-Math.PI/2),new T.MeshPhongMaterial({color:0x787468}));
floor.receiveShadow=true;
const sky=new T.HemisphereLight(0xf0f5ff,0xa39788),sun=new T.DirectionalLight(0xffe8cc);
sun.position.set(-3,5,3);
sun.castShadow=true;
sun.shadow.mapSize.set(1024,1024);
Object.assign(sun.shadow.camera,{left:-1.8,right:1.8,bottom:-1.7,top:2,near:.1,far:20});
sun.shadow.normalBias=.004;
const room=new T.PointLight(0xffbf8a,.65,6);
room.position.set(-1,1.8,-1);
scene.add(floor,sun,sky,room);
for(let i=0;i<3;i++){
  const fill=new T.PointLight(0xffe1c2,.1,5);
  fill.position.set(i-1,2,1);
  scene.add(fill);
}
// The shared flashlight shader with three visible beams. The other-holder
// path uses no private shadow tile. The sun still casts the body's shadow.
const beams=[0,-1,1].map(()=>{
  const lamp=new T.SpotLight(0xffffff,1,torch.far,torch.half,0,OTHERS);
  lamp.penumbra=1;
  scene.add(lamp,lamp.target);
  return lamp;
});
const walls=new FineWalls();
const ready=walls.begin().then(()=>{
  if(!walls.uniforms.fineSheet.value)throw Error("Missing cloth sheets");
  return farIds;
});
let batches:ChrBatch[]=[],id="",distance=2;
const face=new T.Vector3(),body=new T.Vector3();
async function choose(who:string) {
  for(const b of batches)b.dispose();
  const worker=new Worker("./figure-worker.js",{type:"module"});
  const f=await chrRequest(worker,who).finally(()=>worker.terminate());
  id=who;
  const name=(who==="wolf"?"dog":who==="mara"||who==="tobin"?"villager":who) as ChrName;
  const a=new ChrActor(chrExample(name,f));
  a.ground=chrFlat;
  for(let i=0;i<40;i++)a.pose.step(a.root,1/72,a.ground,a.input);
  batches=[new ChrBatch([a],null),new ChrBatch([a])];
  batches[1].wear(walls);
  for(const b of batches){
    b.begin();
    b.bindings[0].solve(0);
    b.draw(0,0);
    b.finish();
  }
  const head=a.pose.joints[a.pose.rig.bones.findIndex(j=>j.name==="head")]?.at;
  const animal=id==="dog"||id==="wolf";
  face.set(head?.x??0,head?.y??f.height*.88,head?.z??0);
  face.y+=animal?.025:id==="spider"?.005:.045;
  face.z+=animal?.09:.045;
  body.set(0,f.height*.53,0);
}
function draw(d:number,night:boolean) {
  const animal=id==="dog"||id==="wolf"||id==="spider";
  const away=T.MathUtils.clamp((d-.5)/1.5,0,1);
  const focus=face.clone().lerp(body,away),theta=animal?.62+away*.45:.27;
  camera.position.set(Math.sin(theta),animal?.19:.04,Math.cos(theta)).normalize().multiplyScalar(d).add(focus);
  camera.lookAt(focus);
  scene.background=new T.Color(night?0x222635:0xbad2e3);
  sun.intensity=night?.04:2.3;
  sky.intensity=night?.22:1.4;
  beams.forEach((lamp,i)=>{
    lamp.visible=night;
    lamp.position.copy(camera.position);
    lamp.position.x+=[-.15,-.92,.98][i];
    lamp.position.y+=[.085,.42,-.08][i];
    lamp.target.position.copy(focus);
    lamp.intensity=i===0?2.1*d*d:.34;
  });
  batches.forEach((b,i)=>{
    renderer.setViewport(640*i,0,640,640);
    renderer.setScissor(640*i,0,640,640);
    scene.add(b.group);
    renderer.render(scene,camera);
    b.group.removeFromParent();
  });
}
Object.assign(window,{people:{ready,choose,async walk({light,meters}:{light:string;meters:number}){
  const start=distance;
  for(let i=1;i<=3;i++){
    await new Promise(requestAnimationFrame);
    draw(T.MathUtils.lerp(start,meters,i/3),light==="flashlight");
  }
  distance=meters;
  return {id,meters,light,before:batches[0].triangles,after:batches[1].triangles};
}}});
