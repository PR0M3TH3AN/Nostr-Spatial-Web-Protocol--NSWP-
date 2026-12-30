import { walkSide } from "./far-layout.js";
import { Matrix4 } from "three";
import { ChrActor } from "./character-course.js";
import { chrExample } from "./character-examples.js";
import { chrCardStep } from "./character-cards.js";
import { ChrBatch } from "./character-draw.js";
import { figure } from "./figure-index.js";
import { fieldPartyAssets } from "./vehicle-tour-assets.js";
import { farSheet, type FarMesh } from "./far-raster.js";
import { farIds, farSamples, type FarBody, type FarBook, type FarVan } from "./far-sheet.js";

// Apply the very palette that the skin shader reads. Keep all light out of
// the sheet, including the sun on the upper side of a surface.
export function* farDeform(body: FarBody, palette: Float32Array, tier = 0) {
  const level = body.figure.levels[tier];
  const position = new Float32Array(level.position.length);
  const normal = new Float32Array(position.length);
  const glow = new Uint8Array(position.length / 3);
  for (let i = 0; i < glow.length; i++) {
    if (i % 128 === 0) yield;
    const k = 3 * i;
    glow[i] = (body.figure.materials[level.surface[i]].emissive ?? 0) > 0 ? 1 : 0;
    for (let j = i * 4; j < i * 4 + 4; j++) {
      const weight = level.weight[j] / 255;
      if (!weight) continue;
      for (let a = 0; a < 3; a++) {
        const r = 16 * level.joint[j] + a;
        const x = palette[r],
          y = palette[r + 4],
          z = palette[r + 8];
        position[k + a] +=
          weight * (x * level.position[k] + y * level.position[k + 1] + z * level.position[k + 2] + palette[r + 12]);
        normal[k + a] += weight * (x * level.normal[k] + y * level.normal[k + 1] + z * level.normal[k + 2]);
      }
    }
  }
  return { position, normal, color: level.color, glow, index: level.index };
}

export function farActor(slot: number) {
  const id = farIds[slot];
  const skin = figure(id);
  if (!skin) throw Error("No cast figure for " + id);
  const name = id === "wolf" ? "dog" : id === "mara" || id === "tobin" ? "villager" : id;
  return new ChrActor(chrExample(name, skin));
}

export function* farWalk(slot: number, actor: ChrActor, batch: ChrBatch, book: FarBook | Uint8Array) {
  const unit = book instanceof Uint8Array ? walkSide : 64;
  const skin = actor.figureData!,
    rig = actor.pose.rig,
    wide = rig.legs.length > 2;
  const binding = batch.bindings[0];
  binding.card = true;
  binding.frame = new Matrix4();
  const body: FarBody = {
    slot,
    figure: skin,
    rig,
    walk: book instanceof Uint8Array ? new Float32Array(8 * skin.joints.length * 16) : undefined,
    poses: new Float32Array(farSamples * rig.bones.length * 16),
    speed: actor.speed,
    stride: 0,
    span: 0,
    tall: 0,
    bottom: 0,
    width: wide ? unit * 2 : unit,
    height: wide ? unit : unit * 2,
  };
  const frames: FarMesh[] = [];
  let radius = 0,
    top = 0,
    low = 0;
  try {
    // Settle the walker for four cycles. A full stride is the distance
    // between equal phases, irrespective of an instance's playback rate.
    for (let i = 0; i < 4 * farSamples; i++) {
      chrCardStep(actor, farSamples, 3);
      yield;
    }
    const start = actor.root.z;
    for (let step = 0; step < farSamples; step++) {
      binding.solve();
      const offset = step * rig.bones.length * 16;
      for (let i = 0; i < binding.matrices.length; i++) {
        binding.matrices[i].toArray(body.poses, offset + 16 * i);
        body.poses[offset + 16 * i + 14] -= actor.root.z;
      }
      if (step % (farSamples / 8) === 0) {
        batch.begin();
        binding.frame.makeTranslation(0, 0, -actor.root.z);
        batch.draw(0, 0);
        const palette = batch.skins[0].data;
        const width = 16 * skin.joints.length;
        body.walk?.set(palette.subarray(0,width),frames.length * width);
        const mesh = yield* farDeform(body, palette);
        frames.push(mesh);
        const p = mesh.position;
        for (let k = 0; k < p.length; k += 3) {
          if (k % 1536 === 0) yield;
          radius = Math.max(radius, Math.sqrt(p[k] ** 2 + p[k + 2] ** 2));
          top = Math.max(top, p[k + 1]);
          low = Math.min(low, p[k + 1]);
        }
      }
      chrCardStep(actor, farSamples, 3);
      yield;
    }
    body.stride = actor.root.z - start;
  } finally {
    batch.dispose();
  }
  // Fit all sides and the whole stride with one fixed floor and pivot.
  body.span = 2.12 * radius;
  body.tall = 1.08 * (top - low);
  body.bottom = low - body.tall * 0.037;
  yield* farSheet(frames, body, book);
  return body;
}

// The same checked local survey-van pack as the tour. Use its textured
// triangle mesh, bypassing the old, already-lit views in the second map.
export function* farVan(buffer: ArrayBuffer, book: FarBook) {
  const spec = fieldPartyAssets.far;
  if (buffer.byteLength !== spec.bytes) throw Error("Unexpected survey van size");
  const [[n, faces]] = spec.counts;
  let at = 0;
  const take = (bytes: number) => {
    const offset = at;
    at += (bytes + 3) & ~3;
    return offset;
  };
  const position = new Float32Array(buffer, take(12 * n), 3 * n);
  const normals = new Int8Array(buffer, take(3 * n), 3 * n);
  const coords = new Uint16Array(buffer, take(4 * n), 2 * n);
  const normal = new Float32Array(normals.length);
  const uv = new Float32Array(coords.length);
  for (let i = 0; i < normals.length; i++) {
    if (i % 512 === 0) yield;
    normal[i] = normals[i] / 127;
    if (i < coords.length) uv[i] = coords[i] / 65535;
  }
  const index = new Uint16Array(buffer, take(faces * 6), faces * 3);
  const pixels = new Uint8Array(buffer, at, 256 * 256 * 4);
  const van: FarVan = {
    slot: 9,
    position,
    normal,
    uv,
    index,
    pixels,
    width: 192,
    height: 96,
    span: 5.8,
    tall: 2.9,
    bottom: -0.1,
    stride: 0,
    speed: 0,
  };
  yield* farSheet([van], van, book);
  return van;
}

export type FarTiming = { name: string; setup: number; work: number; longest: number; slices: number; wall: number };
export async function farSliced<T>(job: Generator<void, T>, pause: () => Promise<void>, timing: FarTiming) {
  const start = performance.now();
  for (;;) {
    const before = performance.now();
    let result: IteratorResult<void, T>;
    do result = job.next();
    // Leave headroom within 2 ms for the next group and the JS runtime.
    while (!result.done && performance.now() - before < 0.35);
    const elapsed = performance.now() - before;
    timing.slices++;
    timing.work += elapsed;
    timing.longest = Math.max(timing.longest, elapsed);
    if (result.done) {
      timing.wall = performance.now() - start;
      return result.value;
    }
    await pause();
  }
}

export async function farTake(slot: number, book: FarBook, pause: () => Promise<void>) {
  const before = performance.now(),
    actor = farActor(slot),
    batch = new ChrBatch([actor],null);
  const timing = { name: farIds[slot], setup: performance.now() - before, work: 0, longest: 0, slices: 0, wall: 0 };
  await pause();
  const body = await farSliced(farWalk(slot, actor, batch, book), pause, timing);
  return { body, timing };
}
