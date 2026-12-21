// Many public files at one press (`file-save-batch`, protocol/10-identity.md, "Many files at one press"): what the
// signer reads asked of it, and what a world reads answered.
import { describe, expect, it } from "vitest";
import { cleanBatchTitle, FILE_BATCH, FILE_LIMITS, fileHash, readSignerReply, readSignerRequest, signerMessage, urlNamesHash } from "../src/index.js";

const bytes = new TextEncoder().encode("a tile");
const hash = fileHash(bytes);
const ask = (o: Record<string, unknown>) => readSignerRequest(signerMessage({ t: "file-save-batch", id: "fb1", title: "Publish", files: [{ name: "a.gz", type: "application/gzip", bytes }], ...o } as never));

describe("file-save-batch, as the signer reads it", () => {
  it("takes a sound batch of public files, with or without a post", () => {
    expect(ask({})).toEqual({ t: "file-save-batch", id: "fb1", title: "Publish", files: [{ name: "a.gz", type: "application/gzip", bytes }] });
    expect(ask({ post: true })).toMatchObject({ post: true });
    expect(ask({ post: "yes" })).not.toHaveProperty("post");
  });

  it("refuses the whole batch for one file that isn't sound, a private one, too many, too much, or no title", () => {
    expect(ask({ files: [{ name: "a", bytes }, { name: "b", bytes, private: true }] })).toBeNull();
    expect(ask({ files: [{ name: "a", bytes }, { name: "", bytes }] })).toBeNull();
    expect(ask({ files: [{ name: "a", bytes: new Uint8Array(0) }] })).toBeNull();
    expect(ask({ files: [{ name: "a", bytes: new Uint8Array(FILE_LIMITS.bytes + 1) }] })).toBeNull();
    expect(ask({ files: [] })).toBeNull();
    expect(ask({ files: Array.from({ length: FILE_BATCH.files + 1 }, () => ({ name: "a", bytes })) })).toBeNull();
    const big = new Uint8Array(FILE_LIMITS.bytes);
    expect(ask({ files: Array.from({ length: Math.ceil(FILE_BATCH.bytes / FILE_LIMITS.bytes) + 1 }, (_, i) => ({ name: `p${i}`, bytes: big })) })).toBeNull();
    expect(ask({ title: " \n " })).toBeNull();
  });

  it("makes the title one plain line of at most 120 characters", () => {
    expect(cleanBatchTitle(" Save\u200b Lantern\n\nTarn ")).toBe("Save Lantern Tarn");
    expect([...cleanBatchTitle("x".repeat(300))]).toHaveLength(FILE_BATCH.title);
    expect(cleanBatchTitle(7)).toBe("");
  });
});

describe("its answers, as a world reads them", () => {
  const reply = (o: Record<string, unknown>) => readSignerReply(signerMessage({ id: "fb1", ...o } as never));
  it("reads progress, and every file saved, with a reason only where only some were", () => {
    expect(reply({ t: "files-saving", done: 1, total: 3 })).toEqual({ t: "files-saving", id: "fb1", done: 1, total: 3 });
    expect(reply({ t: "files-saving", done: 4, total: 3 })).toBeNull();
    const file = { sha256: hash, url: `https://files.example/${hash}`, size: bytes.length };
    expect(reply({ t: "files-saved", files: [{ ...file, already: true }] })).toEqual({ t: "files-saved", id: "fb1", files: [{ ...file, already: true }] });
    expect(reply({ t: "files-saved", files: [file], partial: true, reason: "full" })).toEqual({ t: "files-saved", id: "fb1", files: [file], partial: true, reason: "full" });
    expect(reply({ t: "files-saved", files: [file], partial: true, reason: "made up" })).toEqual({ t: "files-saved", id: "fb1", files: [file], partial: true });
    expect(reply({ t: "files-saved", files: [{ ...file, sha256: "zz" }] })).toBeNull();
    expect(reply({ t: "files-saved", files: [{ ...file, url: "http://files.example/x" }] })).toBeNull();
  });

  it("hears that a signer saves them so only from one signed in", () => {
    const me = "ab".repeat(32);
    expect(reply({ t: "state", unlocked: true, pubkey: me, supportsFileBatch: true })).toMatchObject({ supportsFileBatch: true });
    expect(reply({ t: "state", unlocked: false, supportsFileBatch: true })).not.toHaveProperty("supportsFileBatch");
  });

  it("knows an address that names a file's sha256", () => {
    expect(urlNamesHash(`https://files.example/${hash}`, hash)).toBe(true);
    expect(urlNamesHash(`https://files.example/${hash}.gz`, hash)).toBe(true);
    expect(urlNamesHash(`https://files.example/${"ab".repeat(32)}`, hash)).toBe(false);
  });
});
