// A menu opened while a landscape comes in is still there once it stands. The one it was chosen in makes room.
import { beforeEach, expect, it, vi } from "vitest";
import { open } from "./worlds-page.js";
import { memory } from "./device-memory.js";
import { newRecipe, type Recipe } from "../src/voxel/recipe.js";

beforeEach(() => {
  vi.stubGlobal("localStorage", memory().store);
  vi.stubGlobal("sessionStorage", memory().store);
});

/** A page whose menu and list of worlds stand as `up` says, while a landscape is on its way. */
async function opening(menu: boolean, list = false) {
  const page = await open(newRecipe(1), true), up = { menu: false, list };
  const show = () => { up.menu = true; page.kit.controls.signal("menuOpen"); };
  Object.assign(page.kit, { editorCovered: () => up.menu, closeEditor() { up.menu = false; } });
  Object.assign(page.f, { worldsShown: () => up.list, closeWorlds() { up.list = false; } });
  expect(await page.until(() => page.label("fg-ferry"))).toBe(true);
  if (menu) show();
  let come!: () => void;
  const load = page.f.load, there = new Promise<void>((done) => { come = done; });
  let asked = false, stands = false;
  page.f.load = async (recipe: Recipe, prefix: string) => { asked = true; await there; await load(recipe, prefix); stands = true; };
  void page.press("fg-ferry");
  expect(await page.until(() => asked, 4000), page.line()).toBe(true);
  return { up, show, async land() { come(); await page.until(() => stands, 4000); await page.until(() => false, 200); return up; } };
}

it("closes the menu and the list it was chosen in", async () => {
  expect(await (await opening(true, true)).land()).toEqual({ menu: false, list: false });
}, 20000);
it("leaves a menu that was opened since", async () => {
  const it = await opening(false);
  it.show();
  expect(await it.land()).toEqual({ menu: true, list: false });
}, 20000);
it("leaves one that was put away and opened again", async () => {
  const it = await opening(true);
  it.up.menu = false;
  it.show();
  expect((await it.land()).menu).toBe(true);
}, 20000);
it("leaves the list of worlds that was opened since", async () => {
  const it = await opening(false);
  it.up.list = true;
  expect((await it.land()).list).toBe(true);
}, 20000);
