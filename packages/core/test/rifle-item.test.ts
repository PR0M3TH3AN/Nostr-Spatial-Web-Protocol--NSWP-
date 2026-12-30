// The rifle (scripts/rifle-model.mjs; protocol/17-items.md): its file is within an item's limits, has the parts and the
// clips it says, and is the same bytes each time; what describes it (sites/items/drafts.json until it is signed) is what
// core's own reader takes, names those very files, and says how it shoots from one place.
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error a plain script, without types
import { CLIP_NAMES, EVERY, HELD, PART_NAMES, rifleGlb, RIFLE_SCRIPT, SHOOTS, SIZE, TRACER_SIZE, tracerGlb, wornParts } from "../../../scripts/rifle-model.mjs";
// @ts-expect-error a plain script, without types
import { layoutName, WEAR } from "../../../scripts/rifle-wear.mjs";
import { buildItem, howHeld, ITEM_LIMITS, itemProblems, measureGlb, MODEL_BUDGET, MODEL_CLIPS, parseItem, PLAY_LIMITS, readGlb, type ItemInput } from "../src/index.js";

const items = join(__dirname, "..", "..", "..", "sites", "items");
const list = (name: string) => JSON.parse(readFileSync(join(items, name), "utf8")) as ItemInput[];
const input = [...list("drafts.json"), ...list("items.json")].find((i) => i.d === "rifle")!;
const hash = (b: Uint8Array | Buffer) => createHash("sha256").update(b).digest("hex");
const file = rifleGlb() as Uint8Array;

type Json = {
  nodes: { name: string; mesh: number; translation: number[]; scale?: number[]; children?: number[] }[];
  meshes: { primitives: { attributes: Record<string, number>; indices: number; material: number }[] }[];
  accessors: { bufferView: number; count: number; type: string; componentType: number }[];
  bufferViews: { byteOffset: number }[];
  materials: { name: string; normalTexture?: { index: number }; pbrMetallicRoughness: object }[];
  images: { mimeType: string }[];
  animations: { name: string; samplers: { input: number; output: number }[]; channels: { sampler: number; target: { node: number; path: string } }[] }[];
};
const head = new DataView(file.buffer).getUint32(12, true);
const json = JSON.parse(new TextDecoder().decode(file.subarray(20, 20 + head))) as Json;
const numbers = (i: number): number[] => {
  const a = json.accessors[i]!;
  const n = a.count * { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type]!;
  const from = 28 + head + json.bufferViews[a.bufferView]!.byteOffset;
  const bytes = file.slice(from, from + n * (a.componentType === 5126 ? 4 : 2)).buffer;
  return Array.from(a.componentType === 5126 ? new Float32Array(bytes) : new Uint16Array(bytes));
};
/** What a clip leaves a part as: its last key on that path, or null where the clip doesn't touch it. */
const ends = (clip: string, part: string, path: string): number[] | null => {
  const animation = json.animations.find((a) => a.name === clip)!;
  const channel = animation.channels.find((c) => json.nodes[c.target.node]!.name === part && c.target.path === path);
  if (!channel) return null;
  const out = numbers(animation.samplers[channel.sampler]!.output);
  return out.slice(-(path === "rotation" ? 4 : 3));
};

