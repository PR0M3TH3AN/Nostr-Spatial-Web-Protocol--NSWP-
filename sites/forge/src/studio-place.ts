// Saving a model over the copies of it that already stand in the world. Every
// copy keeps its place, size, turn, timeline and physics.
import { removeFixture } from "./fx-tools.js";
import { type Site } from "./fx-data.js";
import { onTallMaps } from "./heights.js";
import { assetId, checkPlacement, checkVersions, readAssets, studioStamps, type Asset } from "./studio-assets.js";
import type { Model } from "./studio-model.js";
import type { Studio } from "./voxel/studio.js";

export function replaceModel(world: Studio, hash: string, model: Model): Studio {
  const list = world.models ?? [], old = list.find(a => a.hash === hash), now = assetId(model);
  if (!old) throw Error("That model isn't in this world any more.");
  if (now === hash) return world;
  checkPlacement(model);
  const twin = list.find(a => a.hash === now), shift = twin?.poses.length ?? 0;
  const poses = [...(twin?.poses ?? []), ...old.poses];
  const models = readAssets(list.flatMap((a): Asset[] =>
    a === twin ? [] : a === old ? [{ hash: now, model, poses }] : [a]), 320000, false, onTallMaps);
  checkVersions(list.map(a => a.hash), models);
  const next: Studio = { ...world, models };

  // Paint on a part that kept its stamp stays. A changed stamp is laid again.
  const kept = new Set(model.parts.filter(p => JSON.stringify(p.stamp) === JSON.stringify(old.model.parts.find(q => q.id === p.id)?.stamp)).map(p => p.id));
  const effects = structuredClone(world.effects ?? []);
  for (let i = effects.length - 1; i >= 0; i--) {
    const { studioFace: face, studioBody: body } = effects[i];
    if (face?.hash === hash && !kept.has(face.part)) removeFixture(effects, i);
    else for (const ref of [face, body]) if (ref?.hash === hash) { ref.hash = now; ref.copy += shift; }
  }
  const fresh: Site[] = [];
  if (model.parts.some(p => p.stamp && !kept.has(p.id))) for (let k = shift; k < poses.length; k++)
    fresh.push(...studioStamps([{ hash: now, model, poses: poses.slice(0, k + 1) }], model).filter(s => !kept.has(s.studioFace!.part)));
  if (effects.length + fresh.length) next.effects = [...effects, ...fresh];
  else delete next.effects;
  return next;
}
