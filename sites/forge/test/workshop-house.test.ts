import { expect, it } from "vitest";
import { commands } from "../src/workshop.js";
import { applyRecord, write } from "../src/workshop-records.js";
import { stateRoot } from "../src/voxel/recipe.js";
import { made } from "./workshop-page.js";

// "Make a house here", from the list of commands alone: look, try, build, change a wall, Adam changes another, take it back.
it("builds a small furnished house on uneven ground and takes it back", async () => {
  const t = made(), before = t.page.recipe(), start = t.w.standing(), bytes = (v: unknown) => new TextEncoder().encode(JSON.stringify(v)).length, sizes: Record<string, [number, number]> = {};
  const send = async (label: string, command: string, input: object) => { const a = await t.run(command, input); sizes[label] = [bytes({ command, input }), bytes(a)]; return a; };
  const cm = (v: number) => Math.round(v * 100) / 100;
  await send("world", "world", {});
  await send("kinds", "kinds", {});
  await send("look", "look", { x: -10, z: 5, within: 12 });
  const site = await send("ground", "ground", { x: -10, z: 5, w: 8, d: 6 }) as unknown as { lowest: number; highest: number; free: boolean };
  expect(site).toMatchObject({ free: true });
  expect(site.highest - site.lowest).toBeGreaterThan(0.3);
  const y = cm(site.highest + 0.06), box = (finish: string, x: number, yy: number, z: number, width: number, height: number, depth: number) => ({ shape: "Box", finish, x, y: yy, z, width, height, depth });
  const legs = (x: number, z: number, h: number) => [[-x, -z], [x, -z], [-x, z], [x, z]].map(([u, v]) => box("Iron", u, Math.round(h / 2), v, 30, h, 30));
  const steps = [
    { do: "place", kind: "room", set: { x: -10, z: 5, w: 8, d: 6, h: 3, y, door: "+Z", style: "timber", roof: "gable", pitch: 40, trim: true, base: cm(y - site.lowest + 0.1), blend: 1.5, openings: [{ wall: "+X", offset: 0, w: 1.6, h: 1.2, sill: 0.9 }, { wall: "-X", offset: 0, w: 1.6, h: 1.2, sill: 0.9 }] } },
    { do: "place", kind: "floor", set: { x: -10, z: 9.2, w: 4, d: 2, h: 0.2, y: cm(y - 0.25) } },
    { do: "place", kind: "wall", set: { from: [-11, 2.2], to: [-11, 5], y, h: 2.6, thickness: 0.1 } },
    { do: "place", kind: "wall", set: { from: [-16, 11], to: [-13, 11], y: cm(site.lowest - 0.3), h: 1.4 } },
    { do: "place", kind: "wall", set: { from: [-7, 11], to: [-4, 11], y: cm(site.lowest - 0.3), h: 1.4 } },
    { do: "place", kind: "light", set: { x: -9, z: 5, y: cm(y + 2.5), power: 80, range: 7, color: "#ffd9a0" } },
    { do: "place", kind: "thing", set: { x: -8.5, z: 5, y, size: 200, parts: [box("Enamel", 0, 370, 0, 600, 30, 400), ...legs(270, 170, 355)] } },
    { do: "place", kind: "thing", set: { x: -9.6, z: 5, y, turn: 90, parts: [box("Porcelain", 0, 450, 0, 400, 40, 400), box("Porcelain", 0, 700, -180, 400, 460, 40), ...legs(170, 170, 430)] } },
    { do: "place", kind: "thing", set: { x: -12.6, z: 3.4, y, size: 300, parts: [box("Porcelain", 0, 100, 0, 320, 80, 600), box("Iron", 0, 130, -290, 320, 260, 20)] } },
    { do: "place", kind: "thing", set: { x: -8.5, z: 5, y: cm(y + 0.78), model: "lantern" } },
    { do: "place", kind: "plant", set: { x: -3, z: 7, species: "oak", size: 60 } },
    { do: "place", kind: "sign", set: { x: -8.6, z: 8.05, y: cm(y + 1.7), w: 0.8, text: "Adam's house" } },
  ];
  expect(await send("try", "build", { job: "house", try: true, steps })).toMatchObject({ ok: true });
  expect(t.page.recipe()).toBe(before);
  const built = await send("build", "build", { id: "1", job: "house", steps }) as unknown as { pieces: string[]; holds: object };
  expect(built).toMatchObject({ ok: true, holds: { building: 5, lights: 1, plants: 1, signs: 1, things: 4, models: 4 } });
  await send("look at the house", "look", { x: -10, z: 5, within: 12 });
  expect(await send("change", "build", { id: "2", job: "house", steps: [{ do: "change", piece: built.pieces[3], set: { h: 1.8 } }] })).toMatchObject({ ok: true });
  // The records alone make the same world of what was there.
  const replayed = t.w.records().reduce(applyRecord, start);
  expect(await stateRoot({ ...before, studio: write(replayed) })).toBe(await stateRoot(t.page.recipe()));
  expect(t.w.records().reduce(applyRecord, replayed)).toBe(replayed);
  sizes.records = t.w.records().map(bytes) as [number, number];
  t.adam((s) => { s.blocks[4].finish = "gray"; });
  const back = await send("take back", "take_back", { id: "3", job: "house" });
  expect(back).toMatchObject({ ok: true, removed: 11, putBack: 0, stays: [{ piece: built.pieces[4] }] });
  expect(t.state()).toMatchObject({ blocks: [{ type: "wall", finish: "gray" }], lights: [] });
  for (const k of ["plants", "signs", "models"]) expect(t.state()).not.toHaveProperty(k);
  for (const [, answer] of Object.values(sizes)) expect(answer).toBeLessThan(48_000);
  expect(sizes.build[0]).toBeLessThan(48_000);
  console.log("bytes [command, answer]", JSON.stringify(sizes), "list of commands", bytes(commands));
});
