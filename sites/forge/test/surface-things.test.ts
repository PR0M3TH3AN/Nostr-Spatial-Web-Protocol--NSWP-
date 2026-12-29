import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as T from "three";
import { Parts } from "../src/studio-mesh.js";
import { buildingLayer } from "../src/studio-finishes.js";
import { edgeRows, isFineThing, metals, woods } from "../src/surface-things.js";
import { FineWalls } from "../src/surface-detail.js";
import { LightPrograms } from "../src/light-programs.js";
import { bed, chair, desk, locker, stove, table } from "../src/furniture-models.js";
import { bakeRows, maskWeight, sampler } from "../src/material-bake.js";
import { furnitureTitle } from "../src/furniture-labels.js";
import { assetId, readAssets } from "../src/studio-assets.js";
import { chooseThings, openThings, refuseThings, thingsOpen } from "../src/things-choice.js";
import { closeRows } from "../src/close-room-stop.js";

beforeEach(() => { vi.stubGlobal("document", { baseURI: "https://example.invalid/" }); });
afterEach(() => { vi.unstubAllGlobals(); });
/** What a thing's program is asked to carry, as the page asks for it. */
function asking() {
  const fine = new FineWalls(), ask = { on: false }, programs = new LightPrograms(() => ({ rooms: false, probes: false, ...(ask.on && { paint: true, metal: true, wood: true, cloth: true }) }));
  const dress = (m: T.MeshStandardMaterial) => { const part = fine.studio(m); if (part) programs.own(m, part); return part; };
  return { fine, dress, show(on: boolean) { ask.on = on; programs.now(); } };
}

const byFinish = (parts: { meshes: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>[] }, name: string) => parts.meshes.filter((m) => m.material.name === name);
const pixels = (t: T.Texture | null) => (t as T.DataTexture).image.data as Uint8Array;
function program(m: T.Material) {
  const shader = { ...T.ShaderLib.standard, uniforms: {}, defines: m.defines } as unknown as T.WebGLProgramParametersWithUniforms;
  m.onBeforeCompile(shader, {} as T.WebGLRenderer);
  return { key: m.customProgramCacheKey() + JSON.stringify(m.defines), v: shader.vertexShader, f: shader.fragmentShader, u: shader.uniforms };
}

it("leaves a thing the very program it had while it isn't asked for, also after it was", () => {
  const { dress, show } = asking(), all = [locker(), bed()].map((model) => { const parts = new Parts(true); parts.draw(model); return parts.meshes; }).flat();
  for (const m of new Set(all.map((x) => x.material as T.MeshStandardMaterial))) {
    const { key, v, f } = program(m), same = () => { const now = program(m); expect([now.key, now.v, now.f], m.name).toEqual([key, v, f]); };
    dress(m); same();
    show(true);
    expect(program(m).key !== key, m.name).toBe(isFineThing(m.name));
    show(false); same();
  }
});

it("keeps the paint's tile, and says beside it where the recipe has its edges", () => {
  const layer = buildingLayer("Painted steel")!, n = 64, raw = new Uint8Array(n * n * 8);
  for (let y = 0; y < n; y += 2) bakeRows(layer, raw, y, 2, n);
  const after = [raw.subarray(0, n * n * 4), raw.subarray(n * n * 4)], before = after.map((x) => x.slice());
  for (let y = 0; y < n; y += 2) edgeRows(layer, after[0]!, after[1]!, y, 2);
  const parts = new Parts(true);
  parts.draw(locker());
  const drawn = byFinish(parts, "Painted steel")[0]!.material;
  [drawn.map, drawn.roughnessMap].forEach((t, i) => { const had = pixels(t); expect(after[i]!.every((v, k) => k % 4 !== 3 || v === had[k])).toBe(true); });
  const masks = layer.layers!.filter((l) => l.mask).map((l) => l.mask!);
  expect(masks).toHaveLength(2);
  after.forEach((data, which) => {
    const read = sampler(masks[which]![0]);
    let inside = 0, sharp = 0, soft = 0;
    for (let i = 0; i < n * n; i++) {
      for (let c = 0; c < 3; c++) if (data[4 * i + c] !== before[which]![4 * i + c]) throw Error("The tile's own picture has changed.");
      const x = (i % n + .5) / n, y = (Math.floor(i / n) + .5) / n, weight = maskWeight(masks[which]!, read(x, y)), says = data[4 * i + 3]!;
      // Half of the layer is there: that is the edge, on both sides of 128 and nowhere else.
      if (Math.abs(weight - .5) > .02) expect(says > 127.5).toBe(weight > .5);
      inside += +(says > 127.5); sharp += +(weight > .5); soft += weight;
    }
    expect(inside).toBeGreaterThan(n * n * .02);
    // A sharp edge there covers as much as the soft one, or the locker would change its colour as one comes nearer.
    expect(Math.abs(sharp - soft) / (n * n)).toBeLessThan(.02);
  });
});

