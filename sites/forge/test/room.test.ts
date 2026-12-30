// The room for worlds at BitRelay: how full it is by the Forge's own saves, and that "Make room" is offered once by itself, after
// a save, and never takes anything without a yes. Asked of My Worlds itself (worlds-page.ts).
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { BITRELAY, finalizeEvent, getConversationKey, getPublicKey, sealSave } from "@nswp/core";
import { memory } from "./device-memory.js";
import { largeStore } from "./device-large.js";
import { account, open, pubkey, signer } from "./worlds-page.js";
import { about, guessedBytes, levelOf, noteSize, readSizes, roomFor, savedBytes, shareOf, shareWords, toWeigh, writeSizes } from "../src/room.js";
import { roomQuestion, whichOnes } from "../src/older.js";
import { standing, NONE_CAN_GO, type Standing } from "../src/standing.js";

const small = memory(), large = largeStore();
vi.stubGlobal("localStorage", small.store);
vi.stubGlobal("IDBKeyRange", large.IDBKeyRange);
vi.stubGlobal("indexedDB", { open: () => large.indexedDB.open() });
const { newRecipe, normalize, stateRoot } = await import("../src/voxel/recipe.js"), { fileOf, id, pack, packIndex, thumbnail, unpackShelf } = await import("../src/library.js");
type Entry = import("../src/library.js").Entry;
const prefix = "forge:user:" + pubkey + ":", flat = newRecipe(1), empty = normalize({ ...flat, terrain: { ...flat.terrain, heightMm: 0 } });
const strokes = (n: number) => normalize({ ...newRecipe(5), edits: Array.from({ length: n }, (_, i) => ({ id: i + 1, op: "dig" as const, pointsMm: [[(i + 1) * 1000, 0, 0]], radiusMm: 1500 })) });
afterEach(async () => { signer.state = "locked"; await new Promise((r) => setTimeout(r, 100)); });
beforeEach(() => { small.raw.clear(); large.raw.clear(); account.reset(); vi.spyOn(console, "warn").mockImplementation(() => {}); });

test("how large a save is there: worked out from its pieces, it is what the signed records take", () => {
  const key = crypto.getRandomValues(new Uint8Array(32)), conversationKey = getConversationKey(key, getPublicKey(key)), base = "fg-v-" + "a".repeat(24);
  for (const pieces of [[200], [4100], [30500], [30500, 12], [30500, 30500, 19000], [...Array<number>(16).fill(30500), 11111]]) {
    const real = pieces.reduce((all, chars, i) => {
      const text = "A".repeat(chars), data = i ? text : JSON.stringify({ format: "forge-chunks/1", first: text, ids: pieces.slice(1).map(() => "b".repeat(64)) });
      const e = finalizeEvent(sealSave({ conversationKey, world: "https://forge.bitblocks.network", slot: i ? base + "-" + i : base, data, now: 1_800_000_000 })!, key);
      return all + new TextEncoder().encode(JSON.stringify(e)).length;
    }, 0);
    expect(Math.abs(savedBytes(pieces) / real - 1)).toBeLessThan(pieces[0]! < 1000 ? 0.05 : 0.02);
  }
  expect(guessedBytes(30500, 16, 30500) / savedBytes([...Array<number>(16).fill(30500), 30500])).toBeGreaterThan(0.95);
});

test("how full the room is: what nobody weighed counts like the nearest, and a world nobody knows, as nothing", () => {
  const row = (world: string, n: number) => ({ world, date: n, event: (world + n).padEnd(64, "0").replace(/[^0-9a-f]/g, "0") }) as Entry;
  const rows = [...[1, 2, 3, 4].map((n) => row("a", n)), ...[1, 2, 3].map((n) => row("b", n)), { world: "c", date: 1 } as Entry], sizes = readSizes(null);
  expect(shareOf(rows, sizes, 1000)).toBe(0);
  // The newest and the oldest of each world; a version that is only on this device isn't there.
  expect(toWeigh(rows, sizes)).toEqual([rows[3], rows[0], rows[6], rows[4]]);
  noteSize(sizes, rows[0]!.event!, 100), noteSize(sizes, rows[3]!.event!, 200);
  expect(shareOf(rows, sizes, 1000)).toBe(60);
  expect(toWeigh(rows, sizes)).toEqual([rows[6], rows[4]]);
  // Remembered only for versions that are still there; anything else that stands in its place is nothing.
  expect(readSizes(writeSizes(sizes, rows.slice(1))).size).toBe(1);
  expect([readSizes("[3]").size, readSizes("{").size, readSizes('{"x":1,"aaaaaaaaaaaa":-4}').size]).toEqual([0, 0, 0]);
  expect([roomFor(true), roomFor(false)]).toEqual([9_000_000, 2_000_000]);
  expect([0, 69.9, 70, 84.9, 85, 140].map(levelOf)).toEqual([0, 0, 70, 70, 85, 85]);
  expect([72, 79.9, 86, 140].map(about)).toEqual([70, 75, 85, 95]);
});

