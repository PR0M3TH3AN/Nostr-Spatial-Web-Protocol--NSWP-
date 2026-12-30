import { describe, expect, it, vi } from "vitest";
import { factoryFor, runStep, type Reading, plan, readJournal, SpeedRun, speedKey, type Journal, type Part, type Runner } from "../src/speed-run.js";

const counts = () => ({ geometries: 20, textures: 2, programs: 3 });
const done = async () => ({ outcome: "done" as const, note: "Sent" });
function fixture() {
  let value = "", held = false;
  const device = {
    getItem: (key: string) => key === speedKey ? value : null,
    setItem(key: string, text: string) { expect(key).toBe(speedKey); value = text; },
  };
  const lane = async (work: () => Promise<void>) => {
    if (held) throw Error("Another tab");
    held = true;
    try { await work(); } finally { held = false; }
  };
  const runner = (measure: Runner["measure"]) => new SpeedRun(device,lane,{ measure, counts, update() {} });
  const read = () => readJournal(device)!;
  const crash = async (part: Part, resume?: Journal) => {
    // Snapshot the storage image seen by a new process after an abrupt exit.
    let snapshot = "";
    await runner(async key => {
      if (key === part && !snapshot) snapshot = value;
      return done();
    }).begin("bitbrowser",resume);
    value = snapshot;
    expect(read().started).toBe(part);
    return read();
  };
  return { read, device, runner, crash };
}
const route = plan("bitbrowser");
describe("the automatic speed test", () => {
  it.each(route)("continues from a crash at %s, tries it last and stops after two", async part => {
    const { crash, read, runner } = fixture();
    const first = await crash(part);
    expect(first.before).toEqual(counts());
    const second = await crash(part,first);
    expect(second.queue).toEqual([part]);
    expect(second.attempts.map(a => a.key)).toEqual(route);
    expect(second.attempts.filter(a => a.key !== part).every(a => a.after?.textures === 2)).toBe(true);
    const measure = vi.fn(done);
    await runner(measure).begin("bitbrowser",second);
    expect(measure).not.toHaveBeenCalled();
    expect(read().finished).toBe("done");
    expect(read().attempts.filter(a => a.note === "Stopped here")).toHaveLength(2);
  });
  it("rejects two tabs, repeated presses and a stale second arrival", async () => {
    const { crash, runner, read } = fixture();
    const before = await crash("bell");
    const measure = vi.fn(done);
    const mine = runner(measure), other = runner(measure);
    const going = mine.begin("bitbrowser",before);
    await mine.begin("bitbrowser",before);
    await expect(other.begin("bitbrowser",before)).rejects.toThrow(/tab/);
    await going;
    await expect(other.begin("bitbrowser",before)).rejects.toThrow(/changed/);
    expect(measure).toHaveBeenCalledTimes(before.queue.length);
    expect(read().attempts.at(-1)?.key).toBe("bell");
  });
  it("refuses to start if storage is full", async () => {
    const { device, runner } = fixture();
    device.setItem = () => { throw Error("Quota"); };
    const start = vi.fn(done);
    await expect(runner(start).begin("desk")).rejects.toThrow(/save progress/);
    expect(start).not.toHaveBeenCalled();
  });
  it("keeps going offline and records each outbox receipt before the next call", async () => {
    const { runner, read } = fixture();
    let n = 0;
    await runner(async key => {
      expect(read().started).toBe(key);
      expect(read().attempts.length).toBe(n++);
      return { outcome:"done", note:"Waiting to send", nonce: String(n) };
    }).begin("desk");
    expect(read().attempts.map(a => a.key)).toEqual(plan("desk"));
    expect(read().attempts.every(a => a.nonce)).toBe(true);
  });
  it("honors Stop, with no retry or crash prompt", async () => {
    const { runner, read } = fixture();
    const active = runner(async (_,signal) => {
      active.stop();
      expect(signal.aborted).toBe(true);
      return { outcome:"interrupted", note:"Stopped" };
    });
    await active.begin("headset");
    expect(read().finished).toBe("stopped");
    expect(read().started).toBeUndefined();
    expect(read().attempts).toHaveLength(0);
  });
  it("does not trust unknown or repeated steps in device storage", () => {
    const { device, read } = fixture();
    device.setItem(speedKey,JSON.stringify({mode:"desk",run:"x",queue:["map","map"],attempts:[]}));
    expect(read()).toBeUndefined();
    device.setItem(speedKey,"{");
    expect(read()).toBeUndefined();
  });
});

