// What joins a world while somebody walks in it is made ready first, a little in each picture. Three does all of it in the one picture that
// shows a thing for the first time: its pictures go over whole and its programs are made while that picture waits.
import * as T from "three";
import { frame, type Drawn } from "./surface-prepare.js";

/** As much as goes over in one picture, bytes. */
const most = 512 * 1024;
type Level = { data: Uint8Array | Uint8ClampedArray; width: number; height: number };

/** Its levels, where it brings them all itself and they are plain RGBA: then it can go over in parts. */
function levels(map: T.Texture): Level[] | undefined {
  const image = map.image as Partial<Level> | null;
  if (!(map as T.DataTexture).isDataTexture || map.generateMipmaps || map.format !== T.RGBAFormat || map.type !== T.UnsignedByteType || !image?.data) return;
  const parts: unknown[] = map.mipmaps?.length ? map.mipmaps : [image];
  const rgba = (entry: unknown): entry is Level => {
    const level = entry as Partial<Level> | null;
    return !!level && (level.data instanceof Uint8Array || level.data instanceof Uint8ClampedArray)
      && !!level.width && !!level.height && level.data.byteLength === 4 * level.width * level.height;
  };
  return parts.every(rgba) ? parts : undefined;
}
function picturesOf(things: readonly T.Mesh[]) {
  const all = new Set<T.Texture>();
  for (const { material } of things) for (const m of [material].flat()) for (const v of Object.values(m)) {
    const t = v as T.Texture | null;
    if (t?.isTexture && !t.isRenderTargetTexture && t.version > 0) all.add(t);
  }
  return all;
}

/**
 * These are not in the world yet. Once this is over they can be: the picture that shows them has nothing left to make. `wanted` is asked after
 * every wait, and a no ends it.
 */
export async function comeIn({ renderer, scene, camera }: Drawn, things: readonly T.Mesh[], wanted: () => boolean) {
  // Out of sight in the world meanwhile: what it does to the materials of all that arrives (loose-things.ts) makes other programs of them.
  const aside = new T.Group();
  aside.visible = false;
  aside.add(...things);
  scene.add(aside);
  try { await make(renderer, scene, camera, things, wanted); } finally { aside.removeFromParent(); }
}
async function make(renderer: T.WebGLRenderer, scene: T.Scene, camera: T.Camera, things: readonly T.Mesh[], wanted: () => boolean) {
  let sent = 0;
  const room = async (bytes: number) => {
    if (sent && sent + bytes > most) { await frame(renderer); sent = 0; }
    sent += bytes;
    return wanted();
  };
  for (const map of picturesOf(things)) {
    const parts = levels(map);
    if (!parts) {
      if (!await room(most)) return;
      renderer.initTexture(map);
      continue;
    }
    // Room for it on the chip, and nothing in it yet.
    map.source.dataReady = false;
    try { renderer.initTexture(map); } finally { map.source.dataReady = true; }
    const band = new T.Box2(), at = new T.Vector2();
    for (const [n, { data, width, height }] of parts.entries()) {
      const from = new T.DataTexture(data, width, height), rows = Math.max(1, Math.floor(most / (4 * width)));
      for (let y = 0; y < height; y += rows) {
        const end = Math.min(height, y + rows);
        if (!await room(4 * width * (end - y))) return;
        band.min.set(0, y); band.max.set(width, end);
        renderer.copyTextureToTexture(from, map, band, at.set(0, y), 0, n);
      }
    }
  }
  for (const thing of things) {
    // One in a picture. The browser makes it on its own threads, and three has its first look at it when it is done.
    await frame(renderer);
    if (!wanted()) return;
    await renderer.compileAsync(thing, camera, scene);
    await frame(renderer);
    if (!wanted()) return;
    for (const m of [thing.material].flat()) (renderer.properties.get(m) as { currentProgram?: { getUniforms(): unknown } }).currentProgram?.getUniforms();
  }
}
