import { expect, it } from "vitest";
import { hydraulic } from "../src/voxel/hydraulic.js";

it("moves sediment downhill into a fan on the flat without consuming the original heights",()=>{
  const n=33;
  const ramp=Int32Array.from({length:n*n},(_,i)=>Math.max(0,20-(i%n))*1000);
  const original=ramp.slice();
  const d=hydraulic(ramp,n,1000,3,100);
  expect(ramp).toEqual(original);
  expect(d[n*8+6]).toBeLessThan(0);
  expect(d[n*8+20]).toBeGreaterThan(0);
  expect(d[n*8+22]).toBeGreaterThan(0);
  expect(d.reduce((a,b)=>a+b,0)).toBe(0);
  expect(d).toEqual(hydraulic(ramp,n,1000,3,100));
  expect(d).not.toEqual(hydraulic(ramp,n,1000,4,100));
  const moved=(delta:Int32Array)=>delta.reduce((a,b)=>a+Math.abs(b),0);
  expect(moved(d)).toBeGreaterThan(moved(hydraulic(ramp,n,1000,3,25)));
});

it("feathers both signs of displacement and leaves spawn and all four seams untouched",()=>{
  const n=129;
  const heights=Int32Array.from({length:n*n},(_,i)=>((i*1597)%6113)-3000);
  const d=hydraulic(heights,n,5000,0xffffffff,60);
  const max=5000*2.5*0.6;
  let changed=0;
  for(let i=0;i<d.length;i++){
    const x=i%n,z=Math.floor(i/n),edge=Math.min(x,z,128-x,128-z);
    if(!d[i])continue;
    changed++;
    if(!edge || (x-64)**2+(z-64)**2<=9)throw Error("Protected node changed");
    if(Math.abs(d[i])>max || (edge===1 && Math.abs(d[i])>max*0.075))throw Error("Displacement exceeded feather");
  }
  expect(changed).toBeGreaterThan(0);
  expect(d.reduce((a,b)=>a+b,0)).toBe(0);
});

it("does no work on flat ground or with rain off, and rejects unbounded grids",()=>{
  const field=new Int32Array(33*33);
  expect(hydraulic(field,33,500,0,100)).toEqual(field);
  field[100]=1000;
  expect(hydraulic(field,33,500,0,0).some(Boolean)).toBe(false);
  expect(()=>hydraulic(field,32,500,0,20)).toThrow();
  expect(()=>hydraulic(field,33,0,0,20)).toThrow();
  expect(()=>hydraulic(field,33,500,0,101)).toThrow();
  expect(()=>hydraulic(new Int32Array(130**2),130,500,0,20)).toThrow();
});
