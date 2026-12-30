import { afterEach, expect, it, vi } from "vitest";
import { houseTest } from "../src/watch-house.js";
import { houses } from "../src/speed-drivers.js";
import { readJournal, SpeedRun } from "../src/speed-run.js";
vi.hoisted(()=>vi.stubGlobal("__speedTests",true));
vi.mock("../src/builder.js", () => ({Builder:class {constructor(){throw Error("Unexpected build");}}}));
vi.mock("nswp-sdk/menu",()=>({arrivesUnseen:()=>false}));
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();});

// Reproduction adapted from the round-one review.
it.each(["stop","suspend","timeout"] as const)("releases the run on %s during Bellwater opening with no more frames",async action=>{
  vi.useFakeTimers();
  let open!:()=>void;
  const loading=new Promise<void>(resolve=>{open=resolve;});
  const kit={controls:{addSection(){},add(){},say(){},signal(){}}};
  const f={
    inXR:true, stream:{bundled:true}, recipe:()=>({boundsMm:[0,0,0,320000]}),
    arriveAt:(views:Generator)=>views.next().value,
    openBellwater:vi.fn(async ({land}:{land:()=>boolean})=>{await loading;return land();})
  };
  const frame=houseTest(kit as never,f as never);
  const driver=houses.get(f as never)!;
  let saved:string|null=null;
  const device={getItem:()=>saved,setItem:(_:string,value:string)=>{saved=value;}};
  const run=new SpeedRun(device,work=>work(),{
    update(){}, counts:()=>undefined,
    async measure(key,signal){
      if(key!=="house")return {outcome:"skipped",note:"Fixture"};
      await driver(signal,key);
      if(action==="timeout")return {outcome:"skipped",note:"No arrival"};
      return {outcome:"interrupted",note:"Stopped"};
    }
  });
  const done=run.begin("headset");
  await vi.advanceTimersByTimeAsync(1);
  expect(f.openBellwater).toHaveBeenCalledOnce();
  expect(readJournal(device)?.started).toBe("house");
  if(action!=="timeout")run[action]();
  open();
  await vi.advanceTimersByTimeAsync(40000);
  const held=run.busy;
  // Feed the previously missing frame so even a failing case cleans up.
  frame(performance.now());
  if (held) run.stop();
  await done;
  expect(run.busy).toBe(false);
  expect(held,"still waiting for a render frame after cancellation or the arrival deadline").toBe(false);
});
