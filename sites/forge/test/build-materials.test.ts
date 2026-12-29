import { expect, it, vi } from "vitest";
import { Group, MeshBasicMaterial, Scene, Vector3 } from "three";
import type { UiAction } from "nswp-sdk/ui";
import { Blockout } from "../src/blockout.js";
import { appearance } from "../src/appearance-tools.js";
import { materialUsers } from "../src/material-links.js";
import { wallMaterials, entranceSizes } from "../src/new-kinds.js";
import { skinTools } from "../src/skin-tools.js";
import { Wrist } from "../src/wrist.js";
import type { Forge } from "../src/forge.js";
import { layout, studio, type Block, type Studio } from "../src/voxel/studio.js";
import { onFace, patternAt, skinOf, wallSlots, worldBasis } from "../src/voxel/skins.js";
import { extendRoom } from "../src/voxel/architecture.js";
import { clipCorner } from "../src/voxel/face-edit.js";
import { ends } from "../src/voxel/skins.js";

const room = (more: Partial<Block> = {}): Block => ({ type: "room", x: 1000, y: 1000, z: 2000, w: 6000, d: 5000, h: 3000, thickness: 200, finish: "gray", ...more });
function tools(p = room()) {
  const b = new Blockout(new Scene(), new Group(), new MeshBasicMaterial());
  b.apply(layout({ ...studio(), blocks: [p] }));
  b.tool = "select";
  const rows = new Map<string, UiAction>(), changes: Studio[] = [], said: string[] = [];
  const f = { blockout: b, panel: "build", inXR: false } as Forge;
  const change = async (edit: (s: Studio) => void) => {
    try {
      const s = structuredClone(b.state);
      edit(s);
      const next = layout(s);
      changes.push(b.state);
      b.apply(next);
    } catch (e) { said.push((e as Error).message); }
  };
  const add = (a: UiAction) => void rows.set(a.id, a);
  skinTools(f, { add, change, environment: appearance(f, add, change, () => {}), wall: () => b.wallTarget?.wall ?? "+Z", hidden: () => !b.selectedBlock, refresh() {} });
  const row = (id: string) => rows.get("fg-skin-" + id)!;
  const slide = async (id: string, value: number) => row(id).act(String(row(id).slider!.value() + value));
  const point = (from: number[], direction: number[]) => {
    const hit = b.aim(new Vector3().fromArray(from), new Vector3().fromArray(direction), null, false)!;
    expect(hit).toBeTruthy();
    b.begin(hit);
  };
  return { f, b, row, rows, changes, said, point, slide, own: () => b.state.blocks[0].skins };
}

it.each([
  [[4, 2, 4], [1, 0, 0], { on: "+X", side: "in" }],
  [[9, 2, 4], [-1, 0, 0], { on: "+X", side: "out" }],
  [[4, 2, 4], [0, -1, 0], { on: "floor" }],
  [[4, 2, 4], [0, 1, 0], { on: "ceiling" }],
] as const)("a ray from %j in direction %j changes only its surface", async (origin, direction, expected) => {
  const t = tools(room({ roof: true }));
  t.point([...origin], [...direction]);
  await t.row("use-rock").act();
  expect(t.own()).toEqual([{ ...expected, finish: "rock" }]);
  expect(t.changes).toHaveLength(1);
  expect(t.changes[0].blocks[0].skins).toBeUndefined();
});

it("keeps the inside of a turned trace distinct from the outside", () => {
  const p = clipCorner(room({ frame: { angle: 2700, x: 4000, z: 4500 } }), 1, 1000);
  const t = tools(p), [a, b] = ends(p, 0, "in"), { out } = worldBasis(p, 0);
  t.point([(a[0] + b[0]) / 2000 - out[0], 2, (a[1] + b[1]) / 2000 - out[1]], [out[0], 0, out[1]]);
  expect(t.b.materialTarget).toEqual({ on: 0, side: "in" });
});

it("draws distinct pattern pictures and offers every dry material", () => {
  const t = tools();
  t.point([4, 2, 4], [1, 0, 0]);
  const pixels: Uint8ClampedArray[] = [];
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => ({
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w*h*4) }),
    putImageData: (img: ImageData) => pixels.push(img.data),
  }) }) });
  try {
    for (const name of ["plain", "boards", "stone", "panels"]) {
      const pic = t.row("pattern-" + name).picture!;
      expect(pic()).toBe(pic());
    }
    expect(new Set(pixels.map(a => a.join())).size).toBe(4);
    for (const slot of wallSlots) expect(t.row("use-" + slot).picture!()).toMatchObject({ width: 64, height: 64 });
  } finally { vi.unstubAllGlobals(); }
});

