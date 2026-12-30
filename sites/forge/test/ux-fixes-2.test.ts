import {expect,it} from "vitest";
import * as T from "three";
import {TransformHandles,type Subject,type Operation} from "../src/transform-handles.js";

function harness(xr=false,axes="xyzrs",above=false){
  const h=new TransformHandles(),parent=new T.Group(),camera=new T.PerspectiveCamera(60,1,.01,100);
  if(xr){parent.scale.setScalar(.04);parent.rotation.y=.5;parent.position.set(1,.4,-.3);}
  // R75 rotates around world Y. Look down onto the XZ ring for an angular drag.
  if(above)camera.up.set(0,0,-1);
  camera.position.copy(parent.localToWorld(above?new T.Vector3(0,5,0):new T.Vector3(0,0,5)));
  camera.lookAt(parent.position);camera.updateMatrixWorld();
  const changes:[Operation,number][]=[],preview:[Operation,number][]=[];
  const s:Subject={parent,center:new T.Vector3(),extent:new T.Vector3(2,1,3),axes,step:50,angle:15,yaw:0,
    commit:(op,v)=>changes.push([op,v]),preview:(op,v)=>preview.push([op,v])};
  h.show(s,camera,xr);
  const span=h.root.children[0].scale.x;
  const ray=(x:number,y:number)=>new T.Ray(camera.position.clone(),parent.localToWorld(above?new T.Vector3(x*span,0,-y*span):new T.Vector3(x*span,y*span,0)).sub(camera.position).normalize());
  return {h,changes,preview,ray,camera,s,span};
}

import {beforeEach,afterEach} from "vitest";
import {scrubNumber} from "../src/studio-controls.js";
import {precision, precisionWords, GripGuard} from "../src/ux-precision.js";
const initial=precision.enabled;
beforeEach(()=>{precision.enabled=true;});
afterEach(()=>{precision.enabled=initial;});
for(const xr of [false,true])for(const op of ["x","size","turn"] as const){
  it("slows only new travel without jumping "+op+(xr?" on the arm":" at a desk"),()=>{
    const {h,ray,span,preview,changes}=harness(xr,"xyzrs",op==="turn"), id=xr?-1:1;
    const aim=(n:number)=>op==="x"?ray(.82+n/(1000*span),0):
      op==="size"?ray(.59+n*.01/Math.SQRT2,.59+n*.01/Math.SQRT2):
      ray(1.22*Math.cos(n*Math.PI/180),1.22*Math.sin(n*Math.PI/180));
    const start=op==="x"?114:op==="size"?21:18;
    const snapped=op==="x"?100:op==="size"?1.2:15;
    expect(h.point(aim(0),id,true)).toBe(true);
    h.move(aim(start),id);
    expect(preview.at(-1)).toEqual([op,snapped]);
    h.move(aim(start),id,true);
    expect(preview.at(-1)).toEqual([op,snapped]);
    h.move(aim(start+40),id,true);
    const fine=op==="size"?1.24:snapped+4;
    expect(preview.at(-1)).toEqual([op,fine]);
    h.move(aim(start+40),id,false);
    expect(preview.at(-1)).toEqual([op,fine]);
    h.move(aim(start+40+(op==="x"?50:15)),id);
    expect(changes).toEqual([]);
    h.end(id);h.end(id);
    expect(changes).toEqual([[op,op==="size"?1.39:fine+(op==="x"?50:15)]]);
  });
}
it("requires an open grip after releasing the trigger even if the handle ended that frame",()=>{
  const guard=new GripGuard();
  expect(guard.blocks(0,true,true)).toBe(true);
  expect(guard.blocks(0,true,false)).toBe(true);
  expect(guard.blocks(1,true,false)).toBe(false);
  expect(guard.blocks(0,false,false)).toBe(false);
  expect(guard.blocks(0,true,false)).toBe(false);
});
it("scrubs one mm per pixel, a tenth with Shift and reverses at the bound",()=>{
  const at=scrubNumber(30,0,-20,20);
  expect([at(18,false),at(18,true),at(8,true),at(8,false),at(77,false),at(76,false)]).toEqual([-12,-12,-13,-13,20,19]);
});
it("formats positions, angles, limits and scale in the visible units",()=>{
  expect(precisionWords(-12," mm")).toBe("−12 mm");
  expect(precisionWords(1250," mm")).toBe("1.25 m");
  expect(precisionWords(-1001," mm")).toBe("−1.001 m");
  expect(precisionWords(-6,"°")).toBe("−6°");
  expect(precisionWords(120,"%")).toBe("120%");
});

import {wristNumber} from "../src/precision-wrist.js";
import {studioNumber} from "../src/studio-controls.js";
it("keeps wrist numbers relative, requests the keypad on a tap and commits once",()=>{
  let fine=false, current=true, x=1250;
  const edits:number[]=[],preview:(number|null)[]=[];
  const slider=studioNumber({id:"fg-studio-adjust-x",label:"Position X"},-4000,4000," mm",()=>x,n=>{edits.push(n);x=n;},{preview:v=>preview.push(v)});
  const start=()=>wristNumber(slider.slider,()=>fine,()=>current,v=>slider.act(v))!;
  const move=start();
  move(-.012,"drag");fine=true;move(-.012,"drag");move(-.032,"drag");fine=false;move(-.032,"drag");
  expect(edits).toEqual([]);
  expect(preview).toEqual([1238,1236]);
  expect(move(-.032,"release")).toBe(false);
  move(-.032,"release");
  expect(edits).toEqual([1236]);
  expect(preview.at(-1)).toBeNull();
  expect(start()(.0002,"release")).toBe(true);
  for(const phase of ["release","cancel"] as const){
    const drop=start();drop(.03,"drag");current=phase==="cancel";drop(.04,phase);
  }
  expect(edits).toEqual([1236]);
  expect(slider.slider!.text!()).toBe("1236 mm");
});

import {withTypedRows} from "../src/slider-steps.js";
import {keepWorldTarget,worldTransform} from "../src/ux-precision.js";
it("scrubs material and effect offsets in mm and keeps their original command units",()=>{
  for(const [id,text] of [["fg-skin-x","1.25 m"],["fg-fx-pos-x","1250 mm"]]){
    const sent:string[]=[];
    const [row,keys]=withTypedRows([{id,label:"Offset",kind:"slider",slider:{
      value:()=>6250,max:()=>10000,text:()=>text},act:v=>{sent.push(v!);}}],()=>true);
    expect(typeof keys.label==="function"?keys.label():keys.label).toBe("Offset (mm)");
    expect(typeof keys.holds==="function"?keys.holds():keys.holds).toBe("1250");
    const edit=wristNumber(row.slider,()=>false,()=>true,v=>row.act(v))!;
    edit(-.012,"drag");
    expect(row.slider!.text!()).toBe("1238 mm");
    edit(-.012,"release");
    keys.act("-12");
    expect(sent).toEqual(["6238","4988"]);
  }
  expect(worldTransform("fg-mat-l-position")).toBe(false);
});
it("rejects a pending move when the selected receiver changes",()=>{
  const f={recipe:()=>null,blockout:{wallTarget:2},fx:{current:{}}};
  const matches=keepWorldTarget(f as never);
  expect(matches()).toBe(true);
  f.blockout.wallTarget=3;
  expect(matches()).toBe(false);
  const again=keepWorldTarget(f as never);
  f.fx.current={};
  expect(again()).toBe(false);
});
