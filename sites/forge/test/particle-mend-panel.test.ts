import * as T from "three";
import { afterEach, expect, it, vi } from "vitest";
import type { UiAction } from "nswp-sdk/ui";
import type { WorldKit } from "../../shared/world.js";
import { controls, toTrack, type Range } from "../src/effect-editor.js";
import { styleOf } from "../src/effect-style.js";
import type { Forge } from "../src/forge.js";
import { readEffects, site } from "../src/fx-data.js";
import { particlePanel } from "../src/particle-panel.js";
import { fromHue, particlePages, particleTools, toHue } from "../src/particle-tool.js";
import { LocalReflection } from "../src/local-reflection.js";
import { studio, type Studio } from "../src/voxel/studio.js";
import { smallPage } from "./small-dom.js";

function setUp(inXR = false) {
  const page = smallPage(), past: Studio[] = [], rows: UiAction[] = [], camera = new T.PerspectiveCamera(70, 1.6, 0.05, 200);
  for (const [k, v] of Object.entries(page.globals)) vi.stubGlobal(k, v);
  const f = {
    group: new T.Group(), inXR, away: false, playing: false, mode: "off", panel: "terrain", editorCamera: camera, view: { landing: false },
    pen: { enabled: false }, elevation: { open: false }, wrist: { open: vi.fn(), home: vi.fn() }, closeStudio: vi.fn(), refuse: vi.fn(),
    blockout: { state: studio(), tool: null as string | null },
    fx: { probe: new LocalReflection(), draft: site("Emitter"), selected: 3, poseIndex: 0 },
    setMode(_: string, tool: string | null = null) { f.blockout.tool = tool; },
    undo: vi.fn(async () => { f.blockout.state = past.pop()!; }), redo: vi.fn(),
  };
  const kit = { scene: new T.Scene(), head: new T.Vector3(0, 1.6, 0), controls: { add: vi.fn(), say: vi.fn() } };
  const change = async (apply: (s: Studio) => void) => {
    const next = structuredClone(f.blockout.state);
    apply(next);
    if (next.paint?.effects) next.paint.effects = readEffects(next.paint.effects);
    past.push(f.blockout.state);
    f.blockout.state = next;
  };
  const tool = particleTools(f as unknown as Forge, kit as unknown as WorldKit, (a) => rows.push(a), change);
  const panel = particlePanel(tool, f as unknown as Forge);
  const root = panel.host.shadowRoot as unknown as import("./small-dom.js").Small;
  const settle = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); panel.update(); };
  return { page, past, rows, f, kit, tool, panel, root, settle, run: (id: string, v?: string) => rows.find((r) => r.id === "fg-particle-" + id)!.act(v) };
}
afterEach(() => vi.unstubAllGlobals());

