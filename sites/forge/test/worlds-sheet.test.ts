import { afterEach, expect,it,vi } from "vitest";
import type { UiItemView, UiSectionView } from "nswp-sdk/ui";
import { newWorld } from "../src/new-world.js";
import { worldsSheet } from "../src/worlds-sheet.js";
import { libraryNames } from "../src/worlds-library.js";
import type { Entry } from "../src/library.js";
import { memory } from "./device-memory.js";

afterEach(()=>vi.unstubAllGlobals());
it("keeps labels separate for each account and never rewrites a save",()=>{
  const store=memory();
  vi.stubGlobal("localStorage",store.store);
  let who:string|null=null;
  const names=libraryNames(()=>who),world={world:"a".repeat(24),name:"Original"} as Entry;
  names.rename(world,"Meadow");
  expect(names.name(world)).toBe("Meadow");
  expect(world.name).toBe("Original");
  who="b".repeat(64);
  expect(names.name(world)).toBe("Original");
  who=null;
  names.rename(world,"");
  expect(names.name(world)).toBe("Original");
});

it("gives every landscape, setting and step an independent ray target",()=>{
  const ctx=new Proxy({measureText:(s:string)=>({width:s.length*10}),createLinearGradient:()=>({addColorStop(){}})},
    {get:(obj,k)=>Reflect.get(obj,k)??(()=>{})}) as unknown as CanvasRenderingContext2D;
  vi.stubGlobal("document",{baseURI:"https://example.invalid/",createElement:()=>({getContext:()=>ctx})});
  vi.stubGlobal("Worker",class {postMessage(){}terminate(){}});
  const maker=newWorld({refresh(){},blocked:()=>false,xr:()=>true,unsaved:()=>false,save(){},async create(){},name:()=>"Untitled"});
  const act=(id:string,value?:string)=>maker.rows.find(a=>a.id===id)!.act(value);
  function draw(extra:Partial<UiItemView>[]=[]){
    const items=maker.rows.filter(a=>!a.hidden?.()).map(a=>({...a,kind:a.kind??"button",
      label:typeof a.label==="function"?a.label():a.label,on:a.on?.()??null,
      holds:typeof a.holds==="function"?a.holds():a.holds})) as UiItemView[];
    items.push(...extra as UiItemView[]);
    const section={items,note:""} as UiSectionView;
    const layout=worldsSheet("test").draw(ctx,section,null,0,b=>({left:b.x,wide:b.w}));
    const {fixed,rows,viewport,content}=layout;
    const targets=[...fixed,...rows];
    for(const row of items.filter(a=>a.kind!=="line")){
      const matches=targets.filter(b=>b.id==="act:"+row.id);
      expect(matches,row.id).toHaveLength(1);
      expect(matches[0].h).toBeGreaterThanOrEqual(44);
    }
    for(const [index,a] of targets.entries()){
      expect(a.x+a.w).toBeLessThanOrEqual(1190);
      expect(a.y+a.h).toBeLessThanOrEqual(fixed.includes(a)?760:viewport.y+content);
      const overlaps=targets.slice(index+1).filter(b=>a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h);
      expect(overlaps,a.id).toEqual([]);
    }
    return layout;
  }
  expect(draw().rows[0].id).toBe("act:fg-flat");
  const library=draw([
    {id:"fg-save",kind:"button",tone:"primary",label:"Save locally"},
    {id:"fg-as",kind:"field",label:"Save as"},
    {id:"fg-test-house",kind:"button",label:"Performance test"},
    {id:"fg-browse-official",kind:"button",label:"Official worlds"},
    ...Array.from({length:4},(_,i)=>({id:"fg-tile-"+i,kind:"tile" as const,
      label:"Alpine · Only on this device",picture:()=>null})),
  ]);
  expect(library.fixed.some(b=>b.id==="act:fg-flat")).toBe(true);
  expect(library.rows.slice(0,4).every(b=>b.y===library.rows[0].y)).toBe(true);
  expect(library.rows.at(-1)?.id).toBe("act:fg-test-house");
  act("fg-flat");
  expect(draw().rows).toHaveLength(14);
  act("fg-terrain-alpine");
  expect(draw().fixed.some(b=>b.id==="act:fg-terrain-preview"&&b.w>500)).toBe(true);
  act("fg-world-size-step-up");
  expect(maker.rows.find(a=>a.id==="fg-world-size")!.slider!.text!()).toContain("320");
  for(let i=0;i<5;i++){act("fg-shape-"+i);draw();}
  maker.close();
});
