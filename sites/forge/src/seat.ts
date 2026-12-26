/**
 * The one seat an agent can have in the open world. The person's press makes an invitation; the first program that shows
 * its secret sits there, and only it is heard. It sends commands, the page carries them out and answers (workshop.ts).
 * The person can pause it, send it away and speak to it. It ends with the hour, unless they press for more.
 *
 * Nothing here can save, publish, delete or open a world: those commands don't exist. No drawing here either: the figure is
 * builder.ts, the rows are the panel's.
 */
import type { CommentBuild } from "@nswp/core";
import { LASTS_S, LATE_S, openRoad, SEAT_RELAY, type Road, type RoadOptions } from "./seat-road.js";
import { commands as building, type Answer } from "./workshop.js";

/** An hour at most, and this long with the headset off or the page away, in seconds. */
export const HOUR_S = 3600, AWAY_S = 1800;
/** That it is still here is noted on the device so often, in seconds. */
const NOTED_S = 20;
/** Remembered commands, so that none is carried out twice. */
const REMEMBERED = 256;

export interface Spot { x: number; y?: number; z: number }
export type SeatState = "waiting" | "open" | "paused" | "over";
export type Ending = "sent-away" | "closed" | "over" | "gone";
/**
 * What stands on the device while the seat is open, and goes with it. `ran`: commands begun, by id. `dealt`: messages that need nothing more, as long
 * as the relay may send them again, so that a page that was opened again doesn't follow them twice. `rest`: its turn had ended.
 */
export interface KeptSeat { v: 1; secret: string; seat: string; until: number; seen: number; world: string; place: Spot; root: string; helper?: string; name?: string; session?: string; paused?: true; ran: string[]; dealt?: [id: string, at: number][]; rest?: { how: Seat["how"]; halted: boolean } }

export interface SeatPage {
  /** Carries out one command of the workshop. */
  run(command: string, input: object): Promise<Answer>;
  /** What the agent says, at a place or beside its work. */
  said(text: string, at?: Spot): void;
  /** The person's words with this id were given to the agent. */
  heard(id: string): void;
  /** Something the person sees has changed. */
  changed(): void;
  /** Written while it is open; nothing: it is over, and goes. */
  keep(seat: KeptSeat | undefined): void;
}

const hex = (b: Uint8Array) => Array.from(b, (n) => n.toString(16).padStart(2, "0")).join("");
const bytes = (h: string) => Uint8Array.from(h.match(/../g)!, (s) => parseInt(s, 16));
const fresh = (n: number) => crypto.getRandomValues(new Uint8Array(n));
/** Somebody else's words on one line, without what could draw or hide something. */
const line = (v: unknown, most: number) => (typeof v === "string" ? v.replace(/[\p{Cc}\p{Cf}\p{Z}]+/gu, " ").trim().slice(0, most).trim() : "");
const number = (description: string) => ({ type: "number", description });

const say = {
  name: "say", description: "Say something in the world. The person sees it there. Before you build, say in one short sentence what you will make. Answer every word of theirs with it, shortly. When a wish is done, end with one short sentence, such as \"Your house stands. What next?\": without it nobody knows whether to wait.",
  inputSchema: { type: "object", properties: { text: { type: "string", maxLength: 300 }, x: number("Metres. Left out: beside your work."), z: number("Metres.") }, required: ["text"] },
};
/** The page's list for the agent. A building command's `id` is the message's own, so it isn't asked for. */
export const offered = [...building, say].map(({ name, description, inputSchema }) => {
  const { id: _, ...properties } = inputSchema.properties as Record<string, unknown>;
  return { name, words: description, input: { ...inputSchema, properties } };
});
const numbered = new Set(building.filter((c) => c.inputSchema.properties!.id).map((c) => c.name));

const refusals = {
  taken: "Somebody else has this seat already.", "no-seat": "There is no such seat here.", over: "The time for building here is over.", "sent-away": "The person has sent you away.",
  closed: "The person has closed the world.", gone: "The person was away for too long.", paused: "Paused by the person. Wait for resumed.",
  unsure: "The page was opened again meanwhile, and this may have been carried out before. Look before you send it anew.", again: "This id was used for another command. Choose a new one.",
} as const;
/** One sealed message holds 65,535 bytes, its id and the marks round the answer among them. */
const HOLDS = 65_000;
/** An answer too long for one message would never go out, and whoever asked would wait for nothing. */
const fitting = (a: object, did: boolean): object => new TextEncoder().encode(JSON.stringify(a)).length <= HOLDS ? a
  : did ? { ok: true, result: { done: true, words: "It was done, but the answer is too long for one message. Look at the place to see it." } }
  : { ok: false, error: "too-much", words: "That is too much for one look. Look at a smaller place." };
const no = (error: keyof typeof refusals) => ({ ok: false, error, words: refusals[error] });