test("the question says what they agree to, and the rest stands behind Which ones?", () => {
  const rows = [...Array<string>(9).fill("Harbour"), ...Array<string>(5).fill("Cabin")].map((name) => ({ world: name, name }) as Entry);
  expect(roomQuestion(rows, false, 72)).toBe("Your room for worlds on BitRelay is about 70 % full. Make room by letting 14 older versions go? New saves then take the place of older ones, now and from here on. That can't be undone.");
  expect(shareWords(86)).toBe("Your room for worlds on BitRelay is about 85 % full. Soon new saves won't fit.");
  // Opened by themselves while there is room enough: nothing is said of how full it is.
  expect(roomQuestion(rows, false, 30)).toMatch(/^Make room by letting 14/);
  expect(roomQuestion([], true)).toBe("Your room for worlds on BitRelay is full. Let older versions make room for new ones? While it is full, the last saves of earlier days go too. New saves then take the place of older ones, now and from here on. That can't be undone.");
  expect(whichOnes(rows)).toBe("Harbour: 9, Cabin: 5. Each world keeps its 5 newest saves, the last save of each of 5 earlier days, and every version you named. Links to versions that go stop working.");
});

test("beside the name: asked over a world that is safe, never over lost work, a choice or another question", () => {
  const at = Date.now() - 1000, base: Standing = { name: "Harbour", account: true, built: true, kept: true, saved: { at, all: true }, room: { share: 72 } }, say = (more: Partial<Standing>) => standing({ ...base, ...more });
  expect(say({})).toMatchObject({ line: "Room for worlds about 70 % full", since: "In your account", where: "look", warn: false, presses: ["let-go", "room-later"], more: "Your room for worlds on BitRelay is about 70 % full. Older versions can make room for new ones." });
  const side = { label: "", small: "", picture: () => null };
  for (const more of [{ kept: false }, { two: { now: side, other: side, looked: false } }, { arrived: "waits" as const }, { going: true }, { newer: true }, { saved: undefined }, { doubt: "gone" as const }])
    expect(say(more).presses).not.toContain("let-go");
  const full = { room: { full: "go" as const, waits: false }, bitrelay: { full: "Your room for worlds on BitRelay is full. Only public relays have this version." } };
  expect(say(full)).toMatchObject({ line: "In your account", presses: ["let-go"] });
  expect(say({ saved: undefined, room: { full: "go", waits: true } })).toMatchObject({ more: "Harbour is kept on this device. Your room for worlds on BitRelay is full, so your other devices don't have this save yet.", presses: ["let-go", "save"] });
  const stuck = { ...full, room: { full: "stuck" as const, waits: false } };
  expect(say(stuck).more).toContain(NONE_CAN_GO);
  expect(say(stuck).presses).toEqual(["delete-world", "more-room"]);
  // No page opens over a headset: there it is only said where it is.
  expect(say({ ...stuck, inXR: true })).toMatchObject({ presses: ["delete-world"], more: expect.stringContaining("Outside VR, My Worlds has the page for more room.") });
});

