import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Jukebox, JUKE, jukeboxHost, jukeboxMenu, jukeboxPick, jukeboxQueue, jukeHere, jukeNow, readJukeWord, roomJukeboxChannel, type JukeboxChannel, type Programme } from "../src/music.js";
import type { RoomSession } from "../src/room.js";

/**
 * A jukebox (nswp-sdk/music, NSWP-18, "A jukebox"): its two words, who hosts, the queue's rules, and three visitors
 * on a room of the test's own: one start for all, a newcomer joining where it has got to, the host's leaving.
 */
const WORKS = ["hymns-doxology-old-hundredth", "made-up-second-work"];
const programme: Programme = { id: "jukebox", title: "Jukebox", works: WORKS, interval: 8 };
const [DOX, SECOND] = WORKS as [string, string];

// The kit's own room fits a jukebox's channel (checked by the compiler, never run).
export const fits = (s: RoomSession): JukeboxChannel => roomJukeboxChannel(s);

describe("the jukebox's words", () => {
  it("say a member's joining and ask, and the host's now and next, and read back", () => {
    expect(readJukeWord(jukeHere(1765100000, { work: DOX, at: 1765100001234 }))).toEqual({ t: "here", since: 1765100000, ask: { work: DOX, at: 1765100001234 } });
    expect(readJukeWord(jukeHere(1765100000, null))).toEqual({ t: "here", since: 1765100000, ask: null });
    expect(readJukeWord(jukeNow(DOX, 1765100009000, [SECOND]))).toEqual({ t: "now", work: DOX, start: 1765100009000, next: [SECOND] });
  });
  it("the host's word stays one message: as many next as fit in the room's 200 characters", () => {
    const many = Array.from({ length: 20 }, (_, i) => `a-long-work-name-number-${i}`);
    const w = jukeNow(DOX, 1765100009000, many);
    expect(w.length).toBeLessThanOrEqual(JUKE.longest);
    const read = readJukeWord(w);
    expect(read?.t === "now" && read.next.length).toBeGreaterThan(2);
  });
  it("anything else is nothing", () => {
    for (const bad of ["juke:here:x:", "juke:here:1:Bad Work@1", "juke:now:dox", "juke:now:../x@1", `juke:now:${DOX}@1;Bad`, "juke:play:x", "x".repeat(300)]) expect(readJukeWord(bad)).toBeNull();
  });
});

describe("who hosts, and the queue", () => {
  it("the host is who has been there longest, then the lower key", () => {
    expect(jukeboxHost([{ key: "b", since: 10 }, { key: "a", since: 12 }, { key: "c", since: 10 }])).toBe("b");
  });
  it("one place a work, at its earliest ask; those asking for the same work share it", () => {
    const q = jukeboxQueue([{ key: "x", ask: { work: SECOND, at: 5 } }, { key: "y", ask: { work: DOX, at: 3 } }, { key: "z", ask: { work: SECOND, at: 2 } }], new Map(), WORKS);
    expect(q).toEqual([{ work: SECOND, at: 2, askers: ["z", "x"] }, { work: DOX, at: 3, askers: ["y"] }]);
  });
  it("an ask is spent once its work begins after it, and a work not in the jukebox is no ask", () => {
    const q = jukeboxQueue([{ key: "x", ask: { work: DOX, at: 5 } }, { key: "y", ask: { work: SECOND, at: 9 } }, { key: "z", ask: { work: "not-here", at: 1 } }], new Map([[DOX, 6], [SECOND, 6]]), WORKS);
    expect(q.map((e) => e.work)).toEqual([SECOND]);
  });
  it("never longer than the number asking: one ask a member", () => {
    const asks = Array.from({ length: 8 }, (_, i) => ({ key: `k${i}`, ask: { work: WORKS[i % 2]!, at: i } }));
    expect(jukeboxQueue(asks, new Map(), WORKS).length).toBeLessThanOrEqual(asks.length);
  });
  it("picks the first asked for that is ready, else the one played longest ago", () => {
    const q = jukeboxQueue([{ key: "x", ask: { work: SECOND, at: 1 } }], new Map(), WORKS);
    expect(jukeboxPick(q, [DOX], new Map(), WORKS)).toBe(DOX);
    expect(jukeboxPick(q, WORKS, new Map(), WORKS)).toBe(SECOND);
    expect(jukeboxPick([], WORKS, new Map([[DOX, 50], [SECOND, 10]]), WORKS)).toBe(SECOND);
    expect(jukeboxPick([], [], new Map(), WORKS)).toBeNull();
  });
});

