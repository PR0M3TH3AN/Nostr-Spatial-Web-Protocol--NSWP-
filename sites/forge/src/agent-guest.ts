/**
 * An agent that builds in the open world with the person: let in by one press on their comment, seen as a figure, heard and
 * answered in the world, stopped, taken back and sent away from the wrist. Here is what the person sees and presses; the line
 * to the agent's program is seat.ts, the figure and how its work goes up builder.ts, the press that waits comment-straight.ts.
 *
 * Two rules the tests hold: an invitation is only ever made by `invite`, for a press on "Let … build here", and before it goes
 * out this version stands on the device, beside the world itself.
 */
import type { UiAction } from "nswp-sdk/ui";
import type { CommentBuild } from "@nswp/core";
import { COMMENT_TOOL } from "../../../packages/sdk/src/comment-tool.js";
import { AWAY_S, Seat, type KeptSeat, type SeatPage, type Spot } from "./seat.js";
import type { RoadOptions } from "./seat-road.js";
import type { Answer, Memory } from "./workshop.js";

/** Off until the sign-in address and the agents' program take an invitation along with a comment. */
export const guests = { open: false };

const KEY = "agent-seat";
/** Its words stand beside it for so long (ms). */
const SPOKEN_MS = 15_000;
/** While it is at work, the person is asked so long before the hour is over (s): its program ends with the hour. */
const ASK_S = 180;
/** No picture for so long: the headset was off, or the page was behind another. */
const GAP_MS = 3000;
/** The panels look so often (ms) whether time alone has changed what they say. */
const TOLD_MS = 500;
/** After so long it is said that nobody has come yet, and after so long nobody comes any more (s). */
const SLOW_S = 60;
export const COMES_S = 1800;
/** At work, but nothing was heard from it for so long (s). */
const THINKS_S = 60, QUIET_S = 180;
/** The memory is written once the world has stood still for so long. */
const STILL_MS = 1500;

/** The builder, as it is used here (builder.ts). */
export interface Here {
  readonly tag: string;
  readonly workshop: { memory(): Memory; jobsOf(tag: string): string[]; partly(tag: string): boolean; readonly changes: number };
  run(command: string, input?: object): Promise<Answer>;
  /** What the person themself asks for: also where they stand, and with what they hold. */
  firmly<T>(work: () => Promise<T>): Promise<T>;
  /** Stop: what doesn't stand yet is dropped, and nothing goes up until it is let go. */
  hold(on: boolean): void;
  /** Words on its card, and where it goes to say them. */
  speak(words: string, at?: Spot): void;
  gone(): void;
}
export interface GuestPage {
  store: Pick<Storage, "getItem" | "setItem" | "removeItem">;
  prefix(): string;
  root(): string;
  /** `name`: as a sentence can say it. */
  world(): { name: string; id: string | null };
  /** Why nobody can build here now. */
  busy(): string | undefined;
  headset(): boolean;
  /** This version beside the world itself on this device, before this agent comes. Throws where there is no room. */
  keepAside(agent: string): Promise<void>;
  /**
   * That drawing into the world again, as one step of Undo. What stands now is a version of the world first; "unkept": there
   * was no room for it, so nothing went back. False: it couldn't.
   */
  goBack(): Promise<boolean | "unkept" | "busy">;
  /** The world as it stands now as its newest version, as Save does it. */
  keepAfter(): Promise<void>;
  /** Whether somebody is signed in, and where this very drawing is kept as a version. */
  saves(): { account: boolean; kept: "account" | "going" | "device" | "none" };
  save(): void;
  signIn(): void;
  /** How many steps of Undo there are, and one step back. */
  steps(): number;
  undo(): Promise<void>;
  come(name: string, from?: { tag: string; memory: Memory }): Here;
  /** The press that still waited for the comment to arrive counts no more. */
  forget(): void;
  /** They begin a new comment. */
  ask(): void;
  say(words: string): void;
  refresh(): void;
  /** It has heard this comment: it isn't offered again, also after a reload. */
  heard?(comment: string, name: string): void;
}
interface Stands { seat: KeptSeat; id: string | null; root: string; work?: { tag: string; memory: Memory } }

