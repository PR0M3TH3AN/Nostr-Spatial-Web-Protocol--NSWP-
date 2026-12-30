/**
 * "Watch a house go up", under My Worlds with `?tests=all`: 20 seconds without building, 20 with a house going up, three
 * times each, and what that did to the pictures. It runs in Bellwater, a large world of ours: never in one of the person's,
 * and nothing it builds goes to the device. The result stands on the panel and goes to BitPulse like the other tests'.
 */
import { testSettings, type TestSettings } from "./test-settings.js";
import type { WorldKit } from "../../shared/world.js";
import { Builder } from "./builder.js";
import { defaultEntrance, type Spawn } from "./entities.js";
import type { Forge } from "./forge.js";
import { HeadsetLoad } from "./headset-load.js";
import { speedTests } from "./speed-flag.js";
import { houses } from "./speed-drivers.js";
import { houseReport } from "./house-report.js";
import { houseVerdict } from "./house-verdict.js";
import type { Figure } from "./landing.js";
import { checked } from "./library.js";
import { canSend, keep, ranAs, send, status, type Result } from "./outbox.js";
import { PictureWatch } from "./run-picture.js";
import { goesWhere, shareSwitch, sharing } from "./share-tests.js";
import { sessionOf } from "./test-readout.js";
import { stateRoot } from "./voxel/recipe.js";
import type { Answer } from "./workshop.js";

export const tab = "forge-house-test";
/** Where the house goes up in Bellwater, in metres: free and flat (test/around.test.ts looks). They stand so far in front of it. */
export const PLACE = [0, -72] as const, BEFORE = 14;
/** No long picture for so long, and the opening is over. */
const CALM_MS = 3000;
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

/** Where they may stand to look at a place: in front of it first, then round it, 10 to 20 m away and always facing it. */
export function* views([x, z]: readonly [number, number]): Generator<Spawn> {
  for (const far of [BEFORE, 17, 11, 20]) for (const turn of [0, 30, -30, 60, -60, 90, -90, 135, -135, 180]) {
    const a = (turn * Math.PI) / 180;
    yield { ...defaultEntrance, x: Math.round((x + far * Math.sin(a)) * 1000), z: Math.round((z + far * Math.cos(a)) * 1000), yaw: (turn + 360) % 360 };
  }
}

/** The pictures of one kind of turn. */
/** A picture is late after so many refreshes. The large places draw 45 to 49 pictures a second as they are, so a wait of two or three says nothing. */
export const LATE = 3.5;
export class Pictures {
  frames = 0; ms = 0; slow = 0; longest = 0;
  private last = 0;
  constructor(private hz: () => number | null) {}
  /** A turn begins: the gap since the last one is no picture. */
  begin() { this.last = 0; }
  frame(now: number) {
    const ms = now - this.last;
    if (this.last) { this.frames++; this.ms += ms; if (ms > (LATE * 1000) / (this.hz() ?? 72)) this.slow++; if (ms > this.longest) this.longest = ms; }
    this.last = now;
  }
  get fps() { return this.ms ? (this.frames * 1000) / this.ms : 0; }
}
/** What the test needs of the world it runs in. */
export interface Place {
  /** Opens the world and sets them down before the place. Words when it can't be measured there. */
  open(signal?: AbortSignal): Promise<string | undefined>;
  /** Somebody comes who can build. */
  come(): { run(command: string, input?: object): Promise<Answer>; figures: ReadonlyMap<string, Figure>; /** Go on though nobody sees it. */ hurry(): void; gone(): void };
  /** Where the house goes up. */
  at: readonly [number, number];
  /** The refresh rate, or null where it isn't known. */
  hz(): number | null;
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
  /** All its turns came to their end, and nothing went wrong. */
  get whole() { return this.phase === "done" && !this.stopped && !this.why; }
  get running() { return this.phase !== "" && this.phase !== "done"; }
  get stopping() { return this.stopped; }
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

