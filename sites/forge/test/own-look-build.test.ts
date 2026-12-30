// Patterns of a piece's own and the Build tab, both switched on: neither may work on what the other one means.
import { beforeEach, expect, it, vi } from "vitest";
import { buildPage, room } from "./build-page.js";
import { buildMode, chooseMode } from "../src/build-mode.js";
import { ownLooks } from "../src/new-kinds.js";
import { layout, studio, type Block } from "../src/voxel/studio.js";
import { newRecipe, normalize, READS } from "../src/voxel/recipe.js";
import { front } from "../src/voxel/openings.js";
import { onFace, patternAt, worldBasis, type Skin } from "../src/voxel/skins.js";
import { anchorTransform } from "../src/build-anchor.js";
import { translate } from "../src/voxel/frame.js";
vi.hoisted(() => { vi.stubGlobal("__buildMode", true); vi.stubGlobal("__ownLooks", true); });
beforeEach(() => { ownLooks.open = true; });

const brick = (on: Skin["on"]): Skin => ({ on, side: "in", finish: "gray", pattern: "brick", joint: 0x123456, scale: 50 });
async function inBuild(more: Partial<Block> = {}) {
  const r = { ...room(0), ...more }, p = await buildPage({ ...newRecipe(7), studio: layout({ ...studio(), blocks: [{ ...r, skins: [brick(front(r))] }] }) }), { f, b } = p;
  chooseMode(f, "Build"); f.setMode("off", "select"); b.pick = { index: 0, light: false }; b.wallTarget = undefined; b.chooseFace(); b.highlight();
  const shown = (id: string) => { const h = p.row(id).hidden; return !(typeof h === "function" ? h() : h); };
  return { ...p, shown, refused: vi.spyOn(f, "refuse") };
}

it("with only the room chosen no pattern stands as chosen, and a press changes no wall", async () => {
  const { b, row, shown, refused, settled } = await inBuild(), before = b.state;
  for (const id of ["fg-skin-look-brick", "fg-skin-pattern-planks"]) expect([id, row(id).on?.()]).toEqual([id, false]);
  expect(shown("fg-skin-joint")).toBe(false);
  for (const id of ["fg-skin-look-brick", "fg-skin-pattern-planks"]) await row(id).act();
  await row("fg-skin-joint").act("#ffffff");
  await settled();
  expect(b.state).toBe(before);
  expect(refused.mock.calls.map((c) => c[0])).toEqual(Array(3).fill("Press the wall, floor or ceiling you want first."));
});

it("a chosen wall gets real bricks, its joint color can be set, and Build remembers Brick as used last", async () => {
  const { f, b, row, shown, settled } = await inBuild(), other = front(b.state.blocks[0]!) === "-X" ? "+X" : "-X";
  b.wallTarget = { index: 0, wall: other, cut: -1 };
  await row("fg-skin-look-brick").act(); await settled();
  const mine = () => b.state.blocks[0]!.skins!.find((k) => k.on === other)!;
  expect(mine().pattern).toBe("brick");
  expect(row("fg-skin-look-brick").on?.()).toBe(true);
  expect(buildMode(f).looks[0]).toBe("Brick");
  expect(shown("fg-skin-joint")).toBe(true);
  await row("fg-skin-joint").act("#abcdef"); await settled();
  expect(mine().joint).toBe(0xabcdef);
  expect(b.state.blocks[0]!.skins!.find((k) => k.on !== other)!.joint).toBe(0x123456);
});

it("bricks on a wall keep their place in the world or on the room, as Build says, and lose nothing", async () => {
  const { b } = await inBuild(), from = b.state, on = front(from.blocks[0]!);
  for (const [anchor, along] of [["world", 0], ["piece", 1]] as const) {
    const to = structuredClone(from); translate(to, 0, 1000, 250); anchorTransform(from, to, anchor);
    const [was, now] = [from, to].map((s) => s.blocks[0]!), k = now!.skins![0]!;
    expect([k.pattern, k.joint, k.scale]).toEqual(["brick", 0x123456, 50]);
    const at = (r: typeof was, p: [number, number, number]) => patternAt(r!.skins![0]!, onFace(worldBasis(r!, on, "in"), p));
    const a = at(was, [3000, 5400, 4000]), c = at(now, [3000 + along * 1000, 5400, 4000 + along * 250]);
    a.forEach((v, i) => expect(c[i]).toBeCloseTo(v, 3));
  }
});

it("bricks on a room with a round window leave the window as it is, and the world still says that it needs a Forge that reads both", async () => {
  const wall = front(room(0)) === "-X" ? "+X" : "-X", openings: Block["openings"] = [{ wall, offset: 0, width: 1200, sill: 900, height: 1200, top: "circle" }];
  const { b, f, row, settled } = await inBuild({ openings });
  b.wallTarget = { index: 0, wall, cut: -1 };
  await row("fg-skin-look-brick").act(); await settled();
  const kept = normalize(JSON.parse(JSON.stringify({ ...f.recipe(), studio: b.state })));
  expect([kept.format, READS.includes(47), READS.includes(52)]).toEqual([52, true, true]);
  expect(kept.studio!.blocks[0]!.openings).toEqual(openings);
  expect(kept.studio!.blocks[0]!.skins!.find((k) => k.on === wall)!.pattern).toBe("brick");
});
