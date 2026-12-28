import * as T from "three";
import { afterAll, afterEach, expect, it, vi } from "vitest";
import { createControls } from "nswp-sdk/three";
import type { WorldKit } from "../../shared/world.js";
import { Forge } from "../src/forge.js";
import { checked, pack, unpack } from "../src/library.js";
import { faceCuts, roomFittings } from "../src/new-kinds.js";
import { opening } from "../src/opening.js";
import { storeEnabled } from "../src/store-switch.js";
import { authoring } from "../src/tools.js";
import { recipeText, stateRoot, type Recipe } from "../src/voxel/recipe.js";
import { layout, studio } from "../src/voxel/studio.js";
import { memory } from "./device-memory.js";

// Only the switches of --face-cuts. Import the real editor with the other writers closed.
vi.hoisted(() => {
  vi.stubGlobal("__faceCuts", true);
  for (const key of ["__roomFittings", "__store", "__forgePreview", "__questTour"]) vi.stubGlobal(key, false);
});
afterEach(() => vi.restoreAllMocks());
afterAll(() => vi.unstubAllGlobals());

const eye = new T.Vector3(0, 1.5, 1);

async function page(recipe: Recipe, visit = false) {
  const controls = createControls({ title: "Forge" });
  const kit = { scene: new T.Scene(), head: eye.clone(), audio: { context: { state: "suspended" } },
    editView: (change: () => void) => change(), sign: () => new T.Sprite(), controls, sound() {}, note() {} } as unknown as WorldKit;
  const buttons = Array.from({ length: 6 }, () => ({ pressed: false, touched: false, value: 0 }));
  const hand = { handedness: "right", gamepad: { axes: [0,0,0,0], buttons } } as unknown as XRInputSource;
  const f = new Forge(kit, recipe, [hand, null]);
  f.published = visit;
  // No graphics device. Only replace mesh generation, keeping the real structure,
  // controller sampling, hit tests, storage, history and movement checks.
  Object.assign((f as any).jobs, { run: async () => [], shore: async () => undefined });
  vi.spyOn(f.blockout.planting.leaves, "prepare").mockResolvedValue(undefined);
  expect(await f.build(false)).toBe(true);
  return { f, kit, controls, trigger: buttons[0] };
}

