// When a world that saves itself sends something (stream-pace.ts, stream-saver.ts): the rules one by one, and then three hours of
// fast sculpting with every send counted. The clock is a made-up one, and so is the account.
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Late, Today } from "../src/sending.js";
import { dayEnds, due, leaving, PACE, pause, RECORD_FULL, RECORD_MOST, spent, type Stand } from "../src/stream-pace.js";
import { LOOK_AGAIN, Saver, type Here } from "../src/stream-saver.js";
import { streamed } from "../src/streamed.js";
import type { EditRecord } from "../src/workshop-records.js";

const MIN = 60_000, now = Date.UTC(2026, 11, 28, 15), world = "a".repeat(24);
const at = (more: Partial<Stand>): Stand => ({ now, folder: true, large: true, based: true, unsaved: false, length: 0, fits: true, sent: [], ...more });

test("a record goes half a minute after a change, and then every two minutes, or ten without the larger storage", () => {
  expect(due(at({}))).toBeUndefined();
  expect(due(at({ waits: now }))).toEqual({ what: "record", at: now + PACE.gather });
  expect(due(at({ waits: now, record: now - 10_000 }))).toEqual({ what: "record", at: now - 10_000 + PACE.record });
  expect(due(at({ waits: now, record: now - 10_000, large: false }))).toEqual({ what: "record", at: now - 10_000 + PACE.recordSmall });
});
test("a full record is a version early, but never within ten minutes of the last one", () => {
  for (const full of [{ fits: false }, { based: false }]) expect(due(at({ waits: now - MIN, version: now - 3 * MIN, ...full }))).toEqual({ what: "version", at: now + 7 * MIN });
  // Three quarters full: there is still room for a record meanwhile.
  expect(due(at({ waits: now, version: now - 3 * MIN, length: RECORD_FULL }))).toEqual({ what: "record", at: now + PACE.gather });
  expect(due(at({ waits: now - MIN, version: now - 11 * MIN, length: RECORD_FULL }))).toEqual({ what: "version", at: now - MIN + PACE.gather });
});
test("without the folder: a first save is theirs, everything after it goes as records, and a version only when the record is full", () => {
  expect(due(at({ folder: false, unsaved: true, based: false, waits: now }))).toBeUndefined();
  expect(due(at({ folder: false, since: now }))).toBeUndefined();
  expect(due(at({ folder: false, since: now, length: RECORD_FULL }))).toEqual({ what: "version", at: now + PACE.first });
  expect(due(at({ unsaved: true, based: false, waits: now }))).toEqual({ what: "version", at: now + PACE.first });
});
test("nobody who walks in the world feels a version that needn't be, and one that has to be is made all the same", () => {
  expect(due(at({ since: now }))).toEqual({ what: "version", at: now + PACE.version });
  expect(due(at({ since: now, version: now - MIN }))).toEqual({ what: "version", at: now - MIN + PACE.versionQuiet });
  expect(due(at({ since: now, walked: true }))).toBeUndefined();
  expect(due(at({ since: now, walked: true, length: RECORD_FULL }))!.what).toBe("version");
});
test("the last fifth of the day's files is for a press, and the rest waits until the day ends", () => {
  const until = now + 4 * 60 * MIN, today = { used: 144, of: 180, until };
  expect([spent(today, now), spent({ ...today, used: 143 }, now), spent(today, until)]).toEqual([true, false, false]);
  expect(due(at({ waits: now, fits: false, today }))).toEqual({ what: "version", at: until });
  // Records are no files.
  expect(due(at({ waits: now, today }))!.what).toBe("record");
});
test("five in ten minutes go by the clock, and the sixth is kept for leaving; and nothing before a time somebody named", () => {
  const sent = [9, 8, 7, 6, 5, 4].map((m) => now - m * MIN);
  expect(due(at({ waits: now - 5 * MIN, sent: sent.slice(1) }))!.at).toBe(now + 2 * MIN);
  expect(due(at({ waits: now - 5 * MIN, rest: now + 5 * MIN }))!.at).toBe(now + 5 * MIN);
  expect([1, 2, 3, 4, 5, 50].map(pause)).toEqual([30_000, MIN, 2 * MIN, 5 * MIN, 10 * MIN, 10 * MIN]);
});

