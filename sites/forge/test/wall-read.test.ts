import { expect, it } from "vitest";
import { CloseUp } from "../src/surface-close.js";
import { FineWalls } from "../src/surface-detail.js";
import { pumpPaint } from "../src/catalog.js";
import { nearGain } from "../src/near-reach.js";
import { readFileSync } from "node:fs";

const smoothstep=(a:number,b:number,x:number)=>{
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)));
  return t*t*(3-2*t);
};
function ramp(text:string,point:number){
  const m=/smoothstep\(([.\d]+),([.\d]+),point\)/.exec(text);
  expect(m).toBeTruthy();
  return 1-smoothstep(Number(m![1]),Number(m![2]),point);
}
it("keeps the long splits and trowel strokes when a pixel spans more than a pore",()=>{
  // 880 pixels vertically, 90 degree projection, 60 degrees from the wall normal.
  const footprint=2*.65/880/Math.cos(Math.PI/3);
  const micro=1-smoothstep(.0014,.0034,footprint);
  const old=micro*ramp(CloseUp.trowel,footprint);
  const broad=CloseUp.sample.match(/float broad=(.*);/)?.[1];
  const gain=broad?ramp(broad,footprint)*nearGain(.65,2.2):micro;
  const plaster=broad?gain*ramp(CloseUp.trowel,footprint):old;
  expect({split:gain>.65,trowel:plaster>.50}).toEqual({split:true,trowel:true});
  expect(broad).toContain("fineWeight");
  expect(CloseUp.sample).toMatch(/split\.b\*\.8\)\*broad/);
  expect(CloseUp.sample).toContain("closeTrowel(fineUV,point,broad,");
  expect(ramp(broad!, .01)).toBe(0);
});
it("a brick pattern over the Pump House plaster gets the clay sheet and its own joint, without a second grid",()=>{
  expect(pumpPaint.effects?.assign?.gray).toBe("Plaster");
  expect(pumpPaint.finishes?.gray?.pattern).toBe("brick");
  const wall=new FineWalls();
  const coat=readFileSync(new URL("../src/coating-shader.ts",import.meta.url),"utf8");
  expect(coat).toMatch(/vec2 joint=abs\(fract\(cell\)-\.5\);[^}]*closeMortar/);
  expect(wall.coordinates).toContain("closeMortar.x<0.");
  expect(wall.sample).toMatch(/slice=\(blocks \|\| brick\)/);
  expect(wall.sample).toContain("closeMortar.y");
  expect(wall.sample).not.toContain("closeBricks(");
  wall.closeUp(false);
  expect(wall.coordinates+wall.sample).not.toContain("closeMortar");
});
