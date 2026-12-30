import { readFileSync } from "node:fs";
import { Group, PerspectiveCamera, Quaternion, Vector3 } from "three";
import { expect, it, vi } from "vitest";
import { GripGuard } from "../src/ux-precision.js";
import { Forge } from "../src/forge.js";
import { HandButtons } from "../src/hand-buttons.js";
import { LatePress } from "../src/late-press.js";
import { normalize } from "../src/voxel/recipe.js";
import { studio, type Studio } from "../src/voxel/studio.js";

/** Forge's own headset frame with one right controller, on a map being sculpted. */
function headset(handedness = "right", more: object = {}) {
  const world = { now: normalize({ seed: 1 }) };
  const session = { visibilityState: "visible" as XRVisibilityState };
  const buttons = Array.from({ length: 6 }, () => ({ pressed: false, touched: false, value: 0 }));
  const right = { handedness, gamepad: { axes: [0, 0, 0, 0], buttons } };
  const hand = Object.assign(new Group(), { visible: true });
  const xr = { isPresenting: true, getSession: () => session, getController: () => hand, getControllerGrip: () => hand };
  const f = { changes: [], cursor: 0, hand: undefined as number | undefined, begin: vi.fn((_at: unknown, i: number) => { f.hand = i; }), end: vi.fn(() => { f.hand = undefined; }),
    extend: vi.fn(), cancel: vi.fn(() => { f.hand = undefined; }), undo: vi.fn(), resize: vi.fn(), showBrush: vi.fn() };
  const own = {
    ...f, precisionGrip:new GripGuard(), hands: [right, null], renderer: { xr }, group: new Group(), offeredPalette: true, grabbing: false, ready: true, recipe: () => world.now, switching: false, playing: false, editing: true, mode: "add",
    kit: { head: new Vector3(), controls: { theme: { motion: 1 } } }, view: { active: false, reset() {}, stopArrival() {} }, wrist: {}, blockout: {penFace:{drawing:false}}, fx: { current: { kind: "Emitter" }, selected: -1 }, pen: { enabled: false }, elevation: {}, spherical: true, canUndo: true,
    displays: { offer: () => undefined, inputs: {} }, handButtons: new HandButtons({} as never),
    aimOrigin: new Vector3(), aimRotation: new Quaternion(), aimDirection: new Vector3(), grips: [new Vector3(), new Vector3()], thumb: new Vector3(),
    repeatSize: [0, 0], triggerWas: [false, false], late: new LatePress(), upper: [false, false], hit: () => new Vector3(), ...more,
  };
  const forge = Object.create(Forge.prototype) as Forge;
  for (const [k, value] of Object.entries(own)) Object.defineProperty(forge, k, { value, writable: true, configurable: true });
  // `begin`, `end` and `cancel` say which hand draws, as Forge's own do.
  Object.defineProperty(forge, "hand", { get: () => f.hand });
  const press = (i: number, on: boolean) => { buttons[i].pressed = on; };
  return { f, forge, press, world, xr, frame: () => forge.headsetFrame(), lines: () => forge["buttonsNow"](), seen: (state: XRVisibilityState) => { session.visibilityState = state; } };
}

it("draws with the trigger while the world is in front, and ends the stroke when the headset's keyboard comes up", () => {
  const h = headset();
  h.frame();
  h.press(0, true);
  h.frame();
  h.frame();
  expect([h.f.begin.mock.calls.length, h.f.extend.mock.calls.length, h.f.end.mock.calls.length]).toEqual([1, 1, 0]);
  h.seen("visible-blurred");
  h.frame();
  expect([h.f.end.mock.calls.length, h.f.cancel.mock.calls.length]).toEqual([1, 0]);
});

