// The lines of a scene come at the same time for everybody, whatever their clocks say and however late they come.
import { Vector3 } from "three";
import { expect, it } from "vitest";
import type { WorldKit } from "../../shared/world.js";
import { PhysicsRoom, validPacket } from "../src/mechanics.js";
import type { Scene } from "../src/story-data.js";
import { lineLasts, OwnClock, StoryPlay } from "../src/story-play.js";
import { sceneCues, WorldPlay, type Point } from "../src/world-play.js";
import { cast, lab, MARLOW, SEVEN, people } from "./lab-scene.js";

const at = (id: number): Point | undefined => { const a = cast.find((v) => v.id === id); return a && { x: a.x / 1000, y: 0, z: a.z / 1000 }; };
const close = new Vector3(0, 1.6, 2), edge = new Vector3(0, 1.6, -5), far = new Vector3(0, 1.6, -20), pressed: Scene = { ...lab, when: "press" };
const alone = (scenes = [pressed]) => new StoryPlay(scenes, people, at);
const whole = (s: Scene = lab) => s.lines.reduce((t, l) => t + lineLasts(l.text, people.find((p) => p.id === l.by)!.voice.pace), 0);
const run = (p: StoryPlay, seconds: number, eye: Vector3) => { const said: number[] = []; for (let i = 0; i < Math.round(seconds * 50); i++) { p.step(0.02, eye); const n = p.speaking[0]?.index; if (n !== undefined && n !== said.at(-1)) said.push(n); } return said; };

it("gives every line the time that the kit's voice needs for it, and not much more", () => {
  // Seconds spoken, measured with the kit's voice: letters at pace 80, 100 and 125.
  const long = "Doctor, I would advise against that, because the reading is too high and the lamp above us has begun to swing about.";
  for (const [text, spoken] of [["The reading is too high.", 1.5], ["The reading is fine.", 1.3], ["Finally. Hold this.", 1.9], ["Doctor, I would advise against…", 2.3], [long, 6.9]] as const) {
    expect(lineLasts(text) - spoken, text).toBeGreaterThan(0.15);
    expect(lineLasts(text) - spoken, text).toBeLessThan(1.8);
  }
  expect(lineLasts(long, 80)).toBeGreaterThan(8.5);
});
it("alone it begins at once, says every line once, and lets everybody go", () => {
  const p = alone(); p.begin(0);
  expect([p.speaking[0]!.index, p.busy(SEVEN), p.busy(MARLOW), p.free(0)]).toEqual([0, true, true, false]);
  expect(run(p, whole() - 0.1, close)).toEqual([0, 1, 2, 3]);
  run(p, 0.3, close);
  expect([p.speaking, p.busy(SEVEN), p.free(0)]).toEqual([[], false, true]);
  expect(p.stood(SEVEN)).toBeCloseTo(whole(), 0);
});
it("stops at the next line when everybody has gone, goes on when somebody is back, and ends after a minute", () => {
  const p = alone(); p.begin(0);
  run(p, 0.5, close);
  expect(run(p, 20, far)).toEqual([0]);
  // Within earshot again, but not back with them.
  expect(run(p, 5, edge)).toEqual([]);
  expect([p.busy(SEVEN), run(p, 0.1, close)]).toEqual([true, [1]]);
  run(p, 30, far); expect(p.busy(SEVEN)).toBe(true);
  run(p, 40, far); expect(p.busy(SEVEN)).toBe(false);
});
it("who speaks looks at whom they speak to, or at the nearest person, and the others look at who speaks", () => {
  const friend = new Vector3(1, 1.6, 3.5), p = new StoryPlay([pressed], people, at, () => [["b", friend]]); p.begin(0);
  const looks = () => [SEVEN, MARLOW].map((id) => p.looks(id, close));
  expect([looks(), p.looks(9, close)]).toEqual([[MARLOW, SEVEN], undefined]);
  while (p.speaking[0]?.index !== 1) p.step(0.02, close);
  expect(looks()).toEqual([MARLOW, SEVEN]);
  while (p.speaking[0]?.index !== 2) p.step(0.02, close);
  expect(looks()).toEqual([MARLOW, friend]);
});
it("one hears only the nearest of two scenes", () => {
  const other: Scene = { id: 2, at: 9, when: "press", lines: [{ id: 1, by: 9, text: "Over here." }] }, places = new Map([[9, { x: 8, y: 0, z: 4 }]]);
  const p = new StoryPlay([pressed, other], people, (id) => places.get(id) ?? at(id)); p.begin(0); p.begin(1);
  expect([close, new Vector3(7, 1.6, 4), far].map((e) => p.heard(e)?.scene)).toEqual([0, 1, undefined]);
});

