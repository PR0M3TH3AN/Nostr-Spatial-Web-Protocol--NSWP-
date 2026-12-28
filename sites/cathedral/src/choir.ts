/**
 * The Cathedral's choir (docs/plans/worlds-cathedral.md, "Where the choir stands"; nswp-sdk/music, NSWP-18): twelve of
 * the kit's Docents on the hall's second and third risers, singing the hall's programme through the kit's jukebox
 * (protocol/18-performances.md, "A jukebox"). Anyone in the room may ask for what plays next, from the menu's "Ask for
 * the next piece"; with nobody asking, it plays the work played longest ago. Whoever has been in the room longest
 * chooses, and says when each work begins, so everyone in the hall hears the same bar; alone, or with no room, the
 * visitor is their own host and it plays as before.
 *
 * Each performer's own part is served made from the hall's own files (`music/<work>/parts/`, made once by `nswp music
 * make`, pinned in pieces so it plays from its opening while the rest comes), the nearest singers' first, then the
 * organ's once one singer of each section has its opening (the kit's makeParts), so the first chord never waits on it
 * and the music engine isn't loaded at all; until a singer's part comes, it sings with the kit's stand-in voice (the
 * organist waits for its own). Where the hall served none, they are made on this device (the archive's engine from the
 * hall's own `music/kit/`). Either way a part is kept in this browser, so a second visit begins with every voice its
 * own. The carols' organ plays at the console on the audience's left, at the kit's level for a band (about 7 LU under
 * the twelve singers); the Messiah's strings and oboes wait, silent and off the stage, for the band.
 *
 * One set of singers sings every work: the choir is built once and changes works where it stands (the kit's
 * `perform`), and only the parts of the work it sings, the one picked and the next are held.
 *
 * Nothing sings where the hall has no work's files (`music/<work>/performance.json`): the stage stays as it is, marked.
 */
import * as THREE from "three";
import { EVERY_CAST } from "./cast.js";
import { parsePerformance, type MadeParts, type Performance } from "@nswp/core";
import { askServedList, leadFor, Choir, Jukebox, jukeboxBoard, jukeboxMenu, makeParts, type JukeboxChannel, type HeldPart, type JukeboxControls, type MakePartsProgress, type StageLayout } from "nswp-sdk/music";

/**
 * The hall's repertoire, in the order its jukebox keeps (the owner's word, 2026-12-07,
 * docs/backlog/cathedral-jukebox-carols-messiah.md): the Christmas carols, then the Doxology (OLD HUNDREDTH), the first
 * the owner chose, with the Messiah's choruses Nos. 4 and 7 between them. With nobody asking, the jukebox plays the
 * work played longest ago, so a hall nobody has asked of goes through them in this order. Each work's `shownAs` is what
 * the board and the menu's tab call it for visitors, where the work's own title is a catalogue's ("Doxology — OLD
 * HUNDREDTH (source-transcription draft)"); its files are as the archive pinned them. The choruses are sung by the
 * choir alone, their strings and oboes silent and off the stage until the band comes (their parts are served, fetched
 * by nothing); the Messiah's solos wait on the owner's word. The four carols are sung with their organ.
 */
export const REPERTOIRE: readonly { work: string; shownAs: string }[] = [
  { work: "christmas-o-come-o-come-emmanuel", shownAs: "O Come, O Come, Emmanuel" },
  { work: "christmas-of-the-fathers-love-begotten", shownAs: "Of the Father's Love Begotten" },
  { work: "christmas-what-child-is-this", shownAs: "What Child Is This?" },
  { work: "christmas-lo-how-a-rose-eer-blooming", shownAs: "Lo, How a Rose E'er Blooming" },
  { work: "handel-messiah-hwv56-04-and-the-glory-of-the-lord", shownAs: "And the Glory of the Lord (Messiah)" },
  { work: "handel-messiah-hwv56-07-and-he-shall-purify", shownAs: "And He Shall Purify (Messiah)" },
  { work: "hymns-doxology-old-hundredth", shownAs: "The Doxology (Old Hundredth)" },
];
export const WORKS: readonly string[] = REPERTOIRE.map((r) => r.work);
const SHOWN_AS: Record<string, string> = Object.fromEntries(REPERTOIRE.map((r) => [r.work, r.shownAs]));
/** Seconds of quiet between one work's end and the next's beginning. */
const REST = 25;
/**
 * How long before the work playing ends the next work's parts are asked for, in seconds (and the rest after it): not
 * the moment the playing work's have all come. A visitor who leaves in the first minutes then fetches no work they never
 * hear (the performance session's slow link, 9 Mbit/s with no press: 43 MB of music in a visit's first 50 s, the second
 * work whole, against 8 MB on 0.139.0). With the rest that is 85 s: the longest work's parts (29 MB) come whole at
 * 2.7 Mbit/s, and each part plays from its first pieces before then. With nothing playing (the rest, or before the
 * jukebox has begun), the next is asked for at once. The least lead: on a slower link it grows with the next work's
 * parts and the rate its own link brought the last work's (`leadFor`: one and a half times what they take), so a work
 * still begins with every voice its own.
 */