import {original} from "../src/catalog.js";
import {empty} from "../src/effect-editor.js";
import {applyEdit,difference} from "../src/collaboration.js";
import {checked} from "../src/library.js";
const ownWorld=(name:string,tint:number)=>({...studio(),paint:{...original,effects:{own:[{...empty,name,id:1,tint}]}}});
function drag(root:any) {
  const rate=controls.find(c=>c.id==="rate") as Range;
  const slide=root.all.find((s:any)=>s.id==="fx-rate");
  slide.value=String(toTrack(rate,401));slide.press("oninput");return slide;
}
it("M. Escape cancels a preview drag even if the next open drawing reuses the same local effect number",async()=>{
  const {tool,f,root,page,settle,past,kit}=setUp();
  f.blockout.state=ownWorld("Red",0xff0000);
  tool.open(1);await settle();drag(root);
  expect(tool.editor.current.rate).toBeGreaterThan(390);
  page.key({key:"Escape"});await settle();
  expect(past).toHaveLength(0);
  expect(kit.scene.children).toHaveLength(0);
  expect(tool.view.batch.live).toBe(0);
  f.blockout.state=ownWorld("Blue",0x0000ff);
  tool.open();await settle();
  expect(tool.editor.name).toBe("Blue");
  expect.soft(tool.editor.current.tint).toBe(0x0000ff);
  await tool.editor.set("life",3750);
  expect(f.blockout.state.paint!.effects!.own![0]).toMatchObject({name:"Blue",life:3750,tint:0x0000ff,rate:empty.rate});
});
it("N. A collaborator's tint change survives releasing my rate slider",async()=>{
  const {f,tool,root,settle}=setUp();
  const red=checked({seed:7,studio:ownWorld("Shared",0xff0000)});
  const blue=checked({seed:7,studio:ownWorld("Shared",0x0000ff)});
  f.blockout.state=red.studio!;
  tool.open(1);await settle();const slide=drag(root);
  const other=applyEdit(red,difference(red.studio!,blue.studio!));
  f.blockout.state=other.studio!;await settle();
  expect(f.blockout.state.paint!.effects!.own![0].tint).toBe(0x0000ff);
  slide.press("onchange");await settle();
  const local=checked({...other,studio:f.blockout.state});
  const shared=applyEdit(other,difference(other.studio!,local.studio!));
  expect(shared.studio!.paint!.effects!.own![0].tint).toBe(0x0000ff);
});
for(const xr of [true,false])it("O. Preview follows Undo with the panel open, XR "+xr,async()=>{
  const {f,tool,settle,run}=setUp(xr);
  tool.open("Fire");await settle();
  if(xr)run("set-birth-rate","1000");else await tool.editor.set("rate",576);
  await settle();
  const preview=()=>(tool.view as any).births.style.layers[0].rate;
  expect(preview()).toBe(576);
  await f.undo();await settle();tool.frame(1/72);
  expect(tool.editor.current.rate).toBe(192);
  expect(preview()).toBe(192);
});
it("P. The preview disappears and resumes visibly after closing and reopening",async()=>{
  const {tool,settle,kit,f}=setUp();
  tool.open("Fire");await settle();tool.frame(1/72);
  expect(tool.view.batch.live).toBeGreaterThan(0);
  tool.close();await settle();
  expect(kit.scene.children).toHaveLength(0);
  expect(f.group.visible).toBe(true);
  expect(tool.view.batch.live).toBe(0);
  tool.open("Fire");await settle();tool.frame(1/72);
  expect(tool.view.batch.live).toBeGreaterThan(0);
});
it("Q. Undoing a tint edit during a drag never rewrites the undone change",async()=>{
  const {tool,f,root,page,settle}=setUp();
  f.blockout.state=ownWorld("Shared",0xff0000);
  tool.open(1);await settle();
  await tool.editor.set("tint",0x0000ff);await settle();
  const slide=drag(root);
  page.key({key:"z",code:"KeyZ",ctrlKey:true});await settle();
  expect(f.blockout.state.paint!.effects!.own![0].tint).toBe(0xff0000);
  slide.press("onchange");await settle();
  expect(f.blockout.state.paint!.effects!.own![0].tint).toBe(0xff0000);
});
it("ignores late releases on another layer and preserves both fields of a compatible co-op edit",async()=>{
  const {tool,f,root,settle,past}=setUp();
  tool.open("Fire");await settle();const slide=drag(root);
  tool.editor.pick(1);slide.press("onchange");await settle();
  expect(past).toHaveLength(0);
  f.blockout.state=ownWorld("Shared",0xff0000);
  Object.assign(f,{team:{active:true,settled:async()=>{}}});
  tool.open(1);await settle();drag(root);
  f.blockout.state=ownWorld("Shared",255);await settle();slide.press("onchange");await settle();
  expect(tool.editor.current.tint).toBe(255);
  expect(tool.editor.current.rate).toBeGreaterThan(390);
});
it.each([true,false])("explains an oversized co-op effect before any edit, XR %s",async(xr)=>{
  const {f,kit,tool,past,settle}=setUp(xr);
  const layer={...empty,title:"🟠".repeat(32),area:100,high:300,aim:90,bearing:10,lift:20,look:"Cloud" as const,floor:"Bounce" as const,bounce:12,ragged:110,wide:300,tall:400,twinkle:30,swell:33,varySpeed:40,tumble:1,trail:122,spin:120,sway:15,weave:50,delay:3,swirl:2,edge:25,puff:500,fadeIn:43,fadeOut:25};
  f.blockout.state=checked({seed:7,studio:{...studio(),paint:{...original,effects:{own:[{...layer,id:1,name:"Cloud",also:Array(5).fill(layer)}]}}}}).studio!;
  Object.assign(f,{team:{active:true}});
  tool.open(1);await settle();
  expect(kit.controls.say).toHaveBeenCalledWith(expect.stringMatching(/effect.*change together/i));
  expect(past).toHaveLength(0);
});