test("a hand that rests ten seconds: the first few times it goes at once, and then by the clock", () => {
  expect(due(at({ waits: now - 9000, last: now }))).toEqual({ what: "record", at: now + PACE.pause });
  expect(due(at({ waits: now, last: now, record: now - 20_000, sent: [now - 20_000] }))!.at).toBe(now + PACE.pause);
  const sent = [3, 2, 1].map((m) => now - m * MIN);
  expect(due(at({ waits: now, last: now, record: now - MIN, sent }))!.at).toBe(now + MIN);
  // Still drawing: each stroke moves the pause, and the clock's own time stands.
  expect(due(at({ waits: now - 25_000, last: now }))!.at).toBe(now + 5000);
});
test("leaving: what waits goes at once, if anything may", () => {
  const five = [5, 4, 3, 2, 1].map((m) => now - m * MIN);
  expect(leaving(at({}))).toBeUndefined();
  expect(leaving(at({ waits: now, sent: five }))).toBe("record");
  expect(leaving(at({ waits: now, sent: [now - 6 * MIN, ...five] }))).toBeUndefined();
  expect(leaving(at({ waits: now, rest: now + 1 }))).toBeUndefined();
  expect(leaving(at({ waits: now, based: false, unsaved: true }))).toBe("version");
  expect(leaving(at({ waits: now, based: false, version: now - 9 * MIN }))).toBeUndefined();
  expect(leaving(at({ waits: now, based: false, unsaved: true, folder: false }))).toBeUndefined();
});

test("a record more than the day's share waits for the next day, and a version in the folder goes instead", () => {
  const small = { large: false, wrote: PACE.dailySmall }, all = { wrote: PACE.daily }, end = dayEnds(now);
  for (const day of [small, all]) {
    expect(due(at({ waits: now, since: now, last: now, ...day }))).toEqual({ what: "version", at: now + PACE.version });
    // Whoever walks has them, too: nothing else goes. But not for what the record already has.
    expect(due(at({ waits: now, since: now, walked: true, ...day }))!.what).toBe("version");
    expect(due(at({ since: now, walked: true, ...day }))).toBeUndefined();
    expect(leaving(at({ waits: now, ...day }))).toBe("version");
    // Without the folder both are records.
    expect(due(at({ folder: false, waits: now, ...day }))!.at).toBe(end);
    expect(due(at({ folder: false, waits: now, fits: false, ...day }))!.at).toBe(end);
    expect(leaving(at({ folder: false, waits: now, ...day }))).toBeUndefined();
  }
  // From half of it on, by the clock alone.
  expect(due(at({ large: false, wrote: PACE.dailySmall / 2, waits: now, last: now, record: now - MIN }))!.at).toBe(now + 9 * MIN);
});

test("without the folder a version goes only where all of its records still fit into the day", () => {
  const s = { folder: false, large: false, waits: now, since: now, fits: false, version: now - 3 * PACE.versionRecords }, end = dayEnds(now);
  expect(due(at({ ...s, wrote: 9, cost: 50 }))!.at).toBe(now + PACE.first);
  expect(due(at({ ...s, wrote: 11, cost: 50 }))!.at).toBe(end);
  expect(due(at({ ...s, wrote: 55, cost: 3 }))!.at).toBe(now + PACE.first);
  // Not counted on this device yet.
  expect(due(at({ ...s, wrote: 30 }))!.at).toBe(now + PACE.first);
  expect(due(at({ ...s, wrote: 31 }))!.at).toBe(end);
  // Three devices of theirs, each with its whole day, and the account still has room.
  expect(3 * PACE.dailySmall).toBeLessThan(200);
});