it("hears no button while the headset's keyboard is open, and not the key still held as it closes until it is let go", () => {
  const h = headset();
  h.frame();
  h.seen("visible-blurred");
  for (const button of [0, 4, 5]) {
    h.press(button, true);
    h.frame();
    h.press(button, false);
    h.frame();
  }
  expect([h.f.begin, h.f.resize, h.f.undo].map((f) => f.mock.calls.length)).toEqual([0, 0, 0]);
  // The last key pressed is still down as the keyboard goes.
  h.press(0, true);
  h.press(5, true);
  h.frame();
  h.seen("visible");
  h.frame();
  h.frame();
  expect([h.f.begin, h.f.undo].map((f) => f.mock.calls.length)).toEqual([0, 0]);
  h.press(0, false);
  h.press(5, false);
  h.frame();
  h.press(0, true);
  h.press(5, true);
  h.frame();
  expect([h.f.begin, h.f.undo].map((f) => f.mock.calls.length)).toEqual([1, 1]);
});

it("does on a press what the name beside the button says", () => {
  const pressed = (h: ReturnType<typeof headset>, i: number) => { h.frame(); h.press(i, true); h.frame(); h.press(i, false); h.frame(); };
  for (const [side, word, by] of [["right", "Bigger", 0.25], ["left", "Smaller", -0.25]] as const) {
    const h = headset(side);
    pressed(h, 4); pressed(h, 5);
    expect(h.lines()[side].lower?.word).toBe(word);
    expect(h.f.resize.mock.calls).toEqual([[by]]);
    expect([h.lines()[side].upper?.word, h.f.undo.mock.calls.length]).toEqual(["Undo", 1]);
  }
  // Writing a comment, the right hand's B finishes it and the left one's Y still takes a line back.
  for (const [side, word] of [["right", "Finish"], ["left", "Undo"]] as const) {
    const finish = vi.fn(), h = headset(side, { pen: { enabled: true, finish } });
    pressed(h, 5);
    expect([h.lines()[side].upper?.word, finish.mock.calls.length, h.f.undo.mock.calls.length]).toEqual([word, side === "right" ? 1 : 0, side === "right" ? 0 : 1]);
  }
  // No name, no press: nothing to take back, and no brush in hand.
  const none = headset("right", { canUndo: false, mode: "off", blockout: { tool: "select" } });
  pressed(none, 4); pressed(none, 5);
  expect([none.lines().right.lower, none.lines().right.upper ?? null, none.f.resize.mock.calls.length, none.f.undo.mock.calls.length]).toEqual([null, null, 0, 0]);
});

it("takes a step back with no tool in hand too, in the world and in Studio, but not where that press is something else's", () => {
  const press = (h: ReturnType<typeof headset>) => { h.frame(); h.press(5, true); h.frame(); h.press(5, false); h.frame(); return [h.lines().right.upper?.word ?? "", h.f.undo.mock.calls.length]; };
  const idle = { editing: false, mode: "off", brush: {} }, bench = (more = {}) => ({ ...idle, bench: { active: true, saving: false, edit: { dragging: false, active: () => false, end() {} }, transform: { active: false }, grab: () => false, ...more } });
  expect(press(headset("right", idle))).toEqual(["Undo", 1]);
  expect(press(headset("right", bench()))).toEqual(["Undo", 1]);
  expect(press(headset("right", { ...idle, canUndo: false }))).toEqual(["", 0]);
  // While a part is moved or a file is made, on a page of the arm that has the hands to itself, and while playing.
  for (const more of [bench({ saving: true }), bench({ transform: { active: true } }), bench({ edit: { dragging: true, active: () => true, end() {} } }), { ...idle, wrist: { focused: true } }, { ...idle, playing: true }])
    expect(press(headset("right", more))).toEqual(["", 0]);
  // What that hand holds has the press: the Forge hears none, and the name beside the button is the thing's.
  const kit = { head: new Vector3(), controls: { theme: { motion: 1 } }, secondPress: () => "Reload" };
  for (const more of [idle, {}]) expect(press(headset("right", { ...more, kit }))).toEqual(["Reload", 0]);
});

