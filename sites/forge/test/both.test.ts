import { expect, test } from "vitest";
import { cameApart, fromName, otherWords, readPairs, deviceWords, sideWords } from "../src/both.js";
import type { Entry } from "../src/library.js";

const at = new Date(2026, 11, 25, 20, 58).getTime(), id = (c: string) => c.repeat(64);
const row = (root: string, parent: string | null, world = "w") => ({ world, root: id(root), parent: parent && id(parent) }) as Entry;

test("a name of its own has its day, and a long one gives way before the day does", () => {
  expect(fromName("Harbor", at, "en-GB")).toBe("Harbor from 25 December, 20:58");
  expect(fromName("Friday afternoon", at, "en-GB")).toBe("Friday afternoon from 25 Dec, 20:58");
  const long = fromName("The long way round the old lighthouse", at, "en-GB");
  expect(long).toMatch(/^The long way.*… from 25 Dec, 20:58$/);
  expect(Array.from(long).length).toBeLessThanOrEqual(36);
  expect(fromName("Harbor", at, "en-US")).toMatch(/^Harbor from 25 December, 8:58.PM$/);
});

test("which device, and when; the day once it isn't today", () => {
  expect(sideWords("here", at, at + 1000, "en-GB")).toBe("saved on this device, 20:58");
  const day = 86_400_000;
  expect([deviceWords("here", at, at + 1000, "en-GB"), deviceWords("there", at, at + day, "en-GB"), deviceWords("there", at, at + 2 * day, "en-GB")]).toEqual(["This device, today 20:58", "Your other device, yesterday 20:58", "Your other device, 20:58 on 25 December"]);
  expect(sideWords("there", at, at + 86_400_000, "en-GB")).toBe("saved on another device, 20:58 on 25 December");
  expect(otherWords("there", at, false, "en-GB")).toBe("The other one · another device, 25 December, 20:58");
});

test("two versions came apart only where both have something of their own", () => {
  const all = [row("d", "b"), row("c", "a"), row("b", "a"), row("a", null), row("f", "e"), row("a", "f", "other")];
  const of = (c: string) => all.find((r) => r.root === id(c))!;
  expect(cameApart(all, of("d"), id("a"), true)).toBe(false); // made from it: newer, no more
  expect(cameApart(all, of("d"), id("a"), false)).toBe(true); // and drawn on since
  expect(cameApart(all, of("d"), id("c"), true)).toBe(true); // both from a
  expect(cameApart(all, of("f"), id("c"), true)).toBe(false); // nothing shared is known
  expect(cameApart([row("a", "a"), row("b", "b")], row("b", "b"), id("a"), true)).toBe(false); // a copy names itself
});

test("a damaged note is no note", () => {
  const good = { world: "w", there: id("a"), on: "here" };
  expect(readPairs(JSON.stringify([good, { ...good, there: "x" }, { ...good, on: "up" }, { ...good, chose: "both" }, null, 3]))).toEqual([good]);
  for (const text of [null, "", "{", "{}", "7"]) expect(readPairs(text)).toEqual([]);
});