it.each([
  { xr: false, through: false }, { xr: false, through: true },
  { xr: true, through: false }, { xr: true, through: true },
])("draws in a blank room, keeps one history step and visits the cut (controller $xr, through $through)", async ({xr, through}) => {
  const { store } = memory();
  const canvas = { setPointerCapture() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 800 }) };
  const events = new EventTarget();
  const pen: object = new Proxy({}, { get: (_, k) => k === "measureText" ? () => ({width: 10}) : () => pen });
  const stub = (o: object = {}): any => new Proxy(o, { get: (t: any, k) => k in t ? t[k] : k === "then" ? undefined : () => undefined });
  const el = (): any => stub({ dataset: {}, style: {}, querySelector: el, attachShadow: el, getContext: () => pen });
  vi.stubGlobal("document", stub({ baseURI: "https://forge.test/", createElement: el, body: el(), elementFromPoint: () => canvas }));
  vi.stubGlobal("window", stub());
  vi.stubGlobal("location", new URL(document.baseURI));
  vi.stubGlobal("localStorage", store);
  vi.stubGlobal("addEventListener", events.addEventListener.bind(events));
  vi.stubGlobal("Worker", class { postMessage() {} terminate() {} });
  const empty = await opening(location);
  expect(empty.from).toBe("new");
  const { f, kit, controls, trigger } = await page(empty.recipe);
  expect(faceCuts.open).toBe(true);
  expect(roomFittings.open).toBe(false);
  expect(storeEnabled).toBe(false);
  expect(f.blockout.coatings.fine).toBeUndefined();
  await f.change(layout({ ...studio(), blocks: [{ type: "room", x: -3000, y: 4000, z: -2500,
    w: 6000, d: 5000, h: 3000, thickness: 200, finish: "gray", roof: true, roofStyle: "flat" }] }));
  const original = recipeText(f.recipe()), start = f.root;
  const target = (x: number, y: number) => f.group.localToWorld(new T.Vector3(x, y, -2.3));
  const origin = f.group.localToWorld(new T.Vector3(0, 5.5, 1));
  const camera = new T.PerspectiveCamera(75, 1, .01, 100);
  camera.position.copy(origin);
  camera.updateMatrixWorld();
  const ray = new T.Group(), other = new T.Group(), session = { visibilityState: "visible" };
  ray.position.copy(origin);
  other.visible = false;
  Object.assign(f, { camera, renderer: { domElement: canvas, xr: { isPresenting: xr,
    getSession: () => xr ? session : null, getController: (i: number) => i ? other : ray, getControllerGrip: () => other } } });
  authoring(kit, f, []);
  if (!xr) f.listenDesk();
  f.setMode("off", "select");
  const ends = vi.spyOn(f, "end");
  async function drag(a: T.Vector3, b: T.Vector3) {
    for (const [type, at] of [["pointerdown", a], ["pointermove", b], ["pointerup", b]] as const) {
      const held = type !== "pointerup";
      if (xr) {
        ray.quaternion.setFromUnitVectors(new T.Vector3(0,0,-1), at.clone().sub(origin).normalize());
        trigger.pressed = held;
        trigger.value = Number(held);
        f.headsetFrame();
      } else {
        const p = at.clone().project(camera);
        const e = Object.assign(new Event(type), { pointerType: "mouse", pointerId: 1, button: 0, buttons: Number(held),
          clientX: 400 * (1 + p.x), clientY: 400 * (1 - p.y) });
        Object.defineProperty(e, "target", { value: canvas });
        events.dispatchEvent(e);
      }
    }
    await ends.mock.results.at(-1)?.value;
  }
  await drag(target(0, 5.5), target(0, 5.5));
  expect(f.blockout.materialTarget).toEqual({ on: "-Z", side: "in" });
  f.headsetFrame();
  expect(f.handles.visible).toBe(true);
  if (xr) {
    f.wrist.open("skins");
    expect(controls.run("fg-wrist-pieces")).toBe(false);
    expect(controls.run("fg-wrist-draw")).toBe(true);
    await Promise.resolve();
  }
  expect(controls.run("fg-skin-draw-Rectangle")).toBe(true);
  await Promise.resolve();
  expect(f.blockout.penFace.mode).toBe("Rectangle");
  f.headsetFrame();
  expect(f.handles.visible).toBe(false);
  await drag(target(-.8, 4.02), target(.8, 6.3));
  expect(f.root).toBe(start);
  expect(f.blockout.penFace.mesh.visible).toBe(true);
  if (xr) {
    expect(f.wrist.hint).toContain("Back cancels");
    expect(controls.run("fg-wrist-back")).toBe(true);
    await Promise.resolve();
    expect(f.blockout.penFace.mesh.visible).toBe(false);
    expect(f.root).toBe(start);
    f.headsetFrame();
    expect(f.handles.visible).toBe(true);
    expect(controls.run("fg-wrist-draw")).toBe(true);
    await Promise.resolve();
    expect(controls.run("fg-skin-draw-Rectangle")).toBe(true);
    await Promise.resolve();
    await drag(target(-.8, 4.02), target(.8, 6.3));
  }
  await drag(target(0, 5.5), target(0, through ? 5.1 : 5.4));
  const saved = f.root;
  expect(f.recipe().format).toBe(32);
  expect(f.recipe().studio!.blocks[0].cuts).toMatchObject([{on: "-Z", depth: through ? -200 : -100}]);
  await f.undo();
  expect(f.root).toBe(start);
  expect(recipeText(f.recipe())).toBe(original);
  await f.redo();
  expect(f.root).toBe(saved);
  const resumed = await opening(new URL("?resume=1", location.href));
  expect(resumed.from).toBe("last");
  expect(await stateRoot(resumed.recipe)).toBe(saved);
  const bytes = await pack(new TextEncoder().encode(recipeText(resumed.recipe)));
  const read = checked(JSON.parse(new TextDecoder().decode(await unpack(bytes))));
  const { f: visitor } = await page(read, true);
  expect(visitor.root).toBe(saved);
  expect(visitor.blockout.clear(0, 4, -2.4, 1.75)).toBe(through);
  expect(visitor.blockout.clear(1, 4, -2.4, 1.75)).toBe(false);
}, 12000);
