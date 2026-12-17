import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { generatedLook, getPublicKey, type PlayerSize } from "@nswp/core";
import { createSizeReader, SIZE_READING, sizeBody } from "../src/size-reader.js";
import { drawnAtOwnSize, forgetOwnSize, keepSize, keptSize, setDrawnAtOwnSize, SIZE_KEY } from "../src/own-size.js";
import { arriveWith, currentSettings, resetSettings } from "../src/settings.js";
import { createDocent, resetDocentFiles, setDocentFile } from "../src/docent.js";
import { docentForTests } from "./docent-file.js";

/** A visitor's size (docs/plans/docent-figure.md, phase 2, slice 2): read in a headset, kept, said, drawn eased. */

/** A head and hands, each frame, for `seconds`: `at(t)` gives the eye's height, the head's pitch, and the reach. */
const stand = (reader: ReturnType<typeof createSizeReader>, seconds: number, at: (t: number) => { eye: number; pitch?: number; reach?: number }, start = 0) => {
  const dt = 1 / 60;
  for (let t = start; t < start + seconds; t += dt) {
    const { eye, pitch = 0, reach = 0 } = at(t);
    const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler((pitch * Math.PI) / 180, 0, 0, "YXZ"));
    // The head faces -Z, its left is -X: a hand held straight out to each side from where the Docent's shoulder is
    // (out, down and back of its eye, as its body is scaled), `reach` to the wrist and the grip a hand on.
    const k = sizeBody(eye);
    const shoulderY = eye - SIZE_READING.shoulder.down * k;
    const out = SIZE_READING.shoulder.out * k;
    const back = SIZE_READING.shoulder.back * k;
    const hands: [number, number, number][] | null[] = reach ? [[-out - reach - SIZE_READING.wrist, shoulderY, back], [out + reach + SIZE_READING.wrist, shoulderY, back]] : [null, null];
    reader.sample(eye, [0, eye, 0], turn.toArray() as [number, number, number, number], hands, dt);
  }
  return start + seconds;
};

describe("reading a visitor's size in a headset", () => {
  it("reads nothing for five seconds, then their eye height, and their reach as a person's until a longer one is seen", () => {
    const r = createSizeReader();
    const said: PlayerSize[] = [];
    r.onChange((s) => said.push(s));
    let t = stand(r, 4.5, () => ({ eye: 1.68 }));
    expect(r.size).toBeNull();
    t = stand(r, 1, () => ({ eye: 1.68 }), t);
    expect(said).toEqual([{ eye: 1.68, reach: Math.round(1.68 * SIZE_READING.proportion * 100) / 100, sitting: false }]);
  });
  it("isn't shrunk by a crouch or a look at the floor, nor grown by a moment on tiptoe", () => {
    const r = createSizeReader();
    let t = stand(r, 20, () => ({ eye: 1.7 }));
    // Crouching for ten seconds, looking down for five, and a second on tiptoe.
    t = stand(r, 10, () => ({ eye: 1.1 }), t);
    t = stand(r, 5, () => ({ eye: 1.6, pitch: -50 }), t);
    t = stand(r, 1, () => ({ eye: 1.78 }), t);
    stand(r, 3, () => ({ eye: 1.7 }), t);
    expect(r.size?.eye).toBe(1.7);
  });
  it("reads a long reach, says a change only past 3 cm, and no oftener than every 5 seconds", () => {
    const r = createSizeReader();
    const said: PlayerSize[] = [];
    r.onChange((s) => said.push(s));
    let t = stand(r, 8, () => ({ eye: 1.6, reach: 0.62 }));
    expect(said.at(-1)).toMatchObject({ eye: 1.6, reach: 0.62, sitting: false });
    // A centimetre or two more: nothing said.
    const before = said.length;
    t = stand(r, 10, () => ({ eye: 1.62, reach: 0.62 }), t);
    expect(said.length).toBe(before);
  });
  it("takes a reach long for how low the head is as someone seated, and their standing eye from their reach", () => {
    const r = createSizeReader();
    stand(r, 10, () => ({ eye: 1.15, reach: 0.6 }));
    expect(r.size).toEqual({ eye: Math.round((0.6 / SIZE_READING.proportion) * 100) / 100, reach: 0.6, sitting: true });
  });
  it("begins from a size kept or carried, and replaces it only once a reading differs", () => {
    const r = createSizeReader({ eye: 1.71, reach: 0.6, sitting: false });
    const said: PlayerSize[] = [];
    r.onChange((s) => said.push(s));
    expect(r.size?.eye).toBe(1.71);
    let t = stand(r, 10, () => ({ eye: 1.7, reach: 0.6 }));
    expect(said).toEqual([]);
    t = stand(r, 70, () => ({ eye: 1.5, reach: 0.6 }), t);
    expect(said.at(-1)?.eye).toBe(1.5);
  });
});

