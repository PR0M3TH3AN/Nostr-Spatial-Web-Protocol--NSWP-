/**
 * The Cathedral's choir (docs/plans/worlds-cathedral.md, "Where the choir stands"; nswp-sdk/music, NSWP-18): twelve of
 * the kit's Docents on the hall's second and third risers, singing the hall's programme through the kit's jukebox
 * (protocol/18-performances.md, "A jukebox"). Anyone in the room may ask for what plays next, from the menu's "Ask for
 * the next piece"; with nobody asking, it plays the work played longest ago. Whoever has been in the room longest
 * chooses, and says when each work begins, so everyone in the hall hears the same bar; alone, or with no room, the
 * visitor is their own host and it plays as before.
 *
 * A work's players sit before the choir as the kit lays an orchestra out (the Messiah's strings and oboes), its organ
 * at the console on the audience's left. Each performer's own part is served made from the hall's own files
 * (`music/<work>/parts/`, made once by `nswp music make`), the players' first, then the nearest singers', so the music
 * engine isn't loaded at all; until a singer's part comes, it sings with the kit's stand-in voice (a player waits for
 * its own). Where the hall served none, they are made on this device (makeParts, the archive's engine from the hall's
 * own `music/kit/`). Either way a part is kept in this browser, so a second visit begins with
 * every voice its own.
 *
 * Nothing sings where the hall has no work's files (`music/<work>/performance.json`): the stage stays as it is, marked.
 */
import * as THREE from "three";
import { parsePerformance, type Performance } from "@nswp/core";
import { Choir, Jukebox, jukeboxBoard, jukeboxMenu, makeParts, type JukeboxChannel, type JukeboxControls, type MakePartsProgress, type StageLayout } from "nswp-sdk/music";

