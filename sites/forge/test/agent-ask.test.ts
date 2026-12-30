import { expect, it, vi } from "vitest";
import { normalize, stateRoot } from "../src/voxel/recipe.js";
import { opening } from "../src/opening.js";
import { clearing } from "../../../trials/forge-agent-clearing.mjs";
import { planCommand } from "../src/workshop.js";
import { planRows } from "../src/agent-plan-controls.js";
import { campSteps } from "../src/agent-plan.js";
import { setup, spot, Workers } from "./agent-plan-page.js";

it("can inspect the local shelf, ask about a point, check, change and decline without writing",async()=>{
  const {plans,f,raw,root,network}=await setup(),saved=[...raw];
  for(const category of ["material","library","effect","plant"]){
    const a=await plans.run("search",{category,limit:2});
    expect(a).toMatchObject({ok:true,results:[{asset:expect.any(String),size:expect.anything()},expect.anything()]});
  }
  expect(await plans.run("look",spot)).toMatchObject({ok:true,pieces:[]});
  expect(await plans.run("check",{steps:campSteps(spot)})).toMatchObject({ok:true,approval:false});
  expect(f.group.getObjectByName("forge-plan")).toBeUndefined();
  await plans.ask(spot);
  expect(plans.phase,plans.line).toBe("review");
  expect(f.group.getObjectByName("forge-plan")).toBeDefined();
  plans.change();await plans.vary();expect(plans.line).toMatch(/8 pieces/);
  plans.change();await plans.vary();expect(plans.line).toMatch(/lamp/);
  plans.stop();
  expect(f.group.getObjectByName("forge-plan")).toBeUndefined();
  expect(f.root).toBe(root);expect(f.steps).toBe(0);
  expect([...raw]).toEqual(saved);expect(network).not.toHaveBeenCalled();
});
it("lands real stages with one history entry, reopens, undoes and redoes",async()=>{
  const stages:string[]=[];
  const {plans,f,raw,root}=await setup(async()=>{stages.push(f.root!);});
  await plans.ask(spot);expect(plans.phase,plans.line).toBe("review");
  await Promise.all([plans.build(),plans.build()]);
  expect(plans.phase,plans.line).toBe("done");
  expect(new Set(stages).size,plans.line).toBe(3);
  expect(f.steps).toBe(1);
  expect(f.recipe().studio?.effects?.[0].burst).toBe("Fire");
  const camp=f.root;
  expect(camp).toBe(await stateRoot(f.recipe()));
  expect(raw.get("forge:last")).toBe(camp);
  const next=await opening(new URL("https://forge.test/?resume=1"));
  expect(next.recipe).toEqual(f.recipe());
  await f.undo();expect(f.root).toBe(root);expect(f.steps).toBe(0);
  await f.redo();expect(f.root).toBe(camp);
});
it("keeps the first stage on Stop and can take it back",async()=>{
  const {plans,f,root}=await setup(async()=>plans.stop());
  await plans.ask(spot);await plans.build();
  expect(plans.line).toContain("Stopped after 4");
  expect(f.steps).toBe(1);expect(f.root).not.toBe(root);
  expect(f.recipe().studio?.effects).toBeUndefined();
  await plans.takeBack();
  expect(f.root,plans.line).toBe(root);expect(f.steps).toBe(0);
});
it("rechecks the footprint and preserves unrelated edits on both sides of Build",async()=>{
  const {plans,f}=await setup();
  await plans.ask(spot);
  await f.change({...f.blockout.state,fill:178});
  await plans.build();
  expect(plans.line).toContain("Rechecked");
  expect(f.recipe().studio?.fill).toBe(178);
  await f.change({...f.blockout.state,fill:221});
  await plans.takeBack();
  expect(plans.phase,plans.line).toBe("idle");
  expect(f.recipe().studio?.fill).toBe(221);
  expect(f.recipe().studio?.models).toBeUndefined();
  expect(f.recipe().studio?.effects).toBeUndefined();
});
it("refuses bad instructions, water, a wall newly across the plan and a stroke still saving",async()=>{
  const {plans,f,root}=await setup();
  const check=async(steps:unknown)=>String((await plans.run("check",{steps})).error);
  expect(await check(Array(33).fill(campSteps(spot)[0]))).toMatch(/32/);
  expect(await check([{do:"remove",piece:"A"}])).toMatch(/local pieces/);
  expect(await check([{do:"use",asset:"sky",set:spot}])).toMatch(/local pieces/);
  f.unkept=true;expect(await check(campSteps(spot))).toMatch(/save/);f.unkept=false;
  const level=vi.spyOn(f.blockout.water,"waterLevel").mockReturnValue(9000);
  expect(await check(campSteps(spot))).toMatch(/water/);level.mockRestore();
  expect(f.root).toBe(root);
  await plans.ask(spot);
  await f.change({...f.blockout.state,blocks:[{type:"wall",x:-1000,z:0,w:2000,h:2200,d:180,thickness:180,finish:"gray",y:4000}]});
  const wall=f.root;await plans.build();
  expect(plans.line).toMatch(/wall/);
  expect(f.root).toBe(wall);
});
it("stops before the next stage if a hand edits, preserving that edit through Take it back",async()=>{
  const {plans,f}=await setup(async()=>{
    await f.change({...f.blockout.state,fill:231});
  });
  await plans.ask(spot);await plans.build();
  expect(plans.line).toMatch(/world changed/);
  expect(f.steps).toBe(2);
  expect(f.recipe().studio?.fill).toBe(231);
  await plans.takeBack();
  expect(plans.phase,plans.line).toBe("idle");
  expect(f.recipe().studio?.fill).toBe(231);
  expect(f.recipe().studio?.models).toBeUndefined();
});
it("leaves a piece the visitor changed and takes back only the rest",async()=>{
  const {plans,f}=await setup();
  await plans.ask(spot);await plans.build();
  const state=structuredClone(f.blockout.state),pose=state.models![1].poses[0];
  pose.x=7000;
  await f.change(state);
  await plans.takeBack();
  expect(plans.phase,plans.line).toBe("idle");
  expect(f.blockout.state.models?.flatMap(a=>a.poses)).toEqual([pose]);
  expect(f.blockout.state.effects).toBeUndefined();
});
it("does not undo a visitor edit made after their own Undo",async()=>{
  const {plans,f}=await setup();
  await plans.ask(spot);await plans.build();
  await f.undo();await f.change({...f.blockout.state,fill:99});
  const latest=f.root;
  await plans.takeBack();
  expect(f.root).toBe(latest);
});
it("cancels during a preview with an unanswered worker and ignores a late reply",async()=>{
  const {plans,f,root}=await setup();
  let release!:()=>void;
  const send=Workers.prototype.postMessage;
  const stopped=vi.spyOn(Workers.prototype,"terminate");
  const started=new Promise<void>(resolve=>vi.spyOn(Workers.prototype,"postMessage").mockImplementationOnce(function(this:Workers,job){
    release=()=>send.call(this,job);resolve();
  }));
  const pending=plans.ask(spot);
  await started;
  plans.stop();await pending;
  expect(stopped).toHaveBeenCalledOnce();
  release();
  expect(plans.phase).toBe("idle");expect(f.root).toBe(root);
  expect(f.group.getObjectByName("forge-plan")).toBeUndefined();
});

