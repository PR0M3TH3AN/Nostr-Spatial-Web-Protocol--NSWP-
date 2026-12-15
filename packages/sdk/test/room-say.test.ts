import { describe, expect, it, vi } from "vitest";
import { createRoomSay, type RoomSayLine } from "../src/room-say.js";
import { readValueWord, valueJson, valueName, valueWord, VALUE_BYTES, VALUE_MEMBERS } from "../src/room-values.js";

/**
 * `presence.say` and `presence.heard` (the orchestrator for BitPortal, 2026-12-10; protocol/06-rooms.md, "A world's own
 * values"): the limits, the word on the wire, one a second with the latest, a newcomer told only by the most recent
 * sayers, the handlers through a rejoin, and everything heard let go with the room. A real two-visitor room:
 * trials/room-say.mjs.
 */
describe("a world's own values: the limits and the word", () => {
  it("takes names <world>:<word> of a-z, 0-9 and -, 32 at most, never the kit's own", () => {
    for (const ok of ["cyberspace:hall", "cyberspace:in", "a:b", "my-world:score-2", `${"w".repeat(15)}:${"x".repeat(16)}`]) expect(valueName(ok), ok).toBe(true);
    for (const no of ["", "hall", ":hall", "cyberspace:", "Cyber:hall", "cyber:hall:x", "cyber space:hall", "cyber_x:hall", "juke:here", "room:x", `${"w".repeat(16)}:${"x".repeat(16)}`, 7, null]) expect(valueName(no), String(no)).toBe(false);
  });

  it("takes JSON of 4096 UTF-8 bytes at most; null is gone", () => {
    expect(valueJson({ a: [1, "b"] })).toBe('{"a":[1,"b"]}');
    expect(valueJson(null)).toBe("null");
    expect(valueJson("x".repeat(VALUE_BYTES - 2))).not.toBeNull();
    expect(valueJson("x".repeat(VALUE_BYTES - 1))).toBeNull();
    // Counted in bytes: an emoji is four.
    expect(valueJson("😀".repeat(1023))).not.toBeNull();
    expect(valueJson("😀".repeat(1024))).toBeNull();
    expect(valueJson(undefined)).toBeNull();
    expect(valueJson(() => 1)).toBeNull();
    const loop: Record<string, unknown> = {};
    loop.self = loop;
    expect(valueJson(loop)).toBeNull();
  });

  it("reads back what it writes, and nothing outside the limits", () => {
    const word = valueWord(7, "cyberspace:in", '{"at":[1,2]}');
    expect(word).toBe('val:7:cyberspace:in={"at":[1,2]}');
    expect(readValueWord(word)).toEqual({ seq: 7, name: "cyberspace:in", value: { at: [1, 2] } });
    expect(readValueWord("val:8:cyberspace:in=null")).toEqual({ seq: 8, name: "cyberspace:in", value: null });
    for (const no of ["val:x:a:b=1", "val:1:juke:here=1", "val:1:a:b={", "val:1:A:b=1", "say:1:a:b=1", `val:1:a:b="${"x".repeat(VALUE_BYTES)}"`]) expect(readValueWord(no), no.slice(0, 30)).toBeNull();
  });
});

/** A stand-in room: what is said is kept, and its events are fired by hand. */
const aLine = () => {
  const said: { word: string; to?: string }[] = [];
  const fns: Record<string, ((...a: never[]) => void)[]> = { value: [], member: [], leave: [] };
  const line = {
    tellValue: (word: string, to?: string) => void said.push(to ? { word, to } : { word }),
    on: (event: string, fn: (...a: never[]) => void) => {
      fns[event]!.push(fn);
      return () => {};
    },
  } as unknown as RoomSayLine;
  const fire = (event: "value" | "member" | "leave", ...args: unknown[]) => {
    for (const fn of fns[event]!) (fn as (...a: unknown[]) => void)(...args);
  };
  return { line, said, fire, words: () => said.map((s) => readValueWord(s.word)) };
};
const clock = () => {
  let t = 1_000_000;
  const timers: { at: number; fn: () => void; gone?: boolean }[] = [];
  return {
    now: () => t,
    later: (fn: () => void, ms: number) => {
      const timer = { at: t + ms, fn };
      timers.push(timer);
      return timer;
    },
    cancel: (timer: unknown) => void ((timer as { gone?: boolean }).gone = true),
    pass(ms: number) {
      t += ms;
      for (const timer of timers.filter((x) => !x.gone && x.at <= t)) {
        timer.gone = true;
        timer.fn();
      }
    },
  };
};
const A = "a".repeat(64);
const B = "b".repeat(64);

