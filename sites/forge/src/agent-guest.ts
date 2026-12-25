/**
 * An agent that builds in the open world with the person: let in by one press on their comment, seen as a figure, heard and
 * answered in the world, paused and sent away from the wrist. Here is what the person sees and presses; the line to the
 * agent's program is seat.ts, the figure and how its work goes up builder.ts.
 *
 * Two rules the tests hold: an invitation is only ever made by `invite`, from its own press, and before it goes out this
 * version stands on the device as a world of its own.
 */
import type { UiAction } from "nswp-sdk/ui";
import type { BuildInvitation } from "@nswp/core";
import { AWAY_S, Seat, type KeptSeat, type SeatPage, type Spot } from "./seat.js";
import type { RoadOptions } from "./seat-road.js";
import type { Answer, Memory } from "./workshop.js";

/** Off until the sign-in address and the agents' program take an invitation along with a comment. */
export const guests = { open: false };

const KEY = "agent-seat";
/** Its words stand beside it for so long, and this long before the hour is over the person is asked (ms, s). */
const SPOKEN_MS = 15_000, SOON_S = 600;
/** No picture for so long: the headset was off, or the page was behind another. */
const GAP_MS = 3000;
/** After so long it is said that nobody has come yet (s). */
const SLOW_S = 60;
/** The memory is written once the world has stood still for so long. */
const STILL_MS = 1500;

/** The builder, as it is used here (builder.ts). */
export interface Here {
  readonly tag: string;
  readonly workshop: { memory(): Memory; jobsOf(tag: string): string[] };
  run(command: string, input?: object): Promise<Answer>;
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
  /** This version as a world of its own on this device, before this agent comes. Throws where there is no room. */
  keepAside(agent: string): Promise<void>;
  come(name: string, from?: { tag: string; memory: Memory }): Here;
  /** Its drawing has changes that were never saved, and there is an account to save them to. */
  saves(): { account: boolean; needed: boolean };
  save(): void;
  say(words: string): void;
  refresh(): void;
  /** It has heard this comment: it isn't offered again, also after a reload. */
  heard?(comment: string, name: string): void;
}
interface Stands { seat: KeptSeat; id: string | null; root: string; work?: { tag: string; memory: Memory } }

// Two lines of a wrist's width: squeezed into one, nobody could read what they say yes to.
const RULES = (world: string) => `One hour, in ${short(world, 14)} only. This version is kept first.`;
const NEVER = (name: string) => `${short(name, 14)} can't save, publish or delete.`;
export const NO_ROOM = (name: string) => `There's no room on this device to keep this version first, so ${name} isn't let in.`;
const short = (s: string, most: number) => Array.from(s).slice(0, most).join("").trim();
export const asideName = (world: string, name: string) => `${short(world, 18)} before ${short(name, 10)}`;

export class AgentGuest {
  private seat?: Seat;
  private here?: Here;
  /** Who was asked, until they say their own name. */
  private asked = "";
  private keeping = false;
  private kept?: KeptSeat;
  private work?: Stands["work"];
  private workRoot = "";
  /** What was last said here that isn't a state: why nobody came in, how it ended. */
  private note = "";
  private words = "";
  private spoken = 0;
  private readonly told = new Map<string, { id: string; heard: boolean }>();
  private seen = 0;
  private still = { place: "", since: 0 };
  private looked = "";
  /** One that stood on the device when this page opened. */
  private left?: Stands;
  private undoing = false;
  constructor(private readonly page: GuestPage, private readonly road: Partial<Pick<RoadOptions, "url" | "socket" | "now">> = {}) {}
  private get now() { return this.road.now?.() ?? Math.floor(Date.now() / 1000); }

  /** The switch, for a trial. */
  readonly allowed = guests;
  /** What the press on "may build here" says yes to. */
  get rules() { return RULES(this.page.world().name); }
  never(name: string) { return NEVER(name); }
  get name() { return this.seat?.name || this.asked || "The agent"; }
  /** Somebody is in, on the way, or being let in. */
  get taken() { return this.keeping || (!!this.seat && this.seat.state !== "over"); }
  /** What the person says at a spot goes straight to it. Once its turn is over, a comment starts the next one as ever. */
  get hears() { return !!this.seat && (this.seat.state === "open" || this.seat.state === "paused") && !this.seat.asleep; }
  /** Whether "may build here" can be offered at all. */
  get welcome() { return guests.open && !this.taken && !this.left && !this.page.busy(); }