/** An account that takes what the saver gives it, and counts. A stroke takes 1.6 KB in the record. */
function made(more: Partial<Here> = {}) {
  const all = new Map<string, string>(), a = {
    n: 0, held: 0, inVersion: 0, going: false, says: undefined as (() => void) | undefined, goes: undefined as ((what: "record" | "version") => void) | undefined, holds: true, sends: [] as [what: "record" | "version", at: number][], here: true, more,
    store: { getItem: (k: string) => all.get(k) ?? null, setItem: (k: string, v: string) => void all.set(k, v) },
  };
  const page = () => {
    const s: Saver = new Saver({
      here: () => a.here ? { world, folder: true, large: true, based: a.inVersion > 0, unsaved: a.inVersion === 0, going: a.going, ...a.more } : undefined,
      record: async () => {
        a.says?.();
        const length = (a.n - a.inVersion) * 1600 + 200, fits = length <= RECORD_MOST;
        if (fits) a.held = a.n, a.sends.push(["record", Date.now()]), a.goes?.("record");
        return { length, fits, upTo: { me: a.held } };
      },
      version: async () => {
        a.says?.();
        const n = a.n, cut = Date.now();
        a.sends.push(["version", cut]);
        a.goes?.("version");
        a.going = true;
        setTimeout(() => { a.inVersion = Math.max(a.inVersion, n); a.held = Math.max(a.held, n); s.saved(world, cut); a.going = false; }, 4000);
        return true;
      },
      holds: async () => a.holds, store: a.store, key: () => "by-itself", told: () => {},
    });
    return s;
  };
  return { a, page };
}
/** Building from midnight to midnight, a stroke every quarter of a minute, and to the other device and back every few minutes: as many records as there can be. */
async function wholeDay(more: Partial<Here>, version: number) {
  vi.setSystemTime(dayEnds(now));
  const { a, page } = made(more), s = page(), end = dayEnds(Date.now());
  a.inVersion = a.n = a.held = 1;
  s.opened(world, [], true);
  let wrote = 0, behind = 0, since = Date.now();
  a.goes = (what) => { for (let n = what === "record" ? 1 : version; n; n--) wrote++, s.wrote(); };
  for (let n = 0; Date.now() < end - 20_000; n++) {
    if (n % 20 === 19) void s.leave();
    a.n++;
    s.changed(world);
    await vi.advanceTimersByTimeAsync(15_000);
    if (a.held >= a.n - 1) since = Date.now();
    behind = Math.max(behind, Date.now() - since);
  }
  const day = wrote, files = a.sends.filter(([w]) => w === "version").length, says = s.says(world);
  await vi.advanceTimersByTimeAsync(20 * MIN);
  const after = a.held;
  s.stop();
  return { wrote: day, files, last: Math.round((a.sends.filter(([, t]) => t < end).at(-1)![1] - dayEnds(now)) / MIN), behind: behind / MIN, until: says.until, after, all: a.n };
}
for (const [who, more, version, records, behind] of [["the larger storage", {}, 0, PACE.daily, 31], ["the folder alone", { large: false }, 0, PACE.dailySmall, 31], ["no folder", { folder: false, large: false }, 10, PACE.dailySmall, Infinity]] as const)
  test("a whole day of building with " + who + " leaves most of the account's day to everything else", async () => {
    const got = await wholeDay(more, version);
    if (process.env.COUNT) console.log(who, JSON.stringify(got));
    expect(got.wrote).toBeLessThanOrEqual(records);
    expect(got.behind).toBeLessThanOrEqual(behind);
    // Files have a day of their own, 180 of them.
    if (!version) expect(got.files).toBeLessThanOrEqual(144);
    // Without the folder a day of it lasts for hours, not for one.
    expect(got.last).toBeGreaterThan(version ? 2 * 60 : 23 * 60);
    // Where nothing goes any more the line can say so, and the new day has it all.
    expect(got.until === undefined).toBe(!version);
    expect(got.after).toBe(got.all);
  }, 60_000);
