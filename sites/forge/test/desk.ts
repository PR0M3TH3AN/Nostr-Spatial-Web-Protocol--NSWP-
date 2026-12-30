// The real desk listeners, camera, boxes and handles, with made-up pointers.
import {vi} from "vitest";
import * as T from "three";
import {Forge} from "../src/forge.js";
import {Blockout} from "../src/blockout.js";
import {Overview} from "../src/overview.js";
import {newRecipe} from "../src/voxel/recipe.js";
import {TransformHandles} from "../src/transform-handles.js";

const V=T.Vector3;
export function desk(boxes:T.Box3[]=[],side:64|640=64){
  const group=new T.Group(),view=new Overview(group),camera=new T.PerspectiveCamera(70,1,.1,1000);
  view.active=true;view.side=side;
  camera.position.y=1.5;camera.updateMatrixWorld();
  const canvas={getBoundingClientRect:()=>({left:0,top:0,width:1000,height:1000}),setPointerCapture(){}};
  const r=newRecipe(7,side);
  r.terrain={...r.terrain,baseMm:0,heightMm:0};
  const blockout={penFace:{},standing:Blockout.prototype.standing,holds:Blockout.prototype.holds,soil:()=>0,hiddenFloor:()=>false,
    ranges:boxes.map((bounds,start)=>({bounds,start,end:start+1,inverse:new T.Matrix4(),matrix:new T.Matrix4()})),
    colliders:boxes.map(box=>({box})),sketches:{aim(){return false;}},water:{crags:{hit(){return null;},holds(){return false;}}}};
  const f=Object.assign(Object.create(Forge.prototype),{camera,group,view,blockout,pointed:new T.Ray(),gizmo:new TransformHandles(),
    ray:new T.Raycaster(),kit:{controls:{add(){},run(){}}},renderer:{domElement:canvas,xr:{isPresenting:false}},
    recipe:()=>r,inputBox:new T.Box3(new V(-side/2,-8,-side/2),new V(side/2,24,side/2)),
    kept:[],entering:0,worlds:0,others:0,mode:"off",elevation:{cancel(){}},fx:{current:{kind:"Emitter"},selected:-1},pen:{cancel(){}},building:null,brush:{visible:false},note(){},zoomed(){}});
  const listens:Record<string,Function[]>={};
  vi.stubGlobal("document",{createElement:()=>({getContext:()=>null}),addEventListener(){},querySelector:()=>null});
  vi.stubGlobal("HTMLElement",class {});
  const listen=(key:string,run:Function)=>(listens[key]??=[]).push(run);
  vi.stubGlobal("addEventListener",listen);
  // In a page both are the same: what listens at the window hears the same events.
  vi.stubGlobal("window",{addEventListener:listen,removeEventListener(){}});
  f.listenDesk();
  const send=(type:string,opts={})=>{
    const e={type,target:canvas,composedPath:()=>[canvas],clientX:500,clientY:500,button:0,pointerId:1,
      preventDefault(){this.defaultPrevented=true;},stopPropagation(){},stopImmediatePropagation(){},defaultPrevented:false,...opts};
    for(const listen of listens[type]??[])listen(e);
    return e;
  };
  const eye=()=>group.worldToLocal(camera.position.clone());
  return {f,camera,group,view,eye,send};
}
