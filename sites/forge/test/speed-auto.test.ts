import { afterEach, expect, it, vi } from "vitest";
import { Scene } from "three";
import { Atmosphere } from "../src/atmosphere.js";
import { FrameBudget } from "../src/frame-budget.js";
import { StreamPressure } from "../src/stream-pressure.js";
import { TestClock } from "../src/test-readout.js";
import { installBenchmark } from "../src/benchmark.js";
import { keep, kept, send, ranAs, type Result } from "../src/outbox.js";
import { testMaps, type TestMap } from "../src/test-maps.js";
import { speedAt, speedPath } from "../src/speed-flag.js";
import { speedAllowed } from "../src/speed-report.js";
import { oldSpeedRow } from "../src/speed-tests.js";

vi.mock("nswp-sdk/three", () => ({runningBuild: () => "b".repeat(32),deviceForms:()=>({main:"headset",mouse:false,touch:false})}));
vi.mock("nswp-sdk/menu", () => ({arrivesUnseen: () => false}));
vi.hoisted(() => { vi.stubGlobal("__speedTests",true); });
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function headset(map: TestMap) {
  vi.useFakeTimers({toFake:["setInterval","clearInterval","setTimeout","clearTimeout","performance"]});
  const body: string[] = [], storage = new Map<string,string>();
  let offline = false;
  const top = {};
  vi.stubGlobal("window",Object.assign(top,{top}));
  vi.stubGlobal("location",new URL("https://forge.bitblocks.network/?speed=1"));
  vi.stubGlobal("document",Object.assign(new EventTarget(),{hidden:false}));
  vi.stubGlobal("navigator",{userAgent:"Chrome/145.0.0.0 BitBrowser/1.5"});
  vi.stubGlobal("localStorage",{getItem:(k:string)=>storage.get(k)??null,setItem:(k:string,v:string)=>storage.set(k,v)});
  vi.stubGlobal("fetch",async (_:string,init:RequestInit) => {
    body.push(String(init.body));
    if (offline) throw Error("Offline");
    return {status:204};
  });
  const session = Object.assign(new EventTarget(),{frameRate:72,visibilityState:"visible",requestAnimationFrame:(f:()=>void)=>setTimeout(f,14)});
  const xr = {isPresenting:true,getSession:()=>session}, head = {x:0,z:0};
  const controls = {signal:vi.fn(),add:vi.fn(),say:vi.fn()};
  const kit = {scene:new Scene(),head,controls,note:vi.fn(),editorXR:()=>xr};
  const planting = {lowPoly:true,middleLOD:false};
  const forge = {
    ready:true, inXR:true, published:false, playing:true, unseen:false, speedCommand:vi.fn(), root:"9a8b7c6d5e4f", performanceSample:{test:map},
    stream:{bundled:true,pressure:new StreamPressure()}, restGround(){}, widenDetail(){},
    frameBudget:new FrameBudget(),testClock:new TestClock(),
    programOf:()=>undefined,
    blockout:{planting,atmosphere:{holdStart:Atmosphere.prototype.holdStart,shadowsHere:undefined as boolean|undefined,
      shadowsDrawn(){return this.shadowsHere;},shadowsShown:()=>false,invalidate:vi.fn()}},
    adaptiveReading:()=>({focus:head}),
    benchmarkFrame:undefined as undefined | ((now:number,calls:number,triangles:number,work:number)=>void),
    benchmarkLanding:vi.fn(async (x:number,z:number,_yaw:number,ok:()=>boolean) => {
      Object.assign(head,{x,z}); return ok();
    }),
  };
  const controller = new AbortController();
  const driver=installBenchmark(kit as never,forge as never,()=>false,()=>{}, {signal:controller.signal});
  setInterval(()=>forge.benchmarkFrame?.(performance.now(),92,2000,4),14);
  return {driver,controller,forge,kit,controls,body,online:(on:boolean)=>{offline=!on;}};
}

