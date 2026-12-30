import { afterEach, expect,it,vi } from "vitest";
import type { UiItemView, UiSectionView } from "nswp-sdk/ui";
import { newWorld } from "../src/new-world.js";
import { worldsSheet } from "../src/worlds-sheet.js";
import { libraryNames,moreOrder } from "../src/worlds-library.js";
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
    const folded=items.some(i=>i.id==="fg-worlds-more"&&!i.on);
    for(const row of items.filter(a=>a.kind!=="line")){
      const matches=targets.filter(b=>b.id==="act:"+row.id);
      expect(matches,row.id).toHaveLength(folded && moreOrder(row.id)?0:1);
      if(!matches.length)continue;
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
  const sample:Partial<UiItemView>[]=[
    {id:"fg-save",kind:"button",tone:"primary",label:"Save locally"},
    {id:"fg-as",kind:"field",label:"Save as"},
    {id:"fg-worlds-more",kind:"button",label:"More",on:false},
    {id:"fg-refresh",kind:"button",label:"Refresh My Worlds"},
    {id:"fg-test-house",kind:"button",label:"Performance test"},
    {id:"fg-browse-official",kind:"button",label:"Official worlds"},
    ...Array.from({length:4},(_,i)=>({id:"fg-tile-"+i,kind:"tile" as const,
      label:"Alpine · Only on this device",picture:()=>null})),
  ];
  const library=draw(sample);
  expect(library.fixed.some(b=>b.id==="act:fg-flat")).toBe(true);
  expect(library.rows.slice(0,4).every(b=>b.y===library.rows[0].y)).toBe(true);
  expect(library.rows.at(-1)?.id).toBe("act:fg-worlds-more");
  expect(draw(sample.map(i=>i.id==="fg-worlds-more"?{...i,on:true}:i)).rows.at(-1)?.id).toBe("act:fg-test-house");
  // The doors of the dev world: the halls and Find stay in reach on top, and every door is a target of its own.
  const doors=draw([
    {id:"fg-dev-halls",kind:"button",label:"Walk through the halls"},{id:"fg-tour-back",kind:"button",label:"Back to My Worlds"},
    {id:"dev-find",kind:"field",label:"Find a door",holds:"rain"},{id:"dev-all",kind:"button",label:"Show all 57 doors"},
    {id:"dev-hall-tests",kind:"line",label:"Games and tests · 5"},
    ...Array.from({length:5},(_,i)=>({id:"dev-door-"+i,kind:"button" as const,label:"Door "+i,detail:"One plain line that says what there is to see. ".repeat(i%2+1)})),
    {id:"dev-test-share",kind:"button",label:"Share test results",on:true},
  ]);
  expect(["fg-dev-halls","fg-tour-back","dev-find","dev-all"].every(id=>doors.fixed.some(b=>b.id==="act:"+id))).toBe(true);
  act("fg-flat");
  expect(draw().rows).toHaveLength(14);
  act("fg-terrain-alpine");
  const editor=draw();
  expect(editor.fixed.some(b=>b.id==="act:fg-terrain-preview"&&b.w>500)).toBe(true);
  const graph=editor.rows.find(r=>r.id==="act:fg-new-elevation-graph")!;
  const canvas=maker.rows.find(a=>a.id==="fg-new-elevation-graph")!.picture!() as HTMLCanvasElement;
  expect(graph.y+graph.h).toBeLessThanOrEqual(editor.viewport.y+editor.viewport.h);
  expect(canvas.width/canvas.height).toBeCloseTo(graph.w/graph.h,2);
  const shown=(id:string)=>!maker.rows.find(a=>a.id===id)!.hidden?.();
  expect(draw().rows.some(r=>r.id.endsWith("-reset"))).toBe(false);
  for(const id of ["fg-world-size-320","fg-world-size-640","fg-world-size"]){
    act(id);
    expect(maker.rows.find(a=>a.id===id)!.on!()).toBe(true);
    expect(shown("fg-world-size-reset")).toBe(id!=="fg-world-size");
    draw();
  }
  for(const id of ["fg-relief","fg-roughness","fg-rainfall","fg-sea-level","fg-auto-rivers","fg-auto-vegetation","fg-new-elevation-scale","fg-new-elevation-terraces"]){
    act(id,"32");
    expect(shown(id+"-reset")).toBe(true);
    draw();
    act(id+"-reset");
    expect(shown(id+"-reset")).toBe(false);
  }
  for(let i=0;i<5;i++){act("fg-shape-"+i);draw();}
  maker.close();
});

it("keeps Start and Stop large on the dedicated Speed tests sheet",()=>{
  const ctx=new Proxy({measureText:(s:string)=>({width:s.length*10})},
    {get:(obj,k)=>Reflect.get(obj,k)??(()=>{})}) as unknown as CanvasRenderingContext2D;
  const draw=(...ids:string[])=>worldsSheet("test").draw(ctx,{id:"forge-speed",
    items:ids.map(id=>({id,label:id,kind:"button",tone:id.startsWith("fg-speed-")?"primary":"normal"}))
  } as UiSectionView,null,0,b=>({left:b.x,wide:b.w}));
  for(const id of ["fg-speed-start","fg-speed-stop"]){
    const {rows,viewport}=draw(id,"fg-speed-back");
    expect(rows[0].id).toBe("act:"+id);
    expect(rows[0].h).toBeGreaterThan(75);
    expect(rows[0].y+rows[0].h).toBeLessThan(rows[1].y);
    expect(rows[1].y+rows[1].h).toBeLessThan(viewport.y+viewport.h);
  }
});
