import { buildItem, FILE_HOST_LIST_KIND, finalizeEvent, getPublicKey, type Filter, type NostrEvent } from "@nswp/core";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { beforeEach, describe, expect, it } from "vitest";
import { addressesFor, fetchByHash, fileHosts, filesAnywhere, forgetFileHosts, hintAsked, keptElsewhere, learnFileHosts, onFileHostsChange, ownHostsOnly, setFilesAnywhere, setOwnHostsOnly } from "../src/file-hosts.js";
import { createItemStore } from "../src/item-store.js";
import { forgetRelays } from "../src/relay-book.js";
import { arriveWith, currentSettings, resetSettings } from "../src/settings.js";

const VIEWER = sha256(utf8ToBytes("nswp file hosts test viewer"));
const MAKER = sha256(utf8ToBytes("nswp file hosts test maker"));
const viewer = getPublicKey(VIEWER);
const maker = getPublicKey(MAKER);
const bytes = utf8ToBytes("a model, or near enough");
const hash = bytesToHex(sha256(bytes));
const GROVE = "https://grove.bitblocks.network/items/";
let T = 1_800_000_000;
const relays = (kept: NostrEvent[] = []) => ({
  kept,
  asked: 0,
  async query(asked: string[], filter: Filter) {
    this.asked++;
    return {
      events: kept.filter((e) => (!filter.kinds || filter.kinds.includes(e.kind)) && (!filter.authors || filter.authors.includes(e.pubkey)) && (!filter["#d"] || e.tags.some((t) => t[0] === "d" && filter["#d"]!.includes(t[1]!)))),
      relays: Object.fromEntries(asked.map((r) => [r, "eose" as const])),
    };
  },
});
const hostList = (servers: string[], key = VIEWER, at = T++) => finalizeEvent({ kind: FILE_HOST_LIST_KIND, created_at: at, tags: servers.map((s) => ["server", s]), content: "" }, key);
/** A stand-in for the network: what each address holds, and every address asked. */
const network = (holds: Record<string, Uint8Array>) => {
  const asked: string[] = [];
  return { asked, fetchBytes: async (url: string) => (asked.push(url), holds[url] ?? null) };
};

beforeEach(() => {
  resetSettings();
  forgetFileHosts();
  forgetRelays();
  try {
    globalThis.localStorage?.clear();
  } catch {
    /* none here */
  }
});