it("offers the same decisions on the wrist and keeps approval out of the script",async()=>{
  const {f,root}=await setup();
  vi.spyOn(f,"inXR","get").mockReturnValue(true);
  const rows=planRows(f);
  const buttons=()=>rows.filter(r=>!r.hidden?.()&&r.kind!=="line").map(r=>r.label);
  expect(rows).toHaveLength(0);
  const order={steps:campSteps(spot)};
  expect(await planCommand(f,"search",{query:"Oak seat"})).toMatchObject({ok:true,results:expect.arrayContaining([expect.objectContaining({canPlan:true})])});
  expect(await planCommand(f,"propose",order)).toMatchObject({ok:true,approval:true});
  expect(buttons()).toEqual(["Build it","Change something","No"]);
  expect((await planCommand(f,"build",order)).ok).toBe(false);
  expect(f.root).toBe(root);
  const tap=(label:string)=>rows.find(r=>!r.hidden?.()&&r.label===label)!.act();
  await tap("Change something");
  expect(buttons()).not.toContain("Next design");await tap("No");
  expect(rows).toHaveLength(0);
  expect(await f.offerCamp()).toMatchObject({ok:true});await tap("Build it");
  expect(f.steps).toBe(1);expect(buttons()).toEqual(["Take it back","Keep it"]);
  await tap("Take it back");expect(f.root).toBe(root);
});
it("undo on a world with no layout restores the original bytes",async()=>{
  const {f,plans,root}=await setup(undefined,true);
  const original=JSON.stringify(f.recipe());
  await plans.ask(spot);await plans.build();
  expect(f.steps,plans.line).toBe(1);
  await plans.takeBack();
  expect(f.root).toBe(root);
  expect(JSON.stringify(f.recipe())).toBe(original);
});
it("a level switch revokes the plan and removes every outline",async()=>{
  const {f,plans}=await setup();
  await plans.ask(spot);
  const another=normalize({seed:8,terrain:{heightMm:0}});
  await f.load(another,"forge:other:");
  const after=f.root;
  expect(plans.phase).toBe("idle");
  expect(f.group.getObjectByName("forge-plan")).toBeUndefined();
  await plans.build();
  expect(f.root).toBe(after);
});
it("does not consume a person's rock Undo even though their recipe reference has not changed",async()=>{
  const {plans,f}=await setup();
  await plans.ask(spot);await plans.build();
  const rocks=vi.fn();f.rockStep(rocks);
  await plans.takeBack();
  expect(rocks).not.toHaveBeenCalled();
  expect(f.blockout.state.models).toBeUndefined();
  expect(f.steps).toBe(3);
});
it("stops a live worker before the first swap and leaves no saved stage",async()=>{
  const {plans,f,root,raw}=await setup();
  await plans.ask(spot);
  const send=Workers.prototype.postMessage;
  let release!:()=>void;
  const started=new Promise<void>(resolve=>vi.spyOn(Workers.prototype,"postMessage").mockImplementationOnce(function(this:Workers,job){
    release=()=>send.call(this,job);resolve();
  }));
  const pending=plans.build();
  await started;plans.stop();await pending;release();
  expect(plans.line).toMatch(/Nothing was placed/);
  expect(f.root).toBe(root);expect(f.steps).toBe(0);
  expect(raw.get("forge:last")).toBe(root);
  expect(f.landing).toBeUndefined();
});
it("never replaces an accepted proposal with later mutations of the step list",async()=>{
  const {plans,f}=await setup();
  const steps=campSteps(spot);
  const offer=plans.run("propose",{steps});
  steps[0].set!.x=22;
  expect((await offer).ok).toBe(true);
  steps.splice(0);
  await plans.build();
  expect(f.blockout.state.models![0].poses[0].x).toBe(550);
});
it("walks up to the browser trial clearing, checks it and keeps both original trees",async()=>{
  const {plans,f}=await setup();
  await f.load(normalize(clearing),"forge:");
  const before=f.root,trees=structuredClone(f.blockout.state.plants);
  vi.spyOn(f,"standing","get").mockReturnValue({x:0,y:4,z:4.5,head:1.6});
  await plans.ask(spot);await plans.build();
  expect(plans.phase,plans.line).toBe("done");
  expect(f.blockout.state.plants).toEqual(trees);
  expect(f.blockout.state.models?.flatMap(m=>m.poses)).toHaveLength(13);
  await plans.takeBack();
  expect(f.root,plans.line).toBe(before);
});
