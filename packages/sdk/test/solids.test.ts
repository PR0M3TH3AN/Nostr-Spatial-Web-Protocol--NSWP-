// Solid things and seats, as data (docs/plans/seats.md, parts 1 and 2), with the agents' playground's words: a
// footprint `{ w, d }` before it is turned, `facing` in degrees with 0 toward +z and 90 toward +x.
import { describe, expect, it } from "vitest";
import { MeshBuilder } from "../src/mesh.js";
import { createHome } from "../src/home.js";
import { addBench, addLamp, addPlinth, BENCH_LENGTH, BENCH_LONGEST, BENCH_SHORTEST } from "../src/models.js";
import { BODY_RADIUS, cleanFootprint, cleanSeat, createSeats, createSolids, inFrame, onFootprint, seatPlaces } from "../src/solids.js";

describe("a footprint", () => {
  it("is turned by its facing: 90 is toward +x, so a bench facing +x is long along z", () => {
    const f = { at: [4, 4] as [number, number], w: 1.4, d: 0.48, facing: 90 };
    // Its front is toward +x: a point just in front of it, from its frame, is +z.
    expect(inFrame(f, 4.2, 4).z).toBeCloseTo(0.2);
    expect(onFootprint(f, 4, 4.65)).toBe(true);
    expect(onFootprint(f, 4.3, 4)).toBe(false);
    expect(onFootprint(f, 4.3, 4, BODY_RADIUS)).toBe(true);
  });

  it("is refused where it isn't one, and kept within its bounds", () => {
    for (const junk of [null, {}, { at: [0, 0], w: 0, d: 1 }, { at: [0], w: 1, d: 1 }, { at: [0, 0], w: 100, d: 1 }, { at: [0, Number.NaN], w: 1, d: 1 }]) expect(cleanFootprint(junk), JSON.stringify(junk)).toBeNull();
    expect(cleanFootprint({ at: [1, 2], w: 1, d: 2, facing: -90 })).toEqual({ at: [1, 2], w: 1, d: 2, facing: 270 });
    expect(cleanSeat({ at: [0, 0.45, 0], height: 2 })).toBeNull();
    expect(cleanSeat({ at: [0, 0.45, 0], height: 0.45, facing: 450, places: 2 })).toEqual({ at: [0, 0.45, 0], facing: 90, height: 0.45, places: 2 });
  });
});

describe("one list of solid things", () => {
  it("blocks where someone would stand in one, a person's width round it, and not elsewhere", () => {
    const solids = createSolids();
    const off = solids.add({ at: [0, 0], w: 1.4, d: 0.48, facing: 0, height: 0.9 });
    expect(solids.blocks(0, 0)).toBe(true);
    expect(solids.blocks(0, 0.4)).toBe(true);
    expect(solids.blocks(0, 0.6)).toBe(false);
    off();
    expect(solids.blocks(0, 0)).toBe(false);
  });

  it("lets what flies above its height over it, and stops what flies lower", () => {
    const solids = createSolids();
    solids.add({ at: [0, 0], w: 1.4, d: 0.48, facing: 0, height: 0.9 });
    expect(solids.blocks(0, 0, { y: 0.5, pad: 0 })).toBe(true);
    expect(solids.blocks(0, 0, { y: 1.2, pad: 0 })).toBe(false);
    // Nothing is added for what isn't a footprint.
    solids.add({ at: [0, 0], w: -1, d: 1, facing: 0 });
    expect(solids.list).toHaveLength(1);
  });
});

