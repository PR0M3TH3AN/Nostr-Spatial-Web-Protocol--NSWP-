/** Speech into words with nothing said twice (listen.ts, listen-headset.ts, and the Speak key in speech.ts). */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clipEnd, clipListener, hearWith, HEARD_RATE, LISTEN_WAITS, soundTo16k, type HeardEnd, type HeardWords, type Listener } from "../src/listen.js";
import { headsetListener } from "../src/listen-headset.js";
import { createRoomMic, setSpeakRoomOfPage } from "../src/speak-room.js";
import { createVoice, type SpeakRoom } from "../src/speech.js";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);
/** Loud sound whose samples say where they are: 1, 2, 3 … thousands, so that what was given can be read back. */
const second = (n: number) => new Int16Array(HEARD_RATE).fill(1000 * (n + 1));

/** A listener the test speaks for. */
const stand = (name: string, stays: Listener["stays"], ready: Awaited<ReturnType<Listener["ready"]>> | "never" = { is: "yes" }) => {
  const runs: { given: number[]; finished: boolean; cancelled: boolean; words(w: HeardWords): void; end(e: HeardEnd): void; names?: readonly string[] }[] = [];
  const listener: Listener = {
    name,
    stays,
    ready: () => (ready === "never" ? new Promise(() => {}) : Promise.resolve(ready)),
    start(o) {
      const run = { given: [] as number[], finished: false, cancelled: false, words: o.onWords, end: o.onEnd, ...(o.names ? { names: o.names } : {}) };
      runs.push(run);
      return { give: (s) => void run.given.push(...s), finish: () => void (run.finished = true), cancel: () => void (run.cancelled = true) };
    },
  };
  return { listener, runs };
};
const hear = (...listeners: Listener[]) => {
  const got = { text: [] as string[], open: "", done: [] as boolean[], failed: [] as (string | null)[], by: [] as string[] };
  const h = hearWith({ listeners: () => listeners, lang: "en", onText: (t) => got.text.push(t), onUnsettled: (t) => (got.open = t), onDone: (x) => got.done.push(x), onFailed: (w) => got.failed.push(w), onListener: (l) => got.by.push(l.name) });
  return { h, got };
};
const seconds = (given: number[]) => Array.from({ length: Math.round(given.length / HEARD_RATE) }, (_x, i) => given[i * HEARD_RATE]! / 1000);

