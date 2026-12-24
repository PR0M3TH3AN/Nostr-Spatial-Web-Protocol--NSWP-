import { expect, it } from "vitest";
import { Group, PerspectiveCamera } from "three";
import {
  finalizeEvent,
  getConversationKey,
  getPublicKey,
  getTagValue,
  openSave,
  saveAddress,
  sealSave,
  SAVE_KIND,
  type Filter,
  type NostrEvent,
} from "@nswp/core";
import { viewpoint, type Comment } from "../src/comments.js";
import { Notebook } from "../src/comment-book.js";
import { memory } from "./device-memory.js";
import { ReviewSync } from "../src/review-sync.js";
import { id } from "../src/library.js";

const world = id(),
  root = "a".repeat(64);
function book(revision = root, target: string | null = world) {
  return new Notebook(
    memory().store,
    "forge:",
    revision,
    target,
  );
}
function note(): Comment {
  const notebook = book();
  notebook.append(
    { mode: "tip", pointsMm: [[123, 456, 789]] },
    viewpoint(new Group(), new PerspectiveCamera(), true),
    "Rose",
    2,
  );
  notebook.save("Raise this branch slightly");
  return notebook.saved[0];
}
function network() {
  let clock = 1800000000;
  const db = new Map<string, NostrEvent>();
  const status = (urls: string[], s: string) => ({ relays: Object.fromEntries(urls.map((u) => [u, s])) });
  const query = async (urls: string[], filter: Filter | Filter[]) => {
    const f = Array.isArray(filter) ? filter[0] : filter;
    return {
      ...status(urls, "eose"),
      events: [...db.values()].filter(
        (e) => f.authors?.includes(e.pubkey) && f.kinds?.includes(e.kind) && f["#d"]?.includes(getTagValue(e, "d")!),
      ),
    };
  };
  const publish = async (urls: string[], e: NostrEvent) => {
    db.set(getTagValue(e, "d")!, e);
    return status(urls, "ok");
  };
  const key = crypto.getRandomValues(new Uint8Array(32));
  const device = (secret = key) => {
    const pubkey = getPublicKey(secret),
      conversationKey = getConversationKey(secret, pubkey);
    const options = { conversationKey, world: "https://forge.bitblocks.network", pubkey };
    const signer = {
      state: "unlocked" as const,
      pubkey,
      guest: false,
      device: false,
      find: async (slot: string) => saveAddress(conversationKey, options.world, slot),
      save: async (slot: string, data: string) =>
        finalizeEvent(sealSave({ ...options, slot, data, now: ++clock })!, secret),
      open: async (e: NostrEvent) => openSave(e, options),
      sign: async () => null,
    };
    return { signer, sync: new ReviewSync(signer, query, publish) };
  };
  return { db, device, query, publish };
}

it("syncs one finished XR comment privately and reopens it on a clean device", async () => {
  const { db, device } = network();
  const a = device().sync,
    b = device().sync,
    saved = note();
  await a.put(saved);
  const before = [...db.values()];
  expect(before.map((e) => e.kind)).toEqual([SAVE_KIND, SAVE_KIND]);
  for (const value of [root, world, saved.id, saved.text, "forge-reviews", "pointsMm"])
    expect(JSON.stringify(before)).not.toContain(value);
  const [row] = await b.list();
  expect(await b.get(row)).toEqual(saved);
  expect(await device(crypto.getRandomValues(new Uint8Array(32))).sync.list()).toEqual([]);
  await b.put(saved);
  expect([...db.values()]).toEqual(before);
  await expect(a.put({ ...saved, text: "Changed" })).rejects.toThrow(/different/);
  await b.resolve(row, true);
  const [resolved] = await a.list();
  expect(resolved.resolved).toBe(true);
  await expect(a.resolve(row, true)).rejects.toThrow(/changed/);
  await a.resolve(resolved, false);
  expect(await b.list()).toEqual([row]);
});

it("preserves drafts, takes any version of the same world and rejects other worlds and conflicting local copies", () => {
  const saved = note(),
    notebook = book();
  notebook.append(saved.marks[0], saved.view, "Aqua");
  const draft = notebook.draft;
  notebook.import(saved);
  notebook.import(saved);
  expect(notebook.saved).toEqual([saved]);
  expect(notebook.draft).toBe(draft);
  expect(() => notebook.import({ ...saved, text: "Changed" })).toThrow(/different/);
  const later = book("b".repeat(64));
  later.import(saved);
  expect(later.saved).toEqual([saved]);
  expect(() => book(root, id()).import(saved)).toThrow(/same world/);
  expect(() => book(root, null).import(saved)).toThrow(/same world/);
});

it("bounds multipart drawings, validates their contents, and detects missing encrypted data", async () => {
  const { db, device } = network();
  const { sync } = device(),
    large = note();
  let n = 0;
  const next = () => Math.round(Math.sin(++n) * 990000);
  large.marks = Array.from({ length: 12 }, () => ({
    mode: "tip",
    pointsMm: Array.from({ length: 384 }, () => [next(), next(), next()]),
  }));
  await sync.put(large);
  const [row] = await sync.list();
  expect(row.parts).toBeGreaterThan(1);
  expect(await sync.get(row)).toEqual(large);
  await expect(sync.get({ ...row, root: "b".repeat(64) })).rejects.toThrow(/match/);
  db.delete([...db.keys()][0]);
  await expect(sync.get(row)).rejects.toThrow(/unavailable/);
});

it("never syncs drafts, guest saves, switched accounts or a write without readback", async () => {
  const { db, device, query } = network();
  const { signer, sync } = device();
  await expect(sync.put({ ...note(), text: "" })).rejects.toThrow();
  expect(() => new ReviewSync({ ...signer, guest: true })).toThrow();
  expect(() => new ReviewSync({ ...signer, device: true })).toThrow();
  const lost = new ReviewSync(signer, query, async (urls) => ({
    relays: Object.fromEntries(urls.map((url) => [url, "ok"])),
  }));
  (lost as unknown as { cloud: { waits: number[] } }).cloud.waits = [0, 1, 1];
  await expect(lost.put(note())).rejects.toThrow(/haven't shown/);
  signer.pubkey = "f".repeat(64);
  await expect(sync.list()).rejects.toThrow(/account/);
  expect(db.size).toBe(0);
});

it("refuses to replace a private index that went missing during an upload", async () => {
  const { db, device, query, publish } = network();
  const { signer, sync } = device();
  await sync.put(note());
  const slot = await signer.find("forge-reviews-v1");
  const next = new ReviewSync(signer, query, async (urls, event) => {
    db.delete(slot);
    return publish(urls, event);
  });
  await expect(next.put(note())).rejects.toThrow(/changed/);
  expect(db.has(slot)).toBe(false);
});
