import {it,expect,vi} from "vitest";
vi.hoisted(()=>{vi.stubGlobal("__particles",true);});
import {made} from "./workshop-page.js";
import {checked} from "../src/library.js";
import {studio} from "../src/voxel/studio.js";
import {original} from "../src/catalog.js";
import {empty} from "../src/effect-editor.js";
import {site} from "../src/fx-data.js";
const make=(name:string)=>({do:"make",name});
const place=(x:number)=>({do:"place",effect:"Smoke",x,z:0});
function bench(){
 const t=made();let id=0;
 const effect=(...steps:any[])=>t.run("effect",{id:"e"+(++id),steps}) as Promise<any>;
 return {...t,effect,list:async()=>await t.run("effects") as any};
}
it("R. After placing Smoke, an ordinary light build must leave Smoke addressable",async()=>{
 const t=bench(),a=await t.effect(place(0));
 const token=a.placed[0].placed;expect(token).toBeTruthy();
 expect(await t.build("other",[{do:"place",kind:"light",set:{x:3,z:4}}])).toMatchObject({ok:true});
 expect.soft((await t.list()).placed[0].placed).toBe(token);
 expect(await t.effect({do:"move",placed:token,x:2})).toMatchObject({ok:true});
 expect(t.state().effects?.[0].x).toBe(2000);
});
it("S. Deleting a placement then hand-placing a matching one cannot transfer a queued Delete",async()=>{
 const t=bench(),a=await t.effect(place(0)),token=a.placed[0].placed;
 const copy=structuredClone(t.state().effects);
 expect(await t.effect({do:"delete_placed",placed:token})).toMatchObject({ok:true});
 expect((await t.list()).placed).toHaveLength(0);
 t.adam(s=>{s.effects=copy;});
 expect.soft((await t.list()).placed[0].placed).not.toBe(token);
 expect.soft((await t.effect({do:"delete_placed",placed:token})).ok).toBe(false);
 expect(t.state().effects).toEqual(copy);
});
it("T. A stale own number cannot delete the next person's unrelated effect",async()=>{
 const t=bench(),first=await t.effect(make("Snow A"));
 const key=first.effects[0].effect;
 expect(await t.effect({do:"delete",effect:key})).toMatchObject({ok:true});
 const next=await t.effect(make("Glow B"));
 expect(next.ok).toBe(true);
 expect.soft(next.effects[0].effect).not.toBe(key);
 expect.soft((await t.effect({do:"delete",effect:key})).ok).toBe(false);
 expect(t.state().paint?.effects?.own?.[0].name).toBe("Glow B");
});
it("U. A placed effect survives copy, undo and redo in a format 48 world",async()=>{
 const t=bench();
 const a=await t.effect(make("Mint"),{do:"place",effect:"Mint",x:0,z:0});
 const token=a.placed[0].placed;
 expect(await t.effect({do:"copy_placed",placed:token,x:3,z:4})).toMatchObject({ok:true});
 const end=structuredClone(t.state());
 expect(end.effects).toHaveLength(2);
 t.undo();await t.list();expect(t.state().effects).toHaveLength(1);
 t.redo();await t.list();expect(t.state()).toEqual(end);
 expect(checked(t.page.recipe()).format).toBe(48);
});
it("V. A request for the built-in Fire cannot silently change a same-named personal effect",async()=>{
 const t=bench();
 const first=await t.effect(make("Fire"));
 expect(first.ok).toBe(true);
 const list=await t.list();
 expect(list.builtIn.some((a:any)=>a.effect==="Fire")).toBe(true);
 const response=await t.effect({do:"set",effect:"Fire",set:{rate:101}});
 if(response.ok)expect(t.state().paint?.effects?.own?.[0].rate).not.toBe(101);
});
it("W. A delete already checking the old world cannot retry against the new world's own-1",async()=>{
 const t=bench(),first=await t.effect(make("Snow A"));
 const previous=first.effects[0].effect;
 const world=checked({seed:999,studio:{...studio(),paint:{...original,effects:{own:[{...empty,id:1,name:"B"}]}},effects:[{...site("Emitter"),own:1}]}});
 let release!:(message:undefined)=>void;
 const held=new Promise<undefined>(resolve=>release=resolve);
 let checks=0;
 t.page.check=async()=>{checks++;return held;};
 const work=t.effect({do:"delete",effect:previous});
 await vi.waitFor(()=>expect(checks).toBe(1),{interval:5});
 t.open(world);release(undefined);
 const result=await work;
 expect(checks).toBe(1);
 expect.soft(result.ok).toBe(false);
 expect(t.state()).toEqual(world.studio);
});
it("keeps identities through history, even across an identical replacement in one command",async()=>{
  const t=bench(),a=await t.effect(make("Mine"),place(0));
  const old=a.placed[0].placed, key=a.effects[0].effect;
  const b=await t.effect({do:"delete_placed",placed:old},{do:"delete",effect:key},make("Mine"),place(0));
  expect(b.ok).toBe(true);
  const second=b.placed[0].placed, next=b.effects[0].effect;
  expect(second).not.toBe(old);expect(next).not.toBe(key);
  t.undo();expect(await t.list()).toMatchObject({placed:[{placed:old}],own:[{effect:key}]});
  t.redo();expect(await t.list()).toMatchObject({placed:[{placed:second}],own:[{effect:next}]});
  expect((await t.effect({do:"delete",effect:key})).ok).toBe(false);
});
it("checks the drawing again at the last swap",async()=>{
  const t=bench(),target=checked({seed:999,studio:studio()});
  const take=t.page.take;
  t.page.take=async (s,by,guard)=>{
    t.open(target);
    const stop=guard?.();
    return stop || take(s,by,guard);
  };
  expect((await t.effect(make("Other"))).ok).toBe(false);
  expect(t.state()).toEqual(target.studio);
});