/** A room of the test's own: words go at once, to all or to one; comings and goings are told to everyone there. */
function room() {
  const here = new Map<string, { since: number; ears: { heard(f: string, s: string): void; came(k: string): void; gone(k: string): void }[] }>();
  const channel = (key: string, since: number): JukeboxChannel => {
    here.set(key, { since, ears: [] });
    return {
      me: () => key,
      since: () => since,
      send: (word, to) => {
        for (const [k, m] of here) if (k !== key && (!to || to === k)) for (const e of m.ears) e.heard(key, word);
      },
      members: () => [...here.keys()].filter((k) => k !== key).map((k) => ({ pubkey: k, name: `Name ${k}`, ...(here.get(k)!.since > since ? { joinedAfterYou: true } : {}) })),
      listen(o) {
        here.get(key)!.ears.push(o);
        // The channels open: each side is told of the other.
        for (const [k, m] of here) {
          if (k === key) continue;
          for (const e of m.ears) e.came(key);
          o.came(k);
        }
        return () => undefined;
      },
    };
  };
  const leave = (key: string) => {
    here.delete(key);
    for (const [, m] of here) for (const e of m.ears) e.gone(key);
  };
  return { channel, leave };
}

let clock: number;
const visitor = (r: ReturnType<typeof room>, key: string, since: number) => {
  const begun: { work: string; from: number; at: number }[] = [];
  const stopped: string[] = [];
  const juke = new Jukebox(programme, { begin: (work, from) => begun.push({ work, from, at: clock }), stop: (w) => stopped.push(w), titles: { [DOX]: "The Doxology", [SECOND]: "A second" }, now: () => clock });
  juke.setChannel(r.channel(key, since));
  for (const w of WORKS) juke.progress(w, 1);
  juke.begin();
  return { juke, begun, stopped };
};
/** Time passes, the wall clock with the timers, a millisecond at a time. */
const pass = (ms: number) => {
  for (let i = 0; i < ms; i++) {
    clock += 1;
    vi.advanceTimersByTime(1);
  }
};

beforeEach(() => {
  vi.useFakeTimers();
  clock = 1_765_100_000_000;
});
afterEach(() => vi.useRealTimers());

