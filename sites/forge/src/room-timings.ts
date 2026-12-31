// What becomes of the guard room's two timings, "Time each part" and "Time each effect": their lines stay on this device and
// stand in Travel again when the room is entered again, and in a headset the figures go to BitPulse, as every test's do.
import { runningBuild } from "nswp-sdk/three";
import type { UiAction } from "nswp-sdk/ui";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import { canSend, keep, kept, ranAs, send, status, wasTried, type Result } from "./outbox.js";
import type { Load } from "./headset-load.js";
import type { Ran } from "./ran.js";
import { goesWhere, shareSwitch, sharing } from "./share-tests.js";
import { clock } from "./standing.js";
import { sessionOf } from "./test-readout.js";
import { guardMap } from "./x10-spots.js";
import { drawnNow, pictureNow, rateBefore, type Drawn } from "./speed-report.js";
import { vrOf } from "./added-load.js";
import type { RoomOpening, Taken } from "./room-opening.js";
import { settingsTaken } from "./test-settings.js";
import type { LampLight } from "./room-shadow-test.js";

export type RoomTest = "room-parts" | "room-effects";
/** The other one of the two during the whole run: off, on as it comes, or on with a choice somebody altered. */
export type Beside = "off" | "whole" | "changed";
/** One of the twenty turns: ten things, there and back. `gpuMs`, `MHz` and how many seconds they come from only from a browser that can tell. */
export type TimedTurn = { name: string; frames: number; seconds: number; longestMs: number; gpuMs: number | null; MHz: number | null; readings: number; overlap?: boolean | null };
/** A turn before its first picture. */
export const newTurn = (name: string): TimedTurn => ({ name, frames: 0, seconds: 0, longestMs: 0, gpuMs: null, MHz: null, readings: 0 });
/** What the browser said of the headset during a turn: the middle time and clock, and how many seconds they come from. */
export function loadOfTurn(turn: TimedTurn, said: Load | null | undefined, vr: unknown) {
  turn.overlap = vrOf(vr)?.overlapFrames ?? null;
  if (!said?.gpuMs) return;
  turn.gpuMs = said.gpuMs[0] / 100;
  turn.MHz = said.gpuMHz?.[1] ?? null;
  turn.readings = said.seconds ?? 0;
}
/** What a stop tells as it times: before the first turn, as each turn starts and ends to count, when it is over or stopped, and what came of it. */
export type Timekeeper = { begin(): void; look(): void; halt(): void; end(turns: readonly TimedTurn[], lines: readonly string[]): void };
/** The other one's choices, the lamps' shadows and the picture: one run has one of each. */
type Around = { other: string; lamps: LampLight; picture: string };

const TURNS = 20, LINES = 10;
/** Whether a set of choices is as it comes: as the room opens on this device, the cheaper kinds on a headset. */
export const besideOf = <S extends object>(on: boolean, now: S, comes: Readonly<S>): Beside =>
  !on ? "off" : (Object.keys(comes) as (keyof S)[]).every((k) => now[k] === comes[k]) ? "whole" : "changed";

