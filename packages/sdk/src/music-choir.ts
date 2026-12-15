/**
 * A CHOIR of the kit's Docents (NSWP-18, protocol/18-performances.md): the performers of a performance, each a
 * `DocentFigure` standing where a stage puts it, each moving by its own line and heard from where it stands.
 *
 *   const choir = new Choir(performance, layout);          // a stage: SATB_LAYOUT, or a world's own
 *   scene.add(choir.group);                                // +z toward the audience
 *   choir.start(ctx.audio.context, ctx.audio.music);       // the world's own sound: the visitor's level, its echo
 *   choir.update(dt, { at: eyes, forward, immersive });    // every frame
 *
 * How each performer moves is the kit's own Docent driven as a world drives it:
 * - **where it looks** is its head's turn: out over the audience while it sings, a little up for a high note; about
 *   the room and to its neighbours while it waits (`music-idle.ts`), its body turning to follow as a person's does;
 * - **its face** is the vowel it holds, a face of the artist's set (`showFace`), and its own while it waits;
 * - **its body** is the breath before a phrase, the sway on the beat, a nod, the music's lean (`perform`);
 * - **its hands** are places its arms reach for (its tracked hands, as a headset's are): each singer's own way of
 *   holding them, from its body's own shape and never through it (`music-hands.ts`); a player's over its keys.
 *
 * Every performer of a programme can stand on the stage for every work (`waiting`): one with nothing in this work
 * waits through it, quiet. Its words are on the visitor's screen while it sings, by default (`music-captions.ts`).
 * Each part is its own part where a world has one (`usePart`, as `makeParts` hands each; or `useSamples`), else a stand-in
 * voice (`music-stand-in-voice.ts`). A part is held as small as it came and decoded a window at a time shortly before it
 * is due (`music-windows.ts`): what a choir holds decoded is a few seconds a performer, whatever the work's length.
 */
import * as THREE from "three";
import { castMisfits, generatedLook, type Look } from "@nswp/core";
import { createDocent, docentFileNow, docentPlan, DOCENT_LIMITS, DOCENT_STANDING_EYES, type DocentFigure } from "./docent.js";
import { beatAt, doingAt, soundingAt, type Performance, type Performer } from "./music-performance.js";
import { expressionAt, gesture, singerPose, temperament } from "./music-sing.js";
import { chatting, hash01, idlePose, idleTemper, type Around, type IdleTemper } from "./music-idle.js";
import { handsFor, moveHand, singHandsAt, type HandPlace } from "./music-hands.js";
import { FORMANT_SCALE, StandInVoice, sungNotes } from "./music-stand-in-voice.js";
import { Captions, captionedPerformer } from "./music-captions.js";
import { ACOUSTICS, levelAt, placeInRoom, type Acoustics } from "./music-acoustics.js";
import { LoudnessMeter, playerLevel, singerLevel } from "./music-loudness.js";
import { InStep } from "./music-in-step.js";
import { PartPlayer, SamplesPart, WINDOW_RATE, type DecodedWindow, type HeldPart, type PartTaker } from "./music-windows.js";
import { heldInOneDraw } from "./music-held-batch.js";
import { bowModel, heldModel, instrumentFor, instrumentModel, instrumentSeat, isStandInMaterial, keyX, onePerMaterial, seatTop, type InstrumentDecl } from "./music-instruments.js";
import { bowThrough, heldPose, type HeldBody, type HeldPose } from "./music-held.js";
import { orchestraLayout } from "./music-orchestra.js";
import { createAlloy, type Alloy } from "./alloy.js";
import type { Torso } from "./docent-walk.js";
import { heardLatency } from "./audio-latency.js";

/** A rest within a work longer than this (seconds to its next note) and a singer waits at ease, looking about. */
export const LONG_REST = 6;
/** A player's part measured before it is first heard, in seconds of it (some milliseconds); the rest a window at a time. */
const MEASURE_AT_ONCE_S = 10;
/** How often each part's next windows are looked at while it plays, in seconds (`PartPlayer`, `PLAY_AHEAD_S` ahead). */
const PLAY_LOOK_S = 0.5;
/** How long a level takes to change (a part measured further, a world's `setPartLevel`): about a second. */
const LEVEL_RAMP_S = 1;

/**
 * A STAGE (`stage.json`, NSWP-18): where each part stands, in the stage's own metres (x across, +z toward the audience,
 * 0 at the middle of its front edge). A world places the stage's group where its venue is.
 */
export interface StageLayout {
  /** For each part, its row and the span across it fills (its performers spread evenly from `from` to `to`). */
  parts: Record<string, { row: number; from: number; to: number }>;
  /** Each row's distance back from the front (metres) and its riser's height. */
  rows: readonly { back: number; up: number }[];
  /** Where the conductor stands, facing the performers (−z). */
  conductor?: { x: number; z: number };
  /** Where the audience's ears are, for a world placing seats: a middle and a depth. */
  audience?: { x: number; z: number; depth: number };
  /**
   * Where each instrument part's player is, and which way it faces (radians about y, 0 toward the audience): by its
   * part's id. An organ's console is best on the audience's left at 2π/3, across the stage and a little toward the
   * choir, so its hands are seen from the audience and its console is not between them.
   */
  players?: Record<string, { x: number; z: number; facing: number }>;
  /** The room: how far back a performer carries (`music-acoustics.ts`). Left out, open air. The echo is the world's. */
  acoustics?: Acoustics;
  /**
   * A part's own level, in dB, by its id: on top of the kit's (players brought up to `PLAYER_LOUDNESS` from their own
   * parts, singers as made). `{ organ: -3 }` a little under the kit's; left out, 0 for each.
   */
  levels?: Record<string, number>;
}

/** The usual layout of an SATB choir: sopranos and altos in front, tenors and basses behind on a riser. */
export const SATB_LAYOUT: StageLayout = {
  // The back row stands between the front row's singers, so every face is seen from the front.
  parts: { S: { row: 0, from: -3, to: -0.5 }, A: { row: 0, from: 0.5, to: 3 }, T: { row: 1, from: -3.6, to: -1.1 }, B: { row: 1, from: 1.1, to: 3.6 } },
  rows: [
    { back: 0, up: 0 },
    { back: 1.4, up: 0.6 },
  ],
  conductor: { x: 0, z: 2 },
  audience: { x: 0, z: 7, depth: 8 },
};

/** A performer's own look, by default: the robe and halo of a choir, its colours by its part, its mark by its seed. */
export function performerLook(part: Performance["parts"][number], performer: Performer): Look {
  const base = generatedLook(`performer:${performer.seed ?? performer.id}`);
  const accent = part.kind === "instrument" ? "#ffd27f" : part.id === "S" || part.id === "T" ? "#b48cff" : "#7ff5c4";
  return { ...base, color: "#e8e2f2", accent, light: accent, accessory: "halo", body: "robe", finish: "matte" };
}

