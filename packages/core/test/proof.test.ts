// A receipt's proof (proof.ts; BitUnlock's PLATFORM_SELLING_SHAPES.md, section 6b): BitUnlock's own examples and the
// kit's refusals in `vectors/proofs.json`, read here as written, and the rules a vector can't show.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { describe, expect, it } from "vitest";
import { cancelledMark, getPublicKey, parseProofWord, PROOF_LIMITS, proofMessage, readProof, signProof, type ReceiptIssuer } from "../src/index.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");
type Case = { name: string; thing: string; holder: string; word: string; now: number; expect: unknown };
const v = JSON.parse(readFileSync(join(root, "vectors/proofs.json"), "utf8")) as {
  issuer: ReceiptIssuer;
  fromBitUnlock: { proofs: { name: string; thing: string; holder: string; ends: string; mark: string; fulfillmentId: string; message: string; word: string }[] };
  proofs: Case[];
  refused: (Case & { cancelledMarks: string[] })[];
  kits: (Case & { list: "clear" | "none" })[];
};
const issuers = [v.issuer];
const listOf = (marks: readonly string[] | null) => (mark: string) => (marks === null ? "unknown" : marks.includes(mark) ? "cancelled" : "clear") as "cancelled" | "clear" | "unknown";
const shown = (r: ReturnType<typeof readProof>) => (r.ok ? { ok: true, ends: r.proof.ends, mark: r.proof.mark, issuer: r.proof.issuer.pubkey } : r);

describe("a receipt's proof", () => {
  it.each(v.fromBitUnlock.proofs)("rebuilds BitUnlock's message for $name", (p) => {
    expect(proofMessage(p.thing, p.holder, p.ends === "never" ? null : Number(p.ends), p.mark)).toBe(p.message);
    expect(cancelledMark(p.fulfillmentId)).toBe(p.mark);
  });

  it.each(v.proofs)("believes $name", ({ word, thing, holder, now, expect: want }) => {
    expect(shown(readProof(word, { thing, holder, now, cancelled: listOf([]), issuers }))).toEqual(want);
  });

  it.each(v.refused)("refuses BitUnlock's $name", ({ word, thing, holder, now, cancelledMarks, expect: want }) => {
    expect(readProof(word, { thing, holder, now, cancelled: listOf(cancelledMarks), issuers })).toEqual(want);
  });

  it.each(v.kits)("refuses $name", ({ word, thing, holder, now, list, expect: want }) => {
    expect(readProof(word, { thing, holder, now, cancelled: listOf(list === "none" ? null : []), issuers })).toEqual(want);
  });

  it("believes no test service out of the box: only the kit's own", () => {
    const p = v.proofs[0]!;
    expect(readProof(p.word, { thing: p.thing, holder: p.holder, now: p.now, cancelled: listOf([]) })).toEqual({ ok: false, why: "not-signed" });
  });

  it("is as small as BitUnlock says: 167 for good, 172 with a ten-digit end, under the cap", () => {
    const key = sha256(utf8ToBytes("nswp proof test service"));
    const me: ReceiptIssuer = { name: "Test", service: "https://unlock.test", pubkey: getPublicKey(key) };
    const thing = `37303:${"a".repeat(64)}:a-hat`;
    const holder = "b".repeat(64);
    const mark = cancelledMark("fulfillment_x");
    const forGood = signProof({ thing, holder, ends: null, mark, secretKey: key });
    const forATime = signProof({ thing, holder, ends: 1_900_000_000, mark, secretKey: key });
    expect([forGood.length, forATime.length]).toEqual([167, 172]);
    expect(forATime.length).toBeLessThanOrEqual(PROOF_LIMITS.chars);
    expect(parseProofWord(forATime)).toMatchObject({ ends: 1_900_000_000, mark });
    expect(readProof(forATime, { thing, holder, now: 1_899_999_999, cancelled: listOf([]), issuers: [me] }).ok).toBe(true);
    expect(readProof(forATime, { thing, holder, now: 1_900_000_000, cancelled: listOf([]), issuers: [me] })).toEqual({ ok: false, why: "run-out" });
    // A stand-in signs nothing that isn't in its exact form.
    expect(signProof({ thing: "not a thing", holder, ends: null, mark, secretKey: key })).toBe("");
    expect(signProof({ thing, holder, ends: 0, mark, secretKey: key })).toBe("");
  });

  it("asks the cancelled list only of a proof that is signed and not run out, and only of its own service", () => {
    const asked: [string, string][] = [];
    const p = v.proofs[0]!;
    const cancelled = (mark: string, issuer: string) => (asked.push([mark, issuer]), "clear" as const);
    readProof(p.word, { thing: p.thing, holder: "4".repeat(64), now: p.now, cancelled, issuers });
    expect(asked).toEqual([]);
    readProof(p.word, { thing: p.thing, holder: p.holder, now: p.now, cancelled, issuers });
    expect(asked).toEqual([[p.word.split(".")[1], v.issuer.pubkey]]);
  });
});
