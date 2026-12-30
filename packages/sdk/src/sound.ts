/**
 * Sound: what a place sounds like, and what happens in it.
 *
 * Three layers, each with a volume of the visitor's own:
 *
 * - **Cues.** A short sound for something that happened: a step, a press, a
 *   door. There is a default for each, made in the browser from tones and
 *   noise. A world replaces any of them with a file of its own, or silences
 *   it; whatever it doesn't name keeps the default.
 * - **The place's music.** What the world gave it, or, when it gave none, a
 *   quiet music the kit makes from the place's name: the same for everyone
 *   there, different from place to place.
 * - **The visitor's own music.** Songs they added from their own device,
 *   kept in this browser for this site. Only they hear it, and the place's
 *   music steps back while it plays.
 *
 * What a world can't do is take the volumes: they are the visitor's. And
 * everything passes one limiter on the way out, so nothing a world names
 * can be louder than the kit lets anything be.
 *
 *   const sounds = createSounds({ context: THREE.AudioContext.getContext(), seed: "The Grove", theme: { cues: { step: "sounds/step.ogg" }, music: null } });
 *   addSoundControls(controls, sounds);
 *   sounds.play("cross");
 *   // each frame, with how far the visitor was moved: sounds.moved(metres)
 *
 * Browsers hold all sound back until the visitor touches the page, so
 * nothing here is heard before their first tap or key.
 */
import { VISITOR_DEFAULTS } from "@nswp/core";
import { cleanAcoustics } from "@nswp/core";
import { heardLatency, saidLatency, setSoundNudge } from "./audio-latency.js";
import { soundNote } from "./sound-note.js";
import { fileStore } from "./file-store.js";
import { createRoomBus, type RoomBus } from "./room-echo.js";
import {
  ambiencePlan,
  CUES,
  createHolds,
  DRY_CUES,
  JUMP_STEPS,
  cleanKit,
  cleanLevels,
  nextVariant,
  pieceName,
  stepShape,
  stepHeardFrom,
  heardFrom,
  type SoundPlace,
  type StepShape,
  type KitSounds,
  cleanSongs,
  cleanTheme,
  cueRecipe,
  LEVEL_WORDS,
  levelStep,
  nextLevel,
  nextNudge,
  nudgeWords,
  seeded,
  songRefusal,
  songTitle,
  SOUND_LIMITS,
  type CleanTheme,
  type Cue,
  type CuePart,
  type Song,
  type SoundLevels,
  type SoundTheme, STRIDE,
  cleanHow,
  JUKE_REPEATS,
  RESTART_AFTER,
  shuffledSongs,
  SKIP_SECONDS,
  songBeside,
  songClock,
  type JukeHow } from "./sound-store.js";
import { arrivedSettings, reportSettings } from "./settings.js";
import type { Controls, UiAction } from "./ui/model.js";

export { CUES, type Cue, type JukeHow, type Song, type SoundLevels, type SoundPlace, type SoundTheme } from "./sound-store.js";

export interface SoundsOptions {
  /** The page's sound context, if it has one already (three.js keeps one: `THREE.AudioContext.getContext()`). */
  context?: AudioContext;
  /** The world's own sounds. Left out, everything is the default. */
  theme?: SoundTheme | null;
  /** Wait for nextPiece before starting the world's playlist. Keep cues and voices independent. */
  manualMusic?: boolean;
  /** What the place's own music is made from when the world names none: its title is a good choice. */
  seed?: string;
  /** Where the theme's addresses are relative to. Left out, this page. */
  base?: string;
  /**
   * Where this site serves the kit's own sound files: a folder holding `sounds.json` (for example "/sounds/kit/").
   * With it, the defaults are those files: recorded cues, a hum, a piece of music. Without it, or where a file
   * can't be had, the defaults are the ones made in the browser.
   */
  kit?: string;
  /** Keep the visitor's volumes, their songs and how their music is played under these names. Left out, the kit's own, for this site. */
  keep?: { levels?: string; songs?: string; how?: string };
  /**
   * What the place sounds like as a room: `acoustics` from its world.json (core `cleanAcoustics`). With a reverb, the
   * place's cues and music, and the voices given to `room.input`, are heard with its echo. Left out, a dry room.
   */
  acoustics?: unknown;
  /**
   * Fetch no sound file before this settles (either way): the world's ready, so its cues, hum and music don't share
   * the link with what it needs to be drawn (the performance session's slow link: 19 cues, a 329 KB hum and a theme's
   * 1.18 MB first piece). Until then a cue played is the one made in the browser, as when a file can't be had. What
   * the kit's files are (`sounds.json`, 2 KB) is still read at once. Left out, the files are fetched at the visitor's
   * first touch, or at once where sound may already play, as before.
   */
  fetchAfter?: PromiseLike<unknown>;
}

export interface Jukebox {
  /** The visitor's songs, in the order they were added. */
  list(): Song[];
  /**
   * Songs heard from a service as they come, never kept (Wavlake, wavlake.ts): what plays, and what is to play after
   * it, in order. Next and previous go through these while one of them is playing, and through the visitor's own
   * songs while one of those is.
   */
  queued(): Song[];
  /** Play these, from this one (left out, the first), in place of what was queued: an album, or a song alone. */
  listen(songs: readonly Song[], from?: string): Promise<boolean>;
  /** Put these after what is queued, to play in turn. Those already queued stay where they are. */
  queueUp(songs: readonly Song[]): void;
  /** Keep a file as a song. Returns words for the visitor if it can't be kept, or null when it is. */
  add(file: Blob & { name?: string }): Promise<string | null>;
  remove(id: string): Promise<void>;
  /** Play a song, or carry on with the current one. Returns false if it couldn't be played. */
  play(id?: string): Promise<boolean>;
  pause(): void;
  /** The song after this one: in the order they were added, or in an order of chance where shuffle is on. */
  next(): Promise<boolean>;
  /** Back to the start of this song, or, in its first few seconds, to the song before it. */
  previous(): Promise<boolean>;
  /** Move within the current song: to this many seconds from its start. */
  seek(seconds: number): void;
  readonly playing: boolean;
  readonly current: Song | null;
  /** How far into the current song it is, in seconds. */
  readonly position: number;
  /** How long the current song is, in seconds: 0 until the browser has read that much of it. */
  readonly duration: number;
  /** How their music is played: shuffle, what happens at the end, and whether play and pause are on their bar. */
  readonly how: JukeHow;
  setHow(patch: Partial<JukeHow>): void;
  /**
   * What the jukebox is playing, as a line that can be sent to someone else:
   * for sharing music with people nearby, which is the visitor's to turn on.
   * It is the music as it is, whatever their own volume is set to.
   */
  output(): MediaStreamTrack;
}