const hundredths = (n: number) => Math.round(n * 100);
/** [frames, time, longest wait, graphics time, clock, readings]. A figure that can't be right is one that isn't known. */
function rowOf(t: TimedTurn, tells: boolean) {
  const gpu = tells && t.gpuMs !== null && t.gpuMs >= 0 && t.gpuMs <= 600, MHz = gpu && t.MHz !== null ? Math.round(t.MHz) : 0;
  return [t.frames, hundredths(t.seconds), hundredths(t.longestMs), gpu ? hundredths(t.gpuMs!) : null, MHz >= 1 && MHz <= 2000 ? MHz : null, gpu ? Math.min(10, Math.max(0, Math.round(t.readings))) : 0] as const;
}
/** What is sent: figures in the order the turns ran, never where somebody stood or looked. */
export function roomReport(o: { test: RoomTest; beside: Beside; lamps: LampLight; picture: Drawn; ran: Ran; session: "xr" | "xr-emulated"; hz: number | null; hzSource?: "session" | "declared"; settings?: Taken; turns: readonly TimedTurn[] }, build = runningBuild()) {
  if (!build || !/^[0-9a-f]{32}$/.test(build) || o.turns.length !== TURNS || o.turns.some((t) => !t.frames)) return;
  const told = o.turns.map((t) => t.overlap).filter((v) => typeof v === "boolean"), overlap = told.length && told.every((v) => v === told[0]) ? told[0]! : null;
  const hz = o.hz !== null && Number.isFinite(o.hz) && o.hz > 0 && o.hz <= 500 ? Math.round(o.hz) : null;
  return {
    v: 15 as const,
    project: "forge" as const,
    test: o.test,
    // Our own trials' headset. A person's run is never marked.
    synthetic: "__xr" in globalThis,
    nonce: Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join(""),
    ran: o.ran,
    // Each turn has its own graphics time and clock.
    load: null as Load | null,
    session: o.session,
    build,
    map: guardMap,
    hz,
    refreshSource: hz === null ? null : o.hzSource ?? ("session" as const),
    ...(settingsTaken.send && o.settings && { settings: o.settings }),
    beside: o.beside,
    lamps: o.lamps,
    picture: [o.picture.width, o.picture.height, o.picture.samples, o.picture.route, o.picture.resolve ?? null, overlap] as const,
    // Only BitBrowser reads a headset's graphics chip.
    turns: o.turns.map((t) => rowOf(t, o.ran.browser === "bitbrowser" && o.session === "xr")),
  };
}
export type RoomReport = NonNullable<ReturnType<typeof roomReport>>;

const KEY = "forge:room-timings";
/** The last run on this device. `nonce`: its report's, where it made one. */
type Last = { at: number; beside: Beside; /** In its cheaper kind, whoever chose that. */ cheaper?: true; lines: string[]; nonce?: string; sent?: true; /** Why it isn't sent, where something changed on the way. */ why?: string };
type All = Partial<Record<RoomTest, Last>>;
function readAll(): All {
  try {
    const all: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return all && typeof all === "object" ? (all as All) : {};
  } catch { return {}; }
}
function readLast(test: RoomTest): Last | undefined {
  const l = readAll()[test];
  return l && Number.isFinite(l.at) && ["off", "whole", "changed"].includes(l.beside) && Array.isArray(l.lines) && l.lines.length === LINES && l.lines.every((x) => typeof x === "string" && x.length < 200) && (l.why === undefined || typeof l.why === "string") ? l : undefined;
}

