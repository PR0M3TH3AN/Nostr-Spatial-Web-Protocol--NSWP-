// What is placed in a world begins once for everybody in it, whoever set it off and whoever decides.
import { Vector3 } from "three";
import { expect, it } from "vitest";
import type { WorldKit } from "../../shared/world.js";
import { Circuits } from "../src/circuits.js";
import { PhysicsRoom, validPacket } from "../src/mechanics.js";
import { defaults, type Sign } from "../src/signs.js";
import { sceneCues, validPlay, WorldPlay, type Cue, type Point } from "../src/world-play.js";
import { cast, lab, MARLOW, SEVEN } from "./lab-scene.js";

const spot = { x: 10, y: 0, z: 0 }, far = new Vector3(40, 1.6, 0), close = new Vector3(8, 1.6, 0);
const cue = (when: Cue["when"], more: Partial<Cue> = {}): Cue => ({ id: when, when, at: () => spot, ...more });
/** Pages in one room, each with its own clock. `say(a, b)`: a's last packet reaches b. */
function pages(cues: Cue[], names = ["a", "b"]) {
  const eyes = new Map<string, Vector3>(names.map((n) => [n, far.clone()])), here = new Set(names);
  const page = (me: string) => {
    let packet: any, said = 0;
    const room = { me: () => me, since: () => 1, members: () => [...here].filter((n) => n !== me).map((pubkey) => ({ pubkey })) };
    const kit = { jukeboxChannel: () => room, say: (_: string, p: unknown) => { packet = p; said++; return true; } };
    const signals = new Circuits(), begun: number[] = [], busy = new Set<number>();
    signals.configure([{ ...defaults, id: "aaaaaaaaaaab", channel: 3, action: "toggle", hold: true } as unknown as Sign]);
    const play = new WorldPlay(cues, { free: (i) => !busy.has(i), begin: (i) => void begun.push(i) }, (ch) => signals.active(ch),
      () => [...eyes].filter(([n]) => n !== me && here.has(n)) as [string, Point][]);
    const peer = new PhysicsRoom(kit as unknown as WorldKit, "test", 0, undefined, undefined, signals, play);
    return { me, peer, play, signals, begun, busy, get packet() { return packet; }, get said() { return said; },
      tick: (n = 1) => { for (let i = 0; i < n; i++) peer.tick(0.05, eyes.get(me)!, (ch) => signals.active(ch), true); } };
  };
  const all = names.map(page), by = Object.fromEntries(all.map((p) => [p.me, p]));
  const say = (from: string, to: string) => { if (by[from]!.packet) by[to]!.peer.receive(from, JSON.parse(JSON.stringify(by[from]!.packet))); };
  /** Seconds in which every packet arrives, but for those that `lost` names. */
  const run = (seconds: number, lost: (from: string, to: string) => boolean = () => false) => {
    for (let i = 0; i < seconds * 20; i++) for (const p of all) {
      if (!here.has(p.me)) continue;
      const before = p.said;
      p.tick();
      if (p.said !== before) for (const o of all) if (o !== p && here.has(o.me) && !lost(p.me, o.me)) say(p.me, o.me);
    }
  };
  return { by, eyes, here, run };
}
const counts = (r: ReturnType<typeof pages>, i = 0) => Object.values(r.by).map((p) => p.play.count(i));
const begun = (r: ReturnType<typeof pages>) => Object.values(r.by).flatMap((p) => p.begun.map((i) => p.me + i));
const host = (r: ReturnType<typeof pages>) => Object.values(r.by).find((p) => r.here.has(p.me) && !p.peer.following)!.me;