describe("one recording, and who makes words of it", () => {
  it("records before anybody is ready, and hands it all on", async () => {
    const a = stand("this headset", "here");
    const { h, got } = hear(a.listener);
    h.give(second(0));
    await pass(1);
    h.give(second(1));
    expect(seconds(a.runs[0]!.given)).toEqual([1, 2]);
    a.runs[0]!.words({ n: 0, text: "meet me", settled: false, upTo: 16000 });
    expect(got.open).toBe("meet me");
    a.runs[0]!.words({ n: 0, text: "meet me at nine", settled: true, upTo: 32000 });
    expect([got.text, got.open, h.kept]).toEqual([["meet me at nine"], "", 0]);
    h.finish();
    expect(a.runs[0]!.finished).toBe(true);
    a.runs[0]!.end({ is: "done" });
    expect(got.done).toEqual([true]);
  });

  it("the next listener gets the sound after the last settled words: none twice, none lost", async () => {
    const [a, b] = [stand("this headset", "here"), stand("your computer", "yours")];
    const { h, got } = hear(b.listener, a.listener);
    await pass(1);
    for (let i = 0; i < 4; i++) h.give(second(i));
    a.runs[0]!.words({ n: 0, text: "the first", settled: true, upTo: 32000 });
    a.runs[0]!.words({ n: 1, text: "the sec", settled: false, upTo: 48000 });
    a.runs[0]!.end({ is: "failed", why: "broken" });
    await pass(1);
    expect(seconds(b.runs[0]!.given)).toEqual([3, 4]);
    h.give(second(4));
    expect(seconds(b.runs[0]!.given)).toEqual([3, 4, 5]);
    a.runs[0]!.words({ n: 1, text: "a word too late", settled: true, upTo: 64000 });
    b.runs[0]!.words({ n: 0, text: "the second", settled: true, upTo: 48000 });
    h.finish();
    b.runs[0]!.end({ is: "done" });
    expect(got).toMatchObject({ text: ["the first", "the second"], done: [true], failed: [], by: ["this headset", "your computer"] });
  });

  it("settled words come in the order they were said", async () => {
    const a = stand("this headset", "here");
    const { h, got } = hear(a.listener);
    await pass(1);
    h.give(second(0));
    a.runs[0]!.words({ n: 1, text: "two", settled: true, upTo: 16000 });
    expect(got.text).toEqual([]);
    a.runs[0]!.words({ n: 0, text: "one", settled: true, upTo: 8000 });
    expect(got.text).toEqual(["one", "two"]);
  });

  it("gives up on one that says nothing while it has sound, and not on one that has none", async () => {
    const [a, b] = [stand("this headset", "here"), stand("your computer", "yours")];
    const { h } = hear(a.listener, b.listener);
    await pass(LISTEN_WAITS.silent * 3);
    expect(b.runs.length).toBe(0);
    h.give(second(0));
    await pass(LISTEN_WAITS.silent - 500);
    h.give(second(1)); // more sound isn't a word of life
    a.runs[0]!.words({ n: 0, text: "", settled: false, upTo: 100 });
    await pass(LISTEN_WAITS.silent - 500);
    expect(b.runs.length).toBe(0);
    await pass(600);
    expect(a.runs[0]!.cancelled).toBe(true);
    expect(seconds(b.runs[0]!.given)).toEqual([1, 2]);
  });

  it("after the visitor has finished, the wait is from its last word", async () => {
    const a = stand("this headset", "here");
    const { h, got } = hear(a.listener);
    await pass(1);
    h.give(second(0));
    h.finish();
    for (let i = 0; i < 4; i++) {
      await pass(LISTEN_WAITS.settle - 100);
      a.runs[0]!.words({ n: 0, text: "slow", settled: false, upTo: 100 });
    }
    expect(got.failed).toEqual([]);
    await pass(LISTEN_WAITS.settle + 100);
    expect(got.failed.length).toBe(1);
  });

  it("passes over one that can't, or doesn't answer; keeps the sound where none is left, for another try", async () => {
    const [a, b, c] = [stand("this headset", "here", "never"), stand("a second", "here", { is: "no", why: "Not in Welsh." }), stand("your computer", "yours")];
    const { h, got } = hear(a.listener, b.listener, c.listener);
    h.give(second(0));
    await pass(LISTEN_WAITS.ready + 10);
    c.runs[0]!.end({ is: "failed", why: "lost" });
    h.finish();
    await pass(LISTEN_WAITS.ready + 10);
    expect([got.failed, h.kept]).toEqual([["Not in Welsh."], 1]);
    h.again();
    await pass(LISTEN_WAITS.ready + 10);
    expect([seconds(c.runs[1]!.given), c.runs[1]!.finished]).toEqual([[1], true]);
    h.cancel();
    expect([h.kept, c.runs[1]!.cancelled]).toEqual([0, true]);
  });

  it("the sound's rate is changed with nothing lost between pieces", () => {
    for (const rate of [48000, 44100, 16000]) {
      const to = soundTo16k(rate);
      let n = 0;
      for (let i = 0; i < 100; i++) n += to(new Float32Array(4096).fill(0.5)).length;
      expect(Math.abs(n - (409600 * 16000) / rate)).toBeLessThan(2);
    }
    expect(soundTo16k(48000)(new Float32Array(3).fill(0.5))).toEqual(Int16Array.from([16384]));
  });
});