interface Performing {
  /** A singer, or a player at its instrument. `waits`: on the stage with nothing in this work. */
  kind: "singer" | "player";
  /** A seated player: the top of its seat, in the stage's frame. */
  seat?: number;
  instrument: InstrumentDecl | null;
  waits?: boolean;
  part: string;
  performer: Performer;
  figure: DocentFigure;
  /** Where its feet are on the stage, and which way it faces (radians about y, 0 toward the audience). */
  place: THREE.Vector3;
  facing: number;
  dynamics: readonly (readonly [number, number])[] | undefined;
  temper: { scale: number; phase: number };
  now: { lift: number; lean: number; raise: number; open: number };
  /** Where its hands are going, in its body's own space: what its arms reach for. */
  hands: { right: HandPlace; left: HandPlace };
  face: string | null;
  side: number;
  voice: StandInVoice | null;
  /** Its own part, as held (`usePart`), and how to stop hearing that more of it has come. Null: a stand-in sings. */
  made: HeldPart | null;
  unlisten: (() => void) | null;
  /** Its own part playing (a window at a time), into its place in the room. */
  playing: PartPlayer | null;
  panner: PannerNode | null;
  /** Its own level: the kit's (a player's, from its part as measured so far) and the world's, in dB; and its gain. */
  loud: {
    kit: number;
    world: number;
    /** The part it measures, how many of its windows it has measured, and whether enough to be heard at its level. */
    of: HeldPart | null;
    meter: LoudnessMeter | null;
    measured: number;
    ready: boolean;
    gain: GainNode | null;
    /** The measuring under way, if any: one at a time. */
    measuring: object | null;
  };
  idle: IdleTemper;
  around: Around;
  /** An instrument in its hands (`InstrumentDecl.held`): its model and bow, in its body's space, and where they are now. */
  held?: { instrument: THREE.Object3D; bow: THREE.Object3D | null; pose: HeldPose | null; body?: HeldBody };
  /** Its instrument and bow, made with the choir and drawn with every other player's in one call, until they are in its hands. */
  heldModels?: { instrument: THREE.Object3D; bow: THREE.Object3D | null };
  /** Its body's joints by name, found once for the body it has (a search of its every part, each frame, otherwise). */
  joints?: { body: THREE.Object3D; byName: Map<string, THREE.Object3D | null> };
}

const at0 = () => ({ at: new THREE.Vector3(), fingers: new THREE.Vector3(0, -1, 0.2).normalize(), palm: new THREE.Vector3(1, 0, 0) });

/**
 * A choir's group. While it, or anything it stands in, is hidden, three.js walks none of what it holds: its own place
 * is kept (`localToWorld` on it is right), but its figures' bones keep the places they had, at no cost a frame, until
 * it is seen again, when all are brought up to date at once. Without this, three.js works out every bone of every
 * figure each frame, hidden or not (`matrixWorldAutoUpdate` stops only the object's own): 2,736 bones for a choir of
 * 48. Something that reads a hidden figure's places (a ray cast at it) reads where it last stood.
 */
class Stage extends THREE.Group {
  override updateMatrixWorld(force?: boolean): void {
    for (let o: THREE.Object3D | null = this; o; o = o.parent) {
      if (o.visible) continue;
      if (this.matrixAutoUpdate) this.updateMatrix();
      if (this.matrixWorldAutoUpdate) {
        if (this.parent) this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix);
        else this.matrixWorld.copy(this.matrix);
      }
      // Seen again, everything it holds is brought up to date.
      this.matrixWorldNeedsUpdate = true;
      return;
    }
    super.updateMatrixWorld(force);
  }
}

export class Choir implements PartTaker {
  /** Put this in the scene where the stage is: its +z faces the audience. */
  readonly group: THREE.Group = new Stage();
  readonly performers: Performing[] = [];
  /** Its words on the visitor's screen, unless the world said not; null while its work has none. */
  get captions(): Captions | null {
    return this.words;
  }
  private words: Captions | null;
  /** How its words are shown (the world's `captions`), for a work it changes to; null where the world said not. */
  private readonly wordsAs: { part?: string; near?: number; far?: number } | null;
  /** The work it performs now (`perform` changes it). */
  get performance(): Performance {
    return this.work;
  }
  private work: Performance;
  /** Whether it was seen last frame: a hidden choir's figures are posed by nothing (and three.js walks none: `Stage`). */
  private seen = true;
  /** The room it performs in. */
  readonly room: Acoustics;
  private carry: Acoustics = ACOUSTICS.open;
  private startAt: number | null = null;
  private level = 1;
  private audio: { ctx: BaseAudioContext; out: GainNode } | null = null;
  private looking: ReturnType<typeof setInterval> | null = null;
  /** The timeline it is kept to, while it plays (`start(…, { keep })`), and how it has kept to it. */
  private keeping: InStep | null = null;
  /** Disposed: a part handed on later (a fetch still on its way) is not held. */
  private disposed = false;
  private heardFrom: THREE.Vector3 | null = null;
  private rows: Performing[][] | null = null;
  private readonly world = new THREE.Vector3();
  /** Where the world serves the kit's Docent files. */
  private readonly docentAt: string | undefined;
  /** What its players' seats are drawn in: the world's, or its own alloy (made at its first seat). */
  private readonly furniture: THREE.Material | null;
  private ownFurniture: Alloy | null = null;
  /** Every held instrument and bow, in one draw (`music-held-batch.ts`). */
  private heldBatch: THREE.BatchedMesh | null = null;
  private readonly levels: Record<string, number>;

