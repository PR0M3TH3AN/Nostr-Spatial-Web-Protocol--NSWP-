// A page taking a hall's doorways as they come (follow-hall.ts), and the rule that a feeder may not make the kit's
// claims: what is said of another world is drawn only from what the kit checked itself (a signed announcement naming
// where the door leads, a signed list naming it, the site's own manifest at the visitor's press, the kit's own tally,
// asked once a page). The page's canvas, its relays and its fetch are stand-ins, each request counted.
import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { buildListEvent, buildWorldEvent, finalizeEvent, getPublicKey, shortNpub, type Filter, type NostrEvent } from "@nswp/core";
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { HallDoor, HallPage } from "../src/door-hall.js";
import { forgetRelays } from "../src/relay-book.js";
import { createControls } from "../src/ui/model.js";

const pen = new Proxy({}, { get: (_t, key) => (key === "measureText" ? () => ({ width: 10 }) : () => {}), set: () => true });
const g = globalThis as Record<string, unknown>;
beforeEach(() => {
  g.document = { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) };
  // The offer tiles' icons are drawn as paths: a stand-in that keeps none.
  g.Path2D = class {};
  forgetRelays();
});
afterEach(() => {
  delete g.document;
  delete g.Path2D;
});

const MAKER = sha256(utf8ToBytes("follow-hall test: a world's maker"));
const CURATOR = sha256(utf8ToBytes("follow-hall test: a curator"));
const maker = getPublicKey(MAKER);
const curator = getPublicKey(CURATOR);
const T = 1_800_000_000;
const urlOf = (i: number) => `https://world-${i}.example/`;
const announce = (i: number, o: { url?: string } = {}) => finalizeEvent(buildWorldEvent({ d: `world-${i}`, title: `World ${i}`, url: o.url ?? urlOf(i), modes: ["immersive-vr", "inline-3d"], capabilities: ["rooms", "saves"], category: "game", createdAt: T }), MAKER);
const coordinate = (i: number) => `37300:${maker}:world-${i}`;
const listOf = (is: number[]) => finalizeEvent(buildListEvent({ d: "favourites", title: "Favourites", worlds: is.map(coordinate), createdAt: T }), CURATOR);
const flush = async () => {
  for (let i = 0; i < 6; i++) await new Promise((ok) => setTimeout(ok, 0));
};
const head = (along: number) => new THREE.Vector3(0, 1.6, -along);
const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

/** A hall of these doors, followed by a page that keeps a list and counts what it was told. */
const followed = async (pages: HallDoor[][], o: { query?: (relays: string[], filter: Filter) => Promise<{ events: NostrEvent[]; relays: Record<string, string> }>; fetchFn?: typeof fetch; storage?: ReturnType<typeof memory>; now?: () => number } = {}) => {
  const { createDoorHall } = await import("../src/door-hall.js");
  const { followHall } = await import("../src/follow-hall.js");
  const hall = createDoorHall({ feed: async (cursor): Promise<HallPage> => ({ doors: pages[Number(cursor ?? 0)] ?? [], next: Number(cursor ?? 0) + 1 < pages.length ? String(Number(cursor ?? 0) + 1) : null }) });
  const controls = createControls({ title: "A hall" });
  const list = new Set<unknown>();
  const told = { added: 0, dropped: 0, droppedWhileStanding: 0, travelled: [] as string[] };
  const follow = followHall(hall, {
    add: (gate) => (list.add(gate), told.added++),
    drop: (gate) => (list.delete(gate), told.dropped++, gate.group.parent && told.droppedWhileStanding++),
    travel: (gate) => void told.travelled.push(hall.doorOf(gate)!.label),
    controls,
    ratings: { me: () => "e".repeat(64), counted: () => [], query: o.query ?? (async (relays) => ({ events: [], relays: Object.fromEntries(relays.map((r) => [r, "eose"])) })) },
    ...(o.fetchFn ? { fetch: o.fetchFn } : {}),
    storage: o.storage ?? memory(),
    ...(o.now ? { now: o.now } : {}),
  });
  hall.update(0.016, head(0));
  await flush();
  hall.update(0.016, head(0));
  await flush();
  return { hall, follow, controls, list, told };
};
const doorAt = (i: number, extra: Partial<HallDoor> & Record<string, unknown> = {}): HallDoor => ({ destination: { url: urlOf(i) }, label: `World ${i}`, pictureNow: false, ...extra });