test("the account says that its day is used up: versions go on in the folder", async () => {
  const { a, page } = made({ large: false }), s = page();
  a.inVersion = a.n = a.held = 1;
  s.opened(world, [], true);
  a.says = () => { if (!a.going && a.sends.length === 0 && a.n === 2 && Date.now() < now + 5 * MIN) throw new Today(); };
  a.n++;
  s.changed(world);
  await vi.advanceTimersByTimeAsync(12 * MIN);
  expect([a.sends.map(([w]) => w), a.held]).toEqual([["version"], 2]);
  s.stop();
});
const records = (sends: [string, number][]) => sends.filter(([w]) => w === "record");
const most = (sends: number[], within: number) => Math.max(0, ...sends.map((t) => sends.filter((o) => o >= t && o < t + within).length));
beforeEach(() => { vi.useFakeTimers({ now }); streamed.open = true; });
afterEach(() => { vi.useRealTimers(); streamed.open = false; });

for (const [who, more] of [["with the folder and the larger storage", {}], ["with the folder alone", { large: false }], ["without the folder", { folder: false, large: false }]] as const)
  test("three hours of fast sculpting, " + who + ": never more than six sends in ten minutes, and nothing waits for long", async () => {
    const { a, page } = made(more), s = page();
    if ("folder" in more) a.inVersion = 1, a.n = 1, a.held = 1;
    s.opened(world, [], a.inVersion > 0);
    let behind = 0, since = Date.now();
    // A stroke every six seconds, as fast as anybody goes on for hours.
    // Every so often they look at the other device, and come back.
    for (let n = 0; n < 1800; n++) {
      if (n % 50 === 49) void s.leave();
      a.n++;
      s.changed(world);
      await vi.advanceTimersByTimeAsync(6000);
      if (a.held >= a.n - 1) since = Date.now();
      behind = Math.max(behind, Date.now() - since);
    }
    const sends = a.sends.map(([, t]) => t), versions = a.sends.filter(([w]) => w === "version").map(([, t]) => t);
    expect(most(sends, 10 * MIN)).toBeLessThanOrEqual(PACE.most);
    expect(most(sends, MIN)).toBeLessThanOrEqual(2);
    expect(versions.every((t, i) => !i || t - versions[i - 1]! >= PACE.version)).toBe(true);
    // Relays were sent 31 records in 17 seconds before. This is all of three hours.
    expect(sends.length).toBeLessThanOrEqual(6 * 18);
    expect(behind).toBeLessThan(11 * MIN);
    // The hand rests: all of it is there soon, and then nothing goes out any more.
    await vi.advanceTimersByTimeAsync(45 * MIN);
    expect(a.held).toBe(a.n);
    const n = a.sends.length;
    await vi.advanceTimersByTimeAsync(5 * 60 * MIN);
    expect(a.sends.length).toBe(n);
    s.stop();
  });

