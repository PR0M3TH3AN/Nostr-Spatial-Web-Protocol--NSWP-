import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { insideTorso, limitArm, type Torso } from "../src/docent-walk.js";
import {
  chatting,
  doingAt,
  expressionAt,
  gesture,
  handsFor,
  idleHandsAt,
  idlePose,
  idleTemper,
  LEAN_MOST,
  LIFT_MOST,
  moveHand,
  singHandsAt,
  SINGING_WAYS,
  temperament,
  type HandPlace,
  type HandsWay,
  type Performer,
  type Syllable,
} from "../src/music.js";

/**
 * How a performer moves by its own line (nswp-sdk/music, NSWP-18): from a singer made here by hand, a line of
 * Thomas Ken's Doxology (1674, in the public domain) on made-up notes, rising to its top and back, a held note at the
 * end of each phrase. Only the shape is the format's.
 */
function singer(seed: number): Performer {
  const words = ["Praise", "God", "from", "whom", "all", "bless", "ings", "flow", "Praise", "Him", "all", "crea", "tures", "here", "be", "low"];
  const pitches = [60, 62, 64, 65, 67, 69, 67, 65, 60, 64, 67, 72, 69, 67, 64, 62];
  const notes: [number, number, number][] = [];
  const syllables: Syllable[] = [];
  let t = 0;
  words.forEach((w, i) => {
    const held = i === 7 || i === 15;
    const len = held ? 2 : 0.75;
    notes.push([t, len, pitches[i]!]);
    syllables.push({ text: w, vowel: "a", start: t, end: t + len, wordEnd: !["bless", "crea", "be"].includes(w), phraseEnd: held, stress: i % 2 === 0 ? 1 : 0 });
    t += len + (held ? 0.5 : 0);
  });
  return { id: `S${seed}`, notes, syllables, seed };
}
const s1 = singer(1101);
const mid = (n: readonly number[]) => n[0]! + n[1]! / 2;

describe("what the music asks of a singer, from its own notes", () => {
  it("its highest note asks more than its lowest; the top of a phrase is its climax", () => {
    const hi = s1.notes.reduce((a, b) => (b[2] > a[2] ? b : a));
    const lo = s1.notes.reduce((a, b) => (b[2] < a[2] ? b : a));
    const eh = expressionAt(s1, doingAt(s1, mid(hi)), mid(hi));
    const el = expressionAt(s1, doingAt(s1, mid(lo)), mid(lo));
    expect(eh.height).toBe(1);
    expect(el.height).toBe(0);
    expect(eh.climax).toBe(1);
    expect(eh.intensity).toBeGreaterThan(el.intensity);
  });

  it("a held note swells and settles; silent in a rest; every gesture within its bounds", () => {
    const held = s1.notes.find((n) => n[1] >= 1.5)!;
    const swell = (f: number) => expressionAt(s1, doingAt(s1, held[0] + held[1] * f), held[0] + held[1] * f).swell;
    expect(swell(0.5)).toBeGreaterThan(swell(0.1));
    expect(swell(0.5)).toBeGreaterThan(swell(0.9));
    expect(expressionAt(s1, { note: null, through: 0, syllable: null, breath: 0, next: 5 }, 0).intensity).toBe(0);
    for (const n of s1.notes) {
      const g = gesture(expressionAt(s1, doingAt(s1, mid(n)), mid(n)), { scale: 1.4 });
      expect(Math.abs(g.lift)).toBeLessThanOrEqual(LIFT_MOST * 1.4);
      expect(g.lean).toBeLessThanOrEqual(LEAN_MOST * 1.4);
      expect(g.raise).toBeLessThanOrEqual(1);
      expect(g.open).toBeLessThanOrEqual(1);
    }
    const t = [1101, 1202, 1303].map((s) => temperament(s));
    expect(new Set(t.map((x) => x.scale.toFixed(4))).size).toBe(3);
  });
});

const twelve = Array.from({ length: 12 }, (_, i) => idleTemper(i + 1));
const around = { left: 68, right: -68 };