describe("a feeder may not make the kit's claims", () => {
  it("draws an announcement's facts only where it is signed and names where the door leads", async () => {
    const forged = { ...announce(1), sig: "0".repeat(128) };
    const { sig: _sig, ...unsigned } = announce(2);
    const { hall, follow } = await followed([
      [doorAt(0, { announcement: announce(0) }), doorAt(1, { announcement: forged }), doorAt(2, { announcement: unsigned as NostrEvent }), doorAt(3, { announcement: announce(3, { url: "https://elsewhere.example/" }) })],
    ]);
    const by = (i: number) => follow.checked(hall.gates().find((gate) => hall.doorOf(gate)!.label === `World ${i}`)!)!;
    expect(by(0).world?.url).toBe(urlOf(0));
    expect(by(0).offers?.length).toBeGreaterThan(0);
    expect(by(0).coordinate).toBe(coordinate(0));
    for (const i of [1, 2, 3]) expect(by(i), String(i)).toMatchObject({ world: null, offers: null, coordinate: null, listedBy: null, vouched: null });
    // Its tiles are drawn from the announcement it checked; the others have none.
    const gate = (i: number) => hall.gates().find((gt) => hall.doorOf(gt)!.label === `World ${i}`)!;
    expect(gate(0).offers.targets.length).toBeGreaterThan(0);
    expect(gate(1).offers.targets.length).toBe(0);
    hall.dispose();
  });

  it("lights every tile the announcement says, by invitation and paid too", async () => {
    const says = finalizeEvent(buildWorldEvent({ d: "world-0", title: "World 0", url: urlOf(0), modes: ["inline-3d"], capabilities: [], byInvitation: true, access: [`30078:${maker}:ticket`], createdAt: T }), MAKER);
    const { hall, follow } = await followed([[doorAt(0, { announcement: says }), doorAt(1, { announcement: announce(1) })]]);
    const lit = (i: number) => follow.checked(hall.gates().find((gate) => hall.doorOf(gate)?.label === `World ${i}`)!)!.offers!.filter((o) => o.on && o.onDoor).map((o) => o.id);
    expect(lit(0)).toEqual(["by-invitation", "paid"]);
    expect(lit(1)).not.toContain("by-invitation");
    expect(lit(1)).not.toContain("paid");
  });

  it("says 'Listed by' only for a signed list that names the door's world; never a feeder's mark, vouching or offers", async () => {
    const tampered = { ...listOf([4]), content: "edited after signing" };
    const { hall, follow, controls } = await followed([
      [
        doorAt(4, { announcement: announce(4), listedBy: listOf([4]) }),
        doorAt(5, { announcement: announce(5), listedBy: tampered as NostrEvent }),
        doorAt(6, { announcement: announce(6), listedBy: listOf([9]) }),
        doorAt(7, { mark: "★ 5.0 from 900", vouched: "verified", offers: [{ id: "rooms", on: true }], listedBy: listOf([7]) }),
      ],
    ]);
    const by = (i: number) => follow.checked(hall.gates().find((gate) => hall.doorOf(gate)!.label === `World ${i}`)!)!;
    expect(by(4).listedBy).toBe(shortNpub(curator));
    expect(by(5).listedBy).toBeNull();
    expect(by(6).listedBy).toBeNull();
    // A feeder's own claims, in any field: none taken. A door the kit knows nothing of says so.
    expect(by(7)).toMatchObject({ world: null, offers: null, listedBy: null, vouched: null });
    const rows = controls.view().sections.find((s) => s.id === "hall-doors")!;
    expect(rows.label).toBe("Doors here");
    const gate7 = hall.gates().find((gate) => hall.doorOf(gate)!.label === "World 7")!;
    expect(gate7.offers.targets.length).toBe(0);
    hall.dispose();
  });
});

