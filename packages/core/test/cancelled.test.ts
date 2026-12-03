// The list of cancelled receipts (cancelled.ts; BitUnlock's PLATFORM_SELLING_SHAPES.md, section 6a): every case in
// `vectors/cancelled.json` read here as it was written, and the few rules a vector can't show.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { CANCELLED_LIMITS, cancelledAnswer, cancelledMark, cleanMark, readCancelled, type CancelledRead, type NostrEvent, type ReceiptIssuer } from "../src/index.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const v = JSON.parse(readFileSync(join(root, "vectors/cancelled.json"), "utf8")) as {
  issuer: ReceiptIssuer & { secretKey: string };
  marks: { fulfillment: string; mark: string }[];
  reading: { name: string; event: NostrEvent; expect: unknown }[];
  asking: { name: string; list: string; mark: string; now: number; expect: string }[];
  fromBitUnlock: { issuer: ReceiptIssuer; marks: { fulfillmentId: string; mark: string }[]; event: NostrEvent; expect: unknown; asking: { mark: string; now: number; expect: string }[] };
};
const issuers = [{ name: v.issuer.name, service: v.issuer.service, pubkey: v.issuer.pubkey }];
const shown = (r: CancelledRead) => (r.ok ? { ok: true, part: r.list.part, signedAt: r.list.signedAt, issuedAt: r.list.issuedAt, validUntil: r.list.validUntil, marks: [...r.list.marks].map(([m, e]) => (e === null ? [m] : [m, e])) } : r);

describe("the list of cancelled receipts", () => {
  it.each(v.marks)("marks $fulfillment", ({ fulfillment, mark }) => {
    expect(cancelledMark(fulfillment)).toBe(mark);
    expect(cleanMark(mark)).toBe(mark);
  });

  it.each(v.reading)("reads $name", ({ event, expect: want }) => {
    expect(shown(readCancelled(event, { issuers }))).toEqual(want);
  });

  it.each(v.asking)("answers $name", ({ list, mark, now, expect: want }) => {
    const read = readCancelled(v.reading.find((r) => r.name === list)!.event, { issuers });
    expect(read.ok).toBe(true);
    expect(cancelledAnswer(read.ok ? read.list : null, mark, now)).toBe(want);
  });

  it("reads BitUnlock's own signed note as BitUnlock means it: its marks, its list, and what it says of each", () => {
    const b = v.fromBitUnlock;
    for (const m of b.marks) expect(cancelledMark(m.fulfillmentId)).toBe(m.mark);
    // Signed by BitUnlock's own public test key, as its route serves it: believed only where that key is.
    expect(readCancelled(b.event, { issuers })).toEqual({ ok: false, why: "unknown-issuer" });
    const read = readCancelled(b.event, { issuers: [b.issuer] });
    expect(shown(read)).toEqual(b.expect);
    for (const a of b.asking) expect(cancelledAnswer(read.ok ? read.list : null, a.mark, a.now)).toBe(a.expect);
    expect(b.asking.map((a) => a.expect)).toEqual(["cancelled", "cancelled", "clear"]);
  });

  it("believes only the kit's own services out of the box, and nothing that isn't a mark", () => {
    expect(readCancelled(v.reading[0]!.event)).toEqual({ ok: false, why: "unknown-issuer" });
    expect(cancelledMark("")).toBe("");
    expect(cleanMark("ab")).toBe("");
    expect(cancelledAnswer(null, v.marks[0]!.mark, 1)).toBe("unknown");
  });

  it("never changes the copy it is handed", () => {
    const event = v.reading[0]!.event;
    const before = JSON.stringify(event);
    readCancelled(event, { issuers });
    expect(JSON.stringify(event)).toBe(before);
  });

  it("refuses a copy too big to be one before checking its signature", () => {
    const event = { ...v.reading[0]!.event, content: " ".repeat(CANCELLED_LIMITS.chars + 1) };
    expect(readCancelled(event, { issuers })).toEqual({ ok: false, why: "too-big" });
  });
});