describe("the kit's pieces, placed, hand back where they stand", () => {
  it("a bench: its footprint and a seat for two, facing as it was placed", () => {
    const b = new MeshBuilder();
    const { footprint, seat } = addBench(b.at([-4.4, 0, 4.4], 90), "#888");
    expect(footprint).toMatchObject({ w: 1.4, d: 0.48, facing: 90, height: 0.9 });
    expect(footprint.at[0]).toBeCloseTo(-4.41, 2);
    expect(footprint.at[1]).toBeCloseTo(4.4, 2);
    expect(seat).toMatchObject({ facing: 90, height: 0.485, w: 1.4 });
    // Its seat is a little toward its front (+x here), at the seat's height.
    expect(seat.at[0]).toBeCloseTo(-4.37, 2);
    expect(seat.at[1]).toBeCloseTo(0.485, 3);
    const places = seatPlaces(seat);
    expect(places).toHaveLength(2);
    // The two are 0.7 m apart along the bench, which runs along z when it faces +x.
    expect(Math.abs(places[0]!.at[2] - places[1]!.at[2])).toBeCloseTo(0.7, 3);
    expect(places[0]!.at[0]).toBeCloseTo(places[1]!.at[0], 6);
  });

  it("a bench of any length: its footprint and seat follow it, one place for every 0.6 m (part 4)", () => {
    const at = (length?: number) => addBench(new MeshBuilder().at([0, 0, 0]), "#888", length === undefined ? {} : { length });
    // Left out, the 1.4 m bench, two places.
    expect(BENCH_LENGTH).toBe(1.4);
    expect(at().seat.w).toBe(1.4);
    expect(seatPlaces(at().seat)).toHaveLength(2);
    // 1.8 m seats three; 2.4 m, a whole number of places, seats all four.
    for (const [length, places] of [[1.8, 3], [2.4, 4], [3, 5], [6, 10]] as const) {
      const { footprint, seat } = at(length);
      expect(footprint).toMatchObject({ w: length, d: 0.48, height: 0.9 });
      expect(seat).toMatchObject({ w: length, height: 0.485 });
      expect(seatPlaces(seat)).toHaveLength(places);
    }
    // Kept to 0.6 to 12 m, and what isn't a length is the usual bench.
    expect(at(0.2).footprint.w).toBe(BENCH_SHORTEST);
    expect(seatPlaces(at(0.2).seat)).toHaveLength(1);
    expect(at(40).footprint.w).toBe(BENCH_LONGEST);
    expect(at(Number.NaN).footprint.w).toBe(1.4);
  });

  it("a longer bench is drawn longer: more slats, and legs under its middle", () => {
    const triangles = (length: number) => {
      const b = new MeshBuilder();
      addBench(b.at(), "#888", { length });
      return b.triangles;
    };
    expect(triangles(3)).toBeGreaterThan(triangles(1.4));
    expect(triangles(6)).toBeGreaterThan(triangles(3));
  });

  it("a home layout's pieces: each one solid where it stands, and its bench a seat, in the home's own frame", () => {
    const item = (type: string, position: [number, number, number], rotation = 0) => ({ source: "builtin" as const, type, position, rotation, args: [] });
    const home = createHome(
      { d: "home", room: { template: "open", color: "#101217", accent: "#3fc584" }, items: [item("bench", [2, 0, 3], 90), item("table", [-2, 0, 0]), item("plinth", [0, 0, -3]), item("plant", [4, 0, -4])], createdAt: 0 },
      { environment: false, lights: false },
    );
    expect(home.solids.map((f) => f.at)).toEqual([[1.99, 3], [-2, 0], [0, -3], [4, -4]]);
    expect(home.seats).toHaveLength(1);
    expect(home.seats[0]).toMatchObject({ facing: 90, height: 0.485, w: 1.4 });
    expect(home.seats[0]!.at[0]).toBeCloseTo(2.03, 3);
  });

  it("a plinth and a lamp: their footprints, scaled as they were placed", () => {
    const b = new MeshBuilder();
    expect(addPlinth(b.at([1, 0, 2], 0, 2)).footprint).toMatchObject({ at: [1, 2], w: 1.4, d: 1.4, facing: 0, height: 2 });
    expect(addLamp(b.at([3, 0, -1], 45)).footprint).toMatchObject({ at: [3, -1], w: 0.42, d: 0.42, facing: 45 });
  });

  it("a page's seats are kept as data, and taken away", () => {
    const seats = createSeats();
    const off = seats.add({ at: [0, 0.45, 0], facing: 0, height: 0.45, w: 1.4 });
    expect(seats.list).toHaveLength(1);
    off();
    expect(seats.list).toHaveLength(0);
  });
});