it("lays the grain on every part in metres, bevels marked, also on its simpler shapes", () => {
  for (const model of [locker(), desk(), stove(), table(), chair(), bed()]) {
    const parts = new Parts(true);
    parts.draw(model);
    for (const detail of [2, 1, 0] as const) for (const mesh of parts.compact(detail).children as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>[]) {
      const g = mesh.geometry, uv = g.attributes.fineUV;
      expect(!!uv, mesh.material.name).toBe(isFineThing(mesh.material.name));
      if (!uv) continue;
      const p = g.attributes.position!, ix = g.index!, at = (a: T.BufferAttribute | T.InterleavedBufferAttribute, i: number) => new T.Vector3().fromBufferAttribute(a as T.BufferAttribute, i);
      for (let i = 0; i < ix.count; i += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => ix.getX(i + k)) as [number, number, number];
        const real = at(p, b).sub(at(p, a)).cross(at(p, c).sub(at(p, a))).length();
        if (real < 1e-7) continue;
        const flat = (k: number) => at(uv, k).setZ(0), drawn = flat(b).sub(flat(a)).cross(flat(c).sub(flat(a))).length();
        const share = drawn / real;
        // Seen along one axis a slope is drawn shorter, a round side a little more.
        expect(share).toBeGreaterThan(.55);
        expect(share).toBeLessThan(1.05);
      }
    }
    const boxes = byFinish(parts, "Painted steel"), marked = boxes.flatMap((m) => Array.from({ length: m.geometry.attributes.fineUV!.count }, (_, i) => m.geometry.attributes.fineUV!.getZ(i)));
    if (boxes.length) expect(new Set(marked)).toEqual(new Set([0, 1]));
    // From very far it has colours only.
    const { fineUV, fineRim } = parts.miniature().geometry.attributes;
    expect([fineUV, fineRim]).toEqual([undefined, undefined]);
  }
});

