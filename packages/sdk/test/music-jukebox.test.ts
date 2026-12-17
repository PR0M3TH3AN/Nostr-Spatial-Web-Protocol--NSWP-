import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BOARD_READS, boardLayout, boardLetterHeight, fitWords, Jukebox, JUKE, jukeboxBoard, jukeboxHost, jukeboxChoices, jukeboxMenu, pixelsAt, jukeboxPick, jukeboxQueue, jukeHere, jukeNow, jukePing, jukePong, readJukeWord, roomJukeboxChannel, type JukeboxChannel, type Programme } from "../src/music.js";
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
  it("ask the host's time and answer it, and read back", () => {
    expect(readJukeWord(jukePing(1765100001234.7))).toEqual({ t: "ping", sent: 1765100001234 });
    expect(readJukeWord(jukePong(1765100001234, 1765100001500))).toEqual({ t: "pong", sent: 1765100001234, host: 1765100001500 });
    for (const bad of ["juke:ping:", "juke:ping:-1", "juke:ping:1:2", "juke:pong:1", "juke:pong:1:x", `juke:pong:1:${"9".repeat(16)}`]) expect(readJukeWord(bad)).toBeNull();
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
function room(o: { delayMs?: number; said?: { from: string; to: string | undefined; word: string }[]; drop?: (word: string) => boolean } = {}) {
  const here = new Map<string, { since: number; ears: { heard(f: string, s: string): void; came(k: string): void; gone(k: string): void }[] }>();
  const channel = (key: string, since: number): JukeboxChannel => {
    here.set(key, { since, ears: [] });
    return {
      me: () => key,
      since: () => since,
      send: (word, to) => {
        o.said?.push({ from: key, to, word });
        if (o.drop?.(word)) return;
        const go = () => {
          for (const [k, m] of here) if (k !== key && (!to || to === k)) for (const e of m.ears) e.heard(key, word);
        };
        if (o.delayMs) setTimeout(go, o.delayMs);
        else go();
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
const visitor = (r: ReturnType<typeof room>, key: string, since: number, skewMs = 0) => {
  const begun: { work: string; from: number; at: number; keep: () => number | null }[] = [];
  const stopped: string[] = [];
  const juke = new Jukebox(programme, { begin: (work, from, keep) => begun.push({ work, from, at: clock, keep }), stop: (w) => stopped.push(w), titles: { [DOX]: "The Doxology", [SECOND]: "A second" }, now: () => clock + skewMs });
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
    // It began once a's word reached it (within the 0.6 s a newcomer's words are spread over) and a had answered its first
    // few asks of the time (0.2 s), where the work had got to.
    expect(b.begun[0]!.from).toBeGreaterThanOrEqual(0.01);
    expect(b.begun[0]!.from).toBeLessThan(1);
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
    // A newcomer five seconds in joins it five seconds in: once the members' words have come (0.6 s at most) and the
    // host has answered its first few asks of the time (0.2 s).
    pass(5000);
    const c = visitor(r, "cc", 102);
    pass(1000);
    expect(c.begun.map((x) => x.work)).toEqual([SECOND]);
    expect(c.begun[0]!.from).toBeGreaterThanOrEqual(5);
    expect(c.begun[0]!.from).toBeLessThan(6);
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

  it("a start whose timer comes late (a busy page) begins where the work has got to, not at its start", () => {
    const r = room();
    const a = visitor(r, "aa", 100);
    pass(JUKE.settleMs + 10);
    const b = visitor(r, "bb", 101);
    pass(JUKE.settleMs + 10);
    a.juke.ended();
    b.juke.ended();
    pass(8000 + 10);
    expect(a.juke.board.now).not.toBeNull();
    // b's page is busy through the start: its clock runs on, its timers come 45 ms after.
    const was = b.begun.length;
    clock += JUKE.leadMs + 45;
    vi.advanceTimersByTime(JUKE.leadMs + 45);
    expect(b.begun.length).toBe(was + 1);
    // Both pages' timers came late together here: each begins where the work is by its clock, the same place.
    const late = b.begun.at(-1)!.from;
    expect(late).toBeGreaterThan(0.03);
    expect(late).toBeLessThan(0.07);
    expect(a.begun.at(-1)!.from).toBeCloseTo(late, 3);
    for (const v of [a, b]) v.juke.dispose();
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

describe("the board, read from where it is seen", () => {
  // How tall a line `em` metres high, `d` metres off at eye height, looks on a view `w` by `h`, through the kit's camera.
  const seen = (em: number, d: number, w: number, h: number) => {
    const cam = new THREE.PerspectiveCamera(70, w / h, 0.05, 700);
    cam.position.set(0, 0, d);
    cam.lookAt(0, 0, 0);
    cam.updateMatrixWorld();
    const top = new THREE.Vector3(0, em / 2, 0).project(cam);
    const foot = new THREE.Vector3(0, -em / 2, 0).project(cam);
    return ((top.y - foot.y) / 2) * h;
  };
  it("from readFrom, its smallest words are as tall on a desk's screen as a menu row's (13 px), and larger on an upright phone", () => {
    for (const d of [15, 30, 35]) {
      const em = boardLetterHeight(d);
      expect(seen(em, d, 1280, 720)).toBeCloseTo(BOARD_READS.px, 1);
      expect(pixelsAt(em, d, 720)).toBeCloseTo(seen(em, d, 1280, 720), 3);
      expect(seen(em, d, 390, 844)).toBeGreaterThan(BOARD_READS.px);
    }
    // A phone on its side has a view 390 px tall: about half. Read from half as far, they are a menu row's again.
    expect(seen(boardLetterHeight(30), 30, 844, 390)).toBeCloseTo(7, 0);
    expect(seen(boardLetterHeight(60), 30, 844, 390)).toBeGreaterThanOrEqual(BOARD_READS.px - 0.5);
  });
  it("its size: 24 of its smallest words wide unless told, and every line at least that size", () => {
    expect(boardLetterHeight(30)).toBeCloseTo(0.759, 3);
    const r = room();
    const a = visitor(r, "aa", 100);
    const board = jukeboxBoard(a.juke, { readFrom: 30 });
    expect(board.userData.size.width).toBeCloseTo(24 * 0.759, 1);
    expect(board.userData.size.letters).toBeCloseTo(0.759, 3);
    expect(jukeboxBoard(a.juke, { readFrom: 30, width: 8 }).userData.size.width).toBe(8);
    a.juke.dispose();
  });

  const measure = (t: string, size: number) => t.length * 0.55 * size;
  const TITLE = "Doxology — OLD HUNDREDTH (source-transcription draft)";
  it("a long title wraps between words, smaller before it is cut, and never cut in a word", () => {
    const f = fitWords(TITLE, 20, measure, { size: 1.7, least: 1, most: 2 });
    expect(f.lines.length).toBeLessThanOrEqual(2);
    expect(f.size).toBeGreaterThanOrEqual(1);
    expect(f.lines.join(" ")).toBe(TITLE);
    for (const l of f.lines) expect(measure(l, f.size)).toBeLessThanOrEqual(20);
    // Too long for two lines even at the least size: whole words, then "…".
    const g = fitWords(`${TITLE} ${TITLE} ${TITLE}`, 20, measure, { size: 1.7, least: 1, most: 2 });
    expect(g.lines.length).toBe(2);
    expect(g.lines[1]!.endsWith(" …")).toBe(true);
    const words = new Set(`${TITLE}`.split(" "));
    for (const w of g.lines.join(" ").replace(" …", "").split(" ")) expect(words.has(w)).toBe(true);
  });
  it("the board's lines: none smaller than its smallest words, who asked under each, within its height", () => {
    const board = { now: { work: DOX, title: TITLE }, next: [0, 1, 2].map((i) => ({ work: `w${i}`, title: `${TITLE} ${i}`, askedBy: ["Guest 3bc8", "Ada"] })), queue: [0, 1, 2, 3, 4].map((i) => ({ work: `w${i}`, title: "x", askedBy: [] })), mine: null };
    const { lines, tallest } = boardLayout(board, 22, measure);
    expect(lines.every((l) => l.size >= 1)).toBe(true);
    expect(lines.filter((l) => l.kind === "asked").map((l) => l.text)).toEqual(Array(3).fill("asked by Guest 3bc8, Ada"));
    expect(lines.some((l) => l.text.startsWith("and 2 more"))).toBe(true);
    expect(Math.max(...lines.map((l) => l.y))).toBeLessThanOrEqual(tallest);
    expect(lines.some((l) => /\S…/.test(l.text))).toBe(false);
  });
});

describe("next: the asks, then the music's own choices", () => {
  const FOUR = ["hymns-doxology-old-hundredth", "christmas-o-come-o-come-emmanuel", "christmas-of-the-fathers-love-begotten", "christmas-lo-how-a-rose"];
  const four: Programme = { id: "jukebox", title: "Jukebox", works: FOUR, interval: 8 };
  const one = () => {
    const juke = new Jukebox(four, { begin: () => undefined, stop: () => undefined, now: () => clock });
    juke.setChannel(null);
    for (const w of FOUR) juke.progress(w, 1);
    juke.begin();
    return juke;
  };

  it("what the music would choose, one after another: never played first, in the programme's order, then the one played longest ago; those ready before those still being made", () => {
    const last = new Map([
      [FOUR[0]!, 300],
      [FOUR[2]!, 100],
    ]);
    expect(jukeboxChoices(FOUR, last, [], FOUR)).toEqual([FOUR[1], FOUR[3], FOUR[2], FOUR[0]]);
    expect(jukeboxChoices(FOUR, last, [FOUR[1]!], FOUR)).toEqual([FOUR[3], FOUR[2], FOUR[0]]);
    expect(jukeboxChoices(FOUR, last, [], [FOUR[0]!, FOUR[2]!])).toEqual([FOUR[2], FOUR[0], FOUR[1], FOUR[3]]);
    // Its first is what jukeboxPick begins when nobody asks.
    expect(jukeboxChoices(FOUR, last, [], [FOUR[0]!, FOUR[2]!])[0]).toBe(jukeboxPick([], [FOUR[0]!, FOUR[2]!], last, FOUR));
  });

  it("nobody asking, the board's next are the music's choices, each marked so; an ask goes before them, and what plays is never next", () => {
    const juke = one();
    expect(juke.board.now?.work).toBe(FOUR[0]);
    expect(juke.board.next.map((q) => [q.work, q.chosen, q.askedBy])).toEqual([
      [FOUR[1], "music", []],
      [FOUR[2], "music", []],
      [FOUR[3], "music", []],
    ]);
    juke.ask(FOUR[3]!);
    expect(juke.board.next.map((q) => [q.work, q.chosen])).toEqual([
      [FOUR[3], "asked"],
      [FOUR[1], "music"],
      [FOUR[2], "music"],
    ]);
    juke.dispose();
  });

  it("the host's word carries the asks, then the music's choices, as one plain list: a newcomer shows the host's choices; an older kit reads every one", () => {
    const r = room();
    const mk = (key: string, since: number) => {
      const juke = new Jukebox(four, { begin: () => undefined, stop: () => undefined, now: () => clock });
      juke.setChannel(r.channel(key, since));
      for (const w of FOUR) juke.progress(w, 1);
      juke.begin();
      return juke;
    };
    const heard: string[] = [];
    const a = mk("aa", 100);
    // An ear on the room, as an older kit's would be: what the host says, read by the reader every kit has.
    const ear = r.channel("zz", 99999);
    ear.listen({ heard: (_f, said) => heard.push(said), came: () => undefined, gone: () => undefined });
    pass(JUKE.settleMs + 10);
    const now = heard.map(readJukeWord).find((w) => w?.t === "now");
    expect(now).toEqual({ t: "now", work: FOUR[0], start: expect.any(Number), next: [FOUR[1], FOUR[2], FOUR[3]] });
    // A newcomer shows the host's own word on what comes next, as the music's choices.
    const b = mk("bb", 101);
    pass(JUKE.settleMs + 10);
    expect(b.hosting).toBe(false);
    expect(b.board.next.map((q) => [q.work, q.chosen])).toEqual([
      [FOUR[1], "music"],
      [FOUR[2], "music"],
      [FOUR[3], "music"],
    ]);
    // b asks for the last: on both boards it goes first, by b's name, and leaves the music's choices.
    b.ask(FOUR[3]!);
    for (const j of [a, b]) expect(j.board.next.map((q) => [q.work, q.chosen])).toEqual([
      [FOUR[3], "asked"],
      [FOUR[1], "music"],
      [FOUR[2], "music"],
    ]);
    a.dispose();
    b.dispose();
  });

  it("the board's lines: the music's choice said under each; 'more' counts only asks; as tall as its lines, never taller than the most it can show", () => {
    const measure = (t: string, size: number) => t.length * 0.5 * size;
    const titled = (w: string, chosen: "asked" | "music", askedBy: string[] = []) => ({ work: w, title: `Work ${w}`, askedBy, chosen });
    const none = { now: { work: "a", title: "Work a" }, next: [titled("b", "music"), titled("c", "music"), titled("d", "music")], queue: [], mine: null };
    const asked = { ...none, next: [titled("d", "asked", ["Ben"]), titled("b", "music"), titled("c", "music")], queue: [titled("d", "asked", ["Ben"])] };
    const empty = { now: { work: "a", title: "Work a" }, next: [], queue: [], mine: null };
    const l0 = boardLayout(none, 22, measure);
    expect(l0.lines.filter((l) => l.text === "the music's own choice").length).toBe(3);
    expect(l0.lines.some((l) => l.text.startsWith("and "))).toBe(false);
    const l1 = boardLayout(asked, 22, measure);
    expect(l1.lines.filter((l) => l.kind === "asked").map((l) => l.text)).toEqual(["asked by Ben"]);
    expect(l1.lines.filter((l) => l.text === "the music's own choice").length).toBe(2);
    expect(l1.lines.some((l) => l.text.startsWith("and "))).toBe(false);
    const l2 = boardLayout(empty, 22, measure);
    expect(l2.lines.map((l) => l.text)).toContain("Nobody has asked: the music chooses.");
    // As tall as its lines: the last line within it, and a board with less on it shorter.
    for (const l of [l0, l1, l2]) {
      expect(Math.max(...l.lines.map((x) => x.y))).toBeLessThan(l.height);
      expect(l.height).toBeLessThanOrEqual(l.tallest);
    }
    expect(l2.height).toBeLessThan(l0.height);
  });
});

describe("one time: the host's clock, as each member reads it", () => {
  it("begins each work with a keep: where it is now by the room's time, the same for everyone; null once it plays no more", () => {
    const r = room();
    const a = visitor(r, "aa", 100);
    pass(JUKE.settleMs + 10);
    const b = visitor(r, "bb", 101, 250);
    pass(JUKE.settleMs + 10);
    const [ka, kb] = [a.begun.at(-1)!.keep, b.begun.at(-1)!.keep];
    // b's clock is 250 ms ahead: his keep reads the host's, not his own.
    expect(ka()).toBeGreaterThan(0);
    expect((kb()! - ka()!) * 1000).toBeCloseTo(0, 6);
    pass(1000);
    expect((ka()! - (clock - (a.begun.at(-1)!.at - a.begun.at(-1)!.from * 1000)) / 1000) * 1000).toBeCloseTo(0, 6);
    // The work over and the next begun: the last work's keep says null, so nothing keeps to it.
    a.juke.ended();
    b.juke.ended();
    pass(8000 + JUKE.leadMs + 20);
    expect(ka()).toBeNull();
    expect(kb()).toBeNull();
    expect(a.begun.at(-1)!.keep()).not.toBeNull();
    for (const v of [a, b]) v.juke.dispose();
  });

  it("a member whose work began before the host answered (his clock 250 ms ahead) is kept to the host's clock once it does", () => {
    // The host's first answers are lost: b waits a second for them, then follows by his own clock.
    let answering = false;
    const r = room({ drop: (word) => word.startsWith("juke:pong:") && !answering });
    const a = visitor(r, "aa", 100);
    pass(JUKE.settleMs + 10);
    const b = visitor(r, "bb", 101, 250);
    pass(JUKE.settleMs + JUKE.holdForTimeMs + 10);
    expect(b.begun.map((x) => x.work)).toEqual([DOX]);
    expect(b.juke.time).toMatchObject({ answered: false });
    const [ka, kb] = [a.begun[0]!.keep, b.begun[0]!.keep];
    // By his own clock, his keep is 250 ms ahead of the room's.
    expect((kb()! - ka()!) * 1000).toBeCloseTo(250, 6);
    // The host answers his next ask (every 20 s): from then on his keep is the room's, and his performers move to it.
    answering = true;
    pass(JUKE.pingEveryMs + 10);
    expect(b.juke.time).toMatchObject({ answered: true, offsetMs: -250 });
    expect((kb()! - ka()!) * 1000).toBeCloseTo(0, 6);
    for (const v of [a, b]) v.juke.dispose();
  });

  it("a member whose clock is 250 ms ahead and whose start timer comes late begins where the host's work has got to", () => {
    const r = room();
    const a = visitor(r, "aa", 100);
    pass(JUKE.settleMs + 10);
    const b = visitor(r, "bb", 101, 250);
    pass(JUKE.settleMs + 10);
    a.juke.ended();
    b.juke.ended();
    pass(8000 + 10);
    // Both pages busy through the start: their timers come 45 ms after it. b reads where the work has got to by the
    // host's clock, not its own (which would put it 250 ms further in).
    const was = b.begun.length;
    clock += JUKE.leadMs + 45;
    vi.advanceTimersByTime(JUKE.leadMs + 45);
    expect(b.begun.length).toBe(was + 1);
    const late = a.begun.at(-1)!.from;
    expect(late).toBeGreaterThan(0.03);
    expect(late).toBeLessThan(0.07);
    expect(b.begun.at(-1)!.from).toBeCloseTo(late, 2);
    for (const v of [a, b]) v.juke.dispose();
  });
  it("a member whose clock is 250 ms ahead begins and joins with everyone, not 250 ms ahead", () => {
    const r = room();
    const a = visitor(r, "aa", 100);
    pass(JUKE.settleMs + 10);
    const b = visitor(r, "bb", 101, 250);
    pass(JUKE.settleMs + 10);
    expect(b.juke.time).toMatchObject({ offsetMs: -250, answered: true });
    // Joined mid-work: where the host's work has got to by the host's clock, the same moment for both.
    expect(b.begun.map((x) => x.work)).toEqual([DOX]);
    expect(b.begun[0]!.from * 1000).toBeCloseTo(b.begun[0]!.at - a.begun[0]!.at, 0);
    expect((b.juke.position(DOX)! - a.juke.position(DOX)!) * 1000).toBeCloseTo(0, 6);
    // The next work, begun by the host's word: at one moment for both.
    a.juke.ended();
    b.juke.ended();
    pass(8000 + JUKE.leadMs + 20);
    expect(a.begun.at(-1)).toMatchObject({ from: 0 });
    expect(b.begun.at(-1)!.work).toBe(a.begun.at(-1)!.work);
    expect(Math.abs(b.begun.at(-1)!.at - a.begun.at(-1)!.at)).toBeLessThanOrEqual(1);
    for (const v of [a, b]) v.juke.dispose();
  });

  it("over a room that takes 40 ms each way, half the round trip each way: within a millisecond", () => {
    const r = room({ delayMs: 40 });
    const a = visitor(r, "aa", 100);
    pass(JUKE.settleMs + 10);
    const b = visitor(r, "bb", 101, -1200);
    pass(JUKE.settleMs + 1000);
    const t = b.juke.time!;
    expect(t.tripMs).toBe(80);
    expect(Math.abs(t.offsetMs - 1200)).toBeLessThanOrEqual(1);
    expect(Math.abs(b.juke.position(DOX)! - a.juke.position(DOX)!) * 1000).toBeLessThanOrEqual(1);
    for (const v of [a, b]) v.juke.dispose();
  });

  it("the host's word is held for its first answer; a host that never answers is followed after a second, by the member's own clock", () => {
    const r = room();
    const a = visitor(r, "aa", 100);
    pass(JUKE.settleMs + 10);
    const b = visitor(r, "bb", 101, 300);
    pass(JUKE.settleMs + 10);
    a.juke.dispose();
    r.leave("aa");
    // An older kit's member, there longest: it hears no ping (its room carries none) and answers none.
    const quiet = r.channel("old", 99);
    quiet.listen({ heard: () => undefined, came: () => undefined, gone: () => undefined });
    quiet.send(jukeHere(99, null));
    quiet.send(jukeNow(SECOND, clock + 300 - 2000));
    const was = b.begun.length;
    expect(b.juke.hosting).toBe(false);
    // Held for an answer that never comes, then followed by b's own clock, as before.
    expect(b.juke.time).toMatchObject({ answered: false });
    pass(JUKE.holdForTimeMs - 100);
    expect(b.begun.length).toBe(was);
    pass(200);
    expect(b.begun.at(-1)!.work).toBe(SECOND);
    expect(b.begun.at(-1)!.from).toBeCloseTo(2 + JUKE.holdForTimeMs / 1000, 2);
    b.juke.dispose();
  });

  it("each member asks the host alone, a few times and then every 20 s: the host answers as many as there are, never their square", () => {
    const said: { from: string; to: string | undefined; word: string }[] = [];
    const r = room({ said });
    const host = visitor(r, "aa", 100);
    pass(JUKE.settleMs + 10);
    const rest = Array.from({ length: 6 }, (_, i) => visitor(r, `m${i}`, 101 + i));
    pass(JUKE.settleMs + 10);
    const pings = () => said.filter((x) => x.word.startsWith("juke:ping:"));
    // Joining, a newcomer asks whoever it counts as host as each member's word comes in (a few at most), each to them alone.
    expect(pings().every((x) => x.to !== undefined)).toBe(true);
    expect(pings().length).toBeLessThanOrEqual(rest.length * JUKE.pings * 2);
    // The host's word reaches a newcomer first (`came`), so it asks no one else, in any order of the rest's: at random,
    // a newcomer counted each earlier member it heard as host in turn, and the gate once counted 38 (2026-12-16).
    expect(pings().every((x) => x.to === "aa")).toBe(true);
    expect(said.filter((x) => x.word.startsWith("juke:pong:")).every((x) => x.to !== undefined)).toBe(true);
    // Settled: each asks the host alone, once every 20 s.
    said.length = 0;
    pass(JUKE.pingEveryMs + 10);
    expect(pings().map((x) => x.to)).toEqual(rest.map(() => "aa"));
    expect(new Set(pings().map((x) => x.from)).size).toBe(rest.length);
    expect(rest.every((v) => v.juke.time?.answered && v.juke.time.offsetMs === 0)).toBe(true);
    for (const v of [host, ...rest]) v.juke.dispose();
  });

  it("a host that leaves as someone joins: the newcomer settles on the next host alone, and plays where it does", () => {
    // The host answers a newcomer at once (`came`); it may be gone a moment later, before the rest have answered, or
    // before its own answer, or once its time has been asked. Whenever it goes, the newcomer counts the next as host.
    const bad: string[] = [];
    for (const goneAfter of [0, 1, 50, 150, 400, 700, 1500]) {
      const said: { from: string; to: string | undefined; word: string }[] = [];
      const r = room({ said });
      const a = visitor(r, "aa", 100);
      pass(JUKE.settleMs + 10);
      const b = visitor(r, "bb", 101);
      pass(JUKE.settleMs + 10);
      const c = visitor(r, "cc", 102);
      pass(goneAfter);
      r.leave("aa");
      a.juke.dispose();
      pass(JUKE.settleMs + JUKE.holdForTimeMs + 10);
      said.length = 0;
      pass(JUKE.pingEveryMs + 10);
      const asked = said.filter((x) => x.word.startsWith("juke:ping:") && x.from === "cc").map((x) => x.to);
      const w = b.juke.board.now?.work;
      const apart = w ? Math.round(Math.abs((c.juke.position(w) ?? NaN) - b.juke.position(w)!) * 1000) : NaN;
      const got = { bHosts: b.juke.hosting, cHosts: c.juke.hosting, time: c.juke.time, asked, apart, cNow: c.juke.board.now?.work ?? null, bNow: w ?? null, cBegun: c.begun.length };
      const ok = got.bHosts && !got.cHosts && got.time?.answered && got.time.offsetMs === 0 && asked.length === 1 && asked[0] === "bb" && apart <= 1;
      if (!ok) bad.push(`${goneAfter} ms: ${JSON.stringify(got)}`);
      for (const v of [b, c]) v.juke.dispose();
      vi.clearAllTimers();
    }
    expect(bad).toEqual([]);
  });

  it("an answer that wasn't asked for, or from anyone but the host, is not read", () => {
    const r = room();
    const a = visitor(r, "aa", 100);
    pass(JUKE.settleMs + 10);
    const b = visitor(r, "bb", 101);
    pass(JUKE.settleMs + 10);
    const before = b.juke.time!.offsetMs;
    const c = r.channel("cc", 102);
    c.send(jukePong(clock, clock + 90_000), "bb");
    r.channel("aa2", 103);
    expect(b.juke.time!.offsetMs).toBe(before);
    for (const v of [a, b]) v.juke.dispose();
  });
});