/** Pages in one room, a second of it at a time. Each packet takes `late` seconds. */
function pages(names: string[], late = 0.12) {
  const eyes = new Map(names.map((n) => [n, close.clone()])), here = new Set(names), sent: { to: string; from: string; at: number; packet: unknown }[] = [];
  let time = 0;
  const all = names.map((me, k) => {
    const room = { me: () => me, since: () => 1, members: () => [...here].filter((n) => n !== me).map((pubkey) => ({ pubkey })) };
    const others = () => [...eyes].filter(([n]) => n !== me && here.has(n)) as [string, Point][];
    const story = new StoryPlay([pressed], people, at, others), play = new WorldPlay(sceneCues({ cast, scenes: [pressed] }, at), story, undefined, others);
    const kit = { jukeboxChannel: () => room, say: (_: string, p: unknown) => { for (const to of here) if (to !== me) sent.push({ from: me, to, at: time + late, packet: JSON.parse(JSON.stringify(p)) }); return true; } };
    return { me, story, play, room: new PhysicsRoom(kit as unknown as WorldKit, "test", 0, undefined, undefined, undefined, play), dt: [0.02, 0.013, 0.031][k]!, due: 0 };
  });
  const by = Object.fromEntries(all.map((p) => [p.me, p]));
  const run = (seconds: number, each?: () => void) => {
    for (const end = time + seconds; time < end; time += 0.001) {
      for (let i = 0; i < sent.length; i++) if (sent[i]!.at <= time) { const [m] = sent.splice(i--, 1); if (here.has(m!.to) && here.has(m!.from)) { expect(validPacket(m!.packet, 0)).toBe(true); by[m!.to]!.room.receive(m!.from, m!.packet); } }
      for (const p of all) if (here.has(p.me) && (p.due += 0.001) >= p.dt) { p.room.tick(p.due, eyes.get(p.me)!, () => false, true); p.due = 0; }
      each?.();
    }
  };
  const along = (n: string) => { const s = by[n]!.story.speaking[0]; return s && pressed.lines.slice(0, s.index).reduce((t, l) => t + lineLasts(l.text, people.find((p) => p.id === l.by)!.voice.pace), 0) + s.at; };
  return { by, eyes, here, run, along };
}
const deciding = (r: ReturnType<typeof pages>) => [...r.here].find((n) => !r.by[n]!.room.following)!;
it("two pages show the same line within 0.3 seconds, and one who comes late joins in the middle", () => {
  const r = pages(["a", "b", "c"]); r.here.delete("c"); r.run(4);
  const h = deciding(r), g = h === "a" ? "b" : "a";
  r.by[g]!.play.press(0);
  let worst = 0, seen = 0;
  const compare = () => { const a = r.along("a"), b = r.along("b"); if (a !== undefined && b !== undefined && a > 0.1 && b > 0.1) { seen++; worst = Math.max(worst, Math.abs(a - b)); } };
  r.run(4.5, compare);
  expect(r.by[h]!.play.count(0)).toBe(1);
  r.here.add("c"); r.run(2.2, compare);
  expect(r.along("c")).toBeGreaterThan(1.5);
  expect(Math.abs(r.along("c")! - r.along(h)!)).toBeLessThan(0.3);
  expect([seen > 100, worst < 0.3]).toEqual([true, true]);
  r.run(12);
  expect(["a", "b", "c"].map((n) => [r.by[n]!.play.count(0), r.by[n]!.story.busy(SEVEN)])).toEqual([[1, false], [1, false], [1, false]]);
  expect(Math.abs(r.by.c!.story.stood(SEVEN) - r.by[h]!.story.stood(SEVEN))).toBeLessThan(0.05);
});
it("goes on with the same line when the one who decides leaves in the middle", () => {
  const r = pages(["a", "b"]); r.run(4);
  const h = deciding(r), g = h === "a" ? "b" : "a";
  r.by[h]!.play.press(0); r.run(4.2);
  const before = r.along(g)!;
  r.here.delete(h); r.run(1.5);
  expect(r.along(g)! - before).toBeCloseTo(1.5, 1);
  r.run(15);
  expect([r.by[g]!.play.count(0), r.by[g]!.story.busy(SEVEN), r.by[g]!.room.following]).toEqual([1, false, false]);
});
it("with others there, the first word comes after everybody has heard of it", () => {
  const p = new StoryPlay([pressed], people, at, () => [["b", close]]); p.begin(0);
  expect([run(p, 1.1, close), p.busy(SEVEN), run(p, 0.2, close)]).toEqual([[], true, [0]]);
});
it("somebody who walks around stands, and walks on from there, however late the word comes", () => {
  // `told`: how long they stood, as this page knows it by then.
  for (const lateness of [0, 1.1, -2]) {
    const c = new OwnClock(); let now = 1000, was = c.step(0.02, now, 0, false), step = 0;
    const walk = (seconds: number, busy: boolean, told: (t: number) => number) => { for (let i = 1; i <= seconds * 50; i++) { now += 0.02; const at = c.step(0.02, now, told(i * 0.02), busy); expect(at).toBeGreaterThanOrEqual(was); step = Math.max(step, at - was); was = at; } };
    walk(3, false, () => 0);
    // The other page stands already, and this one goes on until it hears of it.
    walk(Math.max(0, lateness), false, () => 0);
    const here = was, first = Math.max(0, lateness);
    walk(8, true, (t) => first + t);
    expect(was).toBe(here);
    // Or another page decides by now, and counted less.
    const stood = first + 8 + Math.min(0, lateness);
    walk(8, false, () => stood);
    expect(was).toBeCloseTo(now - stood, 1);
    // At a metre a second: less than three centimeters from one picture to the next.
    expect(step).toBeLessThan(0.03);
  }
});
it("begins once its first voice is there, for others too, and nobody takes back a word", () => {
  let there = false;
  const friend = new Vector3(1, 1.6, 3.5), make = (ready: () => boolean) => new StoryPlay([pressed], people, at, () => [["b", friend]], () => false, ready);
  const slow = make(() => there), quick = make(() => true), run = (p: StoryPlay, s: number) => { for (let i = 0; i < Math.round(s * 50); i++) p.step(0.02, friend); };
  slow.begin(0); quick.begin(0); run(slow, 1.5); run(quick, 1.5);
  expect([slow.waits(0), slow.busy(pressed.at), slow.speaking.length, quick.speaking[0]?.index]).toEqual([true, true, 0, 0]);
  quick.adopt(slow.state()); expect(quick.speaking[0]?.index).toBe(0);
  there = true; run(slow, 0.02); expect(slow.speaking[0]).toMatchObject({ index: 0 }); expect(slow.speaking[0]!.at).toBeLessThan(0.05);
  quick.adopt(slow.state()); expect(quick.speaking[0]?.index).toBe(0);
  there = false; const never = make(() => there); never.begin(0); run(never, 2.4); expect(never.waits(0)).toBe(true); run(never, 0.2); expect(never.speaking[0]?.index).toBe(0);
});
it("somebody with just a name says their lines without a voice, at the usual pace", () => {
  const named = people.map(({ voice, ...p }) => p), p = new StoryPlay([pressed], named, at);
  p.begin(0);
  const usual = lab.lines.reduce((t, l) => t + lineLasts(l.text), 0);
  expect(run(p, usual - 0.1, close)).toEqual([0, 1, 2, 3]);
  run(p, 0.3, close); expect(p.busy(SEVEN)).toBe(false);
});