describe("where someone else's files are fetched from", () => {
  it("asks a file first at the address its note names, by its hash on a public site, then the hosts", async () => {
    expect(fileHosts()).toEqual([GROVE]);
    const maker = `https://maker.example/items/${hash}.glb`;
    expect(addressesFor(hash, maker)).toEqual([maker, `${GROVE}${hash}.glb`]);
    const net = network({ [maker]: bytes });
    expect(await fetchByHash(hash, maker, { fetchBytes: net.fetchBytes, viewer: null })).toEqual(bytes);
    expect(net.asked).toEqual([maker]);
    expect(keptElsewhere(maker)).toBe(false);
    // Not there, or not the file: the hosts, by the hash.
    const gone = network({ [`${GROVE}${hash}.glb`]: bytes });
    expect(await fetchByHash(hash, maker, { fetchBytes: gone.fetchBytes, viewer: null })).toEqual(bytes);
    expect(gone.asked).toEqual([maker, `${GROVE}${hash}.glb`]);
  });

  it("asks an address only where it names the file by its hash, on a public name and the default port", () => {
    const good = `https://maker.example/items/${hash}.glb`;
    expect(hintAsked(good, hash, "")).toBe(true);
    expect(hintAsked(`https://maker.example/${hash}`, hash, "")).toBe(true);
    for (const bad of [
      `https://maker.example/items/${hash}.glb?x=1`,
      `https://maker.example/items/${hash}.glb#a`,
      `https://maker.example/items/other.glb`,
      `https://maker.example/items/${hash}.glb/more`,
      `http://maker.example/items/${hash}.glb`,
      `https://me:pw@maker.example/items/${hash}.glb`,
      `https://192.168.1.1/items/${hash}.glb`,
      `https://[::1]/items/${hash}.glb`,
      `https://localhost/items/${hash}.glb`,
      `https://router/items/${hash}.glb`,
      `https://printer.local/items/${hash}.glb`,
      `https://a.localhost/items/${hash}.glb`,
      `https://svc.internal/items/${hash}.glb`,
      `https://world.test/items/${hash}.glb`,
      `https://nas.home.arpa/items/${hash}.glb`,
      `https://maker.example:8443/items/${hash}.glb`,
      "not an address",
    ]) {
      expect(hintAsked(bad, hash, ""), bad).toBe(false);
      const asked = addressesFor(hash, bad, [GROVE], false, "");
      expect(asked, bad).toHaveLength(1);
      expect(asked[0]!.startsWith(`${GROVE}${hash}`), bad).toBe(true);
    }
  });

  it("lets a world on the builder's own machine ask its own files there, and only its own", () => {
    const own = `https://127.0.0.1:8443/items/${hash}.glb`;
    expect(hintAsked(own, hash, "https://127.0.0.1:8443")).toBe(true);
    expect(hintAsked(`https://world.test/items/${hash}.glb`, hash, "https://world.test")).toBe(true);
    expect(hintAsked(own, hash, "https://maker.example")).toBe(false);
    expect(hintAsked(`https://127.0.0.1:8443/items/${hash}.glb?x`, hash, "https://127.0.0.1:8443")).toBe(false);
  });

  it("uses the hint where it is inside a listed host, and takes nothing without the hash", async () => {
    const hint = `${GROVE}${hash}.glb`;
    expect(addressesFor(hash, hint)).toEqual([hint]);
    const liar = network({ [hint]: utf8ToBytes("something else") });
    expect(await fetchByHash(hash, hint, { fetchBytes: liar.fetchBytes, viewer: null })).toBeNull();
    const big = network({ [hint]: bytes });
    expect(await fetchByHash(hash, hint, { fetchBytes: big.fetchBytes, viewer: null, most: 4 })).toBeNull();
    expect(await fetchByHash("not a hash", hint, { fetchBytes: big.fetchBytes })).toBeNull();
  });

  it("reads the viewer's own file host list (kind 10063), newest and really theirs, and asks those first", async () => {
    const forged = { ...hostList(["https://forged.example/"], MAKER, T + 100), pubkey: viewer };
    const net = relays([hostList(["https://old.example/"]), hostList(["https://files.example", "http://plain.example/", "https://files.example/", "not a url"]), forged]);
    let told = 0;
    onFileHostsChange(() => told++);
    expect(await learnFileHosts(viewer, { relays: ["wss://one.example"], query: net.query.bind(net) })).toEqual(["https://files.example/"]);
    expect(fileHosts()).toEqual(["https://files.example/", GROVE]);
    expect(told).toBe(1);
    // Once for each key, kept for the visit.
    await learnFileHosts(viewer, { relays: ["wss://one.example"], query: net.query.bind(net) });
    expect(net.asked).toBe(1);
    const files = network({ [`${GROVE}${hash}.ogg`]: bytes });
    expect(await fetchByHash(hash, "https://tracker.example/x.ogg", { fetchBytes: files.fetchBytes })).toEqual(bytes);
    expect(files.asked).toEqual([`https://files.example/${hash}.ogg`, `${GROVE}${hash}.ogg`]);
    // Signed out: only the kit's own again.
    await learnFileHosts(null);
    expect(fileHosts()).toEqual([GROVE]);
  });

  it("keeps files to the visitor's own hosts only when they choose it, and that choice goes with them", async () => {
    const maker = `https://maker.example/items/${hash}.glb`;
    expect(ownHostsOnly()).toBe(false);
    expect(filesAnywhere()).toBe(true);
    expect(currentSettings().filesOwnHosts).toBeUndefined();
    let told = 0;
    onFileHostsChange(() => told++);
    setOwnHostsOnly(true);
    expect(told).toBe(1);
    expect(currentSettings().filesOwnHosts).toBe(true);
    expect(keptElsewhere(maker)).toBe(true);
    const net = network({ [maker]: bytes, [`${GROVE}${hash}.glb`]: bytes });
    expect(await fetchByHash(hash, maker, { fetchBytes: net.fetchBytes, viewer: null })).toEqual(bytes);
    expect(net.asked).toEqual([`${GROVE}${hash}.glb`]);
    // The older name, turned round, still works for a page that calls it.
    setFilesAnywhere(true);
    expect(ownHostsOnly()).toBe(false);
    // Arriving with the stricter choice keeps it, and it is kept here.
    forgetFileHosts();
    resetSettings();
    arriveWith({ filesOwnHosts: true });
    expect(ownHostsOnly()).toBe(true);
    setOwnHostsOnly(false);
  });

  it("is never loosened by a link or a client, and the old switch's off means nothing now", () => {
    const stored = new Map<string, string>();
    const real = globalThis.localStorage;
    const memory = { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => void stored.set(k, v), removeItem: (k: string) => void stored.delete(k), clear: () => stored.clear() };
    Object.defineProperty(globalThis, "localStorage", { value: memory, configurable: true });
    try {
      // Every visitor who never touched the old switch sent this: it isn't a choice anyone made.
      arriveWith({ filesAnywhere: false });
      expect(ownHostsOnly()).toBe(false);
      expect(stored.size).toBe(0);
      forgetFileHosts();
      resetSettings();
      arriveWith({ filesOwnHosts: false } as never);
      expect(ownHostsOnly()).toBe(false);
      forgetFileHosts();
      resetSettings();
      // Arriving with the stricter choice keeps it here, and a later page reads it back.
      arriveWith({ filesOwnHosts: true });
      expect(ownHostsOnly()).toBe(true);
      expect(stored.get("nswp:files-own-hosts")).toBe("on");
      forgetFileHosts();
      resetSettings();
      expect(ownHostsOnly()).toBe(true);
    } finally {
      Object.defineProperty(globalThis, "localStorage", { value: real, configurable: true });
    }
  });
});

