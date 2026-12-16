// Sitting on a world's seats (seating.ts; docs/plans/seats.md, part 3): which place a press takes, a taken one passed
// over, and the way there from the sitting side only.
import { describe, expect, it } from "vitest";
import { freePlace, frontOf, placesOf, routeTo, SEAT_FRONT_M, seatWords, taken, throughDoorway } from "../src/seating.js";
import type { Seat } from "../src/solids.js";

// A bench at (4, 0.485, 4) facing +x (90): two places, 0.7 m apart along z.
const bench: Seat = { at: [4, 0.485, 4], facing: 90, height: 0.485, w: 1.4 };
// One at (0, 0.45, -3) facing +z (0): one place.
const chair: Seat = { at: [0, 0.45, -3], facing: 0, height: 0.45 };

describe("a seat's places", () => {
  it("are one per 0.6 m of a bench, along it, each facing its way", () => {
    const places = placesOf([bench, chair]);
    expect(places).toHaveLength(3);
    expect(places.filter((p) => p.seat === 0).map((p) => [p.at[0], Math.round(p.at[2] * 100) / 100])).toEqual([
      [4, 4.35],
      [4, 3.65],
    ]);
    expect(places.every((p) => p.facing === (p.seat === 0 ? 90 : 0))).toBe(true);
  });

  it("a press takes the nearest free place, passing over one someone's head is on, and none where all are taken", () => {
    const from: [number, number] = [6, 4.4];
    expect(freePlace([bench, chair], [], from, 0)).toMatchObject({ seat: 0, place: 0 });
    // Someone sits on the nearer place: the other one along.
    const near = placesOf([bench])[0]!;
    expect(taken(near, [[4.1, 4.3]])).toBe(true);
    expect(freePlace([bench, chair], [[4.1, 4.3]], from, 0)).toMatchObject({ seat: 0, place: 1 });
    // Both taken: nothing on this seat; without a seat said, the next nearest free one anywhere.
    expect(freePlace([bench, chair], [[4, 4.35], [4, 3.65]], from, 0)).toBeNull();
    expect(freePlace([bench, chair], [[4, 4.35], [4, 3.65]], from)).toMatchObject({ seat: 1 });
  });

  it("is walked to from the front, and round its nearer end from behind, never through it", () => {
    const place = placesOf([bench])[0]!;
    const front = frontOf(place);
    expect(front[0]).toBeCloseTo(4 + SEAT_FRONT_M);
    // In front (+x of it): straight there.
    expect(routeTo([bench], place, [7, 4])).toEqual([front]);
    // Behind (-x of it), nearer its +z end: past that end, first behind it, then level with its front, then to the front.
    const behind = routeTo([bench], place, [2, 4.6]);
    expect(behind).toHaveLength(3);
    expect(behind[0]![0]).toBeLessThan(4);
    expect(behind[1]![0]).toBeGreaterThan(4);
    expect(behind.slice(0, 2).every(([, z]) => z > 4 + 0.7 + 0.2)).toBe(true);
    expect(behind[2]).toEqual(front);
    // Nearer its -z end: round that one.
    expect(routeTo([bench], place, [2, 3.2])[0]![1]).toBeLessThan(4 - 0.7);
  });

  it("goes round the farther end where the nearer end's way goes through a doorway (the Grove's bench by the main door)", () => {
    const place = placesOf([bench])[0]!;
    // A doorway 2 m wide across the bench's +z end, facing along z, as the Grove's main door stood by its bench.
    const door = { x: 4, z: 5.4, half: 1 };
    const clear = (a: readonly [number, number], b: readonly [number, number]) =>
      !throughDoorway([a[0] - door.x, a[1] - door.z], [b[0] - door.x, b[1] - door.z], door.half);
    const plain = routeTo([bench], place, [2, 4.6]);
    expect(plain[0]![1]).toBeGreaterThan(4);
    expect(plain.every((p, i) => clear(i === 0 ? [2, 4.6] : plain[i - 1]!, p))).toBe(false);
    const round = routeTo([bench], place, [2, 4.6], clear);
    expect(round[0]![1]).toBeLessThan(4 - 0.7);
    expect(round.every((p, i) => clear(i === 0 ? [2, 4.6] : round[i - 1]!, p))).toBe(true);
    expect(round[2]).toEqual(frontOf(place));
    // Clear both ways: the nearer end, as before; through doorways both ways: still the nearer (the page then takes no door).
    expect(routeTo([bench], place, [2, 4.6], () => true)).toEqual(plain);
    expect(routeTo([bench], place, [2, 4.6], () => false)).toEqual(plain);
    // From in front: straight there, whatever is clear.
    expect(routeTo([bench], place, [7, 4], () => false)).toEqual([frontOf(place)]);
  });

  it("reads a doorway as the page's walk-in does: crossing its plane within its opening, or ending in it", () => {
    // In the doorway's own frame: x across it (half 1 m wide), z through it.
    expect(throughDoorway([0, -2], [0, 2], 1)).toBe(true);
    expect(throughDoorway([0.9, -1], [0.9, 1], 1)).toBe(true);
    expect(throughDoorway([1.1, -1], [1.1, 1], 1)).toBe(false); // past its side
    expect(throughDoorway([-3, -1], [3, 1], 1)).toBe(true); // across it, slanted, through its middle
    expect(throughDoorway([-3, 2], [3, 1], 1)).toBe(false); // in front of it all the way
    expect(throughDoorway([0, -2], [0, -0.1], 1)).toBe(true); // ends in it
    expect(throughDoorway([0, -2], [0, -0.3], 1)).toBe(false); // stops short of it
  });

  it("says the world's words for itself, or the kit's", () => {
    expect(seatWords("Sit in the third pew")).toBe("Sit in the third pew");
    expect(seatWords("  ")).toBe("Sit down");
    expect(seatWords(undefined)).toBe("Sit down");
  });
});