it.each(["bellwater640","palmbay640-2"] as const)("measures %s from the editor in one session, keeps an offline v4 result, and retries identical bytes",async map => {
  const {driver,forge,controls,body,online}=headset(map);
  online(false);
  // On the headset the browser tab may be hidden behind the active XR view.
  Object.assign(document,{hidden:true});
  const measured=driver.run!();
  await vi.advanceTimersByTimeAsync(140000);
  const result=(await measured)?.result;
  expect(forge.benchmarkLanding.mock.calls.map(call=>call.slice(0,3))).toEqual(testMaps[map].stops.map(s=>s.slice(1)));
  expect(controls.signal).not.toHaveBeenCalled();
  expect(result?.body).toMatchObject({v:4,map,ran:{device:"quest_3s",deviceFrom:null}});
  expect(result?.state).toBe("unconfirmed");
  expect(kept().map(r=>r.body.nonce)).toEqual([result?.body.nonce]);
  expect(body).toHaveLength(1);
  expect(body[0]).not.toMatch(/geometries|programs|Stopped here/);
  online(true);
  expect(await send(kept()[0],()=>{})).toBe("sent");
  expect(body[1]).toBe(body[0]);
  expect(kept()).toEqual([]);
  expect(forge.blockout.planting).toEqual({lowPoly:true,middleLOD:false});
  expect(forge.benchmarkFrame).toBeUndefined();
});

it("stops during a view and releases the clock and overrides without sending",async()=>{
  const {driver,forge,controller,body}=headset("bellwater640");
  const measured=driver.run!();
  await vi.advanceTimersByTimeAsync(2500);
  expect(forge.benchmarkFrame).toBeTypeOf("function");
  controller.abort();
  expect.soft(forge.blockout.planting).toEqual({lowPoly:true,middleLOD:false});
  expect.soft(forge.benchmarkFrame).toBeUndefined();
  await vi.advanceTimersByTimeAsync(500);
  expect((await measured)?.answer).toBe("");
  expect(forge.frameBudget.holding).toBe(false);
  expect(forge.blockout.planting).toEqual({lowPoly:true,middleLOD:false});
  expect(forge.benchmarkFrame).toBeUndefined();
  expect(body).toEqual([]);
});

it("does not hold automatic results to ask for a headset model",()=>{
  vi.stubGlobal("navigator",{userAgent:"BitBrowser/1.0"});
  expect(ranAs("xr")).toMatchObject({device:"quest_3s",deviceFrom:null});
});

it("retires the individual test buttons and leaves exhibit links alone",()=>{
  for(const id of ["fg-tests","fg-test-size","fg-test-shadows","fg-test-costs","fg-test-house","fg-test-out-send","fg-test-fern"])
    expect(oldSpeedRow(id)).toBe(true);
  for(const id of ["fg-test-lantern","fg-test-rooms","fg-tour","fg-flat","fg-test-why"]) expect(oldSpeedRow(id)).toBe(false);
});

it("selects only the fixed Dev world address and limits delivery to unchanged public samples",()=>{
  const {forge}=headset("bellwater640");
  const here="https://forge.bitblocks.network";
  expect(speedPath).toBe("/?speed=1");
  const allowed=()=>speedAllowed(forge as never,forge.performanceSample);
  expect(speedAt(location)).toBe(true);
  expect(allowed()).toBe(true);
  expect(speedAllowed({...forge,speedCommand:undefined} as never,forge.performanceSample)).toBe(false);
  expect(speedAllowed(forge as never,{...forge.performanceSample})).toBe(false);
  for (const path of ["/","/?speed=0","/?speed=1&edit=1","/?speed=1&speed=1","/other?speed=1"]) {
    vi.stubGlobal("location",new URL(here+path));
    expect(speedAt(location)).toBe(false);
    if (path!=="/") expect(allowed()).toBe(false);
  }
  vi.stubGlobal("location",new URL("https://example.invalid/?speed=1"));
  expect(allowed()).toBe(false);
});

it("uses one door and one Start press, then shows a single summary and return action", async () => {
  const {speedScreen}=await import("../src/speed-tests.js");
  const {plan}=await import("../src/speed-run.js");
  const {kit,forge,actions,shown,press}=screen();
  const ran: string[] = [];
  vi.doMock("../src/speed-measure.js",()=>({measure:async (_kit:unknown,_forge:unknown,_trip:unknown,key:string)=>{
    ran.push(key);
    return {outcome:"done",note:"On this device only"};
  }}));
  const prepare=vi.fn(async()=>{}), restore=vi.fn(async()=>{});
  try {
    speedScreen(kit as never,forge as never,()=>true,{prepare,canReturn:()=>true,restore,open:vi.fn(),room:vi.fn()});
    expect(actions.every(row=>row.section==="forge-speed")).toBe(true);
    expect(shown()).toEqual([]);
    expect(forge.displays).toEqual({});
    expect(forge).not.toHaveProperty("speedTest");
    forge.speedCommand!("open");
    expect(kit.controls.signal).toHaveBeenCalledWith("show:forge-speed");
    expect(prepare).not.toHaveBeenCalled();
    expect(shown()).toContain("fg-speed-start");
    expect(shown()).not.toContain("fg-speed-tests");
    press("fg-speed-start");
    expect(shown()).toContain("fg-speed-stop");
    await vi.waitFor(()=>expect(shown()).toContain("fg-speed-result"));
    expect(prepare).toHaveBeenCalledTimes(1);
    expect(ran).toEqual(plan("headset"));
    expect(shown().filter(id=>id.startsWith("fg-speed-part-"))).toHaveLength(ran.length);
    press("fg-speed-return");
    expect(restore).toHaveBeenCalledOnce();
    expect(shown()).toContain("fg-speed-start");
  } finally { vi.doUnmock("../src/speed-measure.js"); }
});