describe("a listener that takes whole clips", () => {
  const quiet = (s: number) => new Int16Array(s * HEARD_RATE);
  it("gets one at each pause, and the rest at the end", async () => {
    const clips: number[] = [];
    const l = clipListener({ name: "your computer", stays: "yours", transcribe: async (s) => (clips.push(s.length / HEARD_RATE), `clip ${clips.length}`) });
    const { h, got } = hear(l);
    await pass(1);
    h.give(second(0));
    h.give(second(1));
    await pass(1);
    expect(clips).toEqual([]);
    h.give(quiet(1));
    await pass(1);
    expect([clips, got.text]).toEqual([[3], ["clip 1"]]);
    h.give(second(3));
    h.finish();
    await pass(1);
    expect([clips, got.text, got.done]).toEqual([[3, 1], ["clip 1", "clip 2"], [true]]);
  });

  it("isn't given up on while it gathers or works, is after half a minute, and isn't asked about silence", async () => {
    let asked = 0;
    const l = clipListener({ name: "your computer", stays: "yours", transcribe: () => (asked++, new Promise(() => {})) });
    const { h, got } = hear(l);
    await pass(1);
    h.give(quiet(2));
    await pass(8000);
    expect([asked, got.failed]).toEqual([0, []]);
    h.give(second(0));
    h.finish();
    await pass(25_000);
    expect([asked, got.failed]).toEqual([1, []]);
    await pass(8000);
    expect([got.failed.length, h.kept]).toEqual([1, 1]);
  });

  it("passes on why it couldn't, has as long as it is given, and is asked one clip at a time", async () => {
    const asked: (() => void)[] = [];
    let name = "your computer";
    const l = clipListener({ get name() { return name; }, stays: "yours", most: 10, transcribe: () => new Promise((_done, no) => asked.push(() => no(Object.assign(new Error("x"), { why: "language" })))) });
    name = "your computer: laptop";
    expect(l.name).toBe("your computer: laptop");
    const ends: HeardEnd[] = [];
    const start = () => l.start({ lang: "cy", onWords() {}, onEnd: (e) => ends.push(e) });
    const first = start();
    first.give(second(0));
    first.finish();
    await pass(1);
    first.cancel();
    // The clip called off is still at work there: the next one waits for it.
    const next = start();
    next.give(second(1));
    next.finish();
    await pass(5000);
    expect(asked.length).toBe(1);
    asked[0]!();
    await pass(1);
    expect(asked.length).toBe(2);
    asked[1]!();
    await pass(1);
    expect(ends).toEqual([{ is: "failed", why: "language" }]);
    const slow = start();
    slow.give(second(2));
    slow.finish();
    await pass(12_000);
    expect(ends[1]).toEqual({ is: "failed", why: "lost" });
  });

  it("cuts speech with no pause where it is quietest, between 5 and 9 seconds", () => {
    const s = new Int16Array(12 * HEARD_RATE).fill(5000);
    s.fill(200, 6.5 * HEARD_RATE, 6.8 * HEARD_RATE);
    expect(clipEnd(s) / HEARD_RATE).toBeGreaterThan(6.5);
    expect(clipEnd(s) / HEARD_RATE).toBeLessThan(6.8);
  });
});

describe("BitBrowser's port", () => {
  const port = () => {
    const sent: (string | number)[] = [];
    const p = { onmessage: null as ((e: { data: unknown }) => void) | null, closed: false, close: () => void (p.closed = true), postMessage: (d: string | ArrayBuffer) => void sent.push(typeof d === "string" ? d : d.byteLength) };
    return { p, sent, say: (o: unknown) => p.onmessage?.({ data: typeof o === "string" ? o : JSON.stringify(o) }), listener: headsetListener(p as unknown as MessagePort) };
  };
  const run = (l: Listener) => {
    const [words, ends] = [[] as HeardWords[], [] as HeardEnd[]];
    return { words, ends, at: l.start({ lang: "en", names: ["Bellwater"], onWords: (w) => words.push(w), onEnd: (e) => ends.push(e) }) };
  };

  it("asks, starts, sends the sound as bare buffers, and reads the words", async () => {
    const x = port();
    const asked = x.listener.ready("en");
    x.say({ id: 1, ready: "yes" });
    expect(await asked).toEqual({ is: "yes" });
    const r = run(x.listener);
    const part = new Int16Array(4000).subarray(0, 1600); // a view: what is sent has a buffer of its own
    r.at.give(part);
    r.at.finish();
    expect(x.sent).toEqual([JSON.stringify({ id: 1, do: "ready", lang: "en" }), JSON.stringify({ id: 2, do: "start", lang: "en", names: ["Bellwater"] }), 3200, JSON.stringify({ id: 2, do: "finish" })]);
    x.say({ id: 2, n: 0, text: "make the river", settled: false, upTo: 1600 });
    x.say({ id: 7, n: 0, text: "somebody else's", settled: true, upTo: 1600 });
    x.say("not json");
    x.say({ id: 2, n: -1, text: 3 });
    x.say({ id: 2, end: "done" });
    expect([r.words, r.ends]).toEqual([[{ n: 0, text: "make the river", settled: false, upTo: 1600 }], [{ is: "done" }]]);
  });

  it("told busy before a word, it starts again with the same sound; after a word it says so", async () => {
    const x = port();
    const r = run(x.listener);
    r.at.give(new Int16Array(1600));
    x.say({ id: 1, end: "failed", why: "busy" });
    r.at.give(new Int16Array(800));
    r.at.finish();
    await pass(500);
    expect(x.sent.slice(2)).toEqual([expect.stringContaining('"id":2,"do":"start"'), 3200, 1600, JSON.stringify({ id: 2, do: "finish" })]);
    x.say({ id: 2, n: 0, text: "", settled: false, upTo: 10 });
    x.say({ id: 2, end: "failed", why: "busy" });
    expect(r.ends).toEqual([{ is: "failed", why: "busy" }]);
  });

  it("a port closed for a newer one ends what was going on", async () => {
    const x = port();
    const r = run(x.listener);
    const asked = x.listener.ready("en");
    x.listener.close();
    expect([r.ends, await asked, x.p.closed]).toEqual([[{ is: "failed", why: "lost" }], { is: "no", why: "" }, true]);
  });
});

