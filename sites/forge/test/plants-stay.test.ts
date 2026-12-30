import * as T from "three";
import {expect,it,vi} from "vitest";
import {original} from "../src/catalog.js";
import {apart,overlap,rankOf,share,type Border} from "../src/level-blend.js";
import {pictures} from "../src/plant-card-worker.js";
import {Planting,treeBudget} from "../src/planting.js";
import {prepareRoots} from "../src/prepared-roots.js";
import {buildPlant} from "../src/tree-worker.js";
import {Visibility} from "../src/visibility.js";
import type {Plant} from "../src/voxel/studio.js";
import {Wind} from "../src/wind.js";

// What a review of the blend found (28 December 2026): plants that were gone while their picture was on its way, two shadows for one tree,
// a level that stayed after the ground had moved, and more triangles than there are to spend after a turn or in a tight group.
const dt=1/72;
const oak:Plant={kind:"oak",form:{fixed:1,style:3},x:0,z:0},own:Plant={kind:"treeA",form:{model:3,fixed:1},x:0,z:0};
const garden={...original,garden:{treeA:{model:3,fixed:1 as const}}};
let design:ReturnType<typeof buildPlant>|undefined,card:ReturnType<typeof pictures>|undefined;
type Inside={borders:Border[];head:T.Vector3;forward:T.Vector3;fadeClock:{value:number};group:T.Group;held:number};
const inside=(p:Planting)=>p as unknown as Inside;
/** The shapes and pictures that the workers send. */
const send=(p:Planting,plants:Plant[],paint=original)=>{
  for(const d of prepareRoots(plants,()=>0,()=>true,paint).designs)
    if(d.kind.startsWith("tree")&&d.kind!=="treefern")p.generated.add(d.key,design??=buildPlant({key:d.key,kind:"treeA",form:d.form}));
    else p.cards.add(d.key,card??=pictures({kind:"oak",form:{style:3}},16));
};
function wood(plants:Plant[],{y=0,paint=original,sent=true}={}){
  const p=new Planting(new T.Group(),new Wind());
  p.apply(plants,()=>y,paint,()=>true);
  if(sent)send(p,plants,paint);
  return p;
}
function look(p:Planting,z:number,yaw=0,y=1.6){
  const camera=new T.PerspectiveCamera(90,1.5,.01,1000);
  camera.position.set(0,y,z);camera.rotation.y=yaw;camera.updateMatrixWorld();
  p.viewer(0,z,false,y,undefined,dt,camera);
  return camera;
}
const drawn=(p:Planting)=>[...p.batches.values()].filter(m=>m.visible&&m.count>0);
/** How much of each level is seen of the plant at `x`, as the graphics program does it, the clock of a late picture included. */
function seen(p:Planting,x=0){
  const {borders,head,forward,fadeClock}=inside(p),out=[0,0,0],at=new T.Vector3();
  for(const m of drawn(p)){
    if(!m.geometry.drawRange.count)continue;
    const level=m.geometry.getAttribute("forgeLevel"),fade=m.geometry.getAttribute("forgeFade");
    for(let i=0;i<m.count;i++){
      at.fromArray(m.instanceMatrix.array,i*16+12);
      if(Math.abs(at.x-x)>.01)continue;
      at.sub(head);at.y=Math.max(at.y,0)+Math.min(at.y+level.getZ(i),0);at.divideScalar(level.getY(i));
      const code=level.getX(i),edge=Math.floor(Math.abs(code)+.5),late=Math.abs(code)%1>.1?Math.max(0,1-(fadeClock.value-fade.getX(i))/.32):0;
      const finer=edge?share(borders[edge],at.length(),rankOf(at.length(),at.dot(forward))):code>0?0:1;
      out[m.userData.detail]+=!edge?late?1-late:1:code>0?finer+(1-finer)*late:(1-finer)*(1-late);
    }
  }
  return out;
}
/** The triangles of all whole and middle shapes that are drawn, in and out of sight. */
const triangles=(p:Planting)=>drawn(p).reduce((n,m)=>n+(m.userData.detail?m.count*m.geometry.index!.count/3:0),0);
const sum=(a:number[])=>a.reduce((x,y)=>x+y);

