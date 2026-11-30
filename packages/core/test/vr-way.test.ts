/** Reading what a signer says in the VR way (vr-way.ts; signing.ts): the parts chosen, and a question to draw. */
import { describe, expect, it } from "vitest";
import { cleanVr, readSignerReply, signerMessage } from "../src/index.js";

const pubkey = "ab".repeat(32);
const C = "0f".repeat(12);
const raw = (d: Record<string, unknown>) => ({ nswp: "nswp-signer", v: 1, ...d });

describe("the VR way, read", () => {
  it("knows the parts named, each once, in their own order, and only while unlocked", () => {
    expect(cleanVr(["lists", "wallet", "wallet", "anything", 3])).toEqual(["wallet", "lists"]);
    expect(cleanVr("wallet")).toEqual([]);
    expect(readSignerReply(raw({ t: "state", unlocked: true, pubkey, vr: ["buy", "files"] }))).toEqual({ t: "state", unlocked: true, pubkey, vr: ["files", "buy"] });
    expect(readSignerReply(raw({ t: "state", unlocked: false, vr: ["buy"] }))).toEqual({ t: "state", unlocked: false });
  });

  it("reads a question as words and amounts to draw, cleaned", () => {
    const got = readSignerReply(signerMessage({ t: "confirm", id: "b1", confirm: C, what: "buy", title: "A hat", seller: "A seller", sellerKey: pubkey, sats: 600, total: 600, fee: 3, service: "api.bitunlock.network", lasts: 86400, lines: [{ role: "seller", sats: 600, paid: false, label: "A seller" }] }));
    expect(got).toEqual({ t: "confirm", id: "b1", confirm: C, what: "buy", title: "A hat", seller: "A seller", sellerKey: pubkey, sats: 600, total: 600, fee: 3, service: "api.bitunlock.network", lasts: 86400, lines: [{ role: "seller", sats: 600, paid: false, label: "A seller" }] });
    // A line of words is one line, and bad amounts are left off.
    const odd = readSignerReply(raw({ t: "confirm", id: "b2", confirm: C, what: "pay", sats: -1, fee: 1.5, words: ["one\nline", 7, "w".repeat(400)] })) as { words: string[]; sats?: number };
    expect(odd.sats).toBeUndefined();
    expect(odd.words).toEqual(["one line", "w".repeat(300)]);
  });

  it("reads no question it can't answer: a bad id, an unknown kind, a pick with nothing to pick", () => {
    expect(readSignerReply(raw({ t: "confirm", id: "x", confirm: "short", what: "pay" }))).toBeNull();
    expect(readSignerReply(raw({ t: "confirm", id: "x", confirm: C, what: "export" }))).toBeNull();
    expect(readSignerReply(raw({ t: "confirm", id: "x", confirm: C, what: "pick", files: [{ id: "../x", name: "a", size: 1 }] }))).toBeNull();
    const pick = readSignerReply(raw({ t: "confirm", id: "x", confirm: C, what: "pick", files: [{ id: "f1", name: "a/b.png", size: 1, type: "image/png", private: false, folder: "Pictures" }] })) as { files: unknown[] };
    expect(pick.files).toEqual([{ id: "f1", name: "a b.png", size: 1, type: "image/png", private: false, folder: "Pictures" }]);
  });

  it("reads the wallet's state, an invoice and the files, and nothing misshapen", () => {
    expect(readSignerReply(raw({ t: "wallet-state", id: "w", balance: 10, mints: [{ mint: "https://m.example", sats: 10 }, { mint: 3 }], claimed: false }))).toEqual({ t: "wallet-state", id: "w", balance: 10, mints: [{ mint: "https://m.example", sats: 10 }], claimed: false });
    expect(readSignerReply(raw({ t: "wallet-state", id: "w", balance: -1, mints: [] }))).toBeNull();
    expect(readSignerReply(raw({ t: "invoice", id: "i", invoice: "LNBC1U1PX", quote: "q", sats: 100 }))).toEqual({ t: "invoice", id: "i", invoice: "lnbc1u1px", quote: "q", sats: 100 });
    expect(readSignerReply(raw({ t: "invoice", id: "i", invoice: "not an invoice", quote: "q", sats: 100 }))).toBeNull();
    expect(readSignerReply(raw({ t: "files", id: "f", files: [{ id: "a", name: "a.txt", size: 1 }, null] }))).toEqual({ t: "files", id: "f", files: [{ id: "a", name: "a.txt", size: 1, type: "application/octet-stream", private: true, folder: "" }] });
  });
});
