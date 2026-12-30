// Items a page carries in its own files, to try before they are published (sites/shared/item-notes.ts): checked like a relay's.
import { buildItem, finalizeEvent, ITEM_KIND, type ItemInput, type NostrEvent } from "@nswp/core";
import { createItems } from "nswp-sdk/three";
import { expect, it, vi } from "vitest";
import drafts from "../../items/drafts.json";
import { notesFirst } from "../../shared/item-notes.js";

const draft = (drafts as unknown as ItemInput[]).find((i) => i.d === "rifle")!;
const signed = (n: number): NostrEvent => finalizeEvent(buildItem({ ...draft, now: 1_800_000_000 })!, new Uint8Array(32).fill(n));
const coordinate = (e: NostrEvent) => `${ITEM_KIND}:${e.pubkey}:rifle`;

it("answers for the items it carries, and no relay hears of their maker", async () => {
  const mine = signed(7), other = "b".repeat(64), ask = vi.fn(async () => ({ events: [], relays: {} })), query = notesFirst([mine], ask);
  const store = createItems({ query, keep: null, viewer: () => null });
  expect((await store.describe(coordinate(mine)))?.title).toBe(draft.title);
  expect(ask).not.toHaveBeenCalled();
  // What else is asked goes on, without the one answered here.
  await query(["wss://relay.example"], [{ kinds: [ITEM_KIND], authors: [mine.pubkey], "#d": ["rifle"] }, { kinds: [ITEM_KIND], authors: [other] }], 100);
  expect(ask).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(ask.mock.calls)).toContain(other); expect(JSON.stringify(ask.mock.calls)).not.toContain(mine.pubkey);
});

it("believes none that isn't signed as it says", async () => {
  const mine = signed(7), forged = { ...mine, tags: mine.tags.map((t) => (t[0] === "title" ? ["title", "Another"] : t)) };
  const ask = vi.fn(async () => ({ events: [], relays: {} })), store = createItems({ query: notesFirst([forged], ask), keep: null, viewer: () => null });
  expect(await store.describe(coordinate(mine))).toBeNull();
  // One of somebody else's is no answer to a question about this one.
  expect((await notesFirst([signed(8)], ask)(["wss://relay.example"], { kinds: [ITEM_KIND], authors: [mine.pubkey] }, 100)).events).toEqual([]);
});