function screen() {
  const storage = new Map<string,string>();
  vi.stubGlobal("localStorage",{getItem:(key:string)=>storage.get(key)??null,setItem:(key:string,value:string)=>storage.set(key,value)});
  vi.stubGlobal("navigator",{userAgent:"Chrome/148",locks:{request:(_key:string,_opts:object,task:(lock:object)=>Promise<void>)=>task({})}});
  vi.stubGlobal("document",Object.assign(new EventTarget(),{hidden:false}));
  vi.stubGlobal("window",new EventTarget());
  const actions: import("nswp-sdk/ui").UiAction[] = [];
  const controls = {addSection:vi.fn(),add:(...rows:typeof actions)=>actions.push(...rows),signal:vi.fn(),say:vi.fn()};
  const kit = {controls,closeEditor:vi.fn()};
  const forge = {inXR:true,speedCommand:undefined as import("../src/forge.js").Forge["speedCommand"],blockout:{coatings:{}},displays:{},speedCounts:()=>({geometries:1,textures:2,programs:3})};
  const shown=()=>actions.filter(a=>!a.hidden?.()).map(a=>a.id);
  const press=(id:string)=>actions.find(a=>a.id===id && !a.hidden?.())!.act();
  return {kit,forge,actions,shown,press};
}

it("keeps both halves of the sun test in one XR session and never sends a partial result", async () => {
  const {kit,forge,controller,body}=headset("bellwater640");
  vi.stubGlobal("__xr",{});
  const page=(shadows:import("../src/shadow-test.js").ShadowPart[])=>
    installBenchmark(kit as never,forge as never,()=>false,()=>{},{signal:controller.signal,shadows}).run!();
  const first=page([]);
  await vi.advanceTimersByTimeAsync(150000);
  const next=(await first)?.nextShadows;
  expect(next?.[0].steps).toHaveLength(12);
  expect(body).toEqual([]);
  expect(forge.benchmarkFrame).toBeUndefined();
  forge.performanceSample={test:"palmbay640-2"};
  const second=page(next!);
  await vi.advanceTimersByTimeAsync(90000);
  expect((await second)?.answer).toBeTruthy();
  expect(kit.note).toHaveBeenCalledTimes(18);
  expect(forge.blockout.atmosphere.shadowsHere).toBeUndefined();
  expect(forge.frameBudget.holding).toBe(false);
  expect(kit.controls.signal).not.toHaveBeenCalled();
  expect(body).toEqual([]);
});

it.each([0,2,3] as const)("warms and measures full-size cost page %s locally, then removes the temporary draws",async costPage=>{
  const {kit,forge,controller,body}=headset(costPage===3?"palmbay640-2":"bellwater640");
  vi.stubGlobal("__xr",{});
  const test=installBenchmark(kit as never,forge as never,()=>false,()=>{},{signal:controller.signal,costPage}).run!();
  await vi.advanceTimersByTimeAsync(215000);
  expect((await test)?.answer).toBeTruthy();
  expect(kit.note).toHaveBeenCalledTimes(({0:11,2:8,3:15})[costPage]);
  expect(kit.scene.children).toEqual([]);
  expect(forge.benchmarkFrame).toBeUndefined();
  expect(forge.frameBudget.holding).toBe(false);
  expect(body).toEqual([]);
});

it("keeps an offline run without displacing older results",async()=>{
  const {plan}=await import("../src/speed-run.js");
  screen();
  const store=(i:number)=>keep({
    body:{v:4,project:"forge",map:"palmbay640",keep:false,ran:ranAs("xr"),build:"a".repeat(32),nonce:i.toString(16).padStart(32,"0")},
    state:"unconfirmed",load:null
  } as Result);
  const total=17+plan("bitbrowser").length;
  for(let i=0;i<total;i++) expect(store(i)).toBe(true);
  expect(kept()).toHaveLength(total);
  expect(kept().at(-1)?.body.nonce).toBe("0".repeat(32));
});