/** An account with one world saved so many times this morning, each save as large as `pieces` pieces. */
async function saved(times: number, pieces: number, name = "Harbour") {
  const rows: Entry[] = [], world = id();
  let parent: string | null = null;
  for (let i = 0; i < times; i++) {
    const recipe = newRecipe(i + 2), root = await stateRoot(recipe), info = { world, name, root, parent, seed: i + 2, count: 0, date: Date.now() - 600_000 + i * 1000, thumb: thumbnail([]) };
    // As long as a real piece. Nobody opens these: only how many there are is read.
    const first = i % 2 || pieces < 2 ? await pack(fileOf({ info, recipe })) : "A".repeat(30500);
    const e = account.write("fg-v-" + id(), JSON.stringify({ format: "forge-chunks/1", first, ids: Array<string>(pieces - 1).fill("c".repeat(64)) }));
    rows.unshift({ ...info, event: e.id, address: "a".repeat(64) });
    parent = root;
  }
  account.write("fg-h-" + world, JSON.stringify({ event: rows[0]!.event, root: rows[0]!.root, world }));
  account.write("forge-library-v1", await packIndex(rows));
  return rows;
}
const listed = async () => (await unpackShelf(account.read("forge-library-v1")!)).rows;
async function ready() {
  const page = await open(empty);
  Object.assign(signer, { canRelayPublish: true });
  await page.until(() => /versions? in your account/.test(page.line()));
  return page;
}
type Page = Awaited<ReturnType<typeof open>>;
const asks = (page: Page) => page.f.keeping.said()?.presses.includes("let-go");
async function save(page: Page, n: number, name?: string) {
  await page.draw(strokes(n));
  if (name) await page.press("fg-as", name); else page.f.keeping.press("save");
  const root = page.f.root;
  for (let i = 0; i < 1500 && !(await listed()).some((r) => r.root === root); i++) await new Promise((r) => setTimeout(r, 10));
  // What comes after a save is done by then: how full the room is was looked up.
  await page.until(() => { try { return Object.keys(JSON.parse(small.raw.get(prefix + "sizes") ?? "{}")).length > 0 && !page.f.keeping.part(); } catch { return false; } });
  await new Promise((r) => setTimeout(r, 150));
}

test("70 % full: it is asked after a save, once, nothing goes at a no, and it comes again only when the room is clearly fuller", async () => {
  // 9 saves of 17 pieces: about 6.5 of the 9 MB.
  await saved(9, 17);
  let page = await ready();
  expect([page.label("fg-room"), asks(page)]).toEqual(["Make room · 4 older versions…", false]);
  await save(page, 1, "Island");
  expect(await page.until(() => asks(page))).toBe(true);
  // A game, or something in their hand: it waits, and is told once after that.
  page.f.playing = true;
  expect(page.f.keeping.untold()).toBe(false);
  page.f.playing = false;
  page.f.placing = {};
  expect(page.f.keeping.untold()).toBe(false);
  page.f.placing = undefined;
  // A speed test has the page: nothing is asked in it.
  Object.defineProperty(page.f, "temporarySpeedScene", { value: true, configurable: true, writable: true });
  expect(page.f.keeping.untold()).toBe(false);
  page.f.temporarySpeedScene = false;
  page.f.performanceSample = { test: "bellwater640" };
  expect(page.f.keeping.untold()).toBe(false);
  page.f.performanceSample = undefined;
  expect(page.f.keeping.untold()).toBe(true);
  expect(page.f.keeping.tell()).toBe("Your room for worlds on BitRelay is about 70 % full. Older versions can make room for new ones.");
  expect(page.f.keeping.untold()).toBe(false);
  let opened = 0;
  page.f.openWorlds = () => void opened++;
  page.f.keeping.press("let-go");
  expect(opened).toBe(1);
  expect(page.label("fg-room-ask")).toMatch(/^Your room for worlds on BitRelay is about 70 % full\. Make room by letting 4 older versions go\? New saves/);
  expect([page.label("fg-room-yes"), page.label("fg-room-no"), page.label("fg-room-which"), page.label("fg-room-list"), page.label("fg-back")]).toEqual(["Let 4 older versions go", "Not now", "Which ones?", "", ""]);
  await page.press("fg-room-which");
  expect(page.label("fg-room-list")).toMatch(/^Harbour: 4\. Each world keeps its 5 newest saves/);
  await page.press("fg-room-no");
  expect([page.label("fg-room-ask"), page.label("fg-room"), asks(page), (await listed()).length]).toEqual(["", "Make room · 4 older versions…", false, 10]);
  expect(account.read("forge-older-v1")).toBeUndefined();
  // Another visit and another save at the same height: quiet.
  signer.state = "locked";
  page = await ready();
  await save(page, 2, "Tower");
  expect([asks(page), page.f.keeping.untold()]).toEqual([false, false]);
  expect(small.raw.get(prefix + "room-no")).toBe("70");
}, 90_000);

