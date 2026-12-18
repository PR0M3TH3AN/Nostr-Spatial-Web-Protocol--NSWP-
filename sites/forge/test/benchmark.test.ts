import { afterEach, expect, it, vi } from "vitest";
import { installBenchmark } from "../src/benchmark.js";
import route from "../src/benchmark-route.json";

vi.mock("nswp-sdk/three",()=>({runningBuild:()=>"a".repeat(32)}));

afterEach(()=>{
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function setup(frameRate?:number){
  vi.useFakeTimers({toFake:["setTimeout","clearTimeout","setInterval","clearInterval","performance"]});
  vi.stubGlobal("document",Object.assign(new EventTarget(),{hidden:false}));
  const session=Object.assign(new EventTarget(),{frameRate,visibilityState:"visible"});
  const xr={isPresenting:true,getSession:()=>session};
  type Entry={id:string,act:()=>void,hidden:()=>boolean};
  const entries:Record<string,Entry>={};
  const controls={say:vi.fn(),add(...items:Entry[]){for(const item of items)entries[item.id]=item;}};
  const head={x:0,z:0};
  const kit={head,controls,editorXR:()=>xr,editingBlocked:vi.fn(()=>false)};
  const forge={
    blockout:{planting:{lowPoly:false}},published:true,stream:{bundled:true},performanceSample:{test:"bellwater640"},
    benchmarkFrame:undefined as ((now:number,calls:number,triangles:number)=>void)|undefined,
    adaptiveReading:()=>({focus:head}),
    benchmarkLanding:vi.fn(async (x:number,z:number,yaw:number,valid:()=>boolean)=>{
      if(!valid())return false;
      Object.assign(head,{x,z});
      return true;
    }),
  };
  const save=vi.fn();
  const running=installBenchmark(kit as never,forge as never,()=>false,save);
  const item=(suffix="")=>entries["forge-route"+suffix];
  const press=(suffix="")=>{
    expect(item(suffix).hidden()).toBe(false);
    item(suffix).act();
  };
  setInterval(()=>forge.benchmarkFrame?.(performance.now(),123,2000),14);
  press();
  return {item,press,save,running,kit,forge,session};
}

it.each([
  [72,false,72,"session"],[90,false,90,"session"],[undefined,true,72,"declared"],
  [undefined,false,null,"unknown"],[0,false,null,"unknown"],
] as const)("records session %s and declaration %s without guessing",async(frameRate,declare,hz,refreshSource)=>{
  const {item,press,save,forge,running}=setup(frameRate);
  expect(item("-start72").hidden()).toBe(!!frameRate);
  press(declare?"-start72":"-start");
  expect(running()).toBe(true);
  await vi.advanceTimersByTimeAsync(36000);
  expect(running()).toBe(false);
  expect(forge.benchmarkLanding.mock.calls.map(args=>args.slice(0,3))).toEqual(route.map(r=>r.slice(1)));
  expect(save).not.toHaveBeenCalled();
  press("-save");
  const report=save.mock.calls[0][0];
  expect(report).toMatchObject({hz,refreshSource});
  expect(report.rows.map((r:{name:string})=>r.name)).toEqual(route.map(r=>r[0]));
  press("-discard");
  expect(item("-save").hidden()).toBe(true);
});

it("keeps the tree preference and blocks exporting low-poly under the default profile",()=>{
  const {item,running,forge}=setup();
  forge.blockout.planting.lowPoly=true;
  expect(item("-profile").hidden()).toBe(false);
  for(const id of ["-start","-start72"]){
    expect(item(id).hidden()).toBe(true);
    item(id).act();
    expect(running()).toBe(false);
  }
  expect(forge.blockout.planting.lowPoly).toBe(true);
});

it.each(["movement","menu","refresh","session","stop","trees"])("discards even transient %s during a view",async(reason)=>{
  const {item,kit,session,forge,running,press}=setup();
  press("-start72");
  await vi.advanceTimersByTimeAsync(1500);
  if(reason==="trees")forge.blockout.planting.lowPoly=true;
  if(reason==="movement")kit.head.z+=1.01;
  if(reason==="menu")kit.editingBlocked.mockReturnValue(true);
  if(reason==="refresh")session.frameRate=90;
  if(reason==="session")session.dispatchEvent(new Event("end"));
  if(reason==="stop")press();
  await vi.advanceTimersByTimeAsync(18);
  kit.head.z=0;
  kit.editingBlocked.mockReturnValue(false);
  session.frameRate=undefined;
  await vi.advanceTimersByTimeAsync(3000);
  expect(running()).toBe(false);
  expect(forge.benchmarkFrame).toBeUndefined();
  expect(kit.controls.say).toHaveBeenCalledWith(expect.stringContaining("discarded"));
  expect(item("-save").hidden()).toBe(true);
});
