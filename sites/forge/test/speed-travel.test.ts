import {it,expect,vi,afterEach} from "vitest";
import {Forge} from "../src/forge.js";
import {newRecipe} from "../src/voxel/recipe.js";
import {opening} from "../src/opening.js";
import {BlossomTiles} from "../src/blossom-tiles.js";

vi.hoisted(()=>vi.stubGlobal("__speedTests",true));
afterEach(()=>vi.unstubAllGlobals());

it("restores the drawing's Undo, terrain Redo and opening boundary outside preview builds",()=>{
  const first={id:1}, later={id:2};
  const page={root:"original",strokes:1,cursor:1,changes:["place","copy"],openedWith:0,historyLength:2,
    apart:(Forge.prototype as any).apart,displayed:{history:[first,later]},recipe:()=>({edits:[first]}),kit:{controls:{add(){}}}};
  const restore=Forge.prototype.undoMark.call(page as never,true);
  Object.assign(page,{root:"other",cursor:0,changes:[],openedWith:1,historyLength:1,displayed:{history:[first]}});
  restore();
  expect(page.changes).toEqual([]);
  page.root="original";
  restore();
  expect(page.changes).toEqual(["place","copy"]);
  expect(page.cursor).toBe(1);
  expect(page.displayed.history).toEqual([first,later]);
  expect(page.historyLength).toBe(2);
  expect(page.openedWith).toBe(0);
});

it("a benchmark load never writes the last drawing and only its untouched root is temporary",async()=>{
  const save:boolean[]=[];
  const page={ready:true,recipe:()=>newRecipe(6),pen:{leaving(){}},meshes:new Map(),setMode(){},note(){},root:"drawing",
    async replace(_r:unknown,_h:unknown,_keys:unknown,_kind:string,write:boolean){
      save.push(write); this.root="scene"; return true;
    }};
  const load=Forge.prototype.load.bind(page as never);
  const recipe=newRecipe(1);
  await load(recipe,"forge:",()=>true,undefined,new AbortController().signal);
  expect(save).toEqual([false]);
  const temporary=Object.getOwnPropertyDescriptor(Forge.prototype,"temporarySpeedScene")!.get!;
  expect(temporary.call(page)).toBe(true);
  page.root="edited";
  expect(temporary.call(page)).toBe(false);
  await load(recipe,"forge:");
  expect(save).toEqual([false,true]);
  expect(temporary.call(page)).toBe(false);
});

it.each(["fern","bell"] as const)("aborts a pending %s response body without installing recovery terrain",async map=>{
  const stop=new AbortController();
  let observed:AbortSignal|undefined;
  const read=vi.fn(()=>new Promise<never>((_,reject)=>{
    observed?.addEventListener("abort",()=>reject(stop.signal.reason),{once:true});
  }));
  vi.stubGlobal("fetch",async (_url:unknown,init:RequestInit)=>{
    observed=init.signal??undefined;
    return {ok:true,arrayBuffer:read,json:read};
  });
  const job=map==="fern"?opening(new URL("https://forge.bitblocks.network/?recipe=/examples/fern-falls.json"),stop.signal)
    :BlossomTiles.example("bellwater640",stop.signal);
  await vi.waitFor(()=>expect(read).toHaveBeenCalledOnce());
  stop.abort();
  expect(observed?.aborted).toBe(true);
  await expect(job).rejects.toMatchObject({name:"AbortError"});
});

it("borrows the room settings during a lamp test and releases them without another frame",async()=>{
  vi.useFakeTimers();
  vi.doMock("../src/quest-stops.js",()=>({joinedStops:[{id:"guard",spawn:{x:0,z:0}}]}));
  vi.doMock("../src/speed-exhibit.js",()=>({speedExhibit:async()=>({recipe:newRecipe(1),assets:[]})}));
  try {
    const {guardRoom}=await import("../src/speed-room.js");
    const rooms={enabled:false,bounce:false,baked:false,sharp:false,reflections:true,place:{ready:false}};
    const planting={lowPoly:true,middleLOD:false}, monitor={active:true,toggle(){this.active=!this.active;}};
    const f={inXR:true,ready:true,playing:true,fx:{models:{}},blockout:{planting,coatings:{shade:{rooms}},primeRoomDepth(){}},
      recipe:()=>r,arriveAt:()=>true,sceneFrame:undefined};
    const r=newRecipe(1), ctrl=new AbortController();
    const task=guardRoom({monitor,controls:{}} as never,f as never,"lamps",ctrl.signal,async()=>true);
    await vi.advanceTimersByTimeAsync(250);
    expect(f.sceneFrame).toBeTypeOf("function");
    expect.soft([planting.lowPoly,planting.middleLOD,monitor.active]).toEqual([false,true,false]);
    const stopped = expect(task).rejects.toThrow("Interrupted");
    ctrl.abort();
    expect.soft(f.sceneFrame).toBeUndefined();
    expect.soft([rooms.sharp,rooms.enabled,rooms.reflections,planting.lowPoly,planting.middleLOD,monitor.active]).toEqual([false,false,true,true,false,true]);
    await vi.advanceTimersByTimeAsync(150);
    await stopped;
  } finally {vi.doUnmock("../src/quest-stops.js");vi.doUnmock("../src/speed-exhibit.js");vi.useRealTimers();}
});
