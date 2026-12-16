import { afterEach, expect, it, vi } from "vitest";
import { Group, PerspectiveCamera } from "three";
import { buildMessageRelays, finalizeEvent, getPublicKey, nowSeconds, sealMessage, type NostrEvent } from "@nswp/core";
import type { WorldSigner } from "nswp-sdk/three";
import { viewpoint, type Comment } from "../src/comments.js";
import { createInvite, REVIEW_RELAYS } from "../src/review-mail.js";
import { reviewer, pairReviewer, forgetReviewer, sendReview } from "../src/review-send.js";

const note: Comment = {
  id: "d".repeat(24),
  world: null,
  root: "3".repeat(64),
  created: 10,
  ink: "Rose",
  weight: 2,
  text: "Only this note",
  marks: [{ mode: "tip", pointsMm: [[4, 5, 6]] }],
  view: viewpoint(new Group(), new PerspectiveCamera(), true),
};
afterEach(() => vi.unstubAllGlobals());
function setup() {
  const key = crypto.getRandomValues(new Uint8Array(32)),
    agent = crypto.getRandomValues(new Uint8Array(32));
  const pubkey = getPublicKey(key),
    to = getPublicKey(agent);
  const stored = new Map<string, string>();
  const invite = createInvite(agent);
  vi.stubGlobal("location", new URL("https://forge.test/#room=home&forge-inbox=" + invite));
  vi.stubGlobal("history", { replaceState: (_a: unknown, _b: unknown, u: URL) => (location.href = u.href) });
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => stored.get(k) ?? null,
    setItem: (k: string, v: string) => stored.set(k, v),
    removeItem: (k: string) => stored.delete(k),
  });
  const sign = (k: Uint8Array) => finalizeEvent(buildMessageRelays(REVIEW_RELAYS, nowSeconds())!, k);
  const events = [sign(key), sign(agent)];
  const seal = vi.fn(async (recipient: string, text: string) =>
    sealMessage({ secretKey: key, to: recipient, text, now: nowSeconds() }),
  );
  const s = {
    pubkey,
    state: "unlocked",
    guest: false,
    device: false,
    more: ["messages"],
    seal,
  } as unknown as WorldSigner;
  const publish = vi.fn(async (_: string[], _e: NostrEvent) => ({ relays: { one: "ok" } }));
  const query = vi.fn(async () => ({ events, relays: { one: "eose" } }));
  return { s, seal, to, invite, events, publish, query, send: () => sendReview(s, note, to, query, publish) };
}
it("requires explicit local trust for this account and recipient, retaining unrelated hash state", async () => {
  const { s, send, query, to, invite } = setup();
  expect(reviewer(s)?.paired).toBe(false);
  await expect(send()).rejects.toThrow(/paired/);
  expect(() => pairReviewer(s, "a".repeat(64))).toThrow();
  pairReviewer(s, to);
  expect(location.hash).toBe("#room=home");
  expect(reviewer(s)?.paired).toBe(true);
  expect(reviewer({ ...s, pubkey: "a".repeat(64) })).toBeNull();
  location.hash = "forge-inbox=" + invite + "x";
  expect(reviewer(s)).toBeNull();
  await expect(send()).rejects.toThrow(/paired/);
  forgetReviewer(s, to);
  expect(reviewer(s)).toBeNull();
  expect(query).not.toHaveBeenCalled();
});
it("does not seal or fall back to public relays if inbox publication is absent or invalid", async () => {
  const { s, to, events, send, seal, publish } = setup();
  pairReviewer(s, to);
  events[1] = { ...events[1], sig: "1".repeat(128) };
  await expect(send()).rejects.toThrow(/verify/);
  expect(seal).not.toHaveBeenCalled();
  expect(publish).not.toHaveBeenCalled();
});
it("rechecks pairing after sealing and reports a relay refusal", async () => {
  const { s, to, send, seal, publish } = setup();
  pairReviewer(s, to);
  publish.mockResolvedValue({ relays: { one: "refused" } });
  await expect(send()).rejects.toThrow(/incomplete/);
  expect(publish).toHaveBeenCalledTimes(2);
  const original = seal.getMockImplementation()!;
  seal.mockImplementationOnce(async (recipient, text) => {
    forgetReviewer(s, to);
    return original(recipient, text);
  });
  await expect(send()).rejects.toThrow(/changed/);
  expect(publish).toHaveBeenCalledTimes(2);
});