it("keeps a tree in sight while its picture is on its way, and lets the picture come softly",()=>{
  const p=wood([oak],{sent:false});
  look(p,12);
  for(let z=12;z<=40;z+=.1){look(p,z);expect(seen(p)).toEqual([0,0,1]);}
  // Colour is drawn, not only a shadow.
  expect(drawn(p).filter(m=>m.geometry.drawRange.count>0).reduce((n,m)=>n+m.count,0)).toBe(1);
  send(p,[oak]);
  let last=seen(p);
  for(let i=0;i<40;i++){
    look(p,40);
    const now=seen(p);
    expect(sum(now)).toBeCloseTo(1,6);
    now.forEach((v,k)=>expect(Math.abs(v-last[k])).toBeLessThan(.06));
    last=now;
  }
  expect(last).toEqual([1,0,0]);
  expect(drawn(p)).toHaveLength(1);
});
it("doesn't change a tree at a stroke when its picture comes in the middle of the blend",()=>{
  const p=wood([oak],{sent:false}),there=wood([oak]);
  look(p,12);look(there,12);
  let last=seen(p);
  send(p,[oak]);
  for(let i=0;i<40;i++){look(p,12);const now=seen(p);now.forEach((v,k)=>expect(Math.abs(v-last[k])).toBeLessThan(.06));last=now;}
  expect(last).toEqual(seen(there));
  expect(last[0]).toBeGreaterThan(.2);
});
it("tries a failed picture worker once more and then takes the small pictures itself",async()=>{
  vi.useFakeTimers();
  let made=0;
  vi.stubGlobal("document",{baseURI:"https://forge.test/"});
  vi.stubGlobal("Worker",class{onerror?:(e:object)=>void;constructor(){made++;}postMessage(){setTimeout(()=>this.onerror?.({}),5);}terminate(){}});
  try{
    const {PlantCards}=await import("../src/plant-cards.js"),c=new PlantCards(new T.MeshLambertMaterial());
    // Asked for as soon as it stands somewhere.
    c.plan([{key:"oak",kind:"oak",form:{style:1},count:3}]);
    expect([made,c.taking]).toEqual([1,true]);
    await vi.advanceTimersByTimeAsync(20);
    expect([made,c.has("oak")]).toEqual([2,false]);
    await vi.advanceTimersByTimeAsync(300);
    vi.useRealTimers();
    for(let i=0;i<200&&!c.has("oak");i++){await new Promise(d=>setTimeout(d,25));}
    expect([made,c.has("oak")]).toEqual([2,true]);
  }finally{vi.useRealTimers();vi.unstubAllGlobals();}
},30000);
it("gives every tree one shadow, whichever levels are drawn of it",()=>{
  for(const [tree,ways] of [[own,[10,30,34,50,63,74,90]],[oak,[6,11.5,13,20]]] as const){
    const p=wood([tree]);
    for(const z of ways){
      look(p,z);
      const casts=drawn(p).filter(m=>{
        if(!m.castShadow)return false;
        const shader={vertexShader:T.ShaderLib.depth.vertexShader,fragmentShader:"",uniforms:{}};
        m.customDepthMaterial?.onBeforeCompile(shader as never,undefined as never);
        return !(m.geometry.getAttribute("forgeLevel").getX(0)<0&&shader.vertexShader.includes("forgeLevel.x < 0."));
      });
      expect(casts.length,tree.kind+" at "+z).toBe(1);
    }
  }
  // The holes in its leaves come from its own material.
  const p=wood([own]);look(p,30);
  const middle=drawn(p).find(m=>m.userData.detail===1)!,full=drawn(p).find(m=>m.userData.detail===2)!;
  expect(middle.customDepthMaterial).toBeDefined();
  expect(full.customDepthMaterial).toBeUndefined();
});
it("looks again after a stroke or an Undo has moved the roots, for somebody who stands still too",()=>{
  const plants=[{...oak,scale:20}],p=wood(plants),fresh=wood(plants,{y:5000});
  look(p,.5);look(fresh,.5);
  const before=seen(p);
  expect(before).not.toEqual(seen(fresh));
  p.lift(new Map([[0,5000]]),320);
  // In the very next picture.
  expect(seen(p)).toEqual(seen(fresh));
  p.lift(new Map([[0,0]]),320);
  expect(seen(p)).toEqual(before);
  for(let i=0;i<90;i++)look(p,.5);
  expect(seen(p)).toEqual(before);
});
const grid=(n:number,apart:number,from:number)=>Array.from({length:n*n},(_,i):Plant=>({kind:"treeA",x:Math.round((i%n-(n-1)/2)*apart),z:-from-Math.floor(i/n)*apart}));
it("never draws more triangles than there are, in any picture of a turn",()=>{
  for(const [angle,frames] of [[180,1],[180,36],[90,1],[45,1]]){
    const p=wood(grid(8,3600,4500),{paint:garden});
    for(let i=0;i<90;i++)look(p,0,angle*Math.PI/180);
    for(let k=1;k<=frames+90;k++){
      look(p,0,angle*Math.max(0,1-k/frames)*Math.PI/180);
      expect(triangles(p),angle+" degrees, picture "+k).toBeLessThanOrEqual(treeBudget);
    }
    expect(triangles(p)).toBeGreaterThan(treeBudget*.4);
  }
});
it("never draws more triangles than there are in a tight group, nor changes it while one stands still",()=>{
  const plants=grid(16,2,1),p=wood(plants,{paint:garden});
  look(p,80);look(p,0);
  expect(triangles(p)).toBeLessThanOrEqual(treeBudget);
  for(let i=0;i<90;i++){look(p,0);expect(triangles(p)).toBeLessThanOrEqual(treeBudget);}
  const rows=()=>[...p.batches].map(([key,m])=>[key.slice(-9),m.visible?m.count:0]),rest=rows();
  // Breathing moves a head by millimetres.
  for(let i=0;i<60;i++){look(p,.004*Math.sin(i));expect(rows()).toEqual(rest);}
  // All of them stand there all the same.
  for(const v of plants)expect(sum(seen(p,v.x/1000))).toBeGreaterThan(15.9);
});
it("keeps a tree that a stroke took away inside the triangles until it is gone",()=>{
  const plants=grid(8,3600,4500),p=wood(plants,{paint:garden}),out=plants.slice(0,6),rest=plants.slice(6);
  for(let i=0;i<90;i++)look(p,0);
  expect(p.swap(plants,rest,new Set(out),new Set(),new Map(),()=>0,garden,()=>true,24,64)).toBe(true);
  for(let i=0;i<90;i++){look(p,0);expect(triangles(p)).toBeLessThanOrEqual(treeBudget);}
});
it("shows ground plants at the first look as after a walk",()=>{
  const p=wood([{kind:"fern",x:0,z:0}]);
  look(p,25);
  const first=seen(p);
  look(p,0);look(p,25);
  expect(first).toEqual(seen(p));
  expect(first).toEqual([1,0,0]);
});