it("offers manual checks inside the idle screen and refuses inapplicable workshop actions",async()=>{
  const {speedScreen}=await import("../src/speed-tests.js");
  const {forge,kit,shown,press}=screen();
  const manual=vi.fn(), sculptTest=vi.fn();
  Object.assign(forge,{sculptTest});
  speedScreen(kit as never,forge as never,()=>true,{prepare:vi.fn(),canReturn:()=>false,restore:vi.fn(),open:vi.fn(),room:vi.fn(),manual});
  forge.speedCommand!("open");
  expect.soft(forge.speedCommand!("resume")).toBeUndefined();
  expect.soft(forge.speedCommand!("return")).toBeUndefined();
  expect.soft(forge.speedCommand!("stop")).toBeUndefined();
  expect(shown()).toEqual(expect.arrayContaining(["fg-speed-sculpt","fg-speed-size","fg-speed-costs"]));
  press("fg-speed-size");
  press("fg-speed-costs");
  press("fg-speed-sculpt");
  expect(manual.mock.calls.map(([key])=>key)).toEqual(["size","costs"]);
  expect(sculptTest).toHaveBeenCalledOnce();
});

it.each(["map","sky"] as const)("does not mistake a different world for a retried %s view",async key=>{
  const {measure}=await import("../src/speed-measure.js");
  const {scenes}=await import("../src/speed-drivers.js");
  const {forge,kit}=screen();
  Object.assign(forge,{ready:true,group:{visible:true},blockout:{state:{}}});
  const sample=vi.fn(async()=>({answer:"wrong scene"}));
  scenes.set(forge as never,sample);
  const trip={originalView:()=>false};
  const reading=await measure(kit as never,forge as never,trip as never,key,new AbortController().signal,
    {run:"retry",mode:"headset",queue:[key],attempts:[]});
  expect(sample).not.toHaveBeenCalled();
  expect(reading).toMatchObject({outcome:"skipped",note:expect.stringMatching(/original view/i)});
});

it("counts deliveries from a receipt even when the label changes",async()=>{
  const {speedScreen}=await import("../src/speed-tests.js");
  const {kit,forge,actions,shown,press}=screen();
  vi.doMock("../src/speed-measure.js",()=>({measure:async (_kit:unknown,_forge:unknown,_trip:unknown,key:string)=>
    ({outcome:"done",note:key==="map"?"8 of 8 groups sent.":"Local",sent:key==="map"})}));
  try {
    speedScreen(kit as never,forge as never,()=>true,{prepare:vi.fn(),canReturn:()=>false,restore:vi.fn(),open:vi.fn(),room:vi.fn()});
    forge.speedCommand!("open");
    press("fg-speed-start");
    await vi.waitFor(()=>expect(shown()).toContain("fg-speed-result"));
    const label=actions.find(a=>a.id==="fg-speed-result")!.label;
    expect(typeof label==="function"?label():label).toContain("1 sent during this run");
  } finally { vi.doUnmock("../src/speed-measure.js"); }
});

it("gives the wrist back on the very frame controls open during Nothing drawn",async()=>{
  const {Mesh}=await import("three");
  const {kit,forge,body}=headset("bellwater640");
  vi.stubGlobal("__xr",{});
  const wrist=new Mesh();
  wrist.visible=false;
  kit.scene.add(wrist);
  let blocked=false;
  Object.assign(kit,{editingBlocked:()=>blocked});
  const stop=new AbortController();
  const task=installBenchmark(kit as never,forge as never,()=>false,()=>{}, {signal:stop.signal,costPage:2}).run!();
  for(let step=0;step<2000&&!kit.note.mock.calls.some(call=>String(call[1]).endsWith(", hidden"));step++)
    await vi.advanceTimersByTimeAsync(20);
  expect(wrist.layers.mask).toBe(0);
  blocked=wrist.visible=true;
  forge.benchmarkFrame!(performance.now(),0,0,0);
  expect.soft(wrist.layers.mask).toBe(1);
  await vi.advanceTimersByTimeAsync(10000);
  expect((await task)?.answer).toBe("");
  expect(body).toEqual([]);
  expect(forge.benchmarkFrame).toBeUndefined();
});

