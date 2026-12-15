/**
 * Branching conversations (D147): topics, lines, choices and what they
 * change, as data. The owner: "could we also think about branching
 * narrative conversations? Like NPCs in oblivion or Fallout ... It would
 * need to work at the NPC level and cast member level and companion level
 * just with more quality and sophistication as we move up the tier scale."
 *
 * The structure is the contract; a mind, where there is one, is only the
 * voice. At the NPC tier the author's lines are said as written and the
 * visitor picks among the options shown (or says one: plain word matching).
 * Every effect is one the conversation declares: a flag, how the character
 * feels about the visitor, a line in the quest log, an order to the body
 * (which the world checks), a scripted scene. Nothing a visitor or a model
 * writes becomes an effect.
 *
 * A world is a level (the owner): what happened in it is the visitor's own,
 * kept in the world's save for that visitor, there when they come back from
 * other worlds. A flag is the visitor's unless the maker marks it shared,
 * for everyone in the world (the owner's decision: story consequences stay
 * personal in the first worlds; the mark is kept, not leaned on).
 *
 * What a visitor brings from other worlds is nothing new (the owner's
 * decision, on the kit side's advice): an item they carry in the Bag
 * (NSWP-17), or an achievement another world gave them (NSWP-16). A
 * condition says which grade it asks for: `claimed`, the visitor's own
 * word, which holds now; or `granted`, signed by the world that gave it,
 * which the checker accepts and which never holds until the kit can sign.
 * A level save is claimed too. A world reads what is brought, never writes
 * another world's save, and takes achievements only from worlds its maker
 * lists.
 *
 * Lines are text: shown and spoken, never run. A conversation is a world's
 * own data, as a scene is: no kind, tag or field name is proposed, and the
 * story is a save (NSWP-12), never published by itself.
 *
 * Provenance: from nswp-agents (`src/dialogue.ts` at 079315ed), released
 * under MIT by the owner on 2026-12-15 (docs/backlog/dialogue-into-the-kit.md).
 * "D" numbers are nswp-agents' decisions. Changed on the way in: the voice's
 * types are here (the paid voice stays there), and the page's own storage
 * gave way to the kit's saves (`savedStories`).
 */
import type { SaveResult, Saves } from "./saves.js";

/**
 * A conversation's voice, for a world that has a mind to give it (the paid
 * tiers; none in the kit). Left out, every line is said as written, words are
 * matched to options for free, and words that mean none get `unmatched`.
 */
export interface DialogueVoice {
  /** The authored line in character, or null to say it as written. */
  line(o: { authored: string; attitude: number; heard?: string }): Promise<string | null>;
  /** Which of the shown options the visitor's words mean, by its place, or null. */
  match(o: { said: string; options: readonly string[] }): Promise<number | null>;
  /** A reply in character to words that mean no option; it changes nothing. Null: nothing to say. */
  chat(o: { said: string; attitude: number; lastLine?: string }): Promise<string | null>;
}

/**
 * Lines said in character once and shipped with the world, by "point/variant"
 * (the variant's place in `says`, 0 for one line): said in place of the
 * authored ones, free to every visitor.
 */
export type BakedLines = Record<string, string>;

/** When something is shown or said. Every condition in a list must hold. */
export type Cond =
  /** A flag is set (or, with `is: false`, not set): the visitor's, or the world's shared one. */
  | { flag: string; is?: boolean }
  /** How the character feels about the visitor, from -10 to 10. */
  | { attitude: { atLeast?: number; atMost?: number } }
  /** A thing's declared state in the world. */
  | { state: { thing: string; key: string; is: string } }
  /** Something this visitor was seen to do here ("served:tea"), told by the world. */
  | { saw: string }
  /** The visitor carries this item (its coordinate in the Bag, NSWP-17), at this grade. */
  | { carries: string; grade?: Grade }
  /** Another world gave the visitor this achievement (NSWP-16), at this grade; only from worlds the conversation takes. */
  | { achievement: string; from: string; grade?: Grade }
  /** The visitor has been at this point of a conversation before. */
  | { visited: string };