test("85 % full: asked again after a no, and a yes ends the asking for good", async () => {
  await saved(11, 17);
  small.raw.set(prefix + "room-no", "70");
  const page = await ready();
  await save(page, 1, "Island");
  expect(await page.until(() => asks(page))).toBe(true);
  expect(page.f.keeping.said().more).toMatch(/Soon new saves won't fit/);
  page.f.keeping.press("let-go");
  await page.press("fg-room-yes");
  expect(await page.until(() => page.said.some((s) => s.startsWith("6 older versions let go")), 30_000)).toBe(true);
  expect([(await listed()).length, asks(page), page.label("fg-room")]).toEqual([6, false, ""]);
  await save(page, 2, "Tower");
  expect(asks(page)).toBe(false);
}, 90_000);

test("a speed test that begins during a save has the page to itself: no older version is read beside it", async () => {
  // The oldest one is only ever read to learn how large the versions of that world are.
  const oldest = (await saved(9, 17)).at(-1)!.event!, page = await ready(), read = () => account.asked.some((f) => f.ids?.includes(oldest));
  Object.defineProperty(page.f, "temporarySpeedScene", { value: true, configurable: true, writable: true });
  await save(page, 1, "Island");
  expect([small.raw.has(prefix + "sizes"), read()]).toEqual([true, false]);
  page.f.temporarySpeedScene = false;
  await save(page, 2, "Tower");
  expect(await page.until(read)).toBe(true);
  expect(await page.until(() => asks(page))).toBe(true);
}, 60_000);

test("little is there, or nothing older could go: nobody is asked, and nothing is read for it", async () => {
  await saved(9, 1);
  let page = await ready();
  await save(page, 1, "Island");
  expect([asks(page), page.f.keeping.untold()]).toEqual([false, false]);
  signer.state = "locked";
  await new Promise((r) => setTimeout(r, 100));
  small.raw.clear(), large.raw.clear(), account.reset();
  signer.state = "unlocked";
  // Five large ones, which all stay. 34 pieces are the most whose addresses still fit into the first one.
  await saved(5, 34);
  page = await ready();
  await save(page, 1, "Island");
  expect([asks(page), page.label("fg-room")]).toEqual([false, ""]);
}, 60_000);

test("BitRelay is full: the save says so with a way on, and the version stays where it is", async () => {
  await saved(9, 1);
  const page = await ready();
  Object.assign(signer, { relayPublish: async () => ({ ok: false, why: "full", said: "restricted: your 10 MB on BitRelay is full: 10 MB kept." }) });
  account.says = (url) => (url === BITRELAY ? "rejected: auth-required: sign in as the author to use your BitLogin allowance" : "ok");
  await save(page, 1, "Island");
  expect(await page.until(() => asks(page))).toBe(true);
  expect(page.said.find((s) => s.startsWith("Saved, but"))).toBe("Saved, but your room for worlds on BitRelay is full. Only public relays have this version. My Worlds → Make room.");
  expect(page.f.keeping.tell()).toBe("Your room for worlds on BitRelay is full. Only public relays have this version.");
  page.f.keeping.press("let-go");
  expect(page.label("fg-room-ask")).toMatch(/^Your room for worlds on BitRelay is full\. Make room by letting 4 older versions go\?/);
}, 60_000);

test("full, and nothing older can go: it says what helps, with both presses", async () => {
  await saved(3, 1);
  const page = await ready(), opened: string[] = [];
  (window as any).open = (url: string) => void opened.push(url);
  Object.assign(signer, { relayPublish: async () => ({ ok: false, why: "full", said: "restricted: your 10 MB on BitRelay is full: 10 MB kept." }) });
  account.says = (url) => (url === BITRELAY ? "rejected: auth-required: sign in as the author to use your BitLogin allowance" : "ok");
  await save(page, 1, "Island");
  expect(await page.until(() => page.f.keeping.said().presses.includes("delete-world"))).toBe(true);
  expect(page.f.keeping.said().more).toContain(NONE_CAN_GO);
  page.f.keeping.press("delete-world");
  expect([page.label("fg-room-ask"), page.label("fg-room-none"), page.label("fg-room-page")]).toEqual(["", "Your room for worlds on BitRelay is full. " + NONE_CAN_GO, "Get more room"]);
  page.f.keeping.press("more-room");
  await page.press("fg-room-page");
  expect(opened).toEqual(Array(2).fill("https://relay.bitblocks.network/account"));
  page.f.inXR = true;
  expect([page.label("fg-room-page"), page.label("fg-room-none")]).toEqual(["", expect.stringContaining("Outside VR")]);
}, 60_000);
