import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { createRumor, unwrapEvent, wrapEvent } from "nostr-tools/nip59";
import { bytesToHex, randomBytes } from "@noble/hashes/utils.js";
import {
  AGENTS_COMMANDS,
  AGENTS_KIND,
  AGENTS_LIMITS,
  buildAgentsRumor,
  getPublicKey,
  isAgentsCommand,
  isAgentsFresh,
  isAgentsNonce,
  isAgentsReply,
  openAgentsWrap,
  wrapAgentsRumor,
  type NostrEvent,
} from "../src/index.js";
import { T0, TEST_KEY_1, TEST_KEY_2 } from "./helpers.js";

const vectors = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../../../vectors/agents.json"), "utf8")) as {
  kind: number;
  limits: typeof AGENTS_LIMITS;
  opened: { name: string; reader: "key1" | "key2"; wrap: NostrEvent; expect: unknown }[];
  refused: { name: string; input: unknown; expect: null }[];
  fresh: { createdAt: number; now: number; expect: boolean }[];
};
const keys = { key1: TEST_KEY_1, key2: TEST_KEY_2 };
const PK1 = getPublicKey(TEST_KEY_1);
const PK2 = getPublicKey(TEST_KEY_2);

describe("BitPortal Agents' messages (kind 24140)", () => {
  it("opens each wrap as the vectors say", () => {
    expect(vectors.kind).toBe(AGENTS_KIND);
    expect(vectors.limits).toEqual(AGENTS_LIMITS);
    expect(vectors.opened.length).toBeGreaterThanOrEqual(15);
    for (const c of vectors.opened) expect(openAgentsWrap(c.wrap, keys[c.reader]), c.name).toEqual(c.expect);
  });

  it("refuses to write what the vectors say, and says fresh as they do", () => {
    for (const c of vectors.refused) expect(buildAgentsRumor(c.input as never), c.name).toBeNull();
    for (const f of vectors.fresh) expect(isAgentsFresh({ created_at: f.createdAt }, f.now)).toBe(f.expect);
  });

  it("reads what nswp-agents' hosts write today (nostr-tools' NIP-59), and they read what it writes", () => {
    // As sessions-channel/agents-format.mjs writes one: createRumor, then wrapEvent (seal and wrap backdated).
    const nonce = bytesToHex(randomBytes(16));
    const now = Math.floor(Date.now() / 1000);
    const theirs = createRumor({ kind: AGENTS_KIND, content: JSON.stringify({ watch: true }), tags: [["p", PK2], ["v", "1"], ["verb", "list"], ["nonce", nonce]] }, TEST_KEY_1);
    const read = openAgentsWrap(wrapEvent(theirs, TEST_KEY_1, PK2), TEST_KEY_2);
    expect(read).toMatchObject({ from: PK1, verb: "list", nonce, answers: "", content: { watch: true } });
    expect("rumor" in read && isAgentsFresh(read.rumor, now)).toBe(true);
    // The other way: written here, opened by nostr-tools as a host opens one.
    const ours = buildAgentsRumor({ from: PK2, to: PK1, verb: "result", nonce, now, answers: theirs.id, content: { ok: true } })!;
    const opened = unwrapEvent(wrapAgentsRumor(ours, TEST_KEY_2, PK1, { now })!, TEST_KEY_1);
    expect(opened).toMatchObject({ kind: AGENTS_KIND, pubkey: PK2, id: ours.id, content: '{"ok":true}' });
    expect(opened.tags).toEqual([["p", PK1], ["v", "1"], ["verb", "result"], ["nonce", nonce], ["e", theirs.id]]);
  });

  it("won't wrap a rumor with a key that didn't write it", () => {
    const rumor = buildAgentsRumor({ from: PK1, to: PK2, verb: "list", nonce: "0".repeat(32), now: T0 })!;
    expect(wrapAgentsRumor(rumor, TEST_KEY_2, PK1, { now: T0 })).toBeNull();
    expect(wrapAgentsRumor(rumor, TEST_KEY_1, "laptop", { now: T0 })).toBeNull();
  });

  it("knows its verbs and one-time numbers", () => {
    expect(AGENTS_COMMANDS.every(isAgentsCommand)).toBe(true);
    expect([isAgentsReply("state"), isAgentsReply("list"), isAgentsCommand("state")]).toEqual([true, false, false]);
    expect([isAgentsNonce("a".repeat(32)), isAgentsNonce("A".repeat(32)), isAgentsNonce("a".repeat(31)), isAgentsNonce(7)]).toEqual([true, false, false, false]);
  });
});
