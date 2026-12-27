import { afterEach, expect, it, vi } from "vitest";
import { buildArrivalUrl } from "@nswp/core";
import type { UiAction } from "nswp-sdk/ui";
import { memory } from "./device-memory.js";
import { open } from "./worlds-page.js";
import { newRecipe, normalize } from "../src/voxel/recipe.js";
import { arrive } from "../src/carried-test.js";
import { testMapAt } from "../src/test-maps.js";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("keeps the guest drawing before leaving Worlds for a Quest test and resumes it after Back to Forge", async () => {
  vi.stubGlobal("localStorage", memory().store);
  vi.stubGlobal("sessionStorage", memory().store);
  const page = await open(newRecipe(1), true, false, "?seed=1");
  page.f.inXR = true;
  expect(await page.until(() => page.label("fg-worlds-more"))).toBe(true);
  await page.press("fg-worlds-more");
  const entry = "fg-test-palmbay640";
  expect(page.label(entry)).toContain("Palm Bay");

  // Use the device and library of this page (open resets the module cache).
  const { device } = await import("../src/device.js");
  const { writeDrawing } = await import("../src/day-names.js");
  const { Library } = await import("../src/library.js");
  const library = new Library(device, null);
  const draft = normalize({ ...newRecipe(1), edits: [{ op: "dig", id: 1, radiusMm: 800, pointsMm: [[1000, 0, 0]] }] });
  await page.draw(draft);
  const root = page.root();
  await writeDrawing(device, page.f.prefix, root, JSON.stringify(draft), Date.now());
  expect(library.list()).toHaveLength(0);

  const { origin } = location;
  const visits: string[] = [];
  const assign = (url: string) => visits.push(url);
  Object.assign(location, { assign });
  page.f.stream = { editing: true, draftKey: () => "pending:", overlay: [1] };
  await page.press(entry);
  expect(await page.until(() => page.label("fg-test-why").includes("last stroke"))).toBe(true);
  expect(visits).toEqual([]);
  expect(arrive()).toBeUndefined();
  expect(device.getItem("forge:last")).toBe(root);

  // A failed library write must not consume the drawing or queue an automatic test.
  page.f.stream = undefined;
  vi.spyOn(device, "write").mockRejectedValueOnce(Error("Device full"));
  await page.press(entry);
  expect(await page.until(() => page.label("fg-test-why").includes("Device full"))).toBe(true);
  expect(visits).toEqual([]);
  expect(arrive()).toBeUndefined();
  expect(device.getItem("forge:last")).toBe(root);

  await page.press(entry);
  expect(await page.until(() => visits.length > 0), page.warned.join()).toBe(true);
  expect(visits).toEqual([buildArrivalUrl(origin + "/?example=palmbay640", { immersive: true })]);
  expect(library.list().map(row => row.root)).toEqual([root]);
  expect(arrive()).toEqual({ test: "nature" });
  expect(arrive()).toBeUndefined();

  // Register the real test map's return action without running a benchmark.
  const map = new URL(visits[0]!);
  vi.stubGlobal("location", Object.assign(map, { assign }));
  const { installBenchmark } = await import("../src/benchmark.js");
  const actions: UiAction[] = [];
  const controls = { add: (...rows: UiAction[]) => actions.push(...rows) };
  installBenchmark({ controls } as never, { inXR: true, performanceSample: { test: testMapAt(map) } } as never, () => false, () => {});
  const back = actions.find(row => row.id === "forge-route-back")!;
  expect(back.hidden?.()).toBe(false);
  await back.act();
  expect(visits.slice(1)).toEqual([buildArrivalUrl(origin + "/", { immersive: true })]);
  expect(arrive()).toBeUndefined();

  const { opening } = await import("../src/opening.js");
  const home = await opening(new URL(visits[1]!));
  expect(home.from).toBe("new");
  const returned = await open(home.recipe, true, true);
  returned.f.inXR = true;
  expect(await returned.until(() => returned.label("fg-draft"))).toBe(true);
  await returned.press("fg-draft");
  expect(returned.root()).toBe(root);
  expect(returned.f.recipe()).toEqual(draft);
}, 30_000);
