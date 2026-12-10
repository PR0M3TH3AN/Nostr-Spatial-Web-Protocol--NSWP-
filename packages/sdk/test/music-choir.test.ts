import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { docentFileNow, resetDocentFiles, setDocentFile } from "../src/docent.js";
import { insideTorso } from "../src/docent-walk.js";
import { Choir, LONG_REST, PLAYER_LOUDNESS, SATB_LAYOUT, SINGER_LEVEL, type Performance, type Performer, type Syllable } from "../src/music.js";
import { docentForTests } from "./docent-file.js";
import type { HeldPart } from "../src/music-windows.js";

/**
 * The choir on the kit's own Docents (nswp-sdk/music, NSWP-18), from a work made here by hand: two sopranos singing a
 * line of Thomas Ken's Doxology (1674, in the public domain) on made-up notes, and an organ holding chords under them;
 * and a second work with a tenor in it, whose performers wait on this stage through the first. No sound is made: the
 * clock is a stand-in for the page's audio, which a test has none of.
 */
let file: Awaited<ReturnType<typeof docentForTests>>;
beforeAll(async () => {
  file = await docentForTests();
});
afterEach(() => resetDocentFiles());

function singer(id: string, seed: number): Performer {
  const words = ["Praise", "God", "from", "whom", "all", "bless", "ings", "flow"];
  const notes: [number, number, number][] = [];
  const syllables: Syllable[] = [];
  words.forEach((w, i) => {
    const t = 0.5 + i;
    notes.push([t, 0.9, 64 + i]);
    syllables.push({ text: w, vowel: ["e", "a", "o", "u", "i", "e", "i", "o"][i]!, start: t, end: t + 0.9, wordEnd: w !== "bless", phraseEnd: i === 7, stress: i % 2 ? 0 : 1 });
  });
  return { id, notes, syllables, seed };
}
const organNotes: [number, number, number][] = [0, 2, 4, 6].flatMap((t) => [[t, 2, 48], [t, 2, 55], [t, 2, 64]] as [number, number, number][]);
const work: Performance = {
  format: "nswp-performance/0.1",
  work: { id: "doxology", title: "Doxology", composer: "", credits: [{ role: "text", title: "Thomas Ken, 1674", license: "public domain" }] },
  seconds: 9,
  timeline: { beatsPerBar: 4, barStarts: [0, 4, 8], tempo: [[0, 0, 1]] },
  parts: [
    { id: "S", label: "Soprano", kind: "singer", sound: "soprano", performers: [singer("S1", 1101), singer("S2", 1202)] },
    { id: "organ", label: "Organ", kind: "instrument", sound: "church-organ", performers: [{ id: "organ", notes: organNotes, syllables: [] }] },
  ],
};
const other: Performance["parts"][number] = { id: "T", label: "Tenor", kind: "singer", sound: "tenor", performers: [singer("T1", 3101)] };

/** A page's AudioBuffer, made up: samples and a rate. */
class madeUpBuffer {
  readonly sampleRate: number;
  readonly length: number;
  private readonly data: Float32Array;
  constructor(o: { length: number; sampleRate: number }) {
    this.sampleRate = o.sampleRate;
    this.length = o.length;
    this.data = new Float32Array(o.length);
  }
  getChannelData() {
    return this.data;
  }
}

/** A stand-in for the page's audio: a clock a test sets, and nodes that do nothing. */
function clock(): BaseAudioContext & { currentTime: number } {
  const any = (): unknown => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : k === "then" ? undefined : any()), apply: () => any(), set: () => true });
  return new Proxy({ currentTime: 0 } as Record<string | symbol, unknown>, { get: (t, k) => (k in t ? t[k] : any()), set: (t, k, v) => ((t[k] = v), true) }) as unknown as BaseAudioContext & { currentTime: number };
}

