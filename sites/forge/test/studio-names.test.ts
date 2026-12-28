import { afterEach, expect, it, vi } from "vitest";
import { Draft, decodeDraft, lantern } from "../src/studio-model.js";
import { assetId } from "../src/studio-assets.js";
import { cleanName, fileName, keepName, nameOf, namesKey } from "../src/studio-names.js";

const browser = (full = false) => {
  const kept = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => { if (full) throw new DOMException("full", "QuotaExceededError"); kept.set(k, v); },
  });
  return kept;
};
afterEach(() => vi.unstubAllGlobals());

it("a name changes nothing of the model: its hash, and what an older Forge reads, stay the same", () => {
  const d = new Draft(), hash = assetId(d.model), raw = JSON.stringify(d.model);
  expect(d.name).toBe("");
  d.rename("Reading lamp");
  expect([assetId(d.model), JSON.stringify(d.model)]).toEqual([hash, raw]);
  expect(() => decodeDraft(raw)).not.toThrow();
  // An older Forge refuses a model that carries a field it doesn't know: why the name stands beside it.
  expect(() => decodeDraft(JSON.stringify({ ...d.model, name: "Reading lamp" }))).toThrow(/Invalid/);
});

it("the name goes along with a change of the thing, and another thing never takes it over", () => {
  const d = new Draft(), first = JSON.stringify(d.model);
  d.rename("Reading lamp");
  d.add("Box");
  expect(d.name).toBe("Reading lamp");
  const lamp = d.model;
  d.restore(first);
  expect([JSON.stringify(d.model), d.name]).toEqual([first, ""]);
  d.history();
  expect(d.model).toBe(lamp);
  expect(d.name).toBe("Reading lamp");
  d.history(true);
  expect(d.name).toBe("");
});

it("one undo takes a new name back, and the same name again is no step", () => {
  const d = new Draft();
  d.rename("Reading lamp");
  d.rename("Reading lamp");
  expect(d.past).toHaveLength(1);
  d.rename("Hat");
  d.history();
  expect(d.name).toBe("Reading lamp");
  d.history();
  expect(d.name).toBe("");
});

it("this browser remembers each thing's name, the last 64 of them", () => {
  const kept = browser(), hat = lantern(), lamp = lantern();
  hat.parts[0]!.width = 200;
  keepName(lamp, "Reading lamp");
  keepName(hat, "Hat");
  keepName(lamp, "Lamp");
  keepName(hat, "");
  expect([nameOf(lamp), nameOf(hat)]).toEqual(["Lamp", "Hat"]);
  for (let i = 1; i <= 63; i++) { const m = lantern(); m.parts[0]!.y = i; keepName(m, "Thing " + i); }
  expect(JSON.parse(kept.get(namesKey)!)).toHaveLength(64);
  expect([nameOf(lamp), nameOf(hat)]).toEqual(["Lamp", ""]);
});

it("a browser that keeps nothing, or holds something else there, breaks nothing", () => {
  browser(true);
  keepName(lantern(), "Lamp");
  expect(nameOf(lantern())).toBe("");
  for (const odd of ["{", "null", '{"a":1}', '[1,["x"],["y",5],null]']) {
    browser().set(namesKey, odd);
    expect(nameOf(lantern())).toBe("");
    keepName(lantern(), "Lamp");
    expect(nameOf(lantern())).toBe("Lamp");
  }
});

it("a name is one clean line, and a file is called after it", () => {
  expect(cleanName("  Reading\n lamp  ")).toBe("Reading lamp");
  expect(cleanName("x".repeat(99))).toHaveLength(60);
  expect(["Ada's lamp", "Лампа 2", "../../etc", "✨"].map(fileName)).toEqual(["ada-s-lamp.glb", "лампа-2.glb", "etc.glb", "studio-model.glb"]);
});