const DAY_NAME = /^(\w{3})\w*day (\w+(?: \d+)?, \d+ \w{3})\w*$/;
/** So many characters at most, and no half word. "Friday afternoon, 25 December" keeps its date as long as it can, since "Friday afternoon" may be another world: "Fri afternoon, 25 Dec". */
const short = (s: string, most: number) => {
  let all = Array.from(s.trim());
  if (all.length > most) all = Array.from(all.join("").replace(DAY_NAME, "$1 $2"));
  if (all.length <= most) return all.join("");
  const cut = all.slice(0, most).join(""), comma = cut.lastIndexOf(","), space = all[most] === " " ? cut.length : cut.lastIndexOf(" ");
  return (comma > 4 ? cut.slice(0, comma) : space > 4 ? cut.slice(0, space) : cut).trim();
};
/** At this time, as they write it themselves, like every other time in the Forge. */
const clock = (s: number) => new Date(s * 1000).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }).replace(/\s/g, " ");
/** What they say yes to. It never names the world: one called "Saturday morning" would make a time of it. */
export const YES = (name: string) => `In this world only, for one hour. It can also change or remove what's there. This world is kept as it is now, so you can go back. ${name} can't publish. Your world is saved when it's done.`;
export const NO_ROOM = (name: string) => `There's no room on this device to keep this version first, so ${name} isn't let in.`;
export const CANT_BUILD = "This chat can't build yet. Start a new one on your computer.";
export const NOT_COME = (name: string) => `${name} didn't come. Send it again?`;
/** A list of worlds takes 36 characters. `at`: where there is one of that name already. */
export const asideName = (world: string, name: string, at?: Date) => {
  const rest = " before " + short(name, 10) + (at ? ", " + clock(at.getTime() / 1000) : "");
  return short(world, 36 - rest.length) + rest;
};

export class AgentGuest {
  private seat?: Seat;
  private here?: Here;
  /** Who was asked, until they say their own name. */
  private asked = "";
  /** The press has been made, and their comment is still on its way. */
  private wish = false;
  private keeping = false;
  private kept?: KeptSeat;
  private work?: Stands["work"];
  private workRoot = "";
  /** What was last said here that isn't a state: why nobody came in, how it ended. */
  private note = "";
  private words = "";
  private spoken = 0;
  /** How much it had built when it asked something. The question stands until they answer, it says something else, or it builds on. */
  private question?: number;
  private readonly told = new Map<string, { id: string; heard: boolean }>();
  private seen = 0;
  private still = { place: "", since: 0 };
  private looked = "";
  /** What the panels were last told. Some of it changes only because time goes by: thinking, gone quiet, the end of the hour. */
  private shown = { state: "", at: 0 };
  /** One that stood on the device when this page opened. */
  private left?: Stands;
  private undoing = false;
  /** Its work was taken back: what stands since, and how many steps that took. */
  private gone?: { root: string; steps: number; words: string };
  /** Not all of it could be taken back: whether they want the version from before. */
  private back = false;
  /** They were asked whether it may go on after the hour, and said no. */
  private enough = false;
  /** It built here before this page was opened, and the world has changed since: no single piece can be told apart any more. */
  private lost = false;
  /** The version at the end was tried to be kept. */
  private tried = false;
  constructor(private readonly page: GuestPage, private readonly road: Partial<Pick<RoadOptions, "url" | "socket" | "now">> = {}) {}
  private get now() { return this.road.now?.() ?? Math.floor(Date.now() / 1000); }

