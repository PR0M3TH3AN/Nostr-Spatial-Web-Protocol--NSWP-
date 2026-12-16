// A signature found good is not checked again (event.ts, `verified`), and a room's signal is checked only once it is
// for this member (room.ts, `openSignal`): never at the cost of a forged or changed copy passing.
import { describe, expect, it } from "vitest";
import { buildSignal, finalizeEvent, getPublicKey, openSignal, roomTopic, verifyCounts, verifyEvent } from "../src/index.js";
import { T0, TEST_KEY_1, TEST_KEY_2 } from "./helpers.js";

const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const flip = (hex: string, at: number) => hex.slice(0, at) + (hex[at] === "0" ? "1" : "0") + hex.slice(at + 1);

describe("a signature checked once", () => {
  const good = finalizeEvent({ kind: 1, created_at: T0, tags: [["t", "once"]], content: "the same from four relays" }, TEST_KEY_1);

  it("checks the first copy in full and remembers it for every later copy", () => {
    const checked = verifyCounts.checked;
    const remembered = verifyCounts.remembered;
    expect(verifyEvent(copy(good))).toBe(true);
    expect(verifyCounts.checked).toBe(checked + 1);
    for (let relay = 0; relay < 3; relay++) expect(verifyEvent(copy(good))).toBe(true);
    expect(verifyCounts.checked).toBe(checked + 1);
    expect(verifyCounts.remembered).toBe(remembered + 3);
  });

  it("refuses a changed copy of one remembered: other content, another signature, another key", () => {
    expect(verifyEvent(copy(good))).toBe(true);
    expect(verifyEvent({ ...copy(good), content: "changed after signing" })).toBe(false);
    expect(verifyEvent({ ...copy(good), tags: [] })).toBe(false);
    expect(verifyEvent({ ...copy(good), sig: flip(good.sig, 70) })).toBe(false);
    expect(verifyEvent({ ...copy(good), pubkey: getPublicKey(TEST_KEY_2) })).toBe(false);
    // And the good one still passes after all of them.
    expect(verifyEvent(copy(good))).toBe(true);
  });

  it("remembers no signature that failed", () => {
    const bad = { ...copy(good), sig: flip(good.sig, 3) };
    const checked = verifyCounts.checked;
    expect(verifyEvent(bad)).toBe(false);
    expect(verifyEvent(copy(bad))).toBe(false);
    expect(verifyCounts.checked).toBe(checked + 2);
  });
});

