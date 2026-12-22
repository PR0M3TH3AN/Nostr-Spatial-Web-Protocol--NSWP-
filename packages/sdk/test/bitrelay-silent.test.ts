import { BITRELAY, finalizeEvent, getPublicKey, LIVE_RELAYS, queryRelays, RELAY_PICK, type NostrEvent } from "@nswp/core";
import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createProfiles } from "../src/profiles.js";
import { askOwn, askSoon, askWell, forgetRelays, publishBacked, relaysWell, sendWell } from "../src/relay-book.js";

/**
 * BitRelay is one relay more, so it must never be what a visitor waits for. Through the core's own `queryRelays` and
 * `publishEvent`, on stand-in sockets: every other relay answers 200 ms after it is asked, and BitRelay as each test says.
 */
const KEY = sha256(utf8ToBytes("nswp test vector key 1"));
const me = getPublicKey(KEY);
const note = finalizeEvent({ kind: 30078, created_at: 1_700_000_000, content: "", tags: [["d", "x"]] }, KEY);
const filter = { kinds: [30078], authors: [me] };
const mine = ["wss://m1.example", "wss://m2.example", "wss://m3.example"];
const withIt = [BITRELAY, ...LIVE_RELAYS];

let bitrelayMs: number | null;
let othersMs: number | null;
let list: NostrEvent | null;
let has: boolean;
let bitrelayHas: boolean;
let asked: string[];
/** What BitRelay refuses every question with, and whether the others do too. */
let closes: string | null;
let everyCloses: boolean;
class Socket {
  static OPEN = 1;
  readyState = 0;
  onopen: (() => void) | null = null;
  onmessage: ((m: { data: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: (() => void) | null = null;
  constructor(readonly url: string) {
    setTimeout(() => this.readyState === 0 && ((this.readyState = 1), this.onopen?.()), 0);
  }
  send(text: string) {
    const [type, sub, first] = JSON.parse(text) as [string, string | NostrEvent, { kinds?: number[] }];
    if (type !== "REQ" && type !== "EVENT") return;
    const it = this.url.startsWith(BITRELAY);
    if (type === "REQ" && first.kinds?.includes(30078)) asked.push(this.url);
    const ms = it ? bitrelayMs : othersMs;
    if (ms === null) return;
    const say = (word: unknown[]) => this.readyState === 1 && this.onmessage?.({ data: JSON.stringify(word) });
    setTimeout(() => {
      if (type === "EVENT") return void say(["OK", (sub as NostrEvent).id, true, ""]);
      if (closes && (it || everyCloses)) return void say(["CLOSED", sub, closes]);
      if (first.kinds?.includes(10002) && list) say(["EVENT", sub, list]);
      if (first.kinds?.includes(30078) && (it ? bitrelayHas : has)) say(["EVENT", sub, note]);
      say(["EOSE", sub]);
    }, ms);
  }
  close() {
    this.readyState = 3;
  }
}
/** How long something takes, and what it gave. Long enough after for every relay to have ended. */
const timed = async <T>(f: () => Promise<T>): Promise<{ ms: number; got: T }> => {
  const start = Date.now();
  let end = 0;
  const going = f().then((v) => ((end = Date.now()), v));
  await vi.advanceTimersByTimeAsync(40_000);
  return { ms: end - start, got: await going };
};
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("WebSocket", Socket);
  forgetRelays();
  [bitrelayMs, othersMs, list, has, bitrelayHas, asked] = [200, 200, null, false, false, []];
  [closes, everyCloses] = [null, false];
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const own = (usual: string[]) => askOwn(filter, me, { usual, mine: { kept: null }, timeoutMs: 3500 });

describe("a BitRelay that never answers", () => {
  it.each([
    ["no list of their own", null, false],
    ["no list of their own", null, true],
    ["a list that leaves it out", mine, false],
    ["a list that leaves it out", mine, true],
    ["a list that names it", [...mine, BITRELAY], false],
    ["a list that names it", [...mine, BITRELAY], true],
  ])("holds up nobody's look or save by more than a moment: %s, %j, with a note there: %s", async (_, theirs, there) => {
    list = theirs && finalizeEvent({ kind: 10002, created_at: 1_700_000_000, content: "", tags: theirs.map((r) => ["r", r]) }, KEY);
    has = there;
    const run = async (usual: string[]) => {
      const looks = [];
      for (const f of [
        () => own(usual),
        () => askWell(filter, { own: theirs ?? [], usual }),
        () => new Promise((done) => void askSoon(filter, { own: theirs ?? [], usual }, (got) => done(got))),
        () => sendWell(note, { own: theirs ?? [], usual }),
        () => publishBacked(usual, note),
        () => queryRelays(usual, filter),
      ]) {
        forgetRelays();
        looks.push((await timed<unknown>(f)).ms);
      }
      forgetRelays();
      return { looks, state: (await timed(() => own(usual))).got.state };
    };
    const without = await run([...LIVE_RELAYS]);
    // Where their own list names it, it is asked either way: what it costs is measured against it answering.
    bitrelayMs = null;
    const silent = await run(withIt);
    expect(silent.state).toBe(there ? "found" : "none");
    expect(silent.state).toBe(without.state);
    silent.looks.forEach((ms, i) => expect(ms - without.looks[i]!, `look ${i}: ${ms} ms, ${without.looks[i]} without`).toBeLessThanOrEqual(RELAY_PICK.oneMoreMs + 10));
    if (process.env.TIMES) (await import("node:fs")).appendFileSync(process.env.TIMES, `${_} ${there}: ${without.looks.join(" ")} | ${silent.looks.join(" ")}\n`);
  });

  it("is found out once, and passed over after; one that is only slow is not", async () => {
    bitrelayMs = null;
    await timed(() => askWell(filter, { own: [], usual: withIt }));
    expect(relaysWell({ own: [], usual: withIt }).relays).not.toContain(BITRELAY);
    forgetRelays();
    bitrelayMs = 2000;
    for (const f of [() => askWell(filter, { own: [], usual: withIt }), () => sendWell(note, { own: [], usual: withIt }), () => own(withIt)]) {
      const { ms } = await timed<unknown>(f);
      expect(ms).toBeLessThanOrEqual(200 + RELAY_PICK.oneMoreMs + 10);
      expect(relaysWell({ own: [], usual: withIt }).relays).toContain(BITRELAY);
    }
  });

  it("is still waited for where no other relay answers: it may be the only one there is", async () => {
    [bitrelayMs, othersMs, bitrelayHas] = [2000, null, true];
    const { got } = await timed(() => askWell(filter, { own: [], usual: withIt }));
    expect(got.events.map((e) => e.id)).toEqual([note.id]);
    forgetRelays();
    expect((await timed(() => sendWell(note, { own: [], usual: withIt }))).got.took).toBe(1);
  });

  it("is asked once in a look, though the look goes on past it", async () => {
    list = finalizeEvent({ kind: 10002, created_at: 1_700_000_000, content: "", tags: [...mine, BITRELAY].map((r) => ["r", r]) }, KEY);
    bitrelayMs = null;
    await timed(() => own(withIt));
    expect(asked.filter((u) => u.startsWith(BITRELAY))).toHaveLength(1);
  });
});

describe("a refusal, or BitRelay's word alone, where no other relay answers", () => {
  it("is nobody answering, not 'there is none'", async () => {
    othersMs = null;
    for (const refuses of [null, "blocked: too many tag values", "rate-limited: slow down"]) {
      forgetRelays();
      closes = refuses;
      const got = (await timed(() => askWell(filter, { own: [], usual: withIt }))).got;
      expect(Object.values(got.relays)).not.toContain("eose");
      const soon = (await timed(() => new Promise<string[]>((done) => void askSoon(filter, { own: [], usual: withIt }, (all) => done(Object.values(all?.relays ?? {})))))).got;
      expect(soon).not.toContain("eose");
    }
  });

  it("so someone's name isn't put down as none for the day", async () => {
    othersMs = null;
    const kept = new Map<string, string>();
    const book = createProfiles({ relays: withIt, storage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) } as never });
    await timed(() => book.fetch([me]));
    expect(book.get(me)).toBeNull();
    othersMs = 200;
    forgetRelays();
    await timed(() => book.fetch([me], { fresh: true }));
    expect(book.get(me)).not.toBeNull();
  });

  it("from every relay leaves a look at 'unreached'", async () => {
    closes = "blocked: too many tag values";
    everyCloses = true;
    expect((await timed(() => own(withIt))).got.state).toBe("unreached");
  });
});

describe("what BitRelay says of a person's own note", () => {
  it("having nothing isn't handed on as an answer; having it is", async () => {
    othersMs = null;
    const nothing = (await timed(() => own(withIt))).got;
    expect(nothing.state).toBe("unreached");
    expect(Object.values(nothing.relays)).not.toContain("eose");
    forgetRelays();
    bitrelayHas = true;
    const found = (await timed(() => own(withIt))).got;
    expect(found.state).toBe("found");
    expect(found.relays[BITRELAY]).toBe("eose");
  });
});
