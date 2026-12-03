// Items in play (play.ts): things sent out, where they stick, who they reach, and what a person may say of them.
import { buildHit, buildItem, buildShot, finalizeEvent, getPublicKey, parseItem, type Item, type ItemLists } from "@nswp/core";
import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Items } from "../src/items.js";
import { createPlay, HEAD_BALL, type Landed, type PlayPerson } from "../src/play.js";

const H = (c: string) => c.repeat(64);
const MAKER = sha256(utf8ToBytes("nswp sdk play test maker"));
const blaster = parseItem(
  finalizeEvent(
    buildItem({
      d: "dart-blaster",
      title: "Dart blaster",
      model: { url: `https://items.example/${H("a")}.glb`, sha256: H("a") },
      size: [0.05, 0.18, 0.3],
      behaviors: ["holdable"],
      sends: [{ name: "dart", model: { url: `https://items.example/${H("b")}.glb`, sha256: H("b") }, size: [0.02, 0.02, 0.09], trail: 0.2 }],
      tints: [{ slot: "dart", label: "Darts", color: "#35f0e0" }],
      effects: [{ of: "dart", state: "health", take: 1 }],
      does: { use: "Fire", second: "Reload" },
      now: 1_800_000_000,
    })!,
    MAKER,
  ),
)!;
const ADA = H("1");
const BO = H("2");

/** A bare place: a floor, a wall across the way at z = -6, the visitor standing at the middle, and two other people. */
const place = (o: { rule?: string; mutes?: string[]; deferred?: boolean; lists?: ItemLists } = {}) => {
  const scene = new THREE.Scene();
  const floor = new THREE.Mesh(new THREE.BoxGeometry(60, 0.2, 60), new THREE.MeshBasicMaterial());
  floor.position.y = -0.1;
  const wall = new THREE.Mesh(new THREE.BoxGeometry(20, 6, 0.4), new THREE.MeshBasicMaterial());
  wall.position.set(0, 3, -6);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(40), new THREE.MeshBasicMaterial({ side: THREE.BackSide }));
  scene.add(floor, wall, sky);
  const rig = new THREE.Group();
  const camera = new THREE.PerspectiveCamera();
  camera.position.y = 1.6;
  rig.add(camera);
  scene.add(rig);
  scene.updateMatrixWorld(true);
  const person = (pubkey: string, x: number, z: number): PlayPerson => {
    const body = new THREE.Group();
    body.position.set(x, 1.1, z);
    body.userData.nswpNoHit = true;
    scene.add(body);
    return { pubkey, head: new THREE.Vector3(x, 1.6, z), body, over: body, holding: blaster.id, held: null };
  };
  const people = [person(ADA, 0, 5), person(BO, 4, 0)];
  const told: string[] = [];
  const items = { known: (c: string): Item | null => (c === blaster.id ? blaster : null), sent: async () => new THREE.Group(), clips: () => [], sound: async () => null, script: async () => null } as unknown as Items;
  const landed: Landed[] = [];
  const play = createPlay({ scene, camera, rig, items, rule: () => o.rule ?? "allowed", itemLists: () => o.lists ?? {}, me: () => H("9"), people: () => people, itemsMuted: (k) => !!o.mutes?.includes(k), tell: (said) => void told.push(said), onLanded: (l) => void landed.push(l), ...(o.deferred ? { deferred: true } : {}) });
  /** Let so much time pass, a frame at a time. */
  const pass = async (seconds: number) => {
    for (let t = 0; t < seconds; t += 0.05) {
      vi.advanceTimersByTime(50);
      scene.updateMatrixWorld(true);
      play.update(0.05);
    }
    await Promise.resolve();
  };
  /** Somebody says they sent a dart out, and it has a moment to be made. */
  const hears = async (from: string, said: string | null) => {
    play.heard(from, said!);
    await vi.advanceTimersByTimeAsync(0);
  };
  return { play, told, pass, hears, scene, wall, floor, people, landed };
};
/** A shot from `from` that comes to `to` exactly, falling as it flies, at `speed`. */
const shotTo = (id: number, from: [number, number, number], to: [number, number, number], speed = 30) => {
  const d = new THREE.Vector3(...to).sub(new THREE.Vector3(...from));
  const t = d.length() / speed;
  return shot(id, from, [d.x / t, d.y / t + 0.5 * 9.8 * t, d.z / t]);
};
const shot = (id: number, from: [number, number, number], velocity: [number, number, number], stick = 3) => buildShot({ id, name: "dart", from, velocity, stick });