describe("three visitors on one jukebox", () => {
  it("alone, a visitor is their own host and begins at once", () => {
    const juke = new Jukebox(programme, { begin: () => undefined, stop: () => undefined, now: () => clock });
    juke.setChannel(null);
    juke.progress(DOX, 1);
    juke.begin();
    expect(juke.hosting).toBe(true);
    expect(juke.board.now?.work).toBe(DOX);
    juke.dispose();
  });

  it("the longest present chooses; everyone begins at the same moment; a newcomer joins where it has got to", () => {
    const r = room();
    // Alone in the room, a listens first, then chooses.
    const a = visitor(r, "aa", 100);
    expect(a.begun).toEqual([]);
    pass(JUKE.settleMs + 10);
    expect(a.begun.map((x) => [x.work, x.from])).toEqual([[DOX, 0]]);
    pass(10);
    // b comes in 10 ms later: a still hosts, and b joins the Doxology where it has got to.
    const b = visitor(r, "bb", 101);
    pass(JUKE.settleMs + 10);
    expect(a.juke.hosting).toBe(true);
    expect(b.juke.hosting).toBe(false);
    expect(b.begun.map((x) => x.work)).toEqual([DOX]);
    // It began once a's word reached it (within the 0.6 s a newcomer's words are spread over), where the work had got to.
    expect(b.begun[0]!.from).toBeGreaterThanOrEqual(0.01);
    expect(b.begun[0]!.from).toBeLessThan(0.7);
    expect(b.begun[0]!.from * 1000).toBeCloseTo(b.begun[0]!.at - a.begun[0]!.at, 0);
    // b asks for the second work: the host's board shows it, by b's name.
    b.juke.ask(SECOND);
    expect(a.juke.board.next.map((q) => [q.work, q.askedBy])).toEqual([[SECOND, ["Name bb"]]]);
    expect(b.juke.board.mine).toBe(SECOND);
    // The Doxology ends for both; after the interval the host begins the second, and both begin it at its start.
    a.juke.ended();
    b.juke.ended();
    pass(8000 + 10);
    expect(a.juke.board.now?.work).toBe(SECOND);
    pass(JUKE.leadMs);
    expect(a.begun.at(-1)).toMatchObject({ work: SECOND, from: 0 });
    expect(b.begun.at(-1)).toMatchObject({ work: SECOND, from: 0 });
    expect(a.begun.at(-1)!.at).toBe(b.begun.at(-1)!.at);
    // b's ask is spent.
    expect(b.juke.board.mine).toBeNull();
    expect(a.juke.board.queue).toEqual([]);
    // A newcomer five seconds in joins it five seconds in.
    pass(5000);
    const c = visitor(r, "cc", 102);
    pass(700);
    expect(c.begun.map((x) => x.work)).toEqual([SECOND]);
    expect(c.begun[0]!.from).toBeGreaterThanOrEqual(5);
    expect(c.begun[0]!.from).toBeLessThan(5.7);
    expect(c.juke.board.now?.work).toBe(SECOND);
    for (const v of [a, b, c]) v.juke.dispose();
  });

  it("the host leaving hands over to the next longest present, who chooses after the work", () => {
    const r = room();
    const a = visitor(r, "aa", 100);
    const b = visitor(r, "bb", 101);
    pass(JUKE.settleMs + 10);
    expect(a.juke.board.now).not.toBeNull();
    r.leave("aa");
    a.juke.dispose();
    expect(b.juke.hosting).toBe(true);
    const was = b.juke.board.now!.work;
    b.juke.ended();
    pass(8000 + 10);
    expect(b.juke.board.now?.work).toBe(WORKS.find((w) => w !== was));
    b.juke.dispose();
  });

  it("an ask goes with its asker", () => {
    const r = room();
    const a = visitor(r, "aa", 100);
    const b = visitor(r, "bb", 101);
    pass(JUKE.settleMs + 10);
    b.juke.ask(SECOND);
    expect(a.juke.board.queue.length).toBe(1);
    r.leave("bb");
    expect(a.juke.board.queue).toEqual([]);
    a.juke.dispose();
    b.juke.dispose();
  });

  it("a member's word is taken only from the host; another's now is not followed", () => {
    const r = room();
    const a = visitor(r, "aa", 100);
    const b = visitor(r, "bb", 101);
    pass(JUKE.settleMs + JUKE.leadMs + 10);
    const playing = b.juke.board.now?.work;
    // c, newest, says something else plays: nobody follows it.
    const cc = r.channel("cc", 105);
    cc.send(jukeHere(105, null));
    cc.send(jukeNow(WORKS.find((w) => w !== playing)!, clock));
    expect(a.juke.board.now?.work).toBe(playing);
    expect(b.juke.board.now?.work).toBe(playing);
    a.juke.dispose();
    b.juke.dispose();
  });
});

describe("the menu's tab, \"Ask for the next piece\"", () => {
  it("a row for each work asks for it, and pressed again takes it back; the queue is listed with who asked", () => {
    const r = room();
    const a = visitor(r, "aa", 100);
    const b = visitor(r, "bb", 101);
    pass(JUKE.settleMs + 10);
    const rows: import("../src/ui/model.js").UiAction[] = [];
    const sections: string[] = [];
    jukeboxMenu(b.juke, { add: (...x) => rows.push(...x), addSection: (s) => sections.push(s.label) });
    expect(sections).toEqual(["Ask for the next piece"]);
    const label = (id: string) => {
      const row = rows.find((x) => x.id === id)!;
      return typeof row.label === "function" ? row.label() : row.label;
    };
    const ask = rows.find((x) => x.id === `jukebox-ask-${SECOND}`)!;
    expect(label(ask.id)).toBe("Ask for A second");
    void ask.act();
    expect(label(ask.id)).toMatch(/^Your ask: A second/);
    expect(rows.find((x) => x.id === "jukebox-q0")!.hidden!()).toBe(false);
    expect(label("jukebox-q0")).toBe("1. A second, asked by you");
    expect(a.juke.board.queue[0]!.askedBy).toEqual(["Name bb"]);
    void ask.act();
    expect(b.juke.board.mine).toBeNull();
    expect(a.juke.board.queue).toEqual([]);
    a.juke.dispose();
    b.juke.dispose();
  });
});