  constructor(
    performance: Performance,
    layout: StageLayout = SATB_LAYOUT,
    o: {
      /** Where the world serves the kit's Docent files. Left out, "/docent/kit/". */
      at?: string;
      /** Each performer's look. Left out, `performerLook`. */
      look?: (part: Performance["parts"][number], performer: Performer) => Look;
      /** The words on the visitor's screen while it sings: on unless `false`; a part to follow, and distances. */
      captions?: boolean | { part?: string; near?: number; far?: number };
      /** The rest of a programme's performers, with nothing in this work: each stands in its place and waits. */
      waiting?: readonly Performance["parts"][number][];
      /**
       * What its players' seats are drawn in: a world's own alloy (`createAlloy`), so they match its benches. Left out,
       * an alloy of the choir's own, in the players' gold.
       */
      furniture?: THREE.Material;
    } = {},
  ) {
    this.work = performance;
    this.furniture = o.furniture ?? null;
    this.room = layout.acoustics ?? ACOUSTICS.open;
    this.levels = { ...layout.levels };
    this.docentAt = o.at;
    const cap = o.captions === false ? null : typeof o.captions === "object" ? o.captions : {};
    this.wordsAs = cap;
    const words = cap && typeof document !== "undefined" ? captionedPerformer(performance, cap.part) : null;
    this.words = words && cap ? new Captions(words, document.body, cap) : null;
    // Risers: one step for each row above the floor, as wide as the parts on it.
    // What stands still on the stage (its risers, the players' consoles and stands, their seats): drawn as one mesh for
    // each material once all are placed (`onePerMaterial`), a few draws however big the band.
    const still = new THREE.Group();
    still.name = "stage";
    const riserPaint = new THREE.MeshStandardMaterial({ color: 0x3a2f45, roughness: 0.8 });
    layout.rows.forEach((r, i) => {
      if (r.up <= 0) return;
      const spans = Object.values(layout.parts).filter((p) => p.row === i);
      if (!spans.length) return;
      const from = Math.min(...spans.map((p) => p.from)) - 0.7;
      const to = Math.max(...spans.map((p) => p.to)) + 0.7;
      const riser = new THREE.Mesh(new THREE.BoxGeometry(to - from, r.up, 1.2), riserPaint);
      riser.position.set((from + to) / 2, r.up / 2, -r.back);
      still.add(riser);
    });
    const own = new Set(performance.parts.map((p) => `${p.kind}:${p.id}`));
    const quiet = (o.waiting ?? []).filter((p) => !own.has(`${p.kind}:${p.id}`)).map((p) => ({ ...p, performers: p.performers.map((f) => ({ ...f, notes: [], syllables: [] })), dynamics: undefined }));
    let n = 0;
    // Where each player sits: the world's own place, else the kit's orchestra (`orchestraLayout`), for every instrument
    // on the stage, this work's and those waiting through it, so each sits in the same place whatever is playing.
    const placed = orchestraLayout(layout, [...performance.parts, ...quiet].filter((p) => p.kind === "instrument" && p.performers[0]).map((p) => ({ id: p.id, label: p.label, instrument: instrumentFor(p.sound) })));
    for (const part of [...performance.parts, ...quiet]) {
      const waits = quiet.includes(part as (typeof quiet)[number]);
      const look = o.look ?? performerLook;
      if (part.kind === "instrument") {
        const performer = part.performers[0];
        if (!performer) continue;
        const decl = instrumentFor(part.sound);
        // Left out, as the kit lays an orchestra out: keys on the audience's left, facing across the stage and turned
        // 30° from that toward the choir, its hands seen from the audience over its right shoulder, its console beyond
        // them (turned toward the audience, the console stood between them and its hands).
        const spot = layout.players?.[part.id] ?? placed[part.id]!;
        // Its pipes' front to the audience, however its console is turned.
        const model = instrumentModel(decl, { front: -spot.facing });
        model.position.set(spot.x, 0, spot.z);
        model.rotation.y = spot.facing;
        still.add(model);
        // Its seat, under where it sits: the player sits as an orchestra's do.
        const seat = instrumentSeat(decl, this.furniture ?? (this.ownFurniture ??= createAlloy("#ffd27f", { gloss: 0.5 })));
        if (seat) {
          seat.position.set(spot.x, 0, spot.z);
          seat.rotation.y = spot.facing;
          still.add(seat);
        }
        this.add(part, performer, look(part, performer), { emoji: decl.kind === "keys" ? "🎹" : ["violin", "viola", "cello", "contrabass"].includes(decl.id) ? "🎻" : "🎵", title: part.label }, new THREE.Vector3(spot.x, 0, spot.z), spot.facing, "player", decl, n++, waits, o.at);
        const top = seatTop(decl);
        if (seat && top !== null) this.performers.at(-1)!.seat = top;
        continue;
      }
      const at = layout.parts[part.id];
      if (!at) continue;
      const row = layout.rows[at.row] ?? { back: 0, up: 0 };
      part.performers.forEach((performer, k) => {
        const x = part.performers.length === 1 ? (at.from + at.to) / 2 : at.from + ((at.to - at.from) * k) / (part.performers.length - 1);
        this.add(part, performer, look(part, performer), { emoji: "🎵", title: `${part.label} ${k + 1}` }, new THREE.Vector3(x, row.up, -row.back), 0, "singer", null, n++, waits, o.at);
      });
    }
    this.group.add(onePerMaterial(still));
    // Each player's held instrument and bow, made now so that all of them are drawn in one call, wherever its player is.
    for (const s of this.performers) {
      const h = s.kind === "player" && s.instrument?.held ? heldModel(s.instrument) : null;
      if (h) s.heldModels = { instrument: h, bow: bowModel(s.instrument!) };
    }
    this.heldBatch = heldInOneDraw(this.performers.flatMap((s) => (s.heldModels ? [s.heldModels.instrument, ...(s.heldModels.bow ? [s.heldModels.bow] : [])] : [])), this.group);
    if (this.heldBatch) this.group.add(this.heldBatch);
    this.singersLeveled();
  }

  /**
   * Its singers at the kit's level for a choir of their number (`singerLevel`): so many voices summed sit over the
   * place's own sounds, not into the one limiter. Those waiting through the work are not counted.
   */
  private singersLeveled(): void {
    const singers = this.performers.filter((s) => s.kind === "singer" && !s.waits);
    for (const s of singers) s.loud.kit = singerLevel(singers.length);
  }

  /**
   * Changes works in place: the figures stay where they stand, and each takes the new work's notes, words and dynamics
   * by its part and its place in it (the first soprano the first soprano's). It stops, and lets every part go first
   * (`forget`): give it the new work's parts (`makeSingerParts(from, choir)`), then `start`, as for the first. A
   * performer with nothing in the new work stands and waits through it, as one the choir was built waiting does
   * (`o.waiting`). A part the new work has that this choir has no place for (a part it wasn't built with, more singers
   * in a part than it has, or another instrument in a player's place) is refused, by its name, and nothing is changed:
   * build a choir with every work's cast (`o.waiting`) to change between them.
   */
  perform(next: Performance): void {
    if (this.disposed) throw new Error("This choir is disposed: build another.");
    const kindOf = (p: Performance["parts"][number]): Performing["kind"] => (p.kind === "instrument" ? "player" : "singer");
    // Each part's places, in the order they were made: a part's singers left to right, as they were laid out.
    const places = new Map<string, Performing[]>();
    for (const s of this.performers) places.set(`${s.kind}:${s.part}`, [...(places.get(`${s.kind}:${s.part}`) ?? []), s]);
    // The kit's one rule for whether a work fits (`castMisfits`, @nswp/core), which `nswp music check` holds a world's
    // served works to as well.
    const misfit = castMisfits(this.performers.map((s) => ({ kind: s.kind, part: s.part, instrument: s.instrument?.id })), next, (sound) => instrumentFor(sound).id)[0];
    if (misfit) throw new Error(`${misfit}: build it with every work's cast (o.waiting).`);
    this.forget();
    const parts = new Map(next.parts.map((p) => [`${kindOf(p)}:${p.id}`, p]));
    for (const [key, list] of places) {
      const part = parts.get(key);
      list.forEach((s, k) => {
        const performer = part?.performers[k];
        if (performer && part) {
          s.performer = performer;
          s.dynamics = part.dynamics;
          delete s.waits;
          if (performer.seed !== undefined) s.temper = temperament(performer.seed);
        } else {
          // Nothing in this work: it stands and waits through it.
          s.performer = { ...s.performer, notes: [], syllables: [] };
          s.dynamics = undefined;
          s.waits = true;
        }
        s.now = { lift: 0, lean: 0, raise: 0, open: 0 };
        s.face = "";
      });
    }
    this.work = next;
    this.singersLeveled();
    // Its words: the new work's, shown as the world asked; the visitor's switch kept.
    const words = this.wordsAs && typeof document !== "undefined" ? captionedPerformer(next, this.wordsAs.part) : null;
    if (this.words) this.words.follow(words);
    else if (words && this.wordsAs) this.words = new Captions(words, document.body, this.wordsAs);
  }