export interface Sounds {
  /**
   * Play a cue: the world's, the default, or nothing if it is silenced or the visitor has effects off. With
   * `from`, it is heard from where somebody stands: quieter and duller the further off, and to their side.
   */
  play(cue: Cue, from?: SoundPlace): void;
  /**
   * Tell it how far the visitor was moved this frame, in metres: it makes
   * the steps. A long way at once is a jump, and lands. Give it what moved
   * them (keys, a tap, a stick), not how their head swayed.
   */
  moved(metres: number): void;
  /** They walked into something. */
  bump(): void;
  /**
   * Someone else took a step, heard from where they are (`from`): quieter and duller the further off, to their side,
   * at the visitor's effects volume, and silent where the world silenced its steps. Not spaced with the visitor's own
   * steps: whoever calls it keeps each person's own pace (presence.ts does, for the nearest few walking).
   */
  stepFrom(from: SoundPlace): void;
  /** How many of other people's steps have been heard (`stepFrom`). For tests. */
  readonly stepsFrom: number;
  /**
   * They jumped: two footsteps back to back, a little louder than a step (`JUMP_STEPS`). The world's own `step`
   * sound where it named one, silent where it silenced it, and at the visitor's own volume for effects.
   */
  jumped(): void;
  /**
   * They landed: the same as a jump's sound, two footsteps back to back, a little louder (the owner, 2026-12-17: "can
   * we make the landing sound the same as the jumping sound"). The world's own `land` sound where it named one, and
   * silent where it silenced `land` or its steps.
   */
  landed(): void;
  readonly levels: SoundLevels;
  setLevels(patch: Partial<SoundLevels>): void;
  /** The visitor's own music. */
  readonly jukebox: Jukebox;
  /**
   * The visitor's own music is playing somewhere else: in their client's page, above this world. The place's music
   * steps back to a tenth while it is, as it does for a song of theirs played here, and comes up again at `false`.
   * Only the place's own music: the hum, and music shared by people nearby, are left as they are.
   */
  stepBack(on: boolean): void;
  /**
   * Step the place's music back to a tenth for a reason of your own (a performance, a speech, a film on a panel), and
   * have it back by calling what this returns. Held by reason and counted: the music comes up again only when every
   * holder has let go, `stepBack(true)` included, so two never undo each other. Letting go twice does nothing.
   */
  holdBack(reason: string): () => void;
  /** Whether the place's music is stepped back, by anyone. For tests. */
  readonly steppedBack: boolean;
  /** Why the place's music is stepped back, one entry for each holder now (`stepBack` is "music elsewhere"). For tests. */
  readonly heldBackBy: string[];
  /** Be told when a volume or the jukebox changed. Called once at the start. */
  onChange(fn: (levels: SoundLevels) => void): () => void;
  /** What the place's music is: the world's own, the kit's recorded default, the one made in the browser, or none. */
  readonly music: "world" | "kit" | "made" | "none";
  /**
   * The piece of the place's music that is playing now, by name (its file's name), and how many pieces the place
   * has. Null when the place has none, when it is made in the browser, and before any has begun.
   */
  readonly piece: { name: string; of: number } | null;
  /** Go on to the place's next piece now. Returns false when there is only one, or none. */
  nextPiece(): boolean;
  /** Stop a manually started playlist without touching the visitor's player. */
  stopPlaylist?(): void;
  /** Whether this place has a hum to hear. */
  readonly hasHum: boolean;
  /**
   * The room the place is heard in (room-echo.ts): its cues and music go through it, and so may the voices of the
   * people in it (`input`, where the world has an echo). Its output passes the one limiter.
   */
  readonly room: RoomBus;
  /** The place sounds like this now: `acoustics` as a world.json says it. A nave and a crypt may each say their own. */
  setAcoustics(acoustics: unknown): void;
  /** The same, in pieces with `turn` awaited between them: for a world built behind the stars of an arrival. */
  setAcousticsInTurns(acoustics: unknown, turn: () => Promise<void>): Promise<void>;
  /** The sound context everything here is made in: a world's own nodes must be made in it to join. */
  readonly context: BaseAudioContext;
  /**
   * Where a world's own sound goes in, to be heard as the place's (a choir of its own singers, each through its own
   * panner; a machine's hum): it rings with the room's echo and passes the one limiter, as the kit's own sounds do.
   * "music" is heard at the visitor's music volume, and steps back while their own music plays, as the place's music
   * does; "effects" at their effects volume. "All sound off" silences all three. Character speech uses "voices" at the Voices level. Connect nodes made in `context` to it;
   * never to the context's own destination, where nothing of the visitor's rules them.
   */
  input(layer: "music" | "effects" | "voices"): AudioNode;
  /** How loud everything going out is right now, from 0. For tests. */
  loudness(): number;
  /**
   * Make a sound that isn't one of the kit's ready to play: an item's own (protocol/17-items.md). Null if it
   * isn't a sound, or runs longer than `FOREIGN_SOUND.seconds`. It is levelled as it is read, so that none can be
   * louder than the kit's own cues.
   */
  decode(bytes: Uint8Array): Promise<ForeignSound | null>;
  /**
   * Play one, at the visitor's own volume for effects. With `from` it is heard from where it happened: quieter
   * and duller the further off, to its side, and not at all beyond `FOREIGN_SOUND.gone` metres.
   */
  playForeign(sound: ForeignSound, from?: SoundPlace, how?: ForeignHow): void;
  /** How many sounds that aren't the kit's have been played. For tests. */
  readonly foreignPlayed: number;
  dispose(): void;
}

/** A sound that isn't one of the kit's own, ready to play. */
export interface ForeignSound {
  buffer: AudioBuffer;
  /** What it is turned down by, so its loudest moment is no louder than a cue's. */
  gain: number;
}

/** How one is played, where its caller has reckoned it (bullet-heard.ts). Still at the visitor's own volume for effects. */
export interface ForeignHow {
  /** How fast it is played: above 1 is higher and shorter. */
  rate?: number;
  /** How loud and how bright, in place of what its distance would make it: a share of its own level, and a pitch in hertz. */
  gain?: number;
  cutoff?: number;
  /** So many seconds from now: what is far off is heard late. */
  after?: number;
  /** One of a crowd of loud ones: at most `CROWD` sound at once, and the quietest and oldest gives way to a new one. */
  crowd?: boolean;
}
/** The most loud sounds of things sent at once, however many people send them. */
export const CROWD = 12;
/** All of them together come to no more than `at`, however many; `most` is the most that is reckoned with. */
const CROWD_CEILING = { at: 0.45, most: 4 } as const;

/** The one limiter everything passes on its way out (dB, ratio, seconds): a trial reads a mix through the same. */
export const KIT_LIMITER = { threshold: -14, knee: 10, ratio: 12, attack: 0.003, release: 0.25 } as const;

/** The longest such a sound may be, how loud its loudest moment may come out, and where it stops being heard. */
export const FOREIGN_SOUND = { seconds: 4, peak: 0.7, fades: 25, gone: 45 } as const;

/** The least time between two of the same cue, in seconds: so held keys and busy frames don't make a buzz. */
export function signalCue(name: string): Cue | undefined {
  if (name === "message") return "notice";
  if (!VISITOR_DEFAULTS.notificationSounds && ["notice", "leave", "chat", "arrive", "error"].includes(name)) return;
  return (CUES as readonly string[]).includes(name) ? name as Cue : undefined;
}

const GAP: Partial<Record<Cue, number>> = { step: 0.14, hover: 0.08, bump: 0.5, land: 0.2, notice: 0.25, chat: 0.3 };
/** Being moved further than this in one frame is a jump. */
const JUMP = 1.2;

