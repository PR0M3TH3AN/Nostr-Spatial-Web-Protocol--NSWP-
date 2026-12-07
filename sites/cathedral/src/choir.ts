/**
 * The Cathedral's choir (docs/plans/worlds-cathedral.md, "Where the choir stands"; nswp-sdk/music, NSWP-18): twelve of
 * the kit's Docents on the hall's first two risers, singing the work its files hold, by the wall clock, so everyone in
 * the hall hears the same bar. Each singer's own part is served made from the hall's own files (`music/<work>/parts/`,
 * made once by `nswp music make`), the nearest singers' first, so the music engine isn't loaded at all; until a part
 * comes, its singer sings with the kit's stand-in voice. Where the hall served none, they are made on this device
 * (makeSingerParts, the archive's engine from the hall's own `music/kit/`). Either way a part is kept in this browser,
 * so a second visit begins with every voice its own.
 *
 * Nothing sings where the hall has no work's files (`music/<work>/performance.json`): the stage stays as it is, marked.
 */
import * as THREE from "three";
import { parsePerformance, type Performance } from "@nswp/core";
import { Choir, makeSingerParts, type MakeProgress, type StageLayout } from "nswp-sdk/music";

/** The work on the programme: the Doxology (OLD HUNDREDTH), the first the owner chose. */
export const WORK = "hymns-doxology-old-hundredth";
/** Seconds of quiet between one singing and the next. */
const REST = 25;

/**
 * The hall's stage in the stage's own frame (+z toward the audience, 0 at the middle of the front edge, which stands at
 * the first riser's front, z = -24.35 in the hall). The twelve gold marks: sopranos and altos on the first riser,
 * sopranos to the audience's left; tenors and basses on the second, standing between them. The hall's own echo and reach (agreed with the agents
 * session, D234): five seconds, a third heard, a voice carrying 80 m.
 */
export const CATHEDRAL_STAGE: StageLayout = {
  parts: {
    S: { row: 0, from: -4.4, to: -0.88 },
    A: { row: 0, from: 0.88, to: 4.4 },
    // The second row stands between the first row's singers, so every face is seen from the nave.
    T: { row: 1, from: -3.52, to: -0.44 },
    B: { row: 1, from: 0.44, to: 3.52 },
  },
  // Set so each singer's feet are on its mark (z -24.9 and -26.0 in the hall): the kit stands a Docent 0.23 m behind
  // its row's line.
  rows: [
    { back: 0.32, up: 0.3 },
    { back: 1.42, up: 0.6 },
  ],
  conductor: { x: 0, z: 6.95 },
  audience: { x: 0, z: 30, depth: 22 },
  acoustics: { reverbSeconds: 5, wet: 0.33, heardTo: 80 },
};

export interface HallChoir {
  readonly choir: Choir;
  /** Each frame. */
  update(dt: number, at: THREE.Vector3, forward: THREE.Vector3, immersive: boolean): void;
  /** What its board says now. */
  words(): { heading: string; text: string };
  readonly progress: MakeProgress | null;
}

/** The work's performance from the hall's own files, or null where it has none (or it doesn't read as one). */
async function theWork(): Promise<Performance | null> {
  try {
    const res = await fetch(`./music/${WORK}/performance.json`, { cache: "no-cache" });
    if (!res.ok) return null;
    const read = parsePerformance(await res.json());
    return read.ok ? read.value : null;
  } catch {
    return null;
  }
}

/**
 * The choir, stood on the stage at `front` (the hall's z of the stage's front edge), and singing by the clock into the
 * world's own music. Null where the hall has no work.
 */
export async function openChoir(kit: {
  scene: THREE.Scene;
  audio: { context: BaseAudioContext; music: AudioNode };
  holdMusicBack(reason: string): () => void;
  note(key: string, value: unknown): void;
}, front: number): Promise<HallChoir | null> {
  const work = await theWork();
  if (!work) {
    kit.note("choir", { work: null });
    return null;
  }
  const choir = new Choir(work, CATHEDRAL_STAGE, { captions: true });
  choir.group.position.set(0, 0, front);
  choir.group.name = "cathedral-choir";
  kit.scene.add(choir.group);
  const period = Math.ceil(work.seconds) + REST;
  let progress: MakeProgress | null = null;
  // The singers' own parts, made (or read back) on this device. Where the engine can't be had (its files not served,
  // or the page's rules refusing it), every voice stays the stand-in, and the board says so.
  let made: "making" | "made" | "cannot" = "making";
  // Where the visitor is, each frame (`update`): of the parts the hall serves made, the nearest singers' come first.
  const visitorAt = new THREE.Vector3(0, 1.6, 30);
  void makeSingerParts(
    { library: "./music/kit/render/renderer.js", engineBase: "./music/kit/engine/", workBase: `./music/${WORK}/`, distance: (id) => choir.distanceTo(id, visitorAt) },
    (singer, samples, rate) => void choir.useSamples(singer, samples, rate),
    (p) => void (progress = p),
  ).then(
    () => void (made = "made"),
    (e) => {
      made = "cannot";
      console.warn("The Cathedral: its singers' own voices can't be made here; the choir sings with stand-in voices.", String(e).slice(0, 200));
    },
  );
  /** Where the programme is by the wall clock: seconds into this singing, or null while the hall rests between. */
  const clockAt = (): number | null => {
    const into = (Date.now() / 1000) % period;
    return into < work.seconds ? into : null;
  };
  let singing = false;
  let letGo: (() => void) | null = null;
  const ctx = kit.audio.context as AudioContext;
  return {
    choir,
    get progress() {
      return progress;
    },
    update(dt, at, forward, immersive) {
      visitorAt.copy(at);
      const into = clockAt();
      // The audio can only start once the visitor has pressed something (the browser's rule): until then, nothing.
      const running = ctx.state === undefined || ctx.state === "running";
      if (into !== null && !singing && running) {
        singing = true;
        choir.start(kit.audio.context, kit.audio.music, into, { echo: true });
        letGo = kit.holdMusicBack("the Cathedral's choir");
      } else if (into === null && singing) {
        singing = false;
        choir.stop();
        letGo?.();
        letGo = null;
      }
      choir.update(dt, { at, forward, immersive });
      kit.note("choir", { singing, at: choir.at === null ? null : Math.round(choir.at * 10) / 10, ready: choir.partsReady, total: choir.partsTotal, made, served: progress?.fromWorld ?? 0 });
    },
    words() {
      const into = clockAt();
      const next = into === null ? Math.ceil(period - ((Date.now() / 1000) % period)) : 0;
      const title = work.work.title;
      const voices = `${choir.partsReady} of ${choir.partsTotal} voices are their own${made === "making" ? "; the rest are on their way, and stand in until then" : made === "cannot" ? "; the rest can't be made on this device, and stand in" : ""}.`;
      // Where the work comes from, as its own data says (its credits and licences shown by the stage).
      const credits = (work.work.credits ?? []).map((c) => `${c.title} (${c.license})`).join("; ");
      const by = credits ? ` ${credits}.` : "";
      return into === null ? { heading: "The choir", text: `${title} again in ${next} s. ${voices}${by}` } : { heading: "The choir", text: `Now: ${title}. ${voices}${by}` };
    },
  };
}
