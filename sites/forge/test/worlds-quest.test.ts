import { afterEach, expect, it, vi } from "vitest";
import { buildArrivalUrl } from "@nswp/core";
import type { UiAction } from "nswp-sdk/ui";
import { memory } from "./device-memory.js";
import { account, open, pubkey, signer } from "./worlds-page.js";
import { newRecipe, normalize, stateRoot } from "../src/voxel/recipe.js";
import { arrive } from "../src/carried-test.js";
import { testMapAt } from "../src/test-maps.js";

afterEach(() => {
  signer.state = "locked";
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("keeps the guest drawing before leaving Worlds for a Quest test and resumes it after Back to Forge", async () => {
  vi.stubGlobal("localStorage", memory().store);
  vi.stubGlobal("sessionStorage", memory().store);
  const page = await open(newRecipe(1), true, false, "?seed=1&tests=all");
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

it.each(["departure", "return"])("cancels Quest %s if sign-in changes the owner during draft storage", async (leg) => {
  account.reset();
  const local = memory();
  vi.stubGlobal("localStorage", local.store);
  vi.stubGlobal("sessionStorage", memory().store);
  const draft = normalize({ ...newRecipe(9), edits: [{ op: "add", id: 1, radiusMm: 500, pointsMm: [[0, 4000, 0]] }] });
  const root = await stateRoot(draft);
  // On return, startup recovers the drawing into the guest library before Resume.
  local.store.setItem("forge:last", root);
  local.store.setItem("forge:" + root, JSON.stringify(draft));
  const page = await open(leg === "departure" ? draft : newRecipe(1), true, leg === "return", "?tests=all");
  page.f.inXR = true;
  expect(await page.until(() => page.label("fg-worlds-more"))).toBe(true);
  const { device } = await import("../src/device.js");
  const { Library } = await import("../src/library.js");
  const guest = new Library(device, null), signedIn = new Library(device, pubkey);
  const assign = vi.fn(), load = vi.spyOn(page.f, "load");
  Object.assign(location, { assign });

  // Deliver the sign-in at the storage boundary, before Worlds can act on the result.
  if (leg === "departure") {
    expect(guest.list()).toEqual([]);
    await page.draw(draft);
    page.f.canUndo = true;
    await page.press("fg-worlds-more");
    expect(page.label("fg-test-palmbay640")).toContain("Palm Bay");
    const write = device.write.bind(device);
    vi.spyOn(device, "write").mockImplementationOnce(async (prefix, entries) => {
      await write(prefix, entries);
      page.signIn();
    });
    await page.press("fg-test-palmbay640");
    expect(await page.until(() => page.label("fg-test-why").includes("Account changed"))).toBe(true);
    expect(page.root()).toBe(root);
  } else {
    const home = page.root(), body = device.body.bind(device);
    expect(guest.list().map(row => row.root)).toEqual([root]);
    expect(page.label("fg-draft")).toContain("Resume");
    const read = vi.spyOn(device, "body").mockImplementation(async key => {
      const drawing = await body(key);
      if (key === guest.prefix + root) {
        read.mockRestore();
        page.signIn();
      }
      return drawing;
    });
    await page.press("fg-draft");
    expect(page.root()).toBe(home);
  }

  expect(await page.until(() => page.line().includes("Nothing in your account"))).toBe(true);
  expect(page.warned).toContainEqual(expect.stringContaining("Account changed"));
  expect(assign).not.toHaveBeenCalled();
  expect(load).not.toHaveBeenCalled();
  expect(arrive()).toBeUndefined();
  expect(guest.list().map(row => row.root)).toEqual([root]);
  expect(device.getItem(guest.prefix + "last")).toBe(root);
  expect(JSON.parse((await device.body(guest.prefix + root))!)).toEqual(draft);
  expect(signedIn.list()).toEqual([]);
  expect(device.getItem(signedIn.prefix + "last")).toBeNull();
  expect(account.asks).toEqual([]);
}, 30_000);