beforeEach(() => void vi.useFakeTimers({ toFake: ["performance", "setTimeout", "clearTimeout", "setInterval", "clearInterval"] }));
afterEach(() => void vi.useRealTimers());

describe("told where a thing landed (docs/plans/games-with-items.md, 2)", () => {
  it("on the world's shapes: worked out here from its flight, by whom, what, where and on what", async () => {
    const p = place();
    await p.hears(BO, shot(1, [4, 1.5, 0], [0, 2, -14]));
    await p.pass(0.8);
    expect(p.landed).toHaveLength(1);
    expect(p.landed[0]).toMatchObject({ by: BO, item: blaster.id, name: "dart", id: 1, on: "world", object: p.wall, part: null, how: "flown" });
    expect(p.landed[0]!.at[2]).toBeCloseTo(-5.8, 1);
    expect(p.play.info().landings[0]).toMatchObject({ on: "world", how: "flown", object: "Mesh:" });
  });

  it("on this visitor, as they decide it: in the head where it passed within their head's ball, else the body", async () => {
    const p = place();
    // The visitor's eyes at (0, 1.6, 0), facing -Z: the middle of their head is a little behind and above them.
    await p.hears(ADA, shotTo(1, [0, 1.6, 4.6], [0, 1.6 + HEAD_BALL.up, HEAD_BALL.back]));
    await p.pass(0.4);
    await p.hears(ADA, shotTo(2, [0, 1.6, 4.6], [0, 1.0, 0]));
    await p.pass(0.4);
    expect(p.landed.map((l) => [l.id, l.on, l.part, l.how])).toEqual([
      [1, H("9"), "head", "said"],
      [2, H("9"), "body", "said"],
    ]);
  });

  it("on someone else when they say so, the part by where their head is; and play.on('landed') hears it too", async () => {
    const p = place();
    const heard: Landed[] = [];
    const stop = p.play.on("landed", (l) => void heard.push(l));
    // Ada, at (0, 5), sends one at Bo's head, at (4, 0), and another at his chest.
    await p.hears(ADA, shotTo(1, [0.4, 1.6, 4.5], [4, 1.6 + HEAD_BALL.up, HEAD_BALL.back]));
    await p.pass(0.3);
    await p.hears(BO, buildHit({ by: ADA, id: 1, at: [0, 1.6, 0.25] }));
    stop();
    await p.hears(ADA, shotTo(2, [0.4, 1.6, 4.5], [4, 1.1, 0]));
    await p.pass(0.3);
    await p.hears(BO, buildHit({ by: ADA, id: 2, at: [0, 1.1, 0.25] }));
    expect(p.landed.map((l) => [l.id, l.on, l.part, l.how])).toEqual([
      [1, BO, "head", "said"],
      [2, BO, "body", "said"],
    ]);
    expect(heard.map((l) => l.id)).toEqual([1]);
    expect(p.play.info().hits).toEqual({ kept: 2, dropped: 0, late: 0, again: 0, away: 0, muted: 0, unknown: 0 });
  });

  it("is taken when their word comes after it dropped off them here (a slow page or network), and left where it fell", async () => {
    const p = place();
    await p.hears(ADA, shotTo(1, [0.4, 1.6, 4.5], [4, 1.1, 0]));
    await p.pass(0.4);
    expect(p.play.info().things[0]).toMatchObject({ state: "stuck", on: BO });
    // Longer than a thing waits on someone's word: it drops off them.
    await p.pass(0.8);
    expect(p.play.info().things[0]!.state).not.toBe("stuck");
    await p.hears(BO, buildHit({ by: ADA, id: 1, at: [0, 1.1, 0.25] }));
    expect(p.play.info().hits).toEqual({ kept: 1, dropped: 0, late: 0, again: 0, away: 0, muted: 0, unknown: 0 });
    expect(p.landed.map((l) => [l.on, l.part, l.how])).toEqual([[BO, "body", "said"]]);
    expect(p.play.info().things[0]!.state).not.toBe("stuck");
  });

  it("is taken when their word comes even after the thing is gone from here, for a while (10 s)", async () => {
    const p = place();
    await p.hears(ADA, shotTo(1, [0.4, 1.6, 4.5], [4, 1.1, 0]));
    await p.pass(8);
    expect(p.play.info().things).toEqual([]);
    await p.hears(BO, buildHit({ by: ADA, id: 1, at: [0, 1.1, 0.25] }));
    expect(p.play.info().hits).toEqual({ kept: 1, dropped: 0, late: 0, again: 0, away: 0, muted: 0, unknown: 0 });
    expect(p.landed.map((l) => [l.on, l.how])).toEqual([[BO, "said"]]);
    // Said again: once is all.
    await p.hears(BO, buildHit({ by: ADA, id: 1, at: [0, 1.1, 0.25] }));
    expect(p.play.info().hits.kept).toBe(1);
  });

  it("counts every other way a word is let go: said again, and its sayer not among the people this page knows", async () => {
    const p = place();
    await p.hears(ADA, shotTo(1, [0.4, 1.6, 4.5], [4, 1.1, 0]));
    await p.pass(0.3);
    // Each word is said twice: the second is let go, and counted so.
    await p.hears(BO, buildHit({ by: ADA, id: 1, at: [0, 1.1, 0.25] }));
    await p.hears(BO, buildHit({ by: ADA, id: 1, at: [0, 1.1, 0.25] }));
    // A word from someone this page doesn't know just then is let go, and counted: never silently. (The list comes
    // from the room, by what is so of each person; a figure blinking while its person is out once took them out of
    // it, and their hits with them: presence.ts.)
    await p.hears(ADA, shotTo(2, [0.4, 1.6, 4.5], [4, 1.1, 0]));
    await p.pass(0.3);
    p.people.splice(1, 1);
    await p.hears(BO, buildHit({ by: ADA, id: 2, at: [0, 1.1, 0.25] }));
    expect(p.play.info().hits).toEqual({ kept: 1, dropped: 0, late: 0, again: 1, away: 0, muted: 0, unknown: 1 });
  });

  it("isn't taken of someone the thing never came near: their saying so is dropped, and counted", async () => {
    const p = place();
    // Ada sends one at the wall, straight ahead of her, 4 m from Bo; Bo says it reached him.
    await p.hears(ADA, shot(1, [0, 1.4, 4.6], [0, 1, -14]));
    await p.pass(0.1);
    await p.hears(BO, buildHit({ by: ADA, id: 1, at: [0, 1.2, 0.2] }));
    expect(p.play.info().hits).toEqual({ kept: 0, dropped: 1, late: 0, again: 0, away: 0, muted: 0, unknown: 0 });
    expect(p.landed.filter((l) => l.on === BO)).toEqual([]);
  });
});

