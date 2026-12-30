// Extend the round 3 Paint reproduction through Forge's mode switch and remembered brush sizes.
import {plan,speedKey} from "../src/speed-run.js";
import {afterEach,expect,it,vi} from "vitest";
import {questTests} from "../src/quest-tests.js";
import {speedScreen} from "../src/speed-tests.js";
import {StrokeClock} from "../src/stroke-clock.js";
import {Forge} from "../src/forge.js";
import {readFileSync} from "node:fs";
import {effectTools} from "../src/fx-tools.js";
import {normalize,type Recipe} from "../src/voxel/recipe.js";
import {memory} from "./device-memory.js";
afterEach(()=>vi.unstubAllGlobals());
it.each(["Paint","Return","Workshop","plant","land","erode","off","raise","lower","cliff","small gap"])("the guide leaves %s alone and preserves Redo",async path=>{
  vi.stubGlobal("localStorage",memory().store);
  vi.stubGlobal("sessionStorage",memory().store);
  vi.stubGlobal("window",new EventTarget());
  vi.stubGlobal("document",new EventTarget());
  vi.stubGlobal("location",new URL("https://forge.invalid/?speed=1"));
  const rows=new Map<string,any>(),add=(...list:any[])=>list.forEach(r=>rows.set(r.id,r));
  const press=(id:string)=>{const r=rows.get(id);expect(!!r&&!r.hidden?.(),id).toBe(true);r.act();};
  let blocked=true;
  const kit={closeEditor:vi.fn(),editingBlocked:()=>blocked,controls:{means(){},worldMenu(){},addSection(){},say(){},signal(){},add}};
  const clock=new StrokeClock(), proto=Forge.prototype as any;
  let r=normalize(JSON.parse(readFileSync(new URL("../lantern-tarn.json",import.meta.url),"utf8")));
  // Even a quarter-meter change must bypass the editor's wheel command.
  const start=path==="small gap"?4.75:14;
  const f:any={kit,get ready(){return !this.switching;},inXR:true,view:{active:true,zoom(){}},strokeClock:clock,
    mode:"off",radiusM:start,radii:{add:start,erode:9,dig:8},profile:{height:400},useShape:proto.useShape,toggleView(){},openLantern:async()=>true,
    blockout:{state:r.studio,coatings:{},halfExtent:320000,maxHeightM:384,penFace:{cancel(){},back:()=>false},clearRoad(){},
      alignment:{reset(){}},highlight(){},plantRadius:1200,landRadius:1700},
    brush:{visible:false,material:{color:{set(){}}}},resizable:()=>false,
    note(){},speedCounts(){},pen:{close(){}},recipe:()=>r,get strokes(){return r.edits.length;},requested:r.edits.length,displayed:{history:r.edits},changes:[],cursor:0,
    setMode:proto.setMode,toggleLower:proto.toggleLower,get shapingGround(){return this.mode==="add";},captureBrush:proto.captureBrush,get brushHeight(){return this.profile.height;},
    captureCoating(){},elevation:{close(){}},closeStudio(){},cancel(){},showEntrance(){},
    volumes:{showSounds(){},select(){},play(){}},displays:{play(){}},
    fx:{selected:-1,get list(){return r.studio!.effects!;},get current(){return this.list[this.selected]??this.draft;}},
    resize:vi.fn(proto.resize),change:proto.change,setLayout:proto.setLayout,
    changeNow:proto.changeNow,entering:0,enters:proto.enters,doEarly(){},makes:proto.makes,line:proto.line,
    stepDrawing:proto.stepDrawing,stepWith:proto.stepWith,
    undo:proto.undo,inTurn:(proto as any).inTurn,historyStep:(proto as any).historyStep,historyHint:proto.historyHint,refused:{n:0},stepBack:proto.stepBack,stepLayout:proto.stepLayout,
    replace:vi.fn(async (next:Recipe)=>{r=next;f.blockout.state=next.studio;return true;}), refuse:vi.fn()};
  localStorage.setItem(speedKey,JSON.stringify({mode:"desk",run:"stopped",queue:plan("desk"),attempts:[],finished:"stopped"}));
  const trip={canReturn:()=>true,restore:vi.fn()};
  speedScreen(kit as never,f,()=>true,trip as never);
  const update=questTests(kit as never,f);
  effectTools(f,kit.controls as never,add,vi.fn());
  f.speedCommand("open");press("fg-speed-sculpt");
  await Promise.resolve();
  for(let n=20;n<=1600;n+=20){clock.frame(n);update(n);}
  expect(f.sizeHeld).toBe(true);
  expect(f.radiusM).toBe(4.5);
  if(path==="cliff"){
    proto.useForm.call(f,"cliff"); // Also uses Add, but has a size and height of its own.
    blocked=false;
    clock.frame(1620);update(1620);
    expect([f.radiusM,f.profile.height]).toEqual([3.5,1500]);
    press("fg-speed-stop");
    expect([f.radiusM,f.profile.height]).toEqual([3.5,1500]);
    expect(f.resize).not.toHaveBeenCalled();
    return;
  }
  if(path==="lower"){
    f.toggleLower();
    expect([f.mode,f.radiusM]).toEqual(["dig",start]);
    f.radiusM=7;
    blocked=false;
    clock.frame(1620);update(1620);
    press("fg-speed-stop");
    expect([f.radiusM,f.profile.height,f.radii.add]).toEqual([7,400,start]);
    expect(f.resize).not.toHaveBeenCalled();
    return;
  }
  if(path==="small gap"){
    press("fg-speed-stop");
    expect([f.radiusM,f.radii.add]).toEqual([start,start]);
    expect(f.resize).not.toHaveBeenCalled();
    return;
  }
  // While the guide waits, put down Paint and undo a later layout edit.
  press("fg-fx");press("fg-fx-new-Paint");
  await f.change({...r.studio,effects:[...f.fx.list,{...f.fx.draft,path:[[500,0,0]]}]});
  await f.change({...r.studio,sky:0x883300});
  expect(r.studio!.sky).toBe(0x883300);
  await f.undo();
  expect(r.studio!.sky).not.toBe(0x883300);
  f.replace.mockClear();
  const redo=()=>Object.getOwnPropertyDescriptor(proto,"canRedo")!.get!.call(f);
  if(["Paint","Return","Workshop"].includes(path)){
    for(let i=0;i<f.fx.list.length;i++)press("fg-fx-item");
    expect(f.fx.current.kind).toBe("Paint");
  }else if(path==="erode"){
    f.setMode("erode");
    f.profile.height=900;
  }else if(path==="raise")f.useShape();
  else f.setMode("off",path==="off"?null:path);
  expect(redo()).toBe(true);
  const width=r.studio!.effects!.at(-1)!.w;
  blocked=false;
  clock.frame(1620);update(1620); // A final frame may still try to hold the guide's size.
  if(path==="Return")press("fg-speed-return");
  else if(path==="Workshop")expect(f.speedCommand("stop")).toBeTruthy();
  else press("fg-speed-stop");
  await new Promise(r=>setTimeout(r,0));
  expect(f.refuse).not.toHaveBeenCalled();
  expect(trip.restore).toHaveBeenCalledTimes(path==="Return"?1:0);
  expect({width:r.studio!.effects!.at(-1)!.w,redo:redo(),writes:f.replace.mock.calls.length,held:f.sizeHeld})
    .toEqual({width,redo:true,writes:0,held:false});
  expect([f.blockout.landRadius,f.blockout.plantRadius]).toEqual([1700,1200]);
  expect(f.radii).toMatchObject({add:14,erode:9});
  expect([f.radiusM,f.profile.height]).toEqual(path==="erode"?[9,900]:[14,400]);
  if(path!=="erode")expect(f.lastBrush).toMatchObject({op:"add",radius:14000,height:400});
  f.useShape();
  expect(f.radiusM).toBe(14);
  expect(redo()).toBe(true);
  expect(f.resize).not.toHaveBeenCalled();
});