const eyes = { at: new THREE.Vector3(0, 1.6, 6), forward: new THREE.Vector3(0, 0, -1) };
const run = (choir: Choir, seconds: number, ctx?: { currentTime: number }) => {
  for (let t = 0; t < seconds; t += 1 / 30) {
    if (ctx) ctx.currentTime += 1 / 30;
    choir.update(1 / 30, eyes);
    choir.group.updateMatrixWorld(true);
  }
};

describe("a choir on the kit's Docents", () => {
  it("stands each performer of the work on the stage as a Docent, and the programme's others too, waiting", async () => {
    setDocentFile(file.scene, file.animations, undefined, file.extras);
    const choir = new Choir(work, { ...SATB_LAYOUT, parts: { ...SATB_LAYOUT.parts } }, { captions: false, waiting: [other] });
    await Promise.all(choir.performers.map((s) => s.figure.ready));
    expect(choir.performers.map((s) => `${s.kind}:${s.performer.id}${s.waits ? " waits" : ""}`)).toEqual(["singer:S1", "singer:S2", "player:organ", "singer:T1 waits"]);
    // Parts to make are this work's only; its designation is on its chest. Its players, as makeParts takes them: the
    // organ, not the one who waits.
    expect(choir.partsTotal).toBe(3);
    expect(choir.players).toEqual(["organ"]);
    for (const s of choir.performers) expect(s.figure.showing.chest).toBe("designation");
    run(choir, 2);
    // Each where its stage puts it: its feet on its row, the tenor up on the riser behind.
    const feet = (s: Choir["performers"][number]) => s.figure.model.getObjectByName("docent")!.getWorldPosition(new THREE.Vector3());
    expect(Math.abs(feet(choir.performers[3]!).y - 0.6)).toBeLessThan(0.15);
    expect(feet(choir.performers[0]!).x).toBeLessThan(feet(choir.performers[1]!).x);
    // The organist sits, as an orchestra's players do: drawn sitting, its hips on its bench's top, a kit bench under it.
    const organist = choir.performers[2]!;
    expect(organist.figure.size?.sitting).toBe(true);
    expect(organist.seat).toBeCloseTo(0.485, 3);
    // Its seat, with whatever else stands still on the stage, in one mesh for its material: named there.
    const stage = choir.group.getObjectByName("stage")!;
    expect(!!stage.getObjectByName("seat-church-organ") || stage.children.some((m) => (m.userData.names as string[] | undefined)?.includes("seat-church-organ"))).toBe(true);
    expect(feet(organist).y).toBeLessThan(-0.2);
    choir.dispose();
  });

  it("waiting, they look their own ways, show their own faces, and keep their hands out of their bodies", async () => {
    setDocentFile(file.scene, file.animations, undefined, file.extras);
    const choir = new Choir(work, SATB_LAYOUT, { captions: false, waiting: [other] });
    await Promise.all(choir.performers.map((s) => s.figure.ready));
    run(choir, 3);
    const looks = new Set(choir.performers.map((s) => s.figure.head.quaternion.toArray().map((v) => v.toFixed(2)).join()));
    expect(looks.size).toBeGreaterThan(1);
    for (const s of choir.performers) expect(s.figure.showing.face).toBe("set");
    const torso = docentFileNow()!.torso;
    for (const s of choir.performers) {
      const model = s.figure.model.getObjectByName("docent")!;
      for (const h of s.figure.hands) {
        expect(h.visible).toBe(true);
        const inModel = model.worldToLocal(s.figure.group.localToWorld(h.position.clone()));
        expect(insideTorso(inModel, torso, 0.03)).toBe(false);
      }
    }
    choir.dispose();
  });

  it("singing, each shows the vowel it holds and its hands go their own way; the organist's hands over the keys; one with nothing here waits", async () => {
    setDocentFile(file.scene, file.animations, undefined, file.extras);
    const choir = new Choir(work, SATB_LAYOUT, { captions: false, waiting: [other] });
    await Promise.all(choir.performers.map((s) => s.figure.ready));
    const ctx = clock();
    choir.start(ctx, {} as AudioNode);
    run(choir, 3, ctx);
    expect(choir.at).toBeGreaterThan(2.5);
    const [s1, s2, organ, tenor] = choir.performers;
    expect(s1!.figure.showing.face).toBe("named");
    expect(s2!.figure.showing.face).toBe("named");
    expect(organ!.figure.showing.face).toBe("named");
    // The tenor has nothing in this work: it waits, its own face.
    expect(tenor!.figure.showing.face).toBe("set");
    // The organist's hands at its keyboard: before it (its own space), at the keys' height above the floor (where it
    // sits, its own space is brought down onto its bench, so the height is read in the stage's).
    const kb = organ!.instrument!.keyboard!;
    const body = organ!.figure.model.getObjectByName("docent")!;
    for (const h of [organ!.hands.left, organ!.hands.right]) {
      const up = choir.group.worldToLocal(body.localToWorld(h.at.clone())).y;
      expect(Math.abs(up - kb.y)).toBeLessThan(0.15);
      expect(Math.abs(h.at.z - kb.z)).toBeLessThan(0.05);
    }
    expect(organ!.hands.left.at.x).toBeGreaterThan(organ!.hands.right.at.x);
    // What is seen waits for what is heard: the browser's way to the ears taken off where the music is scheduled.
    expect(choir.heardAt).toBe(choir.at);
    Object.assign(ctx, { baseLatency: 0.01, outputLatency: 0.22 });
    expect(choir.at! - choir.heardAt!).toBeCloseTo(0.23, 6);
    choir.stop();
    expect(choir.at).toBeNull();
    expect(choir.heardAt).toBeNull();
    run(choir, 0.5);
    expect(LONG_REST).toBe(6);
    choir.dispose();
  });

  it("a player's part is heard at the kit's level, from its own measure; a world's level on top, and changed while it plays", async () => {
    setDocentFile(file.scene, file.animations, undefined, file.extras);
    const choir = new Choir(work, { ...SATB_LAYOUT, levels: { organ: -3 } }, { captions: false });
    await Promise.all(choir.performers.map((s) => s.figure.ready));
    const ctx = clock();
    choir.start(ctx, {} as AudioNode);
    // A 997 Hz sine at 0.01: -43 LUFS, measured a window at a time as it is decoded (here, a buffer made up).
    const organ = Float32Array.from({ length: 48000 * 30 }, (_, i) => 0.01 * Math.sin((2 * Math.PI * 997 * i) / 48000));
    vi.stubGlobal("AudioBuffer", madeUpBuffer);
    choir.useSamples("organ", organ, 48000);
    expect(choir.levelOf("organ")).toBe(-3);
    for (let i = 0; i < 100 && choir.levelOf("organ") === -3; i++) await new Promise((ok) => setTimeout(ok, 5));
    expect(choir.levelOf("organ")!).toBeCloseTo(PLAYER_LOUDNESS + 43.01 - 3, 1);
    await new Promise((ok) => setTimeout(ok, 50));
    expect(choir.levelOf("organ")!).toBeCloseTo(PLAYER_LOUDNESS + 43.01 - 3, 1);
    vi.unstubAllGlobals();
    // Its two singers are at their parts as made: a choir of two is never brought above them.
    choir.useSamples("S1", organ, 48000);
    expect(choir.levelOf("S1")).toBe(0);
    choir.setPartLevel("organ", 2);
    expect(choir.levelOf("organ")!).toBeCloseTo(PLAYER_LOUDNESS + 43.01 + 2, 1);
    choir.setPartLevel("S", -6);
    expect(choir.levelOf("S2")).toBe(-6);
    choir.stop();
    choir.dispose();
  });
  it("a choir of twelve sings at the kit's singer level", async () => {
    setDocentFile(file.scene, file.animations, undefined, file.extras);
    const twelve: Performance = { ...work, parts: [{ ...work.parts[0]!, performers: Array.from({ length: 12 }, (_, i) => singer(`S${i + 1}`, 1100 + i)) }, work.parts[1]!] };
    const choir = new Choir(twelve, SATB_LAYOUT, { captions: false });
    expect(choir.levelOf("S7")).toBe(SINGER_LEVEL);
    choir.dispose();
  });
});

