import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {afterEach,beforeEach,expect,it,vi} from "vitest";
import * as T from "three";
import {FieldParty07} from "../src/vehicle-tour.js";
import {fieldPartyAssets} from "../src/vehicle-tour-assets.js";

const base="http://127.0.0.1/forge/";
const url=(part:"far"|"near")=>base+"field-party-07/"+fieldPartyAssets[part].filename;
function file(href:URL){
  const name=href.pathname.split("/").pop()!;
  const data=readFileSync(new URL("../field-party-07/"+name,import.meta.url));
  const hash=createHash("sha256").update(data).digest("hex").slice(0,16);
  expect(name).toContain(hash);
  return new Response(new Uint8Array(data));
}
beforeEach(()=>{
  vi.stubGlobal("document",{baseURI:base});
  vi.stubGlobal("location",new URL(base));
});
afterEach(()=>vi.unstubAllGlobals());

it("streams the shipped levels once, honours the parent transform and releases all GPU objects",async()=>{
  const fetch=vi.fn(file);
  vi.stubGlobal("fetch",fetch);
  const uploads:T.DataTexture[]=[];
  const van=new FieldParty07({renderer:{initTexture(t){if(t instanceof T.DataTexture)uploads.push(t);}}});
  const world=new T.Group();
  world.position.set(80,4,-5);
  world.rotation.y=1.3;
  world.add(van.group);
  const move=(z:number)=>van.update(van.group.localToWorld(new T.Vector3(0,1.16,z)));
  function check(level:string,triangles:number,draws:number){
    let calls=0,count=0;
    van.group.traverseVisible(m=>{
      if(m instanceof T.Mesh){calls++;count+=m.geometry.index.count/3;}
    });
    expect([van.level,count,calls]).toEqual([level,triangles,draws]);
  }
  move(100);
  expect(fetch).not.toHaveBeenCalled();
  move(40);move(40);
  expect(await van.preload("far")).toBe(true);
  expect(fetch.mock.calls.map(([u])=>u.href)).toEqual([url("far")]);
  check("card",2,1);
  move(25);check("far",1176,1);
  move(12);
  expect(await van.preload()).toBe(true);
  check("middle",4874,2);
  move(4);check("near",20682,2);
  move(5.4);check("near",20682,2);
  move(7);check("middle",4874,2);
  move(80);check("hidden",0,0);
  expect(fetch.mock.calls.map(([u])=>u.href)).toEqual([url("far"),url("near")]);
  expect(uploads.map(t=>t.image.width)).toEqual([256,512,1024,512]);
  const released=vi.fn(),materials=new Set<T.Material>();
  let bytes=0;
  for(const t of uploads){
    expect(t.generateMipmaps).toBe(false);
    for(const mip of t.mipmaps as T.DataTexture["image"][])bytes+=mip.data!.byteLength;
    t.addEventListener("dispose",released);
  }
  expect(bytes).toBeLessThan(8*1024*1024);
  van.group.traverse(m=>{
    if(m instanceof T.Mesh){
      m.geometry.addEventListener("dispose",released);
      materials.add(m.material);
      if(m.material.transparent)expect(m.material.forceSinglePass).toBe(true);
    }
  });
  for(const m of materials)m.addEventListener("dispose",released);
  van.dispose();van.dispose();move(2);
  expect(released).toHaveBeenCalledTimes(4+5+4);
  expect(world.children).toHaveLength(0);
  expect(van.group.children).toHaveLength(0);
  expect(await van.preload()).toBe(false);
});

it("keeps the far shape after a bad detail response without re-requesting on every frame",async()=>{
  const fetch=vi.fn((u:URL)=>u.href===url("far")?file(u):new Response(new Uint8Array(fieldPartyAssets.near.compressed+1)));
  vi.stubGlobal("fetch",fetch);
  const van=new FieldParty07();
  van.update(new T.Vector3());
  expect(await van.preload()).toBe(false);
  expect(van.error).toBeDefined();
  for(let i=0;i<20;i++)van.update(new T.Vector3(0,1,2));
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(van.level).toBe("far");
  van.dispose();
});

it("rejects external directories and drops a late response after disposal",async()=>{
  expect(()=>new FieldParty07({directory:"https://elsewhere.invalid/"})).toThrow();
  let signal:AbortSignal|undefined;
  vi.stubGlobal("fetch",async(u:URL,init:RequestInit)=>{
    signal=init.signal!;
    expect(init.credentials).toBe("omit");
    expect(init.redirect).toBe("error");
    return file(u);
  });
  const van=new FieldParty07();
  const loading=van.preload();
  van.dispose();
  expect(signal?.aborted).toBe(true);
  expect(await loading).toBe(false);
  expect(van.group.children).toHaveLength(0);
  expect(van.error).toBeUndefined();
});