const NEXT_LEAD = 60;

/**
 * The hall's stage in the stage's own frame (+z toward the audience, 0 at the middle of the front edge, which stands at
 * the first riser's front, z = -24.35 in the hall). The twelve gold marks: sopranos and altos on the second riser,
 * sopranos to the audience's left; tenors and basses on the third, standing between them. The hall's own echo and
 * reach (agreed with the agents session, D234): five seconds, a third heard, a voice carrying 80 m.
 */
export const CATHEDRAL_STAGE: StageLayout = {
  parts: {
    S: { row: 0, from: -4.4, to: -0.88 },
    A: { row: 0, from: 0.88, to: 4.4 },
    // The second row stands between the first row's singers, so every face is seen from the nave.
    T: { row: 1, from: -3.52, to: -0.44 },
    B: { row: 1, from: 0.44, to: 3.52 },
  },
  // On the second and third risers, one up from the first, so the seated band before them hides no one in the front row
  // from the back pews (trials/front-row.mjs; the orchestrator, after NSWP 1297). Set so each singer's feet are on its
  // mark (z -26.0 and -27.1 in the hall): the kit stands a Docent 0.23 m behind its row's line.
  rows: [
    { back: 1.42, up: 0.6 },
    { back: 2.52, up: 0.9 },
  ],
  conductor: { x: 0, z: 6.95 },
  audience: { x: 0, z: 30, depth: 22 },
  // The organ's console on the audience's left of the orchestra's ground (the hall's x -6.5, z -21.05), its bench just
  // inside the stage's edge, facing across the stage and turned toward the choir, so the organist's hands are seen from
  // the nave and its pipes hide no soprano from the wall's seats (trials/front-row.mjs, NSWP 1303). Keyed by the carols'
  // organ part's id.
  players: { organ: { x: -6.5, z: 3.3, facing: (2 * Math.PI) / 3 } },
  acoustics: { reverbSeconds: 5, wet: 0.33, heardTo: 80 },
};

export interface HallChoir {
  /** The work playing now, or the first, where none is. */
  readonly choir: Choir;
  readonly jukebox: Jukebox;
  /** The board by the stage: what plays and the next three, with who asked. */
  readonly board: THREE.Mesh;
  /** Each frame. */
  update(dt: number, at: THREE.Vector3, forward: THREE.Vector3, immersive: boolean): void;
  /** What its sign says now: the voices and where the work comes from. */
  words(): { heading: string; text: string };
  readonly progress: MakePartsProgress | null;
}

/**
 * Each work's list of the parts the hall serves made, asked for beside its performance: its first parts are then asked
 * for as soon as it is picked, not after the performance and then the list, one after the other (the Messiah's, 1.2–1.4 s
 * after a tap on a phone's link; the worlds session, 2026-12-09).
 */
const lists = new Map<string, Promise<MadeParts | null>>();
/** Each work's singers' parts and its organ's, in bytes as served, once its list has come (the parts its next turn asks for). */
const listBytes = new Map<string, number>();