it("names what went where nobody sees it go", async () => {
  const lamp = (z: number) => ({ x: 0, y: 1500, z, power: 30, range: 8000, color: 0xffcc88 }), room = { type: "room" as const, x: 0, z: 9000, y: 0, w: 4000, d: 4000, h: 3000, thickness: 200, finish: "gray" as const };
  const made = (s: Partial<Studio>) => normalize({ seed: 1, studio: { ...studio(), ...s } as Studio }), small = normalize({ seed: 1 });
  // They look along -Z.
  const camera = new PerspectiveCamera();
  camera.position.set(0, 1.6, 0);
  camera.lookAt(0, 1.6, -5);
  camera.updateMatrixWorld();
  const back = async (from: ReturnType<typeof made>, to: ReturnType<typeof made>) => {
    const say = vi.fn(), h = headset("right", { editing: false, mode: "off", brush: {}, inXR: true, kit: { head: new Vector3(), controls: { theme: { motion: 1 }, say } } });
    (h.xr as { getCamera?: () => PerspectiveCamera }).getCamera = () => camera;
    h.world.now = from;
    h.f.undo.mockImplementation(async () => { h.world.now = to; });
    h.frame(); h.press(5, true); h.frame();
    await Promise.resolve(); await Promise.resolve();
    return say.mock.calls.flat();
  };
  const bare = made({}), sky = { source: small, scale: 8, x: 0, y: 0, z: 0, yaw: 0 };
  expect(await back(made({ backdrop: sky }), bare)).toEqual(["Undone: 3D skybox"]);
  expect(await back(made({ backdrop: { ...sky, yaw: 45 } }), made({ backdrop: sky }))).toEqual(["Undone: 3D skybox"]);
  expect(await back(made({ lights: [lamp(-3000)] }), bare)).toEqual([]);
  expect(await back(made({ lights: [lamp(3000)] }), bare)).toEqual(["Undone: light"]);
  expect(await back(bare, made({ blocks: [room] }))).toEqual(["Undone: room"]);
  // Nothing was there to take back, or it was refused.
  expect(await back(bare, bare)).toEqual([]);
});

it("reads no controller past the kit's rule", () => {
  expect(readFileSync(new URL("../src/forge.ts", import.meta.url), "utf8")).not.toMatch(/gamepad/);
});

/** The map on the table, a hand that points where `on` says, and what stands in the way. */
function besideTheMap(more: object = {}) {
  const now = { on: undefined as Vector3 | undefined, menu: false, grab: false }, refuse = vi.fn();
  const h = headset("right", { refuse, brush: {}, hit: () => now.on ?? null, view: { active: true, landing: false, reset() {}, stopArrival() {}, settle() {}, grab: () => now.grab }, grip: () => null, note() {},
    kit: { head: new Vector3(), controls: { theme: { motion: 1 } }, editorRayBlocked: () => now.menu }, ...more });
  h.frame(); h.press(0, true); h.frame();
  return { ...h, now, refuse, begun: () => h.f.begin.mock.calls.map(([at]) => at) };
}

it("begins the line where the ray first lands on the map, not where the press was", () => {
  const h = besideTheMap(), first = new Vector3(4, 0, -20);
  expect([h.begun().length, h.refuse.mock.calls.length]).toEqual([0, 0]);
  h.now.on = first; h.frame();
  h.now.on = new Vector3(5, 0, -18); h.frame();
  expect(h.begun()).toEqual([first]);
  expect([h.f.extend.mock.calls.length, h.refuse.mock.calls.length]).toEqual([1, 0]);
});

it("doesn't try again by itself when that start is refused", () => {
  const h = besideTheMap();
  h.f.begin.mockImplementation(() => {});
  h.now.on = new Vector3(); h.frame(); h.frame(); h.frame();
  expect([h.begun().length, h.refuse.mock.calls.length]).toEqual([1, 0]);
});

