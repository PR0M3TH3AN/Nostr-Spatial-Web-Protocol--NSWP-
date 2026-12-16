import { buildItem, FILE_HOST_LIST_KIND, finalizeEvent, getPublicKey, type Filter, type NostrEvent } from "@nswp/core";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { beforeEach, describe, expect, it } from "vitest";
import { addressesFor, fetchByHash, fetchByHashSaying, fileFaultLine, fileHosts, filesAnywhere, forgetFileHosts, hintAsked, keptElsewhere, learnFileHosts, onFileHostsChange, ownHostsOnly, setFilesAnywhere, setOwnHostsOnly } from "../src/file-hosts.js";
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
/** The Grove's new name, from the move to bitportal.network: the same files (core `SAME_FILES`). */
const GROVE_NEW = "https://grove.bitportal.network/items/";
/** BitBlocks' Blossom server, where people's own saved files are kept (BitRelay, 2026-12-16). */
const BLOSSOM = "https://blossom.bitblocks.network/";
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
    expect(fileHosts()).toEqual([GROVE, GROVE_NEW, BLOSSOM]);
    const maker = `https://maker.example/items/${hash}.glb`;
    expect(addressesFor(hash, maker)).toEqual([maker, `${GROVE}${hash}.glb`, `${BLOSSOM}${hash}.glb`]);
    const net = network({ [maker]: bytes });
    expect(await fetchByHash(hash, maker, { fetchBytes: net.fetchBytes, viewer: null })).toEqual(bytes);
    expect(net.asked).toEqual([maker]);
    expect(keptElsewhere(maker)).toBe(false);
    // Not there, or not the file: the hosts, by the hash.
    const gone = network({ [`${GROVE}${hash}.glb`]: bytes });
    expect(await fetchByHash(hash, maker, { fetchBytes: gone.fetchBytes, viewer: null })).toEqual(bytes);
    expect(gone.asked).toEqual([maker, `${GROVE}${hash}.glb`]);
    // Missing everywhere: the Grove is asked once, under one of its two names, never at both; then Blossom.
    const none = network({});
    expect(await fetchByHash(hash, maker, { fetchBytes: none.fetchBytes, viewer: null })).toBeNull();
    expect(none.asked).toEqual([maker, `${GROVE}${hash}.glb`, `${BLOSSOM}${hash}.glb`]);
    // A file whose own address is the Grove's new name is asked there, and not again under the old.
    const atNew = `${GROVE_NEW}${hash}.glb`;
    expect(addressesFor(hash, atNew)).toEqual([atNew, `${BLOSSOM}${hash}.glb`]);
    expect(keptElsewhere(atNew)).toBe(false);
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
    // The Grove under its other name is the same files: not asked again. Blossom is a host of its own.
    expect(addressesFor(hash, hint)).toEqual([hint, `${BLOSSOM}${hash}.glb`]);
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
    expect(fileHosts()).toEqual(["https://files.example/", GROVE, GROVE_NEW, BLOSSOM]);
    expect(told).toBe(1);
    // Once for each key, kept for the visit.
    await learnFileHosts(viewer, { relays: ["wss://one.example"], query: net.query.bind(net) });
    expect(net.asked).toBe(1);
    const files = network({ [`${GROVE}${hash}.ogg`]: bytes });
    expect(await fetchByHash(hash, "https://tracker.example/x.ogg", { fetchBytes: files.fetchBytes })).toEqual(bytes);
    expect(files.asked).toEqual([`https://files.example/${hash}.ogg`, `${GROVE}${hash}.ogg`]);
    // Signed out: only the kit's own again.
    await learnFileHosts(null);
    expect(fileHosts()).toEqual([GROVE, GROVE_NEW, BLOSSOM]);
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
    expect(strict.asked).toEqual([`${GROVE}${hash}.glb`, `${BLOSSOM}${hash}.glb`]);
    expect(kept.elsewhere(again)).toBe(true);
    setOwnHostsOnly(false);
    expect(kept.elsewhere(again)).toBe(false);
  });
});

