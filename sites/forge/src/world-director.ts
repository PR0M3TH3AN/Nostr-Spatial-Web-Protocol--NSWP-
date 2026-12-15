/**
 * THE WORLD'S DIRECTOR (D189). The owner: "Do we still need to work on the
 * director system so it can load and unload skills into the agents and
 * trigger world events and such", and then: "Yes, start that".
 *
 * (Not `director.ts`, which links one agent's slow mind to its fast body.
 * This one stands over a whole world.)
 *
 * A director is a list of RULES, written as data: WHEN something happens
 * in the world, IF some things are so, DO these. What it can do:
 *
 * - `teach` and `forget`: put a skill into agents, or take it out, while
 *   they live. Skills are already one shape for every agent (D133) and an
 *   agent's learned set is read at each decision, so the change is felt at
 *   its next one. Whom: one agent by id, all with a tag, all, or `"who"`:
 *   the one the event is about.
 * - `play`: have agents play a scripted scene (D141).
 * - `raise`: make another event happen, now or after some seconds: a rule
 *   can set off others, and a timer is only an event raised later.
 * - `call`: something the world itself does, by a name the world gave it:
 *   send in a wave, open a door, drop a pack. The director says when; the
 *   world keeps how.
 * - `count`, `flag`: its own small memory, for the IFs.
 * - `tell`: a line for the world to show whoever is there.
 *
 * It knows nothing of any game. A game gives it its events as they happen
 * (`happen`), its agents (`Directed`: anything whose skills can be changed)
 * and its calls. The same rules file could run a fight, a tutorial or a
 * story. And everything it did is kept, with the rule and the event that
 * made it (`log`): a director no one can question is no use to its maker.
 *
 * LOCAL SKETCH: no kind, tag or field name is proposed.
 */

export type DirectorValue = string | number | boolean;

/** Something that happened in the world: its name, whom it is about if anyone, and a number if it has one (which wave, how much health). */
export interface WorldEvent {
  name: string;
  who?: string;
  value?: number;
}

/** An agent a director can reach: any body whose skills can be changed. */
export interface Directed {
  readonly id: string;
  /** What it is, in the world's own words: "hostile", "bartender", "squad-1". */
  readonly tags: readonly string[];
  /** Every skill it could be taught, by id. */
  readonly can: readonly string[];
  knows(skill: string): boolean;
  /** False if it cannot be (not a skill of its kind). */
  teach(skill: string): boolean;
  /**
   * False if it cannot be (innate, or not a skill of its kind). `say` is
   * the line it gives when asked for what it will no longer do (D254),
   * already checked as world text.
   */
  forget(skill: string, say?: string): boolean;
  /** Plays a scripted scene by its id; false if it has none by that name or cannot now. */
  play?(scene: string): boolean;
}

/** Whom an act is for: everyone, one by id, all with a tag, or the one the event is about. */
export type Whom = "all" | "who" | { id: string } | { tag: string };

export type Cond =
  /** A count the director keeps: at least, at most. */
  | { count: string; atLeast?: number; atMost?: number }
  /** A flag the director keeps: up (or, with `is: false`, down). */
  | { flag: string; is?: boolean }
  /** The event's own number. */
  | { value: { atLeast?: number; atMost?: number; is?: number } }
  /** How many agents there are of a kind. */
  | { agents: Whom; atLeast?: number; atMost?: number };

export type Act =
  | { teach: string | readonly string[]; to: Whom }
  /** `say`: what they answer when asked for it meanwhile (D254): plain text, one short line. */
  | { forget: string | readonly string[]; from: Whom; say?: string }
  | { play: string; by: Whom }
  | { raise: string; after?: number; value?: number }
  | { call: string; with?: Readonly<Record<string, DirectorValue>> }
  | { count: string; add?: number; set?: number }
  | { flag: string; set: boolean }
  | { tell: string };

export interface Rule {
  id: string;
  /** The event that sets it off. */
  when: string;
  /** All must be so. */
  if?: readonly Cond[];
  /** It runs no more than once. */
  once?: boolean;
  /** Seconds before it may run again. */
  rest?: number;
  do: readonly Act[];
  /** Why it is there, for whoever reads the log. */
  why?: string;
}