it("begins alone: near once, right away once, a signal each time it turns on, a press each time", () => {
  const on = new Set<number>([5]), got: number[] = [];
  const p = new WorldPlay([cue("near"), cue("start"), cue("signal", { channel: 5 }), cue("press")], { free: () => true, begin: (i) => got.push(i) }, (ch) => on.has(ch));
  const step = (at = far) => { p.step(0.1, at); return got.splice(0); };
  // What was on before anybody came doesn't turn on.
  expect([step(), step()]).toEqual([[1], []]);
  expect(p.press(2)).toBe(false);
  on.delete(5); step(); on.add(5);
  expect([step(), step()]).toEqual([[2], []]);
  expect([step(close), step(close), step(), step(close)]).toEqual([[0], [], [], []]);
  for (const i of [3, 3, 0, 1, 2]) { expect(p.press(i)).toBe(true); expect(step()).toEqual([i]); }
  // On the floor above it isn't near.
  const above = new WorldPlay([cue("near")], { free: () => true, begin: (i) => got.push(i) });
  above.step(0.1, { x: 10, y: 5.2, z: 0 }); expect(got).toEqual([]);
});
it("waits its turn while its speaker is busy, and a press on what is playing does nothing", () => {
  const got: number[] = [], on = new Set<number>(); let free = false;
  const p = new WorldPlay([cue("near"), cue("signal", { channel: 5 })], { free: () => free, begin: (i) => got.push(i) }, (ch) => on.has(ch));
  p.step(0.1, close); on.add(5); p.step(0.1, close); on.delete(5);
  for (let i = 0; i < 200; i++) p.step(0.1, close);
  expect([got, p.press(0)]).toEqual([[], false]);
  free = true; p.step(0.1, far); p.step(0.1, far);
  expect(got.sort()).toEqual([0, 1]);
});
it("in a room only one page begins it, and both count it", () => {
  const r = pages([cue("near"), cue("start"), cue("press")]);
  r.run(4);
  expect([counts(r, 0), counts(r, 1)]).toEqual([[0, 0], [1, 1]]);
  const h = host(r), g = h === "a" ? "b" : "a";
  r.eyes.get(g)!.copy(close); r.run(3);
  expect(counts(r)).toEqual([1, 1]);
  expect(r.by[g]!.play.press(2)).toBe(true); r.run(3);
  expect(counts(r, 2)).toEqual([1, 1]);
  r.by[g]!.play.press(2); r.run(3);
  expect(counts(r, 2)).toEqual([2, 2]);
  expect(begun(r)).toEqual([1, 0, 2, 2].map((i) => h + i));
});
it("asks again until it is seen: lost packets delay it, and never double it", () => {
  const r = pages([cue("near"), cue("press")]);
  r.run(4);
  const h = host(r), g = h === "a" ? "b" : "a";
  let n = 0;
  r.eyes.get(g)!.copy(close); r.by[g]!.play.press(1);
  // Two of the asks are lost, then two of the answers.
  r.run(8, (from) => (from === g ? n++ < 2 : r.by[h]!.begun.length > 0 && r.by[h]!.play.count(1) > 0 && n++ < 6));
  expect(begun(r).sort()).toEqual([h + 0, h + 1]);
  r.run(3);
  expect([counts(r, 0), counts(r, 1)]).toEqual([[1, 1], [1, 1]]);
});
it("counts a guest who really was there, not one who only says so", () => {
  const r = pages([cue("near"), cue("press")]);
  r.run(4);
  const h = host(r), g = h === "a" ? "b" : "a", tell = (asks: [number, number][]) => r.by[h]!.play.request(g, { round: 0, asks });
  tell([[0, 0], [1, 0]]); r.run(1);
  expect(begun(r)).toEqual([]);
  // Running past: gone again by the time the packet comes.
  r.eyes.get(g)!.copy(close); r.run(0.4); r.eyes.get(g)!.copy(far); r.run(2);
  expect(begun(r)).toEqual([h + 0]);
  r.run(4); tell([[1, 0]]); r.run(1);
  expect(begun(r)).toEqual([h + 0]);
  // One that walks along with each visitor is always there.
  const along = pages([cue("press", { at: () => "with" })]);
  along.run(4); along.by[host(along) === "a" ? "b" : "a"]!.play.press(0); along.run(2);
  expect(counts(along)).toEqual([1, 1]);
});
it("a guest's button turns it on once, also one held for less than a packet", () => {
  const r = pages([cue("signal", { channel: 5 }), cue("signal", { channel: 3 })]);
  r.run(4);
  const h = host(r), g = h === "a" ? "b" : "a", s = r.by[g]!.signals;
  s.send(5, true); r.run(4);
  expect(begun(r)).toEqual([h + 0]);
  s.send(5, false); r.run(3); s.send(5, true); r.run(3);
  expect(begun(r)).toEqual([h + 0, h + 0]);
  s.press({ ...defaults, id: "aaaaaaaaaaab", channel: 3, action: "toggle", hold: true } as unknown as Sign);
  r.run(0.1); s.release(); r.run(4);
  expect(begun(r)).toEqual([h + 0, h + 0, h + 1]);
});
it("whoever decides next goes on, and one who comes later starts nothing again", () => {
  const r = pages([cue("near"), cue("start"), cue("signal", { channel: 5 }), cue("press")], ["a", "b", "c"]);
  r.here.delete("c");
  r.run(4);
  const h = host(r), g = h === "a" ? "b" : "a";
  r.eyes.get(h)!.copy(close); r.by[h]!.signals.send(5, true); r.run(3);
  r.eyes.get(g)!.copy(close); r.here.add("c"); r.eyes.get("c")!.copy(close); r.run(4);
  const before = begun(r);
  expect(before.sort()).toEqual([h + 0, h + 1, h + 2]);
  // Pressed just as the one who decides goes: it isn't lost with them.
  r.by[g]!.play.press(3); r.here.delete(h); r.run(8);
  const next = host(r);
  expect(next).not.toBe(h);
  expect(begun(r).filter((v) => !before.includes(v))).toEqual([next + 3]);
  expect([...r.here].map((n) => [0, 1, 2, 3].map((i) => r.by[n]!.play.count(i)))).toEqual([[1, 1, 1, 1], [1, 1, 1, 1]]);
});
it("starts again for everybody, at most every few seconds, and not for one who still stands on it", () => {
  const got: number[] = [], p = new WorldPlay([cue("near", { restarts: true, reach: 1 }), cue("start")], { free: () => true, begin: (i) => got.push(i) });
  const on = { ...spot, y: 1.6 }, step = (at: Point, n = 1) => { for (let i = 0; i < n; i++) p.step(0.1, at); return p.snapshot()!.round; };
  step(far); expect([step(on), step(on, 100)]).toEqual([1, 1]);
  step(far); expect(step(on)).toBe(2);
  step(far); expect([step(on, 20), step(on, 20)]).toEqual([2, 3]);
  expect(got).toEqual([1, 1, 1, 1]);
  const r = pages([cue("near", { restarts: true, reach: 1 }), cue("start"), cue("press")]);
  r.run(4);
  const h = host(r), g = h === "a" ? "b" : "a";
  r.by[h]!.play.press(2); r.eyes.get(g)!.set(10, 1.6, 0); r.run(5);
  expect(Object.values(r.by).map((v) => (v.play as unknown as { round: number }).round)).toEqual([1, 1]);
  expect([counts(r, 1), counts(r, 2)]).toEqual([[1, 1], [0, 0]]);
});
it("reads only what it says itself, and leaves the rest of the packet alone", () => {
  for (const good of [{ round: 0 }, { round: 3, runs: [0, 255] }, { round: 0, asks: [[0, 0], [31, 255]] }, { round: 0, later: 1 }]) expect(validPlay(good as never)).toBe(true);
  for (const bad of [null, {}, { round: -1 }, { round: 0, runs: [256] }, { round: 0, runs: Array(33).fill(0) }, { round: 0, asks: [[32, 0]] }, { round: 0, asks: [[0]] }, { round: 0, asks: "all" }]) expect(!!validPlay(bad as never)).toBe(false);
  const r = pages([cue("near")]); r.run(3);
  expect(validPacket(r.by[host(r)]!.packet, 0)).toBe(true);
  expect(validPacket({ ...r.by[host(r)]!.packet, play: { round: "x" } }, 0)).toBe(false);
});
it("a world's scenes start at their character, wherever it is by then", () => {
  const where = new Map<number, Point>([[SEVEN, { x: 1, y: 0, z: 2 }], [MARLOW, spot]]);
  const cues = sceneCues({ cast, scenes: [lab, { ...lab, id: 2, at: MARLOW, when: "signal", channel: 4 }, { ...lab, id: 3, at: 99 }] }, (id) => where.get(id));
  expect(cues.map((c) => [c.id, c.when, c.channel, c.at()])).toEqual([["scene-1", "near", undefined, { x: 1, y: 0, z: 2 }], ["scene-2", "signal", 4, spot]]);
});
