// A room that somebody saved must open again, always. Kept here: rooms that opened on 2026-12-28 with as many pieces as a room may
// have, or a few less. A new piece, or one that a cut now splits in more parts, would push them over the limit and the whole
// world with them would be refused.
import { describe, expect, it } from "vitest";
import { checked } from "../src/library.js";
import { architecture, MAX_PARTS, validateClearance, type Part } from "../src/voxel/architecture.js";
import { shownParts } from "../src/voxel/backed-trim.js";
import { normalize, recipeText } from "../src/voxel/recipe.js";
import { levels } from "../src/voxel/storeys.js";
import { studio, type Block } from "../src/voxel/studio.js";
import { neighborKinds, neighbors } from "../same-plane-scenes.js";
import { savedRoom } from "./saved-rooms.js";

// As written that day: a wall with a cut right above the doorway's frame, 79 pieces.
const saved = '{"boundsMm":[-32000,-8000,-32000,32000,24000,32000],"edits":[],"format":32,"grid":{"cellMm":250,"chunkCells":32,"fieldEncoding":"i16-mm-v1"},"schema":"bp.forge/0","seed":14,"studio":{"azimuth":45,"blocks":[{"cuts":[{"depth":-200,"on":"+Z","points":[[2200,2200],[2230,2200],[2230,2500],[2200,2500]]},{"depth":-100,"on":"+Z","points":[[300,500],[400,500],[400,700],[300,700]]},{"depth":-100,"on":"+Z","points":[[500,500],[600,500],[600,700],[500,700]]}],"d":6000,"finish":"gray","h":3000,"profile":"timber","roof":true,"steps":2400,"thickness":200,"trim":true,"type":"room","w":6000,"windows":true,"x":-3000,"y":4000,"z":-3000}],"elevation":50,"fill":115,"lights":[],"sky":6517124,"sun":195,"surface":"gray"},"terrain":{"baseMm":0,"heightMm":0,"preset":"rolling-hills"},"units":"mm"}';
// The numbers of rooms (saved-rooms.ts) that opened then.
const opened = `
  2 13 37 63 101 130 133 146 147 164 177 181 182 205 210 211 224 242 250 260 261 262 307 317 323 326 345 376 409 427 434 446 504 508 512 513 531 541 548
  554 566 567 604 608 610 643 661 692 693 714 721 746 773 793 818 837 955 984 1007 1012 1015 1027 1029 1033 1053 1079 1094 1104 1109 1112 1115 1149 1160
  1194 1250 1282 1330 1332 1336 1357 1361 1366 1385 1405 1413 1415 1447 1531 1553 1577 1612 1622 1623 1629 1665 1672 1693 1717 1718 1757 1768 1773 1782
  1801 1820 1826 1862 1868 1886 1907 1914 1939 1946 1952 1968 1987 1998 2066 2092 2107 2108 2123 2140 2177 2223 2291 2298 2326 2331 2357 2366 2393 2396
  2426 2493 2518 2524 2560 2574 2591 2596 2617 2633 2638 2649 2661 2664 2698 2721 2774 2781 2789 2872 2879 2886 2925 2940 2987 3007 3013 3038 3062 3102
  3168 3173 3197 3205 3211 3217 3222 3232 3249 3294 3315 3316 3338 3369 3396 3441 3452 3480 3501 3503 3529 3530 3533 3552 3562 3567 3593 3600 3601 3602
  3639 3646 3657 3683 3692 3693 3705 3726 3740 3774 3777 3782 3799 3800 3806 3817 3829 3835 3845 3869 3883 3885 3889 3904 3936 3984 3986 3998 4005 4015
  4026 4034 4038 4052 4115 4121 4147 4148 4165 4175 4190 4197 4207 4209 4240 4242 4264 4282 4290 4292 4325 4358 4389 4397 4400 4449 4452 4469 4507 4537
  4541 4542 4564 4594 4634 4645 4660 4664 4665 4689 4717 4742 4749 4750 4760 4768 4773 4796 4819 4838 4843 4894 4940 4978 5050 5056 5074 5075 5076 5122
  5139 5153 5208 5212 5235 5241 5246 5267 5278 5291 5292 5299 5344 5349 5353 5355 5358
`.trim().split(/\s+/).map(Number);

