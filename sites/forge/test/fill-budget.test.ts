import { expect, it, vi } from "vitest";
import * as T from "three";
import { Beam, BeamLight, type BeamShape } from "../src/beam.js";
import { LightPool, lit, type Triangles } from "../src/light-pool.js";
import { mirrorEye } from "../src/mirror-plane.js";
import { BankCamera, mirrorScissor } from "../src/mirror-capture.js";

vi.mock("../src/quest-budget.js", async importOriginal => ({
  ...await importOriginal<typeof import("../src/quest-budget.js")>(), questBudget: true,
}));
const v=(x:number,y:number,z:number)=>new T.Vector3(x,y,z);
const eye=(pitch=0,roll=0,offset=0)=>{
  const source=new T.PerspectiveCamera(90,1260/1320,.05,500),reflected=source.clone();
  source.position.set(offset,1.6,0);
  source.rotation.set(pitch,.4,roll);
  source.updateMatrixWorld();
  source.projectionMatrix.elements[8]=offset*4;
  source.projectionMatrix.elements[9]=offset*3;
  mirrorEye(source,reflected,new T.Matrix4(),0,1.12);
  return reflected;
};

it("keeps every ray that can reach the mirror clip plane in either asymmetric eye",()=>{
  const width=1072,height=560;
  expect(mirrorScissor([eye(),eye()],width,height,-.001)?.w).toBe(284);
  for(const pitch of [-.6,0,.3])for(const roll of [-.35,0,.3,Math.PI]){
    const eyes=[eye(pitch,roll,-.032),eye(pitch,roll,.032)],crop=mirrorScissor(eyes,width,height,-.001);
    if(!crop)continue;
    const misses=[];
    for(const [side,camera] of eyes.entries()){
      const origin=new T.Vector3().setFromMatrixPosition(camera.matrixWorld);
      for(let y=0;y<=40;y++)for(let x=0;x<=40;x++){
        const point=v(x/20-1,y/20-1,.5).unproject(camera);
        const u=(side+x/40)*width/2,b=y*height/40;
        if(point.y>origin.y&&(u<crop.x||u>crop.x+crop.z||b<crop.y||b>crop.y+crop.w))misses.push([side,u,b]);
      }
    }
    expect(misses).toEqual([]);
  }
  const wet=eye();wet.matrixWorld.elements[13]=.2;
  expect(mirrorScissor([wet],width,height,-.001)).toBeUndefined();
  const door=new T.Box2(new T.Vector2(-.5,-.5),new T.Vector2(.5,.5));
  expect(mirrorScissor([wet,wet],width,height,-.001,[new T.Box2(),door])?.toArray()).toEqual([666,136,276,288]);
});

it("clears before the mirror crop and restores render state if the scene throws",()=>{
  const bank=new BankCamera(),target=new T.WebGLRenderTarget(1072,560),old=target.scissor.clone();
  const collect=vi.spyOn(bank as any,"collect").mockImplementation(()=>{});
  const events:string[]=[];
  const r={autoClear:true,autoClearDepth:true,autoClearColor:true,xr:{enabled:true},shadowMap:{enabled:true},
    getRenderTarget(){},getActiveCubeFace(){},getActiveMipmapLevel(){},setRenderTarget(){},
    getClearColor(){},getClearAlpha(){},setClearColor(){},info:{render:{},autoReset:true},
    clear(){events.push("clear "+target.scissorTest);},
    render(){events.push("render "+target.scissorTest+" "+this.autoClear);throw new Error("lost");}};
  try{
    const b={coatings:{},water:{lamps:{uniforms:{waterRoof:{value:new T.Vector2(1,-1)}}}}};
    expect(()=>bank.plane(r as unknown as T.WebGLRenderer,target,[eye(),eye()],
      {x:0,y:.09,z:0,radius:10},b as never,new T.Group(),[])).toThrow("lost");
    expect(events).toEqual(["clear false","render true false"]);
    expect([target.scissorTest,r.autoClear,r.xr.enabled,r.shadowMap.enabled]).toEqual([false,true,true,true]);
    expect(target.scissor).toEqual(old);
  }finally{collect.mockRestore();target.dispose();bank.dispose();}
});

it("keeps every lit receiver sample and all seven air samples for each shape",()=>{
  const floor:Triangles=add=>{
    const a=v(-4,0,-4),b=v(-4,0,4),c=v(4,0,4),d=v(4,0,-4);
    add(a,b,c);add(a,c,d);
  };
  const common={from:v(0,3,0),along:v(0,-1,0),length:3.1};
  const shapes:BeamShape[]=[
    {...common,kind:"cone",lens:.05,angle:.3},
    {...common,kind:"tube",half:v(0,0,.55),thick:.05,angle:.62,ends:.16},
    {...common,kind:"shaft",across:v(.6,0,0),up:v(0,0,.25)},
  ];
  for(const shape of shapes){
    const light=new BeamLight(shape,{color:0xffffff,air:1,dust:1,soft:.3,mask:"bars"},new T.Box3(v(-4,0,-4),v(4,3,4)));
    const pool=new LightPool(light,"brighten",1.5,floor),beam=new Beam(light);
    try{
      const material=beam.air.material;
      expect(material.defines.STEPS).toBe(7);
      expect(material.fragmentShader).toContain("beamMasked(q,2.2)");
      expect(material.vertexShader).toContain("flat out vec3 beamOrigin");
      expect(material.fragmentShader).toContain("flat in vec3 beamOrigin");
      expect(lit(light,floor).positions).toHaveLength(18);
      const points=pool.mesh.geometry.getAttribute("position"),pieces:T.Triangle[]=[];
      for(let i=0;i<points.count;i+=3)pieces.push(new T.Triangle().setFromAttributeAndIndices(points,i,i+1,i+2));
      expect(pieces.reduce((a,t)=>a+t.getArea(),0)).toBeLessThan(12);
      const misses=[];
      for(let i=-60;i<=60;i++)for(let j=-60;j<=60;j++){
        const p=v(i/25,0,j/25),q=light.at(p);
        if(Math.max(Math.abs(q.x),Math.abs(q.y))<=1&&!pieces.some(t=>t.containsPoint(p)))misses.push(p);
      }
      expect(misses).toEqual([]);
    }finally{pool.dispose();beam.dispose();}
  }
});
