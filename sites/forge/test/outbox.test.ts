import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { keep, kept, outboxRows, type Result } from "../src/outbox.js";

vi.mock("nswp-sdk/menu", () => ({ arrivesUnseen: () => false }));

const stored = new Map<string, string>(), KEY = "forge:unsent-tests";
const bit = "Mozilla/5.0 (X11; Linux x86_64) Chrome/150.0.0.0 BitBrowser/1.5-2026-12-22-overlap Wolvic/1.5-2026-12-22-overlap Safari/537.36";
beforeEach(() => {
  stored.clear();
  const page = {};
  vi.stubGlobal("window", Object.assign(page, { top: page }));
  vi.stubGlobal("location", new URL("https://forge.bitblocks.network/"));
  vi.stubGlobal("navigator", { userAgent: "Chrome/146.0.0.0" });
  vi.stubGlobal("localStorage", { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => stored.set(k, v) });
});
afterEach(() => vi.unstubAllGlobals());

const result = (n: number, state: Result["state"] = "refused", more: object = {}): Result => ({
  body: { v: 4, project: "forge", map: "palmbay640", nonce: n.toString(16).padStart(32, "0"), build: "c59d5a9d".repeat(4), keep: false, load: null, ran: { day: "2026-12-22", device: "quest_3s" }, ...more } as never,
  load: null, state,
});
/** The rows as they stand after a reload: nothing but what the browser kept. */
function menu(...statuses: number[]) {
  const post = vi.fn(async (_url: string, _init: RequestInit) => { const status = statuses.shift(); if (!status) throw Error("offline"); return { status }; });
  vi.stubGlobal("fetch", post);
  const controls = { add: vi.fn(), say: vi.fn() };
  const rows = outboxRows({ controls } as never, "out", "s", () => false);
  const shown = () => rows.filter((r) => !r.hidden!()).map((r) => (typeof r.label === "string" ? r.label : r.label()));
  const press = async (label: string) => {
    const row = rows.find((r) => !r.hidden!() && (typeof r.label === "string" ? r.label : r.label()) === label);
    row!.act();
    await new Promise((done) => setTimeout(done));
  };
  return { shown, press, controls, post, sent: () => post.mock.calls.map(([, init]) => JSON.parse(String(init.body)).nonce as string) };
}
const line = (why: string) => "Palm Bay 640 m · 2026-12-22 · build c59d5a9d. Not sent yet. Kept here. " + why;

it("shows after a reload what wasn't sent, with the build it was run on, and sends the very same again", async () => {
  const before = result(1);
  expect(keep(before)).toBe(true);
  const w = menu(204);
  expect(w.shown()).toEqual([line("BitPulse doesn't take this result yet."), "Send again", "Remove unsent results from this browser"]);
  await w.press("Send again");
  expect(String(w.post.mock.calls[0][1].body)).toBe(JSON.stringify(before.body));
  expect([w.shown(), kept()]).toEqual([[], []]);
  expect(w.controls.say).toHaveBeenLastCalledWith("Done and sent. BitPulse has it · 0000000000");
});

it("sends a test's own result to the address for those, and one an older Forge kept to the one it may have reached", async () => {
  keep(result(1));
  keep({ ...result(2), own: true });
  const w = menu(204, 204);
  await w.press("Send again · 2 results");
  expect(w.post.mock.calls.map(([url]) => String(url).split("/").at(-1))).toEqual(["diagnostics", "automatic"]);
});

it("keeps a sculpting result too, under its own name", () => {
  const { map: _, keep: __, ...body } = result(3).body as unknown as Record<string, unknown>, group = { strokes: 3 };
  expect(keep({ own: true, body: { ...body, v: 7, small: group, large: group }, load: null, state: "refused" } as never)).toBe(true);
  expect(menu().shown()[0]).toBe("Sculpting · 2026-12-22 · build c59d5a9d. Not sent yet. Kept here. BitPulse doesn't take this result yet.");
});

it("keeps a drawing-order result under its own name, and only for the address of the tests' own results", () => {
  const order = { ...result(4, "refused", { v: 8, map: "bellwater640", drawOrders: [[576, 1020, 492]] }), own: true as const };
  expect(keep({ ...order, own: undefined })).toBe(false);
  expect(keep(order)).toBe(true);
  expect(menu().shown()[0]).toMatch(/^Drawing order · 2026-12-22 · build c59d5a9d\. Not sent yet/);
});

it("keeps the five newest, sends the oldest first, and stops when BitPulse doesn't answer", async () => {
  for (let n = 1; n <= 6; n++) keep(result(n));
  keep(result(6, "limit"));
  expect(kept().map((r) => +r.body.nonce)).toEqual([6, 5, 4, 3, 2]);
  const w = menu(204, 400, 503);
  await w.press("Send again · 5 results");
  expect(w.sent().map(Number)).toEqual([2, 3, 4]);
  expect(kept().map((r) => [+r.body.nonce, r.state])).toEqual([[6, "limit"], [5, "refused"], [4, "closed"], [3, "refused"]]);
  await w.press("Remove unsent results from this browser");
  expect(w.shown()).toEqual([]);
});

it("a page that closed while sending leaves the result to send again, and one kept with sharing off waits for a press", async () => {
  keep(result(1, "sending"));
  expect(menu().shown()[0]).toBe(line("Couldn't reach BitPulse."));
  stored.clear();
  keep(result(2, "off"));
  const w = menu(204);
  expect(w.shown().slice(0, 2)).toEqual(["Palm Bay 640 m · 2026-12-22 · build c59d5a9d. Sharing test results is off, so nothing was sent. Kept here.", "Send"]);
  await w.press("Send");
  expect(w.sent()).toHaveLength(1);
  // Never for who asks not to be tracked, and it says so.
  keep(result(3));
  vi.stubGlobal("navigator", { doNotTrack: "1" });
  const quiet = menu(204);
  expect(quiet.shown()).toEqual(["Palm Bay 640 m · 2026-12-22 · build c59d5a9d. Your browser asks not to be tracked, so nothing is sent.", "Remove unsent results from this browser"]);
});

it("asks which Quest once, before the first test, in BitBrowser only", async () => {
  expect(menu().shown()).toEqual([]);
  vi.stubGlobal("navigator", { userAgent: bit });
  const load = { seconds: 90 } as never;
  keep({ ...result(1, "asks", { ran: { day: "2026-12-22", device: "unspecified", deviceFrom: null } }), load });
  const w = menu(204);
  expect(w.shown().slice(0, 5)).toEqual([expect.stringMatching(/^Which Quest is this\? BitBrowser doesn't say.* You are asked once\.$/), "Quest 3S", "Quest 3", "Quest 2", "Quest Pro"]);
  // The answer sends what waited for it.
  await w.press("Quest 3S");
  expect(JSON.parse(String(w.post.mock.calls[0][1].body))).toMatchObject({ ran: { device: "quest_3s", deviceFrom: "person" }, load: { seconds: 90 } });
  expect([w.shown(), menu().shown()]).toEqual([[], []]);
});

it("reads nothing but whole results of ours from the browser", () => {
  for (const odd of ["", "{", "3", "null", "[null,3]", JSON.stringify([result(1, "refused", { map: "nowhere" }), result(2, "refused", { keep: true }), result(3, "refused", { nonce: "x" }), result(4, "refused", { more: "x".repeat(3100) }), result(5, "else" as never)])]) {
    stored.set(KEY, odd);
    expect(kept()).toEqual([]);
  }
  vi.stubGlobal("localStorage", undefined);
  expect([kept(), keep(result(1))]).toEqual([[], false]);
});
