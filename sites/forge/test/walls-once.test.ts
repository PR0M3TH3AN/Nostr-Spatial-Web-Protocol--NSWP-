import "../place-switches.js";
import {expect,it,vi} from "vitest";
import * as T from "three";
import {x10} from "../src/x10-spots.js";
import {Landscape} from "../src/landscape.js";
import {RoomView} from "../src/room-view.js";
vi.hoisted(()=>{vi.stubGlobal("__roomFittings",true);vi.stubGlobal("__questTour",true);});

// Offline, one sample per pixel. The sealed seen trial additionally captures
// the actual GPU commands, including terrain, moving props and shader cuts.
const W=640,H=900;
function raster(eye:T.Camera) {
  const z=new Uint32Array(W*H).fill(0xffffff),owners=new Int32Array(W*H);
  const vp=new T.Matrix4().multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse);
  const totals={triangles:0,raw:0,depth:0,color:0,seen:0};
  let owner=0,pre=false,wall=false;
  function scan(a:T.Vector4,b:T.Vector4,c:T.Vector4) {
    const x=(v:T.Vector4)=>(1+v.x/v.w)*W/2,y=(v:T.Vector4)=>(1+v.y/v.w)*H/2;
    const ax=x(a),ay=y(a),bx=x(b),by=y(b),cx=x(c),cy=y(c);
    const dx=bx-ax,dy=by-ay,ex=cx-ax,ey=cy-ay,area=dx*ey-dy*ex;
    if(area<1e-10)return;
    const x0=Math.ceil(Math.min(ax,bx,cx)-.5),x1=Math.floor(Math.max(ax,bx,cx)-.5);
    const y0=Math.ceil(Math.min(ay,by,cy)-.5),y1=Math.floor(Math.max(ay,by,cy)-.5);
    const za=a.z/a.w,zb=(b.z/b.w-za)/area,zc=(c.z/c.w-za)/area;
    for(let j=y0;j<=y1;j++)for(let i=x0;i<=x1;i++){
      const u=i+.5-ax,v=j+.5-ay,s=u*ey-v*ex,t=v*dx-u*dy;
      if(s<0||t<0||s+t>=area)continue;
      if(wall)totals.raw++;
      const k=i+j*W,d=Math.round((1+za+zb*s+zc*t)*0xffffff/2);
      if(d>z[k])continue;
      z[k]=d;
      if(!pre)owners[k]=owner;
      if(wall)pre?totals.depth++:totals.color++;
    }
  }
  function triangle(a:T.Vector4,b:T.Vector4,c:T.Vector4){
    let p=[a,b,c];
    for(const axis of ["x","y","z"] as const)for(const s of [-1,1]){
      const dist=(v:T.Vector4)=>v.w+s*v[axis];
      if(p.every(v=>dist(v)>=0))continue;
      const next:T.Vector4[]=[];
      let prev=p.at(-1)!,d=dist(prev);
      for(const v of p){
        const e=dist(v);
        if((d<0)!==(e<0))next.push(prev.clone().lerp(v,d/(d-e)));
        if(e>=0)next.push(v);
        prev=v;d=e;
      }
      if(next.length<3)return;
      p=next;
    }
    for(let i=2;i<p.length;i++)scan(p[0],p[i-1],p[i]);
  }
  function draw(m:T.InstancedMesh,kind:number,depth=false){
    pre=depth;wall=kind!==0;
    const g=m.geometry,attr=g.attributes,idx=g.index,p=attr.position,edge=attr.edgeRadius;
    const n=idx?.count??p.count,at=(i:number)=>idx?idx.getX(i):i;
    if(wall)totals.triangles+=n/3*m.count;
    const mat=new T.Matrix4(),size=new T.Vector3(),pt=new T.Vector3();
    const corners=Array.from({length:p.count},()=>new T.Vector4());
    for(let slot=0;slot<m.count;slot++){
      m.getMatrixAt(slot,mat);
      size.setFromMatrixScale(mat);
      mat.premultiply(m.matrixWorld).premultiply(vp);
      owner=kind?kind*100000+((m as any).wallSlots?.[slot]??slot)+1:0;
      for(let k=0;k<p.count;k++){
        pt.fromBufferAttribute(p,k);
        if(edge){
          const step=edge.getY(slot)<0, end=pt.x<0?edge.getY(slot):edge.getZ(slot);
          const inset=new T.Vector3().fromBufferAttribute(attr.edgeInset,k),axis=Math.abs(inset.x)>.5?"x":"z";
          const move=new T.Vector3().setScalar(edge.getX(slot));
          if(step){if(Math.abs(inset.y)>.5)move.x=move.z=0;}
          else move[axis]+=end;
          pt.add(inset.multiply(move).divide(size));
        }
        corners[k].set(pt.x,pt.y,pt.z,1).applyMatrix4(mat);
      }
      for(let k=0;k<n;k+=3)triangle(corners[at(k)],corners[at(k+1)],corners[at(k+2)]);
    }
  }
  return {draw,owners,totals};
}

