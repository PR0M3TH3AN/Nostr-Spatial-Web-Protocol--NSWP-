import { lakeside } from "../src/lakeside.js";
import { expect, it, vi } from "vitest";
import { Group, Vector3, PerspectiveCamera } from "three";
import type { UiSectionView } from "nswp-sdk/ui";
import type { Forge } from "../src/forge.js";
import { armWorkspace } from "../src/arm-workspace.js";
import { railGroups, topGroups } from "../src/workspace.js";
import { Overview } from "../src/overview.js";

it.each([false, true])("keeps desktop controls and complete icon bounds inside the wrist panel, overview %s", (active) => {
  const f = {
    panel: "build",
    mode: "off",
    editing: true,
    showScale: true,
    blockout: { tool: "room", alignment: { mode: "Magnet" } },
    previewMode: { mode: "game" },
    view: { active },
  } as unknown as Forge;
  const sheet = armWorkspace(f, false);
  const keys = [...railGroups, ...topGroups]
    .flatMap(([, keys]) => [...keys])
    .filter((key) => !["Jump", "Bag"].includes(key) && (active || !["Fit", "Walk", "Tilt", "XYZ"].includes(key)));
  const ids = [
    ...keys.map((k) => "arm-" + k.toLowerCase()),
    "fg-free",
    "fg-align",
    "fg-trace",
    ...Array.from({ length: 30 }, (_, i) => "property" + i),
  ];
  const section = { items: ids.map((id) => ({ id, label: id, kind: "button" })) } as unknown as UiSectionView;
  const centres: { x: number; y: number; size: number }[] = [];
  let pos = { x: 0, y: 0 };
  const g = new Proxy(
    {
      measureText: (s: string) => ({ width: s.length * 10 }),
      translate: (x: number, y: number) => {
        pos = { x, y };
      },
      scale: (k: number) => centres.push({ ...pos, size: k * 24 }),
    },
    { get: (o, k) => Reflect.get(o, k) ?? (() => {}) },
  ) as unknown as CanvasRenderingContext2D;
  vi.stubGlobal("Path2D", class {});
  try {
    const draw = (scroll: number) => sheet.draw(g, section, "act:arm-xyz", scroll, () => ({ left: 0, wide: 1 }));
    const { fixed, viewport, content } = draw(0);
    expect(fixed).toHaveLength(keys.length + 4);
    expect(content).toBeGreaterThan(viewport.h);
    // First icon is the decorative project mark. Done is text only.
    expect(centres).toHaveLength(fixed.length);
    for (const [i, a] of fixed.entries()) {
      expect(a.x).toBeGreaterThanOrEqual(4);
      expect(a.y).toBeGreaterThanOrEqual(4);
      expect(a.x + a.w).toBeLessThanOrEqual(sheet.width - 4);
      expect(a.y + a.h).toBeLessThanOrEqual(sheet.height - 4);
      for (const b of fixed.slice(i + 1)) {
        if (a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y)
          throw Error(a.id + " overlaps " + b.id);
      }
      if (a.id === "close") continue;
      const p = centres[i + 1];
      expect(p.x).toBeGreaterThanOrEqual(a.x + 3);
      expect(p.x + p.size).toBeLessThanOrEqual(a.x + a.w - 3);
      expect(p.y).toBeGreaterThanOrEqual(a.y + 3);
      expect(p.y + p.size).toBeLessThanOrEqual(a.y + a.h - 3);
    }
    expect(draw(content - viewport.h).fixed).toEqual(fixed);
    const choices = ["game","neutral","wire"].map(k=>"arm-preview-"+k);
    const expanded = armWorkspace(f,false,undefined,undefined,true);
    const items = [...ids,...choices,"arm-properties"].map(id=>({id,label:id,kind:"button"}));
    const open = expanded.draw(g,{items} as unknown as UiSectionView,"",0,()=>({left:0,wide:1}));
    expect(open.fixed).toHaveLength(fixed.length+4);
    const modes = open.fixed.filter(b=>b.id.startsWith("act:arm-preview-"));
    expect(modes.map(b=>b.label)).toEqual(["Game lighting","Neutral lighting","LOD wireframe"]);
    for(const m of modes) {
      expect(m.x+m.w).toBeLessThan(open.panels.at(-1)!.x);
      expect(m.y+m.h).toBeLessThan(sheet.height);
    }
  } finally {
    vi.unstubAllGlobals();
  }
});