  private add(part: Performance["parts"][number], performer: Performer, look: Look, designation: { emoji: string; title: string }, place: THREE.Vector3, facing: number, kind: "singer" | "player", instrument: InstrumentDecl | null, n: number, waits: boolean, at?: string): void {
    const figure = createDocent(look, { designation, ...(at ? { at } : {}) });
    this.group.add(figure.group);
    const seed = performer.seed ?? n + 1;
    this.performers.push({ kind, instrument, ...(waits ? { waits } : {}), part: part.id, performer, figure, place, facing, dynamics: part.dynamics, temper: temperament(seed), now: { lift: 0, lean: 0, raise: 0, open: 0 }, hands: { right: at0(), left: at0() }, face: "", side: n % 2 ? 1 : -1, voice: null, made: null, unlisten: null, playing: null, panner: null, loud: { kit: 0, world: Number.isFinite(this.levels[part.id]) ? this.levels[part.id]! : 0, of: null, meter: null, measured: 0, ready: false, gain: null, measuring: null }, idle: idleTemper(seed), around: { left: null, right: null } });
  }

  /** Its players' parts, by their performers' ids, as `makeParts` takes them (`instruments`): the instruments of this work. */
  get players(): string[] {
    return this.performers.filter((s) => s.kind === "player" && !s.waits).map((s) => s.performer.id);
  }

  /** Where the performance is now, in its seconds; null when it is not playing. */
  get at(): number | null {
    return this.startAt === null || !this.audio ? null : this.audio.ctx.currentTime - this.startAt;
  }

  /**
   * Where the performance is as the visitor hears it: `at` less the time a sound takes to reach their ears
   * (`heardLatency`: about 50 ms on a desk's speakers, 150 to 250 ms more over Bluetooth). Each frame's figures (mouths,
   * hands, keys, bows) and the words on screen go by this, so they are seen with the sound, not before it. Null when it
   * is not playing.
   */
  get heardAt(): number | null {
    const at = this.at;
    return at === null ? null : at - heardLatency(this.audio?.ctx);
  }

  /**
   * Starts `from` seconds into the performance. `ctx` and `out` are the world's: on the kit, `ctx.audio.context` and
   * `ctx.audio.music`, so it is heard at the visitor's music level, rings with the place's echo, goes quiet at "All
   * sound off" and passes the kit's limiter (do not also `setLevel` it then). It brings no echo of its own. `echo`: the
   * world's echo is on here, and its voices carry twice as far, as the kit's echo follows each one's fall-off.
   */
  start(ctx: BaseAudioContext, out: AudioNode, from = 0, o: { echo?: boolean; keep?: () => number | null } = {}): void {
    this.stop();
    // Kept to a timeline others share: begun exactly where it is, and moved back to it whenever it slips (`InStep`).
    this.keeping = o.keep ? new InStep(o.keep) : null;
    const there = this.keeping?.now ?? null;
    const gain = ctx.createGain();
    gain.gain.value = this.level;
    gain.connect(out);
    this.carry = o.echo ? { ...this.room, heardTo: this.room.heardTo * 2 } : this.room;
    this.audio = { ctx, out: gain };
    // On a sample of the audio clock, so every window of every part starts on one.
    // A moment ahead, so its first windows are placed before they are due; kept to a timeline, at the timeline itself
    // (the opening moment heard from where it has got to by then), so it doesn't begin behind everyone else.
    const begins = there !== null ? ctx.currentTime - there : ctx.currentTime + 0.15 - from;
    this.startAt = ctx.sampleRate > 0 ? Math.round(begins * ctx.sampleRate) / ctx.sampleRate : begins;
    this.group.updateMatrixWorld(true);
    // Each part's next windows, decoded and scheduled a little ahead (an offline render asks for them itself: `look`).
    if (!("startRendering" in ctx)) this.looking = setInterval(() => void this.look(), PLAY_LOOK_S * 1000);
    for (const s of this.performers) {
      if (s.waits) continue;
      if (s.made) this.playPart(s);
      else if (s.kind === "player") continue; // silent until its own part is made: no stand-in for an instrument
      else {
        s.voice = new StandInVoice(ctx, this.gainOf(s), { room: this.carry });
        this.voiceAt(s);
        s.voice.at(this.world.x, this.world.y, this.world.z);
        s.voice.play(sungNotes(s.performer, FORMANT_SCALE[s.part] ?? 1, Math.max(0, there ?? from)), this.startAt);
      }
    }
  }

  /**
   * How it has kept to the timeline it was started on (`start(…, { keep })`): its last reading (its position less the
   * timeline's, in seconds), and the moves it made and their sum. Null when it keeps to none.
   */
  get inStep(): { gap: number | null; moves: number; moved: number } | null {
    const k = this.keeping;
    return k ? { gap: k.gap, moves: k.moves, moved: k.moved } : null;
  }

  /**
   * Moved `by` seconds on the audio clock (its position less the timeline's): its second 0 that much later, every part
   * placed again from a moment a little ahead (`PartPlayer.moveTo`), every stand-in's notes again from where it is now.
   */
  private moveBy(by: number): void {
    if (!this.audio || this.startAt === null) return;
    const { ctx } = this.audio;
    const to = this.startAt + by;
    this.startAt = ctx.sampleRate > 0 ? Math.round(to * ctx.sampleRate) / ctx.sampleRate : to;
    const at = Math.max(0, ctx.currentTime - this.startAt);
    for (const s of this.performers) {
      s.playing?.moveTo(this.startAt);
      if (s.voice) {
        s.voice.stop();
        s.voice.play(sungNotes(s.performer, FORMANT_SCALE[s.part] ?? 1, at), this.startAt);
      }
    }
  }

