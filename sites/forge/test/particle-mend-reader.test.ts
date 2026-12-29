import {it,expect} from "vitest";
import * as latest from "../src/voxel/recipe.js";
import * as library from "../src/library.js";
import {studio} from "../src/voxel/studio.js";
import {original} from "../src/catalog.js";
import {site,bursts,preset,readEffects} from "../src/fx-data.js";
import {EffectEditor,empty,withOwn} from "../src/effect-editor.js";
import {styleOf} from "../src/effect-style.js";
import {difference,applyEdit} from "../src/collaboration.js";
const base=latest.newRecipe(13);
const make=(effects:any,placements:any[]=[])=>({...base,studio:{...studio(),paint:{...original,effects},...(placements.length?{effects:placements}:{})}});
const own=(id=1,name="Blue",rate=10)=>({...empty,id,name,rate});
const emitter={...site("Emitter"),burst:"Smoke",own:1};
function edit(start:any){
  let world=library.checked(start).studio!;
  const editor=new EffectEditor({world:()=>world,seen(){},change:async edit=>{const s=structuredClone(world);edit(s);world=library.checked({...base,studio:s}).studio!;}});
  return {editor,world:()=>world};
}
it("E. A dangling placement must not adopt an unrelated effect later",async()=>{
  const t=edit(make({},[emitter]));
  const view=()=>styleOf(t.world().paint?.effects,t.world().effects![0]);
  expect(view()).toEqual(styleOf(undefined,"Smoke"));
  await t.editor.make("Unrelated",{...empty,burns:1});
  expect(view().burns).toBe(false);
});
it("F. A legal high id does not block making a second effect",async()=>{
  const t=edit(make({own:[own(9999)]}));
  expect(t.editor.room).toBe(true);
  await t.editor.make("Second");
  expect(t.editor.mine).toHaveLength(2);
});
it("G. A kit stamp stays attached to the first imported effect after two id collisions",()=>{
  const imported=readEffects({own:[own(1,"Blue"),own(2,"Red")],stamp:emitter as any});
  const merged=readEffects(withOwn(imported,{own:[own(1,"Mine")]})!);
  expect(merged.own!.find(e=>e.id===merged.stamp?.own)?.name).toBe("Blue");
});
it("H. A kit stamp with a same-named incoming effect cannot bind to an unrelated local one",()=>{
  const imported=readEffects({own:[own(1,"Blue")],stamp:emitter as any});
  const merged=readEffects(withOwn(imported,{own:[own(1,"Mine"),own(2,"Blue")]})!);
  expect(merged.own!.find(e=>e.id===merged.stamp?.own)?.name).toBe("Blue");
});
it("I. A small effects edit passes through co-op and reaches the same saved world",async()=>{
  const before=library.checked({seed:13,studio:studio()}),after=library.checked(make({own:[own()]},[emitter]));
  const patch=difference(before.studio!,after.studio!);
  console.log("first patch bytes",Buffer.byteLength(JSON.stringify(patch)));
  expect(applyEdit(before,patch)).toEqual(after);
});
it("does not reuse a dangling stamp number, even on import",async()=>{
  const t=edit(make({stamp:emitter}));
  await t.editor.make("New");
  expect(t.editor.mine[0].id).not.toBe(1);
  expect(withOwn({own:[own()]},{stamp:emitter as any})!.own![0].id).not.toBe(1);
});
it("rejects a design too big to edit together before a proposal is sent",()=>{
  const layer={...empty,title:"🟠".repeat(32),area:100,high:300,aim:90,bearing:10,lift:20,look:"Cloud",floor:"Bounce",bounce:12,ragged:110,wide:300,tall:400,twinkle:30,swell:33,varySpeed:40,tumble:1,trail:122,spin:120,sway:15,weave:50,delay:3,swirl:2,edge:25,puff:500,fadeIn:43,fadeOut:25};
  const before=library.checked(make({own:[{...own(),...layer,also:Array(5).fill(layer)}]}));
  const after=structuredClone(before.studio!);after.paint!.effects!.own![0].rate++;
  expect(()=>difference(before.studio!,after)).toThrow(/effect.*(together|co-op)/i);
});
it("round trips just one built-in recipe and refuses malformed effect edits",()=>{
  const start=library.checked(make({own:[own(1,"Secret")]}));
  const next=library.checked(make({own:[own(1,"Secret")],recipes:{Smoke:{...preset("Smoke"),rate:312}}}));
  const edit=difference(start.studio!,next.studio!);
  expect(JSON.stringify(edit)).not.toContain("Secret");
  expect(applyEdit(start,edit)).toEqual(next);
  expect(applyEdit(next,difference(next.studio!,start.studio!))).toEqual(start);
  for (const row of [["paint","own",[-1,1,[]]],["paint","own",[0,0,[own()]]],["paint","recipe",["Smoke",{rate:-1}]],["paint","recipe",["__proto__",{}]],["paint","other",[]],["sky","own",[0,1,[]]]])
    expect(()=>applyEdit(start,{patch:[row]} as any)).toThrow();
});
it("carries a change of the fallback preset without sending all 24 emitters",()=>{
  const sites=Array.from({length:24},(_,x)=>({...emitter,x}));
  const before=library.checked(make({own:[own()]},sites));
  const after=library.checked(make({own:[{...own(),burns:1}]},sites.map(s=>({...s,burst:"Fire"}))));
  const patch=difference(before.studio!,after.studio!);
  expect(JSON.stringify(patch)).not.toContain("Emitter");
  expect(applyEdit(before,patch)).toEqual(after);
});
it("reserves the full suffix for duplicate names and never splits a surrogate pair",async()=>{
  const t=edit(make({own:[own(1,"a"+"🍀".repeat(31))]}));
  t.editor.open(1);
  await t.editor.copy();t.editor.open(1);await t.editor.copy();
  const names=t.editor.mine.map(e=>e.name);
  expect(new Set(names).size).toBe(3);
  expect(names.every(name=>[...name].length<=32 && !name.includes("\uFFFD"))).toBe(true);
  expect(names[2]).toMatch(/ 2$/);
  expect(()=>latest.recipeText({...base,studio:t.world()})).not.toThrow();
});
it("leaves out an unresolvable stamp instead of binding it to an unrelated design",()=>{
  const messages:string[]=[];
  const merged=withOwn({stamp:emitter as any},{own:[own(1,"Mine")]},[],msg=>messages.push(msg));
  expect(merged?.stamp).toBeUndefined();
  expect(messages).toHaveLength(1);
});
