// A link that names one item to have in reach where it leads (protocol/02-doors.md, "A door to one thing"). What a link
// may say is held in vectors/portals.json (`itemOnALink`) and vectors/arrivals.json; here, that it survives the ways a
// client writes the link again: after signing in, a client builds it field by field from what it read.
import { describe, expect, it } from "vitest";
import { buildAirlockUrl, buildArrivalUrl, arrivalParam, decodeArrival, encodeNaddr, parseAirlockFragment, wayWithoutDestination } from "../src/index.js";

const MAKER = "a".repeat(64);
const MUG = `37303:${MAKER}:tin-mug`;
const world = encodeNaddr({ kind: 37300, pubkey: "b".repeat(64), identifier: "workshop" });

describe("the item a link names", () => {
  it("is written by its naddr, read as its coordinate, and written again the same", () => {
    const url = buildAirlockUrl("https://portal.example/go/", { naddr: world, entryPoint: "hall", item: MUG }, { who: true });
    const req = parseAirlockFragment(new URL(url).hash)!;
    expect(req).toMatchObject({ entryPoint: "hall", item: MUG, who: "identity" });
    const again = buildAirlockUrl("https://portal.example/go/", { naddr: req.naddr!.raw, entryPoint: req.entryPoint!, item: req.item! });
    expect(parseAirlockFragment(new URL(again).hash)).toMatchObject({ entryPoint: "hall", item: MUG });
  });

  it("is never written where it isn't an item, and the link is as it would be without it", () => {
    const plain = buildAirlockUrl("https://portal.example/go/", { naddr: world });
    for (const item of ["", "tin-mug", `37300:${MAKER}:tin-mug`, `${MUG}&who=1`, "https://shop.example/"]) expect(buildAirlockUrl("https://portal.example/go/", { naddr: world, item })).toBe(plain);
  });

  it("reaches the world in its arrival", () => {
    const url = buildArrivalUrl("https://workshop.example/", { item: MUG });
    const r = decodeArrival(arrivalParam(new URL(url).hash)!);
    expect(r.ok && r.value.item).toBe(MUG);
  });

  it("is nothing on the way home: a way with an item in it is no way home", () => {
    expect(wayWithoutDestination(`#item=${world}`)).toBeNull();
  });
});
