import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Keyboard } from "../src/keyboard.js";
import { createKeyboard, KEYS_LATE, setKeysSayOfPage } from "../src/keyboard-late.js";
import type { Voice } from "../src/speech.js";

const voice = { state: "idle", source: null, subscribe: () => () => {}, cancel() {} } as unknown as Voice;

/** The keys' file, coming when the test says so, and what was asked of the keys in it. */
function late(o: { session?: () => XRSession | null } = {}) {
  const said: string[] = [];
  const back: string[] = [];
  setKeysSayOfPage((line) => said.push(line), (line) => back.push(line));
  const heard: unknown[][] = [];
  const loads: { ok: () => Promise<void>; fail: () => Promise<void> }[] = [];
  let answer: (text: string | null) => void = () => {};
  const inner = new Proxy({} as Keyboard, {
    get: (_, name: string) => {
      if (name === "open" || name === "isLive" || name === "inMenu") return true;
      return (...a: unknown[]) => {
        heard.push([name, ...a]);
        if (name === "ask") return new Promise((ok) => (answer = ok));
      };
    },
  });
  const made: unknown[] = [];
  const load = () =>
    new Promise<{ createKeys: (o: unknown) => Keyboard }>((ok, no) => {
      loads.push({
        ok: async () => void (ok({ createKeys: (x) => (made.push(x), inner) }), await vi.advanceTimersByTimeAsync(0)),
        fail: async () => void (no(new Error("gone")), await vi.advanceTimersByTimeAsync(0)),
      });
    });
  const scene = new THREE.Scene();
  const keyboard = createKeyboard({ scene, camera: new THREE.PerspectiveCamera(), voice, ...o }, load as never);
  return { keyboard, scene, said, back, heard, loads, made, answer: (t: string | null) => answer(t) };
}

/** What a promise came to, "waits" while it hasn't. */
async function now<T>(p: Promise<T>): Promise<T | "waits"> {
  let got: T | "waits" = "waits";
  void p.then((v) => (got = v));
  await vi.advanceTimersByTimeAsync(0);
  return got;
}

