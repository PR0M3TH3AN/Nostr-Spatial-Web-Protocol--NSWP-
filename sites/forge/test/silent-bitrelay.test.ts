// BitRelay says nothing during a save. The other relays have it, so the save goes on; BitRelay gets every record of it by
// itself afterwards. Here with stand-in relays under the kit's own sending, and a clock that is moved on by hand.
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { BITRELAY, DEFAULT_RELAYS, finalizeEvent, getConversationKey, getPublicKey, getTagValue, openSave, queryRelays, saveAddress, sealSave, type Filter, type NostrEvent } from "@nswp/core";
import { forgetRelays } from "../../../packages/sdk/src/relay-book.js";
import { FINISH_AFTER_MS, publishWithRoom, savesOwed } from "../../../packages/sdk/src/relay-room.js";
import { Cloud } from "../src/cloud.js";
import { id, thumbnail, type Document } from "../src/library.js";
import { newRecipe, stateRoot } from "../src/voxel/recipe.js";
import { memory } from "./device-memory.js";

const origin = "https://forge.bitblocks.network", SIGN_IN = "auth-required: sign in as the author to use your BitLogin allowance", FULL = "restricted: your 10 MB on BitRelay is full: 10 MB kept.";
const key = crypto.getRandomValues(new Uint8Array(32)), pubkey = getPublicKey(key), conversationKey = getConversationKey(key, pubkey), at = (e: NostrEvent) => getTagValue(e, "d")!;
const newer = (a: NostrEvent, b?: NostrEvent) => !b || a.created_at > b.created_at || (a.created_at === b.created_at && a.id < b.id);
let db: Map<string, Map<string, NostrEvent>>, bitrelay: "ok" | "silent" | "asks" | "full", handedOver: () => Promise<unknown>, made: NostrEvent[], waiting: (() => void)[], visits = 0;
const take = (url: string, e: NostrEvent) => void (newer(e, db.get(url)!.get(at(e))) && db.get(url)!.set(at(e), e));