describe("the Speak key, and the room", () => {
  const set = (o: { refused?: boolean; listener?: ReturnType<typeof stand>; session?: XRSession } = {}) => {
    const hushes: boolean[] = [];
    const roomTrack = {} as MediaStreamTrack;
    const room: SpeakRoom = { track: () => roomTrack, hush: (on) => void hushes.push(on) };
    let sound: (s: Int16Array) => void = () => {};
    let lost = () => {};
    const mic = { open: 0, closed: 0, track: undefined as MediaStreamTrack | null | undefined };
    const voice = createVoice({
      lang: "en",
      storage: null,
      headset: false,
      browser: Promise.resolve(null),
      session: () => o.session ?? null,
      mic: async (m) => {
        mic.open++;
        mic.track = m.track;
        if (o.refused) throw new Error("no");
        sound = m.onSound;
        lost = m.lost;
        return { close: () => void mic.closed++ };
      },
    });
    voice.room = room;
    const l = o.listener ?? stand("this headset", "here");
    voice.add(l.listener);
    const [typed, said] = [[] as string[], [] as string[]];
    return { voice, hushes, mic, l, typed, said, roomTrack, sound: (s: Int16Array) => sound(s), lost: () => lost(), press: () => voice.toggle({ onText: (t) => typed.push(t), say: (m) => said.push(m) }) };
  };
  /** Not heard while they speak, heard again once and for good, and the microphone given back. */
  const heardAgain = (s: ReturnType<typeof set>) => expect([s.hushes, s.mic.open, s.mic.closed]).toEqual([[true, false], 1, 1]);

  it("listens at the first press with the room's own microphone, says the room can't hear, and types at each pause", async () => {
    const s = set();
    s.press();
    await pass(1);
    expect([s.voice.state, s.mic.track, s.hushes]).toEqual(["listening", s.roomTrack, [true]]);
    expect(s.said.at(-1)).toBe("Listening, with this headset. The room can't hear you now. Press again when you have finished.");
    s.sound(second(0));
    s.l.runs[0]!.words({ n: 0, text: "hello", settled: true, upTo: 16000 });
    expect(s.typed).toEqual(["hello"]);
    s.press();
    // Heard again at the press itself; the last piece of the microphone's still goes to the words.
    expect([s.voice.state, s.hushes, s.l.runs[0]!.finished]).toEqual(["working", [true, false], false]);
    s.sound(second(1));
    expect([s.l.runs[0]!.finished, s.l.runs[0]!.given.length]).toEqual([true, 2 * HEARD_RATE]);
    s.l.runs[0]!.words({ n: 1, text: "there", settled: true, upTo: 32000 });
    s.l.runs[0]!.end({ is: "done" });
    expect([s.typed, s.voice.state, s.said.at(-1)]).toEqual([["hello", "there"], "idle", ""]);
    heardAgain(s);
  });

  it("the room hears them again where the keyboard is closed", async () => {
    const s = set();
    s.press();
    await pass(1);
    s.voice.cancel();
    expect([s.voice.state, s.l.runs[0]!.cancelled]).toEqual(["idle", true]);
    heardAgain(s);
  });

  it("… and where it is closed before the microphone is open", async () => {
    const s = set();
    s.press();
    s.voice.cancel();
    await pass(1000);
    expect(s.voice.state).toBe("idle");
    heardAgain(s);
  });

  it("… and where the microphone is refused, goes away, or two minutes are over", async () => {
    const no = set({ refused: true });
    no.press();
    await pass(1);
    expect([no.hushes, no.voice.state, no.said.at(-1)]).toEqual([[true, false], "idle", "The microphone isn't allowed here."]);
    const gone = set();
    gone.press();
    await pass(1);
    gone.lost();
    await pass(1000);
    expect(gone.voice.state).toBe("working");
    heardAgain(gone);
    const long = set();
    long.press();
    await pass(1);
    await pass(119_000);
    expect(long.voice.state).toBe("working");
    heardAgain(long);
  });

  it("… and where the headset is taken off, or its page put away: the words still come. At a desk they go on speaking", async () => {
    const page = Object.assign(new EventTarget(), { hidden: false });
    vi.stubGlobal("document", page);
    const worn = Object.assign(new EventTarget(), { visibilityState: "visible" as XRVisibilityState });
    const change = (what: EventTarget) => what.dispatchEvent(new Event("visibilitychange"));
    const speak = async (session?: EventTarget) => {
      const s = set(session ? { session: session as XRSession } : {});
      s.press();
      // The browser's question for the microphone covers the world for a moment.
      worn.visibilityState = "hidden";
      change(worn);
      expect(s.voice.state).toBe("listening");
      worn.visibilityState = "visible";
      change(worn);
      await pass(1);
      s.sound(second(0));
      change(worn);
      change(page);
      expect(s.voice.state).toBe("listening");
      return s;
    };
    const off = await speak(worn);
    worn.visibilityState = "hidden";
    change(worn);
    await pass(1000);
    expect([off.voice.state, off.l.runs[0]!.finished]).toEqual(["working", true]);
    heardAgain(off);
    off.l.runs[0]!.words({ n: 0, text: "hello", settled: true, upTo: 16000 });
    off.l.runs[0]!.end({ is: "done" });
    expect([off.typed, off.voice.state]).toEqual([["hello"], "idle"]);
    worn.visibilityState = "visible";
    const away = await speak(worn);
    page.hidden = true;
    change(page);
    await pass(1000);
    expect(away.voice.state).toBe("working");
    heardAgain(away);
    // A browser that calls its page hidden all the while in VR ends nothing by that.
    const always = await speak(worn);
    always.voice.cancel();
    page.hidden = false;
    const desk = await speak();
    page.hidden = true;
    change(page);
    await pass(1000);
    expect(desk.voice.state).toBe("listening");
    desk.voice.cancel();
    vi.unstubAllGlobals();
  });

  it("… and where the headset's session ends, though nothing says it is hidden: at once, and also while the microphone is still being asked for", async () => {
    const worn = Object.assign(new EventTarget(), { visibilityState: "visible" as XRVisibilityState });
    const s = set({ session: worn as unknown as XRSession });
    s.press();
    await pass(1);
    s.sound(second(0));
    worn.dispatchEvent(new Event("end"));
    expect([s.voice.state, s.hushes]).toEqual(["working", [true, false]]);
    await pass(1000);
    heardAgain(s);
    s.l.runs[0]!.words({ n: 0, text: "hello", settled: true, upTo: 16000 });
    s.l.runs[0]!.end({ is: "done" });
    expect([s.typed, s.voice.state]).toEqual([["hello"], "idle"]);
    const early = set({ session: worn as unknown as XRSession });
    early.press();
    worn.dispatchEvent(new Event("end"));
    await pass(1000);
    heardAgain(early);
    expect(early.voice.state).toBe("working");
    early.voice.cancel();
  });

  it("… and where nobody makes words of it: recorded to the end, asked once more, then kept for another press", async () => {
    const s = set();
    s.press();
    await pass(1);
    s.sound(second(0));
    s.l.runs[0]!.end({ is: "failed", why: "broken" });
    expect([s.voice.state, s.hushes]).toEqual(["listening", [true]]);
    expect(s.said.at(-1)).toMatch(/^Still recording.*The room can't hear you now/);
    s.sound(second(1));
    s.press();
    await pass(1000);
    expect(seconds(s.l.runs[1]!.given)).toEqual([1, 2]);
    s.l.runs[1]!.end({ is: "failed", why: "broken" });
    expect([s.voice.state, s.said.at(-1)]).toEqual(["kept", "The words didn't come. What you said is kept: press Speak to try again."]);
    heardAgain(s);
    s.press();
    await pass(1);
    s.l.runs[2]!.words({ n: 0, text: "at last", settled: true, upTo: 32000 });
    s.l.runs[2]!.end({ is: "done" });
    expect([s.typed, s.voice.state]).toEqual([["at last"], "idle"]);
    heardAgain(s);
  });

  it("… and where no listener can do this language: the browser's own takes over, asked about first", async () => {
    const s = set({ listener: stand("this headset", "here", { is: "no", why: "Not in Welsh." }) });
    s.press();
    await pass(1);
    expect([s.voice.state, s.said.at(-1)]).toEqual(["idle", "Not in Welsh."]);
    heardAgain(s);
    s.voice.add({ name: "this browser", private: false, hear: () => ({ stop() {}, cancel() {} }) });
    s.press();
    await pass(1);
    expect([s.voice.state, s.hushes]).toEqual(["asking", [true, false, true, false]]);
  });

  it("a microphone the room takes up while they speak to the keyboard is hushed too, and heard after", () => {
    const [a, b] = [{ enabled: true }, { enabled: true }] as MediaStreamTrack[];
    const r = createRoomMic();
    r.take(a!);
    r.hush(true);
    r.take(b!);
    expect([a!.enabled, b!.enabled, r.track()]).toEqual([false, false, b]);
    r.hush(false);
    expect(b!.enabled).toBe(true);
    r.take(null);
    r.hush(true);
    r.hush(false);
    r.take(a!);
    expect(a!.enabled).toBe(true);
  });

  it("asks whoever may listen as the keyboard opens, and records nothing for it", async () => {
    const s = set();
    let asks = 0;
    let found = false;
    s.voice.add({ name: "your computer", stays: "yours", ready: async () => (asks++, found ? { is: "yes" } : { is: "no", why: "" }), start: s.l.listener.start });
    s.voice.add({ name: "somebody's service", stays: "away", ready: () => Promise.reject(new Error("asked unasked")), start: s.l.listener.start });
    s.voice.warm!();
    found = true;
    await pass(1);
    expect([asks, s.mic.open, s.hushes, s.voice.state]).toEqual([1, 0, [], "idle"]);
  });

  it("every voice on the page hushes the page's room, with nothing set, and the room hears them once all have finished", async () => {
    const room = createRoomMic();
    const track = { enabled: true } as MediaStreamTrack;
    room.take(track);
    setSpeakRoomOfPage(room);
    try {
      const one = () => {
        const v = createVoice({ storage: null, headset: false, browser: Promise.resolve(null), mic: async () => ({ close() {} }) });
        v.add(stand("this headset", "here").listener);
        const said: string[] = [];
        v.toggle({ onText() {}, say: (m) => said.push(m) });
        return { v, said };
      };
      const [a, b] = [one(), one()];
      await pass(1);
      expect([track.enabled, a.said.at(-1)]).toEqual([false, "Listening, with this headset. The room can't hear you now. Press again when you have finished."]);
      a.v.cancel();
      expect(track.enabled).toBe(false);
      b.v.cancel();
      expect(track.enabled).toBe(true);
    } finally {
      setSpeakRoomOfPage(null);
    }
  });

  it("what was kept goes to where they press again, not to where they were", async () => {
    const s = set();
    s.press();
    await pass(1);
    s.sound(second(0));
    s.press();
    await pass(1000);
    s.l.runs[0]!.end({ is: "failed", why: "broken" });
    expect(s.voice.state).toBe("kept");
    const [typed, said] = [[] as string[], [] as string[]];
    s.voice.toggle({ onText: (t) => typed.push(t), say: (m) => said.push(m) });
    await pass(1);
    s.l.runs[1]!.words({ n: 0, text: "over here", settled: true, upTo: 16000 });
    s.l.runs[1]!.end({ is: "done" });
    expect([typed, s.typed, said]).toEqual([["over here"], [], ["Working out what you said…", ""]]);
  });

  it("the browser's own recognition hushes the room too", async () => {
    const hushes: boolean[] = [];
    let end = (_why: string | null) => {};
    const voice = createVoice({ storage: null, headset: false, browser: Promise.resolve(null) });
    voice.room = { track: () => null, hush: (on) => void hushes.push(on) };
    voice.add({ name: "this device", private: true, hear: (o) => ((end = o.onEnd), { stop() {}, cancel() {} }) });
    const said: string[] = [];
    const press = () => voice.toggle({ onText() {}, say: (m) => said.push(m) });
    press();
    expect([hushes, said.at(-1)]).toEqual([[true], "Listening, with this device. Press again when you have finished."]);
    press();
    end(null);
    expect([hushes, voice.state]).toEqual([[true, false], "idle"]);
  });
});
