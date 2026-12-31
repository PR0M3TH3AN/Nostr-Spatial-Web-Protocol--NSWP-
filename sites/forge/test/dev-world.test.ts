// The dev world's list: a door for everything we made, each once, each with words. And how five halls share one's limits.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { decodeNaddr } from "@nswp/core";
import { HALL_DOORS_MOST } from "nswp-sdk/three";
import { devDoors } from "../dev-doors.mjs";
import { atDoor, ENTRY, fromHall, HALLS, hallAt, inHall, onEntrance, onHallFloor, shares, signLevel, viewFor, FIRST, FULL, LOWER, SIDE, SPACING } from "../src/dev-plan.js";
import { doorRows, found, kitDoor } from "../src/dev-list.js";
import { devMenu } from "../src/dev-menu.js";
import { devDoorLeft, noteDevDoor, openOwnPage } from "../src/dev-way.js";
import { signWords } from "../src/dev-halls.js";
import { newRooms } from "../src/opening.js";
import { memory } from "./device-memory.js";

vi.hoisted(() => { (globalThis as { __questTour?: boolean }).__questTour = true; });
const { tour, tourAt } = await import("../src/quest-tour.js");
const json = (file: string) => JSON.parse(readFileSync(join(__dirname, "..", file), "utf8"));
const list = json("dev-doors.json"), sites = json("../sites.json"), pictures = json("dev-pictures.json");
const made = () => devDoors({ list, sites, stops: tour, pictures });
afterEach(() => vi.unstubAllGlobals());

it("has a door for every tour stop and every world of ours, each with a name, a hall and one line", () => {
  const { halls, doors } = made();
  expect(halls).toHaveLength(HALLS);
  expect(new Set(halls.map((h: { color: string }) => h.color)).size).toBe(HALLS);
  const count = (id: string) => doors.filter((d) => d.hall === id).length;
  expect(["worlds", "rooms", "lands", "tests"].map(count)).toEqual([14, 18, 14, 12]);
  // A hall may hold more doors than a headset stands at once (16): the nearest are lit, and the rest light up as one walks.
  expect(count("works")).toBe(24);
  for (const stop of tour) {
    const door = doors.find((d) => d.id === stop.id)!;
    expect(tourAt(new URL(door.to.path!, "https://forge.bitblocks.network"))).toBe(stop);
  }
  for (const d of doors) {
    expect(d.name && d.line && halls.some((h: { id: string }) => h.id === d.hall), d.id).toBeTruthy();
    // Signs are for people: no addresses, no build words, American spelling.
    expect(d.name + " " + d.line).not.toMatch(/https?:|\.network|\.app|localhost|--|coming soon|colour|harbour|centre|grey/i);
  }
  // Two tests may walk one map.
  const where = doors.map((d) => (d.to.path ?? d.to.url) + (d.test ?? ""));
  expect(new Set(where).size).toBe(doors.length);
});