describe("the rifle's file", () => {
  it("is within an item's limits, and light enough to hold before the eyes in a headset", () => {
    const read = readGlb(file);
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(file.length).toBeLessThan(MODEL_BUDGET.bytes / 2);
    expect(read.count.triangles).toBeLessThanOrEqual(8000);
    expect(read.count.meshes).toBeLessThanOrEqual(21);
    expect(read.count.materials).toBeLessThanOrEqual(8);
    expect(read.count.texture).toBe(1024);
  });

  it("has its wear on it: the pictures are of this very shape, each corner has its place there, and no two pieces share one", () => {
    const { laid } = wornParts();
    // Red after a change of the shape: `node scripts/rifle-wear.mjs` makes the pictures again.
    expect(JSON.parse(readFileSync(join(WEAR, "laid.json"), "utf8")).layout).toBe(layoutName(laid));
    const worn = json.materials.findIndex((m) => m.normalTexture);
    expect(json.materials[worn]!.pbrMetallicRoughness).toMatchObject({ baseColorTexture: { index: 0 }, metallicRoughnessTexture: { index: 1 } });
    expect(json.images.map((i) => i.mimeType)).toEqual(["image/jpeg", "image/jpeg", "image/jpeg"]);
    let corners = 0;
    for (const p of json.meshes.flatMap((m) => m.primitives)) {
      expect(p.attributes.TEXCOORD_0 !== undefined).toBe(p.material === worn);
      if (p.material === worn) corners += json.accessors[p.attributes.TEXCOORD_0!]!.count;
    }
    expect(corners).toBeGreaterThan(5000);
    const boxes = (laid.charts as { x: number; y: number; turned: boolean; size: number[]; scale: number }[]).map((c) => {
      const [w, h] = (c.turned ? [c.size[1]!, c.size[0]!] : [c.size[0]!, c.size[1]!]).map((s) => s * c.scale);
      return [c.x, c.y, c.x + w!, c.y + h!];
    });
    for (const [i, a] of boxes.entries()) {
      expect(Math.min(a[0]!, a[1]!)).toBeGreaterThan(0);
      expect(Math.max(a[2]!, a[3]!)).toBeLessThan(1024);
      for (const b of boxes.slice(i + 1)) if (a[0]! < b[2]! && b[0]! < a[2]! && a[1]! < b[3]! && b[1]! < a[3]!) throw new Error(`two pieces share a place: ${a} and ${b}`);
    }
    // It works the whole shape out again: a few seconds, longer on a busy machine.
  }, 30_000);

  it("is the same bytes each time, and the ones kept beside the others by their hash", () => {
    expect(hash(rifleGlb())).toBe(hash(file));
    expect(input.model.sha256).toBe(hash(file));
    expect(input.sends![0]!.model.sha256).toBe(hash(tracerGlb()));
    expect(input.script!.sha256).toBe(hash(Buffer.from(RIFLE_SCRIPT)));
    const named = [input.model, input.script!, input.sends![0]!.model, ...Object.values(input.sounds!)];
    for (const f of named) {
      const on = join(items, "models", f.url.split("/").pop()!);
      expect(existsSync(on), f.url).toBe(true);
      expect(hash(readFileSync(on))).toBe(f.sha256);
    }
  });

  it("is as long as such a thing is, and as large as its description says", () => {
    const measured = measureGlb(file)!;
    for (const i of [0, 1, 2]) expect(Math.abs(measured.size[i]! - SIZE[i])).toBeLessThan(0.002);
    expect(input.size).toEqual(SIZE);
    expect(input.sends![0]!.size).toEqual(TRACER_SIZE);
    expect(SIZE[2]).toBeGreaterThan(0.85);
    expect(SIZE[2]).toBeLessThan(0.9);
  });

  it("has each thing that moves as a part of its own, by name, and every corner facing one way or another", () => {
    expect(json.nodes.map((n) => n.name)).toEqual(PART_NAMES);
    for (const name of ["gun", "bolt", "handle", "trigger", "magazine", "follower", "rounds16", "rounds8", "rounds4", "rounds2", "rounds1", "flashlight", "flashlight-lit", "laser", "laser-lit", "flash", "casing"]) expect(PART_NAMES).toContain(name);
    for (const mesh of json.meshes)
      for (const p of mesh.primitives) {
        const n = numbers(p.attributes.NORMAL!);
        for (let i = 0; i < n.length; i += 3) expect(Math.abs(Math.hypot(n[i]!, n[i + 1]!, n[i + 2]!) - 1)).toBeLessThan(0.01);
        expect(Math.max(...numbers(p.indices))).toBe(json.accessors[p.attributes.POSITION!]!.count - 1);
      }
  });

  it("has its lamp on the left of the front and its laser on the right, each turned about the middle of its lens, dark until it is on", () => {
    const [lamp, laser] = ["flashlight", "laser"].map((name) => json.nodes.find((n) => n.name === name)!);
    const muzzle = json.nodes.find((n) => n.name === "flash")!.translation;
    expect(lamp!.translation[0]!).toBeLessThan(-0.03);
    expect(laser!.translation[0]!).toBeGreaterThan(0.03);
    for (const [name, one] of [["flashlight", lamp!], ["laser", laser!]] as const) {
      const lit = json.nodes.find((n) => n.name === `${name}-lit`)!;
      expect(lit.translation).toEqual(one.translation);
      expect(lit.scale![0]).toBeLessThan(0.01);
      expect(one.scale).toBeUndefined();
      // Behind the muzzle, and nothing of it far before its lens.
      expect(one.translation[2]!).toBeGreaterThan(muzzle[2]! + 0.15);
      const z = numbers(json.meshes[one.mesh]!.primitives[0]!.attributes.POSITION!).filter((_, i) => i % 3 === 2);
      expect(Math.min(...z)).toBeGreaterThan(-0.002);
      // No clip moves either: they go with the rifle.
      for (const clip of CLIP_NAMES) expect(ends(clip, name, "translation")).toBeNull();
    }
  });

  it("has a clip for a shot, for a reload as long as the reload, and for each number left, the first eight enough for an older kit", () => {
    expect(json.animations.map((a) => a.name)).toEqual(CLIP_NAMES);
    expect(CLIP_NAMES.length).toBeLessThanOrEqual(MODEL_CLIPS);
    expect(CLIP_NAMES.slice(0, 8)).toEqual(["fire", "reload", "pose30", "pose24", "pose18", "pose12", "pose6", "pose0"]);
    for (let n = 0; n <= SHOOTS.count; n++) expect(CLIP_NAMES, `pose${n}`).toContain(`pose${n}`);
    const reload = json.animations.find((a) => a.name === "reload")!;
    expect(Math.max(...reload.samplers.map((s) => Math.max(...numbers(s.input))))).toBeCloseTo(SHOOTS.reload, 5);
    // The bolt is home again before the next shot could come at the rifle's own rate.
    const fire = json.animations.find((a) => a.name === "fire")!;
    const bolt = fire.channels.find((c) => json.nodes[c.target.node]!.name === "bolt")!;
    expect(Math.max(...numbers(fire.samplers[bolt.sampler]!.input))).toBeLessThanOrEqual(EVERY);
  });

  it("shows as many rounds as are left, one under another with no gap, whatever the number", () => {
    const stacks = [16, 8, 4, 2, 1];
    // Where each stack lies in a full magazine, one above the next: the last isn't in it, and is made at its top.
    const made = [0, 16, 24, 28, 0];
    for (let left = 0; left <= SHOOTS.count; left++) {
      const at: number[] = [];
      stacks.forEach((n, k) => {
        const size = ends(`pose${left}`, `rounds${n}`, "scale")!;
        if (size[0]! < 0.5) return;
        const [x, , , w] = ends(`pose${left}`, `rounds${n}`, "rotation")!;
        const steps = Math.round((2 * Math.atan2(x!, w!) * 180) / Math.PI / 0.614);
        for (let i = 0; i < n; i++) at.push(made[k]! + steps + i);
      });
      expect(at.sort((a, b) => a - b), `${left} left`).toEqual(Array.from({ length: left }, (_, i) => i));
    }
  });

  it("is still again at the end of a shot and of a reload: every part back where it rests, and nothing left to see that shouldn't be", () => {
    for (const clip of ["fire", "reload"])
      for (const node of json.nodes) {
        if (node.name === "casing" && clip === "fire") {
          expect(ends(clip, "casing", "scale")![0]).toBeLessThan(0.01);
          continue;
        }
        const [place, turn, size] = ["translation", "rotation", "scale"].map((p) => ends(clip, node.name, p));
        if (place) place.forEach((x, i) => expect(x, `${clip} ${node.name}`).toBeCloseTo(node.translation[i]!, 5));
        if (turn) expect(Math.abs(turn[3]!), `${clip} ${node.name}`).toBeCloseTo(1, 5);
        if (size) expect(size[0], `${clip} ${node.name}`).toBeCloseTo(node.scale?.[0] ?? 1, 5);
      }
  });

  it("turns in the hand that holds it as it is reloaded: its main grip hardly moves", () => {
    const at = json.nodes.findIndex((n) => n.name === "gun");
    const clip = json.animations.find((c) => c.name === "reload")!;
    const said = (path: string) => { const s = clip.samplers[clip.channels.find((c) => c.target.node === at && c.target.path === path)!.sampler]!; return { times: numbers(s.input), out: numbers(s.output) }; };
    /** What a clip says at a time, straight between its keys (near enough for turns this small). */
    const when = ({ times, out }: { times: number[]; out: number[] }, t: number, n: number) => {
      const i = Math.max(1, times.findIndex((x) => x >= t));
      const k = (t - times[i - 1]!) / (times[i]! - times[i - 1]!);
      return Array.from({ length: n }, (_, j) => out[(i - 1) * n + j]! * (1 - k) + out[i * n + j]! * k);
    };
    // The description counts from the middle of the base, the file from its own middle: what lies between them, by the muzzle.
    const flash = json.nodes.find((n) => n.name === "flash")!.translation;
    const place0 = json.nodes[at]!.translation;
    const palm = HELD.grips[0].at.map((x: number, i: number) => x - HELD.muzzle[i] + flash[i]! + place0[i]!) as number[];
    const grip = palm.map((x, i) => x - place0[i]!);
    let most = 0;
    for (let t = 0.01; t < SHOOTS.reload; t += 0.02) {
      const [x, y, z, w] = when(said("rotation"), t, 4) as [number, number, number, number];
      const cross = (a: number[], b: number[]) => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
      const around = cross([x, y, z], grip).map((v) => v * 2);
      const again = cross([x, y, z], around);
      const place = when(said("translation"), t, 3);
      most = Math.max(most, Math.hypot(...grip.map((g, i) => g + w * around[i]! + again[i]! + place[i]! - palm[i]!)));
    }
    expect(most).toBeLessThan(0.012);
  });
});