/**
 * The hall's repertoire, in the order its jukebox keeps (the owner's word, 2026-12-07,
 * docs/backlog/cathedral-jukebox-carols-messiah.md): the four Christmas carols, then the Messiah's choruses Nos. 4 and 7,
 * then the Doxology (OLD HUNDREDTH), the first the owner chose. With nobody asking, the jukebox plays the work played longest ago, so a hall nobody has asked of
 * goes through them in this order. Each work's `shownAs` is what the board and the menu's tab call it for visitors,
 * where the work's own title is a catalogue's ("Doxology — OLD HUNDREDTH (source-transcription draft)"); its files are
 * as the archive pinned them. The Messiah's solos wait on the owner's word.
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
  // the nave and its pipes hide no soprano from the wall's seats (trials/front-row.mjs). Keyed by the carols' organ
  // part's id.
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

/** A work's performance from the hall's own files, or null where it has none (or it doesn't read as one). */
async function theWork(work: string): Promise<Performance | null> {
  try {
    const res = await fetch(`./music/${work}/performance.json`, { cache: "no-cache" });
    if (!res.ok) return null;
    const read = parsePerformance(await res.json());
    return read.ok ? read.value : null;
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
}, front: number): Promise<HallChoir | null> {
  const read = await Promise.all(WORKS.map(async (w) => [w, await theWork(w)] as const));
  const works = new Map(read.filter((r): r is readonly [string, Performance] => r[1] !== null));
  if (!works.size) {
    kit.note("choir", { work: null });
    return null;
  }
  // One choir a work, all on the same marks; one sings at a time.
  const choirs = new Map<string, Choir>();
  for (const [w, perf] of works) {
    const choir = new Choir(perf, CATHEDRAL_STAGE, { captions: true, furniture: kit.alloy() });
    choir.group.position.set(0, 0, front);
    choir.group.name = "cathedral-choir";
    choir.group.visible = choirs.size === 0;
    kit.scene.add(choir.group);
    choirs.set(w, choir);
  }
  const first = [...choirs.values()][0]!;
  let progress: MakePartsProgress | null = null;
  // How many of each work's parts came served made: none of them made on this device where the hall serves them all.
  const served: Record<string, number> = {};
  // And of its players' parts, how many are had, of how many.
  const playersOf: Record<string, { made: number; total: number }> = {};
  // The singers' own parts, served made (or made, or read back) on this device. Where none can be had (the engine's
  // files not served, or the page's rules refusing it), every voice stays the stand-in, and the sign says so.
  let made: "making" | "made" | "cannot" = "making";
  // Where the visitor is, each frame (`update`): of the parts the hall serves made, the nearest singers' come first.
  const visitorAt = new THREE.Vector3(0, 1.6, 30);

  const ctx = kit.audio.context as AudioContext;
  // The audio can only start once the visitor has pressed something (the browser's rule). A work the jukebox began
  // before then is begun where it has got to by then, by the wall clock, so the visitor still hears the room's bar.
  const running = () => ctx.state === undefined || ctx.state === "running";
  let playing: { work: string; startedWall: number; begun: boolean } | null = null;
  let letGo: (() => void) | null = null;
  const sing = () => {
    if (!playing || playing.begun || !running()) return;
    const choir = choirs.get(playing.work)!;
    for (const [w, c] of choirs) c.group.visible = w === playing.work;
    choir.start(kit.audio.context, kit.audio.music, Math.max(0, (Date.now() - playing.startedWall) / 1000), { echo: true });
    playing.begun = true;
    letGo ??= kit.holdMusicBack("the Cathedral's choir");
  };
  const quiet = (work: string) => {
    choirs.get(work)?.stop();
    if (playing?.work === work) playing = null;
    letGo?.();
    letGo = null;
  };
  const titles = Object.fromEntries([...works].map(([w, perf]) => [w, SHOWN_AS[w] ?? perf.work.title]));
  const jukebox = new Jukebox(
    { id: "cathedral", title: "The Cathedral's programme", works: [...works.keys()], interval: REST, loop: true },
    {
      begin: (work, from) => {
        playing = { work, startedWall: Date.now() - from * 1000, begun: false };
        sing();
      },
      stop: (work) => quiet(work),
      titles,
    },
  );
  // Every work is ready to sing at once: a singer without its own part yet sings with the kit's stand-in voice.
  for (const w of works.keys()) jukebox.progress(w, 1);
  jukeboxMenu(jukebox, kit.controls);
  // Its smallest words read from 20 m (mid-nave), as a menu row reads at a desk; narrower than the stage, and clear of
  // the nave's columns from its middle. The next three, where the hall has as many works besides the one playing (two
  // asks for the same work share a line). From further back, the menu's "Ask for the next piece" lists the same,
  // anywhere in the hall.
  const board = jukeboxBoard(jukebox, { readFrom: 20, width: 10, next: Math.min(3, works.size - 1) || 1 });
  board.name = "cathedral-jukebox-board";
  let channel: JukeboxChannel | null = null;
  jukebox.setChannel(null);
  jukebox.begin();
  // Work by work, the one playing first, then the next on the board (asked for, or the jukebox's own choice), then the
  // rest in the hall's order: what is about to be sung has its own voices first.
  void (async () => {
    const toMake = new Set(choirs.keys());
    const nextToMake = () => [playing?.work, ...jukebox.board.next.map((q) => q.work), ...toMake].find((w) => !!w && toMake.has(w));
    // In a room the jukebox listens a few seconds before it knows what plays: wait for that, so it is the first fetched.
    for (let i = 0; i < 50 && !playing; i++) await new Promise((r) => setTimeout(r, 100));
    try {
      for (let w = nextToMake(); w; w = nextToMake()) {
        toMake.delete(w);
        const choir = choirs.get(w)!;
        const work = w;
        await makeParts(
          { library: "./music/kit/render/renderer.js", engineBase: "./music/kit/engine/", workBase: `./music/${work}/`, instruments: choir.players, distance: (id) => choir.distanceTo(id, visitorAt) },
          (performer, samples, rate) => void choir.useSamples(performer, samples, rate),
          (p) => {
            progress = p;
            served[work] = p.fromWorld;
            playersOf[work] = { ...p.players };
          },
        );
      }
      made = "made";
    } catch (e) {
      made = "cannot";
      console.warn("The Cathedral: its singers' own voices can't be made here; the choir sings with stand-in voices.", String(e).slice(0, 200));
    }
  })();
  const now = () => (playing ? choirs.get(playing.work)! : first);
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
      for (const c of choirs.values()) c.update(dt, { at, forward, immersive });
      const b = jukebox.board;
      kit.note("choir", {
        singing: !!playing?.begun,
        work: playing?.work ?? null,
        // When it began by the wall clock (milliseconds): the same for everyone in the room.
        startedWall: playing ? Math.round(playing.startedWall) : null,
        at: choir.at === null ? null : Math.round(choir.at * 10) / 10,
        ready: choir.partsReady,
        total: choir.partsTotal,
        // Of those, the singers' and the players' (the organ, the strings): each with its own part, of how many.
        singers: { ready: choir.performers.filter((s) => s.kind === "singer" && s.made).length, total: choir.performers.filter((s) => s.kind === "singer" && !s.waits).length },
        players: { ready: choir.performers.filter((s) => s.kind === "player" && s.made).length, total: choir.performers.filter((s) => s.kind === "player" && !s.waits).length },
        made,
        served: progress?.fromWorld ?? 0,
        // Of each work, how many parts came served made.
        servedOf: { ...served },
        playersOf: { ...playersOf },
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
