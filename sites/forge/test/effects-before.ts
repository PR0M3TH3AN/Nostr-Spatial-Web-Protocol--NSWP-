import * as T from "three";
import { createHash } from "node:crypto";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { Workshop } from "../src/fx.js";
import { Stickers } from "../src/decals.js";
import { bursts, preset, pumpKit, site, type Effects, type Site } from "../src/fx-data.js";
import { original } from "../src/catalog.js";
import { layout, studio } from "../src/voxel/studio.js";
import type { WorldKit } from "../../shared/world.js";

/**
 * Worlds of before the particle editor, played for a few seconds. `effects-before.json` holds what the Forge of 27 December
 * 2026 (9eaec9d5e) put on the graphics card for them: every place, colour and size, to the last bit, and its firelight.
 */
export const worlds: Record<string, { effects: Site[]; kit?: Effects }> = {
  ...Object.fromEntries(bursts.map(burst => [burst, { effects: [{ ...site("Emitter"), burst }] }])),
  ...Object.fromEntries((["Fire", "Sparks", "Steam"] as const).map(burst => [burst + " once",
    { effects: [{ ...site("Emitter"), burst, mode: "Burst" as const }] }])),
  "painted fire": { effects: [{ ...site("Paint"), follow: 0, w: 1600, path: [[1200, 0, 300], [2100, 0, 900]] }] },
  "painted steam": { effects: [{ ...site("Paint"), burst: "Steam", path: [[1200, 0, 300]] }] },
  "Pump House fire": { effects: [site("Emitter"), { ...site("Emitter"), burst: "Steam", x: 900 }], kit: { recipes: pumpKit.recipes } },
  "a fire someone changed": { effects: [{ ...site("Emitter"), x: 300 }, { ...site("Emitter"), x: -900 }], kit: { shade: { indoor: 90, trees: 60, fire: 140 }, recipes: {
    Fire: { ...preset("Fire"), shape: "Disc", rate: 90, gravity: 2, tint: 0x3366ff },
    Embers: { ...preset("Embers"), rate: 40, start: 90, wind: 90 }, Smoke: { ...preset("Smoke"), life: 4000, opacity: 60 },
  } } },
  "a box of dust": { effects: [{ ...site("Emitter"), burst: "Dust" }], kit: { recipes: { Dust: { ...preset("Dust"), shape: "Box", drag: 80 } } } },
};

export function play({ effects, kit }: (typeof worlds)[string], seconds = 3) {
  const group = new T.Group(), b = new Blockout(new T.Scene(), group, groundMaterial());
  const fx = new Workshop(group, b, new Stickers(group), { context: { state: "suspended" } } as unknown as WorldKit["audio"]);
  b.apply(layout({ ...studio(), effects: structuredClone(effects), ...(kit ? { paint: { ...original, effects: structuredClone(kit) } } : {}) }));
  fx.apply(true);
  const camera = new T.PerspectiveCamera(60, 1.5, .05, 100);
  camera.position.set(.4, 1.6, 4);
  camera.lookAt(0, .5, 0);
  camera.updateMatrixWorld();
  const hash = createHash("sha256");
  const glow = () => { let l: T.PointLight | undefined; fx.root.traverse(o => { if (o instanceof T.PointLight) l = o; }); return l; };
  let most = 0;
  const frames = Math.round(seconds * 72);
  for (let i = 0; i < frames; i++) {
    fx.tick(1 / 72, null, camera.position, false, false, () => false, undefined, camera);
    const g = fx.batch.mesh.geometry, n = fx.batch.count;
    most = Math.max(most, n);
    for (const key of ["centerFX", "pigment", "diameter"]) {
      const a = g.getAttribute(key), part = (a.array as Float32Array).slice(0, n * a.itemSize);
      hash.update(new Uint8Array(part.buffer));
    }
    const l = glow();
    if (l) hash.update([l.intensity, l.distance, ...l.position.toArray(), l.color.getHex()].map(v => v.toFixed(9)).join());
  }
  return { most, hash: hash.digest("hex") };
}
