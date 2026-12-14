import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { BENCH_TOP, instrumentFor, instrumentSeat, seatTop } from "../src/music.js";

/**
 * A band's seats, plain where they can't be told from a bench at the nave's distances: the Messiah's seven chairs were
 * 4,382 triangles a view in a headset (626 each), over the kit's budget near the stage (the orchestrator, 2026-12-14).
 */
const triangles = (m: THREE.Mesh) => (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position!.count) / 3;
const material = new THREE.MeshStandardMaterial();

describe("instrumentSeat", () => {
  it("seats each chair's player on a plain chair of fewer than 80 triangles", () => {
    for (const id of ["violin", "viola", "cello", "oboe"]) {
      const seat = instrumentSeat(instrumentFor(id), material)!;
      expect(seat.name).toBe(`seat-${id}`);
      expect(triangles(seat)).toBeLessThan(80);
    }
  });
  it("keeps the chair's seat where the player's hips go, and its back behind them", () => {
    const decl = instrumentFor("violin");
    const box = new THREE.Box3().setFromObject(instrumentSeat(decl, material)!);
    expect(seatTop(decl)).toBe(BENCH_TOP);
    // The seat's top is the bench's; the back stands over it, behind (−z).
    expect(box.min.y).toBeCloseTo(0, 3);
    expect(box.max.y).toBeCloseTo(0.88, 3);
    expect(box.min.z).toBeCloseTo(-0.23, 3);
    expect(box.max.z).toBeCloseTo(0.23, 3);
    const seatOnly = new THREE.Box3(new THREE.Vector3(-0.3, 0.4, 0), new THREE.Vector3(0.3, 0.5, 0.23));
    expect(box.intersectsBox(seatOnly)).toBe(true);
  });
  it("leaves the organ's bench and the bass's stool as the kit's own", () => {
    expect(triangles(instrumentSeat(instrumentFor("church-organ"), material)!)).toBe(470);
    expect(triangles(instrumentSeat(instrumentFor("contrabass"), material)!)).toBe(470);
  });
});