  // ---- Letting in. Only ever from its own press.
  /** Keeps this version, then makes the invitation. Nothing: nobody is let in, and `line` says why. */
  async invite(name: string, place: Spot): Promise<BuildInvitation | undefined> {
    if (!this.welcome) return;
    const { id, name: world } = this.page.world(), root = this.page.root();
    this.end("closed");
    this.asked = name;
    this.keeping = true;
    this.note = "";
    this.page.refresh();
    try { await this.page.keepAside(name); } catch { this.note = NO_ROOM(name); }
    this.keeping = false;
    // Another world, or a change, while it was kept: what stands aside isn't what stands here.
    if (!this.note && (this.page.root() !== root || this.page.world().id !== id)) this.note = "The world changed meanwhile, so nobody was let in. Press again.";
    this.page.refresh();
    if (this.note) return void this.page.say(this.note);
    this.seat = new Seat(this.linked(), { world, place, root }, this.road);
    this.since = this.now;
    this.may = false;
    return this.seat.invitation;
  }
  private since = 0;
  private may = false;
  /** Which comment brought the one who is awaited, and what its computer said of the leave to build. */
  comment = "";
  leave(comment: string, step: string, build: boolean) {
    if (comment !== this.comment || this.seat?.state !== "waiting") return;
    this.may = build;
    if (!build) {
      const { name } = this;
      this.end("closed");
      this.note = step === "sent" ? "Sent, but it can't build: your computer didn't answer." : `${name} has the comment, but can't build yet.`;
      this.page.say(this.note);
    }
    this.page.refresh();
  }
  /** The comment that carried the invitation didn't go. */
  notSent() { if (this.seat?.state === "waiting") this.end("closed"); }