describe("a choir changes works in place (perform), and a hidden one is posed by nothing", () => {
  const second: Performance = {
    ...work,
    work: { ...work.work, id: "old-hundredth", title: "Old Hundredth" },
    seconds: 9,
    parts: [{ ...work.parts[0]!, performers: [singer("S1", 1303)] }, { ...other, performers: [singer("T1", 3202)] }],
  };

  it("the figures stay where they stand; each takes the new work's notes by its part and place, one with nothing in it waits", async () => {
    setDocentFile(file.scene, file.animations, undefined, file.extras);
    const choir = new Choir(work, SATB_LAYOUT, { captions: false, waiting: [other] });
    await Promise.all(choir.performers.map((s) => s.figure.ready));
    const figures = choir.performers.map((s) => s.figure);
    const places = choir.performers.map((s) => s.place.clone());
    choir.perform(second);
    expect(choir.performance).toBe(second);
    expect(choir.performers.map((s) => s.figure)).toEqual(figures);
    expect(choir.performers.map((s) => s.place)).toEqual(places);
    expect(choir.performers.map((s) => `${s.kind}:${s.performer.id}${s.waits ? " waits" : ""}`)).toEqual(["singer:S1", "singer:S2 waits", "player:organ waits", "singer:T1"]);
    expect(choir.performers[0]!.performer).toBe(second.parts[0]!.performers[0]);
    expect(choir.performers[1]!.performer.notes).toEqual([]);
    expect(choir.partsTotal).toBe(2);
    expect(choir.players).toEqual([]);
    // Played, the tenor sings and the organist, with nothing in this work, waits.
    const ctx = clock();
    choir.start(ctx, {} as AudioNode);
    run(choir, 3, ctx);
    const [, s2, organ, tenor] = choir.performers;
    expect(tenor!.figure.showing.face).toBe("named");
    expect(s2!.figure.showing.face).toBe("set");
    expect(organ!.figure.showing.face).toBe("set");
    // And back: the first work, its organ and both sopranos, the tenor waiting again.
    choir.perform(work);
    expect(choir.performers.map((s) => `${s.performer.id}${s.waits ? " waits" : ""}`)).toEqual(["S1", "S2", "organ", "T1 waits"]);
    expect(choir.players).toEqual(["organ"]);
    choir.dispose();
  });

  it("its singers at the kit's level for the new work's number", async () => {
    setDocentFile(file.scene, file.animations, undefined, file.extras);
    const twelve: Performance = { ...work, parts: [{ ...work.parts[0]!, performers: Array.from({ length: 12 }, (_, i) => singer(`S${i + 1}`, 1100 + i)) }] };
    const choir = new Choir(twelve, SATB_LAYOUT, { captions: false });
    expect(choir.levelOf("S1")).toBe(SINGER_LEVEL);
    choir.perform({ ...twelve, parts: [{ ...twelve.parts[0]!, performers: twelve.parts[0]!.performers.slice(0, 6) }] });
    expect(choir.levelOf("S1")).toBeCloseTo(SINGER_LEVEL + 10 * Math.log10(2), 9);
    expect(choir.levelOf("S7")).toBeNull();
    choir.dispose();
  });

  it("stops and lets every part go: the new work's parts are made and handed to it, as the first's were", async () => {
    setDocentFile(file.scene, file.animations, undefined, file.extras);
    const choir = new Choir(work, SATB_LAYOUT, { captions: false, waiting: [other] });
    await Promise.all(choir.performers.map((s) => s.figure.ready));
    const { ctx } = recorder();
    choir.usePart("S1", fivePart(2));
    choir.start(ctx, {} as AudioNode);
    expect(choir.partsReady).toBe(1);
    choir.perform(second);
    expect(choir.partsReady).toBe(0);
    expect(choir.at).toBeNull();
    // A part for one who waits through this work is not taken; one for the tenor is.
    expect(choir.usePart("S2", fivePart(2))).toBe(false);
    expect(choir.usePart("T1", fivePart(2))).toBe(true);
    choir.dispose();
  });

  it("refuses a part it has no place for, by its name, and changes nothing", async () => {
    setDocentFile(file.scene, file.animations, undefined, file.extras);
    const choir = new Choir(work, SATB_LAYOUT, { captions: false });
    const was = choir.performers.map((s) => `${s.performer.id}${s.waits ? " waits" : ""}`);
    expect(() => choir.perform(second)).toThrow("Tenor (T) has 1 singer in Old Hundredth, and this choir has no place: build it with every work's cast (o.waiting).");
    const three: Performance = { ...work, parts: [{ ...work.parts[0]!, performers: [singer("S1", 1), singer("S2", 2), singer("S3", 3)] }] };
    expect(() => choir.perform(three)).toThrow("Soprano (S) has 3 singers in Doxology, and this choir has places for 2");
    const harp: Performance = { ...work, parts: [{ ...work.parts[1]!, sound: "harp" }] };
    expect(() => choir.perform(harp)).toThrow(/^Organ \(organ\) plays/);
    expect(choir.performance).toBe(work);
    expect(choir.performers.map((s) => `${s.performer.id}${s.waits ? " waits" : ""}`)).toEqual(was);
    choir.dispose();
    expect(() => choir.perform(work)).toThrow("disposed");
  });

  it("hidden (itself, or what it stands in), none of its figures is posed and three.js walks none of them; seen again, they take up", async () => {
    setDocentFile(file.scene, file.animations, undefined, file.extras);
    const room = new THREE.Group();
    const choir = new Choir(work, SATB_LAYOUT, { captions: false });
    room.add(choir.group);
    await Promise.all(choir.performers.map((s) => s.figure.ready));
    const ctx = clock();
    choir.start(ctx, {} as AudioNode);
    run(choir, 1, ctx);
    const pose = () => choir.performers.map((s) => s.figure.head.quaternion.toArray().join()).join("|");
    // Where three.js last put each figure's head, in the world: what its bones are drawn from.
    const placed = () => choir.performers.map((s) => s.figure.head.matrixWorld.elements.join()).join("|");
    for (const hide of [choir.group, room]) {
      hide.visible = false;
      const before = pose();
      const was = placed();
      // Moved while hidden, the room walked as a page's renderer walks it: its own place goes with it, its figures' don't.
      room.position.x += 1;
      for (let i = 0; i < 30; i++) {
        ctx.currentTime += 1 / 30;
        choir.update(1 / 30, eyes);
        room.updateMatrixWorld();
      }
      expect(pose()).toBe(before);
      expect(placed()).toBe(was);
      expect(choir.group.localToWorld(new THREE.Vector3()).x).toBeCloseTo(room.position.x, 9);
      // The music goes on while it is hidden.
      expect(choir.at).toBeGreaterThan(1.5);
      hide.visible = true;
      choir.update(1 / 30, eyes);
      room.updateMatrixWorld();
      expect(pose()).not.toBe(before);
      expect(placed()).not.toBe(was);
      expect(Math.abs(choir.performers[0]!.figure.head.getWorldPosition(new THREE.Vector3()).x - choir.group.localToWorld(choir.performers[0]!.place.clone()).x)).toBeLessThan(0.5);
    }
    choir.dispose();
  });
});

