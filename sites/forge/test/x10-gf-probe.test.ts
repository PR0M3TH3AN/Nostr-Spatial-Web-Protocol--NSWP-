import "../place-switches.js";
import {it} from "vitest";
import {guardPlace} from "../bake-place-scene.js";
import {roomKeys,reaching} from "../src/place-keys.js";
import {levelRecipe} from "../place-levels.js";
import {boxTracer,shapeTracer} from "../src/room-share-bake.js";
import {roomBoxes} from "../src/room-bounce.js";
it("reads guard",async()=>{
 const r=await levelRecipe("guard"),s=r.studio!,job=await guardPlace(r);
 console.log(JSON.stringify(s.blocks.flatMap((p,i)=>p.z+p.d>=7950&&p.z<=9000?[[i,p.type,p.x,p.y,p.z,p.w,p.h,p.d,p.tint]]:[]))+"\n");
 const reach=reaching(job),keys=roomKeys(job);
 console.log(s.models!.find(a=>a.model.parts[0].name==="Housing")!.poses.map(p=>[p.x,p.y,p.z,p.liftMm]));
 const box=boxTracer(roomBoxes(job.boxes)),mesh=shapeTracer(job.shapes.triangles);
 console.log(JSON.stringify({blocks:s.blocks.length,copies:s.models!.flatMap(a=>a.poses).length,keys})+"\n");
 console.log(reach.map((a,i)=>a.includes(11)?i:null));
});