it("places both sides by choice and adjusts just one without changing the other", async () => {
  const t = tools(room({ tint: 0x112233 }));
  t.point([4, 2, 4], [1, 0, 0]);
  t.row("side-both").act();
  await t.row("use-cobble").act();
  t.row("side-out").act();
  await t.slide("x", 250); await t.slide("y", -100); await t.slide("turn", 45); await t.slide("scale", 100);
  await t.row("pattern-boards").act();
  expect(t.own()).toEqual([
    { on: "+X", side: "out", finish: "cobble", x: 250, y: -100, turn: 45, scale: 200, cladding: "boards" },
    { on: "+X", side: "in", finish: "cobble" },
  ]);
  expect(t.changes).toHaveLength(6);
  expect(materialUsers(t.b.state, "cobble")).toBe("Used by 2 single wall faces. Changes apply to all of them.");
  await t.row("reset").act();
  expect(t.own()).toEqual([{ on: "+X", side: "in", finish: "cobble" }]);
  await t.row("line").act();
  expect(t.said.at(-1)).toContain("beside it");
  expect(t.changes).toHaveLength(7);
});

it("moving an inherited pattern first keeps its color and construction", async () => {
  const t = tools(room({ tint: 0x112233, profile: "timber" }));
  t.point([4, 2, 4], [1, 0, 0]);
  await t.slide("x", 100);
  expect(t.own()).toEqual([{ on: "+X", side: "in", finish: "gray", cladding: "boards", tint: 0x112233, x: 100 }]);
});

it("lines up at the inside corner with a single press", async () => {
  const t = tools(room({ skins: [{ on: "+Z", side: "in", finish: "rock", cladding: "stone", turn: 30, scale: 150 }] }));
  t.point([4, 2, 4], [1, 0, 0]);
  await t.row("line").act();
  const p = t.b.selectedBlock!;
  const uv = (wall: "+X" | "+Z") => patternAt(skinOf(p, wall, "in")!, onFace(worldBasis(p, wall, "in"), [6800, 2000, 6800]));
  expect(uv("+X")).toEqual(uv("+Z"));
  expect(t.own()![0]).toMatchObject({ finish: "rock", cladding: "stone", turn: 30, scale: 150 });
  expect(t.changes).toHaveLength(1);
});

it("keeps the wrist open on the same pictures when choosing a finish", async () => {
  const t = tools();
  t.f.inXR = true;
  t.point([4, 2, 4], [1, 0, 0]);
  const wrist = new Wrist(t.f), rows = wrist.rows(...t.rows.values());
  wrist.open("skins");
  await rows.find(a => a.id === "fg-skin-use-rock")!.act();
  expect(wrist.at).toBe("skins");
  expect(t.own()).toEqual([{ on: "+X", side: "in", finish: "rock" }]);
});

it("resizes and restores the entrance, leaving the standard size implicit", async () => {
  const t = tools();
  t.point([4, 2, 4], [1, 0, 0]);
  const door = (id: string) => t.rows.get("fg-room-wall-door-" + id)!;
  await door("width").act("900"); await door("height").act("350");
  expect(t.b.selectedBlock).toMatchObject({ doorWidth: 1900, doorHeight: 2450 });
  await door("reset").act();
  expect(t.b.selectedBlock).toEqual(room());
  expect(t.changes).toHaveLength(3);
});

it("does not offer to widen the shared entrance of a wing", () => {
  const t = tools();
  const s = structuredClone(t.b.state);
  extendRoom(s, 0, "+X", 4000);
  t.b.apply(layout(s));
  t.b.pick = { index: 1, light: false };
  expect(t.rows.get("fg-room-wall-door-width")!.hidden!()).toBe(true);
});

it("can close the wall tools independently without touching a saved face", async () => {
  const { faceCuts } = await import("../src/new-kinds.js");
  const t = tools(room({ skins: [{ on: "floor", finish: "rock" }] }));
  t.point([4, 2, 4], [0, -1, 0]);
  expect(wallMaterials.open && entranceSizes.open).toBe(true);
  try {
    wallMaterials.open = false;
    expect(t.row("use-rock").hidden!()).toBe(true);
    expect(t.rows.get("fg-room-wall-door-height")!.hidden!()).toBe(false);
    entranceSizes.open = faceCuts.open = false;
    expect([...t.rows.values()].every(r => r.hidden?.())).toBe(true);
    expect(t.own()).toHaveLength(1);
  } finally { wallMaterials.open = entranceSizes.open = faceCuts.open = true; }
});

it("a new selection made without a ray starts on its own entrance", () => {
  const t = tools();
  t.point([4, 2, 4], [0, -1, 0]);
  t.row("face-1").act();
  t.b.pick = { index: 0, light: false };
  expect(t.b.materialTarget).toBeUndefined();
  expect(t.row("face-2").on!()).toBe(true);
});

