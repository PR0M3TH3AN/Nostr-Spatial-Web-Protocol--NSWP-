import { afterEach, expect, it, vi } from "vitest";
import { writers, databases, coordination } from "./x10-storage.js";
import { CostRun, type CostPage } from "../src/room-costs.js";
import { thereAndBack, type Away } from "../src/room-costs-plan.js";
import { X10Tour } from "../src/x10-speed-tour.js";
import { x10 } from "../src/x10-spots.js";
import { roomCosts, freshHex, type RunHead } from "../src/room-costs-body.js";
import { keep, kept, ranAs, sendKept } from "../src/outbox.js";
import { sharing } from "../src/share-tests.js";
// @ts-expect-error Script of the build
import { isolate, address, x10Flag, routeAssets } from "../x10-door.mjs";
vi.hoisted(() => { Object.assign(globalThis, { __x10Try:true, __x10SpeedTour:true }); });
vi.mock("nswp-sdk/menu", () => ({ arrivesUnseen: () => false }));
afterEach(() => {vi.useRealTimers();vi.unstubAllGlobals();});

const live = () => {
  const data = new Map([["forge:"+"a".repeat(64),"real drawing"],["forge:share-tests","1"],["forge:unsent-tests","live queue"],
    ["forge:saving-test","a".repeat(64)+" "+Date.now()],["nswp:unseen","0"],["nswp:comfort","turn"],["unknown","future key"]]);
  for (const key of Object.values(writers).flat()) {
    const k = key.replaceAll("*","a".repeat(64));
    if (!data.has(k)) data.set(k,JSON.stringify({world:"b".repeat(24),name:"Home",root:"d".repeat(64)}));
  }
  return { data, getItem:(k:string)=>data.get(k)??null, setItem:(k:string,v:string)=>data.set(k,v), removeItem:(k:string)=>data.delete(k) };
};
function open() {
  const local=live(), tab=live(), before=[new Map(local.data),new Map(tab.data)];
  const page:any = {localStorage:local, sessionStorage:tab, indexedDB:{}, caches:{}, BroadcastChannel:class {}, navigator:{locks:{},storage:{}}, document:{}, addEventListener:vi.fn()};
  isolate(page);
  page.top=page;
  for(const [key,value] of Object.entries({window:page,localStorage:page.localStorage,sessionStorage:page.sessionStorage,navigator:page.navigator,location:new URL(address),fetch:vi.fn()})) vi.stubGlobal(key,value);
  return {page,local,unchanged:()=>expect([new Map([...local.data].filter(([key])=>!key.startsWith("x10-try:"))),tab.data]).toEqual(before)};
}
it("accepts only the one address with both flags and no other try",()=>{
  const flags=["--quest-tour","--x10-speed-tour"], arg="--x10-to-try="+address;
  expect(x10Flag(flags)).toBe(false);
  expect(x10Flag([...flags,arg])).toBe(true);
  for(const args of [[arg],[arg,flags[0]],[arg,flags[1]],[...flags,arg,arg],[...flags,arg+"?test"],[...flags,arg.slice(0,-1)],[...flags,arg.replace("https","http")],[...flags,arg,"--rifle-to-try=https://preview.example/test/"]])expect(()=>x10Flag(args)).toThrow();
});
it("keeps future names, deletes, databases, workers, locks, channels and both storage areas private",()=>{
  const {page,local,unchanged}=open();
  for(const area of [page.localStorage,page.sessionStorage]) {
    expect(area.getItem("unknown")).toBeNull(); expect(area.getItem("forge:saving-test")).toBeNull();
    area.setItem("unknown","other"); area.removeItem("nswp:comfort"); area.clear();
    expect(area.length).toBe(0);
  }
  const worker:any={navigator:{locks:{}}, indexedDB:{}, caches:{}};
  isolate(worker);
  for(const world of [worker,page]){
    for(const key of ["indexedDB","caches","BroadcastChannel","SharedWorker"])expect(world[key]).toBeUndefined();
    expect(world.navigator.locks).toBeUndefined();
  }
  expect(()=>isolate(Object.defineProperty({navigator:{}},"indexedDB",{value:{}}))).toThrow();
  local.data.set("forge:share-tests","0");
  sharing.on=true;
  expect(sharing.on).toBe(false);
  local.data.set("forge:share-tests","1");
  unchanged();
});
it("keeps off off after a reload, whichever page said it, and never writes the live switch",()=>{
  const local=live(), visit=()=>{
    const page:any={localStorage:local,sessionStorage:live(),indexedDB:{},caches:{},BroadcastChannel:class {},navigator:{locks:{},storage:{}},document:{},addEventListener:vi.fn()};
    isolate(page); return page.localStorage;
  };
  for(const [key,off,on] of [["forge:share-tests","0","1"],["nswp:unseen","1","0"]] as const){
    visit().setItem(key,off);
    expect(visit().getItem(key)).toBe(off);
    visit().clear();
    expect(visit().getItem(key)).toBe(off);
    expect(local.data.get(key)).toBe(on);
    visit().setItem(key,on);
    expect(visit().getItem(key)).toBe(on);
    local.data.set(key,off);
    expect(visit().getItem(key)).toBe(off);
    local.data.set(key,on);
  }
});
it("routes requests and workers to this folder only",()=>{
  const page={document:{baseURI:address},location:new URL(address),fetch:vi.fn(),Worker:class {constructor(readonly url:string){}}};
  const ask=page.fetch;
  routeAssets(page,["places","forge-worker.js"]);
  page.fetch(new Request(page.location.origin+"/places/guard-evening.light"));
  expect(ask.mock.calls[0]![0].url).toBe(address+"places/guard-evening.light");
  expect(new page.Worker("/forge-worker.js?v=3").url).toBe(address+"forge-worker.js?v=3");
  page.fetch("https://elsewhere.example/places/a");expect(ask).toHaveBeenLastCalledWith("https://elsewhere.example/places/a",undefined);
});

