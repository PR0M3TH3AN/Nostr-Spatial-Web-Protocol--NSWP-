import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import type { Trip } from "./speed-measure.js";

// One fresh handle per attempt. Start installs the test. Stop requests cleanup.
// Settle finished only after releasing the scene and recording any receipt.
export type SpeedStep = {
  start(): void;
  stop(): void;
  readonly finished: Promise<Reading>;
};
export type StepContext = { kit: WorldKit; forge: Forge; trip: Trip };
export type StepFactory = (context: StepContext) => SpeedStep | Promise<SpeedStep>;
type Entry = readonly [label: string, seconds: number, create?: StepFactory];

export async function runStep(test: SpeedStep, signal: AbortSignal): Promise<Reading> {
  if (signal.aborted) return {outcome:"interrupted", note:"Stopped here"};
  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    test.stop();
  };
  signal.addEventListener("abort",stop,{once:true});
  try {
    test.start();
    return await test.finished;
  } catch (error) {
    stop();
    throw error;
  } finally {
    signal.removeEventListener("abort",stop);
  }
}

// This journal belongs to the device, never a recipe or a BitPulse report.
// Include only fixed part names, timings, local counts and delivery receipts.
export type Counts = { geometries: number; textures: number; programs: number };
export const parts = {
  map: ["Current view", 35],
  sky: ["Sky on and off", 36, async context => (await import("./speed-sky.js")).skyStep(context)],
  lamps: ["Guard room · lamp shadows", 0],
  effects: ["Guard room · evening light", 150],
  surfaces: ["Guard room · wall detail", 0],
  fern: ["Fern Falls · trees", 45],
  detail: ["Fern Falls · distant trees", 36],
  grass: ["Fern Falls · grass", 70],
  bell: ["Bellwater", 105],
  order: ["Drawing order", 135],
  fires: ["Fires · ground and trees", 140],
  walls: ["Fires · walls and cover", 100],
  shadows: ["Sun shadows · two worlds", 265],
  palm: ["Palm Bay", 135],
  sea: ["Palm Bay · leaves and sea", 195],
  house: ["Building a house", 155],
} as const satisfies Record<string,Entry>;
export type Part = keyof typeof parts;
export const factoryFor = (key: Part) => (parts[key] as Entry)[2];
export type Mode = "desk" | "headset" | "bitbrowser";
export const plan = (mode: Mode) => (Object.keys(parts) as Part[]).filter(key =>
  mode === "bitbrowser" || !(["order","fires","walls","shadows","sea"] as Part[]).includes(key));