  /**
   * A performer's own part (mono, from the performance's second 0), in place of its stand-in: as `makeParts` and
   * `fetchServedParts` hand each (pass the choir itself), held as it came and decoded a window at a time as it is due.
   * As more of it comes (a served part's opening, then the rest) it plays on. Another part given in its place (made here
   * after a served one failed) takes over at one moment, at the same sample. Once the choir is disposed, nothing is held
   * (false).
   */
  usePart(performer: string, part: HeldPart): boolean {
    if (this.disposed) return false;
    const s = this.performers.find((x) => x.performer.id === performer && !x.waits);
    if (!s) return false;
    if (s.made !== part) {
      s.unlisten?.();
      s.made = part;
      s.unlisten = part.listen(() => {
        if (s.made !== part) return;
        if (s.kind === "player") this.measure(s);
        if (s.playing?.part === part) void s.playing.look();
      });
      if (s.kind === "player") this.measure(s);
    }
    // Its first window ready, so the work begins at once when it is asked to (as when parts were held decoded whole).
    part.prime?.();
    if (this.audio && this.startAt !== null) {
      s.voice?.dispose();
      s.voice = null;
      this.playPart(s);
    }
    return true;
  }

  /**
   * A performer's own part as samples (mono, from the performance's second 0): held as given (the caller's own copy, not
   * copied again) and played a window at a time. Given again, longer, it carries on from the same sample.
   */
  useSamples(performer: string, samples: Float32Array, rate: number): boolean {
    return this.usePart(performer, new SamplesPart(samples, rate));
  }

  /**
   * A part's own level, in dB, on top of the kit's: every performer of the part (its id) is brought to it over about a
   * second. As `StageLayout.levels`, while it plays.
   */
  setPartLevel(part: string, db: number): void {
    if (!Number.isFinite(db)) return;
    this.levels[part] = db;
    for (const s of this.performers) if (s.part === part) this.leveled(s, true);
  }

  /** The level a performer is played at now, in dB (the kit's and the world's): 0 for a singer the world left as made. */
  levelOf(performer: string): number | null {
    const s = this.performers.find((x) => x.performer.id === performer && !x.waits);
    return s ? s.loud.kit + s.loud.world : null;
  }

  /**
   * A player's part measured (`LoudnessMeter`) a window at a time, each decoded, measured and let go: its first
   * `MEASURE_AT_ONCE_S` before it is first heard, so it is heard at its level from its first note; the rest as it comes.
   * Each time more is measured, its level follows (`leveled`), over about a second.
   */
  private measure(s: Performing): void {
    const part = s.made;
    const l = s.loud;
    if (!part) return;
    // A part in another's place (made here after a served one failed) is measured afresh.
    if (l.of !== part) Object.assign(l, { of: part, meter: null, measured: 0, ready: false, measuring: null });
    if (l.measuring) return;
    const run = {};
    l.measuring = run;
    const mine = () => s.made === part && l.of === part && l.measuring === run;
    const more = async (): Promise<void> => {
      while (mine() && l.measured < part.windows.length) {
        const i = l.measured;
        const w = part.windows[i]!;
        let d: DecodedWindow;
        try {
          d = await part.decode(i, WINDOW_RATE);
        } catch {
          break;
        }
        if (!mine()) break;
        const rate = d.buffer.sampleRate;
        l.meter ??= new LoudnessMeter(rate);
        const from = Math.round(d.skip * rate);
        const to = w.end === null ? d.buffer.length : Math.min(d.buffer.length, from + Math.round((w.end - w.start) * rate));
        l.meter.next(d.buffer.getChannelData(0).subarray(from, to));
        l.measured = i + 1;
        l.kit = playerLevel(l.meter.now);
        const first = !l.ready;
        if (first && (w.end === null || w.end >= MEASURE_AT_ONCE_S || (part.whole && l.measured === part.windows.length))) {
          l.ready = true;
          this.leveled(s, false);
          if (this.audio && this.startAt !== null) this.playPart(s);
        } else if (l.ready) this.leveled(s, true);
      }
      if (l.measuring !== run) return;
      l.measuring = null;
      // More came while the last was measured.
      if (s.made === part && l.of === part && l.measured < part.windows.length) this.measure(s);
    };
    void more();
  }

  /** A performer's own gain, at its level, into the choir's output: made the first time it is heard in a start. */
  private gainOf(s: Performing): GainNode {
    if (!s.loud.gain) {
      const { ctx, out } = this.audio!;
      s.loud.gain = ctx.createGain();
      s.loud.gain.connect(out);
      this.leveled(s, false);
    }
    return s.loud.gain;
  }

  /** Its gain to its level now: at once (before it is heard), or over about a second. */
  private leveled(s: Performing, ramp: boolean): void {
    s.loud.world = Number.isFinite(this.levels[s.part]) ? this.levels[s.part]! : 0;
    const g = s.loud.gain;
    if (!g || !this.audio) return;
    const to = 10 ** ((s.loud.kit + s.loud.world) / 20);
    if (ramp) g.gain.setTargetAtTime(to, this.audio.ctx.currentTime, LEVEL_RAMP_S / 3);
    else {
      g.gain.cancelScheduledValues(this.audio.ctx.currentTime);
      g.gain.value = to;
    }
  }

  /** How loud the loudest of its performers is at `from` (a gain, 1 near them), by the room's fall-off for its voices. */
  heardLevel(from: THREE.Vector3): number {
    let most = 0;
    const at = new THREE.Vector3();
    for (const s of this.performers) {
      if (s.waits) continue;
      most = Math.max(most, levelAt(this.carry, s.figure.group.getWorldPosition(at).distanceTo(from)));
    }
    return most;
  }

  /**
   * How far a performer stands from `from` (a point in the world), in metres: for `makeSingerParts`' `distance`, so the
   * nearest singers' parts are fetched first. Infinity for one this choir hasn't.
   */
  distanceTo(performer: string, from: THREE.Vector3): number {
    const s = this.performers.find((x) => x.performer.id === performer);
    return s ? s.figure.group.getWorldPosition(new THREE.Vector3()).distanceTo(from) : Number.POSITIVE_INFINITY;
  }

  /** Its level, 0 to 1, for a world playing it on its own output. On the kit's `ctx.audio.music` leave it at 1. */
  setLevel(v: number): void {
    this.level = Math.max(0, Math.min(1, v));
    if (this.audio) this.audio.out.gain.setTargetAtTime(this.level, this.audio.ctx.currentTime, 0.05);
  }

  /** How many perform their own part (the rest stand-ins), and how many have a part in this work. */
  get partsReady(): number {
    return this.performers.filter((s) => s.made).length;
  }
  get partsTotal(): number {
    return this.performers.filter((s) => !s.waits).length;
  }

  /** Where a performer's voice comes from: its head, in the world. */
  private voiceAt(s: Performing): void {
    this.world.copy(s.place).add(new THREE.Vector3(0, DOCENT_STANDING_EYES, 0));
    this.group.localToWorld(this.world);
  }

