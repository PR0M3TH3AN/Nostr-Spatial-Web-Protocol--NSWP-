import { readFileSync } from "node:fs";
import { beforeAll, expect, it, vi } from "vitest";
import type { LevelLight } from "../place-levels.js";

// The Forge's standard (docs/forge-standard.md): every world of ours that has a room has its finished light, made of the walls, lamps and
// furniture it has now. Red? Then one of them changed or a new one came: node --import tsx sites/forge/bake-place.ts --missing
let ours: string[], lights: LevelLight[];
beforeAll(async () => {
  vi.stubGlobal("__questTour", true);
  vi.stubGlobal("location", { pathname: "/", search: "?tour=guard", origin: "https://forge.invalid", href: "https://forge.invalid/?tour=guard" });
  const { placeLevels, lightOf } = await import("../place-levels.js");
  ours = await placeLevels();
  lights = [];
  for (const id of ours) lights.push(await lightOf(id));
}, 240000);

it("knows every world of the tour that Dev Worlds has a door to", () => {
  const doors = (JSON.parse(readFileSync(new URL("../dev-doors.json", import.meta.url), "utf8")) as { doors: { path?: string }[] }).doors;
  const asked = doors.flatMap((d) => /^\/\?tour=([\w-]+)/.exec(d.path ?? "")?.[1] ?? []).filter((id) => id !== "return");
  expect(ours.length).toBeGreaterThan(30);
  for (const id of asked) expect(ours).toContain(id);
});

it("has the finished light of every room of ours, made of what stands there now", async () => {
  const { withoutLight } = await import("../place-levels.js");
  expect(lights.filter((l) => l.wrong && !withoutLight[l.id]).map((l) => l.wrong)).toEqual([]);
  // Nobody is excused who has it, needs none, or has no reason that counts.
  for (const [id, why] of Object.entries(withoutLight)) {
    expect(why, id).toMatch(/^(being made|the graphics chip: .+)$/);
    expect(lights.find((l) => l.id === id)?.wrong, id + " needs no excuse").toBeTruthy();
  }
});

it("goes red when a lamp is moved, for its own room and those its light gets into", async () => {
  const { lightOf } = await import("../place-levels.js");
  // The lamp in the lower floor: one stairway leads up from there.
  const moved = await lightOf("guard", (r) => { r.studio!.lights[0]!.x += 300; });
  expect(moved.wrong).toContain("made for other walls, lamps or furniture");
  expect(moved.stale).toEqual([4, 13]);
  // A hand's breadth of wall, at the far end.
  const room = await lightOf("guard", (r) => { r.studio!.blocks.filter((b) => b.type === "room")[12]!.h += 100; });
  expect(room.stale).toContain(12);
  expect(room.stale).not.toContain(1);
}, 60000);
