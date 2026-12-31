import {afterEach,beforeEach,expect,it,vi} from "vitest";
import {account,signer} from "./worlds-page.js";
import {memory} from "./device-memory.js";
vi.hoisted(()=>{vi.stubGlobal("__myModels",true);vi.stubGlobal("__forgeLibrary",true);});
const {snapshot,ModelShelf,StudioKeeper,mergeModels,modelBatch,readBatches,readModels,myModels}=await import("../src/my-models.js");
const {assetId,putModel}=await import("../src/studio-assets.js");
const {Draft,draftKey,lantern}=await import("../src/studio-model.js");
const {blank}=await import("../src/studio-tree.js");
const {localPrefix}=await import("../src/library.js");
const {FORMAT_WAITING}=await import("../src/far-switch.js");
const {savedBytes}=await import("../src/room.js");
const {keepName}=await import("../src/studio-names.js");
const {commands}=await import("../src/workshop.js");
const {modelCommand}=await import("../src/mine-workshop.js");
const {newRecipe}=await import("../src/voxel/recipe.js");
const {wrist}=await import("./library-wrist.js");
beforeEach(()=>{
  account.reset();signer.state="locked";
  vi.stubGlobal("localStorage",memory().store);
});
afterEach(()=>{vi.useRealTimers();vi.restoreAllMocks();vi.unstubAllGlobals();});

it("reads the earlier named draft, leaves its bytes intact and saves each new Studio line immediately",async()=>{
  const m=lantern(),raw=JSON.stringify(m);
  localStorage.setItem(draftKey,raw);keepName(m,"Desk lamp");
  const d=new Draft(),s=myModels(),keep=new StudioKeeper(d,words=>{throw Error(words);});
  await s.open();expect(s.cards.map(c=>c.name)).toEqual(["Desk lamp"]);
  d.restore(JSON.stringify(blank()),"Box");keep.observe();
  d.restore(raw,"Other lamp");keep.observe();
  await keep.save();
  d.history(false);d.rename("Small box");keep.observe();await keep.save();
  const reopened=new ModelShelf(null);await reopened.open();
  expect(reopened.cards.map(c=>c.name).sort()).toEqual(["Desk lamp","Other lamp","Small box"]);
  expect(localStorage.getItem(draftKey)).toBe(raw);
  expect(JSON.parse(localStorage.getItem("forge:models:library")!).format).toBe(FORMAT_WAITING);
});

it("merges two offline changes even if the original or a deletion arrives last",()=>{
  const a=snapshot(blank(),"Box"),b=snapshot(blank(),"One"),c=snapshot(blank(),"Two");
  const first={cards:[a],gone:[]},left={cards:[b],gone:[a.rev]},right={cards:[c],gone:[a.rev]};
  for(const order of [[first,left,right],[right,first,left],[right,left,right,first]]){
    const s=order.reduce(mergeModels,readModels(null));
    expect(s.cards.map(m=>m.name).sort()).toEqual(["One","Two"]);
    expect(mergeModels(s,{cards:[],gone:[b.rev]}).cards).toEqual([c]);
  }
  expect(()=>readModels(JSON.stringify({format:FORMAT_WAITING+1,...first}))).toThrow();
  expect(()=>readModels(JSON.stringify({format:FORMAT_WAITING,cards:[{...a,hash:b.rev}],gone:[]}))).toThrow();
});

it("round trips private saves on the existing account stand-in and keeps both devices' children",async()=>{
  signer.state="unlocked";
  const a=snapshot(blank(),"Box"),b=snapshot(blank(),"Left"),c=snapshot(lantern(),"Right");
  const left=new ModelShelf(signer.pubkey),right=new ModelShelf(signer.pubkey);
  const first=memory(),other=memory();vi.stubGlobal("localStorage",first.store);
  await left.change(undefined,a);await left.flush();
  vi.stubGlobal("localStorage",other.store);await right.refresh();
  expect(right.cards).toEqual([a]);
  await right.change(a,b);await right.flush();
  vi.stubGlobal("localStorage",first.store);await left.change(a,c);await left.flush();
  await left.refresh();expect(left.cards.map(v=>v.name).sort()).toEqual(["Left","Right"]);
  expect(account.signed.every(k=>k.startsWith("fg-m-"))).toBe(true);
  expect(first.store.getItem(localPrefix(signer.pubkey)+"models:library")).toBeTruthy();
  signer.state="locked";expect(left.cards).toEqual([]);
});