  /** The switch, for a trial. */
  readonly allowed = guests;
  /** What the press on "Let … build here" says yes to. On a wrist only its first sentence stands in the button, the others below it. */
  yes(name: string) {
    const all = YES(name), end = all.indexOf("one hour. ") + 9;
    return this.page.headset() ? [all.slice(0, end), all.slice(end + 1)] : [all];
  }
  get cant() { return [CANT_BUILD]; }
  get onItsWay() { return `${this.name} is on its way. You can walk on.`; }
  get name() { return this.seat?.name || this.left?.seat.name || this.asked || "The agent"; }
  /**
   * What the invitation called this world. While the seat stands every comment calls it so, whatever it is called by now: the
   * agent's computer knows by that name that a comment belongs to the world its chat builds in.
   */
  get worldSaid() { return this.seat && this.seat.state !== "over" ? this.seat.world : undefined; }
  /** Somebody is in, on the way, or being let in. */
  get taken() { return this.wish || this.keeping || (!!this.seat && this.seat.state !== "over"); }
  /** What the person says at a spot goes straight to it. Once its turn is over, a comment starts the next one as ever. */
  get hears() { return !!this.seat && (this.seat.state === "open" || this.seat.state === "paused") && (!this.seat.asleep || (this.emptied && this.seat.wakes)); }
  /** All it built has been taken back, and it has built nothing since. Whoever wants more says what: it never goes on with the same by itself. */
  private get emptied() { return this.took !== undefined && this.here?.workshop.changes === this.took.changes; }
  private took?: { changes: number; steps: number };
  /** Stopped, and then its turn ended for another reason, such as its allowance: a comment to it doesn't begin it again, "Go on" says why. */
  private get stuck() { return this.halted && this.seat!.asleep && !this.seat!.wakes; }
  /** The next words to it let it go on, too. */
  get restarts() { return this.halted && this.emptied && !this.stuck; }
  /** It is at work: the wrist opens on Stop. */
  get building() { return this.seat?.state === "open" && !this.seat.asleep && !this.left; }
  /** The person has stopped it, and it is still here. */
  get halted() { return this.seat?.state === "paused"; }
  /** What it is they can do something about, for the wrist: it opens on that. */
  get standing(): "" | "left" | "back" | "asks" | "building" | "halted" | "done" {
    return this.left ? "left" : this.back ? "back" : this.building ? (this.waits ? "asks" : "building") : this.halted ? "halted" : this.done ? "done" : "";
  }
  /** One line for every panel, while it builds, has been stopped, or waits for them since the page was closed. After its turn it stands there until they have looked. */
  /** Its name where there is little room. The sentences have it in full. */
  get brief() { const cut = short(this.name, 18); return cut.length < this.name.trim().length ? cut + "…" : this.name; }
  get atWork() { const name = this.brief; return this.left ? `Let ${name} go on?` : this.halted ? `${name} has stopped` : this.done && !this.noticed ? `${name} ${this.seat!.how === "finished" ? (this.wordless ? "waits for you" : "is done") : "had to stop"}` : !this.building ? "" : this.ending ? `${name}'s hour is almost over` : this.waits ? `${name} asks you something`
    : this.silent >= QUIET_S ? `${name} has gone quiet` : `${name} is building`; }
  private noticed = false;
  /** They have pressed the line, and stand before the choice. */
  look() { if (this.done && !this.noticed) { this.noticed = true; this.page.refresh(); } }
  /** So long (s) nothing was heard of it: its computer may be off. While one of its commands is carried out it is waiting for this page. */
  private get silent() { return !this.seat || this.seat.working ? 0 : this.now - this.seat.heard; }
  /** Stop, wherever it is pressed. */
  pause() { if (this.building) { this.turn(); this.here?.hold(true); this.seat!.pause(); } }
  /**
   * The rows have just become others. For a moment a press counts for none of them: whoever is frightened presses Stop twice,
   * and the second press would find another row under the same hand. Stop itself always counts.
   */
  private turn() { this.turned = performance.now(); }
  private turned = -Infinity;
  private get soon() { return performance.now() - this.turned < COMMENT_TOOL.still; }
  /** Whether "Let … build here" can be offered at all. */
  get welcome() { return guests.open && !this.taken && !this.left && !this.page.busy(); }

  // ---- Letting in. Only ever for the press on its own row.
  /** The press, at once: this version is kept, and somebody is awaited. `comment`: the one they are let in for. */
  awaits(name: string, comment: string) {
    if (!this.welcome) return false;
    this.end("closed");
    this.asked = name;
    this.comment = comment;
    this.wish = true;
    this.note = "";
    this.since = this.now;
    this.first = this.aside(name);
    return true;
  }
  private first?: Promise<boolean>;
  /** Keeps this version. False: there is no room, nobody is let in, and it has said so. */
  private async aside(name: string): Promise<boolean> {
    this.keeping = true;
    this.page.refresh();
    const ok = await this.page.keepAside(name).then(() => true, () => false);
    this.keeping = false;
    if (!ok && this.wish) { this.page.forget(); this.noMore(NO_ROOM(name)); }
    this.page.refresh();
    return ok;
  }
  /** The remembered press ends: nobody comes for it any more. */
  noMore(words = "") {
    if (!this.wish && this.seat?.state !== "waiting") return;
    this.end("closed");
    this.note = words;
    if (words) this.page.say(words);
    this.page.refresh();
  }
  /**
   * The invitation, once the agent has the comment. This version is kept anew where it changed meanwhile. Nothing: nobody is
   * let in, and it has said why; "busy": the person is in the middle of something, so a little later.
   */
  async invite(name: string, place: Spot): Promise<CommentBuild | "busy" | undefined> {
    if (!this.wish || !guests.open || !await this.first || !this.wish) return;
    if (this.page.busy()) return "busy";
    const { id } = this.page.world(), root = this.page.root();
    if (!await this.aside(name) || !this.wish) return;
    // A change while it was kept: what stands aside isn't what stands here.
    if (this.page.root() !== root) return "busy";
    const world = this.page.world();
    // Saved for the first time just now, it has got its place in the list.
    if (id && world.id !== id) return void this.noMore();
    this.wish = false;
    this.seat = new Seat(this.linked(), { world: world.name, place, root }, this.road);
    this.page.refresh();
    return this.seat.invitation;
  }
  private since = 0;
  /** Which comment brought the one who is awaited, and what its computer said of the leave to build. */
  comment = "";
  leave(comment: string, step: string, build: boolean) {
    if (comment !== this.comment || this.seat?.state !== "waiting" || build) return;
    this.noMore(step === "given" ? CANT_BUILD : `Your computer didn't answer, so ${this.name} isn't let in.`);
  }