/** The same lines as `forgeDot` and the pixel program. trials/forge-level-blend.mjs runs the real ones on a graphics chip. */
const cell=(at:T.Vector3,middle:T.Vector3,head:T.Vector3,pixels:number)=>{
  const ahead=middle.clone().sub(head).normalize(),side=new T.Vector3(-ahead.z,0,ahead.x).normalize(),up=side.clone().cross(ahead),to=at.clone().sub(head),deep=to.dot(ahead);
  const x=Math.floor(to.dot(side)*pixels/deep),y=Math.floor(to.dot(up)*pixels/deep);
  return (((x*4398+y*383)&65535)*13563>>16)&255;
};
it("shows both eyes the same dot at the same point of a leaf or a picture, and never the sky between two levels",()=>{
  // A Quest 3S: about 1150 pixels to a tangent of 1, and the eyes 64 mm apart.
  const pixels=1150,gap=.032;
  for(const [name,d,tall,before] of [["oak",12,5,2.5],["pine",18,5,1.1],["own tree",38,9,3]] as const){
    const head=new T.Vector3(0,1.6,d),middle=new T.Vector3(0,tall/2,0),off=apart(pixels,gap,tall,Math.hypot(d,0));
    for(const mix of [.2,.5,.8]){
      const [keeps,comes]=overlap(mix,off),fine=Math.floor(keeps*256+.5),coarse=Math.floor(comes*256+.5);
      let through=0,n=0,differ=0;
      const eyes=[-gap,gap].map(x=>new T.Vector3(x,1.6,d));
      for(let i=0;i<4096;i++){
        // A leaf in front of the stem. Its dot is asked for where each eye's own ray meets it.
        const leaf=new T.Vector3((i%64-31.5)*.031,tall/2+(Math.floor(i/64)-31.5)*.029,before),both=eyes.map(eye=>{
          const ray=leaf.clone().sub(eye),hit=eye.clone().addScaledVector(ray,(before-eye.z)/ray.z),behind=eye.clone().addScaledVector(ray,(0-eye.z)/ray.z);
          const here=cell(hit,middle,head,pixels),there=cell(behind,middle,head,pixels);
          n++;if(here>=fine&&there<coarse)through++;
          return here;
        });
        if(both[0]!==both[1])differ++;
      }
      // The two rays meet at the leaf, but for the last digits of the sums.
      expect(differ/4096,name).toBeLessThan(.002);
      expect(through/n,`${name} ${mix}`).toBeLessThan(.015);
    }
  }
  // Along one and the same ray every pixel belongs to exactly one level.
  expect(overlap(.3,0)).toEqual([.3,.3]);
});
it("counts what is drawn while the eyes look, too",()=>{
  const p=wood(grid(8,3600,4500),{paint:garden}),v=new Visibility(),camera=look(p,0),g=inside(p).group;
  g.updateMatrixWorld();v.begin(g,camera);
  for(const m of drawn(p))m.onBeforeRender(undefined as never,undefined as never,camera,undefined as never,undefined as never,undefined as never);
  expect(triangles(p)).toBeLessThanOrEqual(treeBudget);
  for(const m of drawn(p))m.onAfterRender(undefined as never,undefined as never,camera,undefined as never,undefined as never,undefined as never);
  v.end(g);
});
