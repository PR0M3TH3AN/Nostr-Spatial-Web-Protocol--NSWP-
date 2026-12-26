import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { account, open, pubkey, signer } from "./worlds-page.js";
import { memory } from "./device-memory.js";
import { largeStore } from "./device-large.js";
import { newRecipe, normalize, stateRoot } from "../src/voxel/recipe.js";
import { localPrefix, readList } from "../src/library.js";

const prefix = localPrefix(pubkey);
const strokes = (n: number) => normalize({ ...newRecipe(5), edits: Array.from({ length: n }, (_, i) =>
  ({ id: i + 1, op: "dig" as const, pointsMm: [[(i + 1) * 1000, 0, 0]], radiusMm: 1500 })) });

beforeEach(() => {
  account.reset();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  signer.state = "locked";
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function visit(full = false) {
  const small = memory(new Map(), full ? 0 : Infinity), large = largeStore();
  large.refuse = () => full;
  vi.stubGlobal("localStorage", small.store);
  vi.stubGlobal("indexedDB", large.indexedDB);
  vi.stubGlobal("IDBKeyRange", large.IDBKeyRange);
  const page = await open(newRecipe(1));
  expect(await page.until(() => /(?:versions?|Nothing) in your account/.test(page.line()))).toBe(true);
  await page.draw(strokes(1));
  if (full) page.f.unkept = page.f.unwritten = true;
  return { page, small, large };
}

test("leaving still asks while a save has no durable copy", async () => {
  const { page, small, large } = await visit(true);
  account.refuse = () => true;
  await page.press("fg-save");
  expect(await page.until(() => page.warned.length)).toBe(true);
  expect(account.db.size).toBe(0);
  expect(small.raw.has(prefix + page.root())).toBe(false);
  expect(large.raw.has(prefix + page.root())).toBe(false);
  expect(page.f.keeping.said().warn).toBe(true);
  expect(page.f.leavingCosts()).toBe(true);
}, 15_000);

test("the save line follows what a second device can open", async () => {
  const { page } = await visit();
  const original = signer.save;
  signer.save = async (name, data) => {
    if (name === "forge-library-v1") {
      for (const [address, e] of account.db) {
        if ((await signer.open(e))?.slot.startsWith("fg-v-")) account.db.delete(address);
      }
    }
    return original(name, data);
  };
  await page.press("fg-save");
  expect(await page.until(() => page.said.some(s => s.startsWith("Saved")) || page.warned.length || /Still sending/.test(page.line()))).toBe(true);
  const { Cloud } = await import("../src/cloud.js");
  const next = new Cloud({ ...signer, state: "unlocked" });
  const row = (await next.index())[0];
  const readable = row && await next.exact(row.event!).catch(() => null);
  if (!readable) {
    expect.soft(page.said.some(s => s.startsWith("Saved to your account"))).toBe(false);
    expect(page.f.keeping.said().line).not.toBe("In your account");
  }
}, 20_000);

test("a new visit distinguishes a cached drawing from a current account copy", async () => {
  const { page } = await visit();
  await page.press("fg-as", "Island");
  expect(await page.until(() => page.said.some(s => s.startsWith("Saved to your account")))).toBe(true);
  expect(account.db.size).toBeGreaterThan(0);
  const root = page.root();
  account.db.clear();
  const next = await open(newRecipe(1));
  expect(await next.until(() => /^Nothing in your account yet/.test(next.line()))).toBe(true);
  await next.openWorld("Island");
  expect(next.root()).toBe(root);
  expect(account.db.size).toBe(0);
  expect(next.f.keeping.said().line).not.toBe("In your account");
}, 15_000);