describe("a thing sent out", () => {
  it("sticks to whatever shape of the world it meets, lets go after its time, drops and is gone", async () => {
    const p = place();
    // Bo, at (4, 0), sends one at the wall from head height.
    await p.hears(BO, shot(1, [4, 1.5, 0], [0, 2, -14]));
    await p.pass(0.2);
    expect(p.play.info().flying).toBe(1);
    await p.pass(0.6);
    const stuck = p.play.info().things[0]!;
    expect([stuck.state, stuck.on]).toEqual(["stuck", "world"]);
    // On the near face of the wall, and no further.
    expect(stuck.at[2]).toBeCloseTo(-5.8, 1);
    await p.pass(2);
    expect(p.play.info().stuck).toBe(1);
    await p.pass(1.4);
    expect(p.play.info().stuck).toBe(0);
    await p.pass(3);
    expect(p.play.info().things).toEqual([]);
  });

  it("leaves a streak of light along its arc, which draws itself in once it has stopped", async () => {
    const p = place();
    const trails = () => p.scene.children.filter((c) => (c as THREE.Mesh).isMesh && (c as THREE.Mesh).material instanceof THREE.MeshBasicMaterial && ((c as THREE.Mesh).material as THREE.MeshBasicMaterial).blending === THREE.AdditiveBlending) as THREE.Mesh[];
    await p.hears(BO, shot(1, [4, 1.5, 0], [0, 2, -14]));
    await p.pass(0.25);
    expect(trails().length).toBe(1);
    const trail = trails()[0]!;
    expect(trail.visible).toBe(true);
    // It is not a thing to hit, and it runs back from where the dart is now along where it has been.
    expect(trail.userData.nswpNoHit).toBe(true);
    const at = trail.geometry.getAttribute("position");
    expect(at.getZ(0)).toBeLessThan(at.getZ(at.count - 1));
    // In the colour whoever sent it chose, or the one its maker gave: here, the maker's.
    expect((trail.userData.base as THREE.Color).getHexString()).toBe("35f0e0");
    // It stuck after a little under half a second: a fifth of a second later the streak is gone, and the dart is not.
    await p.pass(0.6);
    expect(trails().length).toBe(0);
    expect(p.play.info().stuck).toBe(1);
  });

  it("falls as it flies: aimed level it lands short of the wall, on the floor", async () => {
    const p = place();
    await p.hears(BO, shot(1, [4, 1.5, 0], [0, 0, -6]));
    await p.pass(1.2);
    const landed = p.play.info().things[0]!;
    expect(landed.state).toBe("stuck");
    expect(landed.at[1]).toBeCloseTo(0, 1);
    expect(landed.at[2]).toBeGreaterThan(-4.5);
  });

  it("passes through what isn't a thing to hit: a sky drawn from the inside", async () => {
    const p = place();
    // Straight up from Bo: only the sky is there, and it isn't solid.
    await p.hears(BO, shot(1, [4, 1.5, 0], [0, 38, 0]));
    await p.pass(1);
    expect(p.play.info().flying).toBe(1);
  });

  it("is taken only from where its sender is, only if their item sends it out, and only so many at once", async () => {
    const p = place();
    await p.hears(BO, shot(1, [0, 1.5, 20], [0, 0, -10]));
    await p.hears(BO, buildShot({ id: 2, name: "rocket", from: [4, 1.5, 0], velocity: [0, 0, -10], stick: 3 }));
    await p.hears(H("7"), shot(3, [4, 1.5, 0], [0, 0, -10]));
    expect(p.play.info().things).toEqual([]);
    // Thirty at once from one person: a burst is let through, and the rest are dropped unseen.
    const q = place();
    for (let i = 10; i < 40; i++) await q.hears(BO, shot(i, [4, 1.5, 0], [0, 2, -14]));
    expect(q.play.info().things.length).toBe(8);
  });
});

