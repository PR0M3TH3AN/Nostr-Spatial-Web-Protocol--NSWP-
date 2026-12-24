/**
 * "Watch a house go up", under My Worlds → Performance tests: 20 seconds without building, 20 with a house going up, three
 * times each, and what that did to the pictures. It runs in Lantern Tarn, a world made for looking at: never in one of the
 * person's, and nothing it builds goes to the device. The result stays on the panel; nothing is sent.
 */
import type { WorldKit } from "../../shared/world.js";
import { Builder } from "./builder.js";
import type { Forge } from "./forge.js";
import type { Figure } from "./landing.js";
import type { Answer } from "./workshop.js";

export const tab = "forge-house-test";
export const TURN_MS = 20_000, TURNS = 3, LONGEST_MS = 180_000;
const EVERY_MS = 2200;

const cm = (v: number) => Math.round(v * 100) / 100, box = (finish: string, x: number, y: number, z: number, width: number, height: number, depth: number) => ({ shape: "Box", finish, x, y, z, width, height, depth });
const legs = (x: number, z: number, h: number) => [[-x, -z], [x, -z], [-x, z], [x, z]].map(([u, v]) => box("Iron", u!, Math.round(h / 2), v!, 30, h, 30));
const put = (kind: string, set: object) => ({ do: "place", kind, set });
/** The house, a few pieces at a time: room, floor and wall, fences, lamp, table and lantern, tree and sign. */
export const house = (x: number, z: number, y: number) => [
  [put("room", { x, z, w: 8, d: 6, h: 3, y, door: "+Z", style: "timber", roof: "gable", pitch: 40, trim: true, base: 0.5, blend: 1.5, openings: [{ wall: "+X", offset: 0, w: 1.6, h: 1.2, sill: 0.9 }, { wall: "-X", offset: 0, w: 1.6, h: 1.2, sill: 0.9 }] })],
  [put("floor", { x, z: z + 4.2, w: 4, d: 2, h: 0.2, y: cm(y - 0.25) }), put("wall", { from: [x - 1, z - 2.8], to: [x - 1, z], y, h: 2.6, thickness: 0.1 })],
  [put("wall", { from: [x - 6, z + 6], to: [x - 3, z + 6], y: cm(y - 0.3), h: 1.4 }), put("wall", { from: [x + 3, z + 6], to: [x + 6, z + 6], y: cm(y - 0.3), h: 1.4 })],
  [put("light", { x: x + 1, z, y: cm(y + 2.5), power: 80, range: 7, color: "#ffd9a0" })],
  [put("thing", { x: x + 1.5, z, y, size: 200, parts: [box("Enamel", 0, 370, 0, 600, 30, 400), ...legs(270, 170, 355)] }), put("thing", { x: x + 1.5, z, y: cm(y + 0.78), model: "lantern" })],
  [put("plant", { x: x + 7, z: z + 2, species: "oak", size: 60 }), put("sign", { x: x + 1.4, z: z + 3.05, y: cm(y + 1.7), w: 0.8, text: "A house" })],
];

/** The pictures of one kind of turn. */
export class Pictures {
  frames = 0; ms = 0; slow = 0; longest = 0;
  private last = 0;
  constructor(private hz: () => number) {}
  /** A turn begins: the gap since the last one is no picture. */
  begin() { this.last = 0; }
  frame(now: number) {
    const ms = now - this.last;
    if (this.last) { this.frames++; this.ms += ms; if (ms > 1500 / this.hz()) this.slow++; if (ms > this.longest) this.longest = ms; }
    this.last = now;
  }
  get fps() { return this.ms ? (this.frames * 1000) / this.ms : 0; }
}
/** What the test needs of the world it runs in. */
export interface Place {
  open(): Promise<boolean>;
  /** Somebody comes who can build. */
  come(): { run(command: string, input?: object): Promise<Answer>; figures: ReadonlyMap<string, Figure>; /** Don't wait for the headset any more. */ hurry(): void; gone(): void };
  /** Where the person stands. */
  at(): { x: number; z: number } | undefined;
  hz(): number;
}

export class WatchHouse {
  phase: "" | "opening" | "without" | "with" | "back" | "done" = "";
  turn = 0;
  readonly without: Pictures;
  readonly with: Pictures;
  figures: ReadonlyMap<string, Figure> = new Map();
  why = "";
  left = 0;
  private stopped = false;
  private began = 0;
  private now = 0;
  private waits: { until: number; go(): void }[] = [];
  constructor(private place: Place, private changed = () => {}) {
    this.without = new Pictures(place.hz);
    this.with = new Pictures(place.hz);
  }
  get running() { return this.phase !== "" && this.phase !== "done"; }
  stop() { this.stopped = true; this.builder?.hurry(); this.wake(); }
  private builder?: ReturnType<Place["come"]>;
  private wake() { for (const w of this.waits.splice(0)) w.go(); }
  /** Each frame. */
  frame(now: number) {
    this.now = now;
    if (this.phase === "without") this.without.frame(now);
    else if (this.phase === "with") this.with.frame(now);
    if (this.began && !this.stopped && now - this.began > LONGEST_MS) this.stop();
    for (let i = this.waits.length; i--; ) if (this.stopped || now >= this.waits[i]!.until) this.waits.splice(i, 1)[0]!.go();
  }
  private until(ms: number) { return this.stopped ? Promise.resolve() : new Promise<void>((go) => this.waits.push({ until: ms, go })); }
  private set(phase: WatchHouse["phase"]) { this.phase = phase; this.without.begin(); this.with.begin(); this.changed(); }