it("suspends on headset removal without discarding the remaining steps", async () => {
  const {read,runner} = fixture();
  const mine = runner(async (_key,signal) => {
    mine.suspend();
    expect(signal.aborted).toBe(true);
    return {outcome:"interrupted",note:"Paused"};
  });
  await mine.begin("headset");
  const paused=read();
  expect(paused.started).toBe("map");
  expect(paused.finished).toBeUndefined();
  expect(paused.queue).toEqual(plan("headset"));
  const other=runner(done);
  await expect(other.begin("desk",paused)).rejects.toThrow(/enter VR/);
  await other.begin("headset",paused);
  expect(read().attempts.at(-1)?.key).toBe("map");
  expect(read().finished).toBe("done");
});

it("leaves progress and the world untouched if draft verification refuses", async () => {
  const {read,runner} = fixture();
  const measure=vi.fn(done);
  await expect(runner(measure).begin("desk",undefined,false,async()=>{ throw Error("Save first"); })).rejects.toThrow("Save first");
  expect(read()).toBeUndefined();
  expect(measure).not.toHaveBeenCalled();
});

it("starts the registered sky test through the same handle as a new test", async () => {
  const make = factoryFor("sky")!;
  const test = await make({forge:{blockout:{state:{},skyState:{}}}} as never);
  const signal = new AbortController();
  await expect(runStep(test,signal.signal)).resolves.toEqual({outcome:"skipped",note:"No open sky here"});
  expect(plan("desk").slice(0,2)).toEqual(["map","sky"]);
});

it("stops the active test once and waits for its cleanup before releasing the runner", async () => {
  const {read,runner}=fixture();
  let finish!: (reading:Reading) => void;
  const finished = new Promise<Reading>(resolve=>{ finish=resolve; });
  let began!: () => void;
  const started = new Promise<void>(resolve=>{ began=resolve; });
  const test={start:vi.fn(began),stop:vi.fn(),finished};
  const mine=runner((_key,signal)=>runStep(test,signal));
  const route=mine.begin("desk");
  await started;
  expect(read().started).toBe("map");
  mine.stop(); mine.stop();
  await Promise.resolve();
  expect(mine.busy).toBe(true);
  expect(test.start).toHaveBeenCalledOnce();
  expect(test.stop).toHaveBeenCalledOnce();
  finish({outcome:"interrupted",note:"Stopped"});
  await route;
  expect(read().finished).toBe("stopped");
  expect(read().attempts).toEqual([]);
});

it("does not start after cancellation or stop a finished test",async()=>{
  const controller=new AbortController();
  const test={start:vi.fn(),stop:vi.fn(),finished:done()};
  await expect(runStep(test,controller.signal)).resolves.toEqual(await done());
  controller.abort();
  await expect(runStep(test,controller.signal)).resolves.toMatchObject({outcome:"interrupted"});
  expect(test.start).toHaveBeenCalledOnce();
  expect(test.stop).not.toHaveBeenCalled();
});

it("cancels a broken step and continues with a readable checkpoint",async()=>{
  const {runner,read}=fixture();
  const test={start:vi.fn(),stop:vi.fn(),finished:done()};
  await runner(async (key,signal)=>{
    if (key==="sky") {
      test.finished=Promise.reject(Error("Dropped frame clock"));
      return runStep(test,signal);
    }
    return {outcome:"done",note:"a".repeat(400),rawSample:"not for storage"};
  }).begin("desk");
  expect(test.stop).toHaveBeenCalledTimes(2);
  const j=read();
  expect(j.finished).toBe("done");
  expect(j.attempts[0].note).toHaveLength(240);
  expect(j.attempts[0]).not.toHaveProperty("rawSample");
  expect(j.attempts.at(-1)?.key).toBe("sky");
  expect(j.attempts.at(-1)?.outcome).toBe("interrupted");
});