test("a page that is closed and opened again sends no more often, and still knows what waits", async () => {
  const { a, page } = made();
  a.inVersion = a.held = a.n = 1;
  for (let n = 0; n < 60; n++) {
    const s = page();
    s.opened(world, [], true);
    a.n++;
    s.changed(world);
    await vi.advanceTimersByTimeAsync(40_000);
    s.stop();
  }
  expect(most(a.sends.map(([, t]) => t), 10 * MIN)).toBeLessThanOrEqual(PACE.most);
  const s = page();
  s.opened(world, [], true);
  await vi.advanceTimersByTimeAsync(30 * MIN);
  expect(a.held).toBe(a.n);
  s.stop();
});
test("what an earlier visit left on the device goes out, also where nobody noted that down", async () => {
  const { a, page } = made(), s = page();
  a.inVersion = 1, a.n = 3;
  s.opened(world, [{ n: "me-3", by: "me" } as EditRecord], true);
  await vi.advanceTimersByTimeAsync(PACE.gather + 1000);
  expect(a.held).toBe(3);
  expect(s.says(world)).toMatchObject({ all: true, at: expect.any(Number) });
  // The same page again: the record has it, and nothing is owed.
  const n = a.sends.length, again = page();
  again.opened(world, [{ n: "me-3", by: "me" } as EditRecord], true);
  await vi.advanceTimersByTimeAsync(20 * MIN);
  expect(records(a.sends.slice(n))).toEqual([]);
  s.stop(), again.stop();
});
test("a version an earlier visit left in line gets there: what was built after it still goes out", async () => {
  const { a, page } = made(), s = page();
  a.inVersion = 1, a.n = 3, a.going = true;
  s.opened(world, [{ n: "me-3", by: "me" } as EditRecord], false);
  a.inVersion = a.held = 2, a.going = false;
  s.saved(world);
  await vi.advanceTimersByTimeAsync(PACE.gather + 1000);
  expect(a.held).toBe(3);
  expect(s.says(world).all).toBe(true);
  s.stop();
});
test("an hour without a connection: few tries, nothing forgotten, and it goes at once when the connection is back", async () => {
  const { a, page } = made(), s = page();
  let tries = 0;
  a.inVersion = a.held = a.n = 1;
  s.opened(world, [], true);
  a.says = () => { tries++; throw new Late("No answer."); };
  for (let n = 0; n < 60; n++) { a.n++; s.changed(world); await vi.advanceTimersByTimeAsync(MIN); }
  expect(tries).toBeGreaterThan(3);
  expect(tries).toBeLessThan(12);
  expect(s.says(world).all).toBe(false);
  a.says = undefined;
  s.online();
  await vi.advanceTimersByTimeAsync(5000);
  expect(a.held).toBe(a.n);
  s.stop();
});
test("another device wrote over the record in the same moment: it is seen, and ours goes again", async () => {
  const { a, page } = made(), s = page();
  a.inVersion = 1, a.n = 2;
  s.opened(world, [], true);
  s.changed(world);
  await vi.advanceTimersByTimeAsync(PACE.gather + 1000);
  expect(records(a.sends)).toHaveLength(1);
  a.holds = false;
  await vi.advanceTimersByTimeAsync(LOOK_AGAIN + 1000);
  a.holds = true;
  await vi.advanceTimersByTimeAsync(PACE.record + PACE.gather);
  expect(records(a.sends)).toHaveLength(2);
  await vi.advanceTimersByTimeAsync(20 * MIN);
  expect(records(a.sends)).toHaveLength(2);
  s.stop();
});
test("built while a version was on its way: it goes afterwards, with no other stroke needed", async () => {
  const { a, page } = made(), s = page();
  a.n = 1;
  s.opened(world, [], false);
  s.changed(world);
  await vi.advanceTimersByTimeAsync(PACE.first + 1000);
  expect([a.sends.length, a.going]).toEqual([1, true]);
  a.n++, s.changed(world);
  await vi.advanceTimersByTimeAsync(2 * MIN);
  expect(a.held).toBe(2);
  s.stop();
});
test("leaving in the middle of it: the newest is there, and the pause after it sends nothing twice", async () => {
  const { a, page } = made(), s = page();
  a.inVersion = a.held = a.n = 1;
  s.opened(world, [], true);
  a.n++, s.changed(world);
  await vi.advanceTimersByTimeAsync(2000);
  await s.leave();
  expect([a.held, a.sends.length]).toEqual([2, 1]);
  await vi.advanceTimersByTimeAsync(MIN);
  await s.leave();
  expect(a.sends.length).toBe(1);
  s.stop();
});
test("shut, it does nothing at all", async () => {
  streamed.open = false;
  const { a, page } = made(), s = page();
  a.n = 5;
  s.plan();
  s.online();
  s.left();
  await s.leave();
  await vi.advanceTimersByTimeAsync(60 * MIN);
  expect(a.sends).toEqual([]);
  expect(a.store.getItem("by-itself")).toBeNull();
});