describe("the very event object found good, asked of again", () => {
  const signed = () => finalizeEvent({ kind: 1, created_at: T0, tags: [["t", "catalog"], ["d", "a-world"]], content: "built again every search" }, TEST_KEY_1);
  const counts = () => ({ ...verifyCounts });

  it("passes unchanged without its id hashed again, or its signature looked up (BitPortal's catalog rebuilds)", () => {
    const e = signed();
    expect(verifyEvent(e)).toBe(true);
    const before = counts();
    for (let rebuild = 0; rebuild < 5; rebuild++) expect(verifyEvent(e)).toBe(true);
    expect(verifyCounts.known).toBe(before.known + 5);
    expect(verifyCounts.checked).toBe(before.checked);
    expect(verifyCounts.remembered).toBe(before.remembered);
  });

  // Each a write to an object already found good: never passed on its identity, always the full check, and refused.
  const writes: [string, (e: { kind: number; created_at: number; content: string; tags: string[][]; id: string; sig: string }) => void][] = [
    ["its content", (e) => (e.content = "changed after it was found good")],
    ["its time", (e) => (e.created_at = T0 + 1)],
    ["its kind", (e) => (e.kind = 7)],
    ["a tag's value, in place", (e) => (e.tags[1]![1] = "another-world")],
    ["a tag pushed", (e) => void e.tags.push(["p", "0".repeat(64)])],
    ["a value pushed onto a tag", (e) => void e.tags[0]!.push("extra")],
    ["a tag taken away", (e) => void e.tags.pop()],
    ["its tags replaced", (e) => (e.tags = [["t", "catalog"]])],
    ["its signature", (e) => (e.sig = flip(e.sig, 70))],
    ["its id", (e) => (e.id = flip(e.id, 5))],
  ];
  for (const [what, write] of writes) {
    it(`changed after (${what}): the full check, and refused`, () => {
      const e = signed();
      expect(verifyEvent(e)).toBe(true);
      write(e);
      const before = counts();
      expect(verifyEvent(e)).toBe(false);
      expect(verifyCounts.known).toBe(before.known);
      // And again: still refused, still in full (nothing of the old good kept for it).
      expect(verifyEvent(e)).toBe(false);
      expect(verifyCounts.known).toBe(before.known);
    });
  }

  it("changed and put back as it was: good again (what was signed), by the full check first", () => {
    const e = signed();
    expect(verifyEvent(e)).toBe(true);
    const was = e.tags[1]![1]!;
    e.tags[1]![1] = "another-world";
    expect(verifyEvent(e)).toBe(false);
    e.tags[1]![1] = was;
    const before = counts();
    expect(verifyEvent(e)).toBe(true);
    expect(verifyCounts.known).toBe(before.known);
    expect(verifyCounts.remembered).toBe(before.remembered + 1);
    expect(verifyEvent(e)).toBe(true);
    expect(verifyCounts.known).toBe(before.known + 1);
  });

  it("a copy is another object: checked by its content once (its signature remembered), then known itself", () => {
    const e = signed();
    expect(verifyEvent(e)).toBe(true);
    const c = structuredClone(e);
    const before = counts();
    expect(verifyEvent(c)).toBe(true);
    expect(verifyCounts.remembered).toBe(before.remembered + 1);
    expect(verifyEvent(c)).toBe(true);
    expect(verifyCounts.known).toBe(before.known + 1);
  });

  it("a frozen event (as BitPortal keeps them) is found good and known again, and nothing is written to it", () => {
    const e = signed();
    e.tags.forEach((t) => Object.freeze(t));
    Object.freeze(e.tags);
    Object.freeze(e);
    const keys = Object.keys(e).sort();
    expect(verifyEvent(e)).toBe(true);
    const before = counts();
    expect(verifyEvent(e)).toBe(true);
    expect(verifyCounts.known).toBe(before.known + 1);
    expect(Object.keys(e).sort()).toEqual(keys);
    expect(Object.getOwnPropertySymbols(e)).toEqual([]);
  });

  it("an object that never passed is never known: a bad one asked of again is checked in full again", () => {
    const e = { ...signed(), sig: flip(signed().sig, 3) };
    expect(verifyEvent(e)).toBe(false);
    const before = counts();
    expect(verifyEvent(e)).toBe(false);
    expect(verifyCounts.known).toBe(before.known);
    expect(verifyCounts.checked).toBe(before.checked + 1);
  });
});

describe("a room's signal for someone else", () => {
  const topic = roomTopic("https://world.example/", "lobby");
  const third = new Uint8Array(32).fill(9);

  it("is refused without a signature check", () => {
    const offer = buildSignal(topic, TEST_KEY_1, getPublicKey(TEST_KEY_2), { t: "offer", sdp: "v=0" }, T0);
    const checked = verifyCounts.checked;
    const remembered = verifyCounts.remembered;
    expect(openSignal(copy(offer), third, topic, T0)).toBeNull();
    expect(verifyCounts.checked + verifyCounts.remembered).toBe(checked + remembered);
    // For its addressee it is checked, and opened.
    expect(openSignal(copy(offer), TEST_KEY_2, topic, T0)?.message).toEqual({ t: "offer", sdp: "v=0" });
    expect(verifyCounts.checked).toBe(checked + 1);
  });

  it("addressed to this member with a forged signature, is refused", () => {
    const offer = buildSignal(topic, TEST_KEY_1, getPublicKey(TEST_KEY_2), { t: "answer", sdp: "v=0" }, T0);
    expect(openSignal({ ...copy(offer), sig: flip(offer.sig, 10) }, TEST_KEY_2, topic, T0)).toBeNull();
  });

  it("knows its own key again after the key changes", () => {
    const fromOne = buildSignal(topic, TEST_KEY_1, getPublicKey(TEST_KEY_2), { t: "answer", sdp: "v=0" }, T0);
    const key = new Uint8Array(TEST_KEY_2);
    expect(openSignal(copy(fromOne), key, topic, T0)).not.toBeNull();
    // The same array, changed in place to another member's key: the signal is no longer for it.
    key.set(third);
    expect(openSignal(copy(fromOne), key, topic, T0)).toBeNull();
  });
});