export class Seat {
  state: SeatState = "waiting";
  ending?: Ending;
  /** Who sits there, as their program said it. */
  name = "";
  session = "";
  /** Its turn has ended: the next words start a new one the ordinary way. */
  asleep = false;
  /** How that turn ended: by itself, because its allowance was used up, because it is signed out on their computer, or because it had to stop. */
  how: "finished" | "allowance" | "signed-out" | "stopped" = "finished";
  /** When its program was last heard, in seconds, and how many of its commands are being carried out. */
  heard = 0;
  working = 0;
  /** Its turn ended because the person stopped it: let go on, it begins again by itself. */
  private halted = false;
  /** Asleep because it was stopped: let go on, it begins again by itself. */
  get wakes() { return this.asleep && this.halted; }
  private readonly road: Road;
  private readonly kept: KeptSeat;
  private readonly answers = new Map<string, { text: string; answer?: object }>();
  private readonly now: () => number;
  private readonly clock: ReturnType<typeof setInterval>;

  /** `from`: one that stood on the device, taken up again by the person's press. */
  constructor(private readonly page: SeatPage, about: { world: string; place: Spot; root: string } | KeptSeat, road: Partial<Pick<RoadOptions, "url" | "socket" | "now">> = {}) {
    this.now = road.now ?? (() => Math.floor(Date.now() / 1000));
    this.url = road.url ?? SEAT_RELAY;
    const back = "secret" in about;
    this.kept = back ? structuredClone(about) : { v: 1, secret: hex(fresh(32)), seat: hex(fresh(16)), until: this.now() + HOUR_S, seen: this.now(), world: line(about.world, 80), place: about.place, root: about.root, ran: [] };
    if (this.kept.helper) {
      this.state = this.kept.paused ? "paused" : "open";
      this.name = this.kept.name ?? "";
      this.session = this.kept.session ?? "";
      this.heard = this.now();
      if (this.kept.rest) { this.asleep = true; ({ how: this.how, halted: this.halted } = this.kept.rest); }
    }
    let told = !back;
    this.road = openRoad({
      ...road, secret: bytes(this.kept.secret), until: () => this.kept.until, hear: (m, from, event) => this.hear(m, from, event),
      ready: () => { if (!told) { told = true; this.tell("back", { until: this.kept.until }); } },
    });
    this.clock = setInterval(() => this.tick(), 1000);
    this.keep();
  }
  private readonly url: string;
  get until() { return this.kept.until; }
  private get halts() { return this.state === "paused"; }
  get world() { return this.kept.world; }
  /** What a comment brings the agent's program. */
  get invitation(): CommentBuild {
    const { seat, place: { x, z }, world, until } = this.kept;
    return { v: 1, page: this.road.key, relays: [this.url], seat, place: { x, z }, world, until };
  }

  // ---- The person's presses.
  pause() { if (this.state === "open") { this.state = "paused"; this.kept.paused = true; this.tell("paused"); this.keep(); } }
  resume() {
    if (this.state !== "paused") return;
    this.state = "open";
    if (this.halted) this.asleep = this.halted = false;
    this.heard = this.now();
    delete this.kept.paused;
    this.tell("resumed");
    this.keep();
  }
  /** An hour from now. Only ever from a press. */
  longer() {
    if (this.state === "over") return;
    this.kept.until = this.now() + HOUR_S;
    this.road.longer();
    this.tell("until", { until: this.kept.until });
    this.keep();
  }
  /** Words for the agent, spoken in the world. The id comes back in `heard`. */
  words(text: string, place?: Spot): string {
    const id = hex(fresh(16));
    this.tell("words", { id, text: text.slice(0, 2000), ...(place ? { place } : {}) });
    return id;
  }
  end(why: Ending) {
    if (this.state === "over") return;
    if (why !== "over" && why !== "gone") this.tell(why);
    this.state = "over";
    this.ending = why;
    clearInterval(this.clock);
    this.road.end();
    this.page.keep(undefined);
    this.page.changed();
  }
  /** The headset is on again, or the page in front. True: it goes on. */
  back(): boolean {
    this.tick();
    if (this.state === "over") return false;
    this.tell("back", { until: this.kept.until });
    return true;
  }

  private tick() {
    const now = this.now(), away = now - this.kept.seen;
    if (now >= this.kept.until) return this.end("over");
    // The page's clocks stand still while the headset is off: a jump is how long it was.
    if (away > AWAY_S) return this.end("gone");
    if (away >= NOTED_S) this.keep();
  }
  private keep() {
    this.note();
    this.page.changed();
  }
  private note() {
    this.kept.seen = this.now();
    if (this.asleep) this.kept.rest = { how: this.how, halted: this.halted }; else delete this.kept.rest;
    this.page.keep(structuredClone(this.kept));
  }
  private deal({ id, at }: { id: string; at: number }) {
    const old = this.now() - LASTS_S - LATE_S;
    this.kept.dealt = [...(this.kept.dealt ?? []).filter(([k, t]) => t >= old && k !== id), [id, at]];
  }
  private tell(event: string, more: object = {}) { if (this.kept.helper) void this.road.say(this.kept.helper, { event, ...more }); }