/**
 * A part held as it came and played a window at a time (music-windows.ts): a page's audio made up, each node saying how
 * it was started, stopped and joined, and a part whose windows "decode" to buffers that say which they are.
 */
interface Made {
  kind: string;
  started?: [number, number, number | undefined];
  stopped?: number;
  onended?: (() => void) | null;
  buffer?: { sampleRate: number; length: number; which: number };
  ramps: [string, number, number][];
}
function recorder(sampleRate = 48000) {
  const made: Made[] = [];
  const param = (m: Made, name: string) => ({
    value: 1,
    setValueAtTime: (v: number, t: number) => m.ramps.push([`${name} at`, v, t]),
    linearRampToValueAtTime: (v: number, t: number) => m.ramps.push([`${name} to`, v, t]),
    setTargetAtTime: () => {},
    cancelScheduledValues: () => {},
  });
  const node = (kind: string) => {
    const m: Made = { kind, ramps: [] };
    made.push(m);
    return {
      connect: (to: unknown) => to,
      disconnect: () => {},
      gain: param(m, "gain"),
      positionX: param(m, "x"),
      positionY: param(m, "y"),
      positionZ: param(m, "z"),
      set panningModel(_v: string) {},
      set buffer(b: Made["buffer"]) {
        m.buffer = b;
      },
      set onended(f: (() => void) | null) {
        m.onended = f;
      },
      start: (when: number, offset: number, duration: number) => (m.started = [when, offset, duration]),
      stop: (when: number) => (m.stopped = when),
      ...({} as Record<string, unknown>),
    };
  };
  const ctx = {
    currentTime: 0,
    sampleRate,
    listener: new Proxy({}, { get: () => ({ value: 0 }) }),
    createGain: () => node("gain"),
    createPanner: () => node("panner"),
    createBufferSource: () => node("source"),
  };
  // Anything else (a stand-in voice's oscillators) does nothing.
  const rest = clock() as unknown as Record<string | symbol, unknown>;
  const all = new Proxy(ctx, { get: (t, k) => (k in t ? (t as Record<string | symbol, unknown>)[k] : rest[k]), set: (t, k, v) => ((t as Record<string | symbol, unknown>)[k] = v, true) });
  return { ctx: all as unknown as BaseAudioContext & { currentTime: number }, made, sources: () => made.filter((m) => m.kind === "source" && m.started) };
}
/** A part of `n` windows of 5 s, each decoding to a buffer that says which (a second of pre-roll before it, 0.1 s after). */
function fivePart(n: number): HeldPart & { asked: number[] } {
  const asked: number[] = [];
  return {
    form: "webm",
    whole: true,
    bytes: 1,
    windows: Array.from({ length: n }, (_, i) => ({ start: i * 5, end: i === n - 1 ? null : (i + 1) * 5 })),
    asked,
    decode: async (i: number, rate: number) => {
      asked.push(i);
      const skip = i ? 1 : 0;
      return { buffer: { sampleRate: rate, length: Math.round((skip + 5.1) * rate), which: i } as unknown as AudioBuffer, skip };
    },
    listen: () => () => {},
  };
}