it("puts a pond's two ways and the help line above the brush and the water settings", () => {
  const f = {
    panel: "nature", mode: "off", editing: true,
    blockout: { tool: "land", layer: "pond", alignment: { mode: "Magnet" } },
    previewMode: { mode: "wire" }, view: { active: true },
  } as unknown as Forge;
  const sheet = armWorkspace(f, false, "water");
  const ids = ["fg-range-land", "fg-water-depth", "fg-land-pond", "fg-sea", "fg-water-outline", "fg-water-brush"];
  const said: string[] = [];
  const section = {items: [...ids.map(id => ({id, label: id, kind: "button"})), {id: "fg-water-pond-help", label: "Draw around it", kind: "line"}]} as unknown as UiSectionView;
  const g = new Proxy({measureText: (s:string) => ({width: s.length * 10}), fillText: (s: string) => { said.push(s); }},
    {get: (o,k) => Reflect.get(o,k) ?? (()=>{})}) as unknown as CanvasRenderingContext2D;
  vi.stubGlobal("Path2D", class {});
  try {
    const {rows} = sheet.draw(g,section,"",0,()=>({left:0,wide:1}));
    const y = (id: string) => rows.find(r => r.id === "act:" + id)!.y;
    expect(y("fg-water-outline")).toBeLessThan(y("fg-water-brush"));
    for (const id of ids.slice(0, 4)) expect(y("fg-water-brush")).toBeLessThan(y(id));
    expect(said.join(" ")).toContain("POND");
    expect(said.join(" ")).not.toContain("RIVER & FALLS");
  } finally {
    vi.unstubAllGlobals();
  }
});

it("keeps river modes and stream styles fully visible in two rows above the water settings", () => {
  const f = {
    panel: "nature", mode: "off", editing: true,
    blockout: { tool: "land", layer: "river", alignment: { mode: "Magnet" } },
    previewMode: { mode: "wire" },
    view: { active: true },
  } as unknown as Forge;
  const sheet = armWorkspace(f, false, "water");
  const ids = ["fg-sea", "fg-range-land", "fg-water-mode-channel", "fg-water-mode-layer", "fg-water-mode-rock",
    "fg-water-help", "fg-water-flow-silk", "fg-water-flow-braid", "fg-water-flow-torrent", "fg-water-update"];
  const section = {items: ids.map(id => ({id, label: id.split("-").at(-1), kind: "button"}))} as unknown as UiSectionView;
  const g = new Proxy({measureText: (s:string) => ({width: s.length * 10})},
    {get: (o,k) => Reflect.get(o,k) ?? (()=>{})}) as unknown as CanvasRenderingContext2D;
  vi.stubGlobal("Path2D", class {});
  try {
    const {rows, viewport} = sheet.draw(g,section,"",0,()=>({left:0,wide:1}));
    const controls = rows.filter(r=>/^act:fg-water-(mode|flow)-/.test(r.id));
    expect(controls).toHaveLength(6);
    expect(controls.slice(0,3).every(r => r.y === controls[0].y)).toBe(true);
    expect(controls.slice(3).every(r => r.y === controls[3].y && r.y > controls[0].y)).toBe(true);
    for (const [i,r] of controls.entries()) {
      if (i%3) expect(r.x).toBeGreaterThan(controls[i-1].x + controls[i-1].w);
      expect(r.y + r.h).toBeLessThanOrEqual(viewport.y + viewport.h);
      expect(r.x + r.w).toBeLessThanOrEqual(sheet.width);
    }
    expect(rows.findIndex(r=>r.id==="act:fg-water-update")).toBeLessThan(rows.findIndex(r=>r.id==="act:fg-sea"));
  } finally {
    vi.unstubAllGlobals();
  }
});

it("tilts around the centre, levels after a turn, and leaves the viewer still", () => {
  const model = new Group(),
    camera = new PerspectiveCamera(),
    view = new Overview(model);
  camera.position.set(0.5, 1.6, 2);
  view.fit(camera, true);
  const centre = () => model.localToWorld(new Vector3(0, 4, 0));
  const before = centre();
  view.tiltTable();
  expect(centre().distanceTo(before)).toBeLessThan(1e-6);
  expect(view.inclination).toBeGreaterThan(0);
  model.rotateY(0.5);
  view.tiltTable();
  expect(centre().distanceTo(before)).toBeLessThan(1e-6);
  expect(new Vector3(0, 1, 0).applyQuaternion(model.quaternion).y).toBeCloseTo(1);
  expect(camera.position.toArray()).toEqual([0.5, 1.6, 2]);
});