describe("presence.say and presence.heard", () => {
  it("says nothing with no room, or outside the limits", () => {
    const say = createRoomSay();
    expect(say.say("cyberspace:in", 1)).toBe(false);
    const { line, said } = aLine();
    say.attach(line);
    expect(say.say("juke:here", 1)).toBe(false);
    expect(say.say("cyberspace:in", "x".repeat(VALUE_BYTES))).toBe(false);
    expect(say.say("cyberspace:in", undefined)).toBe(false);
    expect(said).toEqual([]);
    expect(say.say("cyberspace:in", { at: [1, 2] })).toBe(true);
    expect(said.map((s) => s.word)).toEqual(['val:1:cyberspace:in={"at":[1,2]}']);
  });

  it("says one a second of a name, the latest; the same again is not said; null holds it no more", () => {
    const c = clock();
    const say = createRoomSay(c);
    const { line, words } = aLine();
    say.attach(line);
    say.say("w:in", 1);
    say.say("w:in", 2);
    say.say("w:in", 3);
    // Another name has its own second.
    say.say("w:hall", "h");
    expect(words().map((w) => [w!.name, w!.value])).toEqual([["w:in", 1], ["w:hall", "h"]]);
    c.pass(999);
    expect(words().length).toBe(2);
    c.pass(1);
    expect(words().map((w) => w!.value)).toEqual([1, "h", 3]);
    c.pass(5000);
    say.say("w:in", 3);
    expect(words().length).toBe(3);
    say.say("w:in", null);
    expect(words().at(-1)).toEqual({ seq: 4, name: "w:in", value: null });
    // Each newer than the last, whatever the name.
    const seqs = words().map((w) => w!.seq);
    expect([...seqs].sort((x, y) => x - y)).toEqual(seqs);
  });

  it("tells each member's value: at once to a new listener, then each new one, and null as it goes", () => {
    const say = createRoomSay();
    const { line, fire } = aLine();
    say.attach(line);
    fire("value", { pubkey: A }, "w:in", { at: 1 });
    const got: [string, unknown][] = [];
    const stop = say.heard("w:in", (k, v) => void got.push([k, v]));
    expect(got).toEqual([[A, { at: 1 }]]);
    fire("value", { pubkey: B }, "w:in", { at: 2 });
    fire("value", { pubkey: B }, "w:other", 9);
    fire("value", { pubkey: A }, "w:in", null);
    fire("leave", { pubkey: B });
    // Gone already: told once.
    fire("leave", { pubkey: A });
    expect(got).toEqual([[A, { at: 1 }], [B, { at: 2 }], [A, null], [B, null]]);
    stop();
    fire("value", { pubkey: A }, "w:in", 5);
    expect(got.length).toBe(4);
  });

  it("a listener that throws doesn't stop the others", () => {
    const say = createRoomSay();
    const { line, fire } = aLine();
    say.attach(line);
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    const got: unknown[] = [];
    say.heard("w:in", () => {
      throw new Error("a page's fault");
    });
    say.heard("w:in", (_k, v) => void got.push(v));
    fire("value", { pubkey: A }, "w:in", 1);
    expect(got).toEqual([1]);
    quiet.mockRestore();
  });

  it("tells a newcomer what it holds, only while it is one of the most recent sayers of that name", () => {
    const c = clock();
    const say = createRoomSay(c);
    const { line, fire, said } = aLine();
    say.attach(line);
    say.say("w:in", "mine");
    say.say("w:hall", "mine too");
    c.pass(10);
    fire("member", { pubkey: A });
    expect(said.filter((s) => s.to === A).map((s) => readValueWord(s.word)!.name)).toEqual(["w:in", "w:hall"]);
    // Then as many others as are held say w:in, each after this page did: this page's is no longer one of the most recent.
    for (let i = 0; i < VALUE_MEMBERS; i++) {
      c.pass(10);
      fire("value", { pubkey: i.toString(16).padStart(64, "c") }, "w:in", i);
    }
    fire("member", { pubkey: B });
    expect(said.filter((s) => s.to === B).map((s) => readValueWord(s.word)!.name)).toEqual(["w:hall"]);
  });

  it("holds the most recent so many members of a name, and tells the one let go", () => {
    const c = clock();
    const say = createRoomSay(c);
    const { line, fire } = aLine();
    say.attach(line);
    const got: [string, unknown][] = [];
    say.heard("w:in", (k, v) => void got.push([k, v]));
    const key = (i: number) => i.toString(16).padStart(64, "d");
    for (let i = 0; i <= VALUE_MEMBERS; i++) {
      c.pass(10);
      fire("value", { pubkey: key(i) }, "w:in", i);
    }
    expect(got.at(-2)).toEqual([key(0), null]);
    expect(got.at(-1)).toEqual([key(VALUE_MEMBERS), VALUE_MEMBERS]);
    const now: [string, unknown][] = [];
    say.heard("w:in", (k, v) => void now.push([k, v]));
    expect(now.length).toBe(VALUE_MEMBERS);
  });

  it("through a rejoin: the others' let go, the handlers kept, and what this page holds said again by itself", () => {
    const c = clock();
    const say = createRoomSay(c);
    const first = aLine();
    say.attach(first.line);
    say.say("w:in", "here");
    say.say("w:edit", "private to this room", { roomOnly: true });
    const got: [string, unknown][] = [];
    say.heard("w:in", (k, v) => void got.push([k, v]));
    first.fire("value", { pubkey: A }, "w:in", 1);
    say.left();
    expect(got).toEqual([[A, 1], [A, null]]);
    // Out of a room: nothing is said, and a word from the old room is not taken.
    expect(say.say("w:in", "away")).toBe(false);
    first.fire("value", { pubkey: A }, "w:in", 2);
    expect(got.length).toBe(2);
    c.pass(5000);
    const second = aLine();
    say.attach(second.line);
    expect(second.words().map((w) => [w!.name, w!.value])).toEqual([["w:in", "here"]]);
    second.fire("value", { pubkey: B }, "w:in", 3);
    expect(got.at(-1)).toEqual([B, 3]);
  });
});

describe("what a joiner receives in a room of 200 (the price, for the PR)", () => {
  it("is at most the most recent 64 members' value of a name, each once", () => {
    const word = (bytes: number) => valueWord(123456, "cyberspace:hall", JSON.stringify("x".repeat(bytes - 2))).length;
    const hall = word(4096);
    const inn = valueWord(123456, "cyberspace:in", JSON.stringify({ at: [12.34, 0, -5.67], f: "observatory", t: 1700000000 })).length;
    const price = { hallWord: hall, inWord: inn, hallAt200: Math.min(199, VALUE_MEMBERS) * hall, inAt200: Math.min(199, VALUE_MEMBERS) * inn, inUncapped: 199 * inn, hallUncapped: 199 * hall };
    // eslint-disable-next-line no-console
    console.log("room-say price", JSON.stringify(price));
    expect(price.hallAt200).toBeLessThanOrEqual(64 * 4130);
    expect(price.inAt200).toBeLessThan(64 * 200);
  });
});
