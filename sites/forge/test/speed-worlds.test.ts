import {afterEach, expect, it, vi} from "vitest";
import {open} from "./worlds-page.js";
import {memory} from "./device-memory.js";
import {normalize,newRecipe} from "../src/voxel/recipe.js";
import {studio} from "../src/voxel/studio.js";
import type {Trip} from "../src/speed-measure.js";

let trip:Trip, available:()=>boolean;
vi.mock("../src/speed-tests.js",async original=>{
  const real=await original<typeof import("../src/speed-tests.js")>();
  return {...real,speedScreen:(_kit:unknown,_f:unknown,free:()=>boolean,actions:Trip)=>{trip=actions;available=free;}};
});
afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();});

async function visit(){
  vi.stubGlobal("__speedTests",true);
  vi.stubGlobal("localStorage",memory().store);
  vi.stubGlobal("sessionStorage",memory().store);
  const page=await open(newRecipe(1),true,false,"?speed=1");
  expect(await page.until(available,1000)).toBe(true);
  const {device}=await import("../src/device.js");
  const {Library}=await import("../src/library.js");
  const lib=new Library(device,null);
  const restore=vi.fn();
  const load=page.f.load;
  let temp:string|undefined;
  Object.defineProperty(page.f,"temporarySpeedScene",{get:()=>temp===page.root()});
  page.f.load=async (recipe:unknown,prefix:string,valid:()=>boolean,_stream:unknown,test?:AbortSignal)=>{
    expect(valid()).toBe(true);
    await load(recipe,prefix);
    temp=test?page.root():undefined;
  };
  page.f.undoMark=vi.fn(()=>restore);
  const draft=normalize({...newRecipe(3),edits:[{op:"dig",id:1,radiusMm:800,pointsMm:[[1000,0,0]]}]});
  await page.draw(draft);
  const root=page.root();
  await trip.prepare(false);
  expect(page.f.undoMark).toHaveBeenCalledWith(true);
  expect(lib.list().map(r=>r.root)).toEqual([root]);
  expect(trip.originalView!()).toBe(true);
  expect(await trip.room(normalize({...newRecipe(42),studio:studio()}),new AbortController().signal)).toBe(true);
  expect(trip.originalView!()).toBe(false);
  expect(trip.canReturn()).toBe(true);
  return {page,root,restore,lib};
}

it("round trips a guest drawing through My Worlds with no test save, even after a rerun",async()=>{
  const {page,root,restore,lib}=await visit();
  await trip.prepare(false);
  await trip.restore();
  expect(page.root()).toBe(root);
  expect(restore).toHaveBeenCalledOnce();
  expect(lib.list().map(r=>r.root)).toEqual([root]);
});

it("keeps a user's edits to the temporary map before returning",async()=>{
  const {page,root,restore,lib}=await visit();
  await page.draw(normalize({...newRecipe(43),studio:studio()}));
  const edited=page.root();
  await trip.restore();
  expect(page.root()).toBe(root);
  expect(restore).toHaveBeenCalledOnce();
  expect(lib.list().map(r=>r.root).sort()).toEqual([root,edited].sort());
});

it("does not apply the guest mark after account change",async()=>{
  const {page,restore}=await visit();
  page.signIn();
  expect(trip.canReturn()).toBe(false);
  await trip.restore();
  expect(restore).not.toHaveBeenCalled();
});

it("treats Stop during a download as cancellation, no warning and no late scene",async()=>{
  const {page}=await visit();
  const before=page.root(), warnings=page.warned.length;
  const stop=new AbortController();
  const read=vi.fn(()=>new Promise<never>((_,reject)=>{
    stop.signal.addEventListener("abort",()=>reject(stop.signal.reason),{once:true});
  }));
  vi.stubGlobal("fetch",async()=>({ok:true,arrayBuffer:read}));
  const work=trip.open("fern-falls",stop.signal);
  await vi.waitFor(()=>expect(read).toHaveBeenCalled());
  stop.abort();
  await work;
  expect(page.root()).toBe(before);
  expect(page.warned.slice(warnings)).toEqual([]);
  expect(trip.canReturn()).toBe(true);
});