/**
 * How sure a fact from elsewhere is: `claimed`, the visitor's own word;
 * `granted`, signed by the world that gave it (never, until the kit can sign).
 */
export type Grade = "claimed" | "granted";

/** What reaching a point, or choosing an option, does. */
export type Effect =
  /** Sets a flag (or clears it, `to: false`); `shared` for everyone in the world. */
  | { set: string; to?: boolean; shared?: boolean }
  /** Changes how the character feels about the visitor, by this much. */
  | { attitude: number }
  /** A line in the visitor's quest log, by its id; `done` crosses it off. */
  | { quest: string; line: string; done?: boolean }
  /** Words given to the character's body as an order: the rules carry it out and the world checks it. */
  | { order: string }
  /** A scripted scene the host gave by this id (D141). */
  | { play: string };

export interface Option {
  /** What the visitor says. */
  say: string;
  when?: Cond[];
  do?: Effect[];
  /** The point it leads to, or "end". */
  to: string;
  /** Shown only until it has been chosen once. */
  once?: boolean;
}

export interface DialogueNode {
  /** What the character says here: one line, or the first whose conditions hold. */
  says: string | Array<{ when?: Cond[]; text: string }>;
  /** What reaching this point does. */
  do?: Effect[];
  /** What the visitor may answer. None: the conversation ends here. */
  options?: Option[];
}

export interface Conversation {
  /** Lower-case letters, digits and hyphens. */
  id: string;
  /** Who speaks it, for the quest log and the record. */
  speaker: string;
  /** The point it opens at. */
  start: string;
  /** How the character feels about a visitor it has not met (0 unless said). */
  attitude?: number;
  /** What it says to words it cannot match to an option (NPC tier). */
  unmatched?: string;
  /** The worlds whose achievements it takes, by their address; none unless listed. */
  takesFrom?: string[];
  nodes: Record<string, DialogueNode>;
}

/** A visitor's story in one world: the level save (D147). */
export interface Story {
  /** The visitor's own flags. */
  flags: Record<string, boolean>;
  /** How each character feels about the visitor, by conversation id. */
  attitude: Record<string, number>;
  /** What the visitor was seen to do here. */
  saw: string[];
  /** Points of each conversation reached, as "conversation/point". */
  visited: string[];
  /** Options chosen once, as "conversation/point/index". */
  chosen: string[];
  /** The quest log: each line by its id. */
  quest: Record<string, { line: string; done: boolean; from: string }>;
}
export const emptyStory = (): Story => ({
  flags: {},
  attitude: {},
  saw: [],
  visited: [],
  chosen: [],
  quest: {},
});

/** Where stories are kept: the world's save for each visitor. */
export interface StoryStore {
  load(world: string, visitor: string): Story | null;
  save(world: string, visitor: string, story: Story): void;
  /** The world's shared flags, for everyone in it. */
  loadShared(world: string): Record<string, boolean>;
  saveShared(world: string, flags: Record<string, boolean>): void;
}

/** A store in memory, for tests and a visit that keeps nothing. */
export function memoryStore(): StoryStore {
  const stories = new Map<string, Story>();
  const shared = new Map<string, Record<string, boolean>>();
  return {
    load: (w, v) => structuredClone(stories.get(`${w}/${v}`) ?? null),
    save: (w, v, s) => void stories.set(`${w}/${v}`, structuredClone(s)),
    loadShared: (w) => ({ ...(shared.get(w) ?? {}) }),
    saveShared: (w, f) => void shared.set(w, { ...f }),
  };
}

/** What `savedStories` keeps in its slot. */
interface Kept {
  v: 1;
  /** Each world's story, by the world's id. */
  stories: Record<string, Story>;
  /** Each world's shared flags, as this visitor last knew them. */
  shared: Record<string, Record<string, boolean>>;
}

