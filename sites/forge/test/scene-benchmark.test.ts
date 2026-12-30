import { fernRoot } from "../src/fern.js";
import { Atmosphere } from "../src/atmosphere.js";
import { beforeEach, expect, it, vi, afterEach } from "vitest";
import { sceneBenchmark, SceneRun } from "../src/scene-benchmark.js";
import { FrameBudget } from "../src/frame-budget.js";
import { StreamPressure, terrainBudgetBytes } from "../src/stream-pressure.js";
import { settingsTaken } from "../src/test-settings.js";
import { TestClock, saveJSON } from "../src/test-readout.js";

vi.mock("nswp-sdk/three", async (real) => ({ ...(await real<object>()), runningBuild: () => "0123456789abcdef".repeat(2), deviceForms: () => ({ touch: false, mouse: true, main: "desk" }) }));
vi.mock("../src/test-readout.js", async (original) => ({
  ...(await original<typeof import("../src/test-readout.js")>()),
  saveJSON: vi.fn(),
}));
vi.mock("nswp-sdk/menu", () => ({ arrivesUnseen: () => false }));
import { featureSize, landscapeTexture } from "../src/voxel/forms.js";

// A finished test sends its result by itself: here to nobody.
const post=vi.fn(async()=>({status:204}));
beforeEach(()=>{settingsTaken.send=true;post.mockClear();vi.stubGlobal("fetch",post);});
afterEach(()=>vi.unstubAllGlobals());
// Lets an answer arrive: the headset's about 72 Hz, or the browser's about its graphics chip.
const answered=()=>new Promise(done=>setTimeout(done));

it("discards a 3 s warm-up, then uses all 30 seconds of rendered frames including hitches and actual draw counts",()=>{
  const run=new SceneRun();
  // Warm-up frames, however slow, are not counted.
  for (let i=0;i<=3;i++) expect(run.frame(i*1000,9,9,99)).toBeUndefined();
  for (let i=1;i<=2990;i++) expect(run.frame(3000+i*10,105,171548,4)).toBeUndefined();
  expect(run.frame(33000,300,481660,8,()=>7.5)).toEqual({name:"map",fps:99.7,frames:2991,p50Ms:10,p95Ms:10,peakMs:100,
    workMs:4,workP95Ms:4,gpuMs:7.5,calls:105,triangles:171548,slowFrames:1});
});

function setup(xr=false) {
  vi.stubGlobal("document",Object.assign(new EventTarget(),{hidden:false}));
  vi.stubGlobal("location",new URL("https://forge.bitblocks.network/"));
  const page={};
  vi.stubGlobal("window",Object.assign(page,{top:page}));
  const session=Object.assign(new EventTarget(),{frameRate:72});
  type Row={id:string;act:()=>void;hidden:()=>boolean;label:string|(()=>string)};
  const entries:Record<string,Row>={};
  const c={say:vi.fn(),add(...rows:Row[]){for(const r of rows)entries[r.id]=r;}};
  const recipe={};
  const f={ready:true,recipe:()=>recipe,group:{visible:true},blockout:{planting:{lowPoly:false,middleLOD:true,generated:{ready:{size:8}}},atmosphere:{shadowsHere:undefined as boolean|undefined,holdStart:Atmosphere.prototype.holdStart}},previewMode:{mode:"game",lighting:"off"},
    inXR:xr,restGround(){},playing:true,bakedGround:true,root:"fedcba9876543210",performanceSample:{test:"lantern-tarn"},
    frameBudget:new FrameBudget(),stream:{pressure:new StreamPressure()},testClock:new TestClock(),
    settling:false,widenDetail(){this.settling=true;},
    sceneFrame:undefined as undefined|((now:number,calls:number,triangles:number,work:number)=>void)};
  const kit={controls:c,editorXR:()=>({getSession:()=>xr?session:undefined,getCamera:()=>({cameras:[{},{}]})})};
  sceneBenchmark(kit as never,f as never,false);
  const label=(id:string)=>{const l=entries["fg-access-test-map"+id].label;return typeof l==="function"?l():l;};
  return {f,c,entries,label,session};
}