describe("an item whose file is on its maker's site", () => {
  const item = () =>
    finalizeEvent(buildItem({ d: "lantern", title: "Lantern", model: { url: `https://maker.example/items/${hash}.glb`, sha256: hash }, size: [0.2, 0.4, 0.2], now: T })!, MAKER);

  it("is asked for there; with the visitor's stricter choice it isn't, is drawn as its marker, and its card can say why", async () => {
    const net = relays([item()]);
    const files = network({ [`https://maker.example/items/${hash}.glb`]: bytes });
    const store = createItemStore({ relays: ["wss://one.example"], query: net.query.bind(net), fetchBytes: files.fetchBytes, viewer: () => null });
    const described = (await store.describe(`37303:${maker}:lantern`))!;
    expect(store.elsewhere(described)).toBe(false);
    // Not a model at all, so nothing is drawn from it: but it was asked for at its maker's site, first.
    await store.modelBytes({ model: described.model, size: described.size });
    expect(files.asked[0]).toBe(`https://maker.example/items/${hash}.glb`);
    setOwnHostsOnly(true);
    const strict = network({ [`https://maker.example/items/${hash}.glb`]: bytes });
    const kept = createItemStore({ relays: ["wss://one.example"], query: net.query.bind(net), fetchBytes: strict.fetchBytes, viewer: () => null });
    const again = (await kept.describe(`37303:${maker}:lantern`))!;
    expect(await kept.modelBytes({ model: again.model, size: again.size })).toBeNull();
    expect(strict.asked).toEqual([`${GROVE}${hash}.glb`]);
    expect(kept.elsewhere(again)).toBe(true);
    setOwnHostsOnly(false);
    expect(kept.elsewhere(again)).toBe(false);
  });
});