it("X10 walls preserve both eyes' winning instance at all nine stops",async()=>{
  const drawing=await (await import("../place-levels.js")).levelRecipe("guard");
  const {scene,model,b,models,studio}=await (await import("../bake-place-scene.js")).placeScene(drawing);
  const recipe=(await import("../src/library.js")).checked(drawing);
  b.primeRoomDepth();
  const plan=new Landscape(1280);
  plan.refreshChannels(studio);
  b.water.rebuild(plan,studio.paint?.water??"Lagoon");
  const water=model.children.find(m=>m.name==="forge-water")!;
  const full=(water as T.Mesh).geometry;
  expect(full.index?.count).toBe(77040);
  const room=new RoomView(),eyes=[new T.PerspectiveCamera(90,W/H,.05,500),new T.PerspectiveCamera(90,W/H,.05,500)];
  const pair=new T.ArrayCamera(eyes),renderer={shadowMap:{render(){}},getDrawingBufferSize:(v:T.Vector2)=>v.set(W*2,H)} as T.WebGLRenderer;
  const {boxes,near,cap:roof}=b.roomBatches!;
  expect(b.coatings.maps.cut).toBe(false);
  for(const wall of [boxes,near.mesh,roof]){
    expect(wall.material).toMatchObject({depthTest:true,depthWrite:true,depthFunc:T.LessEqualDepth,
      transparent:false,alphaToCoverage:false,alphaTest:0,blending:T.NormalBlending});
  }
  expect(near.mesh.geometry.attributes.edgeRadius).toBeDefined();
  const run=(on:boolean)=>{
    room.wallsOnce=on;
    room.begin(renderer,scene,model,pair,b,recipe);
    const list=model.children.filter((m:any)=>m.isInstancedMesh && m.visible&&m.count);
    const get=(m:T.InstancedMesh)=>list.find((o:any)=>o===m||o.wallSource===m) as T.InstancedMesh|undefined;
    const flat=get(boxes),round=get(near.mesh),cap=get(roof);
    const objects=list.filter(o=>o.name.startsWith("forge-object-")&&!(o as any).material.transparent) as T.InstancedMesh[];
    const wet=water.visible,waterCount=(water as T.Mesh).geometry.drawRange.count;
    renderer.shadowMap.render([],scene,pair);
    expect((water as T.Mesh).geometry).toBe(full);
    expect(model.children).toContain(boxes);
    const result=eyes.map(eye=>{
      const r=raster(eye);
      for(const m of objects)r.draw(m,0);
      const driver={
        getRenderTarget:()=>null,xr:{isPresenting:true},info:{render:{frame:1}},
        renderBufferDirect:(_c:T.Camera,_s:T.Scene,_g:T.BufferGeometry,m:T.Material,o:T.InstancedMesh)=>{
          expect(m.colorWrite).toBe(false);
          r.draw(o,o===round?3:2,true);
        }
      } as unknown as T.WebGLRenderer;
      for(const [o,kind] of [[cap,1],[flat,2],[round,3]] as const){
        if(!o)continue;
        const m=o.material as T.Material,group=new T.Group();
        o.onBeforeRender(driver,scene,eye,o.geometry,m,group);
        m.onBeforeRender(driver,scene,eye,o.geometry,o,group);
        r.draw(o,kind);
      }
      for(const id of r.owners)if(id)r.totals.seen++;
      return r;
    });
    return {wet,waterCount,result,objects:objects.length,slots:[cap?.count,flat?.count,round?.count]};
  };
  let control=0;
  for(const spot of x10){
    const head=new T.Vector3(spot.x,spot.y+1.6,spot.z);
    b.viewer(head);models.viewer(head);scene.updateMatrixWorld();
    eyes.forEach((eye,i)=>{eye.rotation.y=spot.yaw*Math.PI/180;eye.position.set((i-.5)*.063,0,0).applyQuaternion(eye.quaternion).add(head);eye.updateMatrixWorld();});
    for(let i=0;i<32;i++){room.begin(renderer,scene,model,pair,b,recipe);room.end();}
    const before=run(false),after=run(true);
    const sum=(a:typeof before)=>Object.keys(a.result[0].totals).map(k=>a.result.reduce((n,r)=>n+r.totals[k as keyof typeof r.totals],0));
    console.log("DEPTH",spot.id,after.wet,before.objects,before.slots,after.slots,sum(before),sum(after));
    for(let i=0;i<2;i++)expect(before.result[i].owners.every((n,j)=>n===after.result[i].owners[j]),spot.id).toBe(true);
    expect(before.wet).toBe(true);
    if(spot.id==="flooded"||spot.id==="control")expect(after.wet).toBe(spot.id==="flooded");
    if(spot.id==="flooded")expect(after.waterCount).toBe(1750*3);
    if(spot.id==="control"){
      control=sum(before)[0]-sum(after)[0];
      expect(sum(before)[3]-sum(after)[3]).toBeGreaterThan(400000);
      expect(sum(after)[3]).toBe(sum(after)[4]);
    }
    if(["yard","road","mountain"].includes(spot.id))expect(sum(after)).toEqual(sum(before));
  }
  expect(control).toBeGreaterThan(10000);
  const head=new T.Vector3(3.34,1.6,.89);
  const check=()=>{
    b.viewer(head);models.viewer(head);scene.updateMatrixWorld();
    const before=run(false),after=run(true);
    for(let i=0;i<2;i++)expect(before.result[i].owners.every((n,j)=>n===after.result[i].owners[j])).toBe(true);
  };
  for(const angle of [Math.PI/2,0]){
    for(const [i,e] of eyes.entries()){
      e.rotation.y=angle;e.position.set((i-.5)*.063,0,0).applyQuaternion(e.quaternion).add(head);e.updateMatrixWorld();
    }
    check();
  }
  const i=room.stats.room,blocks=studio.blocks.slice(),block=blocks[i]!;
  expect(block.type).toBe("room");
  blocks[i]={...block,cuts:[{on:"-Z",depth:-block.thickness,points:[[1200,800],[3900,800],[3900,2100],[1200,2100]]}]};
  const old=b.roomGeometry.parts;
  b.apply({...studio,blocks});
  expect(b.roomGeometry.parts).not.toBe(old);
  check();
  expect(room.stats.openings).toBeGreaterThan(0);
  b.apply(studio);
  check();
},30000);