it("names the next adjoining wall before lining up", async () => {
  const t = tools(room({ skins: [
    { on: "-Z", side: "in", finish: "gray", turn: 5 },
    { on: "+Z", side: "in", finish: "gray", turn: 10 },
  ] }));
  t.point([4, 2, 4], [1, 0, 0]);
  const label = t.row("line").label as () => string;
  const first = label();
  expect(first).toMatch(/^Line up with (back|entrance) wall$/);
  await t.row("line").act();
  expect(label()).not.toBe(first);
  expect(skinOf(t.b.selectedBlock!, "+X", "in")?.turn).toBe(first.endsWith("back wall") ? 5 : 10);
});

it("dresses one face with one press and changes its color independently",async()=>{
  const t=tools();
  t.point([4,2,4],[1,0,0]);
  await t.row("look-brick").act();
  expect(t.own()).toEqual([{on:"+X",side:"in",finish:"cobble",cladding:"stone",tint:0xa45c46,scale:55}]);
  expect(t.changes).toHaveLength(1);
  await t.row("color-Slate").act();
  expect(t.own()![0]).toMatchObject({finish:"cobble",cladding:"stone",tint:0x91877a,scale:55});
  expect(t.row("use-grass").hidden!()).toBe(true);
  t.row("more").act();
  expect(t.row("use-grass").hidden!()).toBe(false);
});

it("routes Delete to the selected shape and leaves the room and its other cuts alone",async()=>{
  const {faceCuts}=await import("../src/new-kinds.js");
  const {chosen,deleteRow}=await import("../src/delete-chosen.js");
  const {rectangle}=await import("../src/face-pen.js");
  faceCuts.open=true;
  try{
    const niche={on:"-Z" as const,depth:-100,points:rectangle(2400,500,3400,1500)};
    const ledge={on:"-Z" as const,depth:300,points:rectangle(2400,400,3400,500)};
    const t=tools(room({cuts:[niche,ledge]}));
    t.point([4,2,4],[0,0,-1]);t.b.finishDrag();
    expect(chosen(t.f)?.row).toBe("fg-skin-draw-delete");
    await deleteRow(t.f,[...t.rows.values()],()=>{},()=>{}).act();
    expect(t.b.state.blocks[0].cuts).toEqual([ledge]);
    expect(t.changes).toHaveLength(1);
    expect(t.b.penFace.selected).toBeUndefined();
  }finally{faceCuts.open=true;}
});

it("opens a separate wrist page for drawing from the room materials",async()=>{
  const {faceCuts}=await import("../src/new-kinds.js");
  faceCuts.open=true;
  try{
    const t=tools();
    t.point([4,2,4],[0,0,-1]);
    (t.f as unknown as {inXR:boolean}).inXR=true;
    const w=new Wrist(t.f);
    const actions=w.rows(...t.rows.values()),draw=actions.find(r=>r.id==="fg-skin-draw-Rectangle")!;
    w.open("skins");
    expect(draw.hidden!()).toBe(true);
    const go=w.navigation().find(r=>r.id==="fg-wrist-draw")!;
    expect(go.hidden!()).toBe(false);
    await go.act();
    expect(draw.hidden!()).toBe(false);
    draw.act();
    expect(t.b.penFace.mode).toBe("Rectangle");
  }finally{faceCuts.open=true;}
});

import {roomFittings} from "../src/new-kinds.js";
it.each([false,true])("places and changes a single shelf with the room tools, wrist %s",async xr=>{
  roomFittings.open=true;
  try{
    const t=tools();
    t.point([4,2,4],[1,0,0]);
    t.f.inXR=xr;
    const wrist=new Wrist(t.f),rows=wrist.rows(...t.rows.values());
    if(xr)wrist.open("pieces");
    const press=async(id:string)=>{
      const action=rows.find(a=>a.id==="fg-fitting-"+id)!;
      expect(action.hidden?.()).toBeFalsy();
      await action.act();
    };
    await press("place-shelf");
    expect(t.b.wallTarget).toBeUndefined();
    expect(t.b.fitOpening?.hint).toContain("shelf");
    t.point([4,2.37,4],[1,0,0]);
    expect(t.b.fitOpening).toBeUndefined();
    expect(t.b.selectedBlock?.placed).toEqual([{kind:"shelf",on:"+X",u:2000,y:1350,length:1000}]);
    await press("existing-0");await press("edit-more");
    await press("edit-move");
    t.point([4,2.61,4],[0,0,-1]);
    expect(t.b.selectedBlock?.placed).toEqual([{kind:"shelf",on:"-Z",u:3000,y:1600,length:1250}]);
    await press("existing-0");await press("edit-remove");
    expect(t.said).toEqual([]);
    expect(t.b.selectedBlock?.placed).toBeUndefined();
    expect(t.changes).toHaveLength(4);
  }finally{roomFittings.open=false;}
});