export interface SavedStoriesOptions {
  /** The save slot (`saves.save(data, slot)`): "story" unless said. */
  slot?: string;
  /**
   * The least time between two writes, in ms (60 000 unless said): a save may be written at most 60 times an hour
   * (SAVE_LIMITS), and a conversation changes the story at every point. The last change is always written: when
   * this time is up, at `flush()`, and when the page is hidden or closed.
   */
  everyMs?: number;
  /**
   * Where the world's shared flags are kept, for everyone in it. Left out, they are kept in this visitor's own save
   * with the rest: shared between this visitor's conversations in the world, and nobody else's.
   */
  shared?: Pick<StoryStore, "loadShared" | "saveShared">;
  /** For tests: the page whose hiding writes the story at once. */
  page?: Pick<EventTarget, "addEventListener" | "removeEventListener"> | null;
}

export interface SavedStories extends StoryStore {
  /** Writes the story now if it changed. Null if nothing had changed. */
  flush(): Promise<SaveResult | null>;
  /** Stops listening to the page; writes what changed first. */
  dispose(): Promise<SaveResult | null>;
}

/**
 * Stories kept in the kit's saves (NSWP-12): sealed to the visitor, on this device at once and with their account
 * when they are signed in, so the story is there on their next device. A guest's stays on the device and is taken
 * up by their account (saves.ts). The save is already the visitor's own, so the `visitor` a runner names is not
 * used to keep it: one story for each world, whoever they are signed in as.
 *
 *   const stories = await savedStories(createSaves({ signer }));
 *   new DialogueRunner(conversation, { world: "cafe", visitor: "me", store: stories, say });
 *
 * A story too big for one save (32 KB) is still kept for this visit, and `flush()` says it wasn't saved.
 */
export async function savedStories(
  saves: Pick<Saves, "load" | "save">,
  o: SavedStoriesOptions = {},
): Promise<SavedStories> {
  const slot = o.slot ?? "story";
  const every = o.everyMs ?? 60_000;
  let kept: Kept = { v: 1, stories: {}, shared: {} };
  try {
    const got = await saves.load(slot);
    const read = got ? (JSON.parse(got.data) as Partial<Kept>) : null;
    if (read && read.v === 1 && read.stories && typeof read.stories === "object")
      kept = { v: 1, stories: read.stories, shared: read.shared && typeof read.shared === "object" ? read.shared : {} };
  } catch {
    /* Unreadable: a fresh start, as a new visitor's. */
  }
  let dirty = false;
  let last = -Infinity;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let writing: Promise<SaveResult | null> = Promise.resolve(null);
  const write = (): Promise<SaveResult | null> => {
    if (timer) clearTimeout(timer);
    timer = null;
    // Nothing new: wait for one still being written, and say nothing was.
    if (!dirty) return writing.then(() => null);
    dirty = false;
    last = Date.now();
    // saves.save keeps this device's copy before it waits for anything, so a closing page still keeps it.
    const done = saves.save(JSON.stringify(kept), slot).catch(() => null);
    writing = writing.then(() => done);
    return done;
  };
  const changed = () => {
    dirty = true;
    if (timer) return;
    const wait = Math.max(0, last + every - Date.now());
    timer = setTimeout(() => void write(), wait);
    (timer as { unref?: () => void }).unref?.();
  };
  const page = o.page !== undefined ? o.page : typeof window !== "undefined" ? window : null;
  const gone = () => void write();
  const hidden = () => {
    if (typeof document === "undefined" || document.visibilityState === "hidden") void write();
  };
  page?.addEventListener("pagehide", gone);
  page?.addEventListener("visibilitychange", hidden);
  return {
    load: (w) => {
      const s = kept.stories[w];
      return s && typeof s === "object" ? { ...emptyStory(), ...structuredClone(s) } : null;
    },
    save: (w, _v, s) => {
      kept.stories[w] = structuredClone(s);
      changed();
    },
    loadShared: (w) => (o.shared ? o.shared.loadShared(w) : { ...(kept.shared[w] ?? {}) }),
    saveShared: (w, f) => {
      if (o.shared) return o.shared.saveShared(w, f);
      kept.shared[w] = { ...f };
      changed();
    },
    flush: write,
    dispose: () => {
      page?.removeEventListener("pagehide", gone);
      page?.removeEventListener("visibilitychange", hidden);
      return write();
    },
  };
}

// ---- The checker -------------------------------------------------------

