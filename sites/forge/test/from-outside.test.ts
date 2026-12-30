import "../place-switches.js";
import * as T from "three";
import {expect,it,vi} from "vitest";
import {RoomView,Rooms} from "../src/room-view.js";
import {ViewInstances} from "../src/visibility.js";
import {x10} from "../src/x10-spots.js";
vi.hoisted(()=>{vi.stubGlobal("__roomFittings",true);vi.stubGlobal("__questTour",true);});

it("compares the eye lists at every real X10 stop",async()=>{
  const {scene,model,b,models}=await (await import("../bake-place-scene.js")).guardScene();
  const sky=new T.Mesh(new T.BoxGeometry(1,1,1));
  sky.name="forge-daylight";sky.frustumCulled=false;scene.add(sky);
  const eyes=[0,1].map(()=>new T.PerspectiveCamera(90,640/900,.05,500)),pair=new T.ArrayCamera(eyes);
  const renderer={shadowMap:{render(){}},getDrawingBufferSize:(v:T.Vector2)=>v.set(3360,1760)} as T.WebGLRenderer;
  const room=new RoomView(),view=new T.FrustumArray();
  const all=model.children.filter(o=>o instanceof ViewInstances&&o.name.startsWith("forge-object-")) as ViewInstances[];
  for(const spot of x10){
    const {id,x,y,z}=spot,head=new T.Vector3(x,y+1.6,z);
    b.viewer(head);models.viewer(head);scene.updateMatrixWorld();
    eyes.forEach((eye,i)=>{eye.rotation.y=spot.yaw*Math.PI/180;eye.position.set((i-.5)*.063,0,0).applyQuaternion(eye.quaternion).add(head);eye.updateMatrixWorld();});
    view.setFromArrayCamera(pair);
    const active=all.filter(o=>o.visible&&o.count&&o.intersectsFrustum(view));
    const run=(on:boolean)=>{
      room.fromOutside=on;
      const frame=()=>{room.begin(renderer,scene,model,pair,b);room.end();};
      for(let i=0;i<64;i++)frame();
      const start=performance.now();
      for(let i=0;i<128;i++)frame();
      const ms=(performance.now()-start)/128;
      room.begin(renderer,scene,model,pair,b);
      const shown=active.filter(o=>o.visible);
      const triangles=shown.reduce((n,o)=>n+o.count*(o.geometry.index?.count??o.geometry.attributes.position!.count)/3,0);
      const result={draws:shown.length*2,triangles:triangles*2,sky:sky.visible,ms:+ms.toFixed(3)};
      room.end();
      expect(active.every(o=>o.visible)).toBe(true);
      return result;
    };
    const before=run(false),after=run(true);
    console.log(id,before,after);
    if(id==="flooded"){
      const rooms=new Rooms(b.roomGeometry,b.state.blocks),cell=rooms.at(head)!;
      console.log(JSON.stringify(cell));
      for(const hole of cell.holes)console.log("next",JSON.stringify(rooms.behind(cell.block,hole)));
      expect.soft(after.sky).toBe(false);
    }
    if(id==="road")expect.soft(after.draws).toBeLessThan(before.draws*.75);
  }
});