/** A work's performance from the hall's own files, or null where it has none (or it doesn't read as one). */
async function theWork(work: string): Promise<Performance | null> {
  if (!lists.has(work)) {
    const list = askServedList(`./music/${work}/`);
    lists.set(work, list);
    void list.then((l) => l && listBytes.set(work, l.parts.reduce((n, p) => n + p.bytes, 0)));
  }
  try {
    const res = await fetch(`./music/${work}/performance.json`, { cache: "no-cache" });
    if (!res.ok) return null;
    const read = parsePerformance(await res.json());
    if (!read.ok) return null;
    // The carols' organ, and no other instrument yet: the Messiah's strings and oboes stay silent, and off the stage,
    // until the band comes. Each singer's part is unchanged.
    return read.value;
  } catch {
    return null;
  }
}

/**
 * The choir, stood on the stage at `front` (the hall's z of the stage's front edge), singing the hall's programme into
 * the world's own music, through the jukebox over the visitor's room (`kit.jukeboxChannel()`, asked each frame). Its board is the
 * caller's to place; its tab is added to the menu here. Null where the hall has none of its works.
 */
export async function openChoir(kit: {
  scene: THREE.Scene;
  alloy(options?: { gloss?: number; sheen?: number }): THREE.Material;
  audio: { context: BaseAudioContext; music: AudioNode };
  holdMusicBack(reason: string): () => void;
  note(key: string, value: unknown): void;
  controls: JukeboxControls;
  jukeboxChannel(): JukeboxChannel | null;
  /** Between two pieces, while someone waits behind the stars in a headset (`WorldKit.pause`). */
  pause(): Promise<void>;
}, front: number): Promise<HallChoir | null> {
  // Only the first work's performance before the world is ready (the performance session's slow link: the four were
  // 203 KB fetched before ready, the Doxology's 140 KB of it). The rest come once the first frame is drawn, each ready
  // to the jukebox as it comes (its host picks only a work that is ready; one another host began here is begun where
  // it has got to once it comes).
  const works = new Map<string, Performance>();
  let first: string | null = null;
  for (const w of WORKS) {
    const perf = await theWork(w);
    if (!perf) continue;
    works.set(w, perf);
    first = w;
    break;
  }
  if (!first) {
    kit.note("choir", { work: null });
    return null;
  }
  // The works the jukebox plays: the first the hall has files for, and every one after it (one whose files don't come
  // is never ready, so never begun).
  const listed = WORKS.slice(WORKS.indexOf(first));
  // Settles once the first frame is drawn (the second frame's `update`): the other works' performances are fetched from
  // then. The first work's parts are not held for it: they are asked for after ready already, and on the slow link
  // holding them to the first frame drew it no sooner (the world's first frame waits on the processor, not the link)
  // and began the first chord about 0.3 s later.
  let drawnOnce: () => void = () => {};
  const firstDrawn = new Promise<void>((r) => (drawnOnce = r));
  let updates = 0;
  // One choir, built once and changed in place from work to work (the kit's `perform`): the same figures stand on their
  // marks whatever is sung, and nothing else of a choir is built. It is built with the first work's cast, the only one
  // known before ready; a work that comes after and needs a place it hasn't (a part it wasn't built with, or more
  // singers in one) is never made ready, so the jukebox never begins it. Every work the hall serves now fits: four
  // parts of three singers, and the carols' organ (a work without one leaves the console unplayed). It holds the parts of the work it sings, or last sang. Beside it, held
  // apart, the parts of the work the host has picked and of the next, the next's asked for in the last minute of the
  // one playing (NEXT_LEAD), so it begins on time with every voice its own; at that turn they are handed to the choir,
  // and the parts it held let go. A work let go is not fetched further (the kit's AbortSignal). So no more than three
  // works' parts are held, and one set of singers (the performance session's measure of NSWP 1298: 48 Docents and every
  // work's parts decoded on arrival; then NSWP 1323's choir per work, two at a time).
  await kit.pause();
  const choir = new Choir(works.get(first)!, CATHEDRAL_STAGE, { captions: true, furniture: kit.alloy(), waiting: EVERY_CAST });
  /** Whether the choir has a place for every performer of a work, as `perform` asks. */
  const fits = (perf: Performance): boolean =>
    perf.parts.every((p) => {
      const kind = p.kind === "instrument" ? "player" : "singer";
      return (kind === "player" ? Math.min(1, p.performers.length) : p.performers.length) <= choir.performers.filter((s) => s.kind === kind && s.part === p.id).length;
    });
  choir.group.position.set(0, 0, front);
  choir.group.name = "cathedral-choir";
  choir.group.updateMatrixWorld(true);
  kit.scene.add(choir.group);
  let shownWork = first;
  /** A work's parts, held: in the choir for the work it sings; apart, until its turn, for the picked and the next. */
  interface Held {
    work: string;
    /** Parts held apart (by the work's own performer ids), until it is the choir's. */
    parts: Map<string, HeldPart>;
    /** How many parts it has taken, and each weakly (for the note: once let go, nothing may keep them). */
    taken: number;
    took: WeakRef<HeldPart>[];
    /** Its fetch, stopped once it is let go. */
    stop: AbortController;
    /** Resolved once it is let go, so the fetching moves on at once. */
    gone: () => void;
  }
  const holds = new Map<string, Held>();
  const hold = (work: string): Held => {
    let h = holds.get(work);
    if (!h) {
      h = { work, parts: new Map(), taken: 0, took: [], stop: new AbortController(), gone: () => {} };
      holds.set(work, h);
    }
    return h;
  };
  hold(first);
  let progress: MakePartsProgress | null = null;
  /** Bytes a second this link has brought a work's parts at, last measured; null until a part has been fetched. */
  let linkRate: number | null = null;
  /** How long before the work playing ends the next work's parts are asked for, in seconds. */
  const lead = (): number => {
    const next = nextWork();
    return leadFor(next ? (listBytes.get(next) ?? 0) : 0, linkRate, NEXT_LEAD);
  };
  // How many of each work's parts came served made: none of them made on this device where the hall serves them all.
  const served: Record<string, number> = {};
  // The singers' own parts, served made (or made, or read back) on this device. Where none can be had (the engine's
  // files not served, or the page's rules refusing it), every voice stays the stand-in, and the sign says so. "made":
  // the works held now (the one sung and the next) have every part they can have.
  let made: "making" | "made" | "cannot" = "making";
  // Where the visitor is, each frame (`update`): of the parts the hall serves made, the nearest singers' come first.
  const visitorAt = new THREE.Vector3(0, 1.6, 30);
  /** How far a work's singer will stand from the visitor: where its part and place put it in the choir. */
  const distance = (work: string, id: string): number => {
    if (work === shownWork) return choir.distanceTo(id, visitorAt);
    for (const p of works.get(work)?.parts ?? []) {
      const k = p.performers.findIndex((f) => f.id === id);
      if (k < 0) continue;
      const there = choir.performers.filter((s) => s.kind === (p.kind === "instrument" ? "player" : "singer") && s.part === p.id)[k];
      if (there) return choir.distanceTo(there.performer.id, visitorAt);
    }
    return Number.POSITIVE_INFINITY;
  };

  const ctx = kit.audio.context as AudioContext;
  // The audio can only start once the visitor has pressed something (the browser's rule). A work the jukebox began
  // before then is begun where it has got to by then, by the wall clock, so the visitor still hears the room's bar.
  const running = () => ctx.state === undefined || ctx.state === "running";
  // The work playing: when it began here by the wall clock, and where it is by the room's time (the host's clock, as the
  // jukebox reads it; null once it no longer plays here).
  let playing: { work: string; startedWall: number; keep: () => number | null; begun: boolean } | null = null;
  /** Where `p`'s work is by the room's time, in seconds: the jukebox's word, else by when it began here. */
  const roomAt = (p: { startedWall: number; keep: () => number | null }) => p.keep() ?? (Date.now() - p.startedWall) / 1000;
  let letGo: (() => void) | null = null;
  /** The next work, as the board has it (asked for, or the jukebox's own choice), unless it is the one the choir has. */
  const nextWork = (): string | null => jukebox.board.next.map((q) => q.work).find((w) => w !== shownWork && works.has(w)) ?? null;
  /**
   * The work the host has picked, from its pick until it is begun here: in a room it begins a lead (1.5 s) after it is
   * picked, and for that time the board has it playing (`now`), out of next, before `begin` comes here.
   */
  const picked = (): string | null => {
    const w = jukebox.board.now?.work;
    return w && works.has(w) ? w : null;
  };
  /** Lets go of every work's parts but the choir's, the one playing (or picked) and the next: never more than three. */
  const keep = () => {
    const wanted = new Set([shownWork, playing?.work, picked(), nextWork()].filter((w): w is string => !!w));
    for (const [w, h] of holds) {
      if (wanted.has(w)) continue;
      holds.delete(w);
      h.stop.abort(new Error("let go"));
      h.gone();
      // For the note: how many parts it took before it was let go, and so whether it takes any after (it must not); and
      // every part it took, held weakly, whether the choir sang it or it was held apart: once let go, the choir's own
      // (let go by `perform`) and those apart must all be collectable.
      const gone = { work: w, ready: h.taken, ref: new WeakRef(h), parts: h.took, refused: 0 };
      h.parts.clear();
      letGoLog.push(gone);
      if (letGoLog.length > 8) letGoLog.shift();
      letGoRecord.set(h, gone);
    }
  };
  const letGoLog: { work: string; ready: number; ref: WeakRef<Held>; parts: WeakRef<object>[]; refused: number }[] = [];
  const letGoRecord = new WeakMap<Held, { refused: number; parts: WeakRef<object>[] }>();
  // Wakes the fetching below when what is wanted changes.
  let wake: (() => void) | null = null;
  const want = () => {
    keep();
    for (const w of [playing?.work, picked(), nextWork()]) if (w) hold(w);
    wake?.();
  };
  const sing = () => {
    if (!playing || playing.begun || !running() || !works.has(playing.work)) return;
    if (playing.work !== shownWork) {
      // The choir changes works where it stands: it lets the parts it held go, and takes the new work's, held apart till now.
      try {
        choir.perform(works.get(playing.work)!);
      } catch (e) {
        console.warn("The Cathedral: the choir can't sing this work.", String(e).slice(0, 200));
        playing.begun = true;
        return;
      }
      shownWork = playing.work;
      const h = hold(playing.work);
      for (const [id, part] of h.parts) choir.usePart(id, part);
      h.parts.clear();
    }
    // Kept to the room's timeline (where the work has got to by the host's clock, each new reading of it followed: the
    // jukebox's `keep`) for as long as this work plays: a stalled device's sound moves back to it, not on behind everyone
    // to the work's end, and a clock read better after the work began is taken up.
    choir.start(kit.audio.context, kit.audio.music, Math.max(0, roomAt(playing)), { echo: true, keep: playing.keep });
    playing.begun = true;
    letGo ??= kit.holdMusicBack("the Cathedral's choir");
    want();
  };
  const quiet = (work: string) => {
    if (work === shownWork) choir.stop();
    if (playing?.work === work) playing = null;
    letGo?.();
    letGo = null;
  };
  const titles: Record<string, string> = Object.fromEntries(listed.map((w) => [w, SHOWN_AS[w] ?? w]));
  const jukebox = new Jukebox(
    { id: "cathedral", title: "The Cathedral's programme", works: listed, interval: REST, loop: true },
    {
      begin: (work, from, keep) => {
        playing = { work, startedWall: Date.now() - from * 1000, keep, begun: false };
        want();
        sing();
      },
      stop: (work) => quiet(work),
      titles,
    },
  );
  // A work is ready to sing once its performance has come, and fits the choir: a singer without its own part yet sings
  // with the kit's stand-in voice.
  jukebox.progress(first, 1);
  jukeboxMenu(jukebox, kit.controls);
  // Its smallest words read from 20 m (mid-nave), as a menu row reads at a desk; narrower than the stage, and clear of
  // the nave's columns from its middle. The next three, where the hall has as many works besides the one playing (two
  // asks for the same work share a line). From further back, the menu's "Ask for the next piece" lists the same,
  // anywhere in the hall.
  await kit.pause();
  const board = jukeboxBoard(jukebox, { readFrom: 20, width: 10, next: Math.min(3, listed.length - 1) || 1 });
  board.name = "cathedral-jukebox-board";
  let channel: JukeboxChannel | null = null;
  jukebox.setChannel(null);
  await kit.pause();
  jukebox.begin();
  // The other works' performances, once the first frame is drawn.
  void firstDrawn.then(() =>
    Promise.all(
      listed.slice(1).map(async (w) => {
        const perf = await theWork(w);
        if (!perf) return;
        if (!fits(perf)) {
          console.warn(`The Cathedral: the choir has no place for every singer of ${w}; it isn't sung.`);
          return;
        }
        works.set(w, perf);
        jukebox.progress(w, 1);
        want();
      }),
    ),
  );
  // The parts of the works held, one work at a time: the one playing (or the choir's) first, then the next. A work is
  // fetched once each time it is held; one let go is stopped, and takes none of the rest.
  void (async () => {
    const fetched = new WeakSet<Held>();
    // In a room the jukebox listens a few seconds before it knows what plays: wait for that, so it is the first fetched.
    for (let i = 0; i < 50 && !playing; i++) await new Promise((r) => setTimeout(r, 100));
    want();
    // When the next work's parts are wanted (`lead()`), by the wall clock: now, with nothing playing.
    const nextFrom = () => {
      const seconds = playing ? works.get(playing.work)?.seconds : undefined;
      return playing && seconds ? playing.startedWall + (seconds - lead()) * 1000 : 0;
    };
    const toFetch = () =>
      [playing?.work ?? picked() ?? shownWork, Date.now() >= nextFrom() ? nextWork() : null].map((w) => (w ? holds.get(w) : undefined)).find((h): h is Held => !!h && !fetched.has(h));
    try {
      for (;;) {
        const h = toFetch();
        if (!h) {
          made = "made";
          // Woken when what is wanted changes, or when the next work's parts come due.
          const due = nextFrom() - Date.now();
          let timer: ReturnType<typeof setTimeout> | undefined;
          await new Promise<void>((r) => {
            wake = r;
            if (due > 0) timer = setTimeout(r, due + 50);
          });
          clearTimeout(timer);
          wake = null;
          continue;
        }
        made = "making";
        fetched.add(h);
        const work = h.work;
        const held = () => holds.get(work) === h;
        const gone = new Promise<void>((r) => (h.gone = r));
        const began = performance.now();
        await Promise.race([
          gone,
          makeParts(
            // Its organ, where it has one (none asked for where it has none: the Messiah's band waits).
            { library: "./music/kit/render/renderer.js", engineBase: "./music/kit/engine/", workBase: `./music/${work}/`, instruments: (works.get(work)?.parts ?? []).filter((p) => p.kind === "instrument").map((p) => p.id), distance: (id) => distance(work, id), ...(lists.has(work) ? { servedList: lists.get(work)! } : {}) },
            // Each part held as it came and decoded a window at a time (NSWP-18), never whole: the choir's own work's into
            // the choir; another's apart, its first window ready, until its turn. A part for a work let go is taken by
            // nothing (and counted, for the note).
            {
              usePart: (singer, part) => {
                if (!held()) {
                  const r = letGoRecord.get(h);
                  if (r) r.refused++;
                  return false;
                }
                h.taken++;
                h.took.push(new WeakRef(part));
                if (work === shownWork) return choir.usePart(singer, part);
                h.parts.set(singer, part);
                part.prime?.();
                return true;
              },
            },
            (p) => {
              // How fast this link brings parts: whole parts fetched, over the time since this work's were asked for
              // (a second at least, so a first small part says little).
              const took = (performance.now() - began) / 1000;
              if (p.fetchedBytes > 0 && took >= 1) linkRate = p.fetchedBytes / took;
              if (!held()) return;
              progress = p;
              served[work] = p.fromWorld;
            },
            { signal: h.stop.signal },
          ).catch((e) => {
            // Its failing counts only while it is still wanted.
            if (held()) throw e;
          }),
        ]);
      }
    } catch (e) {
      made = "cannot";
      console.warn("The Cathedral: its singers' own voices can't be made here; the choir sings with stand-in voices.", String(e).slice(0, 200));
    }
  })();
  const now = () => choir;
  let heldNext: string | null = null;
  return {
    get choir() {
      return now();
    },
    jukebox,
    board,
    get progress() {
      return progress;
    },
    update(dt, at, forward, immersive) {
      // The second frame's: the first has been drawn.
      if (++updates === 2) drawnOnce();
      visitorAt.copy(at);
      // The room's channel now: given to the jukebox only when it is another (joined, left, or a different room), since
      // the jukebox listens to the room afresh each time.
      const given = kit.jukeboxChannel();
      if (given !== channel) {
        channel = given;
        jukebox.setChannel(channel);
      }
      sing();
      const choir = now();
      // The work has ended here: the jukebox rests, then begins the next (the host chooses it).
      if (playing?.begun && choir.at !== null && choir.at >= choir.performance.seconds) {
        quiet(playing.work);
        jukebox.ended();
      }
      // Only the choir on the stage: the next is out of the scene, posed by nothing until its turn.
      choir.update(dt, { at, forward, immersive });
      // The board's next may have changed (an ask, or the music's own choice after a work began): hold that one.
      const n = nextWork();
      if (n !== heldNext) {
        heldNext = n;
        want();
      }
      const b = jukebox.board;
      kit.note("choir", {
        singing: !!playing?.begun,
        work: playing?.work ?? null,
        // When it began by the wall clock (milliseconds): the same for everyone in the room.
        startedWall: playing ? Math.round(playing.startedWall) : null,
        at: choir.at === null ? null : Math.round(choir.at * 10) / 10,
        // Where it is against the room's timeline, read in this frame (milliseconds; behind is less than 0).
        aheadMs: playing?.begun && choir.at !== null ? Math.round(choir.at * 1000 - roomAt(playing) * 1000) : null,
        // Where it is, and the wall clock as this page reads it, in the same frame (milliseconds): two pages set side by
        // side by a trial, each by its own clock.
        atMs: choir.at === null ? null : Math.round(choir.at * 1000),
        wallMs: Date.now(),
        // How it keeps to the room's timeline: its last reading (milliseconds ahead of the room), its moves and their sum.
        inStep: choir.inStep && { gapMs: choir.inStep.gap === null ? null : Math.round(choir.inStep.gap * 1000), moves: choir.inStep.moves, movedMs: Math.round(choir.inStep.moved * 1000) },
        ready: choir.partsReady,
        total: choir.partsTotal,
        // Of those, the singers' and the players' (the organ, the strings): each with its own part, of how many.
        singers: { ready: choir.performers.filter((s) => s.kind === "singer" && s.made).length, total: choir.performers.filter((s) => s.kind === "singer" && !s.waits).length },
        players: { ready: choir.performers.filter((s) => s.kind === "player" && s.made).length, total: choir.performers.filter((s) => s.kind === "player" && !s.waits).length },
        made,
        // How long before the work playing ends the next's parts are asked for, and the rate that says so (bytes a second).
        lead: Math.round(lead()),
        linkRate: linkRate === null ? null : Math.round(linkRate),
        served: progress?.fromWorld ?? 0,
        // Of each work, how many parts came served made.
        servedOf: { ...served },
        // The works whose parts are held now: the choir's, the one picked or playing, and the next.
        held: [...holds.keys()],
        // The last few let go: the parts each had taken once let go, and now (the same: it takes none after; null once it
        // has been collected), how many parts came for it after and were taken by nothing, and how many of those let go
        // (or the parts they held apart) are still about.
        letGo: letGoLog.map((g) => ({ work: g.work, ready: g.ready, readyNow: g.ref.deref()?.taken ?? null, refused: g.refused })),
        letGoReachable: letGoLog.filter((g) => g.ref.deref() || g.parts.some((r) => r.deref())).length,
        hosting: jukebox.hosting,
        inRoom: !!channel,
        now: b.now?.work ?? null,
        next: b.next.map((q) => ({ work: q.work, askedBy: q.askedBy })),
        mine: b.mine,
      });
    },
    words() {
      const choir = now();
      const voices = `${choir.partsReady} of ${choir.partsTotal} voices are their own${made === "making" ? "; the rest are on their way, and stand in until then" : made === "cannot" ? "; the rest can't be made on this device, and stand in" : ""}.`;
      // Where the work comes from, as its own data says (its credits and licences shown by the stage).
      const credits = (choir.performance.work.credits ?? []).map((c) => `${c.title} (${c.license})`).join("; ");
      const title = titles[playing?.work ?? ""] ?? null;
      return { heading: "The choir", text: `${title ? `${title}. ` : ""}${voices}${credits ? ` ${credits}.` : ""} Ask for the next piece from the menu.` };
    },
  };
}
