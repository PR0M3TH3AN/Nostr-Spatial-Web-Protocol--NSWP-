import { expect, it } from "vitest";
import type { UiAction, UiItemView } from "nswp-sdk/ui";
import * as T from "three";
import { meshPanel } from "../src/mesh-panel.js";
import { Workbench } from "../src/studio-bench.js";
import { numberGesture, scrubNumber, studioSlider, type StudioSlider } from "../src/studio-controls.js";
import { paintedControls } from "../src/studio-painted-controls.js";
import { studioGroups } from "../src/studio-panel.js";

function fixture() {
  const f = {
    panel:"studio", inXR:false, headset:new EventTarget(), group:new T.Group(),
    view:{active:true}, editorCamera:new T.PerspectiveCamera(), blockout:{state:{}},
    warning:(message:string)=>{ throw Error(message); },
  };
  const kit = {scene:new T.Scene(),head:new T.Vector3(0,1.6,0),controls:{add(){}}};
  const bench = new Workbench(f as never,kit as never);
  const actions = new Map<string,UiAction>();
  bench.actions(a => {
    expect(actions.has(a.id)).toBe(false);
    actions.set(a.id,a);
  });
  const row = (id:string) => actions.get("fg-studio-"+id)!;
  const groups = () => studioGroups([...actions.values()].filter(r=>!r.hidden?.()) as UiItemView[]);
  const close = () => { f.panel = "terrain"; bench.frame(); };
  return {bench,d:bench.draft,f,row,groups,close};
}

function field(row: UiAction) {
  return numberGesture(studioSlider(row.id,row.slider!),raw=>row.act(raw));
}

it("previews a signed position without touching history, then commits once, resets and cancels", () => {
  const {bench,d,row,groups,close} = fixture();
  bench.frame();
  expect(groups().slice(0,2).map(([title])=>title)).toEqual(["","Transform"]);
  expect(groups().flatMap(([,rows])=>rows.map(r=>r.id))).not.toContain("fg-studio-group-scale-down");
  row("pick-part").act("1");
  expect(d.part.id).toBe(2);
  const x = row("adjust-x"), slider = x.slider as StudioSlider;
  const start = d.model, drag = field(x);
  expect(slider.studio?.unit).toBe(" mm");
  for (const n of [-1,-10,-17]) {
    drag.move(n);
    slider.studio!.preview!(drag.value);
  }
  expect(bench.view!.parts.meshes[d.index].position.x).toBeCloseTo(-.017);
  expect(d.model).toBe(start);
  slider.studio!.preview!(null);
  drag.finish();
  drag.finish();
  expect(d.part.x).toBe(-17);
  expect(d.past).toHaveLength(1);
  const reset = field(x);
  reset.move(slider.studio!.reset!());
  reset.finish();
  expect(d.part.x).toBe(0);
  d.history();
  expect(d.part.x).toBe(-17);
  const cancel = field(x);
  cancel.move(Infinity);
  cancel.move(99999);
  expect(cancel.value).toBe(cancel.max);
  cancel.finish(true);
  for (const raw of ["", " ", "-1", "1.5", "Infinity", "99999"]) x.act(raw);
  expect(d.past).toHaveLength(1);
  d.history();
  expect(d.model).toBe(start);
  expect(field(row("zoom")).value).toBe(100);
  close();
});

it("uses a single signed local mesh edit and keeps axis choice and signed distance on the wrist", () => {
  const {d,row,f,groups,close} = fixture();
  row("mesh-box").act();
  row("mesh-Vertex").act();
  row("mesh-direction").act("0");
  const before = d.model, drag = field(row("mesh-offset"));
  expect(groups()[1][0]).toBe("Mesh");
  drag.move(8);
  drag.move(-6);
  drag.finish();
  expect(d.part.edits).toEqual([["Vertex",0,-100,0,0]]);
  d.history();
  expect(d.model).toBe(before);
  const oldVertex = field(row("mesh-offset"));
  oldVertex.move(3);
  row("mesh-next").act();
  oldVertex.finish();
  expect(d.model).toBe(before);
  f.inXR = true;
  expect(row("mesh-offset").hidden!()).toBe(false);
  expect(row("mesh-plus")).toBeUndefined();
  expect(row("mesh-minus")).toBeUndefined();
  expect(row("mesh-axis").hidden!()).toBe(false);
  close();
});