describe("in a world drawn by another engine", () => {
  it("looks for nothing itself: it says where each thing went, and stops it where that engine says it met something", async () => {
    const p = place({ deferred: true });
    await p.hears(BO, shot(1, [4, 1.5, 0], [0, 2, -14]));
    await p.pass(0.3);
    const first = p.play.snapshot();
    expect(first.things.length).toBe(1);
    const flying = first.things[0]!;
    expect(flying.state).toBe("flying");
    // A step to test, from where it was to where it is, and the model to draw it with.
    expect(flying.test!.b[2]).toBeLessThan(flying.test!.a[2]);
    expect(flying.model).toBe(H("b"));
    expect(flying.size).toEqual([0.02, 0.02, 0.09]);
    // The wall is there in this test's scene, and it is flown straight through: the shapes are the other engine's to know.
    await p.pass(0.6);
    expect(p.play.snapshot().things[0]!.state).toBe("flying");
    // That engine says a step met something, part of the way along it.
    const asked = p.play.snapshot().things[0]!.test!;
    p.play.met(flying.key, asked.step, 0.5, [4, 2.2, -9], "Wall/Mesh");
    await p.pass(0.1);
    const stuck = p.play.snapshot().things[0]!;
    expect([stuck.state, stuck.on, stuck.ref]).toEqual(["stuck", "world", "Wall/Mesh"]);
    expect(stuck.at).toEqual([4, 2.2, -9]);
    expect(stuck.test).toBeNull();
    // An answer about a step it never took, or about nothing, changes nothing.
    p.play.met(flying.key, 999, 0.5, [0, 0, 0]);
    p.play.met("nobody:7", 1, 0.5, [0, 0, 0]);
    expect(p.play.snapshot().things[0]!.at).toEqual([4, 2.2, -9]);
  });

  it("gives a long frame's flight as the curve it was, in short pieces, so a slow device finds the same landing", async () => {
    const p = place({ deferred: true });
    await p.hears(BO, shot(1, [4, 1.5, 0], [0, 2, -14]));
    await p.pass(0.1);
    // A frame as long as a struggling device draws: three tenths of a second.
    vi.advanceTimersByTime(300);
    p.play.update(0.3);
    const long = p.play.snapshot().things[0]!.test!;
    expect(long.via!.length).toBe(9);
    // Each is a place it really passed: it rose, and fell, between the two ends.
    const all = [long.a, ...long.via!, long.b];
    for (let i = 1; i < all.length; i++) expect(all[i]![2]).toBeLessThan(all[i - 1]![2]);
    const chordMiddle = (long.a[1] + long.b[1]) / 2;
    expect(long.via![4]![1]).toBeGreaterThan(chordMiddle + 0.05);
    // A frame of the usual length is one short piece, as before.
    vi.advanceTimersByTime(16);
    p.play.update(0.016);
    expect(p.play.snapshot().things[0]!.test!.via).toBeUndefined();
    // A meeting part of the way along the whole step lands it at that moment of its flight, wherever it is said to be.
    vi.advanceTimersByTime(300);
    p.play.update(0.3);
    const asked = p.play.snapshot().things[0]!.test!;
    p.play.met(p.play.snapshot().things[0]!.key, asked.step, 0.375, [4, 1.1, -7], "Floor");
    await p.pass(0.05);
    expect(p.play.snapshot().things[0]!.state).toBe("stuck");
    expect(p.play.snapshot().things[0]!.at).toEqual([4, 1.1, -7]);
  });

  it("gives its streak of light as points along its middle, and asks where the floor is once it lets go", async () => {
    const p = place({ deferred: true });
    await p.hears(BO, shot(1, [4, 1.5, 0], [0, 2, -14]));
    await p.pass(0.25);
    const trail = p.play.snapshot().trails[0]!;
    expect(trail.color).toBe("#35f0e0");
    expect(trail.points.length).toBeGreaterThan(8);
    // Bright at the thing, nothing at the far end, and running back the way it came.
    expect(trail.points[0]![3]).toBeGreaterThan(0.5);
    expect(trail.points.at(-1)![3]).toBeLessThan(0.05);
    expect(trail.points[0]![2]).toBeLessThan(trail.points.at(-1)![2]);
    const key = p.play.snapshot().things[0]!.key;
    p.play.met(key, p.play.snapshot().things[0]!.test!.step, 1, [4, 2, -5]);
    await p.pass(0.1);
    await p.pass(3.2);
    const falling = p.play.snapshot().things[0]!;
    expect([falling.state, falling.down]).toEqual(["falling", true]);
    p.play.floored(key, 0.5);
    expect(p.play.snapshot().things[0]!.down).toBe(false);
    await p.pass(1.5);
    // It came to rest on the floor that engine named, not the one this test's scene has.
    expect(p.play.snapshot().things).toEqual([]);
  });

  it("says how the visitor is, as numbers, for that engine to show in its own way", async () => {
    const p = place({ deferred: true });
    await p.hears(ADA, shot(1, [0, 1.4, 4.6], [0, 1, -14]));
    await p.pass(0.6);
    const own = p.play.snapshot().own;
    expect(own.health).toMatchObject({ value: 4, full: 5, down: false });
    expect(own.health.shown).toBeGreaterThan(0.5);
    expect(own.red).toBeGreaterThan(0);
  });
});

