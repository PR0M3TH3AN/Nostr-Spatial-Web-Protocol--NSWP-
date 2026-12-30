import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { keep, kept, outboxRows, sendKept, type Result } from "../src/outbox.js";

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
  body: { v: 4, project: "forge", map: "palmbay640", nonce: n.toString(16).padStart(32, "0"), session: "xr", build: "c59d5a9d".repeat(4), keep: false, load: null, ran: { day: "2026-12-22", device: "quest_3s" }, ...more } as never,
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
  keep(result(21));
  keep({ ...result(22), own: true });
  const w = menu(204, 204);
  await w.press("Send again · 2 results");
  expect(w.post.mock.calls.map(([url]) => String(url).split("/").at(-1))).toEqual(["diagnostics", "automatic"]);
});

it("keeps a result as large as BitPulse takes one, and none larger", () => {
  const size = (n: number) => { const r = result(31), room = n - JSON.stringify({ ...r.body, more: "" }).length; return { ...r, body: { ...r.body, more: "x".repeat(room) } } as Result; };
  expect(JSON.stringify(size(4096).body).length).toBe(4096);
  expect([keep(size(4096)), kept().length]).toEqual([true, 1]);
  expect(keep(size(4097))).toBe(false);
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
  keep(result(23, "sending"));
  expect(menu().shown().slice(0, 2)).toEqual([line("Couldn't reach BitPulse."), "Send again"]);
  stored.clear();
  keep(result(24, "off"));
  const w = menu(204);
  expect(w.shown().slice(0, 2)).toEqual(["Palm Bay 640 m · 2026-12-22 · build c59d5a9d. Sharing test results was off, so nothing was sent. Kept here.", "Send"]);
  await w.press("Send");
  expect(w.sent()).toHaveLength(1);
  // Never for who asks not to be tracked, and it says so.
  keep(result(3));
  vi.stubGlobal("navigator", { doNotTrack: "1" });
  const quiet = menu(204);
  expect(quiet.shown()).toEqual(["Palm Bay 640 m · 2026-12-22 · build c59d5a9d. Your browser asks not to be tracked, so nothing is sent.", "Remove unsent results from this browser"]);
});

it("names the headset it assumes in one row, in BitBrowser only, and lets a press correct it", async () => {
  expect(menu().shown()).toEqual([]);
  vi.stubGlobal("navigator", { userAgent: bit });
  const w = menu();
  expect(w.shown()).toEqual(["Headset · Quest 3S"]);
  await w.press("Headset · Quest 3S");
  expect([w.shown(), stored.get("forge:speed-quest")]).toEqual([["Headset · Quest 3"], "quest_3"]);
  for (const now of ["Quest 3", "Quest 2", "Quest Pro"]) await w.press("Headset · " + now);
  expect([menu().shown(), stored.get("forge:speed-quest")]).toEqual([["Headset · Quest 3S"], "quest_3s"]);
});

const arrive = async (...statuses: number[]) => { const w = menu(...statuses); await sendKept(() => {}); return w; };
it("sends on the next arrival what couldn't go, once, the oldest first", async () => {
  keep(result(11, "unconfirmed"));
  keep(result(12, "sending"));
  const w = await arrive(204, 204);
  expect(w.sent()).toEqual([result(11), result(12)].map((r) => r.body.nonce));
  expect([kept(), w.controls.say.mock.calls]).toEqual([[], []]);
  // Where nobody answers, the next isn't tried. Each has one try by itself, and then waits for a press.
  keep(result(13, "unconfirmed"));
  keep(result(14, "sending"));
  for (const n of [13, 14]) expect((await arrive()).sent()).toEqual([result(n).body.nonce]);
  expect(kept().map((r) => r.state)).toEqual(["unconfirmed", "unconfirmed"]);
  const later = await arrive(204, 204);
  expect(later.post).not.toHaveBeenCalled();
  await later.press("Send again · 2 results");
  expect(kept()).toEqual([]);
});

it("sends nothing on arrival with sharing off, where it may not, or of what BitPulse refused or somebody kept", async () => {
  keep(result(15, "unconfirmed"));
  stored.set("forge:share-tests", "0");
  expect((await arrive(204)).post).not.toHaveBeenCalled();
  expect(menu().shown().slice(0, 2)).toEqual([line("You can send it now."), "Send"]);
  stored.delete("forge:share-tests");
  const alone = window;
  vi.stubGlobal("window", { top: {} });
  const framed = await arrive(204);
  expect([framed.post.mock.calls.length, framed.shown()[0]]).toEqual([0, expect.stringMatching(/Nothing is sent from inside another site\./)]);
  vi.stubGlobal("window", alone);
  stored.set("nswp:unseen", "1");
  expect((await arrive(204)).post).not.toHaveBeenCalled();
  stored.delete("nswp:unseen");
  // It hasn't had its try yet.
  expect((await arrive(204)).post).toHaveBeenCalledTimes(1);
  keep(result(16, "refused"));
  keep(result(17, "off"));
  expect((await arrive(204)).post).not.toHaveBeenCalled();
});

