// A list's worlds as a reader shows them (list.ts, `listedWorlds`): in the curator's order, and a world found only
// through doors only where the list is by its own key (protocol/01-worlds.md, "Found only through doors").
import { describe, expect, it } from "vitest";
import { buildListEvent, buildWorldEvent, finalizeEvent, listedWorlds, parseListEvent, parseWorldEvent, type World, type WorldInput } from "../src/index.js";
import { TEST_KEY_1, TEST_KEY_2, T0 } from "./helpers.js";

const world = (d: string, doors: boolean): World => {
  const input: WorldInput = { d, title: d, url: `https://${d}.example/`, createdAt: T0, ...(doors ? { discovery: "doors" } : {}) };
  const r = parseWorldEvent(finalizeEvent(buildWorldEvent(input), TEST_KEY_1));
  if (!r.ok) throw new Error("not read");
  return r.value;
};
const list = (key: Uint8Array, worlds: World[]) => {
  const r = parseListEvent(finalizeEvent(buildListEvent({ d: "chapters", title: "Chapters", worlds: worlds.map((w) => w.coordinate!), createdAt: T0 }), key));
  if (!r.ok) throw new Error("not read");
  return r.value;
};

describe("a list's worlds, and worlds found only through doors", () => {
  const one = world("one", false);
  const two = world("two", true);
  const three = world("three", true);

  it("are all shown on a list by their own key, in its order", () => {
    expect(listedWorlds(list(TEST_KEY_1, [three, one, two]), [one, two, three]).map((w) => w.d)).toEqual(["three", "one", "two"]);
  });

  it("are left out of a list by another key", () => {
    expect(listedWorlds(list(TEST_KEY_2, [three, one, two]), [one, two, three]).map((w) => w.d)).toEqual(["one"]);
  });

  it("shows only what was read", () => {
    expect(listedWorlds(list(TEST_KEY_1, [one, two]), [two]).map((w) => w.d)).toEqual(["two"]);
  });
});
