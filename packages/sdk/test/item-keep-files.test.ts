import { readFileSync } from "node:fs";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { afterEach, describe, expect, it } from "vitest";
import type { QueryResult } from "@nswp/core";
import { forgetFileHosts } from "../src/file-hosts.js";
import { createItemKeep } from "../src/item-keep.js";
import { createItemStore, forgetItemsSwitch, setShowsItems } from "../src/item-store.js";

/**
 * Item files kept on the device (docs/backlog/item-pictures-fast.md, PR C): a model's file is kept only once its bytes
 * matched its hash and the kit's reader took it, checked against its hash again each time it is read, and a first
 * visit never waits for the keep.
 */
const GROVE = "https://grove.bitblocks.network/items/";
const glb = new Uint8Array(readFileSync(new URL("../assets/hands/hand-left.glb", import.meta.url)));
const sha = bytesToHex(sha256(glb));
const named = (hash = sha) => ({ model: { url: `${GROVE}${hash}.glb`, sha256: hash }, size: [0.2, 0.2, 0.2] as [number, number, number] });
const noRelays = async (): Promise<QueryResult> => ({ events: [], relays: {} });

/** A stand-in for the network: what each address holds, and every address asked. */
const network = (holds: Record<string, Uint8Array>) => {
  const asked: string[] = [];
  return { asked, fetchBytes: async (url: string) => (asked.push(url), holds[url] ?? null) };
};
const storeWith = (keep: ReturnType<typeof createItemKeep>, net: ReturnType<typeof network>) =>
  createItemStore({ relays: ["wss://one.example"], query: noRelays, fetchBytes: net.fetchBytes, viewer: () => null, keep });

afterEach(() => {
  setShowsItems(true);
  forgetItemsSwitch();
  forgetFileHosts();
});

describe("a model's file, kept on the device", () => {
  it("is kept once it matched its hash and the reader took it, and the next visit reads it from there, fetching nothing", async () => {
    const keep = createItemKeep({ memory: true });
    const net = network({ [`${GROVE}${sha}.glb`]: glb });
    expect(keep.mayHaveFiles()).toBe(false);
    expect((await storeWith(keep, net).modelBytes(named()))?.bytes.length).toBe(glb.length);
    expect(net.asked.length).toBe(1);
    await new Promise((ok) => setTimeout(ok, 10));
    expect([keep.mayHaveFiles(), (await keep.file(sha))?.length]).toEqual([true, glb.length]);
    // The next visit: another page, the same device.
    const again = network({});
    expect((await storeWith(keep, again).modelBytes(named()))?.bytes.length).toBe(glb.length);
    expect(again.asked).toEqual([]);
  });

  it("is checked against its hash again as it is read: one that doesn't match is fetched afresh", async () => {
    const keep = createItemKeep({ memory: true });
    await keep.keepFile(sha, utf8ToBytes("not what the hash says"));
    const net = network({ [`${GROVE}${sha}.glb`]: glb });
    expect((await storeWith(keep, net).modelBytes(named()))?.bytes.length).toBe(glb.length);
    expect(net.asked).toEqual([`${GROVE}${sha}.glb`]);
  });

  it("isn't kept where the reader refused it, though its bytes matched their hash", async () => {
    const keep = createItemKeep({ memory: true });
    const junk = utf8ToBytes("bytes with the right hash, but no model");
    const junkSha = bytesToHex(sha256(junk));
    const net = network({ [`${GROVE}${junkSha}.glb`]: junk });
    expect(await storeWith(keep, net).modelBytes(named(junkSha))).toBeNull();
    await new Promise((ok) => setTimeout(ok, 10));
    expect([await keep.file(junkSha), keep.mayHaveFiles()]).toEqual([null, false]);
  });

  it("never holds up a first visit: where no file was ever kept, it is fetched without reading the keep", async () => {
    const memory = createItemKeep({ memory: true });
    let read = 0;
    const keep = { ...memory, file: async (s: string) => (read++, await new Promise((ok) => setTimeout(ok, 500)), memory.file(s)) };
    const net = network({ [`${GROVE}${sha}.glb`]: glb });
    const started = Date.now();
    expect((await storeWith(keep, net).modelBytes(named()))?.bytes.length).toBe(glb.length);
    expect([read, Date.now() - started < 300]).toEqual([0, true]);
  });

  it("is neither read nor kept while items are off", async () => {
    let on = true;
    const keep = createItemKeep({ memory: true, allowed: () => on });
    await keep.keepFile(sha, glb);
    on = false;
    expect([keep.mayHaveFiles(), await keep.file(sha)]).toEqual([false, null]);
    setShowsItems(false);
    const net = network({ [`${GROVE}${sha}.glb`]: glb });
    expect(await storeWith(keep, net).modelBytes(named())).toBeNull();
    expect(net.asked).toEqual([]);
  });
});
