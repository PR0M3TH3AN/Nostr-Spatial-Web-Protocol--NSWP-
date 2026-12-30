import {afterAll,expect,it,vi} from "vitest";
import * as T from "three";
import {Workshop} from "../src/fx.js";
import {van} from "../src/quest-models.js";
import {site} from "../src/fx-data.js";
import {surveyGlass} from "../src/van-glass.js";
import {roomScene} from "../../../trials/forge-room-scene.mjs";

vi.hoisted(()=>{
  vi.stubGlobal("__readSurveyVan",true);
  vi.stubGlobal("__surveyVan",true);
});
afterAll(()=>vi.unstubAllGlobals());

// Drive the production effects tick, including its idle path, with a renderer
// that records the cube faces and lighting state instead of needing WebGL.
function scene(yard=false){
  const state=van().recipe.studio!;
  if(yard){
    const lot=roomScene(930).studio,shed=lot.blocks[0];
    Object.assign(state,lot,{lights:[],blocks:[{...shed,x:-12500,z:-5200},{...shed,x:6700,z:-3500},
      {...shed,x:-2800,z:-22200},{...shed,x:-12500,z:-5200,y:3300}]});
  }
  const uniforms={fgRoomOn:{value:true},fgRoomIndirect:{value:true}};
  const b={state,settling:false,coatings:{shade:{rooms:{uniforms}}},atmosphere:{},waterMarks:[],captureObjects:()=>[],
    wind:{vector:{value:new T.Vector3()}},water:{sky:state.sky,spray:{rebuild(){}},ribbons:{paths:new Map()}}};
  const model=new T.Group(),fx=new Workshop(model,b as any,{transient(){},tick(){}} as any,{} as any);
  const draws:boolean[][]=[];
  const renderer={xr:{enabled:true},shadowMap:{enabled:true},getRenderTarget:()=>null,
    getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,setRenderTarget(){},clear(){},
    render(){draws.push([this.xr.enabled,this.shadowMap.enabled,uniforms.fgRoomOn.value,uniforms.fgRoomIndirect.value]);}};
  const eye=new T.Vector3(0,1.6,4);
  const frames=(n=144,playing=true)=>{
    for(let i=0;i<n;i++)fx.tick(1/72,renderer as any,eye,false,playing,()=>false);
  };
  fx.apply(true);
  expect(fx.list).toHaveLength(0);
  expect(fx.probe.status).toBe("Queued");
  return {b,state,model,fx,eye,frames,renderer,uniforms,draws};
}

it.each(["tour","yard"])("finishes one local reflection without effects in the %s, then tracks the table",name=>{
  const {fx,frames,model,draws,renderer,uniforms}=scene(name==="yard");
  const glass=surveyGlass(fx.probe);
  frames();
  expect([fx.probe.status,fx.probe.faces,glass.uniforms.roomReady.value]).toEqual(["Baked",6,true]);
  expect(glass.uniforms.roomCube.value?.isCubeTexture).toBe(true);
  expect(draws).toEqual(Array(6).fill([false,false,false,false]));
  expect([renderer.xr.enabled,renderer.shadowMap.enabled,uniforms.fgRoomOn.value,uniforms.fgRoomIndirect.value])
    .toEqual([true,true,true,true]);
  model.position.x=3;
  frames(1,false);
  expect(glass.uniforms.roomInverse.value.elements[12]).toBe(-3);
  expect(draws).toHaveLength(6);
  glass.dispose();
  fx.probe.schedule();
});

it("respects settling, prefers the authored site and clears the last parked reflection",()=>{
  const {fx,state,b,frames,draws}=scene();
  b.settling=true;
  frames(90,false);
  expect(draws).toHaveLength(0);
  b.settling=false;
  frames(90,false);
  expect(draws).toHaveLength(6);
  const first=state.vans![0];
  expect(fx.probe.uniforms.roomCentre.value.y).toBeCloseTo(first.y/1000+1.65);
  state.vans=[{...first,x:4500}];
  fx.apply(false);
  frames(90,false);
  expect(fx.probe.uniforms.roomCentre.value.x).toBeCloseTo(4.5);
  state.effects=[{...site("Probe"),x:1800}];
  fx.apply(false);
  frames(90,false);
  expect(fx.probe.uniforms.roomCentre.value.x).toBeCloseTo(1.8);
  delete state.effects;
  delete state.vans;
  fx.apply(false);
  frames();
  expect(fx.probe.uniforms.roomCube.value).toBeNull();
  expect(draws).toHaveLength(18);
});

it("covers the windshield at the visited van and keeps one cube through a tie or a nearby stop",()=>{
  const {fx,state,eye,frames,draws}=scene(),glass=surveyGlass(fx.probe);
  const {roomReady,roomAuto,roomCentre,roomExtent}=glass.uniforms;
  const margin=(x:number)=>{
    const p=new T.Vector3(x+.37,1.635,2.204).sub(roomCentre.value),e=roomExtent.value;
    return Math.min(e.x-Math.abs(p.x),e.y-Math.abs(p.y),e.z-Math.abs(p.z));
  };
  state.vans=[-12,12,20].map(x=>({x:x*1000,y:0,z:0,yaw:0}));
  fx.apply(true);
  eye.x=12;
  frames();
  expect([roomReady.value,roomAuto.value,draws.length]).toEqual([true,false,6]);
  expect(margin(12)).toBeGreaterThan(0);
  eye.x=20;
  frames();
  expect(margin(20)).toBeGreaterThan(0);
  for(let i=0;i<144;i++){eye.x=i%2?.05:-.05;frames(1);}
  expect(draws).toHaveLength(6);
  eye.x=-12;
  frames();
  expect(margin(-12)).toBeGreaterThan(0);
  expect(draws).toHaveLength(12);
  state.effects=[{...site("Probe"),x:12000}];
  fx.apply(false);
  frames();
  expect(roomCentre.value.x).toBe(12);
  expect(draws).toHaveLength(18);
  glass.dispose();
  fx.probe.schedule();
});

it("uses the table detail eye and leaves a pending outdoor capture alone during a room visit",()=>{
  const {fx,state,eye,frames,draws,renderer}=scene();
  state.vans=[-12,12].map(x=>({x:x*1000,y:0,z:0,yaw:0}));
  fx.apply(true);
  eye.x=12;
  frames();
  const u=fx.probe.uniforms;
  expect(u.roomExtent.value.x-Math.abs(12.37-u.roomCentre.value.x)).toBeCloseTo(15.63);
  const tableEye=new T.Vector3(-12,1.6,4);
  const table=(n:number)=>{
    for(let i=0;i<n;i++)fx.tick(1/72,renderer as any,eye,true,false,()=>false,undefined,undefined,tableEye);
  };
  table(34);
  expect(draws).toHaveLength(8);
  fx.probe.auto={dispose(){}} as NonNullable<typeof fx.probe.auto>;
  frames();
  expect(draws).toHaveLength(8);
  fx.probe.endRoom();
  table(100);
  expect(u.roomCentre.value.x).toBe(-12);
  expect(draws).toHaveLength(12);
  fx.probe.schedule();
});