it("gives each metal its program with the sheets, no picture of its own, and takes it away again", () => {
  const { fine, dress, show } = asking(), parts = new Parts(true);
  parts.draw(locker());
  const pictures = (f: string) => [...f.matchAll(/uniform (?:highp |mediump )?sampler\w+ ([^;]+);/g)].flatMap((m) => m[1]!.split(","));
  const seen = new Map<string, string>();
  for (const name of ["Painted steel", "Rust", "Steel", "Iron"]) {
    const m = byFinish(parts, name)[0]!.material, plain = program(m);
    expect(dress(m), name).toBe(name === "Painted steel" ? "paint" : "metal");
    // Its nearer and farther shapes share the one material.
    expect(fine.studio(m)).toBeUndefined();
    show(true);
    const { f, v, key, u } = program(m);
    expect(pictures(f).filter((p) => !pictures(plain.f).includes(p)), name).toEqual(["fineSheet"]);
    expect(u.fineSheet).toBe(fine.uniforms.fineSheet);
    // Out of reach nothing of it runs: every read stands behind the distance.
    const gate = f.indexOf("if(thingNear>0.){");
    expect(gate).toBeGreaterThan(0);
    const main = f.indexOf("void main() {");
    expect(gate).toBeGreaterThan(main);
    expect(f.slice(main).search(/thingSheet\(|textureLod\(roughnessMap/) + main).toBeGreaterThan(gate);
    expect(f).toContain("if(thingGlow>0.)");
    expect(v).toContain("stockUV=fineUV;");
    expect(f).not.toMatch(/undefined|NaN/);
    seen.set(name, key);
    show(false);
  }
  // One program for all bare metal: what tells them apart are numbers.
  expect(seen.get("Rust")).toBe(seen.get("Steel"));
  expect(seen.get("Iron")).toBe(seen.get("Steel"));
  expect(seen.get("Painted steel")).not.toBe(seen.get("Steel"));
  expect(fine.studio(new T.MeshStandardMaterial({ name: "Porcelain" }))).toBeUndefined();
});

it("has a short kind for a headset: one read of its own tile, one of the sheets, no mirror and no picture more than without it", () => {
  const { fine, dress, show } = asking(), parts = new Parts(true);
  parts.draw(locker());
  // The full kind, for a computer, is told apart by nothing but this.
  expect(fine.thingsLean).toBe(false);
  for (const name of ["Painted steel", "Rust", "Steel", "Iron"]) {
    const m = byFinish(parts, name)[0]!.material, plain = program(m), pictures = (f: string) => [...f.matchAll(/uniform (?:highp |mediump )?sampler\w+ ([^;]+);/g)].map((x) => x[1]!);
    dress(m); show(true);
    const full = program(m).f;
    fine.thingsLean = true;
    const { f, v } = program(m), main = f.slice(f.indexOf("void main() {"));
    expect(v).toContain("stockUV=fineUV;");
    expect(pictures(f).filter((p) => !pictures(plain.f).includes(p)), name).toEqual(["fineSheet"]);
    // Relief and metal come from the read that three.js makes for the roughness.
    expect(main).not.toMatch(/#include <(metalnessmap_fragment|normal_fragment_maps)>|dHdxy_fwd|texture2D|textureLod|thingRoom/);
    expect(main).toContain("#include <roughnessmap_fragment>");
    // Two are written for paint, for its edges and for the rest, and one of them runs. Nothing of it out of reach.
    const paint = name === "Painted steel", reads = main.match(/thingSheet\(/g)!;
    expect(reads).toHaveLength(paint ? 2 : 1);
    if (paint) expect(main).toMatch(/grit=worn\?thingSheet\([^;]*:thingSheet\(/);
    expect(main.indexOf("thingSheet(")).toBeGreaterThan(main.indexOf("if(thingNear>0.){"));
    expect(f).not.toMatch(/undefined|NaN/);
    fine.thingsLean = false;
    expect(program(m).f).toBe(full);
    show(false);
    fine.thingsLean = true;
    expect(program(m).f, name).toBe(plain.f);
    fine.thingsLean = false;
  }
});

it("runs the grain along a board, also where it leans, and knows its cut ends and how far its edges are", () => {
  const parts = new Parts(true);
  parts.draw(chair());
  const read = (g: T.BufferGeometry, name: string, i: number) => new T.Vector4().fromBufferAttribute(g.attributes[name] as T.BufferAttribute, i);
  for (const [name, length] of [["Front leg", 412], ["Stile", 502], ["Crest rail", 340]] as const) {
    const g = parts.meshes.find((m) => m.name.startsWith(name))!.geometry, faces = Array.from({ length: g.attributes.position!.count }, (_, i) => [read(g, "fineUV", i), read(g, "fineRim", i)] as const);
    const sides = faces.filter(([uv]) => uv.z === 0), ends = faces.filter(([uv]) => uv.z === -1), along = sides.map(([uv]) => uv.x), rims = (r: T.Vector4) => r.toArray().sort((a, b) => a - b);
    expect([sides.length, ends.length], name).toEqual([16, 8]);
    // Its own length, less what its bevels take: leaning it is a little longer, and never shorter.
    const long = (Math.max(...along) - Math.min(...along)) * 1000;
    expect(long).toBeGreaterThan(length - 12);
    expect(long).toBeLessThan(length * 1.02);
    // A corner lies on two edges, and as far from the other two as the face is wide and long.
    for (const [, rim] of sides) { const [a, b, across, away] = rims(rim); expect(a! + b!).toBeLessThan(1e-6); expect(across!).toBeGreaterThan(.02); expect(away! * 1000).toBeGreaterThan(length * .95); }
    for (const [, rim] of ends) expect(rims(rim)[3]!).toBeLessThan(.12);
  }
  // Something turned has none that are known: nothing there is worn as an edge.
  const peg = new Parts(true); peg.draw(table());
  const round = peg.meshes.find((m) => m.name.startsWith("Oak peg"))!.geometry.attributes.fineRim!;
  expect(Array.from(round.array).every((v) => v === 1)).toBe(true);
});

it("gives wood and cloth a program each, with the sheets there are, and a short one for a headset", () => {
  const { fine, dress, show } = asking(), parts = new Parts(true), pictures = (f: string) => [...f.matchAll(/uniform (?:highp |mediump )?sampler\w+ ([^;]+);/g)].map((x) => x[1]!), keys: string[] = [];
  parts.draw(bed());
  for (const name of ["Oak", "Walnut", "Cloth"]) {
    const m = byFinish(parts, name)[0]!.material, plain = program(m), wood = name !== "Cloth";
    expect(dress(m), name).toBe(wood ? "wood" : "cloth");
    show(true);
    keys.push(program(m).key);
    for (const lean of [false, true]) {
      fine.thingsLean = lean;
      const { f, v } = program(m), main = f.slice(f.indexOf("void main() {"));
      expect(pictures(f).filter((p) => !pictures(plain.f).includes(p)), name).toEqual(["fineSheet"]);
      expect(v.includes("thingRim=fineRim;")).toBe(wood);
      expect(main.indexOf("thingSheet(")).toBeGreaterThan(main.indexOf("if(thingNear>0.){"));
      expect(f).not.toMatch(/undefined|NaN/);
      // No varnish on cloth, and no room in the short kind.
      expect(f.includes("thingRoom(")).toBe(wood && !lean);
      if (lean) expect(main.match(/thingSheet\(/g)).toHaveLength(1);
    }
    fine.thingsLean = false;
    show(false);
    expect(program(m).f).toBe(plain.f);
  }
  // What tells the woods apart are numbers: walnut is finer and calmer.
  expect(keys[0]).toBe(keys[1]);
  expect(keys[2]).not.toBe(keys[0]);
  const { Oak: oak, Walnut: walnut } = woods;
  expect(walnut!.span[1]).toBeLessThan(oak!.span[1]);
  expect(walnut!.tone).toBeLessThan(oak!.tone);
});

it("rust is matte and paint and metal are not", () => {
  expect(metals.Rust!.metal).toBe(0);
  expect(metals.Rust!.rough - metals.Rust!.swing).toBeGreaterThan(.9);
  for (const name of ["Steel", "Iron", "Old brass"]) {
    expect(metals[name]!.metal).toBeGreaterThan(.3);
    expect(metals[name]!.rough).toBeLessThan(.6);
  }
});

it("opens with it on a computer and without it in a headset, and keeps what somebody chose there", () => {
  const kept = new Map<string, string>(), quest = "Mozilla/5.0 (X11; Linux x86_64; Quest 3S) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/41.0 Chrome/146.0.0.0 VR Safari/537.36";
  vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
  const visit = (userAgent: string) => { vi.stubGlobal("navigator", { userAgent }); const fine = new FineWalls(); openThings(fine); return fine; };
  const says = (fine: FineWalls) => [fine.things, fine.thingsHeld];
  expect([thingsOpen("Mozilla/5.0 (X11; Linux x86_64) Chrome/146.0.0.0 Safari/537.36"), thingsOpen(quest)]).toEqual([true, false]);
  expect([says(visit("Chrome/146")), says(visit(quest))]).toEqual([[true, false], [false, false]]);
  // Each device has its own kind, whatever is chosen.
  expect([visit("Chrome/146").thingsLean, visit(quest).thingsLean]).toEqual([false, true]);
  chooseThings(visit(quest), true);
  // Chosen there, it stays when the headset gives other things up.
  expect(says(visit(quest))).toEqual([true, true]);
  // A chip that can't isn't asked anew on the next visit.
  refuseThings(visit(quest));
  expect(says(visit(quest))).toEqual([false, false]);
  chooseThings(visit("Chrome/146"), false);
  expect(says(visit("Chrome/146"))).toEqual([false, false]);
  // Nothing may be kept here: it holds for the page.
  vi.stubGlobal("localStorage", undefined);
  const fine = visit(quest); chooseThings(fine, true);
  expect(says(fine)).toEqual([true, true]);
});

it("asks for it only once the sheets are there", () => {
  const fine = new FineWalls();
  fine.things = true;
  expect(fine.thingsAsked).toBe(false);
  fine.uniforms.fineSheet.value = {} as T.DataArrayTexture;
  expect(fine.thingsAsked).toBe(true);
  fine.things = false;
  expect(fine.thingsAsked).toBe(false);
});

it("has a row beside the walls' rows that says On only of what is drawn, and stands there also while theirs are off", () => {
  type Row = { id: string; label: string | (() => string); hidden?: () => boolean; act(): void };
  const rows: Row[] = [], add = vi.fn((...all: Row[]) => void rows.push(...all)), fine = new FineWalls(), programs = { declined: new Set(), shown: { paint: false } };
  const kit = { controls: { add, say: vi.fn(), theme: { motion: true } }, note() {} };
  const forge = { group: { userData: {} }, frameBudget: {}, blockout: { coatings: { fine, shade: { programs, rooms: { place: { ready: true } } } } } };
  const stop = closeRows(kit as never, forge as never, () => undefined), row = rows.find((r) => r.id === "fg-things")!, says = () => (row.label as () => string)();
  expect(stop.on).toBe(false);
  expect([row.hidden!(), says()]).toEqual([false, "Fine detail on things · Off"]);
  stop.heard!();
  row.act();
  expect([fine.things, says()]).toEqual([true, "Fine detail on things · Coming"]);
  const told = add.mock.calls.length;
  stop.heard!(); programs.shown.paint = true; stop.heard!(); stop.heard!();
  // An open menu hears of each change once.
  expect(add.mock.calls.length).toBe(told + 2);
  expect(says()).toBe("Fine detail on things · On");
  row.act();
  expect([fine.things, says()]).toEqual([false, "Fine detail on things · Off"]);
});

it("binds the desk's logbook in cloth, and a saved world keeps the desk it has", () => {
  const now = desk(), log = now.parts.filter((p) => p.name === "Log cover");
  expect(log.map((p) => p.finish)).toEqual(["Cloth", "Cloth"]);
  const before = structuredClone(now);
  for (const p of before.parts) if (p.name === "Log cover") p.finish = "Iron";
  expect(assetId(before)).toBe("5f32aa301f922b81c9441dd5c2a3b2766df1023c97b6acf3ab7049c54f8a6297");
  const [kept] = readAssets([{ hash: "5f32aa301f922b81c9441dd5c2a3b2766df1023c97b6acf3ab7049c54f8a6297", model: before, poses: [{ x: 0, y: 0, z: 0, yaw: 0, scale: 100 }] }]);
  expect(kept!.model).toEqual(before);
  // Both are ours, by name.
  expect([furnitureTitle(kept!.hash), furnitureTitle(assetId(now))]).toEqual(["Steel desk", "Steel desk"]);
});