it("groups samples from a wrist trigger through its final release and drops a cancelled session", () => {
  const {bench,f,d,row,close} = fixture();
  f.inXR = true;
  bench.frame();
  const hand = {};
  const trigger = (type:string) => f.headset.dispatchEvent(Object.assign(new Event(type),{inputSource:hand}));
  const yaw = row("adjust-yaw");
  const start = d.model;
  trigger("selectstart");
  yaw.act("15");
  yaw.act("30");
  expect(yaw.slider!.text!()).toBe("30°");
  expect(d.model).toBe(start);
  trigger("selectend");
  yaw.act("45");
  bench.frame();
  expect(d.part.yaw).toBe(45);
  expect(d.past).toHaveLength(1);
  trigger("selectstart");
  yaw.act("60");
  close();
  trigger("selectend");
  expect(d.part.yaw).toBe(45);
  d.history();
  expect(d.model).toBe(start);
});

it("adapts imported movement and stretch to one reshape per gesture with point and paint guards", () => {
  const rows = new Map<string,UiAction>();
  const edits: unknown[] = [];
  let version = 0, axis = 1, point = false, paint = false, brush = 3;
  paintedControls((id,a)=>rows.set(id,{...a,id:"fg-studio-import-"+id}),{
    inXR:()=>false, painting:()=>paint, pointMode:()=>point, vertexSelected:()=>false,
    editVersion:()=>version,axis:()=>axis,setAxis:n=>{axis=n;}, yaw:()=>-30, turn(){},
    radius:()=>brush,brush:n=>{brush=n;}, reshape:(...args)=>edits.push(args),
  });
  rows.get("direction")!.act("2");
  const move = field(rows.get("offset")!);
  move.move(6);
  move.move(-27);
  move.finish();
  move.finish();
  const stretch = field(rows.get("stretch")!);
  stretch.move(113);
  stretch.finish();
  expect(edits).toEqual([["z",-27,1],["z",0,1.13]]);
  const abandoned = field(rows.get("offset")!);
  abandoned.move(25);
  version++;
  abandoned.finish();
  const wrongAxis = field(rows.get("stretch")!);
  wrongAxis.move(135);
  rows.get("direction")!.act("1");
  wrongAxis.finish();
  expect(edits).toHaveLength(2);
  expect(field(rows.get("orbit")!).value).toBe(330);
  point = true;
  expect(rows.get("stretch")!.hidden!()).toBe(true);
  expect(rows.get("offset")!.hidden!()).toBe(true);
  paint = true;
  rows.get("radius")!.act("11");
  expect(brush).toBe(12);
  const old = {id:"fg-studio-import-move--1"} as UiItemView;
  expect(studioGroups([old])[0][1]).toContain(old);
  const withAdapter = studioGroups([old,...rows.values()] as UiItemView[]);
  expect(withAdapter.flatMap(([,items])=>items)).not.toContain(old);
});

it("offers GLB entry near the top, keeps active mesh tools first and omits unavailable groups", () => {
  const items = (...keys: string[]) => keys.map(key=>({id:"fg-studio-"+key} as UiItemView));
  const standard = items("ruler","adjust-x","mesh-Object","save","import","import-files","example-tidekeeper");
  const sections = (rows:UiItemView[]) => studioGroups(rows).map(([title])=>title);
  expect(sections(standard)).toEqual(["","Import GLB","Transform","Mesh","Files"]);
  expect(sections([...standard,...items("mesh-offset")])[1]).toBe("Mesh");
  expect(sections(items("import-status","import-direction","import-paint","import-download")))
    .toEqual(["","Transform","Paint & finish","Files"]);
});

it("edits the clay brush as a percent of span even when the wrist shows millimetres", () => {
  const hands = {tool:"grab", committed:{span:500}, radius:80, cancel(){}};
  const rows = new Map<string,UiAction>();
  meshPanel(row=>rows.set(row.id,row),hands as never,{} as never,()=>{},()=>{},()=>undefined);
  const size = rows.get("fg-studio-mesh-bench-size")!;
  expect(size.slider!.text!()).toBe("80 mm");
  const drag = field(size);
  expect([drag.min,drag.value,drag.max]).toEqual([2,16,50]);
  drag.move(25);
  drag.finish();
  expect(hands.radius).toBe(125);
  expect(field(size).value).toBe(25);
});

it("switches to fine scrubbing without jumping and releases either travel limit immediately", () => {
  const drag = scrubNumber(100, 0, -100, 100);
  expect(drag(180,false)).toBe(80);
  expect(drag(180,true)).toBe(80);
  for(let x=181;x<190;x++) drag(x,true);
  expect(drag(190,true)).toBe(81);
  expect(drag(190,false)).toBe(81);
  expect(drag(800,false)).toBe(100);
  expect(drag(799,false)).toBe(99);
  expect(drag(0,false)).toBe(-100);
  expect(drag(10,true)).toBe(-99);
});