export function createSounds(o: SoundsOptions = {}): Sounds {
  const ctx = o.context ?? new AudioContext();
  const base = o.base ?? location.href;
  const theme: CleanTheme = cleanTheme(o.theme, base);
  const levelsKey = o.keep?.levels ?? "nswp:sound";
  const songsKey = o.keep?.songs ?? "nswp:jukebox";
  const howKey = o.keep?.how ?? "nswp:jukebox:how";
  const read = (key: string): unknown => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? "null");
    } catch {
      return null;
    }
  };
  const write = (key: string, value: unknown) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* it lasts for this visit */
    }
  };
  // The volumes they arrived with, if they came through a door, in place of what this site remembered: a visitor
  // who turned the music down in the last world doesn't have to do it again here (settings.ts).
  const came = arrivedSettings().sound;
  let levels = cleanLevels({ ...(read(levelsKey) as object | null), ...came });
  let songs = cleanSongs(read(songsKey));
  let how = cleanHow(read(howKey));
  let disposed = false;
  if (came) write(levelsKey, levels);
  const stopReporting = reportSettings(
    "sound",
    () => ({ sound: { off: levels.off, effects: levels.effects, music: levels.music, voices: levels.voices, hum: levels.hum, echo: levels.echo, words: levels.words, nudge: levels.nudge } }),
    // Their client's menu changed a volume (settings.ts, `changeSettings`): as their own hand on it here would.
    (now) => {
      if (!now.sound || disposed) return;
      levels = cleanLevels({ ...levels, ...now.sound });
      write(levelsKey, levels);
      apply();
      changed();
    },
  );

  // Everything goes out through one limiter: a world's file can be as loud as it likes going in.
  const master = ctx.createGain();
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = KIT_LIMITER.threshold;
  limiter.knee.value = KIT_LIMITER.knee;
  limiter.ratio.value = KIT_LIMITER.ratio;
  limiter.attack.value = KIT_LIMITER.attack;
  limiter.release.value = KIT_LIMITER.release;
  const meter = ctx.createAnalyser();
  meter.fftSize = 1024;
  master.connect(limiter);
  limiter.connect(meter);
  limiter.connect(ctx.destination);
  const effects = ctx.createGain();
  let voices: GainNode | undefined;
  const placeMusic = ctx.createGain();
  const ownMusic = ctx.createGain();
  // The place's own sounds, its cues and its music, are heard in its room, with its echo where it has one; that passes
  // the limiter too. The visitor's own music and the kit's own words (`DRY_CUES`) are heard dry.
  const placeOut = ctx.createGain();
  const room = createRoomBus(ctx, cleanAcoustics(o.acoustics).reverb);
  const ui = ctx.createGain();
  effects.connect(placeOut);
  placeMusic.connect(placeOut);
  placeOut.connect(room.input);
  room.output.connect(limiter);
  ownMusic.connect(master);
  ui.connect(master);
  // The room's hum sits with the place's music, with a switch of its own.
  const humGain = ctx.createGain();
  humGain.connect(placeMusic);

  const listeners = new Set<(levels: SoundLevels) => void>();
  const changed = () => {
    for (const fn of listeners) {
      try {
        fn(levels);
      } catch (err) {
        console.error("nswp-sdk sound listener failed", err);
      }
    }
  };
  /**
   * Who holds the place's music back now, each by its own token and reason: the visitor's own music in another page
   * (`stepBack`), and whatever a world holds it back for (`holdBack`). Back up only when none is left.
   */
  const holds = createHolds(() => apply());
  const juke = { audio: null as HTMLAudioElement | null, url: "", current: null as Song | null, playing: false, tap: null as MediaStreamAudioDestinationNode | null };
  const apply = () => {
    const t = ctx.currentTime;
    master.gain.setTargetAtTime(levels.off ? 0 : 1, t, 0.05);
    placeOut.gain.setTargetAtTime(levels.off ? 0 : 1, t, 0.05);
    effects.gain.setTargetAtTime(levels.effects, t, 0.05);
    voices?.gain.setTargetAtTime(levels.voices, t, 0.05);
    ui.gain.setTargetAtTime(levels.effects, t, 0.05);
    room.setHeard(levels.echo);
    // Their nudge, for every performer's figures on this page (audio-latency.ts).
    setSoundNudge(levels.nudge);
    // The place's music steps back while the visitor's own plays: here, or in their client's page above.
    placeMusic.gain.setTargetAtTime(levels.music * (juke.playing || holds.held ? 0.1 : 1), t, 0.4);
    ownMusic.gain.setTargetAtTime(levels.music, t, 0.05);
    humGain.gain.setTargetAtTime(levels.hum ? 1 : 0, t, 0.3);
  };
  apply();

  // ------------------------------------------------------------- cues
  let noiseBuffer: AudioBuffer | null = null;
  const noise = (): AudioBuffer => {
    if (noiseBuffer) return noiseBuffer;
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return noiseBuffer;
  };
  /** `to` is where it is heard through, and `rate` how much higher or lower than written it is played. */
  const playPart = (p: CuePart, when: number, to: AudioNode = effects, rate = 1) => {
    const start = when + p.at;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(p.gain, start + Math.min(0.006, p.dur / 3));
    gain.gain.exponentialRampToValueAtTime(0.0008, start + p.dur);
    gain.connect(to);
    if (p.kind === "tone") {
      const osc = ctx.createOscillator();
      osc.type = p.wave;
      osc.frequency.setValueAtTime(p.from * rate, start);
      if (p.to !== undefined) osc.frequency.exponentialRampToValueAtTime(p.to * rate, start + p.dur);
      osc.connect(gain);
      osc.start(start);
      osc.stop(start + p.dur + 0.02);
    } else {
      const src = ctx.createBufferSource();
      src.buffer = noise();
      const band = ctx.createBiquadFilter();
      band.type = "bandpass";
      band.frequency.value = p.band * rate;
      band.Q.value = 1.1;
      src.connect(band);
      band.connect(gain);
      src.start(start, Math.random() * 0.5);
      src.stop(start + p.dur + 0.02);
    }
  };

  // A world's own files for cues: fetched once, checked, and used from then on. One that can't be used leaves the default.
  /** How loud a cue of a world's own is let be: about what the loudest default is. A quieter file is left alone. */
  const CUE_LOUDNESS = 0.14;
  const loudnessOf = (buffer: AudioBuffer): number => {
    let sum = 0;
    let n = 0;
    for (let c = 0; c < buffer.numberOfChannels; c++) {
      const data = buffer.getChannelData(c);
      for (let i = 0; i < data.length; i += 4) {
        sum += data[i]! * data[i]!;
        n++;
      }
    }
    return n ? Math.sqrt(sum / n) : 0;
  };
  const loadCue = async (address: string): Promise<{ buffer: AudioBuffer; gain: number } | null> => {
    try {
      const res = await fetch(address);
      if (!res.ok) return null;
      const bytes = await res.arrayBuffer();
      if (bytes.byteLength > SOUND_LIMITS.cueBytes) return null;
      const buffer = await ctx.decodeAudioData(bytes);
      if (buffer.duration > SOUND_LIMITS.cueSeconds || disposed) return null;
      // Whoever supplies a cue chooses what it sounds like, not how loud it is: a loud file is brought down to the others.
      const loud = loudnessOf(buffer);
      return { buffer, gain: loud > CUE_LOUDNESS ? CUE_LOUDNESS / loud : 1 };
    } catch {
      return null; // the next default stays
    }
  };
  type Loaded = { buffer: AudioBuffer; gain: number }[];
  /** The world's own files for each cue, and the kit's. Several for one cue are chosen among each time. */
  const own = new Map<Cue, Loaded>();
  const fromKit = new Map<Cue, Loaded>();
  const loadInto = (into: Map<Cue, Loaded>, files: Partial<Record<Cue, string[] | null>>) => {
    for (const [cue, addresses] of Object.entries(files) as [Cue, string[] | null][]) {
      for (const address of addresses ?? []) {
        void loadCue(address).then((loaded) => {
          if (loaded) into.set(cue, [...(into.get(cue) ?? []), loaded]);
        });
      }
    }
  };

  // The kit's own files, where this site serves them. What they are is read at once; the files themselves are
  // fetched at the visitor's first touch, with everything else that makes a sound, and not before `fetchAfter`.
  let kit: KitSounds = { cues: {} };
  const kitReady: Promise<void> = o.kit
    ? (async () => {
        try {
          const folder = new URL(o.kit!.endsWith("/") ? o.kit! : `${o.kit}/`, base).href;
          const res = await fetch(new URL("sounds.json", folder).href);
          if (!res.ok) return;
          const playsOgg = new Audio().canPlayType('audio/ogg; codecs="opus"') !== "";
          kit = cleanKit(await res.json(), folder, playsOgg);
        } catch {
          /* no kit files here: the defaults are the made ones */
        }
      })()
    : Promise.resolve();
  // Every file waits for this (`fetchAfter`): what a world says it needs first comes first.
  const fetchesMay: Promise<void> = o.fetchAfter ? Promise.resolve(o.fetchAfter).then(() => {}, () => {}) : Promise.resolve();
  let cuesAsked = false;
  const loadCues = () => {
    if (cuesAsked || disposed) return;
    cuesAsked = true;
    void fetchesMay.then(() => {
      if (!disposed) loadInto(own, theme.cues);
    });
    void Promise.all([kitReady, fetchesMay]).then(() => {
      if (disposed) return;
      // Only the cues the world hasn't spoken for.
      const rest = Object.fromEntries(Object.entries(kit.cues).filter(([cue]) => theme.cues[cue as Cue] === undefined));
      loadInto(fromKit, rest);
    });
  };

  const last = new Map<Cue, number>();
  const lastVariant = new Map<Cue, number>();
  let foot = 0;
  /** Somewhere for one step to be heard through: softened, turned down and set a little to one side. */
  const shaped = (shape: StepShape, into: AudioNode = effects): AudioNode => {
    const soft = ctx.createBiquadFilter();
    soft.type = "lowpass";
    soft.frequency.value = shape.cutoff;
    soft.Q.value = 0.5;
    const level = ctx.createGain();
    level.gain.value = shape.gain;
    soft.connect(level);
    if (typeof ctx.createStereoPanner === "function") {
      const side = ctx.createStereoPanner();
      side.pan.value = shape.pan;
      level.connect(side);
      side.connect(into);
    } else level.connect(into);
    return soft;
  };
  let foreignPlayed = 0;
  /**
   * Where the loud ones go in: all of them together under a soft ceiling, since the limiter lets the first moment of a
   * crack through. Straight up to two thirds of it, then bending toward it: what goes out stays a decibel under full.
   */
  let crowdBus: AudioNode | null = null;
  const crowdIn = (): AudioNode => {
    if (crowdBus || typeof ctx.createWaveShaper !== "function") return crowdBus ?? effects;
    const into = ctx.createGain();
    into.gain.value = 1 / CROWD_CEILING.most;
    const ceiling = ctx.createWaveShaper();
    ceiling.curve = Float32Array.from({ length: 4097 }, (_, i) => {
      const x = (i / 2048 - 1) * CROWD_CEILING.most;
      const [a, k] = [Math.abs(x), CROWD_CEILING.at * 0.66];
      return Math.sign(x) * (a < k ? a : k + (CROWD_CEILING.at - k) * Math.tanh((a - k) / (CROWD_CEILING.at - k)));
    });
    into.connect(ceiling);
    ceiling.connect(effects);
    return (crowdBus = into);
  };
  const crowd = new Set<{ src: AudioBufferSourceNode; level: GainNode; loud: number; starts: number }>();
  const play = (cue: Cue, from?: SoundPlace) => {
    if (!VISITOR_DEFAULTS.notificationSounds && (cue === "arrive" || cue === "leave" || cue === "chat")) return;
    if (disposed || levels.off || levels.effects <= 0 || ctx.state !== "running") return;
    if (theme.cues[cue] === null) return; // the world wants this one silent
    const now = ctx.currentTime;
    if (now - (last.get(cue) ?? -1) < (GAP[cue] ?? 0.03)) return;
    last.set(cue, now);
    sound(cue, now, from);
  };
  /**
   * Make one cue heard, starting at `at` (the context's time). `louder` raises a footstep's level: for a jump.
   * A footstep is quieter than any other cue, and no two are alike (sound-store.ts, stepShape). And one made by
   * somebody is heard from where they stand (heardFrom).
   */
  const sound = (cue: Cue, at: number, from?: SoundPlace, louder = 1) => {
    const now = at;
    const stepped = cue === "step" ? stepShape(foot++) : null;
    // A step made by somebody else is heard from where they are, with a step's own variety.
    const shape = stepped ? (from ? stepHeardFrom(stepped, from) : { ...stepped, gain: stepped.gain * louder }) : from ? heardFrom(from) : null;
    const out = shape ? shaped(shape) : DRY_CUES.includes(cue) ? ui : effects;
    const files = own.get(cue) ?? fromKit.get(cue);
    if (files?.length) {
      const which = nextVariant(files.length, lastVariant.get(cue) ?? -1);
      lastVariant.set(cue, which);
      const src = ctx.createBufferSource();
      src.buffer = files[which]!.buffer;
      if (shape) src.playbackRate.value = shape.rate;
      const level = ctx.createGain();
      level.gain.value = files[which]!.gain;
      src.connect(level);
      level.connect(out);
      src.start(now);
      return;
    }
    for (const part of cueRecipe(cue)) playPart(part, now + 0.005, out, shape?.rate ?? 1);
  };
  /** A jump: two footsteps back to back, each its own, a little louder than a step. */
  const jumped = () => {
    if (disposed || levels.off || levels.effects <= 0 || ctx.state !== "running") return;
    if (theme.cues.step === null) return; // the world silenced its steps: its jumps too
    const now = ctx.currentTime;
    sound("step", now, undefined, JUMP_STEPS.louder);
    sound("step", now + JUMP_STEPS.gap, undefined, JUMP_STEPS.louder);
    // A step taken just after is still spaced from these, as steps are.
    last.set("step", now + JUMP_STEPS.gap);
  };
  /** A landing: the world's own `land` where it named one, else the jump's own two footsteps. */
  const landed = () => {
    if (typeof theme.cues.land === "string") return play("land");
    if (theme.cues.land === null) return; // the world silenced its landings
    if (disposed || levels.off || levels.effects <= 0 || ctx.state !== "running") return;
    const now = ctx.currentTime;
    // Spaced as the cue is: a landing heard twice in a moment (the jump's own and a long move's) is heard once.
    if (now - (last.get("land") ?? -1) < (GAP.land ?? 0.03)) return;
    last.set("land", now);
    jumped();
  };

  let walked = 0;
  /** Other people's steps heard: for tests. */
  let stepsFrom = 0;
  const moved = (metres: number) => {
    if (!(metres > 0.0005)) return;
    if (metres > JUMP) {
      walked = 0;
      return landed();
    }
    walked += metres;
    if (walked >= STRIDE) {
      walked = 0;
      play("step");
    }
  };

  // ------------------------------------------------------------- the place's music
  /**
   * Plays pieces of sound one after another for as long as it is asked to, each fading into the next with the
   * loudness held level (one gain falls as a cosine while the other rises as a sine). With one piece, it fades
   * into itself. Each is played as it arrives, not held whole in memory: a minute of music held whole is tens of
   * megabytes, and a headset or a phone has better uses for them.
   */
  const loopPlayer = (tracks: string[], into: AudioNode, opts: { fade?: number; gain?: number; onFail?: () => void; onTurn?: () => void } = {}) => {
    const fade = opts.fade ?? 2;
    const out = ctx.createGain();
    out.gain.value = opts.gain ?? 1;
    out.connect(into);
    const deck = () => {
      const audio = new Audio();
      audio.preload = "auto";
      const gain = ctx.createGain();
      gain.gain.value = 0;
      ctx.createMediaElementSource(audio).connect(gain);
      gain.connect(out);
      return { audio, gain };
    };
    const decks = [deck(), deck()];
    let active = 0;
    let index = 0;
    /** The piece that is heard: it changes when the next has begun, not when it was asked for. */
    let heard = 0;
    let turning = false;
    let stopped = false;
    const curve = (rising: boolean) => Float32Array.from({ length: 32 }, (_, k) => (rising ? Math.sin : Math.cos)(((k / 31) * Math.PI) / 2));
    const turn = () => {
      if (turning || stopped) return;
      turning = true;
      const from = decks[active]!;
      const to = decks[1 - active]!;
      index = (index + 1) % tracks.length;
      to.audio.src = tracks[index]!;
      to.audio.currentTime = 0;
      void to.audio.play().then(
        () => {
          const t = ctx.currentTime + 0.02;
          from.gain.gain.cancelScheduledValues(t);
          to.gain.gain.cancelScheduledValues(t);
          from.gain.gain.setValueCurveAtTime(curve(false), t, fade);
          to.gain.gain.setValueCurveAtTime(curve(true), t, fade);
          active = 1 - active;
          heard = index;
          opts.onTurn?.();
          setTimeout(() => {
            from.audio.pause();
            turning = false;
          }, (fade + 0.1) * 1000);
        },
        () => {
          turning = false;
        },
      );
    };
    for (const d of decks) {
      // Near the end of a piece, the next begins under it.
      d.audio.addEventListener("timeupdate", () => {
        if (d !== decks[active] || !Number.isFinite(d.audio.duration)) return;
        if (d.audio.duration - d.audio.currentTime <= fade + 0.35) turn();
      });
      // A piece that ran out before its turn came (a stalled tab) still hands on.
      d.audio.addEventListener("ended", () => {
        if (d === decks[active]) turn();
      });
      d.audio.addEventListener("error", () => {
        if (stopped || d !== decks[active] || turning) return;
        stopped = true;
        opts.onFail?.();
      });
    }
    const first = decks[0]!;
    first.audio.src = tracks[0]!;
    void first.audio.play().then(
      () => first.gain.gain.setTargetAtTime(1, ctx.currentTime, 0.8),
      () => {},
    );
    return {
      stop() {
        stopped = true;
        for (const d of decks) {
          d.audio.pause();
          d.audio.removeAttribute("src");
        }
        out.disconnect();
      },
      /** How many times one piece has handed on to the next. For tests. */
      get index() {
        return index;
      },
      /** Where the piece that is heard now is kept. */
      get now() {
        return tracks[heard]!;
      },
      get count() {
        return tracks.length;
      },
      /** Hand on to the next piece now. */
      next() {
        if (tracks.length < 2 || turning || stopped) return false;
        turn();
        return true;
      },
    };
  };

  let kind: Sounds["music"] = theme.music === null ? "none" : theme.music ? "world" : "made";
  let stopMusic: (() => void) | null = null;
  /** The place's recorded music, while it is playing: which piece, and the way on to the next. */
  let pieces: { readonly now: string; readonly count: number; next(): boolean } | null = null;
  let stopHum: (() => void) | null = null;
  let humAddress: string | null = null;
  let musicAsked = false;
  const startMusic = () => {
    if (musicAsked || disposed) return;
    musicAsked = true;
    loadCues();
    void Promise.all([kitReady, fetchesMay]).then(() => {
      if (disposed) return;
      // The hum: the world's, or the kit's unless the world said none.
      humAddress = theme.hum === null ? null : (theme.hum ?? kit.hum ?? null);
      if (humAddress) stopHum = loopPlayer([humAddress], humGain, { gain: 0.55 }).stop;
      readyForPlaylist = true;
      if (!o.manualMusic || requested) startPlaylist();
    });
  };
  let readyForPlaylist = false, requested = false;
  const startPlaylist = () => {
    // The music: the world's, else the kit's recorded piece, else the one made here.
    const tracks = theme.music === null ? null : (theme.music ?? kit.music ?? null);
    if (theme.music) kind = "world";
    else if (theme.music === undefined && kit.music) kind = "kit";
    changed();
    if (theme.music === null) return;
    if (tracks) {
      // A piece that can't be played here (a kind of file this browser doesn't know) gives way to the made one.
      const player = loopPlayer(tracks, placeMusic, {
        gain: 0.6,
        onTurn: () => changed(),
        onFail: () => {
          stopMusic?.();
          pieces = null;
          kind = "made";
          stopMusic = madeMusic();
          changed();
        },
      });
      pieces = player;
      stopMusic = player.stop;
      changed();
      return;
    }
    stopMusic = madeMusic();
  };
  const madeMusic = (): (() => void) => {
    // The kit's own: held notes that swell and fade, and a single note over them now and then.
    const plan = ambiencePlan(o.seed ?? location.host);
    const bed = ctx.createGain();
    bed.gain.value = 0.12;
    const colour = ctx.createBiquadFilter();
    colour.type = "lowpass";
    colour.frequency.value = plan.colour;
    colour.connect(bed);
    bed.connect(placeMusic);
    const running: AudioScheduledSourceNode[] = [];
    plan.drones.forEach((d, i) => {
      const osc = ctx.createOscillator();
      osc.type = i < 2 ? "sine" : "triangle";
      osc.frequency.value = d.hz;
      osc.detune.value = d.detune;
      const swell = ctx.createGain();
      swell.gain.value = i < 2 ? 0.3 : 0.14;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 1 / d.swell;
      const depth = ctx.createGain();
      depth.gain.value = swell.gain.value * 0.8;
      lfo.connect(depth);
      depth.connect(swell.gain);
      osc.connect(swell);
      swell.connect(colour);
      osc.start();
      lfo.start();
      running.push(osc, lfo);
    });
    const random = seeded(`notes:${o.seed ?? location.host}`);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const note = () => {
      if (disposed) return;
      if (ctx.state === "running" && !levels.off && levels.music > 0) {
        const hz = plan.root * plan.scale[Math.floor(random() * plan.scale.length)]! * (random() < 0.5 ? 2 : 4);
        const t = ctx.currentTime + 0.05;
        const osc = ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.value = hz;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(0.11, t + 0.5);
        g.gain.exponentialRampToValueAtTime(0.0008, t + 4.5);
        osc.connect(g);
        g.connect(bed);
        osc.start(t);
        osc.stop(t + 4.6);
      }
      timer = setTimeout(note, (plan.gap[0] + random() * (plan.gap[1] - plan.gap[0])) * 1000);
    };
    timer = setTimeout(note, 1500);
    return () => {
      clearTimeout(timer);
      for (const n of running) {
        try {
          n.stop();
        } catch {
          /* already stopped */
        }
      }
      bed.disconnect();
    };
  };

  // Nothing is heard before the visitor's first touch: a browser's rule, and a good one.
  const wake = () => {
    void ctx.resume().then(startMusic, () => {});
    if (ctx.state === "running") startMusic();
  };
  const onTouch = () => wake();
  addEventListener("pointerdown", onTouch, true);
  addEventListener("keydown", onTouch, true);
  if (ctx.state === "running") startMusic();

  // ------------------------------------------------------------- the visitor's own music
  const keepSongs = () => write(songsKey, songs);
  const stopOwn = () => {
    juke.audio?.pause();
    juke.playing = false;
    apply();
    changed();
  };
  /** The one player the visitor's songs go through, made when it is first needed. */
  const player = (): { audio: HTMLAudioElement; tap: MediaStreamAudioDestinationNode } => {
    if (!juke.audio || !juke.tap) {
      juke.audio = new Audio();
      // Heard from a service's own host, a song is read into the visitor's own volume only where that host lets this
      // page hear it (CORS): without this, the browser plays it as silence. A kept file is the page's own either way.
      juke.audio.crossOrigin = "anonymous";
      const source = ctx.createMediaElementSource(juke.audio);
      source.connect(ownMusic);
      // A second way out, before the visitor's own volume: what would be shared, if they share.
      juke.tap = ctx.createMediaStreamDestination();
      source.connect(juke.tap);
      // A song ran to its end: again, the next, or (after the last, where nothing repeats) nothing more.
      juke.audio.addEventListener("ended", () => {
        if (how.repeat === "one") return void jukebox.play(juke.current?.id);
        const after = songBeside(order(), juke.current?.id ?? null, 1, how.repeat === "all");
        if (after) return void jukebox.play(after);
        juke.audio!.currentTime = 0;
        stopOwn();
      });
      // How long it is becomes known a moment after it starts: said, so that whoever shows it looks again.
      juke.audio.addEventListener("durationchange", () => changed());
    }
    return { audio: juke.audio, tap: juke.tap };
  };
  // The order the songs are gone through in: as they were added, or by chance. A chance order is made when shuffle
  // is turned on or the songs change, with what is playing first, and kept: "next" then "previous" is the same song.
  let chance: string[] = [];
  // Songs heard from a service, in the order they are to play (`listen`, `queueUp`). Never kept.
  let queue: Song[] = [];
  const streamed = (s: unknown): s is Song & { src: string } =>
    !!s && typeof s === "object" && typeof (s as Song).id === "string" && /^[a-z0-9-]{4,48}$/.test((s as Song).id) && typeof (s as Song).src === "string" && (s as Song).src!.startsWith("https://");
  const heardSong = (s: Song): Song => ({ id: s.id, title: songTitle(s.title), size: 0, at: 0, src: s.src!, ...(s.by ? { by: songTitle(s.by) } : {}), ...(s.preview ? { preview: true as const } : {}), ...(s.preview && typeof s.whole === "string" && s.whole.startsWith("https://") ? { whole: s.whole } : {}) });
  const order = (): string[] => {
    // What plays next is from the same list as what is playing: the queue's, or the visitor's own.
    const ids = (juke.current?.src ? queue : songs).map((s) => s.id);
    if (!how.shuffle) return ids;
    if (chance.length !== ids.length || ids.some((id) => !chance.includes(id))) chance = shuffledSongs(ids, juke.current?.id ?? null);
    return chance;
  };
  const jukebox: Jukebox = {
    list: () => [...songs],
    queued: () => [...queue],
    async listen(list, from) {
      const heard = list.filter(streamed).slice(0, 200).map(heardSong);
      if (!heard.length) return false;
      queue = heard.filter((s, i) => heard.findIndex((x) => x.id === s.id) === i);
      chance = [];
      changed();
      return jukebox.play(from && queue.some((s) => s.id === from) ? from : queue[0]!.id);
    },
    queueUp(list) {
      const heard = list.filter(streamed).map(heardSong).filter((s) => !queue.some((q) => q.id === s.id));
      if (!heard.length) return;
      queue = [...queue, ...heard].slice(0, 200);
      changed();
    },
    async add(file) {
      const refusal = songRefusal({ type: file.type, size: file.size, ...(file.name ? { name: file.name } : {}) }, songs.length);
      if (refusal) return refusal;
      const id = `song-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      const kept = await fileStore("readwrite", (s) => s.put(file, `song:${id}`));
      if (kept === undefined) return "This browser couldn't keep that file.";
      songs = cleanSongs([...songs, { id, title: songTitle(file.name ?? ""), size: file.size, at: Math.floor(Date.now() / 1000) }]);
      keepSongs();
      changed();
      return null;
    },
    async remove(id) {
      if (juke.current?.id === id) {
        stopOwn();
        juke.current = null;
      }
      songs = songs.filter((s) => s.id !== id);
      keepSongs();
      await fileStore("readwrite", (s) => s.delete(`song:${id}`));
      changed();
    },
    async play(id) {
      const song = id ? (songs.find((s) => s.id === id) ?? queue.find((s) => s.id === id)) : (juke.current ?? songs[0] ?? queue[0]);
      if (!song || disposed) return false;
      player();
      if (juke.current?.id !== song.id || !juke.url) {
        let url = song.src ?? "";
        if (!url) {
          const file = await fileStore<Blob>("readonly", (s) => s.get(`song:${song.id}`));
          if (!file) return false;
          url = URL.createObjectURL(file);
        }
        if (juke.url.startsWith("blob:")) URL.revokeObjectURL(juke.url);
        juke.url = url;
        juke.audio!.src = juke.url;
        juke.current = song;
      }
      try {
        await ctx.resume();
        await juke.audio!.play();
      } catch {
        juke.playing = false;
        apply();
        changed();
        return false;
      }
      juke.playing = true;
      apply();
      changed();
      return true;
    },
    pause: stopOwn,
    // Asked for by a press, both go round: the last song's "next" is the first, whatever happens at a song's own end.
    async next() {
      const to = songBeside(order(), juke.current?.id ?? null, 1, true);
      return to ? jukebox.play(to) : false;
    },
    async previous() {
      if (juke.current && (juke.audio?.currentTime ?? 0) >= RESTART_AFTER) {
        jukebox.seek(0);
        return juke.playing ? true : jukebox.play();
      }
      const to = songBeside(order(), juke.current?.id ?? null, -1, true);
      return to ? jukebox.play(to) : false;
    },
    seek(seconds) {
      if (!juke.audio || !juke.current || !Number.isFinite(seconds)) return;
      const most = Number.isFinite(juke.audio.duration) ? juke.audio.duration : seconds;
      juke.audio.currentTime = Math.max(0, Math.min(seconds, most));
      changed();
    },
    get playing() {
      return juke.playing;
    },
    get current() {
      return juke.current;
    },
    get position() {
      return juke.current ? (juke.audio?.currentTime ?? 0) : 0;
    },
    get duration() {
      const d = juke.current ? (juke.audio?.duration ?? 0) : 0;
      return Number.isFinite(d) && d > 0 ? d : 0;
    },
    get how() {
      return how;
    },
    setHow(patch) {
      const was = how.shuffle;
      how = cleanHow({ ...how, ...patch });
      // A new order of chance each time shuffle is turned on.
      if (how.shuffle && !was) chance = [];
      write(howKey, how);
      changed();
    },
    output: () => player().tap.stream.getAudioTracks()[0]!,
  };

  const samples = new Float32Array(meter.fftSize);
  return {
    play,
    moved,
    bump: () => play("bump"),
    stepFrom(from) {
      if (disposed || levels.off || levels.effects <= 0 || ctx.state !== "running") return;
      if (theme.cues.step === null) return; // the world silenced its steps: other people's too
      stepsFrom++;
      sound("step", ctx.currentTime, from);
    },
    get stepsFrom() {
      return stepsFrom;
    },
    jumped,
    landed,
    get levels() {
      return levels;
    },
    setLevels(patch) {
      levels = cleanLevels({ ...levels, ...patch });
      write(levelsKey, levels);
      apply();
      changed();
    },
    jukebox,
    onChange(fn) {
      listeners.add(fn);
      fn(levels);
      return () => listeners.delete(fn);
    },
    get music() {
      return kind;
    },
    get piece() {
      return pieces ? { name: pieceName(pieces.now), of: pieces.count } : null;
    },
    nextPiece() {
      if (disposed) return false;
      if (o.manualMusic && !requested && ctx.state === "running" && theme.music !== null) {
        requested = true;
        if (readyForPlaylist) startPlaylist();
        else startMusic();
        return true;
      }
      return pieces?.next() ?? false;
    },
    stopPlaylist() {
      if (!o.manualMusic || !requested) return;
      requested = false;
      stopMusic?.();
      stopMusic = pieces = null;
      changed();
    },
    stepBack: (on) => holds.set("music elsewhere", on),
    holdBack: (reason) => holds.hold(reason),
    get steppedBack() {
      return holds.held;
    },
    get heldBackBy() {
      return holds.reasons;
    },
    get hasHum() {
      return !!humAddress;
    },
    room,
    context: ctx,
    input(layer) {
      if (layer !== "voices") return layer === "music" ? placeMusic : effects;
      if (!voices) {
        voices = ctx.createGain();
        voices.gain.value = levels.voices;
        voices.connect(placeOut);
      }
      return voices;
    },
    setAcoustics(acoustics) {
      room.set(cleanAcoustics(acoustics).reverb);
      changed();
    },
    async setAcousticsInTurns(acoustics, turn) {
      await room.setInTurns(cleanAcoustics(acoustics).reverb, turn);
      changed();
    },
    async decode(bytes) {
      try {
        const buffer = await ctx.decodeAudioData(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
        if (!(buffer.duration > 0) || buffer.duration > FOREIGN_SOUND.seconds) return null;
        let peak = 0;
        for (let c = 0; c < buffer.numberOfChannels; c++) for (const x of buffer.getChannelData(c)) peak = Math.max(peak, Math.abs(x));
        return { buffer, gain: peak > 0 ? Math.min(1, FOREIGN_SOUND.peak / peak) : 1 };
      } catch {
        return null;
      }
    },
    playForeign(sound, from, how) {
      if (disposed || levels.off || levels.effects <= 0 || ctx.state !== "running") return;
      // Beyond where the kit's own sounds have gone dull, these go on down to nothing: a dart landing a long way
      // off isn't heard at all.
      const far = from && Number.isFinite(from.distance) ? Math.max(0, from.distance) : 0;
      const reach = how?.gain !== undefined ? how.gain : far <= FOREIGN_SOUND.fades ? 1 : Math.max(0, 1 - (far - FOREIGN_SOUND.fades) / (FOREIGN_SOUND.gone - FOREIGN_SOUND.fades));
      if (reach <= 0) return;
      const src = ctx.createBufferSource();
      src.buffer = sound.buffer;
      const level = ctx.createGain();
      level.gain.value = sound.gain * reach;
      src.connect(level);
      const placed = from ? heardFrom(from) : null;
      const shape = how && (from || how.cutoff) ? { gain: how.gain === undefined ? (placed?.gain ?? 1) : 1, cutoff: how.cutoff ?? placed?.cutoff ?? 20000, pan: placed?.pan ?? 0, rate: 1 } : placed;
      const into = how?.crowd ? crowdIn() : effects;
      level.connect(shape ? shaped(shape, into) : into);
      if (how?.rate) src.playbackRate.value = how.rate;
      const starts = ctx.currentTime + Math.max(0, how?.after ?? 0);
      if (how?.crowd) {
        const one = { src, level, loud: sound.gain * reach * (shape?.gain ?? 1), starts };
        crowd.add(one);
        src.onended = () => void crowd.delete(one);
        // What is left of one: it dies away by half each quarter of a second, more or less.
        const left = (x: typeof one): number => x.loud * Math.exp(-2.8 * Math.max(0, ctx.currentTime - x.starts));
        while (crowd.size > CROWD) {
          const least = [...crowd].reduce((a, b) => (left(b) < left(a) ? b : a));
          crowd.delete(least);
          // A new one quieter than all of them isn't begun at all.
          if (least === one) return void level.disconnect();
          least.level.gain.setTargetAtTime(0, ctx.currentTime, 0.004);
          least.src.stop(ctx.currentTime + 0.03);
        }
      }
      src.start(starts);
      foreignPlayed++;
    },
    get foreignPlayed() {
      return foreignPlayed;
    },
    loudness() {
      meter.getFloatTimeDomainData(samples);
      return Math.sqrt(samples.reduce((s, x) => s + x * x, 0) / samples.length);
    },
    dispose() {
      stopReporting();
      disposed = true;
      removeEventListener("pointerdown", onTouch, true);
      removeEventListener("keydown", onTouch, true);
      stopMusic?.();
      stopHum?.();
      juke.audio?.pause();
      if (juke.url.startsWith("blob:")) URL.revokeObjectURL(juke.url);
      master.disconnect();
      voices?.disconnect();
      placeOut.disconnect();
      ui.disconnect();
      room.dispose();
    },
  };
}

/**
 * The Sound part of a world's controls: the visitor's volumes and their own
 * music. It also makes the kit's controls heard: a press, the menu, and the
 * things other parts of the kit signal (joining a room, a microphone).
 */
export interface SoundControlsOptions {
  /**
   * Whether the place has a hum, where that isn't this page's own to know: a client's page, drawing the menu above
   * a world, is told by the world. "The room's hum" is shown where this says so. Left out, this page's own sounds say.
   */
  hasHum?: () => boolean;
  /**
   * Whether the place has an echo, where that isn't this page's own to know: a client's page drawing the menu above a
   * world is told by the world (`state.echo`). "Room echo" is shown where this says so. Left out, this page's own room says.
   */
  hasEcho?: () => boolean;
  /**
   * A cue that is not to be played here just now. For a world whose client has the menu: the client's page makes
   * the menu's own sounds (a press, the menu coming and going, words for a moment), so the world doesn't make them
   * too.
   */
  quiet?: (cue: Cue) => boolean;
}

export function addSoundControls(controls: Controls, sounds: Sounds, opts: SoundControlsOptions = {}): { refresh(): void } {
  const word = (v: number) => LEVEL_WORDS[levelStep(v)]!;
  let listed: string[] = [];
  const picker = document.createElement("input");
  picker.type = "file";
  picker.accept = "audio/*";
  picker.multiple = true;
  picker.hidden = true;
  document.body.append(picker);
  picker.addEventListener("change", async () => {
    let added = 0;
    let refused = "";
    for (const file of [...(picker.files ?? [])]) {
      const no = await sounds.jukebox.add(file);
      if (no) refused = no;
      else added++;
    }
    picker.value = "";
    controls.say(added ? `${added === 1 ? "1 song" : `${added} songs`} added. Only you hear your music.${refused ? ` ${refused}` : ""}` : refused || "Nothing was added.");
    refresh();
  });

  const juke = sounds.jukebox;
  /** Where in the song it is, and how long the song is once that is known: "1:23 of 3:45". */
  const clock = () => (juke.duration ? `${songClock(juke.position)} of ${songClock(juke.duration)}` : songClock(juke.position));
  const REPEAT_WORDS = { off: "Repeat: off", all: "Repeat: all your songs", one: "Repeat: this song" } as const;
  // Whether there is anything to play: songs of their own, or songs heard from a service (Wavlake) queued.
  const none = () => juke.list().length === 0 && juke.queued().length === 0;
  // The list next and previous go through: the queue's while one of its songs plays, else their own.
  const going = () => (juke.current?.src ? juke.queued() : juke.list());
  // What is playing, and who made it where that is known; a preview says it is one.
  const playingNow = () => {
    const c = juke.current;
    return c ? `${c.title}${c.by ? `, by ${c.by}` : ""}${c.preview ? " (a preview)" : ""}` : "";
  };
  // Play and pause. On the bar where the visitor said so, with what is playing named under it: a "now playing" at a
  // glance, and one press to stop it.
  const playRow = (): UiAction => ({
    id: "juke-play",
    section: "sound",
    icon: () => (juke.playing ? "pause" : "play"),
    on: () => juke.playing,
    hidden: none,
    hotbar: juke.how.bar && !none(),
    label: () => (juke.playing ? "Pause your music" : "Play your music"),
    short: () => juke.current?.title ?? "Your music",
    act: async () => {
      if (juke.playing) return juke.pause();
      if (!(await juke.play())) controls.say("Your music couldn't be played.");
    },
  });
  let barWas = juke.how.bar && !none();
  const refresh = () => {
    // Whether play and pause are on the bar is part of the row itself, so the row is given again when that changes.
    const bar = juke.how.bar && !none();
    if (bar !== barWas) {
      barWas = bar;
      controls.add(playRow());
    }
    for (const id of listed) controls.remove(id);
    const songs = sounds.jukebox.list();
    listed = songs.map((s) => `song-${s.id}`);
    controls.addSection({
      id: "sound",
      label: "Sound",
      icon: "sound",
      // Under a client's menu, the client's own page and the world each keep only their own part (sound-note.ts).
      note: () => soundNote(sounds.music, sounds.levels.off),
    });
    songs.forEach((s, i) =>
      controls.add({
        id: listed[i]!,
        careful: false,
        section: "sound",
        icon: "note",
        on: () => sounds.jukebox.playing && sounds.jukebox.current?.id === s.id,
        label: () => (sounds.jukebox.playing && sounds.jukebox.current?.id === s.id ? `Playing: ${s.title}` : s.title),
        act: async () => {
          if (sounds.jukebox.playing && sounds.jukebox.current?.id === s.id) sounds.jukebox.pause();
          else if (!(await sounds.jukebox.play(s.id))) controls.say(`${s.title} couldn't be played.`);
        },
      }),
    );
  };

  const level = (id: string, name: string, key: "effects" | "music" | "voices") => ({
    id,
    section: "sound",
    label: () => `${name}: ${word(sounds.levels[key])}`,
    on: () => sounds.levels[key] > 0,
    act: () => sounds.setLevels({ [key]: nextLevel(sounds.levels[key]) }),
  });
  controls.addSection({ id: "sound", label: "Sound", icon: "sound" });
  controls.add(
    {
      id: "sound-all",
      section: "sound",
      icon: () => (sounds.levels.off ? "soundOff" : "sound"),
      on: () => !sounds.levels.off,
      label: () => (sounds.levels.off ? "All sound: off" : "All sound: on"),
      act: () => sounds.setLevels({ off: !sounds.levels.off }),
    },
    level("sound-effects", "Effects", "effects"),
    level("sound-music", "Music", "music"),
    {
      // What the place is playing, by name, so a visitor can say which piece they mean. Pressing goes on to the next.
      id: "sound-piece",
      section: "sound",
      icon: "note",
      hidden: () => sounds.music === "none" || sounds.music === "made" || !sounds.piece,
      label: () => {
        const p = sounds.piece;
        if (!p) return "This place's music";
        return `Playing here: ${p.name}${p.of > 1 ? `. Next of ${p.of}` : ""}`;
      },
      act: () => {
        const p = sounds.piece;
        if (!p) return;
        if (sounds.nextPiece()) controls.say(`Going on from ${p.name} to this place's next piece.`);
        else controls.say(`${p.name} is the only piece this place has. Music: off, above, silences it.`);
      },
    },
    level("sound-voices", "Voices", "voices"),
    {
      // How long sound takes to reach this visitor's ears, as their browser says (Bluetooth adds much) and with their
      // nudge: one number they can read to us. The kit's figures already wait for it; pressing says so.
      id: "sound-delay",
      section: "sound",
      icon: "sound",
      label: () => `Sound reaches you after: ${Math.round(heardLatency(sounds.context) * 1000)} ms`,
      act: () => {
        const said = Math.round(saidLatency(sounds.context) * 1000);
        const all = Math.round(heardLatency(sounds.context) * 1000);
        const nudge = sounds.levels.nudge;
        controls.say(
          nudge
            ? `Your browser says sound takes ${said} ms to reach you, and you nudged it ${nudgeWords(nudge)}: ${all} ms. Singers' mouths and hands wait that long, so you see them as you hear them.`
            : `Your browser says sound takes ${said} ms to reach you. Singers' mouths and hands wait that long, so you see them as you hear them.`,
        );
      },
    },
    {
      // For a browser that says too little (Bluetooth headphones, often): the visitor's own nudge on top of what it
      // says, a step a press, round to the least after the most. Kept in this browser, and it goes with them.
      id: "sound-nudge",
      section: "sound",
      icon: "sound",
      label: () => `Sound comes late? Nudge: ${nudgeWords(sounds.levels.nudge)}`,
      act: () => {
        sounds.setLevels({ nudge: nextNudge(sounds.levels.nudge) });
        controls.say(`Sound nudged ${nudgeWords(sounds.levels.nudge)}: singers' mouths and hands now wait ${Math.round(heardLatency(sounds.context) * 1000)} ms.`);
      },
    },
    {
      id: "sound-nudge-hint",
      section: "sound",
      kind: "line",
      icon: "sound",
      label: "Mouths and hands move before you hear them? Nudge until they match.",
      act: () => {},
    },
    {
      id: "sound-hum",
      section: "sound",
      icon: "sound",
      on: () => sounds.levels.hum,
      hidden: () => !(opts.hasHum ? opts.hasHum() : sounds.hasHum),
      label: () => (sounds.levels.hum ? "The room's hum: on" : "The room's hum: off"),
      act: () => sounds.setLevels({ hum: !sounds.levels.hum }),
    },
    // The room's echo, where this place has one: the visitor's own to turn off, whatever the world says.
    {
      id: "sound-echo",
      section: "sound",
      icon: "sound",
      on: () => sounds.levels.echo,
      hidden: () => !(opts.hasEcho ? opts.hasEcho() : !!sounds.room?.reverb),
      label: () => (sounds.levels.echo ? "Room echo: on" : "Room echo: off"),
      act: () => sounds.setLevels({ echo: !sounds.levels.echo }),
    },
    // "Words of what is sung" (protocol/18-performances.md, "The words on screen"): the visitor's own, and it travels.
    {
      id: "sound-words",
      section: "sound",
      icon: "note",
      on: () => sounds.levels.words,
      label: () => (sounds.levels.words ? "Words of what is sung: on" : "Words of what is sung: off"),
      act: () => {
        sounds.setLevels({ words: !sounds.levels.words });
        controls.say(sounds.levels.words ? "The words of what is sung are shown as they are sung, near the singers." : "No words of what is sung are shown, here or in the next world.");
      },
    },
    // ---- The visitor's own music. What is playing and where in it, with a bar to move along; the song before, play
    // and pause, the song after; a little way back and on, for a menu that draws no bar (a headset's console); how it
    // goes; then adding, taking out, and the songs themselves. The same rows wherever this is drawn.
    {
      id: "juke-place",
      section: "sound",
      icon: "music",
      kind: "slider",
      hidden: () => !juke.current,
      on: () => juke.playing,
      // "Your music", since the place may be playing a piece of its own, named in the row above.
      label: () => `${juke.playing ? "Your music" : "Your music, paused"}: ${playingNow()}`,
      slider: { value: () => juke.position, max: () => juke.duration, text: clock },
      act: (to) => juke.seek(Number(to)),
    },
    {
      id: "juke-previous",
      section: "sound",
      icon: "previous",
      hidden: () => !juke.current,
      label: "Previous song",
      short: "Previous",
      act: async () => void (await juke.previous()),
    },
    playRow(),
    {
      id: "juke-next",
      section: "sound",
      icon: "next",
      hidden: () => going().length < 2,
      label: "Next song",
      short: "Next",
      act: () => void juke.next(),
    },
    {
      id: "juke-back",
      section: "sound",
      icon: "rewind",
      hidden: () => !juke.current,
      label: `Back ${SKIP_SECONDS} seconds`,
      act: () => juke.seek(juke.position - SKIP_SECONDS),
    },
    {
      id: "juke-forward",
      section: "sound",
      icon: "forward",
      hidden: () => !juke.current,
      label: `Forward ${SKIP_SECONDS} seconds`,
      act: () => juke.seek(juke.position + SKIP_SECONDS),
    },
    {
      id: "juke-shuffle",
      section: "sound",
      icon: "shuffle",
      on: () => juke.how.shuffle,
      hidden: () => going().length < 2,
      label: () => (juke.how.shuffle ? "Shuffle: on" : "Shuffle: off"),
      act: () => juke.setHow({ shuffle: !juke.how.shuffle }),
    },
    {
      id: "juke-repeat",
      section: "sound",
      icon: "repeat",
      on: () => juke.how.repeat !== "off",
      hidden: none,
      label: () => REPEAT_WORDS[juke.how.repeat],
      act: () => juke.setHow({ repeat: JUKE_REPEATS[(JUKE_REPEATS.indexOf(juke.how.repeat) + 1) % JUKE_REPEATS.length]! }),
    },
    {
      id: "juke-bar",
      section: "sound",
      icon: "pin",
      on: () => juke.how.bar,
      hidden: none,
      label: () => (juke.how.bar ? "Play and pause on your bar: on" : "Play and pause on your bar: off"),
      act: () => juke.setHow({ bar: !juke.how.bar }),
    },
    {
      id: "juke-add",
      section: "sound",
      icon: "save",
      label: "Add music from this device",
      act: () => picker.click(),
    },
    {
      id: "juke-remove",
      section: "sound",
      icon: "exit",
      // Only a song kept in this browser can be taken out of it: one heard from a service was never kept.
      hidden: () => !sounds.jukebox.current || !!sounds.jukebox.current.src,
      label: () => `Take out ${sounds.jukebox.current?.title ?? "this song"}`,
      act: async () => {
        const song = sounds.jukebox.current;
        if (!song) return;
        await sounds.jukebox.remove(song.id);
        controls.say(`${song.title} was taken out of this browser.`);
        refresh();
      },
    },
  );
  refresh();
  // A private message signals once after the inbox filters history, unknown
  // senders and the open conversation. Never infer a DM from toast text.
  controls.onSignal((name) => {
    const cue = signalCue(name);
    if (cue && (name === "message" || !opts.quiet?.(cue))) sounds.play(cue);
  });
  if (VISITOR_DEFAULTS.notificationSounds) controls.onSay(() => void (opts.quiet?.("notice") || sounds.play("notice")));
  // A volume or the jukebox changed somewhere else: the words here are worked out again.
  sounds.onChange(() => refresh());
  return { refresh };
}