it("runs at full detail whatever the governor was at, gives it back, and shows its lines and a local save",async()=>{
  const {f,entries,label}=setup(true);
  f.frameBudget.level=1;
  f.frameBudget.pressure=.4;
  const info=vi.spyOn(console,"info").mockImplementation(()=>{});
  entries["fg-access-test-map"].act();
  await answered();
  expect([f.frameBudget.holding,f.frameBudget.level,f.frameBudget.pressure]).toEqual([true,0,0]);
  // Slow frames and leaving play would move it outside a test.
  f.frameBudget.reset();
  for (let i=0;i<=3400;i++) f.sceneFrame?.(i*10,812,451230,6);
  await answered();
  expect(f.sceneFrame).toBeUndefined();
  expect(f.frameBudget.holding).toBe(false);
  expect([f.frameBudget.level,f.frameBudget.pressure]).toEqual([1,.4]);
  expect(label("-result")).toBe("VR · Play · 100 FPS · p95 10 ms · peak 10 ms · work 6 ms · gpu not reported");
  expect(label("-verdict")).toBe("Smooth: yes. 100 FPS.");
  expect(label("-identity")).toBe("812 draws · 451230 triangles · 2 eyes · 72 Hz · level 0 held · build 01234567 · map fedcba98 · xr");
  // A real headset's numbers go nowhere but by Send, not even to its own log.
  expect(info).not.toHaveBeenCalled();
  info.mockRestore();
  expect(entries["fg-access-test-map-save"].hidden()).toBe(false);
  entries["fg-access-test-map-save"].act();
  expect(vi.mocked(saveJSON).mock.calls[0][0]).toEqual({kind:"forge-readout",version:1,test:"map",mapName:"lantern-tarn",
    build:"01234567",map:"fedcba98",settings:"set",session:"xr",eyes:2,hz:72,hzSource:"session",level:0,reach:80,warmupS:3,seconds:30,
    rows:[{name:"map",frames:3000,fps:100,p50Ms:10,p95Ms:10,peakMs:10,workMs:6,workP95Ms:6,gpuMs:null,calls:812,triangles:451230,slowFrames:0,refreshes:[3000,0,0,0]}]});
});

it("asks BitBrowser for its graphics time as the thirty seconds start, not after them",async()=>{
  const {f,entries,label}=setup(true);
  let frame=0, at=-1;
  const gpuTime=vi.fn(async()=>{at=frame;return {gpuMs:2380,gpuMHz:492,gpuPct:87,stale:3};});
  vi.stubGlobal("nswp",{can:(n:string)=>n==="gpuTime",gpuTime});
  entries["fg-access-test-map"].act();
  await answered();
  for (;frame<=3400;frame++) f.sceneFrame?.(frame*10,812,451230,6);
  await answered();
  expect(gpuTime.mock.calls).toEqual([[30]]);
  expect(at).toBe(300);
  expect(label("-result")).toMatch(/ · gpu 23\.8 ms$/);
});

it("asks BitBrowser for the headset's load over the counted 30 seconds, saves it, and ends a stopped run",async()=>{
  const {f,entries}=setup(true);
  const calls:[string,number][]=[], load={seconds:30,gpuPct:[88,97]};
  let frame=0;
  vi.stubGlobal("nswp",{can:(n:string)=>n==="load",load:async(what:string)=>{calls.push([what,frame]);return what==="start"?true:{load};}});
  const press=(id="")=>entries["fg-access-test-map"+id].act();
  press();
  await answered();
  for (;frame<=3400;frame++) f.sceneFrame?.(frame*10,812,451230,6);
  await answered();
  expect(calls).toEqual([["start",300],["end",frame]]);
  press("-save");
  expect(vi.mocked(saveJSON).mock.lastCall![0]).toMatchObject({kind:"forge-readout",load:{...load,heat:null}});
  press();
  await answered();
  for (frame=0;frame<=500;frame++) f.sceneFrame?.(frame*10,812,451230,6);
  press();
  await answered();
  expect(calls.map((c)=>c[0])).toEqual(["start","end","start","end"]);
});

