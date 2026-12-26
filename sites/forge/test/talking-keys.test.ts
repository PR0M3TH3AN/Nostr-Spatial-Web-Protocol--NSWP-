// The keys at a computer while somebody is being talked with: the conversation says "then F to say it", so F is its key,
// also beside an air station or a switch that F uses at any other time (found by trials/forge-hud.mjs, 25 December).
import { expect, it } from "vitest";
import { Displays } from "../src/displays.js";
import type { ActionBinding, Inputs } from "../src/input-map.js";

function beside(inputs: Inputs = {}, action?: ActionBinding) {
  const used: (string | undefined)[] = [];
  let open = false;
  const d = Object.create(Displays.prototype) as Displays;
  Object.defineProperties(d, {
    inputs: { value: { desktop: "E / F", ...inputs } },
    focus: { value: {} },
    playing: { value: true },
    binding: { value: () => action },
    use: { value: (_: unknown, key?: string) => used.push(key) },
    talking: { value: () => open },
  });
  return {
    d, used,
    talk: (on: boolean) => void (open = on),
    names: () => (d as unknown as { keysFor(a?: ActionBinding): string }).keysFor(action),
  };
}

it("leaves F to an open conversation and takes it back afterwards", () => {
  const it = beside();
  expect(it.d.activate("KeyF")).toBe(true);
  it.talk(true);
  expect(it.d.activate("KeyF")).toBe(false);
  expect(it.d.activate("KeyE")).toBe(true);
  it.talk(false);
  expect(it.d.activate("KeyF")).toBe(true);
  expect(it.used).toEqual(["KeyF", "KeyE", "KeyF"]);
});

it("leaves F to it where a world gave F to an action of its own", () => {
  const it = beside({}, { name: "Valve", desktop: "F", vr: "B" });
  it.talk(true);
  expect(it.d.activate("KeyF")).toBe(false);
  expect(it.used).toEqual([]);
});

it("names only the keys that work", () => {
  const both = beside(), only = beside({ desktop: "F" });
  expect(both.names()).toBe("E / F");
  both.talk(true);
  only.talk(true);
  expect(both.names()).toBe("E");
  expect(only.names()).toBe("");
});
