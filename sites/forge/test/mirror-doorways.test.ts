import "../place-switches.js";
import * as T from "three";
import { afterEach, expect, it, vi } from "vitest";
import { RoomView, Rooms, type Cell } from "../src/room-view.js";
import { waterWindows, reflectedWindow } from "../src/water-windows.js";
import { PlaneMirror } from "../src/mirror-plane.js";
import { surroundInputs } from "../src/mirror-light.js";
import { stillBank } from "../src/surroundings.js";
import { Landscape, waterHeight } from "../src/landscape.js";
import { x10 } from "../src/x10-spots.js";
import { fieldReader } from "../src/voxel/field.js";
import { BankCamera } from "../src/mirror-capture.js";

afterEach(()=>vi.restoreAllMocks());

it("never loses a water ray from either eye in 72 headings at each X10 stop", async () => {
  const recipe=await (await import("../place-levels.js")).levelRecipe("guard");
  const {scene,model,b,studio}=await (await import("../bake-place-scene.js")).placeScene(recipe);
  const field=fieldReader((await import("../src/library.js")).checked(recipe));
  const plan=new Landscape(1280);
  plan.refreshChannels(studio);
  const level=studio.sea!/1000,room=new RoomView(),mirror=new PlaneMirror(surroundInputs());
  mirror.inside=()=>room;
  const eyes=[0,1].map(()=>new T.PerspectiveCamera(90,1680/1760,.05,500)),pair=new T.ArrayCamera(eyes);
  const renderer={xr:{isPresenting:true,getCamera:()=>pair},shadowMap:{render(){}},getDrawingBufferSize:(v:T.Vector2)=>v.set(3360,1760)} as unknown as T.WebGLRenderer;
  let windows:T.Box2[]|undefined;
  const capture={plane:(...args:Parameters<BankCamera["plane"]>)=>{
    windows=args[8];return {calls:1,triangles:1};
  }} as unknown as BankCamera;
  scene.updateMatrixWorld();
  const {plans,parts}=b.roomGeometry;
  // Independent of the room graph. Test the actual slabs with gates wide open.
  const slabs=parts.filter(p=>!p.detail&&!p.optional&&!p.ramp&&!p.stringer&&!p.sliding)
    .map(p=>p.box.clone().applyMatrix4(plans[p.index]!.matrix));
  const ray=new T.Ray(),hit=new T.Vector3(),point=new T.Vector3();
  const dirs:T.Vector3[]=[];
  for(let i=-24;i<=24;i++)for(let j=1;j<=24;j++)dirs.push(new T.Vector3(i/24,-j/24,.5).unproject(eyes[0]!).normalize());
  const rows:Record<string,number[]>={},misses:string[]=[];
  const geo=new T.BufferGeometry(),mat=new T.MeshBasicMaterial(),group=new T.Group();
  let now=performance.now();
  vi.spyOn(performance,"now").mockImplementation(()=>now);
  for(const {id,x,y,z} of x10){
    const head=new T.Vector3(x,y+1.6,z),bank=stillBank(level,320,head,(u,v)=>waterHeight(plan,u,v))!;
    const near=slabs.filter(box=>box.distanceToPoint(head)<27).sort((a,b)=>a.distanceToPoint(head)-b.distanceToPoint(head));
    const sees=(eye:T.Camera)=>dirs.some(d=>{
      ray.origin.copy(eye.position);
      ray.direction.copy(d).applyQuaternion(eye.quaternion);
      const t=(level-eye.position.y)/ray.direction.y;
      ray.at(t,point);
      const area=bank.surface!;
      if(t<=0||Math.hypot(point.x-area.x,point.z-area.z)>area.radius+.3)return false;
      if(near.some(box=>ray.intersectBox(box,hit)&&hit.distanceToSquared(ray.origin)<t*t))return false;
      if(field(point.x*1000,level*1000,point.z*1000)<0)return false;
      return Math.abs(waterHeight(plan,point.x*1000,point.z*1000)-level*1000)<1;
    });
    let drawn=0,required=0;
    // Let the amortized room finder warm on a full turn. Sample the next
    // turn at 200 ms intervals to count settled decisions independently.
    for(let step=-360;step<360;step+=5){
      now+=200;
      const deg=(step+360)%360;
      eyes.forEach((eye,i)=>{
        eye.rotation.y=deg*Math.PI/180;
        eye.position.set((i-.5)*.064,0,0).applyQuaternion(eye.quaternion).add(head);
        eye.updateMatrixWorld();
      });
      room.begin(renderer,scene,model,pair,b);
      room.end();
      windows=undefined;
      mirror.clear();
      mirror.schedule(renderer,bank,capture,b,model,[]);
      scene.onBeforeRender(renderer,scene,pair,geo,mat,group);
      if(step<0)continue;
      const visible=eyes.map(sees),must=visible.some(Boolean);
      visible.forEach((wet,i)=>{
        if(wet&&(!mirror.count || windows?.[i]?.isEmpty()))misses.push(id+" "+deg+" eye "+i);
      });
      if(must)required++;
      if(mirror.count)drawn++;
    }
    rows[id]=[drawn,required];
  }
  console.log("doorways",JSON.stringify(rows));
  expect(misses).toEqual([]);
  expect(rows.flooded![1]).toBeGreaterThan(0);
  for(const id of ["yard","road","mountain"])expect(rows[id]![0],id).toBe(72);
  for(const id of ["lab","control","plant","corridor"])expect(rows[id]![0],id).toBe(0);

  // Both objects hit the old mirror frustum. Only the central object can
  // reflect into this opening. Inspect actual BankCamera submissions.
  const camera=new BankCamera(),target=new T.WebGLRenderTarget(768,768);
  const reflected=new T.PerspectiveCamera(90,1,.05,100);
  reflected.position.y=level-1;reflected.updateMatrixWorld();
  const projection=reflected.projectionMatrix.clone();
  const vp=projection.clone().multiply(reflected.matrixWorldInverse);
  const opening=[[-.25,-4],[.25,-4],[.25,-5],[-.25,-5]].map(([x,z])=>new T.Vector3(x,level,z));
  const window=reflectedWindow([opening],.056,vp,reflected,768,768);
  const stones=[0,8].map(x=>{
    const stone=new T.Mesh(new T.BoxGeometry(.1,.1,.1),mat);
    stone.name="forge-object-stone";stone.position.set(x,level+1,-10);model.add(stone);
    return stone;
  });
  const submitted:number[][]=[];
  const r={autoClear:true,autoClearColor:true,autoClearDepth:true,xr:{},shadowMap:{},
    getRenderTarget(){},getActiveCubeFace(){},getActiveMipmapLevel(){},setRenderTarget(){},
    getClearColor(){},getClearAlpha(){},setClearColor(){},info:{render:{},autoReset:true},
    render(s:T.Scene){submitted.push(stones.flatMap((stone,i)=>s.children.some(o=>(o as T.Mesh).geometry===stone.geometry)?[i]:[]));}};
  const pool={x:0,y:level+.09,z:-4,radius:22,surface:{id:-2,x:0,z:-4,radius:22,river:false}};
  for(const crop of [undefined,[window],undefined])camera.plane(r as unknown as T.WebGLRenderer,target,[reflected],pool,b,model,[],true,crop);
  expect(submitted).toEqual([[0,1],[0],[0,1]]);
  expect(reflected.projectionMatrix).toEqual(projection);
  camera.dispose();target.dispose();mirror.dispose();
});