describe("a size read only on the frames it reads (sampleWhenDue)", () => {
  it("reads just as one fed every frame, and asks for a frame's readings ten times a second", () => {
    const every = createSizeReader();
    const due = createSizeReader();
    const saidEvery: PlayerSize[] = [];
    const saidDue: PlayerSize[] = [];
    every.onChange((x) => saidEvery.push(x));
    due.onChange((x) => saidDue.push(x));
    let asked = 0;
    // Frames of uneven length, standing, crouching and reaching, as a headset gives them.
    let t = 0;
    let frame = 0;
    while (t < 40) {
      const dt = frame % 7 === 0 ? 1 / 30 : 1 / 72;
      t += dt;
      frame++;
      const eye = t < 15 ? 1.66 : t < 20 ? 1.1 : 1.66;
      const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(t < 25 ? 0 : -0.4, t * 0.1, 0, "YXZ")).toArray() as [number, number, number, number];
      const reach = t > 22 ? 0.72 : 0.5;
      const hands: ([number, number, number] | null)[] = [[-reach - 0.2, eye - 0.25, 0.05], t > 30 ? null : [reach + 0.2, eye - 0.25, 0.05]];
      every.sample(eye, [0, eye, 0], turn, hands, dt);
      due.sampleWhenDue(dt, () => {
        asked++;
        return { eye, head: [0, eye, 0], turn, hands };
      });
    }
    expect(saidEvery.length).toBeGreaterThan(1);
    expect(saidDue).toEqual(saidEvery);
    expect(due.size).toEqual(every.size);
    // At most ten a second over 40 s (a reading waits for the frame past each tenth): not every one of the frames.
    expect(asked).toBeLessThanOrEqual(40 * SIZE_READING.perSecond);
    expect(asked).toBeGreaterThan(30 * SIZE_READING.perSecond);
    expect(asked).toBeLessThan(frame / 5);
  });
});

