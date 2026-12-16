import { afterEach, expect, it, vi } from "vitest";
import { Group, PerspectiveCamera } from "three";
import { buildMessageRelays, finalizeEvent, getPublicKey, nowSeconds, sealMessage, type NostrEvent } from "@nswp/core";
import type { WorldSigner } from "nswp-sdk/three";
import { viewpoint, type Comment } from "../src/comments.js";
import { createInvite, REVIEW_RELAYS } from "../src/review-mail.js";
import {
  restoreReviewer,
  chooseReviewer,
  reviewer,
  pairReviewer,
  forgetReviewer,
  sendReview,
} from "../src/review-send.js";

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
  return { s, seal, to, invite, agent, events, publish, query, send: () => sendReview(s, note, to, query, publish) };
}
it("recognizes a new signature from the same trusted runner but never a different runner", () => {
  const { s, to, agent } = setup();
  pairReviewer(s, to);
  location.hash = "forge-inbox=" + createInvite(agent);
  expect(reviewer(s)).toMatchObject({ paired: true, pubkey: to });
  location.hash = "forge-inbox=" + createInvite(crypto.getRandomValues(new Uint8Array(32)));
  expect(reviewer(s)?.paired).toBe(false);
});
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

it("restores the signed destination without an invitation, and forgetting travels with the account", async () => {
  const { s, to, invite, seal } = setup();
  let current: { id: string; data: string } | null = null;
  const store = {
    reviewRead: async () => current,
    reviewWrite: async (key: string, data: string, expected: string | null) => {
      expect(key).toBe("forge-reviewer-v1");
      expect(expected).toBe(current?.id ?? null);
      current = { id: "saved", data };
    },
  };
  await chooseReviewer(s, to, false, store);
  forgetReviewer(s); // A different browser has no device preference.
  await restoreReviewer(s, store);
  expect(reviewer(s)).toMatchObject({ paired: true, pubkey: to });
  await chooseReviewer(s, to, true, store);
  location.hash = "forge-inbox=" + invite;
  pairReviewer(s); // An offline device still has the old preference.
  await restoreReviewer(s, store);
  expect(reviewer(s)).toBeNull();
  expect(seal).not.toHaveBeenCalled();
});
it("rejects misaddressed or changed inboxes and drops a late restore after another login", async () => {
  const { s, invite, to } = setup();
  let data = JSON.stringify({ owner: "0".repeat(64), invite });
  const store = { reviewRead: async () => ({ id: "remote", data }), reviewWrite: vi.fn() };
  await expect(restoreReviewer(s, store)).rejects.toThrow();
  data = JSON.stringify({ owner: s.pubkey, invite: invite + "0" });
  await expect(restoreReviewer(s, store)).rejects.toThrow();
  data = JSON.stringify({ owner: s.pubkey, invite: createInvite(crypto.getRandomValues(new Uint8Array(32))) });
  await expect(chooseReviewer(s, to, false, store)).rejects.toThrow(/Another agent/);
  expect(store.reviewWrite).not.toHaveBeenCalled();
  const signer = { ...s };
  const pending = restoreReviewer(signer, store);
  signer.pubkey = "f".repeat(64);
  await pending;
  location.hash = "";
  expect(reviewer(s)).toBeNull();
});

it("a runner link cannot pair under a different BitLogin", async () => {
  const { s, to } = setup();
  location.hash += "&forge-account=" + "0".repeat(64);
  const store = { reviewRead: vi.fn(), reviewWrite: vi.fn() };
  await expect(chooseReviewer(s, to, false, store)).rejects.toThrow(/desktop runner/);
  expect(store.reviewRead).not.toHaveBeenCalled();
  expect(store.reviewWrite).not.toHaveBeenCalled();
  expect(reviewer(s)?.paired).toBe(false);
});