export const timeLeft = (queue: Part[], mode: Mode, walls = false) => {
  const seconds = (key:Part) => mode === "desk" && (key === "bell" || key === "palm") ? 36 :
    key === "surfaces" && walls ? 150 : parts[key][1];
  const minutes = Math.max(1,Math.ceil(queue.reduce((n,key) => n + seconds(key), 0) / 60));
  return "about " + minutes + (minutes === 1 ? " minute" : " minutes");
};
export type Reading = { outcome: "done" | "skipped" | "interrupted"; note: string; nonce?: string; sent?: boolean };
type Attempt = Reading & { key: Part; before?: Counts; after?: Counts };
export type Journal = {
  run: string; mode: Mode; queue: Part[]; started?: Part; before?: Counts;
  attempts: Attempt[]; finished?: "done" | "stopped";
};
export const speedKey = "forge:speed-run:1";
type Device = Pick<Storage,"getItem"|"setItem">;
type Lane = (work: () => Promise<void>) => Promise<void>;
export const exclusive: Lane = async work => {
  if (!navigator.locks) throw Error("This browser can't keep two tests apart. Use a secure page in a recent browser.");
  await navigator.locks.request(speedKey, { ifAvailable: true }, async lock => {
    if (!lock) throw Error("Speed tests are already running in another tab.");
    await work();
  });
};
const storageError = "Can't save progress on this device. Make room or allow local storage, then try again.";
function record(j: Journal, reading: Reading, after?: Counts) {
  const key = j.queue.shift()!;
  if (reading.outcome === "interrupted" && !j.attempts.some(a => a.key === key)) j.queue.push(key);
  // A test may return more data than the journal accepts. Store the
  // summary and receipt only so the next visit can still read the run.
  const {outcome,note,nonce} = reading;
  j.attempts.push({outcome, ...(typeof reading.sent === "boolean" && outcome === "done" ? {sent:reading.sent} : {}), note:note.slice(0,240), nonce:nonce?.slice(0,64), key, before:j.before, after});
  delete j.started;
  delete j.before;
  if (!j.queue.length) j.finished = "done";
}
export function readJournal(device: Device): Journal | undefined {
  let value;
  try { value = device.getItem(speedKey); } catch { throw Error(storageError); }
  if (!value || value.length > 32000) return;
  try {
    const j = JSON.parse(value) as Journal;
    if (!["desk","headset","bitbrowser"].includes(j.mode) || typeof j.run !== "string" || j.run.length > 64 ||
        !Array.isArray(j.attempts) || j.attempts.length > 2 * Object.keys(parts).length ||
        !Array.isArray(j.queue) || (j.finished && !["done","stopped"].includes(j.finished))) return;
    // Replay the decisions. A partial or obsolete list must never schedule arbitrary work.
    const probe: Journal = { run: j.run, mode: j.mode, queue: plan(j.mode), attempts: [] };
    for (const a of j.attempts) {
      if (a.key !== probe.queue[0] || !Object.hasOwn(parts,a.key) || typeof a.note !== "string" || a.note.length > 240 ||
          !["done","skipped","interrupted"].includes(a.outcome)) return;
      record(probe,a);
    }
    if (JSON.stringify(probe.queue) !== JSON.stringify(j.queue) || (j.started && (j.finished || j.started !== j.queue[0])) ||
        (j.finished === "done") !== !j.queue.length) return;
    return j;
  } catch { return; }
}
export type Runner = {
  measure(key: Part, signal: AbortSignal): Promise<Reading>;
  counts(): Counts | undefined;
  update(state: Journal): void;
};
export class SpeedRun {
  private controller?: AbortController;
  private suspended = false;
  suspend() { if (this.controller && !this.controller.signal.aborted) { this.suspended = true; this.controller.abort(); } }
  get busy() { return !!this.controller; }
  stop() { this.controller?.abort(); }
  constructor(private device: Device, private lane: Lane, private runner: Runner) {}
  async begin(mode: Mode, resume?: Journal, abandon = false, prepare?: () => Promise<void>) {
    if (this.busy) return;
    this.suspended = false;
    const controller = this.controller = new AbortController();
    try {
      await this.lane(async () => {
        // Re-read under the cross-tab lock. Two arrivals can have seen the very same prompt.
        const previous = readJournal(this.device);
        if (resume ? !previous || previous.finished || JSON.stringify(previous) !== JSON.stringify(resume) :
          previous && !previous.finished) throw Error("The test changed in another tab. Open Speed tests again.");
        const j: Journal = resume && previous ? previous : { mode, run: crypto.randomUUID(), queue: plan(mode), attempts: [] };
        if (!abandon && j.mode !== mode) throw Error("Return to the same browser and " + (j.mode === "desk" ? "leave VR" : "enter VR") + " to go on.");
        if (!abandon && !controller.signal.aborted) await prepare?.();
        if (controller.signal.aborted) return;
        const save = () => {
          try { this.device.setItem(speedKey, JSON.stringify(j)); } catch { throw Error(storageError); }
          this.runner.update(j);
        };
        if (j.started) record(j,{ outcome: "interrupted", note: "Stopped here" });
        if (abandon) controller.abort();
        while (j.queue.length && !controller.signal.aborted) {
          const key = j.started = j.queue[0];
          j.before = this.runner.counts();
          save();
          let reading: Reading;
          try { reading = await this.runner.measure(key, controller.signal); }
          catch { reading = { outcome: "interrupted", note: "Couldn't finish" }; }
          if (controller.signal.aborted && reading.outcome !== "done") break;
          record(j,reading,this.runner.counts());
          save();
        }
        // Hidden tabs and headset removal can stop the frame clock. Keep
        // the checkpoint intact so the wearer can resume after returning.
        if (this.suspended) return;
        if (j.queue.length) {
          delete j.started;
          delete j.before;
          j.finished = "stopped";
        }
        save();
      });
    } finally { this.controller = undefined; }
  }
}