it("fits the cabin plan, drawing tools and eight room looks before scrolling", () => {
  const state=lakeside().studio!;
  const f = { panel: "build", editing: true, blockout: { tool: "select", alignment: { mode: "Magnet" },state,pick:{index:0},selectedBlock:state.blocks[0] }, view: { active: false }, previewMode: { mode: "game" } } as unknown as Forge;
  const sheet = armWorkspace(f, false, "skins");
  const ids = ["face-0","face-1","face-2","face-3","face-floor","face-ceiling","side-in","side-out","side-both",
    "look-plaster","look-painted-wood","look-bare-wood","look-brick","look-concrete","look-tile","look-stone","look-metal"];
  const items = ids.map(id => ({ id: "fg-skin-" + id, label: id, picture: /^look/.test(id) ? () => ({}) : undefined }));
  items.unshift({id:"fg-wrist-room",label:"Room details ›",picture:undefined},{id:"fg-wrist-draw",label:"Draw & pull ›",picture:undefined},{id:"fg-wrist-pieces",label:"Pieces ›",picture:undefined});
  const drawImage = vi.fn();
  const g = new Proxy({ drawImage, measureText: () => ({ width: 10 }) },
    { get: (o, k) => Reflect.get(o, k) ?? (() => {}) }) as unknown as CanvasRenderingContext2D;
  vi.stubGlobal("Path2D", class {});
  try {
    const { rows, viewport } = sheet.draw(g, { items } as unknown as UiSectionView, "", 0, () => ({ left: 0, wide: 1 }));
    expect(rows).toHaveLength(items.length);
    expect(drawImage).toHaveBeenCalledTimes(8);
    for (const [i, a] of rows.entries()) {
      expect(a.y + a.h).toBeLessThanOrEqual(viewport.y + viewport.h);
      for (const b of rows.slice(i + 1)) expect(a.x + a.w <= b.x || a.y + a.h <= b.y || b.x+b.w<=a.x || b.y+b.h<=a.y).toBe(true);
    }
  } finally { vi.unstubAllGlobals(); }
});
it("fits both rows of placed piece pictures on the wrist with the four room fittings",()=>{
  const f={panel:"build",editing:true,blockout:{tool:"select",alignment:{mode:"Magnet"}},view:{active:false},previewMode:{mode:"game"}} as unknown as Forge;
  const ids=["skirting","cornice","frames","door",...["shelf","pipe","cable","lamp","vent","plate","edge","rail"].map(k=>"place-"+k)];
  const items=ids.map(id=>({id:"fg-fitting-"+id,label:id,picture:()=>({})}));
  const drawImage=vi.fn();
  const g=new Proxy({drawImage,measureText:()=>({width:10})},{get:(o,k)=>Reflect.get(o,k)??(()=>{})}) as unknown as CanvasRenderingContext2D;
  vi.stubGlobal("Path2D",class {});
  try{
    const {rows,viewport}=armWorkspace(f,false,"pieces").draw(g,{items} as unknown as UiSectionView,"",0,()=>({left:0,wide:1}));
    expect(drawImage).toHaveBeenCalledTimes(12);
    expect(rows).toHaveLength(12);
    expect(new Set(rows.map(r=>r.y)).size).toBe(3);
    expect(rows.every(r=>r.y+r.h<=viewport.y+viewport.h)).toBe(true);
  }finally{vi.unstubAllGlobals();}
});

it("puts the model's name, what is kept and its saves first in the Studio, then finish, shape and Add part",()=>{
  const f={panel:"studio",editing:true,blockout:{tool:null,alignment:{mode:"Magnet"}},view:{active:true},previewMode:{mode:"game"}} as unknown as Forge;
  // As they are registered: the pages' own rows come before the Studio's.
  const ids=["fg-wrist-shape","fg-wrist-finish","fg-wrist-groups","fg-studio-title","fg-studio-ruler","fg-studio-recenter","fg-studio-add","fg-studio-save","fg-studio-sync","fg-studio-load","fg-studio-name"];
  const items=ids.map(id=>({id,label:id,kind:"button"}));
  const g=new Proxy({measureText:()=>({width:10})},{get:(o,k)=>Reflect.get(o,k)??(()=>{})}) as unknown as CanvasRenderingContext2D;
  vi.stubGlobal("Path2D",class {});
  try{
    const {rows}=armWorkspace(f,false).draw(g,{items} as unknown as UiSectionView,"",0,()=>({left:0,wide:1}));
    const told=[...rows].sort((a,b)=>a.y-b.y).map(r=>r.id.replace("act:fg-",""));
    expect(told).toEqual(["studio-title","studio-name","studio-save","studio-sync","wrist-finish","wrist-shape","studio-add","studio-ruler","studio-recenter","studio-load","wrist-groups"]);
  }finally{vi.unstubAllGlobals();}
});

it("keeps the names of Undo and Redo while the line under the tools says which edit it is", () => {
  const f = {
    panel: "studio", mode: "off", editing: true,
    blockout: { tool: null, alignment: { mode: "Magnet" } },
    previewMode: { mode: "game" }, view: { active: false },
  } as unknown as Forge;
  const said: string[] = [];
  const section = {items: ["Undo", "Redo"].map(k => ({id: "arm-" + k.toLowerCase(), label: k + " model edit", kind: "button"}))} as unknown as UiSectionView;
  const g = new Proxy({measureText: (s: string) => ({width: s.length * 10}), fillText: (s: string) => { said.push(s); }},
    {get: (o, k) => Reflect.get(o, k) ?? (() => {})}) as unknown as CanvasRenderingContext2D;
  vi.stubGlobal("Path2D", class {});
  try {
    const sheet = armWorkspace(f, false);
    for (const name of ["Undo", "Redo"]) {
      const id = "act:arm-" + name.toLowerCase();
      said.length = 0;
      const {fixed} = sheet.draw(g, section, id, 0, () => ({left: 0, wide: 1}));
      // Whoever looks for the button by its name finds it, whatever the last edit was.
      expect(fixed.find(b => b.id === id)?.label).toBe(name);
      expect(said).toContain(name + " model edit");
    }
  } finally {
    vi.unstubAllGlobals();
  }
});