it("keeps the tests in the order they are used in, and says what leaves our worlds", () => {
  const { doors } = made(), tests = doors.filter((d) => d.hall === "tests");
  expect(tests.map((d) => d.id)).toEqual(["camp", "woodland-dive", "room-costs", "speed-bellwater", "speed-palmbay", "costs", "empty-room", "crowded-1", "meter-check", "aframe-hello", "immersive-web-vr", "roller-coaster"]);
  expect(tests.find((d) => d.id === "room-costs")!.to.path).toBe("/?tour=guard&costs=1");
  expect(tests.filter((d) => d.test).map((d) => [d.id, d.test])).toEqual([["speed-bellwater", "speed"], ["speed-palmbay", "nature"], ["costs", "costs"]]);
  for (const d of tests.slice(-3)) expect(d.line, d.id).toMatch(/^Another maker's page.* It leaves our worlds$/);
});

it("has a door for each thing in the works on the preview site, with a picture: landscapes and weather, rooms and models, tools and games", () => {
  const works = made().doors.filter((d) => d.hall === "works"), next = works.filter((d) => d.id.startsWith("next-"));
  expect(next.map((d) => d.id.slice(5))).toEqual(["valley", "field", "winter-woods", "water", "bay", "streams", "rock", "ravine", "clouds", "stars", "rain", "rain-light",
    "overpass", "cracks", "truck", "cast", "lamps", "fire", "build", "particles", "rule"]);
  // One site for all, each stop by its own address. My Worlds' own row leads to the first of them.
  expect(next[0]!.to.url).toBe(newRooms);
  for (const d of next) {
    expect(d.to, d.id).toEqual({ url: new URL("/?tour=" + d.id, newRooms).href });
    expect(d.picture && d.soft, d.id).toBeTruthy();
  }
  expect(works.slice(next.length).map((d) => d.id)).toEqual(["try-rifle", "try-acting", "pump-together"]);
  // In a folder of its own there, with the guard room's picture.
  expect(works.find((d) => d.id === "try-rifle")).toMatchObject({ to: { url: new URL("/rifle/", newRooms).href }, picture: expect.any(String), soft: expect.any(String) });
  expect(works.find((d) => d.id === "try-acting")).toMatchObject({ to: { url: new URL("/acting/", newRooms).href }, picture: expect.any(String), soft: expect.any(String) });
});

it("shows the same doors in My Worlds as in the dev world's own Travel list", () => {
  const { halls, doors } = made();
  vi.stubGlobal("__devWorld", { halls, doors });
  vi.stubGlobal("localStorage", memory().store);
  const kit = { controls: { add() {}, say() {} } } as never, seen = (rows: { id: string; label: unknown; detail?: unknown; hidden?: () => boolean }[]) => rows
    .filter((r) => /^dev-(find|hall-|door-)/.test(r.id) && !r.hidden?.()).map((r) => [r.id, typeof r.label === "function" ? r.label() : r.label, r.detail]);
  const went: string[] = [];
  const travel = doorRows(halls, doors, (d) => went.push(d.id), () => {}), menu = devMenu(kit, { hidden: () => false, go: (d) => went.push(d.id), halls() {}, back() {} });
  expect(menu.slice(0, 2).map((r) => r.label)).toEqual(["Walk through the halls", "Back to My Worlds"]);
  expect(seen(menu as never)).toEqual(seen(travel as never));
  expect(seen(menu as never)).toHaveLength(doors.length + halls.length + 1);
  for (const rows of [travel, menu]) rows.find((r) => r.id === "dev-find")!.act("falls");
  expect(seen(menu as never)).toEqual(seen(travel as never));
  for (const d of doors) for (const rows of [travel, menu]) rows.find((r) => r.id === "dev-door-" + d.id)!.act();
  expect(went).toEqual(doors.flatMap((d) => [d.id, d.id]));
  // What a test sends and its switch stand over the tests' doors, and the results that wait at their foot.
  const ids = menu.map((r) => r.id), at = (id: string) => ids.indexOf(id);
  expect(at("dev-test-goes")).toBe(at("dev-hall-tests") + 1);
  expect(at("dev-test-share")).toBe(at("dev-test-goes") + 1);
  expect(at("dev-door-camp")).toBe(at("dev-test-share") + 1);
  expect(at("dev-test-out-send")).toBeGreaterThan(at("dev-door-roller-coaster"));
  expect(at("dev-test-out-forget")).toBeLessThan(at("dev-hall-works"));
  vi.stubGlobal("location", new URL("https://forge.bitblocks.network/"));
  expect(kitDoor(doors.find((d) => d.id === "ravine")! as never).destination).toEqual({ url: "https://forge.bitblocks.network/?tour=ravine" });
});

it("says so when a stop has no hall, two doors lead to one place, or words are missing", () => {
  const stop = { id: "new-thing", name: "New thing", group: "Rooms", detail: "Something to see" };
  const one = (more: object) => () => devDoors({ list, sites, stops: [...tour, { ...stop, ...more }] });
  expect(one({})().doors.find((d) => d.id === "new-thing")).toMatchObject({ hall: "rooms", to: { path: "/?tour=new-thing" } });
  expect(one({ group: "Caves" })).toThrow("no hall");
  expect(one({ detail: " " })).toThrow("line");
  expect(one({ name: "" })).toThrow("name");
  expect(one({ id: "ferry" })).toThrow("two doors");
  const twice = { ...list, doors: [...list.doors, { id: "again", hall: "works", url: "https://www.combatrig.net", name: "Again", line: "The same place" }] };
  expect(() => devDoors({ list: twice, sites, stops: tour })).toThrow("two doors to");
  expect(() => devDoors({ list: { ...list, doors: [...list.doors, { stop: "nowhere" }] }, sites, stops: tour })).toThrow("nowhere");
  expect(() => devDoors({ list: { ...list, doors: list.doors.filter((d: { id: string }) => d.id !== "grove") }, sites, stops: tour })).toThrow("grove");
});

it("goes to our listed worlds by their own listing and to the rest by address alone", () => {
  const { doors } = made(), to = (id: string) => doors.find((d) => d.id === id)!.to;
  expect(decodeNaddr(to("arcade").naddr!)).toMatchObject({ pubkey: sites.publisher, identifier: "arcade" });
  expect(to("arcade").url).toBe(sites.worlds.arcade.url);
  for (const id of ["playground", "combatrig", "meter-check", "next-valley", "cyberspace"]) expect(Object.keys(to(id)), id).toEqual(["url"]);
});

it("finds a door by any words of its sign or hall", () => {
  const { halls, doors } = made(), ids = (typed: string) => found(halls, doors, typed).map((d) => d.id);
  expect(ids("")).toHaveLength(doors.length);
  expect(ids("palm")).toEqual(["palmbay640-2", "speed-palmbay", "next-bay"]);
  expect(ids("PIPS camp")).toEqual(["camp"]);
  expect(ids("rooms guard")).toContain("guard");
  expect(found(halls, doors, "rooms X10").filter(d=>d.id==="guard")).toMatchObject([
    {name:"X10",to:{path:"/?tour=guard"}}
  ]);
  expect(ids("nothing like it")).toEqual([]);
});

it("never stands more doors than one hall may, and fills the one somebody is in", () => {
  const counts = [14, 18, 14, 12, 22];
  for (const most of Object.values(HALL_DOORS_MOST)) for (let active = -1; active < HALLS; active++) {
    const got = shares(counts, most, active);
    expect(got.reduce((a, b) => a + b)).toBeLessThanOrEqual(most);
    got.forEach((n, i) => expect(n).toBeLessThanOrEqual(counts[i]!));
    if (active >= 0) expect(got[active]).toBe(Math.min(counts[active]!, most));
    else expect(Math.min(...got)).toBeGreaterThan(0);
  }
});

it("has all five hall names in view from where one arrives, in either eye of a headset", () => {
  for (let hall = 0; hall < HALLS; hall++) {
    // The middle of a name over its mouth, and 1.1 m of letters to a side. The narrowest eye we try sees 38.6 degrees out.
    const [x, z] = fromHall(hall, 0, 0), far = Math.hypot(x, ENTRY - z);
    expect(((Math.atan2(Math.abs(x) + 0.032, ENTRY - z) + Math.atan(1.1 / far)) * 180) / Math.PI).toBeLessThan(38);
  }
  expect(onEntrance(0, ENTRY)).toBe(true);
});

it("shows a hall's first doors on a phone held upright, from before its mouth", () => {
  const half = (w: number, h: number) => Math.atan(Math.tan((viewFor(w, h) * Math.PI) / 360) * (w / h)), first = Math.atan(SIDE / (FIRST + 1.4));
  expect(half(390, 844)).toBeGreaterThan(first);
  expect(viewFor(844, 390)).toBe(70);
});

it("puts somebody who comes back beside their door, on its hall's floor", () => {
  const { halls, doors } = made();
  expect(hallAt(0, ENTRY, -1)).toBe(-1);
  halls.forEach((h: { id: string }, hall: number) => {
    const own = doors.filter((d) => d.hall === h.id);
    own.forEach((d, i) => {
      const { position: [x, , z], yaw } = atDoor(hall, i, own.length);
      expect(onHallFloor(hall, own.length, x, z), d.id).toBe(true);
      expect(hallAt(x, z, -1), d.id).toBe(hall);
      expect(yaw).toBeGreaterThanOrEqual(0);
      expect(yaw).toBeLessThan(360);
      const [out, along] = inHall(hall, x, z), [bx, bz] = fromHall(hall, out, along);
      expect([bx, bz].map((n) => n.toFixed(6))).toEqual([x, z].map((n) => n.toFixed(6)));
    });
    // From the round floor into each hall there is no gap.
    for (let along = 3; along > -3; along -= 0.25) {
      const [x, z] = fromHall(hall, 0, along);
      expect(onEntrance(x, z) || onHallFloor(hall, own.length, x, z)).toBe(true);
    }
  });
});

it("remembers a door by its name, once, and never an address", () => {
  const tab = memory(), { doors } = made();
  vi.stubGlobal("sessionStorage", tab.store);
  noteDevDoor("ravine");
  expect(devDoorLeft(doors)?.to.path).toBe("/?tour=ravine");
  expect(devDoorLeft(doors)).toBeUndefined();
  noteDevDoor("https://elsewhere.example/");
  expect(devDoorLeft(doors)).toBeUndefined();
  vi.stubGlobal("location", Object.assign(new URL("https://forge.bitblocks.network/dev/"), { assign: vi.fn() }));
  for (const path of ["https://elsewhere.example/", "//elsewhere.example/", "/\\elsewhere.example"]) expect(() => openOwnPage(path, false), path).toThrow("Not a page of ours");
  expect(location.assign).not.toHaveBeenCalled();
});

it("shows only the signs near enough to stand clear of one another", () => {
  // As the kit hangs them: 1.25 m over the eyes; the words of a whole sign reach 0.24 m up and down, a name alone with
  // the dark behind it 0.15 m, lower.
  const top = [0, 1.25 - LOWER + 0.15, 1.49], under = [0, 1.25 - LOWER - 0.15, 1.01];
  for (let near = 0.4; near < 2.9; near += 0.05) {
    const rows = [0, 1, 2, 3, 4, 5].map((i) => near + i * SPACING).map((far) => ({ far, level: signLevel(far, 0) }));
    expect(rows.filter((r) => r.level === 2).length).toBeGreaterThanOrEqual(2);
    expect(rows.filter((r) => r.level === 1).length).toBeLessThanOrEqual(1);
    rows.slice(1).forEach((r, i) => {
      if (r.level) expect(top[r.level]! / r.far, near + " " + i).toBeLessThan(under[rows[i]!.level]! / rows[i]!.far);
    });
  }
  expect(signLevel(FULL + 0.1, 0)).toBe(1);
  expect(signLevel(FULL + 0.1, 2)).toBe(2);
});

it("writes a sign in a name and at most two more rows", () => {
  expect(signWords("A", "short")).toBe("A\nshort");
  for (const d of made().doors) {
    const rows = signWords(d.name, d.line).split("\n");
    expect(rows.length).toBeLessThanOrEqual(3);
    for (const row of rows) expect(row.length, row).toBeLessThanOrEqual(46);
  }
});
