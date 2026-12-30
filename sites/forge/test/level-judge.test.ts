// The Forge's standard (docs/forge-standard.md): a level whose rooms haven't their finished light, or one made of other walls, stops a release.
import { expect, it } from "vitest";
import { finishedLight, named, newPlants, stops } from "../../../trials/forge-level-judge.mjs";

const room = (x: number, open = false, floors = [[x, 1.5, 0]]) => ({ open, floors }), box = (x: number, top = 3) => [[x - 2, 0, -2], [x + 2, top, 2]];
const level = (homes: unknown[], lamps: number, place: object | undefined, drawing: string | undefined = "as it stands") => finishedLight({ arrival: { homes, lamps, place }, drawing } as never);
const made = (...rooms: unknown[]) => ({ ready: true, why: "", from: "as it stands", rooms });

it("asks for finished light wherever a lamp or a window lights a room", () => {
  for (const verdict of [level([room(0)], 1, { ready: false, why: "", rooms: [] }), level([room(0, true)], 0, { ready: false, why: "", rooms: [] }), level([room(0)], 1, undefined)]) {
    expect(verdict).toEqual(["NO", "live light only"]);
    expect(stops(verdict)).toBe(true);
  }
  expect(level([room(0)], 1, made(box(0)))).toEqual(["yes", ""]);
  expect(stops(level([room(0)], 1, made(box(0))))).toBe(false);
});

it("asks nothing of a level without rooms, or with rooms that no light reaches", () => {
  expect(level([], 5, { ready: false, why: "", rooms: [] })).toEqual(["none", "no rooms"]);
  expect(level([room(0)], 0, { ready: false, why: "", rooms: [] })).toEqual(["none", "no lamps or windows"]);
  expect(stops(level([], 5, undefined))).toBe(false);
});

it("stops on light that was made of other walls or lamps", () => {
  const moved = level([room(0)], 1, made(box(0)), "after a wall was moved");
  expect(moved).toEqual(["NO", "made of other walls or lamps than it has now"]);
  expect(stops(moved)).toBe(true);
  // The page's own word for it, drawn or not.
  expect(level([room(0)], 1, { ready: false, why: "The place is no longer the one it was made of.", rooms: [] })[1]).toContain("no longer the one");
  expect(stops(level([room(0)], 1, { ...made(box(0)), why: "The walls have changed." }))).toBe(true);
});

it("doesn't take it on trust when nothing says what the light was made of", () => {
  expect(stops(level([room(0)], 1, { ...made(box(0)), from: undefined }))).toBe(true);
  expect(stops(finishedLight({ arrival: { homes: [room(0)], lamps: 1, place: made(box(0)) }, drawing: undefined } as never))).toBe(true);
});

it("counts every room and every story", () => {
  expect(level([room(0), room(10), room(20)], 1, made(box(0), box(10)))).toEqual(["PART", "1 of 3 rooms without it"]);
  const tall = [room(0, true, [[0, 1.5, 0], [0, 4.2, 0]])];
  expect(level(tall, 1, made(box(0)))).toEqual(["NO", "1 of 1 rooms without it"]);
  expect(level(tall, 1, made(box(0), [[-2, 3, -2], [2, 6, 2]]))).toEqual(["yes", ""]);
});

it("leaves the old spruces and palms as they are, and stops on old oaks, ferns and grass", () => {
  const plants = (old: Record<string, number>, chosen = 0, other = 0) => newPlants({ lowPoly: false, chosen, other, old });
  expect(plants({ pine: 40 })[0]).toBe("none");
  expect(plants({}, 0, 12)[0]).toBe("none");
  expect(plants({ pine: 40 }, 300)).toEqual(["yes", ""]);
  for (const kind of ["oak", "fern", "swordfern", "grass", "longgrass"]) expect(plants({ [kind]: 3, pine: 40 })).toEqual(["NO", "3 " + kind]);
  expect(stops(plants({ oak: 3 }, 300))).toBe(true);
  // An oak whose maker chose one of the painted looks keeps it, and says so.
  expect(newPlants({ lowPoly: false, chosen: 0, kept: 2, other: 0, old: {} })[0]).toBe("none");
  expect(newPlants({ lowPoly: false, chosen: 40, kept: 2, other: 0, old: {} })).toEqual(["yes", "2 oaks keep the look their maker chose"]);
  expect(stops(newPlants({ lowPoly: false, chosen: 40, kept: 2, other: 0, old: { oak: 1 } }))).toBe(true);
});

it("names openly what is still to come, and it stays a no", () => {
  const all = { "finished light": ["NO", "live light only"], sky: ["NO", "one flat color"], "sun shadows": ["NO", "flat sky"], ripples: ["NO", "still when touched"] } as const;
  const orchard = named("orchard", all as never), other = named("cabin", all as never);
  expect(orchard).toEqual({ "finished light": ["NO", "still to come: live light only"], sky: ["NO", "still to come: one flat color"], "sun shadows": ["NO", "still to come: flat sky"], ripples: ["NO", "still when touched"] });
  expect(other.sky).toEqual(["NO", "one flat color"]);
  for (const verdict of Object.values(orchard)) expect(stops(verdict as never)).toBe(true);
  // Named by the word, and by nobody else: these stop a release as they are.
  const rows = ["soft clouds", "clouds shade the land", "walls from arm's length", "lamp shadows on the ground", "lamp shadows", "fine models", "new plants"], said = named("camp", Object.fromEntries(rows.map((r) => [r, ["NO", "why"]])) as never) as Record<string, [string, string]>;
  expect(rows.filter((r) => said[r]![1].startsWith("still to come"))).toEqual(rows.slice(0, 4));
  // What a level has, or has no use for, never gets the word.
  expect(named("orchard", { sky: ["yes", ""], "finished light": ["none", "no rooms"] } as never)).toEqual({ sky: ["yes", ""], "finished light": ["none", "no rooms"] });
});
