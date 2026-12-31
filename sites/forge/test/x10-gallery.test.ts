import "../place-switches.js";
import {expect,it} from "vitest";
import {guardPlace,guardScene} from "../bake-place-scene.js";
import {roomBoxes} from "../src/room-bounce.js";
import {boxTracer,shapeTracer} from "../src/room-share-bake.js";
import {reaching} from "../src/place-keys.js";

it("lights both motors and the walk behind the rail from a real ceiling tube within 24 lamps",async()=>{
  const {b,studio}=await guardScene(),job=await guardPlace();
  expect(studio.lights).toHaveLength(24);
  const i=studio.lights.findIndex(l=>l.y<-3500&&l.z<-26700);
  expect(i).toBeGreaterThanOrEqual(0);
  const bulb=job.lamps[i], [x,y,z]=bulb.at;
  expect(bulb.half).toBeDefined();
  expect(bulb.power).toEqual([1,1]);
  expect(reaching(job)[13]).toContain(i);
  const tube=studio.models!.find(a=>a.model.parts[0].name==="Housing")!.poses.find(p=>p.x===Math.round(x*1000)&&p.z===Math.round(z*1000))!;
  expect(b.floor(x,z,tube.y/1000+.08,-Infinity)).toBeCloseTo(tube.y/1000,3);
  expect(tube.y+tube.liftMm!+45*tube.scale/100).toBeCloseTo(-3500,0);
  const wall=boxTracer(roomBoxes(job.boxes)),part=shapeTracer(job.shapes.triangles);
  for(const [u,v,w] of [[8.045,-5.65,-28.165],[10.715,-5.65,-28.165],[6.3,-6.3,-29.35],[13.2,-6.3,-29.35]]){
    const d=Math.hypot(u-x,v-y,w-z);
    expect(d).toBeLessThan(bulb.range);
    for(const blocked of [wall,part])expect(blocked(x,y,z,(u-x)/d,(v-y)/d,(w-z)/d,d),String(u)).toBe(false);
  }
  const lab=job.lamps.filter(l=>l.at[0]>3&&l.at[0]<5&&l.at[2]<-5&&l.at[2]>-12);
  expect(lab).toHaveLength(1);
  expect(lab[0].half).toBeDefined();
  expect(lab[0].at[2]).toBeCloseTo(-8.4);
});