  async run(signal?: AbortSignal): Promise<void> {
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
      const no = await this.place.open(signal);
      if (no) throw Error(no);
      if (this.stopped) return;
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
      this.verdict = this.judged();
      this.set("done");
    }
  }
  /** The place itself, and its height. Never another one: they have been set down before this one. */
  private async free(run: (command: string, input: object) => Promise<Answer>): Promise<[number, number, number]> {
    const [x, z] = this.place.at, g = await run("ground", { x, z, w: 16, d: 16 });
    if (g.ok && g.free && !g.paintedNear && (g.highest as number) - (g.lowest as number) < 1.5) return [x, z, cm((g.highest as number) + 0.06)];
    throw Error("The place for the house isn't free and flat. Nothing was measured.");
  }
  /** What it says, in one line. Nothing where nothing was measured. Worked out once, at the end: the refresh rate goes with the headset. */
  private verdict: string[] = [];
  private judged(): string[] {
    if (!this.with.frames) return [];
    if (this.stopped || this.why) return [this.why ? "No answer: something went wrong." : "No answer: it was stopped before its end."];
    const of = ({ frames, fps, slow, longest }: Pictures) => ({ frames, fps, late: slow, longest });
    return [houseVerdict(of(this.without), of(this.with), this.place.hz()).line];
  }
  /** In plain words, for the panel: what it says, then the figures. */
  lines(): string[] {
    const say = (name: string, p: Pictures) => `${name}: ${Math.round(p.fps)} pictures a second, ${p.slow} of ${p.frames} late, the longest took ${Math.round(p.longest)} ms.`;
    const parts = [...this.figures].sort((a, b) => b[1].most - a[1].most).slice(0, 4).map(([name, f]) => `${name} ${f.most.toFixed(1)}`);
    return [...this.verdict, ...(this.with.frames ? [say("Without building", this.without), say("With a house going up", this.with)] : []), ...(parts.length ? ["Longest pieces of building work in ms: " + parts.join(", ") + "."] : []), ...(this.why ? [this.why] : [])];
  }
}

const minutes = "For 20 seconds nothing is built, then for 20 a house goes up, three times each. With the opening it takes about three minutes.";
/** Where one looks changes the number of pictures more than the building does. */
const stay = "Once there, stay where you are and look at the place, all six times.";
const where = `It runs in Bellwater, a large world of ours. Start takes you there and sets you down ${BEFORE} metres in front of the place where the house goes up. ${stay} You can stop it in the Forge menu at any time. At the end the house is gone, you stay where you are, and nothing of it is saved.`;