export interface DirectorDecl {
  id: string;
  /** Done once, as it begins. */
  start?: readonly Act[];
  rules: readonly Rule[];
}

/** What a director's maker may name: left out, that kind of name is not checked. */
export interface DirectorKnown {
  skills?: readonly string[];
  scenes?: readonly string[];
  calls?: readonly string[];
  /** The events the world raises by itself; those the rules raise are added. */
  events?: readonly string[];
  tags?: readonly string[];
}

/** The most rules, acts in a rule, and seconds a raise may wait: a file from a stranger is held to these. */
export const DIRECTOR_MOST = { rules: 200, acts: 20, after: 3600, chain: 40 } as const;

/**
 * The longest line a rule may give an agent to say, in characters (D254):
 * one line, as a caption shows it.
 */
export const SAY_MOST = 120;

/**
 * What is wrong with a line of world text an agent is to say, if anything
 * (D254). It is treated as captions and chat are: plain text, one line, at
 * most SAY_MOST characters, no markup and no links. Anything else is
 * refused, not cleaned: its maker is told.
 */
export function checkSpoken(text: unknown): string[] {
  if (typeof text !== "string" || !text.trim()) return ["a line of plain text"];
  const out: string[] = [];
  if (text.length > SAY_MOST) out.push(`at most ${SAY_MOST} characters (it has ${text.length})`);
  // Control characters, new lines and the marks that turn text round.
  if (/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/.test(text)) out.push("one line, with no control characters");
  // Markup of any kind: tags, markdown, code, a cue in brackets.
  if (/[<>[\]{}`*#|\\]/.test(text) || /(^|\s)_|_(\s|$)/.test(text)) out.push("plain words: no markup, brackets or code");
  // Links: an address, a scheme, a domain, a handle.
  if (/[a-z][a-z0-9+.-]*:\/\/|\bwww\.|\b(mailto|data|javascript):|@|\b[a-z0-9-]+\.[a-z]{2,}\b/i.test(text)) out.push("no links or addresses");
  return out;
}

const list = (x: string | readonly string[]) => (typeof x === "string" ? [x] : [...x]);
const whomSays = (w: Whom) => (w === "all" ? "everyone" : w === "who" ? "the one it is about" : "id" in w ? `"${w.id}"` : `all "${w.tag}"`);

/** What is wrong with a director's rules, in plain words; empty if nothing. */
export function checkDirector(d: DirectorDecl, known: DirectorKnown = {}): string[] {
  const out: string[] = [];
  if (!d || typeof d !== "object" || !Array.isArray(d.rules)) return ["a director is an id and a list of rules"];
  if (d.rules.length > DIRECTOR_MOST.rules) out.push(`${d.rules.length} rules: no more than ${DIRECTOR_MOST.rules}`);
  const raised = new Set<string>();
  const each = (acts: readonly Act[], f: (a: Act) => void) => acts.forEach(f);
  for (const r of d.rules) each(r.do ?? [], (a) => "raise" in a && raised.add(a.raise));
  each(d.start ?? [], (a) => "raise" in a && raised.add(a.raise));
  const seen = new Set<string>();
  const whom = (w: Whom, where: string) => {
    if (w === "all" || w === "who") return;
    if (!w || typeof w !== "object" || !("id" in w || "tag" in w)) out.push(`${where}: whom it is for must be "all", "who", an id or a tag`);
    else if ("tag" in w && known.tags && !known.tags.includes(w.tag)) out.push(`${where}: no agent here is "${w.tag}" (there are: ${known.tags.join(", ")})`);
  };
  const acts = (list_: readonly Act[] | undefined, where: string) => {
    if (!Array.isArray(list_) || !list_.length) return void out.push(`${where}: does nothing`);
    if (list_.length > DIRECTOR_MOST.acts) out.push(`${where}: ${list_.length} acts, no more than ${DIRECTOR_MOST.acts}`);
    for (const a of list_) {
      if ("teach" in a || "forget" in a) {
        const ids = list("teach" in a ? a.teach : a.forget);
        whom("teach" in a ? a.to : a.from, where);
        for (const id of ids)
          if (known.skills && !known.skills.includes(id)) out.push(`${where}: there is no skill "${id}"`);
        if (!ids.length) out.push(`${where}: names no skill`);
        if ("teach" in a && "say" in a) out.push(`${where}: "say" goes with forget, not teach`);
        if ("forget" in a && a.say !== undefined)
          for (const why of checkSpoken(a.say)) out.push(`${where}: say: ${why}`);
      } else if ("play" in a) {
        whom(a.by, where);
        if (known.scenes && !known.scenes.includes(a.play)) out.push(`${where}: there is no scene "${a.play}"`);
      } else if ("raise" in a) {
        if (a.after !== undefined && !(a.after >= 0 && a.after <= DIRECTOR_MOST.after))
          out.push(`${where}: "${a.raise}" after ${a.after} s: between 0 and ${DIRECTOR_MOST.after}`);
        if (!d.rules.some((r) => r.when === a.raise)) out.push(`${where}: raises "${a.raise}", which no rule waits for`);
      } else if ("call" in a) {
        if (known.calls && !known.calls.includes(a.call)) out.push(`${where}: the world has nothing called "${a.call}" (it has: ${known.calls.join(", ") || "nothing"})`);
      } else if ("count" in a) {
        if ((a.add === undefined) === (a.set === undefined)) out.push(`${where}: a count is added to or set, one of the two`);
      } else if (!("flag" in a) && !("tell" in a)) out.push(`${where}: an act it does not know: ${JSON.stringify(a).slice(0, 60)}`);
    }
  };
  if (d.start) acts(d.start, "at the start");
  for (const r of d.rules) {
    const where = `rule "${r.id}"`;
    if (!r.id) out.push("a rule has no id");
    else if (seen.has(r.id)) out.push(`two rules are called "${r.id}"`);
    seen.add(r.id);
    if (!r.when) out.push(`${where}: no event sets it off`);
    else if (known.events && !known.events.includes(r.when) && !raised.has(r.when))
      out.push(`${where}: waits for "${r.when}", which nothing here raises (the world raises: ${known.events.join(", ")})`);
    if (r.rest !== undefined && !(r.rest >= 0)) out.push(`${where}: its rest is a number of seconds`);
    acts(r.do, where);
    for (const c of r.if ?? [])
      if ("agents" in c) whom(c.agents, where);
      else if (!("count" in c || "flag" in c || "value" in c)) out.push(`${where}: a condition it does not know: ${JSON.stringify(c).slice(0, 60)}`);
  }
  return out;
}

/** One thing a director did: when, by which rule, on what event, and what, in words. */
export interface Directing {
  at: number;
  rule: string;
  event: string;
  did: string[];
}

export class WorldDirector {
  readonly counts: Record<string, number> = {};
  readonly flags: Record<string, boolean> = {};
  /** What it has done, the newest last; the oldest let go past two hundred. */
  readonly log: Directing[] = [];
  /** Off: it hears and does nothing (what waits, goes on waiting). */
  on = true;
  private time = 0;
  private readonly ran = new Map<string, number>();
  private waiting: Array<{ at: number; event: WorldEvent }> = [];
  private depth = 0;

  constructor(
    readonly decl: DirectorDecl,
    private readonly o: {
      /** The agents there are now. */
      agents: () => readonly Directed[];
      /** What the world itself can do, by name. */
      calls?: Readonly<Record<string, (args: Readonly<Record<string, DirectorValue>>, event: WorldEvent) => void>>;
      tell?: (line: string) => void;
    },
  ) {}

  /** Its start, once: before anything has happened. */
  begin(): void {
    if (this.decl.start?.length) this.run("start", { name: "start" }, this.decl.start);
  }

  /** The world says something happened. */
  happen(event: WorldEvent | string): void {
    if (!this.on) return;
    const e = typeof event === "string" ? { name: event } : event;
    // A rule that raises what raises it would never end: a chain is followed only so far.
    if (this.depth >= DIRECTOR_MOST.chain) return;
    this.depth++;
    try {
      for (const r of this.decl.rules) {
        if (r.when !== e.name) continue;
        const last = this.ran.get(r.id);
        if (last !== undefined && (r.once || (r.rest !== undefined && this.time - last < r.rest))) continue;
        if (!(r.if ?? []).every((c) => this.holds(c, e))) continue;
        this.ran.set(r.id, this.time);
        this.run(r.id, e, r.do);
      }
    } finally {
      this.depth--;
    }
  }

  /** `dt` seconds on: what was raised for later happens when its time comes. */
  step(dt: number): void {
    this.time += dt;
    if (!this.on || !this.waiting.length) return;
    const due = this.waiting.filter((w) => w.at <= this.time);
    if (!due.length) return;
    this.waiting = this.waiting.filter((w) => w.at > this.time);
    for (const w of due) this.happen(w.event);
  }

  /** Whom an act reaches now. */
  reach(whom: Whom, event: WorldEvent = { name: "" }): Directed[] {
    const all = this.o.agents();
    if (whom === "all") return [...all];
    if (whom === "who") return all.filter((a) => a.id === event.who);
    if ("id" in whom) return all.filter((a) => a.id === whom.id);
    return all.filter((a) => a.tags.includes(whom.tag));
  }

  private holds(c: Cond, e: WorldEvent): boolean {
    const within = (n: number, lim: { atLeast?: number; atMost?: number }) =>
      (lim.atLeast === undefined || n >= lim.atLeast) && (lim.atMost === undefined || n <= lim.atMost);
    if ("count" in c) return within(this.counts[c.count] ?? 0, c);
    if ("flag" in c) return (this.flags[c.flag] ?? false) === (c.is ?? true);
    if ("agents" in c) return within(this.reach(c.agents, e).length, c);
    const v = e.value;
    if (v === undefined) return false;
    return within(v, c.value) && (c.value.is === undefined || v === c.value.is);
  }

  private run(rule: string, e: WorldEvent, acts: readonly Act[]): void {
    const did: string[] = [];
    for (const a of acts) {
      if ("teach" in a || "forget" in a) {
        const teach = "teach" in a;
        const who = this.reach(teach ? a.to : a.from, e);
        const ids = list(teach ? a.teach : a.forget);
        let changed = 0;
        // A line that did not pass the checker is never said, checked or not (D254).
        const said = !teach && a.say !== undefined && !checkSpoken(a.say).length ? a.say : undefined;
        for (const agent of who)
          for (const id of ids) {
            // Already so: nothing is done, and nothing is said to have been.
            if (agent.knows(id) === teach) continue;
            if (teach ? agent.teach(id) : agent.forget(id, said)) changed++;
          }
        did.push(`${teach ? "taught" : "took"} ${ids.join(", ")} ${teach ? "to" : "from"} ${whomSays(teach ? a.to : a.from)}: ${who.length} there, ${changed} changed`);
      } else if ("play" in a) {
        const who = this.reach(a.by, e);
        const began = who.filter((agent) => agent.play?.(a.play)).length;
        did.push(`had ${whomSays(a.by)} play "${a.play}": ${began} of ${who.length} began`);
      } else if ("raise" in a) {
        const event: WorldEvent = { name: a.raise, ...(e.who ? { who: e.who } : {}), ...(a.value !== undefined ? { value: a.value } : e.value !== undefined ? { value: e.value } : {}) };
        if (a.after) {
          this.waiting.push({ at: this.time + a.after, event });
          did.push(`will raise "${a.raise}" in ${a.after} s`);
        } else {
          did.push(`raised "${a.raise}"`);
          this.happen(event);
        }
      } else if ("call" in a) {
        const f = this.o.calls?.[a.call];
        if (f) f(a.with ?? {}, e);
        did.push(f ? `called "${a.call}"` : `could not call "${a.call}": the world has nothing by that name`);
      } else if ("count" in a) {
        this.counts[a.count] = a.set !== undefined ? a.set : (this.counts[a.count] ?? 0) + (a.add ?? 1);
        did.push(`"${a.count}" is ${this.counts[a.count]}`);
      } else if ("flag" in a) {
        this.flags[a.flag] = a.set;
        did.push(`"${a.flag}" is ${a.set ? "up" : "down"}`);
      } else if ("tell" in a) {
        this.o.tell?.(a.tell);
        did.push(`told: ${a.tell}`);
      }
    }
    this.log.push({ at: +this.time.toFixed(2), rule, event: e.name, did });
    if (this.log.length > 200) this.log.splice(0, this.log.length - 200);
  }
}