it.each([2,4,10])("finishes nine slow stops at %i FPS, sends full and nothing first, preserves the live stores",async fps=>{
  vi.useFakeTimers();
  const {local,unchanged}=open(), step=1000/fps;
  let frame: Parameters<CostPage["listen"]>[0], active:CostRun|undefined, away:Away="full";
  const page:CostPage={inXR:()=>true,picture:()=>"a",interruptions:()=>0,seen:()=>true,programs:()=>3,
    graphics:()=>away==="nothing"?1:1000/fps,listen:f=>{frame=f;},hold(){},load:()=>undefined};
  const t=new X10Tour({
    begin(){},move:async()=>{},stop(){active?.stop();},busy:()=>false,restore(){},finish(){},refresh(){},sharing:()=>"",
    measure(spot) {
      const room={map:"guard" as const,parts:()=>[...spot.parts],away:(p:Away)=>{away=p;},ready:()=>true,inPlace:()=>true,whole:()=>true,choices:()=>"",lamps:()=>"finished" as const,lend(){}};
      active=new CostRun(room,page,thereAndBack(spot.parts),()=>{},undefined,true);
      return active.start();
    }
  });
  const done=t.start();
  for(let i=0;t.running && i<10000;i++){
    vi.advanceTimersByTime(step);
    frame?.(performance.now(),330,10000,12);
    await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
  }
  expect(t.running).toBe(false); await done;
  expect(t.list).toHaveLength(9);
  expect(t.list.map(r=>r.spot.id)).toEqual(x10.map(s=>s.id));
  for (const r of t.list) {
    expect(r.fps).toBeCloseTo(fps);
    expect(r.turns.slice(0,3).map(v=>v.name)).toEqual(["full","nothing","full"]);
    expect(r.line).not.toContain("Everything drawn");
    const head:RunHead={map:("x10-"+r.spot.id) as RunHead["map"],planned:r.turns.length,run:freshHex(),whole:true,lamps:"finished",picture:{width:1680,height:1760,samples:4,route:"projection"} as never,overlap:null,ran:ranAs("xr"),session:"xr",hz:72};
    let first=0;
    for(let n=1;n<r.turns.length;n++) if(r.turns[n]!.name==="full"){
      const body=roomCosts(head,first,r.turns.slice(first,n+1),"a".repeat(32));
      expect(body).toBeDefined();
      expect(keep({own:true,body:body!,load:null,state:"unconfirmed"})).toBe(true);
      first=n+1;
    }
  }
  expect(kept()).toHaveLength(27);
  local.data.set("forge:share-tests","0");
  await sendKept(()=>{});
  expect(fetch).not.toHaveBeenCalled();
  local.data.set("forge:share-tests","1");
  unchanged();
});