function deferredResponse(){
  let resolve!:(response:Response)=>void;
  const promise=new Promise<Response>(done=>{resolve=done;});
  return {promise,resolve};
}

it("checks the latest distance before starting detail behind a delayed first view",async()=>{
  const far=deferredResponse();
  const requests=vi.fn((u:URL)=>u.href===url("far")?far.promise:file(u));
  vi.stubGlobal("fetch",requests);
  const van=new FieldParty07();
  try{
    van.update(new T.Vector3(0,1.16,3));
    const first=van.preload("far");
    van.update(new T.Vector3(0,1.16,80));
    far.resolve(file(new URL(url("far"))));
    expect(await first).toBe(true);
    expect(van.level).toBe("hidden");
    expect(requests).toHaveBeenCalledTimes(1);
    van.update(new T.Vector3(0,1.16,3));
    expect(van.level).toBe("far");
    expect(await van.preload()).toBe(true);
    expect(van.level).toBe("near");
    expect(requests).toHaveBeenCalledTimes(2);
  }finally{van.dispose();}
});

it("cancels unneeded detail without poisoning a quick return or close-up transitions",async()=>{
  const old=deferredResponse(),fresh=deferredResponse();
  const signals:AbortSignal[]=[];
  vi.stubGlobal("fetch",(u:URL,init:RequestInit)=>{
    if(u.href===url("far"))return file(u);
    signals.push(init.signal!);
    return signals.length===1?old.promise:fresh.promise;
  });
  const van=new FieldParty07();
  const move=(z:number)=>van.update(new T.Vector3(0,1.16,z));
  try{
    await van.preload("far");
    move(4);
    await Promise.resolve();
    expect(van.level).toBe("far");
    move(23);
    expect(signals[0].aborted).toBe(false);
    move(80);
    expect(signals[0].aborted).toBe(true);
    move(4);
    await Promise.resolve();
    expect(signals).toHaveLength(2);
    // Simulate a host that completes the first request despite cancellation.
    old.resolve(new Response(null,{status:503}));
    await new Promise(resolve=>setTimeout(resolve,0));
    expect(van.loading).toBe(true);
    expect(van.error).toBeUndefined();
    expect(van.level).toBe("far");
    move(9);
    fresh.resolve(file(new URL(url("near"))));
    expect(await van.preload()).toBe(true);
    expect(van.level).toBe("middle");
    for(const [z,level] of [[5,"middle"],[4.99,"near"],[5.99,"near"],[6,"middle"],[17,"far"],[15,"far"],[14.99,"middle"]] as const){
      move(z);
      expect(van.level).toBe(level);
    }
    expect(signals).toHaveLength(2);
  }finally{van.dispose();}
});

it("releases a partially warmed pack if travel disposes the stop between uploads",async()=>{
  vi.stubGlobal("fetch",file);
  const uploaded:number[]=[],released:number[]=[];
  const van=new FieldParty07({renderer:{initTexture(t){
    if(!(t instanceof T.DataTexture))throw Error("Expected baked texture");
    const width=t.image.width;
    uploaded.push(width);
    t.addEventListener("dispose",()=>released.push(width));
    if(width===1024)van.dispose();
  }}});
  const world=new T.Group();
  world.add(van.group);
  van.update(new T.Vector3(0,1.16,4));
  expect(await van.preload()).toBe(false);
  expect(uploaded).toEqual([256,512,1024]);
  expect(released).toEqual(uploaded);
  expect(world.children).toHaveLength(0);
  expect(van.group.children).toHaveLength(0);
  expect(van.loading).toBe(false);
  expect(van.error).toBeUndefined();
});

it("lets an explicit prewarm finish out of view and reuses it on arrival",async()=>{
  const near=deferredResponse();
  const requests=vi.fn((u:URL)=>u.href===url("far")?file(u):near.promise);
  vi.stubGlobal("fetch",requests);
  const van=new FieldParty07();
  try{
    await van.preload("far");
    van.update(new T.Vector3(0,1.16,8));
    await Promise.resolve();
    const warm=van.preload("near");
    van.update(new T.Vector3(0,1.16,80));
    near.resolve(file(new URL(url("near"))));
    expect(await warm).toBe(true);
    expect(van.level).toBe("hidden");
    van.update(new T.Vector3(0,1.16,3));
    expect(van.level).toBe("near");
    expect(requests).toHaveBeenCalledTimes(2);
  }finally{van.dispose();}
});