it.each(["fern-falls","palmbay640-2","bellwater640"] as const)("checks exact eligibility for %s via the single launcher",map=>{
  const {forge}=headset("bellwater640");
  const sample={test:map};
  Object.assign(forge,{performanceSample:sample});
  const at=(path:string)=>{
    vi.stubGlobal("location",new URL(path,"https://forge.bitblocks.network/"));
    return speedAllowed(forge as never,sample);
  };
  expect(at("/?speed=1")).toBe(true);
  expect(speedAllowed(forge as never,{...sample})).toBe(false);
  for(const path of ["/?tour=unknown","/?tour=return","/?speed=1&tour=return"]){
    expect(at(path)).toBe(false);
    expect(speedAt(location)).toBe(false);
  }
});

it("leaves the dedicated tab reachable after choosing a personal drawing through Back",async()=>{
  const {speedScreen}=await import("../src/speed-tests.js");
  const {kit,forge,shown,press}=screen();
  speedScreen(kit as never,forge as never,()=>true,{prepare:vi.fn(),canReturn:()=>false,restore:vi.fn(),open:vi.fn(),room:vi.fn()});
  forge.speedCommand!("open");
  press("fg-speed-back");
  expect(kit.controls.signal).toHaveBeenLastCalledWith("show:my-worlds");
  expect(shown()).toContain("fg-speed-start");
});

it("distinguishes unconfirmed delivery from a result that could not be kept",async()=>{
  const {receipt}=await import("../src/speed-drivers.js");
  screen();
  const result={state:"unconfirmed",body:{nonce:"missing"}} as Result;
  expect(receipt({answer:"30 fps",result}).note).toContain("save this result");
  result.state="sent";
  expect(receipt({answer:"30 fps",result})).toMatchObject({sent:true});
});

it.each(["button","command"])("Stop by %s gives back the drawing once after the driver lets go",async how=>{
  const {speedScreen}=await import("../src/speed-tests.js");
  const {kit,forge,press,shown}=screen();
  const log:string[]=[];
  vi.doMock("../src/speed-measure.js",()=>({measure:async (_kit:unknown,_f:unknown,_trip:unknown,_key:string,signal:AbortSignal)=>{
    log.push("start");
    await new Promise<void>(resolve=>signal.addEventListener("abort",()=>{log.push("release");resolve();}));
    return {outcome:"interrupted",note:"Stopped"};
  }}));
  try{
    speedScreen(kit as never,forge as never,()=>true,{prepare:async()=>{},canReturn:()=>true,restore:async()=>{log.push("restore");},open:vi.fn(),room:vi.fn()});
    forge.speedCommand!("open");
    press("fg-speed-start");
    await vi.waitFor(()=>expect(log).toEqual(["start"]));
    if(how==="button")press("fg-speed-stop");else forge.speedCommand!("stop");
    await vi.waitFor(()=>expect(shown()).toContain("fg-speed-result"));
    expect(log).toEqual(["start","release","restore"]);
  }finally{vi.doUnmock("../src/speed-measure.js");}
});

it("offers the same Stop for a single sky test while it is opening",async()=>{
  const {speedScreen}=await import("../src/speed-tests.js");
  const {sceneBenchmark}=await import("../src/scene-benchmark.js");
  const {kit,forge,press,actions}=screen();
  const shown=()=>actions.filter(a=>a.section==="forge-speed"&&!a.hidden?.()).map(a=>a.id);
  vi.stubGlobal("location",new URL("https://forge.bitblocks.network/?speed=1"));
  Object.assign(forge,{blockout:{coatings:{},state:{atmosphere:{}},planting:{},water:{}},group:{visible:true},
    recipe:()=>({}),ready:true,testClock:new TestClock(),previewMode:{mode:"game"}});
  speedScreen(kit as never,forge as never,()=>true,{prepare:vi.fn(),canReturn:()=>false,restore:vi.fn(),open:vi.fn(),room:vi.fn()});
  const rows=sceneBenchmark(kit as never,forge as never,false);
  rows("forge-speed","fg-speed-here",()=>!forge.speedExtras?.());
  forge.speedCommand!("open");
  press("fg-speed-here-sky");
  expect.soft(shown()).toContain("fg-speed-stop");
  expect.soft(shown()).not.toContain("fg-speed-start");
  expect.soft(forge.speedCommand!("stop")).toBeTruthy();
  expect((forge as any).sceneFrame).toBeUndefined();
});

it("keeps the normal current-view and Fern controls outside the dedicated address", async()=>{
  const {sceneBenchmark}=await import("../src/scene-benchmark.js");
  vi.stubGlobal("location",new URL("https://forge.bitblocks.network/"));
  const {kit,forge,actions}=screen();
  sceneBenchmark(kit as never,forge as never,false);
  expect(actions.map(a=>a.id)).toEqual(expect.arrayContaining(["fg-access-test-map","fg-fern-test"]));
});