describe("a thing that reaches someone", () => {
  it("is decided by the person it reached: this visitor says so, and loses one of five", async () => {
    const p = place();
    // Ada, at (0, 5), sends one straight at the visitor, who stands at the middle.
    await p.hears(ADA, shot(1, [0, 1.4, 4.6], [0, 1, -14]));
    await p.pass(0.6);
    expect(p.play.info().taken).toBe(1);
    expect(p.play.health).toEqual({ value: 4, full: 5 });
    expect(p.told[0]).toMatch(new RegExp(`^hit:${ADA},1,`));
    expect(p.told[1]).toBe("st:health,4,5");
    // After a rest it is back, and they say that too.
    await p.pass(7);
    expect(p.play.health.value).toBe(5);
    expect(p.told.at(-1)).toBe("st:health,5,5");
  });

  it("reaches them once, though it is said twice and has come and gone before the second saying", async () => {
    const p = place();
    // From two steps away, and fast: it is on them, and gone, before the room says it a second time.
    const said = shot(1, [0, 1.4, 2.2], [0, 0, -30]);
    await p.hears(ADA, said);
    await p.pass(0.08);
    expect(p.play.info().taken).toBe(1);
    expect(p.play.info().things).toHaveLength(0);
    await p.hears(ADA, said);
    await p.pass(0.5);
    expect(p.play.info().taken).toBe(1);
    expect(p.play.health).toEqual({ value: 4, full: 5 });
    expect(p.told.filter((t) => t.startsWith("hit:"))).toHaveLength(1);
    // The next one they send is a new thing, and counts.
    await p.hears(ADA, shot(2, [0, 1.4, 2.2], [0, 0, -30]));
    await p.pass(0.2);
    expect(p.play.info().taken).toBe(2);
  });

  it("comes back one at a time after a rest, and all at once a little while after there was none left", async () => {
    const p = place();
    const at = (id: number) => p.hears(ADA, shot(id, [0, 1.4, 4.6], [0, 1, -14]));
    await at(1);
    await p.pass(0.5);
    await at(2);
    await p.pass(0.5);
    expect(p.play.health.value).toBe(3);
    // Nothing for four seconds; then one comes back after each second more.
    await p.pass(3.3);
    expect(p.play.health.value).toBe(3);
    await p.pass(1.8);
    expect(p.play.health.value).toBe(4);
    await p.pass(1.1);
    expect(p.play.health.value).toBe(5);
    // All five: nothing left, said to the room. While it is so, nothing more reaches them. Then it is all back.
    for (let id = 10; id < 15; id++) {
      await at(id);
      await p.pass(0.5);
    }
    expect(p.play.health.value).toBe(0);
    expect(p.told).toContain("st:health,0,5");
    const taken = p.told.filter((t) => t.startsWith("st:")).length;
    await at(20);
    await p.pass(0.5);
    expect(p.play.health.value).toBe(0);
    expect(p.told.filter((t) => t.startsWith("st:")).length).toBe(taken);
    await p.pass(2.4);
    expect(p.play.health.value).toBe(5);
    expect(p.told.at(-1)).toBe("st:health,5,5");
  });

  it("can't reach someone who has muted its sender's items, where items are only allowed", async () => {
    const p = place({ mutes: [ADA] });
    await p.hears(ADA, shot(1, [0, 1.4, 4.6], [0, 1, -14]));
    await p.pass(0.8);
    expect(p.play.info().taken).toBe(0);
    expect(p.told).toEqual([]);
    // And nothing of theirs is drawn at all.
    expect(p.play.info().things).toEqual([]);
  });

  it("reaches everyone where items are the game: there, nobody is out of their reach", async () => {
    const p = place({ rule: "play", mutes: [ADA] });
    await p.hears(ADA, shot(1, [0, 1.4, 4.6], [0, 1, -14]));
    await p.pass(0.8);
    expect(p.play.info().taken).toBe(1);
  });

  it("takes nothing an item this world's own lists refuse sends out, from anyone; and what they allow, as ever", async () => {
    // Every item but the blaster; only another maker's; only the blaster's maker but never the blaster: a block beats an allow.
    for (const lists of [{ items_refused: [blaster.id] }, { items_only: [H("7")] }, { items_only: [blaster.maker], items_refused: [blaster.id] }]) {
      const p = place({ lists });
      await p.hears(ADA, shot(1, [0, 1.4, 4.6], [0, 1, -14]));
      await p.pass(0.8);
      expect(p.play.info().things, JSON.stringify(lists)).toEqual([]);
      expect(p.play.info().taken).toBe(0);
      expect(p.told).toEqual([]);
    }
    for (const lists of [{ items_only: [blaster.maker] }, { items_only: [blaster.id] }, { items_refused: [H("7")] }]) {
      const p = place({ lists });
      await p.hears(ADA, shot(1, [0, 1.4, 4.6], [0, 1, -14]));
      await p.pass(0.8);
      expect(p.play.info().taken, JSON.stringify(lists)).toBe(1);
    }
  });

  it("does nothing at all in a place with no items", async () => {
    const p = place({ rule: "none" });
    await p.hears(ADA, shot(1, [0, 1.4, 4.6], [0, 1, -14]));
    await p.pass(0.8);
    expect(p.play.info().things).toEqual([]);
    expect(p.told).toEqual([]);
  });

  it("looks stuck to someone else at once, and drops off if they never say it reached them", async () => {
    const p = place();
    // Ada, at (0, 5), sends one at Bo, at (4, 0).
    const to = new THREE.Vector3(4, 1.3, 0).sub(new THREE.Vector3(0.4, 1.4, 4.5)).normalize().multiplyScalar(14);
    await p.hears(ADA, shot(1, [0.4, 1.4, 4.5], [to.x, to.y + 1.2, to.z]));
    await p.pass(0.5);
    expect(p.play.info().things[0]).toMatchObject({ state: "stuck", on: BO });
    await p.pass(0.6);
    expect(p.play.info().stuck).toBe(0);
  });

  it("stays on them once they say so, and they can say so only of a thing that really flew, once", async () => {
    const p = place();
    const to = new THREE.Vector3(4, 1.3, 0).sub(new THREE.Vector3(0.4, 1.4, 4.5)).normalize().multiplyScalar(14);
    await p.hears(ADA, shot(1, [0.4, 1.4, 4.5], [to.x, to.y + 1.2, to.z]));
    await p.pass(0.5);
    await p.hears(BO, buildHit({ by: ADA, id: 1, at: [0, 1.2, 0.2] }));
    await p.pass(1.5);
    expect(p.play.info().things[0]).toMatchObject({ state: "stuck", on: BO });
    // Of a thing nobody sent, nothing.
    await p.hears(BO, buildHit({ by: ADA, id: 99, at: [0, 1.2, 0.2] }));
    expect(p.play.info().things.length).toBe(1);
    expect(p.play.info().landed).toBe(0);
  });
});
