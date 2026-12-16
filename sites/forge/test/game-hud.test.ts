import { it, expect } from "vitest";
import { gamePiece, decodeGameLayout, gauge } from "nswp-sdk/ui";
import { Expedition, woodlandDive, woodlandLayout } from "../src/dive.js";
import { checked } from "../src/library.js";
import { applyEdit, difference } from "../src/collaboration.js";
import { stateRoot } from "../src/voxel/recipe.js";
import { woodland } from "../woodland.mjs";

it("leaves the original recipe alone and round trips the sample and an undo", async () => {
  const base = checked(woodland()),
    example = structuredClone(base);
  expect(base.studio?.game).toBeUndefined();
  woodlandDive(example.studio!);
  const play = checked(example);
  expect(play.studio?.game).toEqual(woodlandLayout());
  const updated = applyEdit(base, difference(base.studio!, play.studio!));
  expect(await stateRoot(updated)).toEqual(await stateRoot(play));
  expect(await stateRoot(applyEdit(updated, difference(play.studio!, base.studio!)))).toEqual(await stateRoot(base));
  expect(JSON.stringify(play)).not.toContain('"revision"');
});
it("fails closed on untrusted layouts, duplicate roles, extra state and malformed rows", () => {
  const layout = woodlandLayout();
  for (const change of [
    { schema: "game-layout/2" },
    { pieces: Array(9).fill(gamePiece("craft")) },
    { pieces: [gamePiece("other"), gamePiece("other")] },
    { privateRole: "a" },
  ])
    expect(() => decodeGameLayout({ ...layout, ...change })).toThrow();
  for (const change of [
    { label: "<b>" },
    { low: NaN },
    { style: "url(x)" },
    { segments: 1 },
    { channel: 17 },
    { value: "self.inventory" },
    { current: 100 },
  ]) {
    expect(() => decodeGameLayout({ ...layout, pieces: [{ ...gamePiece("other"), ...change }] })).toThrow();
  }
  for (const rows of [
    [{ action: "publish", label: "Try" }],
    [{ action: "signal", channel: 0, label: "A" }],
    Array(9).fill({ action: "map", label: "A" }),
  ])
    expect(() => decodeGameLayout({ ...layout, pieces: [{ ...gamePiece("menu"), rows }] })).toThrow();
});
it("omits readings that are missing, out of range or hidden from this viewer", () => {
  const p = gamePiece("other"),
    v = { signal: () => false, diving: false, read: () => ({ current: 20, maximum: 100 }) };
  expect(gauge(p, v)).toBeUndefined();
  v.diving = true;
  expect(gauge(p, v)).toEqual({ percent: 20, low: true, text: "20%" });
  for (const current of [NaN, Infinity, -1, 101])
    expect(gauge(p, { ...v, read: () => ({ current, maximum: 100 }) })).toBeUndefined();
  expect(gauge(p, { ...v, read: () => undefined })).toBeUndefined();
  expect(gauge(p, { ...v, read: () => ({ current: 0, maximum: 0 }) })).toBeUndefined();
  expect(gauge({ ...p, show: "signal" }, v)).toBeUndefined();
});
it("checks station and revision, retries once and isolates the next actor", () => {
  const a = new Expedition(),
    agent = new Expedition();
  let serial = 0;
  const request = (at?: string, revision = a.revision) =>
    a.request({ id: String(++serial), recipe: "air-refill", station: "dock", revision }, at);
  expect(request("dock").ok).toBe(false);
  a.advance(35, true, true);
  expect(a.air).toBeLessThan(25);
  expect(request("dock").ok).toBe(false);
  a.advance(1, false, false);
  expect(request("other").ok).toBe(false);
  expect(request().ok).toBe(false);
  const r = request("dock");
  expect(r.ok).toBe(true);
  serial--;
  expect(request("dock", 0)).toBe(r);
  expect(a.filters).toBe(2);
  expect(a.air).toBe(100);
  expect(agent.filters).toBe(3);
  expect(agent.air).toBe(100);
  for (let i = 0; i < 3; i++) {
    a.advance(1, true, false);
    a.advance(1, false, false);
    expect(request("dock", 0).ok).toBe(false);
    expect(request("dock").ok).toBe(i < 2);
  }
  expect(a.filters).toBe(0);
});

it("routes a named menu action through the Director without changing other channels", async () => {
  const { Circuits } = await import("../src/circuits.js");
  const signals = new Circuits();
  signals.toggleFromMenu(2);
  expect(signals.active(2)).toBe(true);
  expect(signals.active(1)).toBe(false);
  expect(() => signals.toggleFromMenu(0)).toThrow();
  signals.toggleFromMenu(2);
  expect(signals.active(2)).toBe(false);
});