describe("what people thought, and whether a site vouches", () => {
  it("asks the relays once for each page of doors, about all of its places", async () => {
    const asked: Filter[] = [];
    const query = async (relays: string[], filter: Filter) => (asked.push(filter), { events: [], relays: Object.fromEntries(relays.map((r) => [r, "eose"])) });
    const page = (from: number) => Array.from({ length: 10 }, (_, k) => doorAt(from + k, { announcement: announce(from + k) }));
    const { hall } = await followed([page(0), page(10)], { query });
    for (let along = 0; along <= 40; along += 2) {
      hall.update(0.016, head(along));
      await flush();
    }
    const questions = asked.filter((f) => f.kinds?.includes(37305));
    expect(questions).toHaveLength(2);
    expect(questions[0]!["#a"]!.sort()).toEqual(Array.from({ length: 10 }, (_, k) => coordinate(k)).sort());
    expect(questions[1]!["#a"]!.sort()).toEqual(Array.from({ length: 10 }, (_, k) => coordinate(10 + k)).sort());
    hall.dispose();
  });

  it("asks no site on a local name or another port, even at the press: someone else's word, with no redirect followed", async () => {
    const asked: [string, RequestInit | undefined][] = [];
    const fetchFn = (async (url: string, init?: RequestInit) => (asked.push([String(url), init]), { ok: true, text: async () => "{}" })) as unknown as typeof fetch;
    const at = ["https://world-0.local/", "https://world-1.example:8443/", "https://192.168.1.4/", "https://world-3.example/"];
    const { hall, follow } = await followed([at.map((url, i) => ({ ...doorAt(i, { announcement: announce(i, { url }) }), destination: { url } }))], { fetchFn });
    for (const [i, url] of at.entries()) {
      const gate = hall.gates().find((g) => hall.doorOf(g)!.label === `World ${i}`)!;
      expect(follow.checked(gate)?.world, url).toBeTruthy();
      expect(await follow.checkSite(gate), url).toBe(false);
    }
    expect(asked.map(([url]) => url)).toEqual(["https://world-3.example/.well-known/nswp.json"]);
    expect(asked[0]![1]).toMatchObject({ credentials: "omit", referrerPolicy: "no-referrer", redirect: "error" });
    hall.dispose();
  });

  it("checks a site only at the visitor's press, once, and keeps the answer a day", async () => {
    let clock = 1_000_000;
    const urls: string[] = [];
    const manifest = { schema: "nswp/manifest/0.3", publishers: { [maker]: { worlds: ["world-8"] } }, worlds: { "world-8": { entry: { url: urlOf(8), modes: ["inline-3d"] } } } };
    const fetchFn = (async (url: string) => (urls.push(String(url)), { ok: true, text: async () => JSON.stringify(manifest) })) as unknown as typeof fetch;
    const storage = memory();
    const { hall, follow } = await followed([[doorAt(8, { announcement: announce(8) }), doorAt(9)]], { fetchFn, storage, now: () => clock });
    const gate8 = hall.gates().find((gate) => hall.doorOf(gate)!.label === "World 8")!;
    const gate9 = hall.gates().find((gate) => hall.doorOf(gate)!.label === "World 9")!;
    expect(urls).toEqual([]);
    expect(follow.checked(gate8)!.vouched).toBeNull();
    expect(await follow.checkSite(gate8)).toBe(true);
    expect(urls).toEqual(["https://world-8.example/.well-known/nswp.json"]);
    expect(follow.checked(gate8)!.vouched).toBe(true);
    // Asked again: the answer it keeps, not the site.
    expect(await follow.checkSite(gate8)).toBe(true);
    expect(urls).toHaveLength(1);
    // A door with no checked announcement has nothing to ask with.
    expect(await follow.checkSite(gate9)).toBeNull();
    hall.dispose();
    // Another visit the same day: the kept answer. A day later: asked again.
    const later = await followed([[doorAt(8, { announcement: announce(8) })]], { fetchFn, storage, now: () => clock });
    expect(later.follow.checked(later.hall.gates()[0]!)!.vouched).toBe(true);
    clock += 24 * 60 * 60 * 1000;
    expect(later.follow.checked(later.hall.gates()[0]!)!.vouched).toBeNull();
    later.hall.dispose();
  });
});

describe("the page told as doorways come and go", () => {
  it("adds each as it stands and drops each before the hall disposes it, over a long walk", async () => {
    const page = (from: number) => Array.from({ length: 20 }, (_, k) => doorAt(from + k));
    const { hall, list, told } = await followed(Array.from({ length: 12 }, (_, p) => page(p * 20)));
    for (let along = 0; along <= 120; along += 1) {
      hall.update(0.016, head(along));
      await flush();
      expect(list.size).toBe(hall.gates().length);
    }
    expect(told.added).toBeGreaterThan(40);
    expect(told.dropped).toBe(told.added - list.size);
    expect(told.droppedWhileStanding).toBe(told.dropped);
    hall.dispose();
  });
});
