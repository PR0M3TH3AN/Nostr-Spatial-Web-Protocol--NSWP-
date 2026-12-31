import { afterEach, expect, it, vi } from "vitest";
import { X10Looks, enhancedShafts } from "../src/x10-looks.js";
import { eveningCheaper, type Setup } from "../src/room-atmosphere.js";
import { closeCheaper, type CloseSetup } from "../src/close-room-stop.js";
import type { CostPage } from "../src/room-costs.js";

afterEach(() => vi.unstubAllGlobals());
function trial() {
  const events = new EventTarget();
  vi.stubGlobal("addEventListener",events.addEventListener.bind(events));
  vi.stubGlobal("removeEventListener",events.removeEventListener.bind(events));
  const close = { on:true, setup:{...closeCheaper,enhanced:true}, held:undefined as CloseSetup|undefined };
  const mood = { on:true, setup:{...eveningCheaper,shafts:enhancedShafts}, held:undefined as Setup|undefined };
  let frame: Parameters<CostPage["listen"]>[0], held=false, lent=false, busy=false;
  const page: CostPage = {
    listen: f=>{frame=f;}, hold:on=>{held=on;}, inXR:()=>true, seen:()=>true, picture:()=>"stereo", programs:()=>10,
    interruptions:()=>0, graphics:()=>20, load:()=>undefined,
  };
  const room = {lend:(on:boolean)=>{lent=on;},ready:()=>true,inPlace:()=>true,away:()=>{close.held=undefined;mood.held=undefined;}};
  const say=vi.fn(), test=new X10Looks({say,add:vi.fn()},close,mood,room,page,()=>busy);
  const [flip,time,,result]=test.rows();
  return {close,mood,events,test,say,flip:flip!,time:time!,result:result!,busy:()=>{busy=true;},
    tick:(now:number)=>frame?.(now,10,20,3),clean:()=>!held&&!lent&&!frame&&!close.held&&!mood.held};
}

it("switches only the look, and leaves other measurements alone",()=>{
  const s=trial(), before=JSON.stringify([s.close.setup,s.mood.setup]);
  s.flip.act();
  expect([s.close.setup.enhanced,s.mood.setup.shafts]).toEqual([false,25]);
  s.flip.act();
  expect(JSON.stringify([s.close.setup,s.mood.setup])).toBe(before);
  s.busy();
  expect(s.flip.hidden!()).toBe(true);
  s.flip.act(); s.time.act();
  expect(s.clean()).toBe(true);
  expect(JSON.stringify([s.close.setup,s.mood.setup])).toBe(before);
});
it("alternates in both orders and restores the user's original look",async()=>{
  const s=trial();
  s.flip.act(); s.say.mockClear();
  s.time.act();
  expect(s.flip.hidden!()).toBe(true);
  for(let now=1;now<38000 && s.test.running;now+=50){
    s.tick(now);
    if(s.close.held) expect(s.mood.held!.shafts).toBe(s.close.held.enhanced ? enhancedShafts : 25);
    await Promise.resolve();
  }
  await Promise.resolve();
  expect(s.say.mock.calls.slice(0,4).map(call=>call[0][0])).toEqual(["A","B","B","A"]);
  expect(s.say.mock.lastCall![0]).toContain("20.0 fps");
  expect(s.result.hidden!()).toBe(false);
  expect(s.clean()).toBe(true);
  expect([s.close.setup.enhanced,s.mood.setup.shafts]).toEqual([false,25]);
});
it("releases the picture on stop or page exit, without reporting a partial result",async()=>{
  const s=trial();
  for(const stop of [()=>s.time.act(),()=>s.events.dispatchEvent(new Event("pagehide"))]){
    s.time.act(); s.tick(1); s.tick(500);
    expect(s.test.running).toBe(true);
    stop(); await Promise.resolve();
    expect(s.clean()).toBe(true);
    expect(s.result.hidden!()).toBe(true);
  }
});
