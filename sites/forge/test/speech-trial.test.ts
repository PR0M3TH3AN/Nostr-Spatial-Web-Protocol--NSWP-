import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { UiAction } from "../../../packages/sdk/src/ui/model.js";

let found: (l: unknown) => void;
vi.mock("../../../packages/sdk/src/listen-headset.js", () => ({ onHeadsetListener: (fn: (l: unknown) => void) => void (found = fn) }));
const { offerSpeechTrial } = await import("../src/speech-trial.js");

let frames: ((now: number) => void)[] = [];
let signal: (name: string) => void;
let events: Record<string, () => void> = {};
let items: UiAction[] = [];
let section = "view";
let trial: { state: string; away: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn>; forget: ReturnType<typeof vi.fn>; frame: ReturnType<typeof vi.fn>; rows(): UiAction[] };
let hidden: Record<"page" | "session", () => void>;
const session = { visibilityState: "visible", requestAnimationFrame: (f: (now: number) => void) => void frames.push(f), addEventListener: (_: string, fn: () => void) => void (hidden.session = fn) };
const xr = { isPresenting: true, getSession: () => (xr.isPresenting ? session : null), addEventListener: (name: string, fn: () => void) => void (events[name] = fn) };
const kit = {
  editorXR: () => xr,
  headsetSection: () => section,
  controls: {
    add: (...more: UiAction[]) => void items.push(...more),
    remove: (id: string) => void (items = items.filter((i) => i.id !== id)),
    onSignal: (fn: typeof signal) => void (signal = fn),
    say: vi.fn(),
  },
} as unknown as Parameters<typeof offerSpeechTrial>[0];
const shown = () => items.filter((i) => !(typeof i.hidden === "function" ? i.hidden() : i.hidden)).map((i) => (typeof i.label === "function" ? i.label() : i.label));
const press = async () => {
  void items[0]!.act("");
  await new Promise((done) => setTimeout(done));
};
const frame = (now: number) => frames.splice(0).forEach((f) => f(now));
let changed: () => void;
let canSave: () => boolean;
const load = vi.fn(async () => ({ createSpeakTrial: (o: { onChange(): void; canSave(): boolean }) => ((changed = o.onChange), (canSave = o.canSave), trial) }) as never);

beforeEach(() => {
  frames = [];
  events = {};
  items = [];
  section = "view";
  xr.isPresenting = true;
  load.mockClear();
  vi.stubGlobal("window", { requestAnimationFrame: (f: (now: number) => void) => void frames.push(f) });
  hidden = { page() {}, session() {} };
  session.visibilityState = "visible";
  vi.stubGlobal("document", { hidden: false, addEventListener: (_: string, fn: () => void) => void (hidden.page = fn) });
  trial = {
    state: "idle",
    away: vi.fn(() => void (trial.state = "done")),
    stop: vi.fn(),
    forget: vi.fn(() => void (trial.state = "idle")),
    frame: vi.fn(),
    rows: () => [{ id: "speak-trial-start", section: "view", label: "Start reading", act() {} }],
  };
  offerSpeechTrial(kit, load);
});
afterEach(() => vi.unstubAllGlobals());

it("is one row, only where the headset can listen, and fetches and runs nothing before the press", async () => {
  expect(shown()).toEqual([]);
  found({});
  expect(shown()).toEqual(["Speech trial · about 2 minutes", "Nothing leaves the headset without a press."]);
  expect(load).not.toHaveBeenCalled();
  expect(frames).toHaveLength(0);
  await press();
  expect(load).toHaveBeenCalledTimes(1);
  // No file can be saved from inside VR, and one can as soon as they have left it.
  expect(canSave()).toBe(false);
  xr.isPresenting = false;
  expect(canSave()).toBe(true);
  xr.isPresenting = true;
  expect(shown()).toEqual(["Close the speech trial", "Start reading"]);
  frame(100);
  frame(114);
  expect(trial.frame).toHaveBeenCalledExactlyOnceWith(0.014);
  await press();
  expect(trial.forget).toHaveBeenCalledTimes(1);
  frame(128);
  expect(frames).toHaveLength(0);
  expect(shown()).toHaveLength(2);
});

it("says that the microphone is on, and lets go of it when they open another panel, close the menu or leave VR", async () => {
  found({});
  await press();
  const reading = () => {
    trial.state = "reading";
    trial.away.mockClear();
    section = "view";
  };
  reading();
  expect(shown()[0]).toBe("The microphone is on · close the speech trial");
  frame(1);
  expect(trial.away).not.toHaveBeenCalled();
  section = "people";
  frame(2);
  expect(trial.away).toHaveBeenCalledTimes(1);
  for (const name of ["menuClose", "menuTab"]) {
    reading();
    signal(name);
    expect(trial.away).toHaveBeenCalledTimes(1);
  }
  reading();
  xr.isPresenting = false;
  events.sessionend!();
  expect(trial.away).toHaveBeenCalledTimes(1);
  expect(trial.stop).toHaveBeenCalledTimes(1);
  // The headset's frames are over: the page's own carry on, once each.
  frame(3);
  expect(frames).toHaveLength(1);
});

it("lets go of the microphone with no frame when the headset is taken off or the page is hidden", async () => {
  found({});
  await press();
  const hide = (how: "page" | "session", on: boolean) => {
    if (how === "page") (document as { hidden: boolean }).hidden = on;
    else session.visibilityState = on ? "hidden" : "visible";
    hidden[how]();
  };
  for (const how of ["page", "session"] as const) {
    trial.state = "reading";
    trial.away.mockClear();
    hide(how, false);
    expect(trial.away).not.toHaveBeenCalled();
    hide(how, true);
    expect(trial.away).toHaveBeenCalledTimes(1);
    // The browser's own question for the microphone may cover the page. Still covered as the reading begins, it ends.
    trial.state = "opening";
    trial.away.mockClear();
    hidden[how]();
    expect(trial.away).not.toHaveBeenCalled();
    trial.state = "reading";
    changed();
    expect(trial.away).toHaveBeenCalledTimes(1);
    hide(how, false);
  }
  // A headset entered later is watched too.
  hidden.session = () => {};
  events.sessionstart!();
  trial.state = "reading";
  trial.away.mockClear();
  hide("session", true);
  expect(trial.away).toHaveBeenCalledTimes(1);
});

it("says so when its code can't be fetched, and can be pressed again", async () => {
  found({});
  load.mockRejectedValueOnce(new Error("offline"));
  await press();
  expect(kit.controls.say).toHaveBeenCalledWith("The speech trial couldn't be opened. Try again.");
  expect(shown()[0]).toBe("Speech trial · about 2 minutes");
  await press();
  expect(shown()[0]).toBe("Close the speech trial");
});