describe("'Drawn at my own size'", () => {
  const kept = new Map<string, string>();
  beforeEach(() => {
    kept.clear();
    (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
    resetSettings();
    forgetOwnSize();
  });
  afterEach(() => {
    delete (globalThis as { localStorage?: unknown }).localStorage;
    resetSettings();
    forgetOwnSize();
  });
  it("is on to start with; the size is kept on this device under its name, and goes with them to their client", () => {
    expect(drawnAtOwnSize()).toBe(true);
    keepSize({ eye: 1.66, reach: 0.58, sitting: false });
    expect(JSON.parse(kept.get(SIZE_KEY)!)).toEqual({ eye: 1.66, reach: 0.58, sitting: false });
    expect(currentSettings().size).toEqual({ eye: 1.66, reach: 0.58, sitting: false });
  });
  it("turned off, forgets the size here, keeps nothing, and says so to the client", () => {
    keepSize({ eye: 1.66, reach: 0.58, sitting: false });
    setDrawnAtOwnSize(false);
    expect([keptSize(), kept.has(SIZE_KEY), kept.get("nswp:own-size")]).toEqual([null, false, "off"]);
    expect(currentSettings()).toMatchObject({ size: "", ownSize: false });
  });
  it("starts from what the visitor's client said, where it said one", () => {
    arriveWith({ size: { eye: 1.81, reach: 0.63, sitting: false } });
    forgetOwnSize();
    expect(keptSize()).toEqual({ eye: 1.81, reach: 0.63, sitting: false });
  });
});

describe("a member's size, in a room", () => {
  const WORLD = "https://world.example/";
  const key = (n: number) => sha256(utf8ToBytes(`nswp room size test key ${n}`));
  type Member = import("../src/room.js").Member;
  let RoomSession: typeof import("../src/room.js").RoomSession;
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"] });
    vi.stubGlobal("location", { origin: "https://world.example", pathname: "/" });
    vi.stubGlobal("RTCPeerConnection", class {
      connectionState = "connected";
      signalingState = "stable";
      close() {}
      getTransceivers() { return []; }
    });
    ({ RoomSession } = await import("../src/room.js"));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const room = () => {
    const s = new RoomSession({ world: WORLD, relays: [] });
    const sizes: (PlayerSize | null)[] = [];
    s.on("size", (_m: Member, size: PlayerSize | null) => sizes.push(size));
    const internals = s as unknown as { createPeer(pubkey: string): { member: Member }; wirePoseChannel(peer: unknown, ch: unknown): void };
    const arrive = (n: number) => {
      const peer = internals.createPeer(getPublicKey(key(100 + n)));
      const sent: string[] = [];
      const ch: Record<string, unknown> = { readyState: "open", send: (t: string) => void sent.push(t) };
      internals.wirePoseChannel(peer, ch);
      (ch.onopen as () => void)();
      return { member: peer.member, sent, say: (text: string) => (ch.onmessage as (e: { data: string }) => void)({ data: text }) };
    };
    return { s, sizes, arrive };
  };
  it("is taken as said, at most once a second; anything unreadable is ignored; `size:` is none", () => {
    const r = room();
    const ada = r.arrive(1);
    ada.say("size:1.62,0.59,0");
    expect(ada.member.size).toEqual({ eye: 1.62, reach: 0.59, sitting: false });
    ada.say("size:1.70,0.59,0");
    expect(ada.member.size?.eye).toBe(1.62);
    vi.advanceTimersByTime(1100);
    ada.say("size:1.70,0.59,0");
    expect(ada.member.size?.eye).toBe(1.7);
    vi.advanceTimersByTime(1100);
    ada.say("size:9.00,0.59,0");
    expect(ada.member.size?.eye).toBe(1.7);
    ada.say("size:");
    expect(ada.member.size).toBeUndefined();
    expect(r.sizes.at(-1)).toBeNull();
  });
  it("is said by this visitor to everyone, a few times, and to anyone who comes in later", () => {
    const r = room();
    const ben = r.arrive(2);
    r.s.setSize({ eye: 1.8, reach: 0.64, sitting: false });
    expect(ben.sent).toContain("size:1.80,0.64,0");
    const cal = r.arrive(3);
    expect(cal.sent).toContain("size:1.80,0.64,0");
    r.s.setSize(null);
    expect(ben.sent.at(-1)).toBe("size:");
  });
});

describe("a Docent growing to a size a room said", () => {
  afterEach(() => resetDocentFiles());
  it("eases from the standard Docent at 2 cm a second, never at a jump", async () => {
    const file = await docentForTests();
    setDocentFile(file.scene, file.animations, undefined, file.extras);
    const d = createDocent(generatedLook("size test"));
    await d.ready;
    d.head.position.set(0, 1.6, 0);
    d.setSize({ eye: 1.7, reach: 0.6, sitting: false }, { ease: true });
    expect(d.size?.eye).toBe(1.6);
    for (let i = 0; i < 60; i++) d.step(1 / 60);
    expect(d.size!.eye).toBeCloseTo(1.62, 3);
    for (let i = 0; i < 60 * 5; i++) d.step(1 / 60);
    expect(d.size).toEqual({ eye: 1.7, reach: 0.6, sitting: false });
  });
});
