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