it.each([["a visit that isn't counted", 31], ["a browser that asks not to be tracked", 41]] as const)("sends a result from %s only when somebody presses", async (visit, n) => {
  if (visit.startsWith("a visit")) stored.set("nswp:unseen", "1");
  else vi.stubGlobal("navigator", { userAgent: "Chrome/146.0.0.0", doNotTrack: "1" });
  keep(result(n, "unconfirmed"));
  expect((await arrive(204)).post).not.toHaveBeenCalled();
  stored.delete("nswp:unseen");
  vi.stubGlobal("navigator", { userAgent: "Chrome/146.0.0.0" });
  // Kept once more, as a test does when its answer comes: it is still that visit's result.
  keep(kept()[0]);
  for (let again = 0; again < 2; again++) expect((await arrive(204)).post).not.toHaveBeenCalled();
  const w = menu(0, 204);
  expect(w.shown().slice(0, 2)).toEqual([line("It goes only if you press Send."), "Send"]);
  // A press that got no answer is no leave to go later by itself.
  await w.press("Send");
  expect(w.shown().slice(0, 2)).toEqual([line("Couldn't reach BitPulse."), "Send again"]);
  expect((await arrive(204)).post).not.toHaveBeenCalled();
  const last = menu(204);
  await last.press("Send again");
  expect([last.sent(), kept()]).toEqual([[result(n).body.nonce], []]);
});

it("sends by itself what was measured where a page only couldn't send", async () => {
  const alone = window;
  vi.stubGlobal("window", { top: {} });
  keep(result(32, "unconfirmed"));
  vi.stubGlobal("window", alone);
  expect((await arrive(204)).sent()).toEqual([result(32).body.nonce]);
});

it("leaves what an older Forge kept without saying why for a press, and completes it then", async () => {
  const load = { seconds: 90 } as never, old = { browser: "bitbrowser", day: "2026-12-24", device: "unspecified", deviceFrom: null };
  vi.stubGlobal("navigator", { userAgent: bit });
  stored.set(KEY, JSON.stringify([{ ...result(34, "asks", { ran: old }), load }, result(33, "unconfirmed")]));
  const w = await arrive(204, 204);
  expect(w.post).not.toHaveBeenCalled();
  expect(w.shown().slice(1, 4)).toEqual([line("It goes only if you press Send.").replace("2026-12-22", "2026-12-24"), line("It goes only if you press Send."), "Send · 2 results"]);
  await w.press("Send · 2 results");
  // Whole now, with the headset it is taken for; the other as it was.
  expect(w.post.mock.calls.map(([, init]) => JSON.parse(String(init.body)))).toEqual([result(33).body, { ...result(34).body, ran: { ...old, device: "quest_3s" }, load }]);
  expect(kept()).toEqual([]);
});

/** Two that wait, with BitPulse's first answer still to come. */
const slow = () => {
  let answer!: () => void;
  const w = menu();
  w.post.mockImplementationOnce(() => new Promise((done) => { answer = () => done({ status: 204 }); })).mockResolvedValue({ status: 204 });
  return { ...w, answer: async () => { answer(); await new Promise((done) => setTimeout(done)); } };
};
it.each([["switched off", 50], ["removed", 52], ["left alone", 54]] as const)("looks again before each one that goes by itself: %s", async (then, n) => {
  keep(result(n, "unconfirmed"));
  keep(result(n + 1, "unconfirmed"));
  const w = slow(), all = sendKept(() => {});
  expect(w.post).toHaveBeenCalledTimes(1);
  if (then === "switched off") stored.set("forge:share-tests", "0");
  if (then === "removed") await w.press("Remove unsent results from this browser");
  await w.answer();
  await all;
  expect(w.sent().map((n) => parseInt(n, 16))).toEqual(then === "left alone" ? [n, n + 1] : [n]);
  expect(kept().map((r) => parseInt(r.body.nonce, 16))).toEqual(then === "switched off" ? [n + 1] : []);
});

it("a press goes on through its list with sharing off, and leaves out what was removed meanwhile", async () => {
  stored.set("forge:share-tests", "0");
  for (const n of [37, 38, 39]) keep(result(n, "off"));
  const w = slow();
  await w.press("Send · 3 results");
  stored.set(KEY, JSON.stringify(kept().filter((r) => parseInt(r.body.nonce, 16) !== 38)));
  await w.answer();
  expect(w.sent().map((n) => parseInt(n, 16))).toEqual([37, 39]);
  // Kept with sharing off, read with it on.
  keep(result(40, "off"));
  stored.delete("forge:share-tests");
  expect(menu().shown()[0]).toMatch(/ Sharing test results was off, so nothing was sent\. Kept here\.$/);
});

it("reads nothing but whole results of ours from the browser", () => {
  for (const odd of ["", "{", "3", "null", "[null,3]", JSON.stringify([result(1, "refused", { map: "nowhere" }), result(2, "refused", { keep: true }), result(3, "refused", { nonce: "x" }), result(4, "refused", { more: "x".repeat(4100) }), result(5, "else" as never)])]) {
    stored.set(KEY, odd);
    expect(kept()).toEqual([]);
  }
  vi.stubGlobal("localStorage", undefined);
  expect([kept(), keep(result(1))]).toEqual([[], false]);
});

it("keeps an existing automatic backlog when opening with five visible rows",()=>{
  stored.set(KEY,JSON.stringify(Array.from({length:33},(_,i)=>result(33-i))));
  expect(kept()).toHaveLength(33);
  expect(keep(result(34))).toBe(true);
  expect(kept()).toHaveLength(34);
  expect(+kept().at(-1)!.body.nonce).toBe(1);
});