const ID = /^[a-z][a-z0-9-]{0,39}$/;
const words = (v: unknown, most = 400) =>
  typeof v === "string" && v.trim().length > 0 && v.length <= most;

function checkCond(c: unknown, at: string, o: CheckOptions, out: string[]) {
  if (!c || typeof c !== "object") return void out.push(`${at}: a condition`);
  const x = c as Record<string, unknown>;
  const keys = Object.keys(x).filter(
    (k) => k !== "is" && k !== "grade" && k !== "from",
  );
  if (keys.length !== 1)
    return void out.push(
      `${at}: one of flag, attitude, state, saw, visited, carries, achievement`,
    );
  const k = keys[0];
  if (x.grade !== undefined && x.grade !== "claimed" && x.grade !== "granted")
    out.push(`${at} grade: "claimed" or "granted"`);
  if (k === "carries" || k === "achievement") {
    if (!words(x[k], 200)) out.push(`${at} ${k}: what it names`);
    if (k === "achievement" && !(o.takesFrom ?? []).includes(String(x.from)))
      out.push(
        `${at} achievement: from "${String(x.from)}", a world the conversation does not take achievements from`,
      );
  } else if (k === "flag" || k === "saw" || k === "visited") {
    if (!words(x[k], 80)) out.push(`${at} ${k}: a name`);
    if (
      k === "visited" &&
      typeof x[k] === "string" &&
      !(x[k] as string).includes("/") &&
      !o.points.includes(x[k] as string)
    )
      out.push(`${at} visited: "${String(x[k])}" is not a point here`);
  } else if (k === "attitude") {
    const a = x.attitude as Record<string, unknown> | null;
    if (
      !a ||
      typeof a !== "object" ||
      (a.atLeast === undefined && a.atMost === undefined)
    )
      out.push(`${at} attitude: atLeast and/or atMost`);
  } else if (k === "state") {
    const s = x.state as Record<string, unknown> | null;
    if (
      !s ||
      typeof s.thing !== "string" ||
      typeof s.key !== "string" ||
      typeof s.is !== "string"
    )
      out.push(`${at} state: {thing, key, is}`);
    else if (o.things && !o.things.includes(s.thing))
      out.push(`${at} state: "${s.thing}" is not a thing here`);
  } else out.push(`${at}: "${k}" is not a condition`);
}

function checkEffect(e: unknown, at: string, o: CheckOptions, out: string[]) {
  if (!e || typeof e !== "object") return void out.push(`${at}: an effect`);
  const x = e as Record<string, unknown>;
  if ("set" in x) {
    if (!words(x.set, 80)) out.push(`${at} set: a flag's name`);
  } else if ("attitude" in x) {
    if (typeof x.attitude !== "number" || Math.abs(x.attitude) > 10)
      out.push(`${at} attitude: a change from -10 to 10`);
  } else if ("quest" in x) {
    if (!words(x.quest, 80) || !words(x.line, 200))
      out.push(`${at} quest: an id and a line for the visitor`);
  } else if ("order" in x) {
    if (!words(x.order, 200)) out.push(`${at} order: words`);
  } else if ("play" in x) {
    if (typeof x.play !== "string" || !(o.scenes ?? []).includes(x.play))
      out.push(`${at} play: "${String(x.play)}" is not a scene the host gave`);
  } else out.push(`${at}: one of set, attitude, quest, order, play`);
}

export interface CheckOptions {
  /** The worlds whose achievements the conversation takes. */
  takesFrom?: readonly string[];
  /** The world's things, for conditions on their state. */
  things?: readonly string[];
  /** Scenes the host gives by id. */
  scenes?: readonly string[];
  /** Filled in by the checker. */
  points: string[];
}

/**
 * What is wrong with a conversation that came as data: shapes, ids, points
 * that lead nowhere or that nothing reaches, and a point whose every option
 * could be hidden (a dead end). Empty when nothing is.
 */