it.each(["steady","all waiting","late changes"])("runs all nine at 12 fps with real pacing and 400 ms readback, %s", async mode => {
  vi.useFakeTimers();
  const start = performance.now(), names: string[] = [];
  let frame: Parameters<CostPage["listen"]>[0], active: CostRun | undefined;
  const page: CostPage = {
    inXR: () => true, picture: () => "base", interruptions: () => 0, seen: () => true, programs: () => 144,
    graphics: () => 64, listen: f => { frame = f; }, hold() {},
    load: () => ({ end: () => new Promise(done => setTimeout(() => done({load:null, overlap:false}), 400)) }),
  };
  const tour = new X10Tour({
    begin(){}, move: () => new Promise(done => setTimeout(done, 200)), stop(){active?.stop();}, busy:()=>false,
    restore(){}, finish(){}, refresh(){}, sharing:()=>"",
    measure(spot) {
      const room = { map:"guard" as const, parts:()=>[...spot.parts], away(){}, whole:()=>true, choices:()=>"", lamps:()=>"finished" as const,
        ready:()=> mode === "steady" || mode === "late changes" && active!.at < spot.parts.length + 1, inPlace:()=>true, lend(){} };
      active = new CostRun(room, page, thereAndBack(spot.parts), () => {}, undefined, true);
      names.push(spot.id);
      return active.start();
    },
  });
  const done = tour.start();
  for (let i=0; tour.running && i<12*60*12; i++) {
    vi.advanceTimersByTime(1000/12);
    frame?.(performance.now(), 600, 1e6, 32);
    await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
  }
  expect(tour.running).toBe(false);
  await done;
  expect(names).toEqual(x10.map(s=>s.id));
  expect(tour.list.flatMap(r=>r.turns)).toHaveLength(mode === "steady" ? 73 : 36);
  const seconds = (performance.now()-start)/1000;
  expect(seconds).toBeGreaterThan(440);
  expect(seconds).toBeLessThan(720);
});

it("keeps the closed dark control and shortens only the remaining order", async () => {
  const source = ["furniture","evening"] as const;
  let frame: Parameters<CostPage["listen"]>[0];
  const page:CostPage={inXR:()=>true,picture:()=>"base",interruptions:()=>0,seen:()=>true,programs:()=>8,
    graphics:()=>120,listen:f=>{frame=f;},hold(){},load:()=>undefined};
  const room = { map:"guard" as const, parts:()=>[...source], away(){}, ready:()=>run.at < 3, inPlace:()=>true, whole:()=>true, choices:()=>"", lamps:()=>"finished" as const, lend(){} };
  const pieces: number[][] = [];
  const run:CostRun=new CostRun(room,page,thereAndBack(source),()=>{
    if(run.closed.length===run.at) pieces.push([run.at,run.order.length]);
  },undefined,true);
  const done = run.start();
  for(let n=0;run.running && n<900;n++){
    frame?.(n*125,100,1e6,32);
    await Promise.resolve();
  }
  expect(run.running).toBe(false);
  expect((await done).turns.map(t=>t.name)).toEqual(["full","nothing","full","furniture","evening","full"]);
  expect(pieces).toEqual([[3,9],[6,6]]);
});

it("keeps each inventoried writer private, including aliases, iteration, clear and future keys",()=>{
  const {page,unchanged}=open();
  for (const area of [page.localStorage,page.sessionStorage]) {
    expect(area.length).toBe(0);
    for (const key of Object.values(writers).flat()) {
      const k=key.replaceAll("*","a".repeat(64));
      expect(area.getItem(k),k).toBeNull();
      area.setItem(k,"private");
      area.removeItem(k);
    }
    area.setItem("unlisted-key","local");
    expect(area.key(0)).toBe("unlisted-key");
    area.clear();
  }
  expect(Object.keys(databases)).toContain("forge-device");
  expect(Object.keys(coordination)).toContain("forge-account:*");
  unchanged();
});