/** A relay's end of the line, as the kit's connections meet it. */
class Line {
  static OPEN = 1;
  readyState = 0; onopen?: (e: unknown) => void; onmessage?: (e: unknown) => void; onclose?: (e: unknown) => void; onerror?: (e: unknown) => void;
  private heard: Record<string, ((e: unknown) => void)[]> = {};
  constructor(public url: string) { setTimeout(() => { this.readyState = 1; this.fire("open", {}); }, 5); }
  addEventListener(kind: string, f: (e: unknown) => void) { (this.heard[kind] ??= []).push(f); }
  removeEventListener() {}
  private fire(kind: string, e: unknown) { (this as unknown as Record<string, ((e: unknown) => void) | undefined>)["on" + kind]?.(e); for (const f of this.heard[kind] ?? []) f(e); }
  private say(...m: unknown[]) { setTimeout(() => this.fire("message", { data: JSON.stringify(m) }), 5); }
  close() { this.readyState = 3; }
  send(text: string) {
    const url = this.url.replace(/\/$/, ""), m = JSON.parse(text) as [string, never, ...Filter[]], own = url === BITRELAY;
    if (own && bitrelay === "silent") return void waiting.push(() => this.send(text));
    if (m[0] === "REQ") {
      const some = m.slice(2) as Filter[];
      for (const e of db.get(url)?.values() ?? []) if (some.some((f) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.ids || f.ids.includes(e.id)) && (!f["#d"] || f["#d"].includes(at(e))))) this.say("EVENT", m[1], e);
      this.say("EOSE", m[1]);
    } else if (m[0] === "EVENT") {
      const e = m[1] as unknown as NostrEvent, no = own && (bitrelay === "asks" ? SIGN_IN : bitrelay === "full" ? FULL : "");
      if (!no) take(url, e);
      this.say("OK", e.id, !no, no || "");
    }
  }
}
// Packing and hashing are done beside the page's own thread. However long a busy computer takes for them, the clock stands still.
// One that is closed early is done, too: a look at how a world begins reads no further than it has to.
let working = 0;
const packer = (Real: typeof CompressionStream | typeof DecompressionStream) => class {
  readonly writable: WritableStream; readonly readable: ReadableStream;
  constructor(kind: CompressionFormat) { working++; const real = new Real(kind); this.writable = real.writable; this.readable = real.readable.pipeThrough(new TransformStream({ flush() { working--; }, cancel() { working--; } })); }
};
beforeEach(() => {
  working = 0;
  vi.stubGlobal("CompressionStream", packer(CompressionStream)); vi.stubGlobal("DecompressionStream", packer(DecompressionStream));
  const digest = crypto.subtle.digest.bind(crypto.subtle);
  vi.spyOn(crypto.subtle, "digest").mockImplementation((...a) => { working++; return digest(...a).finally(() => working--); });
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"], now: Date.now() });
  forgetRelays();
  db = new Map(DEFAULT_RELAYS.map((r) => [r, new Map()]));
  bitrelay = "ok"; made = []; waiting = []; handedOver = async () => ({ ok: true });
  vi.stubGlobal("WebSocket", Line);
  vi.stubGlobal("localStorage", memory().store);
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

/** The clock goes on until this has happened, and only while nobody packs or hashes: it counts waiting, never work. */
async function until<T>(what: Promise<T>): Promise<{ got: T; ms: number }> {
  const from = Date.now();
  let over = false;
  void what.then(() => (over = true), () => (over = true));
  while (!over) { do await new Promise((r) => setImmediate(r)); while (working); if (!over) await vi.advanceTimersByTimeAsync(5); }
  return { got: await what, ms: Date.now() - from };
}
const pass = (ms: number) => until(new Promise((r) => setTimeout(r, ms)));
/** A page opens: a sign-in of its own, that has heard nothing yet of what BitRelay said to the one before it. */
function visit(claimed = true) {
  const mine = ++visits;
  const who = { state: "unlocked" as const, pubkey, guest: false, device: false, canRelayPublish: claimed, onChange: () => () => {}, sign: async () => null,
    find: async (slot: string) => saveAddress(conversationKey, origin, slot), open: async (e: NostrEvent) => openSave(e, { conversationKey, world: origin, pubkey }),
    save: async (slot: string, data: string) => { const e = finalizeEvent(sealSave({ conversationKey, world: origin, slot, data, now: Math.floor(Date.now() / 1000) })!, key); made.push(e); return e; },
    relayPublish: async (e: NostrEvent) => { const said = await handedOver(); if (mine !== visits) return new Promise(() => {}); if ((said as { ok?: boolean }).ok) take(BITRELAY, e); return said; } };
  const c = new Cloud(who as never, undefined, publishWithRoom(() => who as never, undefined, { usual: () => DEFAULT_RELAYS, query: queryRelays }));
  c.most.chars = 90;
  return c;
}
async function draw(seed: number, parent?: Document): Promise<Document> {
  const recipe = newRecipe(seed);
  return { recipe, info: { seed, count: 0, world: parent?.info.world ?? id(), name: "Island", root: await stateRoot(recipe), parent: parent?.info.root ?? null, date: Date.now(), thumb: thumbnail([]) } };
}
/** The records of the last save that count: the newest at each address. */
const records = () => [...new Map(made.map((e) => [at(e), e])).values()];
const lacking = () => records().filter((e) => db.get(BITRELAY)!.get(at(e))?.id !== e.id).length;

for (const before of ["ok", "asks"] as const)
  test(`silent during a save (${before === "ok" ? "it took the one before by itself" : "BitLogin handed it the one before"}): the save is there without it, and it gets all of it at the next visit`, async () => {
    const c = visit(), first = await draw(1);
    bitrelay = before;
    const normal = await until(c.save(first, []));
    expect([lacking(), c.bitrelay]).toEqual([0, undefined]);
    made = [];
    // Not a word from it any more, however it is asked.
    bitrelay = "silent"; handedOver = () => new Promise(() => {});
    const silent = await until(c.save(await draw(2, first), normal.got));
    // Half a second for each record at most, and the one look for another device's version. It was 25 s, and 80 s where BitLogin hands it on.
    expect(silent.ms).toBeLessThan(20_000);
    // As before it is said only once the others show all of it, and that BitRelay still lacks it stays known.
    for (const e of records()) expect(DEFAULT_RELAYS.filter((r) => db.get(r)!.get(at(e))?.id === e.id).length).toBeGreaterThan(1);
    expect(records().length).toBeGreaterThan(4);
    expect([lacking(), c.bitrelay, savesOwed(pubkey).size]).toEqual([records().length, "later", records().length]);
    // The page is closed, and BitRelay is back when it is opened again. Nobody presses anything.
    waiting = []; bitrelay = before; handedOver = async () => ({ ok: true });
    visit();
    await pass(FINISH_AFTER_MS + 5000);
    expect([lacking(), savesOwed(pubkey).size]).toEqual([0, 0]);
  }, 60_000);

test("the next save asks BitRelay as usual again, and what it says late still counts", async () => {
  const c = visit(false), first = await draw(1);
  const rows = (await until(c.save(first, []))).got;
  bitrelay = "silent";
  const second = await draw(2, first), after = (await until(c.save(second, rows))).got;
  expect(c.bitrelay).toBeUndefined();
  // Late, but it was heard.
  bitrelay = "full";
  for (const say of waiting.splice(0)) say();
  await pass(1000);
  expect(c.bitrelay).toBe("full");
  bitrelay = "ok"; made = [];
  await until(c.save(await draw(3, second), after));
  expect([lacking(), c.bitrelay]).toEqual([0, undefined]);
}, 60_000);