/** The rows, and the test behind them. Returns what runs each frame. */
export function houseTest(kit: WorldKit, f: Forge) {
  const c = kit.controls;
  let test: WatchHouse | undefined, asked = false, finished: Result | undefined;
  let load = new HeadsetLoad(), lent: TestSettings | undefined, picture: PictureWatch | undefined;
  /** Waits until they stand there, the ground round them has its detail, and the pictures of the opening are over: those would count as "nothing built". */
  let coming: { x: number; z: number; until: number; calm: number; last: number; go(there: boolean): void } | undefined;
  const arrived = ({ x, z }: Spawn) => new Promise<boolean>(resolve => {
    const go = (there:boolean) => {
      clearTimeout(timer);
      if (coming?.go === go) coming = undefined;
      resolve(there);
    };
    // Headset removal can halt the frame clock just before arrival.
    const timer = setTimeout(() => go(false),30_000);
    coming = { x:x/1000, z:z/1000, until:performance.now()+30_000, calm:performance.now(), last:Infinity, go };
  });
  const place: Place = {
    at: PLACE,
    async open(signal) {
      let spot: Spawn | undefined;
      const land = () => !test?.stopping && !signal?.aborted && !!(spot = f.arriveAt(views(PLACE)));
      // Bellwater itself, just as it opens: they are taken to the place by their own press. Anything else opens it, and arrives there.
      const here = f.recipe().boundsMm[3] === 320_000 && !f.stream && !f.published && f.root === await stateRoot(checked((await import("./stress640.js")).stressWorld640()));
      if (signal?.aborted) return "Stopped.";
      if (here) land();
      else if (!await f.openBellwater?.({ x: PLACE[0], z: PLACE[1] + BEFORE, land, ...(signal ? {signal} : {}) })) return "Bellwater didn't open. Nothing was measured.";
      if (test?.stopping || signal?.aborted) return "Stopped.";
      if (!spot) return "There is no clear, flat ground to stand on before the place. Nothing was measured.";
      // Another map may have opened. Detail that gives way is part of what this one shows.
      lent = testSettings(kit, f, { detail: false });
      void lent.rate();
      if (!await arrived(spot)) return "You couldn't be set down before the place. Nothing was measured.";
      load.start();
      picture = new PictureWatch(kit.editorXR?.(), f.tileSmoothing);
      return;
    },
    come() {
      const b = new Builder(f, kit, "House test"), restore = f.undoMark();
      b.landing.keeps = false;
      return { run: (command, input) => b.run(command, input), figures: b.landing.figures, hurry: () => { b.waits = false; }, gone: () => { b.gone(); restore(); } };
    },
    hz: () => kit.editorXR?.()?.getSession()?.frameRate || null,
  };
  /** Said only when it didn't go: that it went stands on the panel. */
  const deliver = async (r: Result) => { if (await send(r, () => c.add()) !== "sent" && r === finished) c.say(status(r)); };
  const start = async (automatic?: AbortSignal) => {
    asked = false;
    finished = undefined;
    const mine = test = new WatchHouse(place, () => c.add()), xr = f.inXR;
    const reading = load = new HeadsetLoad();
    await mine.run(automatic);
    // Read while they still hold, and theirs again before anything else can go wrong.
    const settings = lent?.word, hz = place.hz(), seen = picture;
    seen?.look();
    picture = undefined;
    void lent?.release();
    lent = undefined;
    const worked = await reading.end(), session = sessionOf(true) as "xr" | "xr-emulated";
    // Half in a headset and half on a screen says nothing of either.
    const body = mine.whole && xr && f.inXR ? houseReport({ ran: ranAs(session), load: worked, session, hz, without: mine.without, with: mine.with, figures: mine.figures, settings, picture: seen?.shown(reading.vr) }) : undefined;
    if (body && test === mine) {
      finished = { own: true, body, load: worked, state: sharing.on ? "unconfirmed" : "off" };
      keep(finished);
    }
    c.add();
    if (!automatic) {
      c.say(mine.why || "The house test is done. The result is in the Forge menu.");
      c.signal("show:" + tab);
    }
    if (finished?.state === "unconfirmed") await deliver(finished);
  };
  const idle = () => !test?.running, done = () => !asked && test?.phase === "done", result = () => done() && !!finished;
  if (speedTests) houses.set(f,async signal => {
    if (signal.aborted || !idle()) return;
    const stop = () => { test?.stop(); coming?.go(false); };
    signal.addEventListener("abort",stop,{once:true});
    try {
      await start(signal);
      if (test?.whole) return { answer: test.lines()[0] ?? "", result: finished };
    } finally {
      signal.removeEventListener("abort",stop);
      test = finished = undefined;
    }
  });
  const begin = () => { if (idle()) { kit.closeEditor?.(); void start(); } };
  // Its row stands beside the other tests (worlds.ts).
  f.houseTest = () => { if (!idle()) return; asked = true; c.add(); c.signal("show:" + tab); };
  const line = (id: string, label: () => string, hidden: () => boolean) => ({ id: "fg-house-" + id, section: tab, kind: "line" as const, label, hidden, act() {} });
  c.addSection({ id: tab, label: "Watch a house go up", icon: "raise" });
  c.add(
    line("what", () => minutes, () => !asked),
    line("where", () => where, () => !asked),
    line("goes", () => goesWhere, () => !asked || !f.inXR),
    line("stays", () => "On a screen the result only stands here. In a headset it goes to BitPulse by itself.", () => f.inXR || !(asked || done())),
    shareSwitch(kit, "fg-house-share", tab, () => !asked || !f.inXR),
    { id: "fg-house-start", section: tab, icon: "play", tone: "primary", label: "Start", hidden: () => !asked, act: begin },
    { id: "fg-house-not", section: tab, label: "Not now", hidden: () => !asked, act() { asked = false; c.add(); } },
    line("now", () => test?.phase === "with" ? `A house goes up, ${test.turn} of ${TURNS}. Stay where you are and look at the place.` : test?.phase === "without" ? `Nothing is built for 20 seconds, ${test.turn} of ${TURNS}. Stay where you are and look at the place.` : "One moment…", idle),
    { id: "fg-house-stop", section: tab, icon: "close", label: "Stop", hidden: idle, act: () => { test?.stop(); coming?.go(false); } },
    line("status", () => (finished ? status(finished) : ""), () => !result()),
    { id: "fg-house-send", section: tab, label: () => (finished?.state === "off" ? "Send this one" : "Send again"), hidden: () => !result() || !canSend(finished!), act: () => void deliver(finished!) },
    ...[0, 1, 2, 3, 4].map((i) => line("result-" + i, () => (done() ? test!.lines()[i] ?? "" : ""), () => !done() || !test!.lines()[i])),
    { id: "fg-house-again", section: tab, label: "Start over", hidden: () => !done(), act: begin },
    { id: "fg-house-back", section: tab, label: "Back to your world", hidden: () => !done(), act() { test = undefined; c.add(); f.leaveTest?.(); } },
  );
  return (now: number) => {
    if (coming) {
      const at = f.standing, there = !!at && Math.hypot(at.x - coming.x, at.z - coming.z) < 2, time = performance.now();
      if (!there || !f.ready || f.settling || time - coming.last > 250) coming.calm = time;
      coming.last = time;
      if (time - coming.calm > CALM_MS || time > coming.until) coming.go(there);
    }
    picture?.frame(now);
    test?.frame(now);
  };
}
