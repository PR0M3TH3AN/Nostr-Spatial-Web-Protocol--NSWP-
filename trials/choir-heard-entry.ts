// The page of trials/choir-heard.mjs: a choir of the kit's (nswp-sdk/music) with its stand-in voices, on a running
// AudioContext, drawn each frame. Each singer's face is the vowel it holds while its part sounds and the music face in
// its rests, so a face changes where a note or a syllable begins or ends. Each change is kept with where the music is
// at that moment as it leaves the speakers (the browser's own `getOutputTimestamp`, not the scheduled `currentTime`).
import { parsePerformance } from "@nswp/core";
import * as THREE from "three";
import { Choir, setSoundNudge, type StageLayout } from "../packages/sdk/src/music.js";

declare global {
  interface Window {
    go(o: { performance: unknown; seconds: number; delayMs?: number; saysMs?: number; nudgeMs?: number }): Promise<{
      changes: { singer: number; heard: number; scheduled: number }[];
      edges: number[][];
      latency: { base: number | null; output: number | null; outputTimestampMs: number[] };
    }>;
  }
}

const STAGE: StageLayout = {
  parts: { S: { row: 0, from: -4.4, to: -0.88 }, A: { row: 0, from: 0.88, to: 4.4 }, T: { row: 1, from: -3.52, to: -0.44 }, B: { row: 1, from: 0.44, to: 3.52 } },
  rows: [{ back: 0.32, up: 0.3 }, { back: 1.42, up: 0.6 }],
  conductor: { x: 0, z: 6.95 },
  audience: { x: 0, z: 30, depth: 22 },
};

// Bluetooth, made up (`delayMs`): the sound held that long more on its way out, as a headset's radio holds it, and the
// browser's `outputLatency` saying `saysMs` more than it did (all of it where it tells the truth; less where it
// under-reports). What is heard is then later by `delayMs`, whatever the browser says. `nudgeMs`: the visitor's
// "Sound comes late? Nudge", as the Sound row sets it for the page (0 unless given).
window.go = async ({ performance: perf, seconds, delayMs = 0, saysMs = 0, nudgeMs = 0 }) => {
  setSoundNudge(nudgeMs);
  const read = parsePerformance(perf);
  if (!read.ok) throw new Error("the performance doesn't read");
  const ctx = new AudioContext();
  await ctx.resume();
  const out = ctx.createGain();
  out.gain.value = 0.05;
  if (delayMs > 0) {
    const radio = ctx.createDelay(1);
    radio.delayTime.value = delayMs / 1000;
    out.connect(radio).connect(ctx.destination);
  } else out.connect(ctx.destination);
  if (saysMs > 0) {
    const own = Object.getOwnPropertyDescriptor(AudioContext.prototype, "outputLatency")?.get;
    Object.defineProperty(ctx, "outputLatency", { get: () => (own ? (own.call(ctx) as number) : 0) + saysMs / 1000 });
  }
  const choir = new Choir(read.value, STAGE, { captions: false });
  const singers = choir.performers.filter((s) => s.kind === "singer");
  const changes: { singer: number; heard: number; scheduled: number }[] = [];
  const outputAhead: number[] = [];
  let heardNow = 0;
  singers.forEach((s, i) => {
    const show = s.figure.showFace.bind(s.figure);
    s.figure.showFace = (face) => {
      if (choir.at !== null) changes.push({ singer: i, heard: heardNow, scheduled: choir.at });
      show(face);
    };
  });
  // Each singer's edges: where its notes and syllables begin and end, in the work's seconds.
  const edges = singers.map((s) => {
    const e = new Set<number>();
    for (const n of s.performer.notes) (e.add(n[0]), e.add(n[0] + n[1]));
    for (const y of s.performer.syllables) e.add(y.start);
    return [...e].sort((a, b) => a - b);
  });
  const head = { at: new THREE.Vector3(0, 1.6, 8), forward: new THREE.Vector3(0, 0, -1) };
  choir.start(ctx, out, 0);
  const until = performance.now() + seconds * 1000;
  let last = performance.now();
  await new Promise<void>((done) => {
    const frame = () => {
      const now = performance.now();
      const ts = ctx.getOutputTimestamp();
      const at = choir.at;
      if (at !== null && ts.contextTime !== undefined && ts.performanceTime !== undefined) {
        // The sample leaving the speakers now: the one the browser paired with its clock, carried on to this moment.
        const leaving = ts.contextTime + (now - ts.performanceTime) / 1000;
        heardNow = at - (ctx.currentTime - leaving) - delayMs / 1000;
        outputAhead.push((ctx.currentTime - leaving) * 1000);
      }
      choir.update((now - last) / 1000, head);
      last = now;
      if (now < until) requestAnimationFrame(frame);
      else done();
    };
    requestAnimationFrame(frame);
  });
  choir.stop();
  const c = ctx as AudioContext & { outputLatency?: number };
  return { changes, edges, latency: { base: c.baseLatency ?? null, output: c.outputLatency ?? null, outputTimestampMs: outputAhead } };
};
document.title = "ready";
