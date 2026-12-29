import {expect,it,vi} from "vitest";
vi.hoisted(() => { (globalThis as Record<string, unknown>).__particles = true; });
import type { Forge } from "../src/forge.js";
import {forge} from "./particle-fixture.js";
import {opening} from "../src/opening.js";
import {normalize} from "../src/voxel/recipe.js";
import {studio} from "../src/voxel/studio.js";
import {original} from "../src/catalog.js";
import {site} from "../src/fx-data.js";
import {EffectEditor,empty} from "../src/effect-editor.js";
import {styleOf} from "../src/effect-style.js";
import {difference,applyEdit} from "../src/collaboration.js";
const resume=async()=>{
  const r=await opening(new URL("https://forge.test/?resume=1"));
  expect(r.from).toBe("last");
  return r.recipe;
};
function editor(f:Forge){
  return new EffectEditor({world:()=>f.blockout.state,seen(){},async change(edit){
    const s=structuredClone(f.blockout.state);edit(s);await f.change(s);
  }});
}
it("AA. Deleting just Smoke from a cold dark Fire must not turn burning, light and haze back on",async()=>{
  const {f}=await forge();
  const e=editor(f);e.open("Fire");
  await e.set("burns",0);await e.set("light.power",0);await e.set("haze.strength",0);
  const cold=styleOf(f.blockout.state.paint?.effects,"Fire");
  expect(cold.burns).toBe(false);expect(cold.light).toBeUndefined();expect(cold.haze).toBeUndefined();
  expect(cold.layers[2].title).toBe("Smoke");
  e.pick(2);await e.removeLayer();
  const restored=styleOf((await resume()).studio?.paint?.effects,"Fire");
  expect(restored.layers).toHaveLength(2);
  expect.soft(restored.burns).toBe(false);
  expect.soft(restored.light).toBeUndefined();expect.soft(restored.haze).toBeUndefined();
  await f.undo();expect(e.style).toEqual(cold);
  await f.redo();expect(e.style).toEqual(restored);
});
it("AB. The editor can copy an effect with a legal 32-character name",async()=>{
  const {f}=await forge();const e=editor(f);
  await e.make("a".repeat(32));await e.copy();
  expect((await resume()).studio!.paint!.effects!.own!).toHaveLength(2);
});
it("AC. At the command boundary a pending check must not retarget across an actual Forge load",async()=>{
  const {f,w,tag}=await forge();
  const fx=(id:string,steps:any[])=>w.run(tag,"effect",{id,steps});
  expect(await fx("one",[{do:"make",name:"Blue A"}])).toMatchObject({ok:true});
  const target=normalize({seed:88,terrain:{heightMm:0},studio:{...studio(),paint:{...original,effects:{own:[{...empty,id:1,name:"Green B"}]}},effects:[{...site("Emitter"),own:1}]}});
  let release!:(message:undefined)=>void,checks=0;
  const held=new Promise<undefined>(resolve=>release=resolve);
  (w as any).page.check=async()=>{checks++;return held;};
  const pending=fx("two",[{do:"delete",effect:"own-1"}]);
  await vi.waitFor(()=>expect(checks).toBe(1),{interval:5});
  await f.load(target,"forge:");expect(f.recipe()).toEqual(target);
  release(undefined);const result=await pending;
  expect(checks).toBe(1);
  expect.soft(result.ok).toBe(false);expect((await resume()).studio?.paint?.effects?.own).toEqual(target.studio!.paint!.effects!.own);
});
it("AD. A one-value change on a co-op world with four fire copies can still be sent",async()=>{
  const {f}=await forge();const e=editor(f);
  for(let i=0;i<4;i++){e.open("Fire");await e.copy();}
  const old=f.recipe();expect(old.studio!.paint!.effects!.own!).toHaveLength(4);
  await e.set("rate",200);
  const next=f.recipe();expect(next.studio!.paint!.effects!.own![3].rate).toBe(200);
  const edit=difference(old.studio!,next.studio!);
  const bytes=Buffer.byteLength(JSON.stringify(edit));
  console.log("edit bytes",bytes);
  expect(bytes).toBeLessThan(1200);
  expect(JSON.stringify(edit)).not.toContain("Fire copy 2");
  expect(applyEdit(old,edit)).toEqual(next);
});
it("AE. Two separate hand changes, Undo, Redo and a full reopen keep a copied effect and a placement",async()=>{
  const {f}=await forge();const e=editor(f);
  await e.copy();
  const before=f.recipe();
  await f.change({...f.blockout.state,effects:[{...site("Emitter"),...e.site()}]});
  const after=f.recipe();
  expect(after.format).toBe(48);
  await f.undo();expect(f.recipe()).toEqual(before);
  await f.redo();expect(f.recipe()).toEqual(after);
  expect(await resume()).toEqual(after);
});
it("revives the original names only on a real Forge Undo or Redo", async()=>{
  const {f,w,tag}=await forge();
  const fx=(id:string,steps:object[])=>w.run(tag,"effect",{id,steps}) as Promise<any>;
  const create=[{do:"make",name:"A"},{do:"place",effect:"A",x:1,z:0}];
  const first=await fx("a",create);
  const old=first.effects[0].effect, placed=first.placed[0].placed;
  expect((await fx("b",[{do:"delete_placed",placed},{do:"delete",effect:old}])).ok).toBe(true);
  const fresh=await fx("c",create);
  expect(fresh.effects[0].effect).not.toBe(old);
  expect(fresh.placed[0].placed).not.toBe(placed);
  await f.undo();await f.undo();
  expect(await w.run(tag,"effects")).toMatchObject({own:[{effect:old}],placed:[{placed}]});
  await f.redo();await f.redo();
  expect(await w.run(tag,"effects")).toMatchObject({own:[{effect:fresh.effects[0].effect}],placed:[{placed:fresh.placed[0].placed}]});
});