it("opens the room with a cut above its doorway, and writes the same bytes", () => {
  const recipe = checked(JSON.parse(saved));
  validateClearance(recipe.studio!);
  expect(recipeText(recipe)).toBe(saved);
  expect(architecture(recipe.studio!.blocks[0]!).length).toBeLessThanOrEqual(MAX_PARTS);
});
it("opens every room that opened before, close to the limit", () => {
  expect(opened).toHaveLength(300);
  const refused: string[] = [];
  let near = 0;
  for (const seed of opened) try {
    const recipe = checked(normalize({ seed: 14, terrain: { baseMm: 0, heightMm: 0 }, studio: { ...studio(), blocks: [savedRoom(seed)] } } as never)), text = recipeText(recipe);
    validateClearance(recipe.studio!);
    expect(recipeText(checked(JSON.parse(text)))).toBe(text);
    const room = recipe.studio!.blocks[0]!;
    if (architecture(room).length >= MAX_PARTS * (room.floors ? 2 : 1) - 8) near++;
  } catch (e) { refused.push(seed + ": " + (e as Error).message); }
  expect(refused).toEqual([]);
  // Should a room come to have fewer pieces, these no longer say much: look for new ones.
  expect(near).toBeGreaterThan(200);
}, 60000);

describe("trim inside another building's wall", () => {
  const axes = [["x", "w"], ["y", "h"], ["z", "d"]] as const;
  const holds = (p: Part, at: number[]) => axes.every(([x, w], k) => at[k]! > p[x] && at[k]! < p[x] + p[w]);
  const shown = (blocks: Block[], i: number) => shownParts(blocks, i, (j) => architecture(blocks[j]!), MAX_PARTS);
  it("isn't drawn, and all else is: every solid piece, and all trim that shows", async () => {
    const { blocks } = (await neighbors()).studio!;
    expect(blocks).toHaveLength(neighborKinds.length * 10);
    let gone = 0, kept = 0;
    blocks.forEach((room, i) => {
      const was = architecture(room), now = shown(blocks, i), walls = architecture(blocks[i ^ 1]!).filter((p) => !p.detail && !p.support);
      expect(now.filter((p) => !p.detail)).toEqual(was.filter((p) => !p.detail));
      expect(now.length).toBeLessThanOrEqual(MAX_PARTS * levels(room));
      const trim = now.filter((p) => p.detail);
      // Points in each piece of trim, close to its edges too.
      for (const p of was.filter((p) => p.detail)) for (const a of [1, 2.5, p.w / 2, p.w - 1]) for (const b of [1, p.h / 2, p.h - 1]) for (const c of [1, 31, p.d / 2, p.d - 1]) {
        const at = [p.x + a + .01, p.y + b + .01, p.z + c + .01];
        if (!holds(p, at)) continue;
        const buried = walls.some((q) => holds(q, at));
        expect(trim.some((q) => holds(q, at))).toBe(!buried);
        if (buried) gone++; else kept++;
      }
    });
    expect(gone).toBeGreaterThan(1000);
    expect(kept).toBeGreaterThan(1000);
  });
  const room: Block = { type: "room", x: -3000, y: 200, z: -6000, w: 6000, d: 6000, h: 3000, thickness: 200, trim: true, finish: "gray" };
  it("leaves a room by itself, one that is turned and one a hand's breadth away as they are", () => {
    for (const other of [undefined, { ...room, z: 200 }, { ...room, z: 0, frame: { angle: 700, x: 0, z: 0 } }]) {
      const blocks = other ? [room, other as Block] : [room];
      expect(shown(blocks, 0)).toEqual(architecture(room));
    }
  });
  it("never draws more pieces than there is room for", () => {
    // A narrow neighbor before the middle of a band leaves its two ends.
    const blocks: Block[] = [{ ...room, door: "-Z" }, { ...room, x: -1000, w: 2000, z: 0, door: "+Z" }], full = architecture(blocks[0]!).length;
    const band = (most: number) => shownParts(blocks, 0, (j) => architecture(blocks[j]!), most).filter((p) => p.detail && p.z >= 0 && p.y + p.h === 3200);
    expect(band(MAX_PARTS).map((p) => [p.x, p.w])).toEqual([[-3000, 2000], [1000, 2000]]);
    expect(band(full).map((p) => [p.x, p.w])).toEqual([[-3000, 6000]]);
  });
});