  /**
   * A performer's own part, sounding from where the music is (`PartPlayer`): its windows placed on the audio clock from
   * now on. A part in another's place (made here after a served one failed) takes over at one moment a little ahead, at
   * the same sample, so the bar is the one everyone hears.
   */
  private playPart(s: Performing): void {
    if (!this.audio || this.startAt === null || !s.made) return;
    // A player is heard only once its opening is measured, at its level from its first note.
    if (s.kind === "player" && !s.loud.ready) return;
    const { ctx } = this.audio;
    if (!s.playing) {
      const panner = ctx.createPanner();
      panner.panningModel = "HRTF";
      placeInRoom(panner, this.carry);
      this.voiceAt(s);
      panner.positionX.value = this.world.x;
      panner.positionY.value = this.world.y;
      panner.positionZ.value = this.world.z;
      panner.connect(this.gainOf(s));
      s.panner = panner;
      s.playing = new PartPlayer(ctx, panner, this.startAt);
    }
    void s.playing.play(s.made);
  }

  /**
   * Every playing part's next windows decoded and placed on the clock. Asked every `PLAY_LOOK_S` while it plays; an
   * offline render asks for it itself (at each `suspend`), and awaits it.
   */
  async look(): Promise<void> {
    // Kept to a timeline: where it has slipped from it, moved back first (a work's end and what follows aren't kept).
    const at = this.at;
    const by = this.keeping?.look(at !== null && at >= 0 && at <= this.performance.seconds ? at : null) ?? null;
    if (by !== null) this.moveBy(by);
    await Promise.all(this.performers.map((s) => s.playing?.look()));
  }

  stop(): void {
    if (this.looking !== null) clearInterval(this.looking);
    this.looking = null;
    for (const s of this.performers) {
      s.voice?.dispose();
      s.voice = null;
      s.playing?.stop();
      s.playing = null;
      s.panner?.disconnect();
      s.panner = null;
      s.loud.gain?.disconnect();
      s.loud.gain = null;
    }
    this.audio?.out.disconnect();
    this.audio = null;
    this.startAt = null;
    this.keeping = null;
  }
  /**
   * Lets every performer's own part go (what it holds, as it came, and any window decoded), after stopping: the figures
   * stay where they stand. Each is a stand-in again until it is given its part once more (`usePart`).
   */
  forget(): void {
    this.stop();
    for (const s of this.performers) {
      s.unlisten?.();
      s.unlisten = null;
      s.made = null;
      Object.assign(s.loud, { of: null, meter: null, measured: 0, ready: false, measuring: null });
      if (s.kind === "player") s.loud.kit = 0;
    }
  }