it("catches a moving gate through two openings, keeps the last glimpse briefly and crops only the mirror",()=>{
  const scene=new T.Scene(),model=new T.Group(),effects=new T.Group();
  scene.add(model);model.add(effects);effects.name="forge-effects";
  const gate=new T.Mesh(new T.BoxGeometry(),new T.MeshLambertMaterial());
  gate.name="forge-gate";gate.scale.set(2,3,.1);gate.position.set(0,1,-2);effects.add(gate);
  const v=(x:number,y:number,z:number)=>new T.Vector3(x,y,z);
  const cell=(z:number,next:Cell|null):Cell=>({
    box:new T.Box3(v(-2,0,z),v(2,3,z+4)),block:-z,floor:0,
    holes:[{axis:"z",far:false,min:v(-.5,0,z),max:v(.5,2,z),next}],
  });
  const first=cell(-2,cell(-6,null)),mat=new T.Matrix4();
  const rooms=new Rooms({parts:[],plans:[,,{matrix:mat,inverse:mat}]} as never,[]);
  const bank={x:0,y:-.91,z:-12,radius:2,surface:{x:0,z:-12,radius:8,id:-2,river:false}};
  const mirrors=new PlaneMirror(surroundInputs());
  const left=new T.PerspectiveCamera(90,1,.05,100),right=left.clone();
  left.position.set(-.032,1.6,0);right.position.set(.032,1.6,0);
  left.rotation.y=Math.PI;
  const eyes=[left,right],pair=new T.ArrayCamera(eyes);
  pair.updateMatrixWorld();eyes.forEach(e=>e.updateMatrixWorld());
  mirrors.inside=()=>({mirrorWindows:()=>waterWindows(rooms,first,model,eyes,bank,.056)} as RoomView);
  const renderer={xr:{isPresenting:true,getCamera:()=>pair},getDrawingBufferSize:(v:T.Vector2)=>v.set(3360,1760)} as unknown as T.WebGLRenderer;
  const plane=vi.fn((..._args:Parameters<BankCamera["plane"]>)=>({calls:1,triangles:1}));
  let now=0;
  vi.spyOn(performance,"now").mockImplementation(()=>now);
  const frame=(x:number,ms:number)=>{
    now=ms;gate.position.x=x;scene.updateMatrixWorld();
    mirrors.clear();
    mirrors.schedule(renderer,bank,{plane} as unknown as BankCamera,{} as never,model,[]);
    scene.onBeforeRender(renderer,scene,pair,new T.BufferGeometry(),new T.MeshBasicMaterial(),new T.Group());
    return mirrors.count;
  };
  expect(frame(0,0)).toBe(0);
  expect(frame(.94,10)).toBe(2); // A crack in just the right eye.
  const [a,b]=plane.mock.calls[0]![8]!;
  expect(a!.isEmpty()).toBe(true);
  expect(b!.isEmpty()).toBe(false);
  expect(b!.max.x-b!.min.x).toBeLessThan(2);
  expect(frame(2,20)).toBe(2);
  expect(plane).toHaveBeenCalledTimes(2); // Same head pose, more water.
  expect(frame(0,30)).toBe(2);
  expect(frame(0,121)).toBe(0);
  expect(frame(2,122)).toBe(2);
  expect(plane).toHaveBeenCalledTimes(4);
});