export function checkConversation(
  input: unknown,
  o: { things?: readonly string[]; scenes?: readonly string[] } = {},
): string[] {
  if (!input || typeof input !== "object") return ["not an object"];
  const c = input as Record<string, unknown>;
  const out: string[] = [];
  if (typeof c.id !== "string" || !ID.test(c.id))
    out.push("id: lower-case letters, digits and hyphens");
  if (!words(c.speaker, 60)) out.push("speaker: a name");
  if (
    c.attitude !== undefined &&
    (typeof c.attitude !== "number" || Math.abs(c.attitude) > 10)
  )
    out.push("attitude: from -10 to 10");
  if (c.unmatched !== undefined && !words(c.unmatched))
    out.push("unmatched: a line");
  const nodes = c.nodes as Record<string, unknown> | undefined;
  if (!nodes || typeof nodes !== "object" || !Object.keys(nodes).length)
    return [...out, "nodes: at least one point"];
  const points = Object.keys(nodes);
  const takesFrom = Array.isArray(c.takesFrom) ? (c.takesFrom as string[]) : [];
  const opts: CheckOptions = { ...o, points, takesFrom };
  for (const id of points)
    if (!ID.test(id))
      out.push(`point "${id}": lower-case letters, digits and hyphens`);
  if (typeof c.start !== "string" || !points.includes(c.start))
    out.push("start: one of its points");
  const reach = new Set<string>();
  for (const [id, raw] of Object.entries(nodes)) {
    const n = raw as Record<string, unknown>;
    const at = `point "${id}"`;
    if (typeof n.says === "string") {
      if (!words(n.says)) out.push(`${at} says: a line`);
    } else if (Array.isArray(n.says) && n.says.length) {
      n.says.forEach((v, i) => {
        const s = v as Record<string, unknown>;
        if (!words(s?.text)) out.push(`${at} says[${i}]: a line`);
        ((s?.when as unknown[]) ?? []).forEach((w, j) =>
          checkCond(w, `${at} says[${i}] when[${j}]`, opts, out),
        );
      });
      // The last line is said when no other is: it must need nothing.
      const last = n.says[n.says.length - 1] as Record<string, unknown>;
      if ((last?.when as unknown[] | undefined)?.length)
        out.push(`${at} says: its last line needs no condition`);
    } else out.push(`${at} says: a line, or lines with conditions`);
    ((n.do as unknown[]) ?? []).forEach((e, i) =>
      checkEffect(e, `${at} do[${i}]`, opts, out),
    );
    const options = (n.options as unknown[]) ?? [];
    if (!Array.isArray(options)) out.push(`${at} options: a list`);
    let always = false;
    options.forEach((raw2, i) => {
      const op = raw2 as Record<string, unknown>;
      const oat = `${at} option ${i + 1}`;
      if (!words(op?.say, 200)) out.push(`${oat} say: the visitor's words`);
      if (
        typeof op?.to !== "string" ||
        (op.to !== "end" && !points.includes(op.to))
      )
        out.push(`${oat} to: a point here, or "end"`);
      else if (op.to !== "end") reach.add(op.to);
      ((op?.when as unknown[]) ?? []).forEach((w, j) =>
        checkCond(w, `${oat} when[${j}]`, opts, out),
      );
      ((op?.do as unknown[]) ?? []).forEach((e, j) =>
        checkEffect(e, `${oat} do[${j}]`, opts, out),
      );
      if (!(op?.when as unknown[] | undefined)?.length && !op?.once)
        always = true;
    });
    if (options.length && !always)
      out.push(
        `${at}: every option could be hidden, a dead end; give one with no condition`,
      );
  }
  if (typeof c.start === "string") reach.add(c.start);
  for (const id of points)
    if (!reach.has(id)) out.push(`point "${id}": nothing leads to it`);
  return out;
}

// ---- Matching what a visitor says to the options shown (NPC tier) -------