  async run(): Promise<void> {
    if (this.phase) return;
    this.set("opening");
    let builder: ReturnType<Place["come"]> | undefined, standing = "", n = 0;
    const back = async () => {
      if (!standing || !builder) return;
      // It has to go: somebody who stands in the way steps back sooner or later.
      for (let tries = 0; tries < 20; tries++) {
        const a = await builder.run("take_back", { id: "back" + ++n, job: standing });
        if (a.ok || !String(a.error).includes("later")) { if (a.ok) standing = ""; else this.why = String(a.error); return; }
      }
    };
    try {
      if (!await this.place.open()) throw Error("The world for this test didn't open.");
      builder = this.builder = this.place.come();
      this.figures = builder.figures;
      const spot = await this.free(builder.run);
      this.began = this.now;
      for (this.turn = 1; this.turn <= TURNS && !this.stopped; this.turn++) {
        this.set("without");
        await this.until(this.now + TURN_MS);
        if (this.stopped) break;
        this.set("with");
        const from = this.now;
        standing = "house " + this.turn;
        for (const steps of house(...spot)) {
          if (this.stopped) break;
          const next = this.now + EVERY_MS, a = await builder.run("build", { id: "b" + ++n, job: standing, steps });
          if (!a.ok) this.why = String(a.error);
          await this.until(next);
        }
        if (!this.stopped) await back();
        if (!this.stopped) await this.until(from + TURN_MS);
      }
    } catch (e) { this.why = e instanceof Error ? e.message : String(e); } finally {
      this.set("back");
      builder?.hurry();
      await back().catch(() => {});
      builder?.gone();
      this.began = 0;
      this.set("done");
    }
  }
  /** The nearest flat place that is free, some steps in front of them or round about. */
  private async free(run: (command: string, input: object) => Promise<Answer>): Promise<[number, number, number]> {
    const at = this.place.at() ?? { x: 0, z: 0 };
    for (let far = 12; far <= 72; far += 6) for (let k = 0; k < 8 && !this.stopped; k++) {
      const x = Math.round(at.x + far * Math.cos((k * Math.PI) / 4)), z = Math.round(at.z + far * Math.sin((k * Math.PI) / 4)), g = await run("ground", { x, z, w: 16, d: 16 });
      if (g.ok && g.free && !g.paintedNear && (g.highest as number) - (g.lowest as number) < 1.5) return [x, z, cm((g.highest as number) + 0.06)];
    }
    throw Error(this.stopped ? "Stopped." : "There is no free flat place near you. Walk somewhere more open and start again.");
  }
  /** In plain words, for the panel. */
  lines(): string[] {
    const say = (name: string, p: Pictures) => `${name}: ${Math.round(p.fps)} pictures a second, ${p.slow} of ${p.frames} came late, the longest took ${Math.round(p.longest)} ms.`;
    const parts = [...this.figures].sort((a, b) => b[1].most - a[1].most).slice(0, 4).map(([name, f]) => `${name} ${f.most.toFixed(1)}`);
    return [...(this.with.frames ? [say("Without building", this.without), say("With a house going up", this.with)] : []), ...(parts.length ? ["Longest pieces of building work in ms: " + parts.join(", ") + "."] : []), ...(this.why ? [this.why] : [])];
  }
}

/** The rows, and the test behind them. Returns what runs each frame. */
export function houseTest(kit: WorldKit, f: Forge) {
  const c = kit.controls;
  let test: WatchHouse | undefined;
  const place: Place = {
    async open() {
      if (!await f.openLantern?.()) return false;
      if (f.view.active) f.explore(true);
      return true;
    },
    come() {
      const b = new Builder(f, kit, "House test");
      b.landing.keeps = false;
      return { run: (command, input) => b.run(command, input), figures: b.landing.figures, hurry: () => { b.waits = false; }, gone: () => b.gone() };
    },
    at: () => f.standing,
    hz: () => kit.editorXR?.()?.getSession()?.frameRate ?? 60,
  };
  const start = () => { test = new WatchHouse(place, () => c.add()); void test.run().then(() => { c.say(test!.why || "The house test is done. The result is in the Forge menu."); c.signal("show:" + tab); }); };
  const idle = () => !test?.running, done = () => test?.phase === "done";
  // Its row stands beside the other tests (worlds.ts).
  f.houseTest = () => { if (idle()) start(); };
  c.addSection({ id: tab, label: "Watch a house go up", icon: "raise" });
  c.add(
    { id: "fg-house-now", section: tab, kind: "line", label: () => test?.phase === "with" ? `A house goes up, ${test.turn} of ${TURNS}. Look and walk as you like.` : test?.phase === "without" ? `Nothing is built for 20 seconds, ${test.turn} of ${TURNS}. Look and walk as you like.` : "One moment…", hidden: idle, act() {} },
    { id: "fg-house-stop", section: tab, icon: "close", label: "Stop", hidden: idle, act: () => test?.stop() },
    ...[0, 1, 2, 3].map((i) => ({ id: "fg-house-result-" + i, section: tab, kind: "line" as const, label: () => (done() ? test!.lines()[i] ?? "" : ""), hidden: () => !done() || !test!.lines()[i], act() {} })),
    { id: "fg-house-again", section: tab, label: "Start over", hidden: () => !done(), act: start },
    { id: "fg-house-back", section: tab, label: "Back to your world", hidden: () => !done(), act() { test = undefined; c.add(); f.leaveTest?.(); } },
  );
  return (now: number) => test?.frame(now);
}