  private linked(): SeatPage {
    return {
      run: (command, input) => this.here?.run(command, input) ?? Promise.resolve({ ok: false, busy: true, error: "The person isn't there yet. Send it again later." }),
      said: (text, at) => {
        this.words = text;
        this.spoken = performance.now();
        this.spokeAt = this.here?.workshop.changes ?? 0;
        this.question = /[?？]["”’)\]]*(\s|$)/.test(text) ? this.here?.workshop.changes ?? 0 : undefined;
        this.here?.speak(text, at);
        this.page.refresh();
      },
      heard: (id) => { for (const [of, t] of this.told) if (t.id === id && !t.heard) { t.heard = true; this.page.heard?.(of, this.name); this.page.say(`${this.name} has heard it.`); } this.page.refresh(); },
      changed: () => this.changed(),
      keep: (seat) => { this.kept = seat; this.write(); },
    };
  }
  private before?: Seat["state"];
  private slept = false;
  private changed() {
    const { seat } = this;
    // The seat's own beginning: it isn't in place yet.
    if (!seat) return;
    if (seat.state === "open" && !this.here) this.here = this.page.come(seat.name, this.work);
    if (seat.state !== this.before || seat.asleep !== this.slept) {
      const was = this.before;
      this.turn();
      this.noticed = false;
      this.before = seat.state;
      this.slept = seat.asleep;
      if (seat.state === "open" && was !== "paused" && !seat.asleep) this.page.say(`${seat.name} is here.`);
      if (seat.state === "open" && !seat.asleep) this.tried = false;
      if (seat.state === "over") this.over();
      else if (seat.state === "open" && seat.asleep) {
        if (seat.how === "finished") this.finished();
        this.keepIt(true);
      }
    }
    this.page.refresh();
  }
  /** Its changes when it last spoke: -1 since the person's last words. */
  private spokeAt = -1;
  /** It has ended its turn without a word about what it built last. */
  private get wordless() { return !!this.here && this.here.workshop.changes > this.spokeAt; }
  /** The comments whose wish was built, and the ones it only heard. */
  private readonly ended = new Map<string, boolean>();
  /** What it was asked for since it came, in turn, each with its changes at that time. */
  private wishes: [comment: string, at: number][] = [];
  /** Another comment is its next wish: told to it here, or sent to its chat after its turn. */
  wished(comment: string) {
    if (!this.here) return;
    this.wishes.push([comment, this.here.workshop.changes]);
    this.spokeAt = -1;
  }
  private finished() {
    const now = this.here?.workshop.changes ?? 0, all = ([...(this.comment ? [[this.comment, 0]] : []), ...this.wishes] as typeof this.wishes).filter(([of]) => this.told.get(of)?.heard !== false);
    all.forEach(([of, at], i) => { if (!this.ended.get(of)) this.ended.set(of, (all[i + 1]?.[1] ?? now) > at); });
    // What it said before it began isn't the last word on what stands now.
    if (this.wordless && !this.waits) this.quiet();
  }
  /** The version at the end, by the same yes. Its words come once it is known where that is. */
  private keepIt(tell: boolean) {
    if (this.tried || !this.did) {
      const first = !this.tried;
      this.tried = true;
      if (tell && first && this.seat!.how !== "finished") this.page.say(this.state());
      return;
    }
    this.went = true;
    void this.page.keepAfter().catch(() => {}).then(() => { this.tried = true; if (tell && this.seat?.asleep) this.page.say(this.state()); this.page.refresh(); });
  }
  /** What it built has gone to the account by itself, or was on its way there. */
  private went = false;
  /**
   * Taken back, or brought back: the account goes along if what was built had gone there by itself, or their other devices
   * would still open that. A world that was only on this device stays there until its owner saves it.
   */
  private keepThis() {
    this.settled = false;
    if (!this.went) return;
    const { gone } = this;
    void this.page.keepAfter().catch(() => {}).then(() => { if (this.gone !== gone) return; this.settled = true; this.page.refresh(); });
  }
  /** That try is over: from here on it may be said that it didn't get there. */
  private settled = false;
  /** What was taken back isn't where their other devices look, and it doesn't go there by itself. */
  private get lacks(): "" | "account" | "room" {
    if (!this.gone || this.undoing || this.building || !this.settled) return "";
    const { account, kept } = this.page.saves();
    return kept === "none" ? "room" : account && kept === "device" ? "account" : "";
  }
  private get lacksWords() {
    const { lacks } = this;
    return lacks === "account" ? " So far only here. Save it, so your other devices have it too." : lacks ? " That isn't kept yet. Save it before you close this page." : "";
  }
  private goAhead() { this.enough = false; this.here?.hold(false); this.seat!.resume(); }
  private over() {
    const why = this.seat!.ending;
    this.note = why === "closed" ? "" : `${this.name} has left.${this.did || this.work ? " What it built stays." : ""}`;
    if (this.note) this.page.say(this.note);
    this.tried = false;
    if (why !== "closed") this.keepIt(false);
    // Its work can still be taken back, as long as this page is open.
    this.here?.gone();
  }
  private end(why: "sent-away" | "closed") {
    this.wish = this.back = this.enough = this.tried = this.lost = this.went = false;
    this.seat?.end(why);
    this.seat = this.here = this.work = this.kept = this.gone = this.took = undefined;
    this.before = undefined;
    this.slept = false;
    this.words = "";
    this.question = undefined;
    this.told.clear();
    this.ended.clear();
    this.wishes = [];
    this.spokeAt = -1;
  }

  // ---- What stands on the device while somebody is in.
  private write() {
    const key = this.page.prefix() + KEY;
    try {
      if (!this.kept) return this.page.store.removeItem(key);
      this.page.store.setItem(key, JSON.stringify({ seat: this.kept, id: this.page.world().id, root: this.workRoot || this.kept.root, ...(this.work ? { work: this.work } : {}) } satisfies Stands));
    } catch { /* Without it only a page that is opened again can't go on. */ }
  }
  /** Who built what, for the page that may come after this one. */
  remember() {
    if (!this.here || !this.kept || this.seat?.state === "over") return;
    const root = this.page.root();
    if (root === this.workRoot) return;
    this.work = { tag: this.here.tag, memory: this.here.workshop.memory() };
    this.workRoot = root;
    this.write();
  }
  private stands(): Stands | undefined {
    try {
      const s: Stands | null = JSON.parse(this.page.store.getItem(this.page.prefix() + KEY) ?? "null");
      return s?.seat ? s : undefined;
    } catch { return undefined; /* Damaged: it goes. */ }
  }
  /** Whether an agent was building in this world when its page closed. */
  waitsIn(root: string, world: string) { const s = guests.open ? this.stands() : undefined; return !!s && (s.root === root || s.id === world); }
  /** Once a world stands: one who was here when the page closed is offered again, by a press. */
  opened() {
    if (this.taken || this.left) return;
    const s = this.stands();
    if (!s) return;
    const { seat } = s, there = guests.open && seat.v === 1 && /^[0-9a-f]{64}$/.test(seat.secret) && !!seat.helper && this.now < seat.until && this.now - seat.seen <= AWAY_S;
    const { id } = this.page.world(), here = s.root === this.page.root() || (!!id && s.id === id);
    if (there && here) this.left = s;
    // Another world is open: it waits for its own until its time is over.
    else if (!there) {
      if (here && seat.helper) this.note = `${seat.name ?? "The agent"} has left. What it built stays.`;
      try { this.page.store.removeItem(this.page.prefix() + KEY); } catch { /* It is over by its own time. */ }
    }
    this.page.refresh();
  }
  private goOn() {
    const s = this.left;
    this.left = undefined;
    if (!s) return;
    this.work = s.root === this.page.root() ? s.work : undefined;
    this.workRoot = this.work ? s.root : "";
    this.lost = !!s.work && !this.work;
    this.before = undefined;
    this.seat = new Seat(this.linked(), s.seat, this.road);
    this.changed();
  }
  /** Another world is about to be opened here, or somebody else signs in. */
  leaving() {
    this.remember();
    // Also one whose invitation is made and is tried again: it ends with this world.
    this.page.forget();
    if (this.taken || this.here) this.end("closed");
    this.left = undefined;
    this.note = "";
  }

  // ---- Talking to it.
  tell(comment: string, text: string, at?: Spot) {
    if (!this.hears || this.told.has(comment)) return;
    this.told.set(comment, { id: this.seat!.words(text, at), heard: false });
    this.wished(comment);
    // Taken back after Stop: these words are what it goes on with, and nobody has to press a second time. They go first, so it doesn't begin with the old wish.
    if (this.restarts) this.goAhead();
    this.quiet();
    this.page.refresh();
  }
  saidOf(comment?: string): string {
    const t = comment && this.told.get(comment), built = comment ? this.ended.get(comment) : undefined;
    if (built !== undefined) return built && !this.emptied ? `${this.name} has done this.` : `${this.name} has heard it.`;
    return t ? (t.heard ? `${this.name} has heard it.` : this.seat?.state === "paused" ? `${this.name} hears it when you let it go on.` : `Told ${this.name}.`) : "";
  }
  /** Its last words go, on the wrist and beside it. */
  private quiet() { this.words = ""; this.question = undefined; this.here?.speak(""); this.page.refresh(); }
  /** It has asked something and waits. */
  private get waits() { return this.question !== undefined && !!this.words && !this.left && !this.undoing && !this.back && !this.gone && this.seat?.state === "open"; }
  /** Its work is done and isn't where it should be: Save, Sign in or Try again is the bright one. */
  private get unsaved() {
    if (this.seat?.state !== "open" || this.left || this.undoing || this.back || this.gone || !this.done) return false;
    return this.keptAs === "device" || (this.tried && this.page.saves().kept === "none");
  }
  /** It has a bright button of its own: no other beside it is one. */
  get asks() { return !!this.left || this.back || this.building || this.waits || !!this.lacks || (!!this.done && !this.gone && this.keptAs !== "account" && this.keptAs !== "going"); }
  wasTold(comment?: string) { return !!comment && this.told.has(comment); }

  /** Each frame. */
  update(now = performance.now()) {
    const place = this.page.prefix() + this.page.root();
    if (this.question !== undefined && (this.here?.workshop.changes ?? 0) > this.question) this.question = undefined, this.page.refresh();
    if (this.words && this.question === undefined && now - this.spoken > SPOKEN_MS) this.quiet();
    if (now - this.shown.at > TOLD_MS) {
      const state = this.state() + this.atWork, before = this.shown.state;
      this.shown = { state, at: now };
      if (state !== before) this.page.refresh();
    }
    const gap = this.seen && now - this.seen > GAP_MS;
    this.seen = now;
    if (gap && this.seat && this.seat.state !== "waiting" && this.seat.state !== "over" && this.seat.back() && this.building) this.page.say(`${this.name} is going on where it was.`);
    if (this.seat?.state === "waiting" && this.now - this.since > COMES_S) { this.page.forget(); this.noMore(NOT_COME(this.name)); }
    if (this.gone && this.gone.root !== this.page.root()) this.gone = undefined, this.page.refresh();
    // They undid it themselves: what it built stands again.
    if (this.took && !this.undoing && this.page.steps() < this.took.steps) this.took = undefined, this.page.refresh();
    if (place !== this.still.place) this.still = { place, since: now };
    else if (now - this.still.since > STILL_MS && this.looked !== place) {
      this.looked = place;
      if (this.here) this.remember(); else this.opened();
    }
  }

  // ---- What stands on the wrist and the card.
  /** Its turn is over, and it is still here. */
  private get done() { return this.seat?.state === "open" && this.seat.asleep; }
  private get keptAs() { return this.tried ? this.page.saves().kept : "account"; }
  /** They are asked whether it may go on after the hour. */
  private get ending() { return this.building && !this.enough && this.seat!.until - this.now < ASK_S; }
  state(): string {
    const { seat, name } = this;
    if (this.left) return `What ${this.left.seat.name ?? "the agent"} built is here. Let it go on?`;
    if (this.undoing) return "One moment…";
    if (this.back) return `Not all of it can be taken back. Go back to before ${name} came? What you built since goes too.`;
    if (this.gone && !this.building) return this.gone.words + this.lacksWords;
    if (this.wish) return `${name} is let in as soon as it has your comment.`;
    if (!seat || seat.state === "over") return this.note;
    if (seat.state === "waiting") return this.now - this.since > SLOW_S ? `${name} hasn't come yet. Is your computer on?` : this.onItsWay;
    if (seat.state === "paused") return `${name} has stopped.` + (this.emptied ? "" : " What it built stays.");
    if (this.ending) return `${name} has until ${clock(seat.until)}. Give it another hour?`;
    if (!seat.asleep) {
      if (this.waits) return `${name} asks:`;
      const quiet = this.silent;
      return quiet >= QUIET_S ? `${name} has gone quiet. What it built stays.` : quiet >= THINKS_S ? `${name} is thinking.` : `${name} may build until ${clock(seat.until)}.`;
    }
    // Never "done" after a turn that broke off.
    const end = seat.how === "finished" ? `${name} is done.` : seat.how === "allowance" ? `${name}'s allowance is used up.`
      : seat.how === "signed-out" ? `${name} is signed out on your computer. Sign it in there to go on.` : `${name} had to stop.`;
    if (!this.tried) return end;
    const { account, kept } = this.page.saves(), on = this.page.headset() ? "headset" : "device";
    return !this.did && kept !== "none" ? end
      : seat.how !== "finished" && (kept === "account" || kept === "going") ? `${end} What it built stays.`
      : kept === "account" ? `${end} Kept in your account as ${short(this.page.world().name, 36)}.`
      : kept === "going" ? `${end} It goes to your account now.`
      : kept === "none" ? `This ${on} is full. What ${name} built isn't kept yet. Save it before you ${on === "headset" ? "take the headset off" : "close this page"}.`
      : account ? `${end} Kept on this ${on}, not in your account yet.` : `${end} Kept in this browser only. Sign in to keep it everywhere.`;
  }
  private get jobs() { return this.here?.workshop.jobsOf(this.here.tag) ?? []; }
  /** It has built something here. */
  private get did() { return !!this.here && (this.here.workshop.changes > 0 || !!this.jobs.length || this.lost || this.here.workshop.partly(this.here.tag)); }
  /** There is something of its that hasn't been taken back. */
  private get built() { return this.did && !this.undoing && !this.back && !this.gone && !this.emptied; }
  /** All it built since the yes goes, the last first. What the person changed since stays, and is counted. */
  async takeBack() {
    const { here } = this;
    if (!here || this.undoing) return;
    this.undoing = true;
    this.pause();
    this.page.refresh();
    const from = this.page.steps();
    let stays = 0, whole = !this.lost && !here.workshop.partly(here.tag), why = "";
    await here.firmly(async () => {
      for (const job of this.jobs.reverse()) {
        const a = await here.run("take_back", { id: "undo-" + crypto.randomUUID().slice(0, 8), job });
        if (a.ok) stays += (a.stays as unknown[] | undefined)?.length ?? 0;
        else why ||= String(a.error);
        if (a.tooLongAgo) whole = false;
      }
    });
    this.undoing = false;
    // Another world was opened meanwhile.
    if (this.here !== here) return;
    if (whole && !why) {
      this.gone = { root: this.page.root(), steps: this.page.steps() - from,
        words: "Taken back." + (stays === 1 ? " One piece you changed stayed." : stays ? ` ${stays} pieces you changed stayed.` : "") };
      this.empty();
      this.page.say(this.gone.words);
      this.keepThis();
    } else this.back = true, this.page.say(this.state());
    this.page.refresh();
  }
  private empty() { this.took = this.here && { changes: this.here.workshop.changes, steps: this.page.steps() }; }
  /** It was taken back a moment ago, and nothing has changed since. */
  private async bringBack() {
    const t = this.gone;
    if (!t || this.undoing) return;
    this.undoing = true;
    this.page.refresh();
    for (let n = 0; n < t.steps; n++) {
      const was = this.page.steps();
      await this.page.undo();
      if (this.page.steps() >= was) break;
    }
    this.undoing = false;
    this.gone = this.took = undefined;
    this.page.say("It's back.");
    this.keepThis();
    this.page.refresh();
  }
  private async goBack() {
    this.undoing = true;
    this.back = false;
    this.page.refresh();
    const from = this.page.steps(), ok = await this.page.goBack().catch(() => false);
    this.undoing = false;
    if (ok === "unkept" || ok === "busy") this.back = true;
    if (ok === true) this.gone = { root: this.page.root(), steps: this.page.steps() - from, words: `It's as it was before ${this.name} came.` }, this.empty(), this.keepThis();
    this.page.say(this.gone ? this.gone.words : ok === "busy" ? "Try again in a moment." : ok ? "There's no room to keep what's here now, so it stays as it is." : `That version can't be opened here. Look for "before ${this.name}" in My Worlds.`);
    this.page.refresh();
  }
  rows(add: (row: UiAction) => void) {
    const row = (id: string, label: string | (() => string), show: () => boolean, act: () => void, extra: Partial<UiAction> = {}) =>
      add({ id: "fg-agent-" + id, label, hidden: () => !show(), act: () => {
        if (!show() || (id !== "stop" && this.soon)) return;
        this.turn();
        this.noticed = true;
        act();
      }, ...extra } as UiAction);
    const is = (...of: Seat["state"][]) => !!this.seat && of.includes(this.seat.state) && !this.left && !this.undoing && !this.back;
    row("state", () => this.state(), () => !!this.state(), () => {}, { kind: "line" });
    // What it asks stands under "… asks:", in its own words alone. Beside any other state its name goes before them.
    const says = () => this.waits && this.state().endsWith(" asks:") ? this.words : `${this.name}${this.waits ? " asks" : ""}: ${this.words}`;
    row("words", says, () => !!this.words, () => {}, { kind: "line" });
    row("answer", "Answer", () => this.waits, () => this.page.ask(), { tone: () => (this.unsaved ? "normal" : "primary"), careful: false });
    row("go-on", "Yes, go on", () => !!this.left, () => this.goOn(), { tone: "primary", careful: true });
    row("not-on", "Leave it as it is", () => !!this.left, () => { this.goOn(); this.seat?.end("sent-away"); }, { careful: true });
    row("stop-waiting", "Stop waiting", () => this.wish || is("waiting"), () => { this.page.forget(); this.noMore(); }, { careful: false });
    // The first thing under the eyes while it is at work, and never in the way of a hand that wants it: beside it counts too.
    row("stop", "Stop", () => is("open") && this.building, () => this.pause(), { tone: () => (this.waits ? "normal" : "primary"), careful: false, detail: "What it built stays." });
    // On the wrist this stands where Stop was: a second press there finds nothing to press.
    // Words alone, so nobody presses it, and with the empty line at least as high as Stop: "Go on" begins below that place.
    row("stopped", "Stopped\nNothing more goes up.\n", () => is("paused") && !this.emptied && this.page.headset(), () => {}, { kind: "line", faint: () => true });
    row("longer", "Yes, one more hour", () => is("open") && this.ending, () => this.seat!.longer(), { careful: true });
    // It works on until the hour is over. Stop halts it now.
    row("enough", () => `No, end at ${clock(this.seat?.until ?? 0)}`, () => is("open") && this.ending, () => { this.enough = true; this.page.refresh(); }, { careful: true });
    row("resume", "Go on", () => is("paused") && (!this.emptied || this.stuck), () => this.goAhead(), { tone: () => (this.emptied ? "normal" : "primary"), careful: true });
    row("save", "Save", () => !!this.lacks || (is("open") && !this.gone && !!this.done && this.tried && this.page.saves().kept === "none"), () => this.page.save(), { tone: "primary", careful: true });
    row("sign-in", "Sign in", () => is("open") && !this.gone && !!this.done && this.keptAs === "device" && !this.page.saves().account, () => this.page.signIn(), { tone: "primary", careful: true });
    row("try-again", "Try again", () => is("open") && !this.gone && !!this.done && this.keptAs === "device" && this.page.saves().account, () => this.page.save(), { tone: "primary", careful: true });
    row("more", "Ask for more", () => (is("open") && !!this.done && !this.waits) || (is("paused") && this.restarts), () => this.page.ask(), { careful: true });
    row("undo", () => `Take back what ${this.name} built`, () => this.built && !this.building && !this.left, () => void this.takeBack(), { careful: true });
    row("bring", "Bring it back", () => !!this.gone && !this.undoing && !this.building && this.gone.steps > 0, () => void this.bringBack(), { careful: true });
    row("before", "Go back", () => this.back, () => void this.goBack(), { tone: "primary", careful: true });
    row("not-before", "No", () => this.back, () => { this.back = false; this.page.refresh(); }, { careful: true });
    row("away", () => `Send ${this.name} away`, () => !!this.seat && (this.seat.state === "paused" || !!this.done) && !this.left && !this.undoing && !this.back, () => this.seat!.end("sent-away"), { careful: true, detail: () => (this.done && this.built ? "What it built stays." : "") });
  }
}