  private hear(m: Record<string, unknown>, from: string, event: { id: string; at: number }) {
    if (m.seat !== undefined) return this.sit(m, from);
    // Nobody else is heard, and nobody is told so.
    if (from !== this.kept.helper || this.kept.dealt?.some(([id]) => id === event.id)) return;
    this.heard = this.now();
    if (m.event === "heard") return this.page.heard(line(m.id, 64));
    if (m.event) this.deal(event);
    if (m.event === "asleep") {
      // A helper that says nothing of it means an ordinary end. A word not known here isn't one.
      this.how = m.how === undefined || m.how === "finished" ? "finished" : m.how === "allowance" || m.how === "signed-out" ? m.how : "stopped";
      // Without its allowance, signed out, or after a fault, "Go on" alone doesn't begin it again.
      this.halted = this.state === "paused" && !this.asleep && this.how !== "allowance" && this.how !== "signed-out" && m.how !== "crashed";
      this.asleep = true;
      return this.keep();
    }
    // A comment has woken it: its next turn begins, before its first command.
    if (m.event === "working") { this.asleep = this.halted = false; return this.keep(); }
    const id = line(m.id, 64), call = line(m.call, 40);
    if (id && call && !m.event) void this.carryOut(id, call, m.input && typeof m.input === "object" && !Array.isArray(m.input) ? m.input : {}, from, event);
  }
  private sit(m: Record<string, unknown>, from: string) {
    const answer = (a: object) => void this.road.say(from, a);
    if (m.seat !== this.kept.seat) return answer(no("no-seat"));
    if (this.kept.helper && this.kept.helper !== from) return answer(no("taken"));
    if (this.state === "over") return answer(no(this.ending ?? "over"));
    answer({ ok: true, commands: offered, until: this.kept.until, world: this.kept.world, place: this.kept.place });
    if (this.kept.helper) return;
    this.kept.helper = from;
    this.kept.name = this.name = line(m.name, 20) || "The agent";
    this.kept.session = this.session = line(m.session, 40);
    this.state = "open";
    this.heard = this.now();
    this.keep();
  }
  private async carryOut(id: string, call: string, input: object, from: string, event: { id: string; at: number }) {
    const answer = (a: object) => {
      // One that began and may have been carried out is known by its own id. A look that is taken twice does no harm: it is written with what comes next.
      if (!this.kept.ran.includes(id)) this.deal(event);
      if (call === "say" || numbered.has(call)) this.note();
      void this.road.say(from, { id, ...a });
    }, text = JSON.stringify([call, input]), before = this.answers.get(id);
    if (before) return before.text !== text ? answer(no("again")) : before.answer ? answer(before.answer) : undefined;
    // Not remembered: when it goes on, the same id may come again and is carried out then.
    if (this.state !== "open") return answer(no(this.state === "paused" ? "paused" : this.ending ?? "over"));
    if (this.kept.ran.includes(id)) return answer(no("unsure"));
    const one: { text: string; answer?: object } = { text };
    this.answers.set(id, one);
    if (this.answers.size > REMEMBERED) this.answers.delete(this.answers.keys().next().value!);
    this.asleep = false;
    if (numbered.has(call) && !("try" in input && input.try)) {
      // Written down before it begins: a page that closes in the middle never builds it a second time.
      this.kept.ran.push(id);
      this.kept.ran.splice(0, Math.max(0, this.kept.ran.length - REMEMBERED));
      this.keep();
    }
    this.working++;
    const got = await this.done(id, call, input).finally(() => { this.working--; this.heard = this.now(); });
    const a = fitting(got, numbered.has(call) && "ok" in got && got.ok === true && !("try" in input && input.try));
    if ("busy" in a) {
      // Nothing was tried, so it may come again under the same id.
      this.answers.delete(id);
      this.kept.ran = this.kept.ran.filter((r) => r !== id);
      this.keep();
      // Stopped while it was being prepared: the same word as for one that comes later.
      if (this.halts) return answer(no("paused"));
    } else one.answer = a;
    answer(a);
  }
  private async done(id: string, call: string, input: object): Promise<object> {
    if (call === "say") {
      const { text, x, z } = input as Record<string, unknown>, words = line(text, 300);
      if (!words) return { ok: false, error: "input", words: "text is missing." };
      this.page.said(words, Number.isFinite(x) && Number.isFinite(z) ? { x: x as number, z: z as number } : undefined);
      return { ok: true, result: { said: true } };
    }
    if (!offered.some((c) => c.name === call)) return { ok: false, error: "unknown", words: `There is no command "${call}". There are: ${offered.map((c) => c.name).join(", ")}.` };
    const { ok, error, busy, ...result } = await this.page.run(call, numbered.has(call) ? { ...input, id } : input).catch((): Answer => ({ ok: false, error: "The page couldn't do that. Look before you go on." }));
    return ok ? { ok, result } : { ok, error: busy ? "busy" : "refused", words: error, ...(busy ? { busy: true } : {}), ...result };
  }
}
