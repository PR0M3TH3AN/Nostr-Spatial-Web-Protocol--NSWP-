/** Reading what a signer says in the VR way (vr-way.ts; signing.ts): the parts chosen, and a question to draw. */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { cleanVr, cleanVrPicture, readSignerReply, signerMessage, VR_CONFIRM } from "../src/index.js";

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

  it("reads an Allow: its site, its lines with the sensitive last, a picture only sent whole, and accounts by number", () => {
    const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
    const got = readSignerReply(raw({ t: "confirm", id: "a1", confirm: C, what: "allow", site: "https://museum.example", siteName: "The Museum", more: "Paying is allowed on BitLogin's own page.", lasts: 2592000,
      lines: [{ group: "Read", words: "Read your profile", sensitive: false }, { group: "Sign", words: "Sign private messages", sensitive: true }, { group: "Read", words: "Read your follows" }, { words: "" }, 4],
      accounts: [{ n: 1, name: "Ada", short: "npub1ada…", picture: png, color: "#AABBCC" }, { n: 2, name: "Ada at work", short: "npub1wrk…", picture: "https://museum.example/ada.png" }, { n: 2, name: "again" }, { n: -1, name: "bad" }], chosen: 2 }));
    expect(got).toEqual({ t: "confirm", id: "a1", confirm: C, what: "allow", site: "https://museum.example", siteName: "The Museum", more: "Paying is allowed on BitLogin's own page.", lasts: 2592000,
      allows: [{ group: "Read", words: "Read your profile", sensitive: false }, { group: "Read", words: "Read your follows", sensitive: false }, { group: "Sign", words: "Sign private messages", sensitive: true }],
      accounts: [{ n: 1, name: "Ada", short: "npub1ada…", picture: png, color: "#aabbcc" }, { n: 2, name: "Ada at work", short: "npub1wrk…" }], chosen: 2 });
    // A picture is a PNG or JPEG sent whole, and within its bytes; anything else is none.
    expect(cleanVrPicture(png)).toBe(png);
    expect(cleanVrPicture("data:image/jpeg;base64,/9j/4AAQ")).toBe("data:image/jpeg;base64,/9j/4AAQ");
    expect(cleanVrPicture("data:image/svg+xml;base64,PHN2Zz4=")).toBe("");
    expect(cleanVrPicture(`data:image/png;base64,${"A".repeat(Math.ceil((VR_CONFIRM.pictureBytes + 3) / 3) * 4)}`)).toBe("");
    expect(cleanVrPicture(`data:image/png;base64,${"A".repeat((VR_CONFIRM.pictureBytes / 3) * 4)}`)).not.toBe("");
    // No site, or no account to allow as: nothing to draw. A chosen one not offered is the first.
    expect(readSignerReply(raw({ t: "confirm", id: "a", confirm: C, what: "allow", accounts: [{ n: 1, name: "Ada" }] }))).toBeNull();
    expect(readSignerReply(raw({ t: "confirm", id: "a", confirm: C, what: "allow", site: "https://m.example", accounts: [] }))).toBeNull();
    expect(readSignerReply(raw({ t: "confirm", id: "a", confirm: C, what: "allow", site: "https://m.example", accounts: [{ n: 5, name: "Ada" }], chosen: 9 }))).toMatchObject({ chosen: 5, allows: [] });
  });

  it("agrees with the vectors", () => {
    const v = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../../../vectors/vr-way.json"), "utf8")) as { guardMs: number; withinMs: number; pictureBytes: number; picturePx: number; confirms: { confirm: Record<string, unknown>; read: unknown }[] };
    expect([v.guardMs, v.withinMs, v.pictureBytes, v.picturePx]).toEqual([VR_CONFIRM.guardMs, VR_CONFIRM.withinMs, VR_CONFIRM.pictureBytes, VR_CONFIRM.picturePx]);
    for (const c of v.confirms) expect(readSignerReply(raw({ t: "confirm", id: "v", ...c.confirm }))).toEqual(c.read === null ? null : { t: "confirm", id: "v", ...(c.read as object) });
  });

  it("reads the wallet's state, an invoice and the files, and nothing misshapen", () => {
    expect(readSignerReply(raw({ t: "wallet-state", id: "w", balance: 10, mints: [{ mint: "https://m.example", sats: 10 }, { mint: 3 }], claimed: false }))).toEqual({ t: "wallet-state", id: "w", balance: 10, mints: [{ mint: "https://m.example", sats: 10 }], claimed: false });
    expect(readSignerReply(raw({ t: "wallet-state", id: "w", balance: -1, mints: [] }))).toBeNull();
    expect(readSignerReply(raw({ t: "invoice", id: "i", invoice: "LNBC1U1PX", quote: "q", sats: 100 }))).toEqual({ t: "invoice", id: "i", invoice: "lnbc1u1px", quote: "q", sats: 100 });
    expect(readSignerReply(raw({ t: "invoice", id: "i", invoice: "not an invoice", quote: "q", sats: 100 }))).toBeNull();
    expect(readSignerReply(raw({ t: "files", id: "f", files: [{ id: "a", name: "a.txt", size: 1 }, null] }))).toEqual({ t: "files", id: "f", files: [{ id: "a", name: "a.txt", size: 1, type: "application/octet-stream", private: true, folder: "" }] });
  });
});