it("says once that it missed the map when it is let go there", () => {
  const h = besideTheMap();
  h.press(0, false); h.frame(); h.frame();
  expect([h.begun().length, h.refuse.mock.calls.length]).toEqual([0, 1]);
});

it("is no line once it crossed a menu, or the map was grabbed", () => {
  for (const way of ["menu", "grab"] as const) {
    const h = besideTheMap();
    h.now[way] = true; h.frame(); h.now[way] = false;
    h.now.on = new Vector3(); h.frame(); h.frame();
    expect([way, h.begun().length, h.refuse.mock.calls.length]).toEqual([way, 0, 0]);
  }
});

it("refuses at once on foot, and with what one press puts down", () => {
  for (const more of [{ view: { active: false, reset() {}, stopArrival() {} } }, { blockout: { tool: "sign", penFace: { drawing: false } } }]) {
    const h = besideTheMap(more);
    expect(h.refuse.mock.calls.length).toBe(1);
    h.now.on = new Vector3(); h.frame();
    expect(h.begun().length).toBe(0);
  }
});

it("keeps a held precision grip off the table after trigger release until a fresh squeeze",async()=>{
  const {precision,GripGuard}=await import("../src/ux-precision.js");
  const enabled=precision.enabled;
  precision.enabled=true;
  try{
    const end=vi.fn(()=>{handles.dragging=false;});
    const handles={dragging:true,xrOwner:true,owns:(id:number):boolean=>handles.dragging && id===-1,end,move:vi.fn(),cancel:vi.fn()};
    const grab=vi.fn((a:Vector3|null,b:Vector3|null)=>!!(a||b));
    const h=headset("right",{inXR:true,handles,precisionGrip:new GripGuard(),syncHandles(){},ray:{set(){}},
      brush:{visible:false},view:{active:true,grab,reset(){},stopArrival(){},settle(){}},zoomed(){},note(){}});
    h.press(0,true);h.press(1,true);h.frame();
    expect(handles.move).toHaveBeenCalledWith(undefined,-1,true);
    h.press(0,false);h.frame();
    expect(end).toHaveBeenCalledOnce();
    h.frame();h.frame();
    expect(grab.mock.calls).toEqual([[null,null],[null,null]]);
    h.press(1,false);h.frame();h.press(1,true);h.frame();
    expect(grab.mock.calls.at(-1)![0]).toBeInstanceOf(Vector3);
  }finally{precision.enabled=enabled;}
});

it("keeps a wrist number's grip off the table even if the menu blocked all table frames",async()=>{
  const {precision,GripGuard}=await import("../src/ux-precision.js");
  const {studioNumber}=await import("../src/studio-controls.js");
  const enabled=precision.enabled;
  precision.enabled=true;
  try{
    const put=vi.fn(),id="fg-studio-adjust-x";
    const row=studioNumber({id,label:"X"},-100,100," mm",()=>0,put);
    const controls={theme:{motion:1},view:()=>({sections:[{id:"forge",items:[row]}]}),run:(_:string,raw:string)=>row.act(raw)};
    const grab=vi.fn(()=>false);
    const h=headset("right",{inXR:true,precisionGrip:new GripGuard(),kit:{controls,head:new Vector3()},
      handles:{dragging:false,visible:false,owns:()=>false},syncHandles(){},brush:{visible:false},
      view:{active:true,grab,reset(){},stopArrival(){},settle(){}}});
    h.press(0,true);h.press(1,true);
    const edit=h.forge.beginNumber(id,0)!;
    edit(.03,"drag");
    h.press(0,false);
    edit(.03,"release");
    expect(put).toHaveBeenCalledExactlyOnceWith(3);
    h.frame();
    expect(grab).toHaveBeenCalledWith(null,null);
    h.press(1,false);h.frame();h.press(1,true);h.frame();
    expect(grab).toHaveBeenLastCalledWith(expect.any(Vector3),null);
  }finally{precision.enabled=enabled;}
});