describe("waiting to sing", () => {
  it("each its own way, the same on every device; looks moving on now and then, never past a neck's turn", () => {
    expect(idleTemper(5)).toEqual(idleTemper(5));
    expect(new Set(twelve.map(({ seed, ...way }) => JSON.stringify(way))).size).toBe(12);
    const looks = new Set(Array.from({ length: 60 }, (_, s) => JSON.stringify(idlePose(twelve[0]!, 100 + s, around).gaze)));
    expect(looks.size).toBeGreaterThanOrEqual(5);
    for (const t of twelve) for (let s = 0; s < 120; s++) expect(Math.abs(idlePose(t, s, around).gaze.yaw)).toBeLessThanOrEqual(80);
  });

  it("two neighbours talk at the same moments, never in a rest within a work; hands chosen again now and then", () => {
    const times = Array.from({ length: 600 }, (_, s) => s * 0.5);
    const talks = times.filter((t) => chatting(4242, 0.4, t));
    expect(talks.length).toBeGreaterThan(0);
    expect(talks.length).toBeLessThan(times.length / 2);
    expect(times.some((t) => chatting(4242, 0.4, t, true))).toBe(false);
    for (const t of twelve) expect(new Set(Array.from({ length: 40 }, (_, k) => idleHandsAt(t, k * 10))).size).toBeGreaterThan(1);
    expect(idlePose(twelve[0]!, 500, around, null, true).hands).toBe("front");
  });
});

// A body shaped as the Docent's is, roughly: hips wider below a narrower waist, a round belly in front, a flatter back.
const torso: Torso = {
  halfX: 0.2,
  minY: 0.85,
  maxY: 1.25,
  halfZ: 0.17,
  slices: [
    { y: 0.62, halfX: 0.17, front: 0.11, back: 0.12 },
    { y: 0.75, halfX: 0.19, front: 0.13, back: 0.13 },
    { y: 0.9, halfX: 0.2, front: 0.17, back: 0.12 },
    { y: 1.1, halfX: 0.2, front: 0.17, back: 0.11 },
    { y: 1.25, halfX: 0.19, front: 0.15, back: 0.11 },
  ],
};
const eyes = 1.5;
const ALL: HandsWay[] = ["front", "low", "behind", "sides", "chest", "open"];

describe("where the hands go, and no arm through the body (the kit's Docent too)", () => {
  it("the hips are in the body: a hand at the side below the widest band is inside, as it was not before", () => {
    expect(insideTorso(new THREE.Vector3(-0.15, 0.7, 0), { ...torso, slices: undefined })).toBe(false);
    expect(insideTorso(new THREE.Vector3(-0.15, 0.7, 0), torso)).toBe(true);
  });

  it("every way's hands are outside the body, however the music raises and opens them", () => {
    for (const way of ALL)
      for (const raise of [0, 1])
        for (const open of [0, 1]) {
          const h = handsFor(way, eyes, torso, raise, open, 1);
          for (const p of [h.right, h.left]) expect(insideTorso(p.at, torso, 0.03), `${way} ${raise} ${open}`).toBe(false);
        }
  });

  it("no forearm through the body: the elbow is turned out, the hand stays, the bones keep their lengths", () => {
    const shoulder = new THREE.Vector3(-0.24, 1.3, 0);
    const hand = new THREE.Vector3(-0.04, 0.95, 0.26);
    const elbow = new THREE.Vector3(-0.23, 1.06, -0.12);
    const along = (f: number) => elbow.clone().lerp(hand, f);
    expect([0.3, 0.5, 0.7].some((f) => insideTorso(along(f), torso, 0))).toBe(true);
    limitArm(-1, shoulder, elbow, hand, 0.26, 0.27, torso);
    for (let f = 0.1; f < 1; f += 0.1) expect(insideTorso(along(f), torso, 0)).toBe(false);
    expect(elbow.distanceTo(shoulder)).toBeCloseTo(0.26, 3);
    expect(hand.distanceTo(elbow)).toBeCloseTo(0.27, 3);
  });

  it("a hand going from before it to behind it goes round its side, never through it", () => {
    const from = handsFor("front", eyes, torso).right;
    const to = handsFor("behind", eyes, torso).right;
    const hand: HandPlace = { ...from, at: from.at.clone() };
    let wentRound = false;
    for (let i = 0; i < 120; i++) {
      moveHand(hand, to, 0.06, torso, -1);
      expect(insideTorso(hand.at, torso, 0.03)).toBe(false);
      if (Math.abs(hand.at.x) > 0.2) wentRound = true;
    }
    expect(wentRound).toBe(true);
  });

  it("singing, its hands change at a phrase's end, its favourite most often, never all alike", () => {
    const singers = Array.from({ length: 12 }, (_, i) => singer(1000 + i * 101));
    expect(new Set(singers.map((f) => singHandsAt(f.seed!, f, 3))).size).toBeGreaterThanOrEqual(2);
    const changed = singers.filter((f) => new Set([1, 6, 10].map((t) => singHandsAt(f.seed!, f, t))).size > 1).length;
    expect(changed).toBeGreaterThanOrEqual(3);
    for (const f of singers) expect(SINGING_WAYS).toContain(singHandsAt(f.seed!, f, 5));
  });
});