const STOP = new Set([
  "a",
  "an",
  "the",
  "i",
  "you",
  "me",
  "my",
  "to",
  "of",
  "is",
  "it",
  "do",
  "please",
  "and",
  "can",
  "could",
  "would",
  "what",
  "s",
]);
const tokens = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9' ]+/g, " ")
    .split(/\s+/)
    .map((w) => w.replace(/'s?$/, ""))
    .filter((w) => w && !STOP.has(w));

/**
 * The option a visitor's own words name, by the words they share, or null
 * if none is a clear match (D147; the Orchestrator: "say it or press it,
 * in VR, free"). No model.
 */
export function matchOption(
  said: string,
  options: readonly string[],
): number | null {
  const mine = new Set(tokens(said));
  if (!mine.size) return null;
  const scored = options.map((o, i) => {
    const theirs = tokens(o);
    const shared = theirs.filter((w) => mine.has(w)).length;
    return {
      i,
      score: theirs.length ? shared / Math.sqrt(theirs.length * mine.size) : 0,
    };
  });
  scored.sort((a, b) => b.score - a.score);
  const [best, next] = scored;
  if (!best || best.score < 0.34) return null;
  // Two options as good as each other: not clear.
  if (next && best.score - next.score < 0.1) return null;
  return best.i;
}

// ---- The runner --------------------------------------------------------

/**
 * Whether a fact at grade `have` is good enough for a condition asking for
 * `want` (claimed unless said). Nothing is granted until the kit can sign.
 */
const meets = (have: Grade | null, want: Grade = "claimed") =>
  have !== null && (want === "claimed" || have === "granted");

/** What the visitor sees at a point: the line, and the options they may answer with. */
export interface Turn {
  point: string;
  says: string;
  options: Array<{ index: number; say: string }>;
  /** A point with no options: its line said, the conversation is over. */
  ended?: boolean;
}

/** What a conversation asks of its host: the world, and the character's body and voice. */
export interface DialogueHost {
  /**
   * Told, each time a point is reached, the lines the character may say
   * next: one for each answer the visitor is shown (D197). For a voice to
   * make ahead; it changes nothing of the conversation.
   */
  expect?(lines: string[]): void;
  /** The world's id: the level its save belongs to. */
  world: string;
  /** Who the visitor is, as the world knows them. */
  visitor: string;
  store: StoryStore;
  /** A thing's declared state in the world. */
  state?(thing: string, key: string): string | undefined;
  /**
   * How sure it is that the visitor carries this item (from the Bag): the
   * grade, or null if not. None yet: the kit's Bag is not read here.
   */
  carries?(coordinate: string): Grade | null;
  /** The same for an achievement from another world. */
  achievement?(id: string, from: string): Grade | null;
  /** The character says a line (its face and beeps follow, D142). */
  say(text: string): void;
  order?(words: string): void;
  play?(scene: string): void;
  /** The story changed (a flag, the quest log): for the host to redraw. */
  changed?(story: Story): void;
  /**
   * Lines said in character once and shipped with the world (D148): said
   * in place of the authored ones, at any tier, free.
   */
  baked?: BakedLines;
  /** A mind's voice, at the Cast member and Companion tiers (D148). Left out, the NPC tier's. */
  voice?: DialogueVoice | null;
  /** How long a line waits for the voice before it is said as written, in ms (2500 unless said). */
  voiceMs?: number;
}

/** One visitor in one conversation, at the NPC tier: the author's lines, the visitor's choices. */
export class DialogueRunner {
  private story: Story;
  private shared: Record<string, boolean>;
  private point: string | null = null;
  private shown: Option[] = [];

  constructor(
    readonly conversation: Conversation,
    private readonly host: DialogueHost,
  ) {
    this.story = host.store.load(host.world, host.visitor) ?? emptyStory();
    this.shared = host.store.loadShared(host.world);
  }

  /** Where it is, or null when not talking. */
  get at(): string | null {
    return this.point;
  }
  /** How the character feels about the visitor. */
  get attitude(): number {
    return (
      this.story.attitude[this.conversation.id] ??
      this.conversation.attitude ??
      0
    );
  }
  /** The visitor's quest log, open lines first. */
  get quest(): Array<{
    id: string;
    line: string;
    done: boolean;
    from: string;
  }> {
    return Object.entries(this.story.quest)
      .map(([id, q]) => ({ id, ...q }))
      .sort((a, b) => Number(a.done) - Number(b.done));
  }
  /** A copy of the visitor's story here. */
  get saved(): Story {
    return structuredClone(this.story);
  }

  /** The world saw the visitor do something ("served:tea"). */
  note(event: string) {
    this.reload();
    if (!this.story.saw.includes(event)) {
      this.story.saw.push(event);
      this.keep();
    }
  }

  /** Opens the conversation at its start. */
  open(): Turn {
    this.reload();
    return this.go(this.conversation.start);
  }

  /** The visitor picks an option shown; null when the conversation ends. */
  choose(index: number): Turn | null {
    const op = this.shown[index];
    if (!op || this.point === null)
      return this.point === null ? null : this.view();
    if (op.once)
      this.story.chosen.push(
        `${this.conversation.id}/${this.point}/${this.indexOf(op)}`,
      );
    this.apply(op.do ?? []);
    if (op.to === "end") {
      this.point = null;
      this.shown = [];
      this.keep();
      return null;
    }
    return this.go(op.to);
  }

  /** The visitor's own words, matched to an option shown; else the unmatched line, and nothing changes. */
  answer(words: string): Turn | null {
    if (this.point === null) return null;
    const i = matchOption(
      words,
      this.shown.map((o) => o.say),
    );
    if (i === null) {
      this.host.say(this.conversation.unmatched ?? "Sorry, what was that?");
      return this.view();
    }
    return this.choose(i);
  }

  /**
   * The visitor's own words, at any tier (D148): the free matcher first;
   * where it cannot place them and there is a voice, the voice is asked
   * which shown option they meant, by its number; meaning none, a reply in
   * character that changes nothing. With no voice, as `answer`.
   */
  async answerFreely(words: string): Promise<Turn | null> {
    if (this.point === null) return null;
    this.heard = words;
    const shown = this.shown.map((o) => o.say);
    const free = matchOption(words, shown);
    if (free !== null) return this.choose(free);
    const v = this.host.voice;
    if (!v) return this.answer(words);
    const at = this.point;
    const picked = await this.timed(v.match({ said: words, options: shown }));
    // The visitor may have moved on while it thought.
    if (this.point !== at) return this.point === null ? null : this.view();
    if (picked !== null && picked >= 0 && picked < this.shown.length)
      return this.choose(picked);
    const reply = await this.timed(
      v.chat({
        said: words,
        attitude: this.attitude,
        lastLine: this.lineAt(at).text,
      }),
    );
    this.host.say(
      reply ?? this.conversation.unmatched ?? "Sorry, what was that?",
    );
    return this.point === null ? null : this.view();
  }

  /** The visitor walks off: the conversation ends where it is. */
  leave() {
    this.point = null;
    this.shown = [];
  }

  private go(point: string): Turn {
    const n = this.conversation.nodes[point];
    this.point = point;
    const key = `${this.conversation.id}/${point}`;
    if (!this.story.visited.includes(key)) this.story.visited.push(key);
    this.apply(n.do ?? []);
    const says = this.lineAt(point);
    this.speak(says.text, says.key);
    this.shown = (n.options ?? []).filter(
      (o) =>
        this.all(o.when) &&
        !(o.once && this.story.chosen.includes(`${key}/${this.indexOf(o)}`)),
    );
    this.keep();
    const ended = !(n.options ?? []).length;
    if (ended) this.point = null;
    // What it may say next is known now (D197): the line at each point an answer shown leads to. A voice can make
    // them while the visitor chooses.
    if (this.host.expect) {
      const next = [...new Set(this.shown.map((o) => o.to).filter((to) => to !== "end" && this.conversation.nodes[to]))];
      if (next.length)
        this.host.expect(
          next.map((to) => {
            const l = this.lineAt(to);
            return this.host.baked?.[l.key] ?? l.text;
          }),
        );
    }
    return {
      point,
      // What is said: the baked line where the world ships one.
      says: this.host.baked?.[says.key] ?? says.text,
      options: this.shown.map((o, index) => ({ index, say: o.say })),
      ...(ended ? { ended: true } : {}),
    };
  }

  private view(): Turn {
    return {
      point: this.point!,
      says: (() => {
        const l = this.lineAt(this.point!);
        return this.host.baked?.[l.key] ?? l.text;
      })(),
      options: this.shown.map((o, index) => ({ index, say: o.say })),
    };
  }

  /** The line said at a point: its text, and its key for a baked line. */
  private lineAt(point: string): { text: string; key: string } {
    const n = this.conversation.nodes[point];
    if (typeof n.says === "string") return { text: n.says, key: `${point}/0` };
    const i = n.says.findIndex((s) => this.all(s.when));
    const k = i >= 0 ? i : n.says.length - 1;
    return { text: n.says[k].text, key: `${point}/${k}` };
  }

  /** The visitor's last own words, for the voice to hear. */
  private heard: string | undefined;

  /** Says a line: baked if shipped; else by the voice, as written if it is slow or refuses. */
  private speak(authored: string, key: string) {
    const baked = this.host.baked?.[key];
    if (baked) return this.host.say(baked);
    const v = this.host.voice;
    if (!v) return this.host.say(authored);
    const heard = this.heard;
    this.heard = undefined;
    void this.timed(
      v.line({
        authored,
        attitude: this.attitude,
        ...(heard ? { heard } : {}),
      }),
    ).then((line) => this.host.say(line ?? authored));
  }

  /** A voice's answer, or null if it fails or takes longer than it may. */
  private timed<T>(p: Promise<T | null>): Promise<T | null> {
    return new Promise((done) => {
      const t = setTimeout(() => done(null), this.host.voiceMs ?? 2500);
      p.then(
        (v) => {
          clearTimeout(t);
          done(v);
        },
        () => {
          clearTimeout(t);
          done(null);
        },
      );
    });
  }

  private indexOf(o: Option): number {
    return (this.conversation.nodes[this.point!].options ?? []).indexOf(o);
  }

  private all(conds: Cond[] | undefined): boolean {
    return (conds ?? []).every((c) => this.holds(c));
  }

  private holds(c: Cond): boolean {
    if ("flag" in c)
      return (
        (this.story.flags[c.flag] ?? this.shared[c.flag] ?? false) ===
        (c.is ?? true)
      );
    if ("attitude" in c)
      return (
        (c.attitude.atLeast === undefined ||
          this.attitude >= c.attitude.atLeast) &&
        (c.attitude.atMost === undefined || this.attitude <= c.attitude.atMost)
      );
    if ("state" in c)
      return this.host.state?.(c.state.thing, c.state.key) === c.state.is;
    if ("saw" in c) return this.story.saw.includes(c.saw);
    if ("carries" in c)
      return meets(this.host.carries?.(c.carries) ?? null, c.grade);
    if ("achievement" in c)
      return (
        (this.conversation.takesFrom ?? []).includes(c.from) &&
        meets(this.host.achievement?.(c.achievement, c.from) ?? null, c.grade)
      );
    const v = c.visited.includes("/")
      ? c.visited
      : `${this.conversation.id}/${c.visited}`;
    return this.story.visited.includes(v);
  }

  private apply(effects: Effect[]) {
    for (const e of effects) {
      if ("set" in e) {
        if (e.shared) {
          this.shared[e.set] = e.to ?? true;
          this.host.store.saveShared(this.host.world, this.shared);
        } else this.story.flags[e.set] = e.to ?? true;
      } else if ("attitude" in e) {
        this.story.attitude[this.conversation.id] = Math.max(
          -10,
          Math.min(10, this.attitude + e.attitude),
        );
      } else if ("quest" in e) {
        this.story.quest[e.quest] = {
          line: e.line,
          done: !!e.done,
          from: this.conversation.speaker,
        };
      } else if ("order" in e) this.host.order?.(e.order);
      else if ("play" in e) this.host.play?.(e.play);
    }
  }

  /** Another character's conversation may have changed the visitor's story since: start from the save. */
  private reload() {
    if (this.point !== null) return;
    this.story =
      this.host.store.load(this.host.world, this.host.visitor) ?? this.story;
    this.shared = this.host.store.loadShared(this.host.world);
  }

  private keep() {
    this.host.store.save(this.host.world, this.host.visitor, this.story);
    this.host.changed?.(this.saved);
  }
}
