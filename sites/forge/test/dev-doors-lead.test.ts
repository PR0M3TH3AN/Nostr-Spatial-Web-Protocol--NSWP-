// Every door of the dev world that leads to a place of the tour, in a build with every stop: its address is one the Forge knows.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
vi.hoisted(() => { (globalThis as { __questTour?: boolean }).__questTour = true; });
import { tourAt } from "../src/quest-tour.js";
import { RoomCosts } from "../src/room-costs-stop.js";

const doors = JSON.parse(readFileSync(join(__dirname, "../dev-doors.json"), "utf8")).doors as { id?: string; path?: string; stop?: string }[];
const at = (path: string) => { const { pathname, search } = new URL(path, "https://forge.bitblocks.network"); return tourAt({ pathname, search }); };

it("leads every door of the tour to its own place", () => {
  for (const { stop, path } of doors) {
    if (stop) expect(at("/?tour=" + stop), stop).toMatchObject({ id: stop });
    if (path?.startsWith("/?tour=")) expect(at(path), path).toBeTruthy();
  }
});

it("leads to the real run of what the guard room costs, with its Start on the bar", () => {
  const { path } = doors.find((d) => d.id === "room-costs")!;
  expect(at(path!)).toMatchObject({ id: "guard" });
  const arrived = new RegExp(/rows\(\/(.+?)\/\.test\(search\)\)/.exec(readFileSync(join(__dirname, "../src/room-costs-stop.ts"), "utf8"))![1]!);
  expect([arrived.test(path!), arrived.test("/?tour=guard")]).toEqual([true, false]);
  const start = (yes: boolean) => RoomCosts.prototype.rows.call({ kit: {} } as never, yes).find((r) => r.id === "fg-costs-now");
  expect([start(true)?.hotbar, start(false)]).toEqual([true, undefined]);
});