  /**
   * Each frame: every performer from the music (or waiting), and the listener where the visitor's head is. `head` is
   * the visitor's eyes and the way they face, in the world; `immersive` in a headset (the words are then drawn in the
   * scene).
   */
  update(dt: number, head?: { at: THREE.Vector3; forward: THREE.Vector3; immersive?: boolean }): void {
    // What is seen goes with what is heard: the music as it reaches the visitor's ears, not as it is scheduled.
    const t = this.heardAt;
    if (head) this.heardFrom = (this.heardFrom ?? new THREE.Vector3()).copy(head.at);
    // Hidden (it, or what it stands in, not visible): nothing of it is posed, and three.js walks none of its figures'
    // bones, until it is seen again; then each takes up where the music is. What is heard goes on, from where the
    // visitor is (below).
    let shown = true;
    for (let o: THREE.Object3D | null = this.group; o; o = o.parent) if (!o.visible) shown = false;
    if (shown !== this.seen) {
      this.seen = shown;
      if (!shown) this.captions?.hide();
    }
    if (!shown) {
      this.heard(head);
      return;
    }
    // Its own seats' alloy: its light travels along their seams, as a world's furniture's does.
    this.ownFurniture?.tick(performance.now() / 1000);
    let root: THREE.Object3D = this.group;
    while (root.parent) root = root.parent;
    const xr = head?.immersive && root !== this.group ? { at: head.at, forward: head.forward, root } : null;
    // The words follow the voices (`captionStrengthOfLevel`): as loud as the loudest singer is where the visitor is,
    // by the same fall-off their voices have in this room, the echo's longer reach included.
    if (this.captions) this.captions.update(this.heardFrom ? t : null, this.heardFrom ? this.heardFrom.distanceTo(this.group.getWorldPosition(new THREE.Vector3())) : Infinity, xr, this.heardFrom ? this.heardLevel(this.heardFrom) : 0);
    this.heard(head);
    const file = docentFileNow(this.docentAt);
    const beat = t === null ? null : beatAt(this.performance.timeline, Math.max(0, t));
    const waiting = t === null || !beat || t > this.performance.seconds + 1;
    // The wall clock, not the performance's: every device shows the same performer looking the same way while it waits.
    const now = (Date.now() / 1000) % 86_400;
    const talks = waiting ? this.talking(now) : null;
    // How much of each Docent to work out, nearest first, as a room does (the kit's limits). Only the choir's own place
    // is needed for that: each figure works out its own as it is posed, and the renderer the rest once a frame.
    // Working out every part of every figure here as well cost as much as the renderer's pass over the whole hall.
    this.group.updateWorldMatrix(true, false);
    const eyes = this.performers.map((s) => this.group.localToWorld(s.place.clone().add(new THREE.Vector3(0, DOCENT_STANDING_EYES, 0))));
    const plan = docentPlan(eyes.map((e) => (this.heardFrom ? e.distanceTo(this.heardFrom) : 0)), DOCENT_LIMITS);
    this.performers.forEach((s, i) => {
      // Waiting: before a work, between works, a long rest in one, or (a programme's other performer) all through it.
      const rest = waiting ? 0 : s.waits ? Infinity : s.kind === "singer" ? doingAt(s.performer, t!).next : 0;
      const idle = waiting || rest > LONG_REST ? idlePose(s.idle, now, s.around, talks?.get(s) ?? null, !waiting) : null;
      let gaze = { yaw: 0, pitch: 4 };
      let to: { right: HandPlace; left: HandPlace } | null = null;
      let k = 1 - Math.exp(-dt / 0.45);
      const torso = file?.torso;
      const bodyEyes = file?.eyes ?? DOCENT_STANDING_EYES;
      const held = s.kind === "player" && s.instrument?.held && s.heldModels && file ? s.instrument.held : null;
      if (held && file) {
        // An instrument in its hands: held as it is held, played by the notes sounding, rested while it waits.
        const body = s.figure.model.getObjectByName("docent") ?? s.figure.model;
        const unit = 1 / (body.scale.y || 1);
        // Its joints where they are now, as it sits, in its body's own space.
        body.updateWorldMatrix(true, true);
        // Its joints found once, and read from the matrices just worked out (`getWorldPosition` would work out every
        // ancestor's again).
        if (s.joints?.body !== body) s.joints = { body, byName: new Map() };
        const byName = s.joints.byName;
        const joint = (name: string) => {
          if (!byName.has(name)) byName.set(name, body.getObjectByName(name) ?? null);
          const b = byName.get(name);
          return b ? body.worldToLocal(new THREE.Vector3().setFromMatrixPosition(b.matrixWorld)) : new THREE.Vector3();
        };
        const floor = body.worldToLocal(this.group.localToWorld(s.place.clone())).y;
        const heldBody = { neck: joint("neck"), eye: joint("eye"), shoulder: { left: joint("leftUpperArm"), right: joint("rightUpperArm") }, knee: { left: joint("leftLowerLeg"), right: joint("rightLowerLeg") }, reach: file.arms.upper + file.arms.fore, floor, unit };
        const pose = heldPose(held, heldBody, s.waits ? null : s.performer, waiting ? null : t);
        if (!s.held) {
          const { instrument, bow } = s.heldModels!;
          body.add(instrument);
          if (bow) body.add(bow);
          s.held = { instrument, bow, pose: null };
          instrument.position.copy(pose.instrument.at);
          instrument.quaternion.copy(pose.instrument.turn);
        }
        // The instrument glides to where it is held, up to play or down to rest, in about a quarter of a second.
        const ki = 1 - Math.exp(-dt / 0.25);
        s.held.instrument.position.lerp(pose.instrument.at, ki);
        s.held.instrument.quaternion.slerp(pose.instrument.turn, ki);
        s.held.instrument.scale.setScalar(unit);
        // Its bow: resting, where it lies; playing, placed from its hand once its arms have moved (below).
        if (s.held.bow) {
          s.held.bow.visible = !!pose.bow;
          if (pose.bow) {
            s.held.bow.position.copy(pose.bow.at);
            s.held.bow.quaternion.copy(pose.bow.turn);
            s.held.bow.scale.setScalar(unit);
          }
        }
        s.held.pose = pose;
        s.held.body = heldBody;
        to = { left: pose.left, right: pose.right };
        k = 1 - Math.exp(-dt / (pose.doing === "resting" ? 0.3 : 0.06));
        gaze = pose.gaze;
        const face = pose.doing === "playing" && held.on !== "mouth" ? "happy" : null;
        if (face !== s.face) s.figure.showFace(face);
        s.face = face;
        s.figure.perform({ sway: pose.doing === "resting" || !beat ? 0 : 0.02 * Math.sin(Math.PI * (beat.beat - 1 + beat.phase)), breath: pose.breath, nod: 0, lean: pose.doing === "resting" ? 0 : 0.05 });
      } else if (idle) {
        gaze = idle.gaze;
        if (s.face !== null) s.figure.showFace(null);
        s.face = null;
        s.figure.perform({ sway: idle.sway, breath: 0.5 * idle.breath, nod: idle.nod, lean: 0 });
        if (torso) to = handsFor(idle.hands, bodyEyes, torso, 0, 0, idle.breath);
      } else if (t !== null && beat && s.kind === "player" && s.instrument?.kind === "keys" && s.instrument.keyboard) {
        // At the keys: the left hand over the lowest note sounding, the right over the highest, pressed as a note
        // begins; its eyes on the keys; a little sway on the beat while it plays.
        const notes = soundingAt(s.performer, t);
        const kb = s.instrument.keyboard;
        const down = { fingers: new THREE.Vector3(0, -0.6, 1).normalize(), palm: new THREE.Vector3(0, -1, 0.1).normalize() };
        // Its hands are placed in its body's own frame: where it sits, that frame is lowered onto its seat, so the keys'
        // height is taken from where its body is now, not from the floor it would stand on.
        const body = s.figure.model.getObjectByName("docent") ?? s.figure.model;
        const ownY = (y: number) => (s.seat === undefined ? y : (s.place.y + y - body.position.y) / (body.scale.y || 1));
        const place = (x: number, y: number): HandPlace => ({ at: new THREE.Vector3(x, ownY(y), kb.z), fingers: down.fingers.clone(), palm: down.palm.clone() });
        if (notes.length) {
          const lo = notes.reduce((a, b) => (b[2] < a[2] ? b : a));
          const hi = notes.reduce((a, b) => (b[2] > a[2] ? b : a));
          const press = (nt: (typeof notes)[number]) => (t - nt[0] < 0.12 ? 0.02 : 0);
          const lx = keyX(s.instrument, lo[2]);
          const rx = Math.min(lx - 0.12, keyX(s.instrument, hi[2]));
          to = { left: place(lx, kb.y + 0.05 - press(lo)), right: place(rx, kb.y + 0.05 - press(hi)) };
        } else to = { left: place(0.12, kb.y + 0.1), right: place(-0.12, kb.y + 0.1) };
        k = 1 - Math.exp(-dt / 0.08);
        gaze = { yaw: 0, pitch: -20 };
        const face = notes.length ? "happy" : null;
        if (face !== s.face) s.figure.showFace(face);
        s.face = face;
        s.figure.perform({ sway: notes.length ? 0.03 * Math.sin(Math.PI * (beat.beat - 1 + beat.phase)) : 0, breath: 0, nod: 0, lean: 0.04 });
      } else if (t !== null && beat) {
        const doing = doingAt(s.performer, t);
        // What the music asks of this singer now, its body glided toward it in about a fifth of a second.
        const e = expressionAt(s.performer, doing, t, s.dynamics);
        const g = gesture(e, s.temper);
        const kk = 1 - Math.exp(-dt / 0.2);
        s.now.lift += (g.lift - s.now.lift) * kk;
        s.now.lean += (g.lean - s.now.lean) * kk;
        s.now.raise += (g.raise - s.now.raise) * kk;
        s.now.open += (g.open - s.now.open) * kk;
        const pose = singerPose(doing, { beat: beat.beat, phase: (beat.phase + s.temper.phase) % 1 }, e.loud * (0.6 + 0.4 * s.temper.scale), s.side);
        if (pose.face !== s.face) s.figure.showFace(pose.face);
        s.face = pose.face;
        // A higher note lifts the chin: the head's pitch, in degrees.
        gaze = { yaw: 0, pitch: 4 + (s.now.lift * 180) / Math.PI };
        s.figure.perform({ sway: pose.sway, breath: pose.breath, nod: pose.nod, lean: s.now.lean });
        const way = singHandsAt(s.performer.seed ?? s.idle.seed, s.performer, t);
        if (torso) to = handsFor(way, bodyEyes, torso, s.now.raise, s.now.open, pose.breath);
        k = 1 - Math.exp(-dt / 0.18);
      }
      // Its head: on its place, at its eyes, turned to where it looks (+ to its left, up), facing the way it faces. A
      // seated player is drawn sitting, its body brought down until its hips are on its seat's top.
      if (s.seat !== undefined && file) {
        if (!s.figure.size?.sitting) s.figure.setSize({ eye: DOCENT_STANDING_EYES, reach: file.arms.upper + file.arms.fore, sitting: true });
        s.figure.setSeat(this.group.localToWorld(new THREE.Vector3(s.place.x, s.place.y + s.seat, s.place.z)).y);
        // Its feet on the stage's floor: left to itself, a seated figure puts them as low as its shins reach, through a
        // chair's floor (step 2's trial measured its ankles 10 cm under it).
        s.figure.setFloor(this.group.localToWorld(s.place.clone()).y);
      }
      s.figure.head.position.copy(s.place).add(new THREE.Vector3(0, DOCENT_STANDING_EYES, 0));
      s.figure.head.quaternion.setFromEuler(new THREE.Euler((gaze.pitch * Math.PI) / 180, s.facing + Math.PI + (gaze.yaw * Math.PI) / 180, 0, "YXZ"));
      const p = plan[i] ?? { level: 0 as const, moves: "full" as const };
      s.figure.step(dt, p.level, p.moves, p.onScreen);
      // Its hands: glided toward their places, kept out of its body as they go, and given to its arms to reach for.
      if (to && torso) {
        moveHand(s.hands.right, to.right, k, torso, -1);
        moveHand(s.hands.left, to.left, k, torso, 1);
        this.reachFor(s, torso);
      }
      // A bow in its right hand, from where its palm now is through where it crosses the string: in its hand and on the
      // string wherever its arm got to.
      const bowing = s.held?.pose?.contact && s.held.bow && s.instrument?.held?.bow;
      if (bowing) {
        const body = s.figure.model.getObjectByName("docent") ?? s.figure.model;
        const palm = body.getObjectByName("rightPalm");
        if (palm) {
          body.updateWorldMatrix(true, true);
          const frog = body.worldToLocal(palm.getWorldPosition(new THREE.Vector3()));
          const top = new THREE.Vector3(0, 0, 1).applyQuaternion(s.held!.instrument.quaternion);
          const unit = 1 / (body.scale.y || 1);
          const placed = bowThrough(frog, s.held!.pose!.contact!, top, s.instrument!.held!.bow!, unit);
          if (placed) {
            s.held!.bow!.position.copy(placed.at);
            s.held!.bow!.quaternion.copy(placed.turn);
          }
        }
      }
    });
  }