describe("why a file didn't come", () => {
  const at = `https://maker.example/items/${hash}.glb`;
  it("says one cause for each, with the host it is kept at or that sent the wrong file", async () => {
    const said = async (hint: string, holds: Record<string, Uint8Array>) => (await fetchByHashSaying(hash, hint, { fetchBytes: network(holds).fetchBytes, viewer: null })).fault;
    expect(await said(at, { [at]: bytes })).toBeNull();
    // Its site didn't answer, or doesn't let other worlds read it: the page can't tell which.
    expect(await said(at, {})).toEqual({ cause: "missing", host: "maker.example" });
    // Named at an address that isn't the file's own: not by its hash, or not a public name on the default port.
    expect(await said("https://maker.example/items/lantern.glb", {})).toEqual({ cause: "not-own", host: "maker.example" });
    expect(await said(`https://maker.example:8443/items/${hash}.glb`, {})).toEqual({ cause: "not-own", host: "maker.example" });
    expect(await said(`https://192.168.1.4/items/${hash}.glb`, {})).toEqual({ cause: "not-own", host: "192.168.1.4" });
    // What came isn't the file its maker signed: the host that sent it, the maker's or a file host.
    expect(await said(at, { [at]: utf8ToBytes("something else") })).toEqual({ cause: "wrong", host: "maker.example" });
    expect(await said(at, { [`${GROVE}${hash}.glb`]: utf8ToBytes("something else") })).toEqual({ cause: "wrong", host: "grove.bitblocks.network" });
    // Kept only somewhere the visitor chose not to load files from.
    setOwnHostsOnly(true);
    expect(await said(at, { [at]: bytes })).toEqual({ cause: "elsewhere", host: "maker.example" });
    // An address that isn't the file's own is that, whatever the visitor chose: turning it off wouldn't fetch it.
    expect(await said("https://maker.example/items/lantern.glb", {})).toEqual({ cause: "not-own", host: "maker.example" });
  });

  it("is said in the plan's words, the same on every card", () => {
    expect(fileFaultLine({ cause: "elsewhere", host: "maker.example" })).toBe(`Kept at maker.example, and you load files only from hosts you use. "Only load files from hosts I use", under People, turned off would fetch it.`);
    expect(fileFaultLine({ cause: "not-own", host: "maker.example" })).toBe("Its maker named its file at an address that isn't the file's own, so it isn't fetched from there.");
    expect(fileFaultLine({ cause: "missing", host: "maker.example" })).toBe("Its file didn't come from maker.example just now. Its site may be down, or may not let other worlds read it.");
    expect(fileFaultLine({ cause: "wrong", host: "grove.bitblocks.network" })).toBe("The file at grove.bitblocks.network isn't the one its maker signed.");
    expect(fileFaultLine({ cause: "missing", host: "" })).toBe("Its file didn't come from where its maker keeps it just now. Its site may be down, or may not let other worlds read it.");
  });

  it("is kept by the item store for its card, and a box kept elsewhere is asked for again and its item told when the choice is turned off", async () => {
    const lantern = finalizeEvent(buildItem({ d: "lantern", title: "Lantern", model: { url: at, sha256: hash }, size: [0.2, 0.4, 0.2], now: T })!, MAKER);
    const net = relays([lantern]);
    setOwnHostsOnly(true);
    const files = network({ [at]: bytes });
    const store = createItemStore({ relays: ["wss://one.example"], query: net.query.bind(net), fetchBytes: files.fetchBytes, viewer: () => null, keep: null });
    const told: string[] = [];
    store.onChange((c) => told.push(c));
    const described = (await store.describe(`37303:${maker}:lantern`))!;
    expect(store.fault(described)).toBeNull();
    await store.modelBytes(described);
    expect(store.fault(described)).toEqual({ cause: "elsewhere", host: "maker.example" });
    expect(files.asked).toEqual([`${GROVE}${hash}.glb`, `${BLOSSOM}${hash}.glb`]);
    // Turned on again: nothing is told, as nothing more may come.
    setOwnHostsOnly(true);
    expect(told).toEqual([]);
    // Turned off: the item that asked is told, so whatever drew it as a box draws it again, and it is asked at its maker's.
    told.length = 0;
    setOwnHostsOnly(false);
    expect(told).toEqual([described.id]);
    expect(store.fault(described)).toBeNull();
    await store.modelBytes(described);
    expect(files.asked.at(-1)).toBe(at);
    // It came (if not as a model): there is no box to explain.
    expect(store.fault(described)).toBeNull();
  });

  it("is kept for a person's own model too, with its host", async () => {
    const { createLookModels } = await import("../src/look-models.js");
    const looks = createLookModels({ fetchBytes: network({}).fetchBytes, viewer: () => null });
    expect(await looks.bytes({ format: "glb", url: at, sha256: hash } as never)).toBeNull();
    expect(looks.why({ sha256: hash })).toBe("missing");
    expect(looks.fault({ sha256: hash })).toEqual({ cause: "missing", host: "maker.example" });
    const other = bytesToHex(sha256(utf8ToBytes("another model")));
    expect(await looks.bytes({ format: "glb", url: `https://maker.example:8443/items/${other}.glb`, sha256: other } as never)).toBeNull();
    expect(looks.why({ sha256: other })).toBe("not-own");
    expect(looks.fault({ sha256: other })).toEqual({ cause: "not-own", host: "maker.example" });
  });
});