describe("the keyboard before its keys have come", () => {
  beforeEach(() => void vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] }));
  afterEach(() => void vi.useRealTimers());

  it("fetches nothing on a flat screen, and fetches the keys as a headset's session is there", async () => {
    let session: XRSession | null = null;
    const w = late({ session: () => session });
    for (let t = 0; t < 5; t++) w.keyboard.update(t);
    expect(w.loads.length).toBe(0);
    session = {} as XRSession;
    for (let t = 5; t < 9; t++) w.keyboard.update(t);
    expect(w.loads.length).toBe(1);
    await w.loads[0]!.ok();
    w.keyboard.update(9);
    expect(w.heard).toEqual([["update", 9]]);
    // The same place in the scene and the same voice, before and after.
    expect(w.made[0]).toMatchObject({ group: w.keyboard.group, voice });
    expect(w.said).toEqual([]);
  });

  it("keeps the first asking and answers it when they are here", async () => {
    const w = late();
    const words = { title: "Search" };
    const text = w.keyboard.ask(words);
    expect([w.keyboard.open, w.keyboard.pick(new THREE.Raycaster()), w.keyboard.boards(), w.keyboard.info().open]).toEqual([false, null, [], false]);
    expect(await now(text)).toBe("waits");
    await w.loads[0]!.ok();
    expect(w.heard).toEqual([["ask", words]]);
    expect(await now(text)).toBe("waits");
    w.answer("owl");
    expect(await now(text)).toBe("owl");
    expect(w.said).toEqual([]);
  });

  it("says so where they take a moment", async () => {
    const w = late();
    void w.keyboard.ask({ title: "Search" });
    await vi.advanceTimersByTimeAsync(KEYS_LATE.slowMs - 1);
    expect(w.said).toEqual([]);
    await vi.advanceTimersByTimeAsync(2);
    expect(w.said).toEqual([KEYS_LATE.coming]);
  });

  it("says so where they don't come, and the next press asks again; frames never do", async () => {
    const w = late({ session: () => ({}) as XRSession });
    const first = w.keyboard.ask({ title: "Search" });
    await w.loads[0]!.fail();
    expect([await now(first), w.said]).toEqual([null, [KEYS_LATE.failed]]);
    for (let t = 0; t < 50; t++) w.keyboard.update(t);
    expect(w.loads.length).toBe(1);
    void w.keyboard.ask({ title: "Search" });
    await w.loads[1]!.ok();
    expect(w.heard.map((h) => h[0])).toEqual(["ask"]);
  });

  it("fetched ahead and failed, it says nothing: nobody asked", async () => {
    const w = late({ session: () => ({}) as XRSession });
    w.keyboard.update(0);
    await w.loads[0]!.fail();
    await vi.advanceTimersByTimeAsync(KEYS_LATE.slowMs * 2);
    expect(w.said).toEqual([]);
  });

  it("the last asking counts, the one before is answered at once", async () => {
    const w = late();
    const first = w.keyboard.ask({ title: "Search" });
    const second = { title: "Write" };
    void w.keyboard.ask(second);
    expect(await now(first)).toBe(null);
    await w.loads[0]!.ok();
    expect([w.loads.length, w.heard]).toEqual([1, [["ask", second]]]);
  });

  it("doesn't come up for a field out of sight by then, nor for a press long ago", async () => {
    const w = late();
    let there = true;
    const on = { write() {}, keys: null, get there() { return there; } };
    const text = w.keyboard.ask({ title: "Search", on });
    there = false;
    await w.loads[0]!.ok();
    expect([await now(text), w.heard, w.said]).toEqual([null, [], []]);

    const x = late();
    const old = x.keyboard.ask({ title: "Search" });
    await vi.advanceTimersByTimeAsync(KEYS_LATE.keptMs + 1);
    await x.loads[0]!.ok();
    expect([await now(old), x.heard, x.said]).toEqual([null, [], [KEYS_LATE.coming, KEYS_LATE.ready]]);
  });

  it("a terminal's keys come for as long as it waits for them, and not after it is closed", async () => {
    const w = late();
    const onClose = vi.fn();
    const l = { title: "Typing", onKey() {}, onClose };
    w.keyboard.live(l);
    expect(w.keyboard.isLive).toBe(true);
    await vi.advanceTimersByTimeAsync(KEYS_LATE.keptMs * 2);
    await w.loads[0]!.ok();
    expect(w.heard).toEqual([["live", l]]);

    const x = late();
    x.keyboard.live(l);
    x.keyboard.closeLive();
    expect([x.keyboard.isLive, onClose.mock.calls.length]).toEqual([false, 1]);
    await x.loads[0]!.ok();
    await vi.advanceTimersByTimeAsync(KEYS_LATE.slowMs * 2);
    expect([x.heard, x.said]).toEqual([[], []]);
  });

  it("put away or thrown away while they come, nothing comes up", async () => {
    const w = late();
    const text = w.keyboard.ask({ title: "Search" });
    w.keyboard.cancel();
    expect(await now(text)).toBe(null);
    await w.loads[0]!.ok();
    expect(w.heard).toEqual([]);

    const x = late();
    const gone = x.keyboard.ask({ title: "Search" });
    x.keyboard.dispose();
    expect([await now(gone), x.scene.children.length]).toEqual([null, 0]);
    await x.loads[0]!.ok();
    expect(x.made).toEqual([]);
  });

  it("takes its line back as the keys come, and as nobody waits any more; one never said isn't taken back", async () => {
    const w = late();
    void w.keyboard.ask({ title: "Search" } as never);
    await vi.advanceTimersByTimeAsync(KEYS_LATE.slowMs + 50);
    expect([w.said, w.back]).toEqual([[KEYS_LATE.coming], []]);
    await w.loads[0]!.ok();
    expect(w.back).toEqual([KEYS_LATE.coming]);

    const x = late();
    void x.keyboard.ask({ title: "Search" } as never);
    await vi.advanceTimersByTimeAsync(KEYS_LATE.slowMs + 50);
    x.keyboard.cancel();
    expect(x.back).toEqual([KEYS_LATE.coming]);

    const quick = late();
    void quick.keyboard.ask({ title: "Search" } as never);
    await quick.loads[0]!.ok();
    await vi.advanceTimersByTimeAsync(KEYS_LATE.slowMs + 50);
    expect([quick.said, quick.back]).toEqual([[], []]);
  });
});
