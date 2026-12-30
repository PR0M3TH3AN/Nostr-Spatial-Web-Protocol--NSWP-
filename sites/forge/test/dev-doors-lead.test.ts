// Every door of the dev world that leads to a place of the tour, in a build with every stop: its address is one the Forge knows.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
vi.hoisted(() => { (globalThis as { __questTour?: boolean }).__questTour = true; });
import { tour, tourAt } from "../src/quest-tour.js";
import { testMapAt } from "../src/test-maps.js";
import { devDoors } from "../dev-doors.mjs";
import { RoomCosts } from "../src/room-costs-stop.js";

const doors = JSON.parse(readFileSync(join(__dirname, "../dev-doors.json"), "utf8")).doors as { id?: string; path?: string; stop?: string }[];
const at = (path: string) => { const { pathname, search } = new URL(path, "https://forge.bitblocks.network"); return tourAt({ pathname, search }); };

it("leads every door of the tour to its own place", () => {
  for (const { stop, path } of doors) {
    if (stop) expect(at("/?tour=" + stop), stop).toMatchObject({ id: stop });
    if (path?.startsWith("/?tour=")) expect(at(path), path).toBeTruthy();
  }
});

// A page the Forge doesn't know opens the editor instead: no way back beside the door, and on a phone a notice in front.
it("has no door to an address that would only open the editor", () => {
  const json = (file: string) => JSON.parse(readFileSync(join(__dirname, "..", file), "utf8"));
  const own = devDoors({ list: json("dev-doors.json"), sites: json("../sites.json"), stops: tour }).doors.filter((d) => d.to.path);
  expect(own.length).toBeGreaterThan(30);
  const place = (path: string) => { const { pathname, search } = new URL(path, "https://forge.bitblocks.network"); return { pathname, search }; };
  const known = (path: string) => !!at(path) || !!testMapAt(place(path)) || ["/?example=pump-dusk", "/empty-room/?tour=empty-room"].includes(path);
  expect(own.filter((d) => !known(d.to.path!)).map((d) => d.id)).toEqual([]);
  expect(known("/?example=cabin-cuts")).toBe(false);
});

it("leads to the real run of what the guard room costs, with its Start on the bar", () => {
  const { path } = doors.find((d) => d.id === "room-costs")!;
  expect(at(path!)).toMatchObject({ id: "guard" });
  const arrived = new RegExp(/rows\(\/(.+?)\/\.test\(search\)\)/.exec(readFileSync(join(__dirname, "../src/room-costs-stop.ts"), "utf8"))![1]!);
  expect([arrived.test(path!), arrived.test("/?tour=guard")]).toEqual([true, false]);
  const start = (yes: boolean) => RoomCosts.prototype.rows.call({ kit: {} } as never, yes).find((r) => r.id === "fg-costs-now");
  expect([start(true)?.hotbar, start(false)]).toEqual([true, undefined]);
});
