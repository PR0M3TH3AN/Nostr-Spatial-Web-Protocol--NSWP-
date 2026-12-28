// What becomes of the guard room's two timings, "Time each part" and "Time each effect": their lines stay on this device and
// stand in Travel again when the room is entered again, and in a headset the figures go to BitPulse, as every test's do.
import { runningBuild } from "nswp-sdk/three";
import type { UiAction } from "nswp-sdk/ui";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import { canSend, keep, kept, named, questButtons, questUnknown, ranAs, send, status, type Result } from "./outbox.js";
import type { Load } from "./headset-load.js";
import type { Ran } from "./ran.js";
import { goesWhere, shareSwitch, sharing } from "./share-tests.js";
import { clock } from "./standing.js";
import { sessionOf } from "./test-readout.js";

export type RoomTest = "room-parts" | "room-effects";
/** The other one of the two during the whole run: off, on as it comes, or on with a choice somebody altered. */
export type Beside = "off" | "whole" | "changed";
/** One of the twenty turns: ten things, there and back. `gpuMs` and `MHz` only from a browser that can tell. */
export type TimedTurn = { name: string; frames: number; seconds: number; longestMs: number; gpuMs: number | null; MHz: number | null };
/** What a stop tells as it times. */
export type Timekeeper = { begin(): void; end(turns: readonly TimedTurn[], lines: readonly string[]): void };

const TURNS = 20, LINES = 10;
/** Whether a set of choices is as it comes. */
export const besideOf = <S extends object>(on: boolean, now: S, comes: Readonly<S>): Beside =>
  !on ? "off" : (Object.keys(comes) as (keyof S)[]).every((k) => now[k] === comes[k]) ? "whole" : "changed";

const hundredths = (n: number) => Math.round(n * 100);
/** What is sent: figures in the order the turns ran, never where somebody stood or looked. */
export function roomReport(o: { test: RoomTest; beside: Beside; ran: Ran; session: "xr" | "xr-emulated"; hz: number | null; turns: readonly TimedTurn[] }, build = runningBuild()) {
  if (!build || !/^[0-9a-f]{32}$/.test(build) || o.turns.length !== TURNS || o.turns.some((t) => !t.frames)) return;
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
    map: "guard" as const,
    hz,
    refreshSource: hz === null ? null : ("session" as const),
    beside: o.beside,
    turns: o.turns.map((t) => [t.frames, hundredths(t.seconds), hundredths(t.longestMs), t.gpuMs === null ? null : hundredths(t.gpuMs), t.gpuMs === null || !t.MHz ? null : Math.round(t.MHz)]),
  };
}
export type RoomReport = NonNullable<ReturnType<typeof roomReport>>;

const KEY = "forge:room-timings";
/** The last run on this device. `nonce`: its report's, where it made one. */
type Last = { at: number; beside: Beside; lines: string[]; nonce?: string; sent?: true };
type All = Partial<Record<RoomTest, Last>>;
function readAll(): All {
  try {
    const all: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return all && typeof all === "object" ? (all as All) : {};
  } catch { return {}; }
}
function readLast(test: RoomTest): Last | undefined {
  const l = readAll()[test];
  return l && Number.isFinite(l.at) && ["off", "whole", "changed"].includes(l.beside) && Array.isArray(l.lines) && l.lines.length === LINES && l.lines.every((x) => typeof x === "string" && x.length < 200) ? l : undefined;
}

export class RoomTiming implements Timekeeper {
  private last: Last | undefined;
  private result: Result | undefined;
  private beside: Beside = "off";
  private inXR = false;
  /** `other`: the name of the other one of the two, and how it stands now. */
  constructor(private readonly kit: WorldKit, private readonly forge: Pick<Forge, "inXR">, private readonly test: RoomTest, private readonly other: { name: string; now(): Beside }) {
    this.last = readLast(test);
    this.result = kept().find((r) => r.body.nonce === this.last?.nonce);
  }
  begin() {
    this.beside = this.other.now();
    this.inXR = this.forge.inXR;
  }
  end(turns: readonly TimedTurn[], lines: readonly string[]) {
    const session = sessionOf(true) as "xr" | "xr-emulated";
    // Half in a headset and half on a screen says nothing of either.
    const body = this.inXR && this.forge.inXR ? roomReport({ test: this.test, beside: this.beside, ran: ranAs(session), session, hz: this.kit.editorXR?.()?.getSession()?.frameRate || null, turns }) : undefined;
    this.result = body && { own: true, body, load: null, state: questUnknown() ? "asks" : sharing.on ? "unconfirmed" : "off" };
    this.last = { at: Date.now(), beside: this.beside, lines: [...lines], ...(body && { nonce: body.nonce }) };
    this.write();
    if (this.result) keep(this.result);
    this.kit.controls.add();
    if (this.result?.state === "unconfirmed") void this.deliver();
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
    if (this.result) return status(this.result).replace(", so save it as a file", "");
    if (this.last?.sent) return "Done and sent. BitPulse has it · " + this.last.nonce!.slice(0, 10);
    // Sent or removed since, under My Worlds.
    if (this.last?.nonce) return "";
    return "On a screen the result only stands here. In a headset it goes to BitPulse by itself.";
  }
  /** When it was, and how the other one stood: what the lines are read by. */
  private head() {
    const { at, beside } = this.last!;
    return "Timed at " + clock(at) + " · " + this.other.name + (beside === "off" ? " off" : beside === "whole" ? " on" : " on, with your own choices");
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
      ...questButtons(id, section, () => none() || this.result?.state !== "asks", (quest) => { named(this.result!, quest); this.kit.controls.add(); if (sharing.on) void this.deliver(); }),
      { id: id + "-send", section, label: () => (this.result?.state === "off" ? "Send this one" : "Send again"), hidden: () => none() || !this.result || !canSend(this.result), act: () => void this.deliver() },
    ];
  }
}