export class RoomTiming implements Timekeeper {
  private last: Last | undefined;
  private result: Result | undefined;
  private delivery?: Promise<void>;
  async receipt() { await this.delivery; return this.result; }
  private beside: Beside = "off";
  private cheaper = false;
  private inXR = false;
  private settings: Taken | undefined;
  private around: Around | undefined;
  private picture: Drawn | undefined;
  /** What changed on the way, in words. One run says something only of one state of the room. */
  private why = "";
  private session: { removeEventListener(what: string, then: () => void): void } | null = null;
  /** `other`: the name of the other one of the two, how it stands now, and its choices in one word. `lamps`: the shadows drawn now. */
  constructor(private readonly kit: WorldKit, private readonly forge: Pick<Forge, "inXR">, private readonly test: RoomTest,
    private readonly other: { name: string; now(): Beside; cheaper?(): boolean; choices(): string }, private readonly lamps: () => LampLight,
    /** Both of the two, and all else that a row can change, as the room opens while it is timed. */ private readonly opening?: Pick<RoomOpening, "lend" | "stands" | "word">) {
    this.last = readLast(test);
    this.result = kept().find((r) => r.body.nonce === this.last?.nonce);
  }
  begin() {
    this.halt();
    this.opening?.lend(true);
    this.settings = this.opening?.word;
    this.beside = this.other.now();
    this.cheaper = this.beside !== "off" && !!this.other.cheaper?.();
    this.inXR = this.forge.inXR;
    this.why = "";
    this.around = undefined;
    const xr = this.kit.editorXR?.(), picture = (this.picture = drawnNow(xr));
    void pictureNow(xr).then((said) => { if (this.picture === picture) this.picture = said; });
    const session = xr?.getSession();
    if (!session) return;
    this.session = session;
    session.addEventListener("visibilitychange", this.away);
    session.addEventListener("end", this.away);
  }
  /** Taken off, or the headset's own menu in front of it: it draws nothing then, or less. */
  private readonly away = () => { this.why ||= "The headset was taken off or showed its own menu"; };
  look() {
    if (this.opening?.stands() === false) this.why ||= "Something in the menu was switched";
    if (this.opening?.word === "partly") this.settings = "partly";
    const { width, height, route } = drawnNow(this.kit.editorXR?.());
    const now: Around = { other: this.other.choices(), lamps: this.lamps(), picture: [width, height, route].join() }, was = (this.around ??= now);
    if (was.other !== now.other) this.why ||= this.other.name + " changed";
    if (was.lamps !== now.lamps) this.why ||= "The lamps' shadows changed";
    if (was.picture !== now.picture) this.why ||= "The picture's size changed";
  }
  halt() {
    this.session?.removeEventListener("visibilitychange", this.away);
    this.session?.removeEventListener("end", this.away);
    this.session = null;
    this.opening?.lend(false);
  }
  end(turns: readonly TimedTurn[], lines: readonly string[]) {
    const session = sessionOf(true) as "xr" | "xr-emulated";
    // Half in a headset and half on a screen says nothing of either.
    if (this.inXR && !this.forge.inXR) this.why ||= "VR was left";
    const why = this.inXR ? this.why : "";
    const body = this.inXR && !why && this.around ? roomReport({ test: this.test, beside: this.beside, lamps: this.around.lamps, picture: this.picture!, ran: ranAs(session), session, ...rateBefore(this.kit.editorXR?.(), session), settings: this.settings, turns }) : undefined;
    this.result = body && { own: true, body, load: null, state: sharing.on ? "unconfirmed" : "off" };
    this.last = { at: Date.now(), beside: this.beside, ...(this.cheaper && { cheaper: true as const }), lines: [...lines], ...(body && { nonce: body.nonce }), ...(why && { why }) };
    this.write();
    if (this.result) keep(this.result);
    this.kit.controls.add();
    if (this.result?.state === "unconfirmed") this.delivery = this.deliver();
  }
  /** Said only when it didn't go: that it went stands under the lines. */
  private async deliver() {
    const r = this.result!;
    const state = await send(r, () => this.kit.controls.add());
    if (r !== this.result) return;
    if (state !== "sent") return this.kit.controls.say(this.status());
    this.last!.sent = true;
    this.write();
  }
  private write() {
    try { localStorage.setItem(KEY, JSON.stringify({ ...readAll(), [this.test]: this.last })); } catch { /* Then the lines stand on this page only. */ }
  }
  /** One line under the results. */
  private status() {
    if (this.last?.why) return this.last.why + " while this ran, so it isn't sent. Time it once more.";
    if (this.result) return status(this.result).replace(", so save it as a file", "");
    if (this.last?.sent) return "Done and sent. BitPulse has it · " + this.last.nonce!.slice(0, 10);
    // Sent or removed since, under My Worlds.
    if (this.last?.nonce) return "";
    return "On a screen the result only stands here. In a headset it goes to BitPulse by itself.";
  }
  /** When it was, and how the other one stood: what the lines are read by. */
  private head() {
    const { at, beside, cheaper } = this.last!;
    return "Timed at " + clock(at) + " · " + this.other.name + (beside === "off" ? " off" : cheaper ? " on, the cheaper kind" : beside === "whole" ? " on" : " on, with your own choices");
  }
  /** Above the button that starts it: where the result goes, and the one switch. */
  before(id: string, section: string, hidden: () => boolean): UiAction[] {
    return [
      { id: id + "-goes", section, kind: "line", label: goesWhere, hidden: () => hidden() || !this.forge.inXR, act() {} },
      shareSwitch(this.kit, id + "-share", section, () => hidden() || !this.forge.inXR),
    ];
  }
  /** Below it: the last run's lines, and what became of them. */
  after(id: string, section: string, timing: () => boolean): UiAction[] {
    const none = () => timing() || !this.last;
    const line = (n: string, label: () => string, hidden = none): UiAction => ({ id: id + n, section, kind: "line", label, hidden, act() {} });
    return [
      line("-when", () => (this.last ? this.head() : "")),
      ...Array.from({ length: LINES }, (_, i) => line("-line-" + i, () => this.last?.lines[i] ?? "")),
      line("-status", () => this.status(), () => none() || !this.status()),
      { id: id + "-send", section, label: () => (this.result && !wasTried(this.result) ? "Send this one" : "Send again"), hidden: () => none() || !this.result || !canSend(this.result), act: () => void this.deliver() },
    ];
  }
}