it("keeps the device copy after an account refusal and retries after room is made",async()=>{
  signer.state="unlocked";
  const a=snapshot(lantern(),"Light"),s=new ModelShelf(signer.pubkey);
  await s.change(undefined,a);account.refuse=()=>true;
  await expect(s.flush()).rejects.toThrow();
  expect(s.message).toContain("Make room");
  const again=new ModelShelf(signer.pubkey);await again.open();expect(again.cards).toEqual([a]);
  account.refuse=()=>false;await again.flush();
  expect(account.db.size).toBeGreaterThan(0);
});

it("measures 50 distinct lantern drafts and refuses damaged account batches",async()=>{
  const cards=Array.from({length:50},(_,i)=>{
    const m=lantern();m.parts[0].width+=i;
    return snapshot(m,"Lamp "+(i+1));
  });
  const sizes:number[]=[];
  for(const group of [cards.slice(0,40),cards.slice(40)]){
    const batch=await modelBatch({cards:group,gone:[]});
    sizes.push(...batch.map(b=>b.data.length));
    expect(batch.every(b=>b.data.length<=32768&&b.slot.length<=32)).toBe(true);
    expect((await readBatches(new Map(batch.map(b=>[b.slot,b.data]))))[0].cards).toEqual(group);
    await expect(readBatches(new Map([[batch[0].slot,batch[0].data+"x"]]))).rejects.toThrow();
  }
  const local=JSON.stringify({format:FORMAT_WAITING,cards,gone:[],pending:[]});
  console.log("50 lamps, device UTF-8 bytes, batched account estimate, separate account estimate",new TextEncoder().encode(local).length,
    sizes.reduce((s,n)=>s+savedBytes([n]),0),(await Promise.all(cards.map(async c=>savedBytes((await modelBatch({cards:[c],gone:[]})).map(r=>r.data.length))))).reduce((a,b)=>a+b,0));
});

it("wrist buttons duplicate, rename, delete and undo a card without touching a placed copy",async()=>{
  const {f,select,run,targets}=wrist();
  const a=snapshot(blank(),"Block"),s=myModels();
  await s.open();await s.change(undefined,a);
  const placed=putModel(undefined,structuredClone(a.model),{x:0,y:0,z:0,yaw:0,scale:100});
  f.blockout.state.models=placed;
  const raw=JSON.stringify(placed);
  await run("arm-library");await select("Mine");await select("Block");
  expect(targets().map(t=>t.label)).toEqual(expect.arrayContaining(["Place","Change","Duplicate","Rename","Delete"]));
  await select("Duplicate");await select("Copy of Block");await run("fg-library-mine-rename","Tall");
  await select("Tall");await select("Delete");
  expect(s.cards.map(c=>c.name)).toEqual(["Block"]);
  await select("Undo");expect(s.cards.map(c=>c.name).sort()).toEqual(["Block","Tall"]);
  expect(JSON.stringify(f.blockout.state.models)).toBe(raw);
});

it("puts the agent commands last and places an independent copy with one world edit",async()=>{
  expect(commands.slice(-4).map(c=>c.name)).toEqual(["my_models","add_model","place_model","logic"]);
  const recipe=newRecipe(3),take=vi.fn(async()=>undefined),steps:Function[]=[];
  const f:any={gameSession:1,refreshActions(){},localStep(v:Function){steps.push(v);},
    workshopPage:()=>({recipe:()=>recipe,busy:()=>undefined,ground:()=>0,take})};
  const {id,name,...part}=blank().parts[0];
  const added=await modelCommand(f,"add_model",{name:"Box",parts:[part]});
  expect(steps).toHaveLength(1);
  const list=await modelCommand(f,"my_models",{});
  expect(list.models).toMatchObject([{name:"Box",model:added.model,fit:"Fits"}]);
  const input={model:added.model,x:1,z:-2};
  await modelCommand(f,"place_model",{...input,try:true});expect(take).not.toHaveBeenCalled();
  await modelCommand(f,"place_model",input);expect(take).toHaveBeenCalledTimes(1);
  const placed=(take.mock.calls[0] as any)[0].models[0];
  expect(placed.hash).toBe(assetId(blank()));
  expect(placed.model).not.toBe(myModels().cards[0].model);
  expect(placed.poses[0]).toMatchObject({x:1000,y:0,z:-2000});
});

it("renaming in Studio cannot reimport the old browser model under a second name",async()=>{
  const m=blank(),s=new ModelShelf(null);
  localStorage.setItem(draftKey,JSON.stringify(m));keepName(m,"Original");
  await s.open();
  const renamed=snapshot(m,"Changed");
  keepName(m,"Changed");await s.change(s.cards[0],renamed);await s.open();
  expect(s.cards).toEqual([renamed]);
});
