import { expect, it, vi } from "vitest";
import { allowed, classify, EditorErrors, ErrorSharing, fields, payload } from "../src/editor-errors.js";
import type { Forge } from "../src/forge.js";
import { publicSampleUrl } from "../src/stress-share.js";

const cell=classify("path", "Keep entrances and stairs clear.",{operation:"create"});
it("tallies closed reasons locally without recording message text or counting gameplay",()=>{
  const f={panel:"build",blockout:{tool:"path"}} as unknown as Forge;
  const errors=new EditorErrors();
  const send=errors.share=vi.fn();
  errors.record(f,"Keep entrances and stairs clear. Alice's private map at (7,8)");
  errors.record(f,"Keep entrances and stairs clear.");
  expect(errors.summary()).toContain("path edit · clearance ×2");
  expect(send.mock.calls[0][0]).toEqual({...cell,operation:"edit"});
  errors.record(f,"Autosave failed. Alice",{tool:"world",operation:"save"});
  f.published=true;
  errors.record({...f,playing:true} as Forge, "storage");
  expect(errors.summary()).toBe("2 rejected · 1 failed · Last world save · storage ×1");
  expect(send).toHaveBeenCalledTimes(2);
  expect(JSON.stringify(errors)).not.toContain("Alice");
  expect(classify("terrain","This map can't take more of this brush. Use a smaller one, or undo some strokes to make room.").reason).toBe("limit");
  expect(classify("terrain","Terrain strokes cross that boundary.").reason).toBe("out_of_bounds");
  expect(classify("terrain","Preview unavailable.").disposition).toBe("failure");
});
it("constructs only the six BitPulse fields even with arbitrary messages or extra properties",()=>{
  const data={...cell,world:"Alice",position:[1,2,3],stack:"private"};
  expect(JSON.parse(payload(data)!)).toEqual({v:1,project:"forge",tool:"path",operation:"create",reason:"clearance",disposition:"rejected"});
  for(const field of Object.keys(fields))expect(payload({...cell,[field]:"Alice"})).toBeUndefined();
  expect(publicSampleUrl("https://forge.bitblocks.network/","highlands",false)).toBe(true);
  expect(publicSampleUrl("https://forge.bitblocks.network/?draft=1","highlands",false)).toBe(false);
  expect(publicSampleUrl("https://forge.bitblocks.network/","myworld",false)).toBe(false);
});
it("vetoes embedded, unseen, opted-out, storage-denied and hidden sessions",()=>{
  const env:any={navigator:{},document:{visibilityState:"visible",cookie:""},localStorage:{getItem:()=>null}};
  expect(allowed(env)).toBe(false);
  env.top=env;
  expect(allowed(env)).toBe(true);
  for(const key of ["doNotTrack","msDoNotTrack","globalPrivacyControl"]){
    env.navigator[key]=key==="globalPrivacyControl"?true:"1";
    expect(allowed(env)).toBe(false);
    delete env.navigator[key];
  }
  env.document.cookie="a=b; __Secure-bpWorldsOff=1";
  expect(allowed(env)).toBe(false);
  env.document.cookie="";
  env.document.visibilityState="hidden";
  expect(allowed(env)).toBe(false);
  env.document.visibilityState="visible";
  for(const key of ["bitpulse.usage.v1","nswp:unseen"]){
    env.localStorage.getItem=(k:string)=>k===key?(k==="nswp:unseen"?"1":"off"):null;
    expect(allowed(env)).toBe(false);
  }
  env.localStorage.getItem=()=>{throw Error("storage");};
  expect(allowed(env)).toBe(false);
});
it("requires sample-specific consent, coalesces repeats and never retries",async()=>{
  let sample={};
  const post=vi.fn(async()=>new Response(null,{status:204}));
  const share=new ErrorSharing(()=>sample,post);
  share.send(cell);
  share.toggle();
  sample={};
  share.send(cell);
  expect(share.enabled).toBe(false);
  await Promise.resolve();
  expect(post).not.toHaveBeenCalled();
  share.toggle();
  share.send(cell);
  share.send(cell);
  await Promise.resolve();
  expect(post).toHaveBeenCalledExactlyOnceWith("https://collect.relay.bitblocks.network/v1/forge-errors",
    expect.objectContaining({body:payload(cell),method:"POST",credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer",redirect:"error"}));
  share.stop();
  expect(share.enabled).toBe(false);
});
it("cancels queued sends on opt out or world replacement",async()=>{
  let sample:object|undefined={};
  const post=vi.fn();
  for(const edit of [false,true]){
    const share=new ErrorSharing(()=>sample,post);
    share.toggle();
    share.send(cell);
    if(edit)sample=undefined;
    else share.stop();
    await Promise.resolve();
  }
  expect(post).not.toHaveBeenCalled();
});

it("wires a real tool refusal to opt-in sharing through edits on the same public sample",async()=>{
  const base="https://forge.bitblocks.network/";
  const env:any={navigator:{},document:{cookie:"",visibilityState:"visible"},
    localStorage:{getItem:()=>null},addEventListener:vi.fn()};
  env.top=env;
  const fetch=vi.fn(async function(this:unknown){
    if(this!==undefined && this!==env)throw new TypeError("Illegal invocation");
    return new Response(null,{status:204});
  });
  const actions=new Map();
  const kit={controls:{add:(...items:any[])=>items.forEach(item=>actions.set(item.id,item))}};
  const f={blockout:{tool:"path"},panel:"build",pen:{enabled:false},issues:new EditorErrors()} as unknown as Forge;
  vi.doMock("nswp-sdk/menu",()=>({arrivesUnseen:()=>false}));
  vi.stubGlobal("window",env);
  vi.stubGlobal("location",{href:base});
  vi.stubGlobal("fetch",fetch);
  try {
    const {installErrorSharing}=await import("../src/issue-controls.js");
    installErrorSharing(kit as never,f);
    const toggle=actions.get("fg-access-share-issues");
    expect(toggle.hidden()).toBe(true);
    f.editorSample={test:"highlands"};
    expect(toggle.hidden()).toBe(false);
    f.issues.record(f,"Keep entrances and stairs clear.");
    expect(fetch).not.toHaveBeenCalled();
    f.performanceSample={test:"highlands"};
    toggle.act();
    f.performanceSample=undefined; // successful edits invalidate benchmarks
    expect(toggle.hidden()).toBe(false);
    expect(toggle.on()).toBe(true);
    f.issues.record(f,"Keep entrances and stairs clear.",{operation:"create"});
    await Promise.resolve();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.contexts[0]).toBeUndefined();
    expect(fetch).toHaveBeenCalledWith(expect.any(String),expect.objectContaining({body:payload(cell)}));
    f.editorSample=undefined;
    expect(toggle.hidden()).toBe(true);
    expect(toggle.on()).toBe(false);
    f.editorSample={test:"highlands"};
    expect(toggle.on()).toBe(false);
  } finally {
    vi.unstubAllGlobals();
    vi.doUnmock("nswp-sdk/menu");
  }
});

it("keeps reporting during a long edit without replaying throttled issues",async()=>{
  const doc={};
  const post=vi.fn(async()=>new Response(null,{status:204}));
  const share=new ErrorSharing(()=>doc,post);
  const clock=vi.spyOn(performance,"now");
  try {
    share.toggle();
    for(let i=0;i<=24;i++){
      clock.mockReturnValue(i*5000);
      share.send(cell);
      await new Promise(resolve=>setTimeout(resolve,0));
      expect(post).toHaveBeenCalledTimes(i===24?21:Math.min(20,i+1));
    }
    expect(share.enabled).toBe(true);
  } finally {clock.mockRestore();}
});
