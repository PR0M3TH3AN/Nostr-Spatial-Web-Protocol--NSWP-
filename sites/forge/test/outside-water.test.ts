import "../place-switches.js";
import * as T from "three";
import {expect,it,vi} from "vitest";
import {RoomView} from "../src/room-view.js";
import {Landscape,waterHeight} from "../src/landscape.js";
import {x10} from "../src/x10-spots.js";
import {stillBank} from "../src/surroundings.js";
import {PlaneMirror} from "../src/mirror-plane.js";
import {surroundInputs} from "../src/mirror-light.js";
import {checked} from "../src/library.js";

vi.hoisted(()=>{vi.stubGlobal("__roomFittings",true);vi.stubGlobal("__questTour",true);});

it("counts actual uncached outdoor mirror requests through a full X10 turn",async()=>{
  const recipe=checked(await (await import("../place-levels.js")).levelRecipe("guard"));
  const {scene,model,b,studio}=await (await import("../bake-place-scene.js")).placeScene(recipe);
  const plan=new Landscape(1280);plan.refreshChannels(studio);b.water.rebuild(plan,studio.paint?.water??"Lagoon");
  const eyes=[0,1].map(()=>new T.PerspectiveCamera(90,1680/1760,.05,500)),pair=new T.ArrayCamera(eyes);
  const renderer={xr:{isPresenting:true,getCamera:()=>pair},shadowMap:{render(){}},getDrawingBufferSize:(v:T.Vector2)=>v.set(3360,1760)} as unknown as T.WebGLRenderer;
  const room=new RoomView(),mirror=new PlaneMirror(surroundInputs());
  mirror.inside=()=>room;
  const geo=new T.BufferGeometry(),mat=new T.MeshBasicMaterial(),group=new T.Group();
  const capture={plane:()=>({calls:1,triangles:1})};
  mirror.measure="smaller";
  const rows:Record<string,number[]>={};
  scene.updateMatrixWorld();
  for(const {id,x,y,z} of x10.slice(6)){
    const head=new T.Vector3(x,y+1.6,z),bank=stillBank(studio.sea!/1000,320,head,(u,v)=>waterHeight(plan,u,v))!;
    b.viewer(head);scene.updateMatrixWorld();
    let mirrors=0,sheets=0,prepared=0,ms=0;
    for(let step=-1800;step<360;step+=5){
      eyes.forEach((eye,i)=>{eye.rotation.y=step*Math.PI/180;eye.position.set((i-.5)*.064,0,0).applyQuaternion(eye.quaternion).add(head);eye.updateMatrixWorld();});
      const t=performance.now();
      mirror.clear();mirror.schedule(renderer,bank,capture as never,b,model,[],recipe,()=>{if(step>=0)prepared++;});
      scene.onBeforeRender(renderer,scene,pair,geo,mat,group);
      room.begin(renderer,scene,model,pair,b,recipe);
      if(step>=0){
        if(mirror.count)mirrors++;
        if(model.children.some(m=>m.name==="forge-water"&&m.visible))sheets++;
      }
      room.end();
      if(step>=0)ms+=performance.now()-t;
    }
    rows[id]=[mirrors,sheets,prepared];
    console.log(id,"ms per heading",ms/72);
    const changed={...recipe,edits:[...recipe.edits]};
    expect(room.mirrorWindows(model,eyes,b,bank,changed)).toBeUndefined();
    expect(room.mirrorWindows(model,eyes,b,bank,recipe)?.pieces).toEqual([[],[]]);
    expect(b.water.stillSheet?.visible).toBe(true);
  }
  console.log("OUTSIDE",rows);
  for(const id of ["yard","road","mountain"]){
    expect(rows[id]![0],id).toBe(0);
    expect(rows[id]![2],id).toBe(0);
  }
  expect(rows.road![1]).toBeGreaterThan(0);
  expect(rows.road![1]).toBeLessThan(72);
});
