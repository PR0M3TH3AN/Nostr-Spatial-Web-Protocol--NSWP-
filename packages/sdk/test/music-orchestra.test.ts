// Where players go when a world doesn't say (`orchestraLayout`, NSWP-18, "A stage"): an orchestra before the choir,
// on the Cathedral's stage and on the kit's own SATB stage, whose conductor stands only 2 m out.
import { describe, expect, it } from "vitest";
import { choirFront, instrumentFor, ORCHESTRA, orchestraLayout, SATB_LAYOUT, type PlayerPlace, type StageLayout } from "../src/music.js";

const CATHEDRAL: StageLayout = {
  parts: { S: { row: 0, from: -4.4, to: -0.88 }, A: { row: 0, from: 0.88, to: 4.4 }, T: { row: 1, from: -3.52, to: -0.44 }, B: { row: 1, from: 0.44, to: 3.52 } },
  rows: [{ back: 0.32, up: 0.3 }, { back: 1.42, up: 0.6 }],
  conductor: { x: 0, z: 6.95 },
  audience: { x: 0, z: 30, depth: 22 },
};
// As a Messiah chorus's band: two violins, viola, two oboes, a cello and a bass, and the organ.
const BAND = [
  ["vn1", "Violin I", "violin"],
  ["vn2", "Violin II", "violin"],
  ["va", "Viola", "viola"],
  ["ob1", "Oboe I", "oboe"],
  ["ob2", "Oboe II", "oboe"],
  ["vc", "Violoncello", "cello"],
  ["cb", "Contrabass", "contrabass"],
  ["org", "Organ", "church-organ"],
].map(([id, label, sound]) => ({ id: id!, label: label!, instrument: instrumentFor(sound!) }));

function check(stage: StageLayout, at: Record<string, PlayerPlace>) {
  const ids = Object.keys(at);
  expect(ids.sort()).toEqual(BAND.map((p) => p.id).sort());
  const clear = choirFront(stage) + ORCHESTRA.clearOfChoir;
  const c = stage.conductor!;
  for (const [i, a] of ids.entries()) {
    const p = at[a]!;
    // Clear of the choir's rows and risers.
    expect(p.z, a).toBeGreaterThanOrEqual(clear - 1e-9);
    // 1.2 m from every other player at least.
    for (const b of ids.slice(i + 1)) expect(Math.hypot(p.x - at[b]!.x, p.z - at[b]!.z), `${a}–${b}`).toBeGreaterThanOrEqual(1.2 - 1e-9);
    // Facing the conductor, but the keys, which face across the stage so their hands are seen.
    if (a !== "org") expect(Math.abs(p.facing - Math.atan2(c.x - p.x, c.z - p.z)), a).toBeLessThan(1e-9);
  }
  // Strings from the audience's left: the firsts, the seconds, the violas, the cellos, the bass.
  const xs = ["vn1", "vn2", "va", "vc", "cb"].map((id) => at[id]!.x);
  expect([...xs].sort((p, q) => p - q)).toEqual(xs);
  // The winds further out than any string; the keys left of everyone.
  const out = (id: string) => Math.hypot(at[id]!.x - c.x, at[id]!.z - c.z);
  expect(Math.min(out("ob1"), out("ob2"))).toBeGreaterThan(Math.max(...["vn1", "vn2", "va", "vc", "cb"].map(out)));
  expect(at.org!.x).toBeLessThan(Math.min(...ids.filter((i) => i !== "org").map((i) => at[i]!.x)));
}

describe("where players go, when a world doesn't say", () => {
  it("on the Cathedral's stage: on its own rings about the conductor, 1.2 m apart, clear of the choir, facing the conductor", () => {
    const at = orchestraLayout(CATHEDRAL, BAND);
    check(CATHEDRAL, at);
    // On the hall's own marks' rings: 2.3 m out for the strings, 3.5 m for the winds.
    expect(Math.hypot(at.vn1!.x, at.vn1!.z - 6.95)).toBeCloseTo(2.3, 6);
    expect(Math.hypot(at.ob1!.x, at.ob1!.z - 6.95)).toBeCloseTo(3.5, 6);
  });

  it("on the kit's SATB stage, its conductor 2 m out: round to the sides where the choir leaves no room", () => {
    check(SATB_LAYOUT, orchestraLayout(SATB_LAYOUT, BAND));
  });

  it("Messiah No. 4's band: two oboes even about the middle, in the gaps between the strings before them", () => {
    const part = (id: string, label: string, sound: string) => ({ id, label, instrument: instrumentFor(sound) });
    const at = orchestraLayout(CATHEDRAL, [part("violino1", "Violin I", "violin"), part("violino2", "Violin II", "violin"), part("viola", "Viola", "viola"), part("bassi", "Bassi", "cello"), part("bassi-divisi", "Bassi (divisi)", "cello"), part("oboe1", "Oboe I", "oboe"), part("oboe2", "Oboe II", "oboe")]);
    expect(at.oboe1!.x).toBeCloseTo(-at.oboe2!.x, 6);
    expect(at.oboe1!.x).toBeLessThan(0);
    // Each oboe at least 0.4 m across from every string: seen between them from the nave, not straight behind one.
    for (const o of [at.oboe1!, at.oboe2!]) for (const s of ["violino1", "violino2", "viola", "bassi", "bassi-divisi"]) expect(Math.abs(o.x - at[s]!.x)).toBeGreaterThan(0.4);
  });

  it("one oboe behind five strings: half a place round, not straight behind the middle one", () => {
    const part = (id: string, label: string, sound: string) => ({ id, label, instrument: instrumentFor(sound) });
    const at = orchestraLayout(CATHEDRAL, [part("vn1", "Violin I", "violin"), part("vn2", "Violin II", "violin"), part("va", "Viola", "viola"), part("vc", "Cello", "cello"), part("cb", "Contrabass", "contrabass"), part("ob", "Oboe", "oboe")]);
    for (const s of ["vn1", "vn2", "va", "vc", "cb"]) expect(Math.abs(at.ob!.x - at[s]!.x)).toBeGreaterThan(0.4);
    expect(Math.hypot(at.ob!.x - CATHEDRAL.conductor!.x, at.ob!.z - CATHEDRAL.conductor!.z)).toBeCloseTo(ORCHESTRA.firstRing + ORCHESTRA.ringsApart, 6);
  });

  it("the same places whatever order a work lists its parts in", () => {
    expect(orchestraLayout(CATHEDRAL, [...BAND].reverse())).toEqual(orchestraLayout(CATHEDRAL, BAND));
  });

  it("a world's own places win, part by part; the rest keep clear of them", () => {
    const own = { org: { x: -5.8, z: 3.3, facing: (2 * Math.PI) / 3 }, vn1: { x: -1, z: 4.7, facing: 0 } };
    const at = orchestraLayout({ ...CATHEDRAL, players: own }, BAND);
    expect(at.org).toBeUndefined();
    expect(at.vn1).toBeUndefined();
    const all = { ...at, ...own };
    const ids = Object.keys(all);
    for (const [i, a] of ids.entries()) for (const b of ids.slice(i + 1)) expect(Math.hypot(all[a]!.x - all[b]!.x, all[a]!.z - all[b]!.z), `${a}–${b}`).toBeGreaterThanOrEqual(1.2 - 1e-9);
  });
});