it("waits for the pages a wider reach covers before it measures, and gives up on ones that never come",async()=>{
  const {f,entries,label}=setup(true), pressure=f.stream.pressure;
  pressure.sample({bytes:terrainBudgetBytes*1.3});
  expect(pressure.reach).toBe(48000);
  entries["fg-access-test-map"].act();
  await answered();
  expect([pressure.reach,f.settling]).toEqual([80000,true]);
  let i=0;
  for (;i<=800;i++) f.sceneFrame?.(i*10,5,500,6);
  f.settling=false;
  for (;i<=3700;i++) f.sceneFrame?.(i*10,812,451230,6);
  expect(f.sceneFrame).toBeDefined();
  for (;i<=3900;i++) f.sceneFrame?.(i*10,812,451230,6);
  await answered();
  expect(f.sceneFrame).toBeUndefined();
  expect(label("-identity")).toMatch(/^812 draws/);
  expect(pressure.reach).toBe(48000);
  entries["fg-access-test-map"].act();
  await answered();
  expect(f.settling).toBe(true);
  for (i=0;i<=3100;i++) f.sceneFrame?.(i*10,5,500,6);
  expect(f.sceneFrame).toBeUndefined();
  expect(label("-result")).toBe("Terrain detail is still loading. Try again in a moment.");
  expect([pressure.reach,f.frameBudget.holding]).toEqual([48000,false]);
});

it("asks for 72 Hz, measures only once the headset has answered, names the rate it got and puts the old one back",async()=>{
  const {f,entries,label,session}=setup(true);
  let answer=()=>{};
  const change=vi.fn((hz:number)=>hz===72?new Promise<void>(done=>{answer=()=>{session.frameRate=72;done();};}):Promise.resolve(void (session.frameRate=hz)));
  Object.assign(session,{frameRate:90,supportedFrameRates:[72,90],updateTargetFrameRate:change});
  entries["fg-access-test-map"].act();
  let i=0;
  for (;i<=1000;i++) f.sceneFrame?.(i*10,5,500,6);
  answer();
  await answered();
  for (;i<=4100;i++) f.sceneFrame?.(i*10,812,451230,6);
  await answered();
  expect(f.sceneFrame).toBeUndefined();
  expect(label("-identity")).toMatch(/^812 draws .* 72 Hz /);
  await answered();
  expect(change.mock.calls).toEqual([[72],[90]]);
  expect(session.frameRate).toBe(90);
  // A rate that changes while measuring is no answer for either rate.
  Object.assign(session,{frameRate:72});
  entries["fg-access-test-map"].act();
  await answered();
  for (i=0;i<=500;i++) f.sceneFrame?.(i*10,812,451230,6);
  session.frameRate=90;
  f.sceneFrame?.(5010,812,451230,6);
  expect(f.sceneFrame).toBeUndefined();
  expect(label("-result")).toBe("Run interrupted");
});