  private linked(): SeatPage {
    return {
      run: (command, input) => this.here?.run(command, input) ?? Promise.resolve({ ok: false, busy: true, error: "The person isn't there yet. Send it again later." }),
      said: (text, at) => { this.words = text; this.spoken = performance.now(); this.here?.speak(text, at); this.page.refresh(); },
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
      this.before = seat.state;
      this.slept = seat.asleep;
      if (seat.state === "open" && was !== "paused") this.page.say(seat.asleep ? this.state() : `${seat.name} is building.`);
      if (seat.state === "over") this.over();
    }
    this.page.refresh();
  }
  private over() {
    const why = this.seat!.ending;
    this.note = why === "over" ? `${this.name}'s hour is over. What it built stays. Send a comment to let it in again.`
      : why === "gone" ? `You were away for more than ${AWAY_S / 60} minutes, so ${this.name} has left. What it built stays.`
      : why === "sent-away" ? `${this.name} has left. What it built stays.` : "";
    if (this.note) this.page.say(this.note);
    // Its work can still be undone, as long as this page is open.
    this.here?.gone();
  }
  private end(why: "sent-away" | "closed") {
    this.seat?.end(why);
    this.seat = this.here = this.work = this.kept = undefined;
    this.before = undefined;
    this.slept = false;
    this.words = "";
    this.told.clear();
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
  /** Once a world stands: one who was here when the page closed is offered again, by a press. */
  opened() {
    if (this.taken || this.left) return;
    const key = this.page.prefix() + KEY;
    let s: Stands | undefined;
    try { s = JSON.parse(this.page.store.getItem(key) ?? "null") ?? undefined; } catch { /* Damaged: it goes. */ }
    if (!s) return;
    const { seat } = s, there = guests.open && seat?.v === 1 && /^[0-9a-f]{64}$/.test(seat.secret) && !!seat.helper && this.now < seat.until && this.now - seat.seen <= AWAY_S;
    const { id } = this.page.world();
    if (there && (s.root === this.page.root() || (id && s.id === id))) this.left = s;
    // Another world is open: it waits for its own until its time is over.
    else if (!there) try { this.page.store.removeItem(key); } catch { /* It is over by its own time. */ }
    this.page.refresh();
  }
  private goOn() {
    const s = this.left;
    this.left = undefined;
    if (!s) return;
    this.work = s.root === this.page.root() ? s.work : undefined;
    this.workRoot = this.work ? s.root : "";
    this.before = undefined;
    this.seat = new Seat(this.linked(), s.seat, this.road);
    this.changed();
  }
  /** Another world is about to be opened here, or somebody else signs in. */
  leaving() {
    this.remember();
    if (this.taken || this.here) this.end("closed");
    this.left = undefined;
    this.note = "";
  }

  // ---- Talking to it.
  tell(comment: string, text: string, at?: Spot) {
    if (!this.hears || this.told.has(comment)) return;
    this.told.set(comment, { id: this.seat!.words(text, at), heard: false });
    this.page.refresh();
  }
  saidOf(comment?: string) {
    const t = comment && this.told.get(comment);
    return t ? (t.heard ? `${this.name} has heard it.` : this.seat?.state === "paused" ? `${this.name} hears it when you let it go on.` : `Told ${this.name}.`) : "";
  }
  /** It has a bright button of its own: no other beside it is one. */
  get asks() { return !!this.left || (this.seat?.state === "open" && this.seat.asleep && this.page.saves().account && this.page.saves().needed); }
  wasTold(comment?: string) { return !!comment && this.told.has(comment); }

  /** Each frame. */
  update(now = performance.now()) {
    const place = this.page.prefix() + this.page.root();
    if (this.words && now - this.spoken > SPOKEN_MS) { this.words = ""; this.here?.speak(""); this.page.refresh(); }
    const gap = this.seen && now - this.seen > GAP_MS;
    this.seen = now;
    if (gap && this.seat && this.seat.state !== "waiting" && this.seat.state !== "over") this.seat.back();
    if (place !== this.still.place) this.still = { place, since: now };
    else if (now - this.still.since > STILL_MS && this.looked !== place) {
      this.looked = place;
      if (this.here) this.remember(); else this.opened();
    }
  }

  // ---- What stands on the wrist and the card.
  state(): string {
    const { seat, name } = this;
    if (this.keeping) return "Keeping this version…";
    if (this.left) return `${this.left.seat.name ?? "The agent"} is still here. Go on?`;
    if (this.undoing) return "Taking it back…";
    if (!seat || seat.state === "over") return this.note;
    if (seat.state === "waiting") return this.now - this.since > SLOW_S ? `${name} hasn't come yet.` : this.may ? `${name} has it and may build.` : `On its way to ${name}.`;
    if (seat.state === "paused") return `${name} is paused.`;
    if (seat.until - this.now < SOON_S) return `${name} can stay ${Math.max(1, Math.ceil((seat.until - this.now) / 60))} more minutes.`;
    if (!seat.asleep) return `${name} is building.`;
    const { account, needed } = this.page.saves();
    return `${name} is done.` + (!needed ? "" : account ? " Save to keep it in your account." : " Only in this browser. Clearing its site data deletes it.");
  }
  private get jobs() { return this.here?.workshop.jobsOf(this.here.tag) ?? []; }
  /** All it built goes, the last first. What the person changed since stays, and is counted. */
  async undoAll() {
    const { here, name } = this;
    if (!here || this.undoing) return;
    this.undoing = true;
    if (this.seat?.state === "open") this.seat.pause();
    this.page.refresh();
    let stays = 0, why = "";
    for (const job of this.jobs.reverse()) {
      const a = await here.run("take_back", { id: "undo-" + crypto.randomUUID().slice(0, 8), job });
      if (a.ok) stays += (a.stays as unknown[] | undefined)?.length ?? 0;
      else why ||= String(a.error);
    }
    this.undoing = false;
    this.page.say(why ? "Not all of it could be taken back: " + why : stays ? `${name}'s work is gone. ${stays === 1 ? "One piece stays" : stays + " pieces stay"}, because it was changed since.` : `${name}'s work is gone.`);
    this.page.refresh();
  }
  rows(add: (row: UiAction) => void) {
    const row = (id: string, label: string | (() => string), show: () => boolean, act: () => void, extra: Partial<UiAction> = {}) =>
      add({ id: "fg-agent-" + id, label, hidden: () => !show(), act: () => { if (show()) act(); }, ...extra } as UiAction);
    const is = (...of: Seat["state"][]) => !!this.seat && of.includes(this.seat.state) && !this.keeping && !this.left;
    row("state", () => this.state(), () => !!this.state(), () => {}, { kind: "line" });
    row("words", () => `${this.name}: ${this.words}`, () => !!this.words, () => {}, { kind: "line" });
    row("go-on", () => `Let ${this.left?.seat.name ?? "it"} go on`, () => !!this.left, () => this.goOn(), { tone: "primary", careful: true });
    row("not-on", "Send it away", () => !!this.left, () => { this.goOn(); this.seat?.end("sent-away"); }, { careful: true });
    row("stop", "Stop waiting", () => is("waiting"), () => { this.end("closed"); this.page.refresh(); }, { careful: false });
    row("save", "Save", () => is("open") && !!this.seat!.asleep && this.page.saves().account && this.page.saves().needed, () => this.page.save(), { tone: "primary", careful: true });
    row("pause", "Pause", () => is("open") && !this.seat!.asleep && !this.undoing, () => this.seat!.pause(), { careful: false });
    row("resume", () => `Let ${this.name} go on`, () => is("paused") && !this.undoing, () => this.seat!.resume(), { tone: "primary", careful: true });
    row("longer", "One more hour", () => is("open", "paused") && this.seat!.until - this.now < SOON_S, () => this.seat!.longer(), { careful: true });
    row("away", "Send away", () => is("open", "paused"), () => this.seat!.end("sent-away"), { careful: true });
    row("undo", () => `Undo all of ${this.name}'s work`, () => !!this.here && !this.undoing && !!this.jobs.length, () => void this.undoAll(), { tone: "warn", careful: true });
  }
}
