import {it,expect} from "vitest";
import {roomPlan,wallName,pointedOpening} from "../src/room-plan.js";
import {lakeside} from "../src/lakeside.js";
import {sockets} from "../src/voxel/joints.js";
import {toPlan} from "../src/voxel/frame.js";

it("keeps the door below the diagram for either room",()=>{
  const s=lakeside().studio!,ports=sockets(s.blocks,s.joints);
  for(const [i,b] of s.blocks.slice(0,2).entries()){
    const plan=roomPlan(b,260,144,ports[i]);
    const entry=plan.find(p=>p.on===(b.door??"+Z"))!;
    expect(entry.mid.y).toBe(Math.max(...plan.map(e=>e.mid.y)));
    expect(entry.bays[0].window).toBe(false);
    expect(plan.find(p=>p.on==="-Z")!.bays[0].window).toBe(true);
    expect(wallName(b,"-Z")).toBe("Wall with the window");
  }
});
it("fits an opening at a point in a turned wall",()=>{
  const b=lakeside().studio!.blocks[0];b.frame={angle:4500,x:0,z:0};
  const p=toPlan(b.frame,-4800,-1700);
  const at={x:p.x/1000,y:1.55,z:p.z/1000};
  expect(pointedOpening(b,"-X",at,false)).toMatchObject({offset:800,sill:850});
  expect(pointedOpening(b,"-X",at,true)).toMatchObject({offset:800,sill:0});
});