it("measures a flat desktop as one view with unknown Hz and releases the hold when discarded",async()=>{
  const {f,entries,label}=setup(false);
  entries["fg-access-test-map"].act();
  for (let i=0;i<=500;i++) f.sceneFrame?.(i*10,5,500,NaN);
  entries["fg-access-test-map"].act();
  expect(f.frameBudget.holding).toBe(false);
  expect(label("-result")).toBe("Run discarded");
  expect(entries["fg-access-test-map-save"].hidden()).toBe(true);
  entries["fg-access-test-map"].act();
  for (let i=0;i<=3400;i++) f.sceneFrame?.(i*10,5,500,NaN);
  await answered();
  expect(label("-identity")).toBe("5 draws · 500 triangles · 1 view · refresh rate isn't known · level 0 held · build 01234567 · map fedcba98 · desktop-flat");
  expect(label("-local")).toBe("Only a test in VR can be sent. This one stays on this device.");
});
it("sends the result of a public map as visitors see it, and says why not for anything else",async()=>{
  const {f,entries,label,session}=setup(true);
  Object.assign(session,{frameRate:undefined});
  const test=async()=>{
    entries["fg-access-test-map"].act();
    await answered();
    for (let i=0;i<=2600;i++) f.sceneFrame?.(i*13.9,812,451230,6);
    await answered();
    const sent=post.mock.calls.length;
    post.mockClear();
    return {sent,why:label("-local")};
  };
  Object.assign(f,{published:true});
  vi.stubGlobal("location",new URL("https://forge.bitblocks.network/lantern-tarn"));
  expect(await test()).toEqual({sent:1,why:""});
  expect(label("-identity")).toContain(" · about 72 Hz, from the frame times · ");
  // Whatever they had switched: the test sets it, and it is theirs again afterwards.
  f.blockout.planting.lowPoly=true;
  expect(f.bakedGround).toBe(true);
  expect(await test()).toEqual({sent:1,why:""});
  expect([f.blockout.planting.lowPoly,f.bakedGround]).toEqual([true,true]);
  // Until BitPulse can tell these from older ones, nothing goes and nothing says it does.
  settingsTaken.send=false;
  expect(await test()).toEqual({sent:0,why:"This test's results aren't sent at the moment. You can save this one as a file."});
  expect(entries["fg-access-test-map-goes"].hidden()).toBe(true);
  settingsTaken.send=true;
  f.previewMode.lighting="flat";
  expect(await test()).toMatchObject({sent:0,why:expect.stringMatching(/^To share a result, test in Play/)});
  f.previewMode.lighting="off";
  Object.assign(f,{performanceSample:undefined});
  expect(await test()).toMatchObject({sent:0,why:expect.stringMatching(/^Only Forge's own public maps/)});
});
it("draws the sun's shadows as this device starts, and gives the person's choice back",async()=>{
  const {f,entries}=setup(true), air=f.blockout.atmosphere, press=()=>entries["fg-access-test-map"].act();
  air.shadowsHere=true;
  press();
  expect(air.shadowsHere).toBeUndefined();
  press();
  expect(air.shadowsHere).toBe(true);
  // Pressed in the middle, the switch ends the run, and what they pressed stays.
  press();
  air.shadowsHere=false;
  f.sceneFrame!(performance.now(),1,1,1);
  expect([f.sceneFrame,air.shadowsHere]).toEqual([undefined,false]);
});
it("stops on a map change or an interruption without a network submission",()=>{
  vi.stubGlobal("document",new EventTarget());
  const send=vi.fn();
  vi.stubGlobal("fetch",send);
  const c={say:vi.fn(),add:vi.fn()};
  let r={};
  const f={ready:true,recipe:()=>r,group:{visible:true},blockout:{planting:{},atmosphere:{holdStart:Atmosphere.prototype.holdStart}},previewMode:{mode:"game"},
    frameBudget:new FrameBudget(),testClock:new TestClock(),sceneFrame:undefined as undefined|((ms:number)=>void)};
  sceneBenchmark({controls:c} as never,f as never,false);
  const start=c.add.mock.calls[0][0].act;
  start();
  r={};
  f.sceneFrame?.(500);
  expect(f.sceneFrame).toBeUndefined();
  start();
  document.dispatchEvent(new Event("visibilitychange"));
  expect(f.sceneFrame).toBeUndefined();
  start();
  start();
  expect(f.sceneFrame).toBeUndefined();
  expect(send).not.toHaveBeenCalled();
});
it("keeps the effective relief within half a wavelength on large new lifts",()=>{
  const t=landscapeTexture(34510,2000,42,1000);
  expect(t.noise*34510/100).toBeLessThanOrEqual(featureSize(t.scale,1000)/2);
  expect(t.noise).toBeGreaterThan(0);
  expect(landscapeTexture(610,2000,42,1000)).toEqual({noise:42,scale:2000});
  expect(landscapeTexture(2000,500,80)).toEqual({noise:80,scale:500});
});

it("pairs verified Fern Falls runs and restores device preferences, including after Stop",async()=>{
  const {f,entries}=setup(true), plants=f.blockout.planting;
  const on=entries["fg-fern-test"], off=entries["fg-fern-test-off"];
  expect(on.hidden()).toBe(true);
  f.performanceSample={test:"fern-falls"};
  expect(on.hidden()).toBe(true);
  f.root=fernRoot;
  f.bakedGround=true;
  plants.lowPoly=true;
  plants.middleLOD=false;
  expect(off.hidden()).toBe(false);
  for(const middle of [true,false]){
    (middle?on:off).act();
    expect(plants.middleLOD).toBe(middle);
    expect(plants.lowPoly).toBe(false);
    expect(f.bakedGround).toBe(false);
    await answered();
    plants.generated.ready.size=7;
    for(let i=0;i<500;i++)f.sceneFrame?.(i*13.9,500,12000,6);
    plants.generated.ready.size=8;
    for(let i=500;i<2600;i++)f.sceneFrame?.(i*13.9,500,12000,6);
    await answered();
    expect(post).not.toHaveBeenCalled();
    for(let i=2600;i<2900;i++)f.sceneFrame?.(i*13.9,500,12000,6);
    await answered();
    expect(post).toHaveBeenCalledTimes(1);
    const opts=post.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(opts[1].body))).toMatchObject({test:"map",mapRoot:"72962be2",map:middle?"fern-falls-on":"fern-falls-off"});
    post.mockClear();
    expect(plants.middleLOD).toBe(false);
    expect(plants.lowPoly).toBe(true);
    expect(f.bakedGround).toBe(true);
  }
  on.act();
  on.act();
  expect(plants.lowPoly).toBe(true);
  expect(plants.middleLOD).toBe(false);
  expect(f.bakedGround).toBe(true);
  expect(post).not.toHaveBeenCalled();
});

it("measures grass and bare ground separately, stays local and restores the view on stop",async()=>{
  const {f,entries,label}=setup(true);
  const test=entries["fg-access-test-map-grass"], off=vi.fn(), release=vi.fn();
  expect(test.hidden()).toBe(true);
  Object.assign(f,{coverPreview:{size:0}});
  Object.assign(f.blockout.planting,{grassCover:true,hasGrass:true,grass:{pending:false},measureGrass:()=>({off,release})});
  expect(test.hidden()).toBe(false);
  test.act();
  await answered();
  expect(test.hidden()).toBe(true);
  for(let i=0;i<=3400;i++)f.sceneFrame?.(i*10,50,88000,3);
  await answered();
  expect(off).toHaveBeenCalledTimes(1);
  expect(release).not.toHaveBeenCalled();
  for(let i=3401;i<=6800;i++)f.sceneFrame?.(i*10,47,8000,2);
  await answered();
  expect(release).toHaveBeenCalledTimes(1);
  expect(label("-verdict")).toMatch(/^Grass on · 100 FPS/);
  expect(label("-result")).toMatch(/^Grass off · 100 FPS/);
  entries["fg-access-test-map-save"].act();
  expect(vi.mocked(saveJSON).mock.lastCall![0]).toMatchObject({mapName:null,rows:[
    {name:"Grass on",frames:3000,calls:50,triangles:88000},{name:"Grass off",frames:3000,calls:47,triangles:8000},
  ]});
  expect(post).not.toHaveBeenCalled();
  test.act();
  entries["fg-access-test-map"].act();
  expect(release).toHaveBeenCalledTimes(2);
  expect(f.frameBudget.holding).toBe(false);
});

it("prepares only temporary dry grass in unplanted Fern Falls and restores it on interruption",()=>{
  const {f,entries}=setup();
  const release=vi.fn(),measureGrass=vi.fn((_sample:unknown)=>({release,off:vi.fn()}));
  Object.assign(f,{root:fernRoot,performanceSample:{test:"fern-falls"},coverPreview:{size:0}});
  Object.assign(f.blockout,{state:{paint:{grass:[90,170,60]}},soil:(x:number)=>x<0?3900:4200,
    water:{surfaceLevel:()=>4000},clear:()=>true});
  Object.assign(f.blockout.planting,{hasGrass:false,grassCover:true,grass:{pending:false},measureGrass});
  const row=entries["fg-access-test-map-grass"];
  expect(row.hidden()).toBe(false);
  row.act();
  expect(measureGrass.mock.calls[0][0]).toMatchObject({roots:{designs:[{kind:"grass",count:288}]}});
  document.dispatchEvent(new Event("visibilitychange"));
  expect(release).toHaveBeenCalledTimes(1);
  expect(f.sceneFrame).toBeUndefined();
  expect(f.frameBudget.holding).toBe(false);
});
