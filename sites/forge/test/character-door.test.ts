// Characters are a file of their own: only who needs it gets it, and no world waits for it.
import {expect,it,vi} from "vitest";
import {chrDoor} from "../src/character-door.js";
import type {ChrLevel} from "../src/character-level.js";

const page=(cast?:object[])=>({recipe:()=>({studio:{cast}})}) as any;
const part=()=>({update:vi.fn()}) as unknown as ChrLevel;
const turn=()=>new Promise(done=>setTimeout(done,0));

it("a world without characters never asks for it",async()=>{
  const make=vi.fn(async()=>part()),f=page(),door=chrDoor(f,make,false);
  await door.ready();
  for(let i=0;i<500;i++)door.update(.1);
  await turn();
  expect(make).not.toHaveBeenCalled();
  expect(f.cast).toBeUndefined();
});
it("one with characters gets it once it is there, and every picture after",async()=>{
  const cast=part(),make=vi.fn(async()=>cast),f=page([{}]),door=chrDoor(f,make,false);
  await door.ready();
  expect(make).not.toHaveBeenCalled();
  door.update(.1);door.update(.1);await turn();
  expect(make).toHaveBeenCalledTimes(1);
  expect(f.cast).toBe(cast);
  door.update(.1);
  expect(cast.update).toHaveBeenCalledWith(.1);
});
it("where the file doesn't come, the world goes on and asks again later",async()=>{
  let there=false;
  const make=vi.fn(async()=>{if(!there)throw Error("gone");return part();}),f=page([{}]),door=chrDoor(f,make,true);
  await door.ready();
  expect(f.cast).toBeUndefined();
  door.update(1);await turn();
  expect(make).toHaveBeenCalledTimes(1);
  there=true;
  for(let i=0;i<10;i++){door.update(1);await turn();}
  expect(make).toHaveBeenCalledTimes(2);
  expect(f.cast).toBeTruthy();
});
it("the tool doesn't hold up a start for long",async()=>{
  const f=page(),door=chrDoor(f,()=>new Promise(()=>{}),true,20);
  await door.ready();
  expect(f.cast).toBeUndefined();
});