describe("a choir holds each part as it came and plays it a window at a time", () => {
  it("decodes a window shortly before it is due, places each on the clock to meet the next at one sample, and lets each go once played", async () => {
    setDocentFile(file.scene, file.animations, undefined, file.extras);
    const choir = new Choir(work, SATB_LAYOUT, { captions: false });
    await Promise.all(choir.performers.map((s) => s.figure.ready));
    const { ctx, sources } = recorder();
    ctx.currentTime = 10.000013;
    const part = fivePart(4);
    choir.usePart("S1", part);
    choir.start(ctx, {} as AudioNode);
    await choir.look();
    const startAt = Math.round((10.000013 + 0.15) * 48000) / 48000;
    // On a sample of the clock.
    expect(Number.isInteger(Math.round(startAt * 48000 * 1e6) / 1e6)).toBe(true);
    expect(part.asked).toEqual([0]);
    // Each stopped at the very time the next starts at, not by a duration (counted in samples, it can round apart).
    expect(sources().map((m) => m.started)).toEqual([[startAt, 0, undefined]]);
    expect(sources()[0]!.stopped).toBe(Math.round((startAt + 5) * 48000) / 48000);
    // Four seconds ahead of the music: the next window, from its own first sample (after its pre-roll) for five seconds.
    ctx.currentTime = startAt + 1.5;
    await choir.look();
    expect(part.asked).toEqual([0, 1]);
    expect(sources()[1]!.started).toEqual([Math.round((startAt + 5) * 48000) / 48000, 1, undefined]);
    expect(sources()[1]!.stopped).toBe(Math.round((startAt + 10) * 48000) / 48000);
    // Once played, a window is let go: two at most held.
    sources()[0]!.onended?.();
    ctx.currentTime = startAt + 6.5;
    await choir.look();
    expect(part.asked).toEqual([0, 1, 2]);
    // The last window plays to the end of what was decoded.
    ctx.currentTime = startAt + 11.5;
    await choir.look();
    expect(sources()[3]!.started).toEqual([Math.round((startAt + 15) * 48000) / 48000, 1, undefined]);
    expect(sources()[3]!.stopped).toBeUndefined();
    expect(part.asked).toEqual([0, 1, 2, 3]);
    choir.stop();
    choir.dispose();
  });

  it("in a context at 44.1 kHz, each window decoded at 48 kHz starts 50 ms early, muted until its first sample; a first window that decodes early plays late", async () => {
    setDocentFile(file.scene, file.animations, undefined, file.extras);
    const choir = new Choir(work, SATB_LAYOUT, { captions: false });
    await Promise.all(choir.performers.map((s) => s.figure.ready));
    const { ctx, sources, made } = recorder(44100);
    const part = fivePart(3);
    const decode = part.decode;
    // The first window as Chrome decodes it from the file's start: 24 samples early, so played 24 samples late.
    part.decode = async (i, rate) => ({ ...(await decode(i, rate)), ...(i === 0 ? { late: 24 / 48000 } : {}) });
    choir.usePart("S1", part);
    choir.start(ctx, {} as AudioNode);
    ctx.currentTime = 0;
    await choir.look();
    const startAt = Math.round(0.15 * 44100) / 44100;
    expect(sources()[0]!.buffer).toMatchObject({ sampleRate: 48000 });
    // Nothing before it to start early from.
    const [w0, o0] = sources()[0]!.started!;
    expect(w0).toBeCloseTo(startAt + 24 / 48000, 12);
    expect(o0).toBe(0);
    expect(sources()[0]!.stopped).toBeCloseTo(startAt + 5 + 0.02, 12);
    ctx.currentTime = startAt + 1.5;
    await choir.look();
    // The next: 50 ms early into its pre-roll, on for 20 ms past its end, heard from its first sample to its last.
    const [w1, o1] = sources()[1]!.started!;
    expect(w1).toBeCloseTo(startAt + 5 - 0.05, 12);
    expect(o1).toBeCloseTo(1 - 0.05, 12);
    expect(sources()[1]!.stopped).toBeCloseTo(startAt + 10 + 0.02, 12);
    const gates = made.filter((m) => m.kind === "gain" && m.ramps.length).map((m) => m.ramps);
    expect(gates).toContainEqual([["gain at", 1, startAt + 5], ["gain at", 0, startAt + 10]]);
    choir.dispose();
  });

  it("starts mid-work at the window that holds the moment, from where the music is on the clock as it begins", async () => {
    setDocentFile(file.scene, file.animations, undefined, file.extras);
    const choir = new Choir(work, SATB_LAYOUT, { captions: false });
    await Promise.all(choir.performers.map((s) => s.figure.ready));
    const { ctx, sources } = recorder();
    const part = fivePart(6);
    choir.usePart("S1", part);
    choir.start(ctx, {} as AudioNode, 12.5);
    await choir.look();
    const startAt = Math.round((0.15 - 12.5) * 48000) / 48000;
    expect(part.asked).toEqual([2, 3]);
    // The clock at 0 is the music at 12.35 s (it starts 0.15 s on at 12.5): from 0.01 s, as soon as it can be.
    const [when, offset] = sources()[0]!.started!;
    expect(when).toBe(0.01);
    expect(offset).toBeCloseTo(1 + (0.01 - startAt - 10), 9);
    expect(sources()[0]!.stopped).toBeCloseTo(startAt + 15, 9);
    // On a sample of the clock, as every window is placed.
    expect(sources()[1]!.started).toEqual([Math.round((startAt + 15) * 48000) / 48000, 1, undefined]);
    choir.dispose();
  });

  it("another part in its place takes over at one moment, faded over 20 ms; forget lets every part go", async () => {
    setDocentFile(file.scene, file.animations, undefined, file.extras);
    const choir = new Choir(work, SATB_LAYOUT, { captions: false });
    await Promise.all(choir.performers.map((s) => s.figure.ready));
    const { ctx, sources, made } = recorder();
    choir.usePart("S1", fivePart(4));
    choir.start(ctx, {} as AudioNode);
    await choir.look();
    ctx.currentTime = 2;
    const next = fivePart(4);
    choir.usePart("S1", next);
    await choir.look();
    // The old window stops 0.12 s on; the new one starts 0.1 s on, from that moment in it.
    expect(sources()[0]!.stopped).toBeCloseTo(2.12, 9);
    const startAt = Math.round(0.15 * 48000) / 48000;
    const [when, offset] = sources()[1]!.started!;
    expect(when).toBeCloseTo(2.1, 9);
    expect(offset).toBeCloseTo(2.1 - startAt, 9);
    const fades = made.filter((m) => m.kind === "gain" && m.ramps.length).map((m) => m.ramps);
    expect(fades).toContainEqual([["gain at", 1, 2.1], ["gain to", 0, 2.12]]);
    expect(fades).toContainEqual([["gain at", 0, 2.1], ["gain to", 1, 2.12]]);
    expect(choir.partsReady).toBe(1);
    choir.forget();
    expect(choir.partsReady).toBe(0);
    expect(choir.at).toBe(null);
    // Forgotten, a choir takes parts again; disposed, it holds none, a part handed on later (a fetch still on its way)
    // neither held nor primed.
    expect(choir.usePart("S1", fivePart(4))).toBe(true);
    expect(choir.partsReady).toBe(1);
    choir.dispose();
    expect(choir.partsReady).toBe(0);
    let primed = 0;
    const late = { ...fivePart(4), prime: () => void primed++ };
    expect(choir.usePart("S1", late)).toBe(false);
    expect(choir.partsReady).toBe(0);
    expect(primed).toBe(0);
    expect(late.asked).toEqual([]);
  });

  it("a player is measured a window at a time before it is heard, each window let go", async () => {
    setDocentFile(file.scene, file.animations, undefined, file.extras);
    const choir = new Choir(work, SATB_LAYOUT, { captions: false });
    await Promise.all(choir.performers.map((s) => s.figure.ready));
    const { ctx, sources } = recorder();
    choir.start(ctx, {} as AudioNode);
    // A 997 Hz sine at 0.01: -43 LUFS, 30 s of it in windows of 5 s.
    const organ = Float32Array.from({ length: 48000 * 30 }, (_, i) => 0.01 * Math.sin((2 * Math.PI * 997 * i) / 48000));
    vi.stubGlobal("AudioBuffer", madeUpBuffer);
    try {
      choir.useSamples("organ", organ, 48000);
      expect(sources().length).toBe(0);
      for (let i = 0; i < 50 && choir.levelOf("organ") === 0; i++) await new Promise((ok) => setTimeout(ok, 5));
      expect(choir.levelOf("organ")!).toBeCloseTo(PLAYER_LOUDNESS + 43.01, 1);
      await choir.look();
      expect(sources().length).toBeGreaterThan(0);
    } finally {
      vi.unstubAllGlobals();
    }
    choir.dispose();
  });
});
