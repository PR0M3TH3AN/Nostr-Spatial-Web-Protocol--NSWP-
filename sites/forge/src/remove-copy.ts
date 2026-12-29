import type { Site } from "./fx-data.js";
import type { Studio } from "./voxel/studio.js";

// Remove attached paint in the same undo step. Rebase every reference
// once, including cables that straddle deleted strokes.
export function removeFixture(list: Site[], index: number) {
  const ids = [0];
  let count = 0;
  for (const [i, s] of list.entries()) ids.push(i === index || s.support === index + 1 ? 0 : ++count);
  const keep = list.filter((_, i) => ids[i + 1]);
  for (const s of keep) {
    if (s.support) s.support = ids[s.support];
    for (const k of ["pinA", "pinB"] as const) if (s[k]) s[k] = ids[s[k]] ?? 0;
  }
  list.splice(0, list.length, ...keep);
}

/** Takes one copy out, with the paint and the physics on it. The later copies move up one place, and so does what is on them. */
export function removeCopy(world: Studio, hash: string, copy: number) {
  const next = { ...world };
  next.models = world.models!
    .map(v => v.hash === hash ? { ...v, poses: v.poses.filter((_, i) => i !== copy) } : v)
    .filter(v => v.poses.length);
  if (!next.models.length) delete next.models;
  if (world.effects) {
    const effects = structuredClone(world.effects);
    for (let i = effects.length - 1; i >= 0; i--) {
      const ref = effects[i].studioFace ?? effects[i].studioBody;
      if (ref?.hash !== hash) continue;
      if (ref.copy === copy) removeFixture(effects, i);
      else if (ref.copy > copy) ref.copy--;
    }
    if (effects.length) next.effects = effects;
    else delete next.effects;
  }
  return next;
}
