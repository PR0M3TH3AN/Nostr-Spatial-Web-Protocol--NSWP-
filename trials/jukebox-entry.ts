// The page of trials/jukebox.mjs: one visitor in a room of the kit's own (`room.join`, a real WebRTC channel), running a
// jukebox of two works over it, each work a choir of the kit's with its stand-in voices, on a running AudioContext.
// `skewMs` sets this visitor's wall clock that far off the machine's (for the jukebox only), as a phone's might be.
import { parsePerformance } from "@nswp/core";
import * as THREE from "three";
import { Choir, Jukebox, jukeboxBoard, roomJukeboxChannel, type StageLayout } from "../packages/sdk/src/music.js";
import { room } from "../packages/sdk/src/room.js";

declare global {
  interface Window {
    go(o: { performance: unknown; works: string[]; skewMs: number; intervalSec: number }): Promise<string>;
    juke: Jukebox;
    /** Where the playing work is as it is heard, in its seconds, against the machine's own clock: every 50 ms. */
    samples: { wall: number; work: string; at: number }[];
    begun: { work: string; from: number; wall: number }[];
    leave(): void;
    /** The board by the stage, as drawn now. */
    board(): string;
    /** A busy page, as a phone's can be: its thread taken `ms` of every 100 (0: free again). */
    busy(ms: number): void;
  }
}

const STAGE: StageLayout = {
  parts: { S: { row: 0, from: -4.4, to: -0.88 }, A: { row: 0, from: 0.88, to: 4.4 }, T: { row: 1, from: -3.52, to: -0.44 }, B: { row: 1, from: 0.44, to: 3.52 } },
  rows: [{ back: 0.32, up: 0.3 }, { back: 1.42, up: 0.6 }],
  conductor: { x: 0, z: 6.95 },
  audience: { x: 0, z: 30, depth: 22 },
};
const wall = () => performance.timeOrigin + performance.now();

window.go = async ({ performance: perf, works, skewMs, intervalSec }) => {
  const read = parsePerformance(perf);
  if (!read.ok) throw new Error("the performance doesn't read");
  const ctx = new AudioContext();
  await ctx.resume();
  const out = ctx.createGain();
  out.gain.value = 0.05;
  out.connect(ctx.destination);
  const choirs = new Map(works.map((w) => [w, new Choir(read.value, STAGE, { captions: false })]));
  window.samples = [];
  window.begun = [];
  const session = await room.join({ world: "https://juke.localhost/", relays: ["wss://relay.localhost/"], iceFrom: null, iceServers: [] });
  const juke = new Jukebox(
    { id: "jukebox", title: "Jukebox", works, interval: intervalSec },
    {
      begin: (w, from) => {
        window.begun.push({ work: w, from, wall: wall() });
        choirs.get(w)!.start(ctx, out, from);
      },
      stop: (w) => choirs.get(w)!.stop(),
      titles: { "hymns-doxology-old-hundredth": "The Doxology (Old Hundredth)", "made-up-second-work": "A made-up second work" },
      now: () => Date.now() + skewMs,
    },
  );
  window.juke = juke;
  juke.setChannel(roomJukeboxChannel(session));
  for (const w of works) juke.progress(w, 1);
  juke.begin();
  const board = jukeboxBoard(juke);
  window.board = () => ((board.material as THREE.MeshBasicMaterial).map!.image as HTMLCanvasElement).toDataURL("image/png");
  setInterval(() => {
    const w = juke.runner.playing;
    const at = w ? choirs.get(w)!.at : null;
    // Where the work is as it leaves the speakers, paired with the machine's clock by the browser itself
    // (getOutputTimestamp): not this timer's own moment, which a busy machine delays.
    const out = ctx.getOutputTimestamp();
    if (w && at !== null && out.contextTime !== undefined && out.performanceTime !== undefined) {
      const heard = at - (ctx.currentTime - out.contextTime);
      if (heard >= 0) window.samples.push({ wall: performance.timeOrigin + out.performanceTime, work: w, at: heard });
    }
    if (window.samples.length > 4000) window.samples.splice(0, 1000);
  }, 50);
  let busyTimer: ReturnType<typeof setInterval> | null = null;
  window.busy = (ms) => {
    if (busyTimer) clearInterval(busyTimer);
    busyTimer = ms > 0 ? setInterval(() => {
      const t = performance.now();
      while (performance.now() - t < ms);
    }, 100) : null;
  };
  window.leave = () => {
    for (const c of choirs.values()) c.stop();
    juke.dispose();
    session.leave();
  };
  return session.self.pubkey;
};
document.title = "ready";