  /** The listener where the visitor's head is, while it plays. */
  private heard(head?: { at: THREE.Vector3; forward: THREE.Vector3 }): void {
    if (!head || !this.audio) return;
    const l = this.audio.ctx.listener;
    l.positionX.value = head.at.x;
    l.positionY.value = head.at.y;
    l.positionZ.value = head.at.z;
    l.forwardX.value = head.forward.x;
    l.forwardY.value = head.forward.y;
    l.forwardZ.value = head.forward.z;
  }

  /**
   * Its hands' places, in its body's own space, given to its arms as tracked hands (the kit's Docent reaches for a
   * hand made visible; its fingers along the grip's -Y, its palm along ±X), in its figure's group's space.
   */
  private reachFor(s: Performing, _torso: Torso): void {
    const model = s.figure.model.getObjectByName("docent") ?? s.figure.model;
    model.updateWorldMatrix(true, false);
    s.figure.group.updateWorldMatrix(true, false);
    const modelTurn = new THREE.Quaternion();
    const groupTurn = new THREE.Quaternion();
    const v = new THREE.Vector3();
    model.matrixWorld.decompose(v, modelTurn, v.clone());
    s.figure.group.matrixWorld.decompose(v, groupTurn, v.clone());
    const toGroup = groupTurn.clone().invert().multiply(modelTurn);
    ([[s.figure.hands[0], s.hands.left, 1], [s.figure.hands[1], s.hands.right, -1]] as const).forEach(([tracked, h, side]) => {
      const y = h.fingers.clone().negate().normalize();
      const x = h.palm.clone().multiplyScalar(side);
      x.addScaledVector(y, -x.dot(y));
      if (x.lengthSq() < 1e-9) x.set(side, 0, 0);
      x.normalize();
      const z = new THREE.Vector3().crossVectors(x, y);
      const inModel = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
      tracked.quaternion.copy(toGroup).multiply(inModel);
      tracked.position.copy(s.figure.group.worldToLocal(model.localToWorld(h.at.clone())));
      tracked.visible = true;
    });
  }

  /** Who stands beside whom: the singers row by row, and each one's neighbours as a turn of its head. */
  private neighbours(): Performing[][] {
    if (this.rows) return this.rows;
    const byRow = new Map<string, Performing[]>();
    for (const s of this.performers) {
      if (s.kind !== "singer") continue;
      const key = `${s.place.z.toFixed(2)}:${s.place.y.toFixed(2)}`;
      byRow.set(key, [...(byRow.get(key) ?? []), s]);
    }
    this.rows = [...byRow.values()].map((row) => row.sort((a, b) => a.place.x - b.place.x));
    const turn = (dx: number) => (Math.atan2(dx, 0.35) * 180) / Math.PI;
    for (const row of this.rows)
      row.forEach((s, i) => {
        const left = row[i + 1];
        const right = row[i - 1];
        s.around = { left: left ? turn(left.place.x - s.place.x) : null, right: right ? turn(right.place.x - s.place.x) : null };
      });
    return this.rows;
  }

  /** Which waiting singers are turned to a neighbour and talking now: both of a pair at once, never both ways. */
  private talking(now: number): Map<Performing, "left" | "right"> {
    const out = new Map<Performing, "left" | "right">();
    for (const row of this.neighbours()) {
      let before = false;
      for (let i = 0; i + 1 < row.length; i++) {
        const a = row[i]!;
        const b = row[i + 1]!;
        const talk: boolean = !before && chatting(hash01(a.idle.seed, b.idle.seed), (a.idle.sociable + b.idle.sociable) / 2, now);
        if (talk) {
          out.set(a, "left");
          out.set(b, "right");
        }
        before = talk;
      }
    }
    return out;
  }

  dispose(): void {
    this.disposed = true;
    this.forget();
    this.captions?.dispose();
    for (const s of this.performers) {
      // Its instrument and bow, in its hands or not yet: any shapes and paints of their own not drawn with the rest.
      for (const o of [s.heldModels?.instrument, s.heldModels?.bow])
        o?.traverse((m) => {
          if (!(m instanceof THREE.Mesh)) return;
          m.geometry.dispose();
          // The stand-ins' one material is every choir's: never let go.
          (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => !isStandInMaterial(x) && x.dispose());
        });
      s.figure.dispose();
    }
    this.ownFurniture?.dispose();
    this.heldBatch?.dispose();
    this.group.removeFromParent();
  }
}