describe("the rifle's description", () => {
  const read = parseItem({ ...buildItem({ ...input, now: 1 })!, pubkey: "0".repeat(64), id: "0".repeat(64), sig: "0".repeat(128) })!;

  it("is one core takes whole, with nothing wrong and nothing to warn of", () => {
    expect(itemProblems(input)).toEqual({ errors: [], warnings: [] });
    expect(read.title).toBe("Rifle");
    expect(read.sends[0]).toMatchObject({ name: "tracer", lands: "impact", strikes: "hit", tells: "tick", speed: SHOOTS.speed, spread: SHOOTS.spread, lift: SHOOTS.lift, stick: SHOOTS.stick, trail: SHOOTS.trail, bullet: SHOOTS.bullet });
    expect(read.effects).toEqual([{ of: "tracer", state: "health", take: 1 }]);
    expect(read.tints.map((t) => t.slot)).toEqual(["tracer"]);
  });

  it("says how it shoots from one place: thirty, a 2.2 s reload, 700 a minute at its own rate, within what anyone may send", () => {
    expect(SHOOTS).toMatchObject({ mode: "single", perMinute: 700, count: 30, reload: 2.2 });
    expect(read.rounds).toEqual([{ of: "tracer", count: SHOOTS.count, reload: SHOOTS.reload, every: EVERY, by: "hand", from: "shoulder", dropped: "kept" }]);
    expect(60 / EVERY).toBeCloseTo(SHOOTS.perMinute, -1);
    expect(SHOOTS.speed).toBeLessThanOrEqual(PLAY_LIMITS.speed);
    expect(SHOOTS.spread).toBeLessThanOrEqual(PLAY_LIMITS.spread);
  });

  it("asks for one shot for each press, and nothing else: run here as the locked box runs it", () => {
    const asked: string[] = [];
    const on: Record<string, () => void> = {};
    new Function("item", RIFLE_SCRIPT)({ on: (name: string, f: () => void) => (on[name] = f), send: (name: string) => asked.push(name) });
    expect(Object.keys(on)).toEqual(["use"]);
    expect(asked).toEqual([]);
    on.use!();
    on.use!();
    expect(asked).toEqual(["tracer", "tracer"]);
  });

  it("is held in two hands with its front away, its trigger, muzzle and sight on it, and each clip and sound it names is there", () => {
    const held = howHeld(read);
    expect(held.guessed).toBe(false);
    expect(held.grips.length).toBe(2);
    expect(held.grips.length).toBeLessThanOrEqual(ITEM_LIMITS.grips);
    expect(read.carry).toBe("aimed");
    // The other hand well ahead of the first; the muzzle at the very front; the sight above the barrel, over the middle.
    expect(held.grips[1]!.at[2]).toBeLessThan(held.grips[0]!.at[2] - 0.2);
    expect(read.muzzle![2]).toBeLessThan(-SIZE[2] / 2 + 0.01);
    expect(read.aim!.at[1]).toBeGreaterThan(read.muzzle![1]);
    expect(read.aim!.at[0]).toBe(read.muzzle![0]);
    expect(HELD.aim.zoom).toBeGreaterThanOrEqual(0.45);
    expect(CLIP_NAMES).toContain(read.clips.use);
    expect(CLIP_NAMES).toContain(read.clips.reload);
    for (const name of [...Object.values(read.plays), read.sends[0]!.lands!, read.sends[0]!.strikes!, read.sends[0]!.tells!]) expect(Object.keys(read.sounds)).toContain(name);
  });

  it("names no maker and no model of a real one, in its words or in its file", () => {
    const said = JSON.stringify([input.title, input.summary, input.does, input.tints]) + JSON.stringify(json).slice(0, 4000) + RIFLE_SCRIPT;
    expect(said).not.toMatch(/\bAR-?\d|\bM-?(4|16)\b|colt|\bAK\b|armalite|5\.56|\.223/i);
  });
});
