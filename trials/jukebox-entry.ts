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
    samples: { wall: number; work: string; at: number; pos: number }[];
    begun: { work: string; from: number; wall: number; time: { offsetMs: number; tripMs: number | null; answered: boolean } | null; start: number | null; skewMs: number }[];
    leave(): void;
    /** The board by the stage, as drawn now. */
    board(): string;
    /** Whether each work's choir is kept to the room's timeline (`Choir.start(…, { keep })`), as a world keeps it. */
    keep: boolean;
    /** A page whose next start's timer comes `ms` late, as a busy phone's can (the jukebox's own start timer, once). */
    lateAtStart(ms: number): void;
    /** Each start timer held back that fired: its wait, and when by the machine's clock. */
    heldFired: { wait: number; at: number }[];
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
      begin: (w, from, keep) => {
        const j = window.juke as unknown as { current?: { start: number } | null; time: unknown } | undefined;
        window.begun.push({ work: w, from, wall: wall(), time: (j?.time as never) ?? null, start: j?.current?.start ?? null, skewMs });
        // Kept to the room's timeline as a world keeps its choir, forwarding the jukebox's own `keep`, unless the trial
        // says not (`window.keep`).
        choirs.get(w)!.start(ctx, out, from, window.keep ? { keep } : {});
      },
      stop: (w) => choirs.get(w)!.stop(),
      titles: { "hymns-doxology-old-hundredth": "The Doxology (Old Hundredth)", "made-up-second-work": "A made-up second work" },
      now: () => Date.now() + skewMs,
    },
  );
  window.juke = juke;
  juke.setChannel(roomJukeboxChannel(session));
  // A pose ten times a second, as a world sends its visitor's: the room lets go of a member it hasn't seen in 8 s, and
  // without one each visitor here would be alone again 8 s after meeting the others (and host its own jukebox).
  const posing = setInterval(() => session.sendPose({ head: { position: [0, 1.6, 8], quaternion: [0, 0, 0, 1] } }), 100);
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
      // `pos`: where it is by this page's clock at that moment, its way out to the speakers (the same all through: what
      // is scheduled less what leaves, less how long ago it left) added back, to set beside the room's timeline.
      const wayOut = ctx.currentTime - out.contextTime - (performance.now() - out.performanceTime) / 1000;
      if (heard >= 0) window.samples.push({ wall: performance.timeOrigin + out.performanceTime, work: w, at: heard, pos: heard + wayOut });
    }
    if (window.samples.length > 4000) window.samples.splice(0, 1000);
  }, 50);
  window.heldFired = [];
  window.keep = new URLSearchParams(location.search).get("keep") !== "0";
  window.lateAtStart = (ms) => {
    // The jukebox's start timer (this trial's bundle isn't minified, so it is known by what it sets), held back once.
    // Every start timer set until that start has begun (the host's word comes twice, and each sets it afresh).
    const real = window.setTimeout;
    const until = window.begun.length;
    window.setTimeout = ((fn: TimerHandler, wait?: number, ...rest: unknown[]) => {
      if (window.begun.length > until) window.setTimeout = real;
      else if (typeof fn === "function" && String(fn).includes("startTimer = null")) {
        const held = (wait ?? 0) + ms;
        return real(() => (window.heldFired.push({ wait: held, at: Date.now() }), (fn as () => void)()), held, ...rest);
      }
      return real(fn, wait, ...rest);
    }) as typeof window.setTimeout;
  };
  window.leave = () => {
    clearInterval(posing);
    for (const c of choirs.values()) c.stop();
    juke.dispose();
    session.leave();
  };
  return session.self.pubkey;
};
document.title = "ready";
