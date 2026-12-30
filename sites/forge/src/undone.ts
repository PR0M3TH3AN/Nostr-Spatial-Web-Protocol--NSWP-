import type { Recipe } from "./voxel/recipe.js";
import type { Studio } from "./voxel/studio.js";

type Piece = { x?: number; y?: number; z?: number; points?: readonly (readonly number[])[]; poses?: readonly { x: number; y: number; z: number }[]; type?: string; kind?: string };
/** `at`: where it stood, or stands now, in mm; without a height it stands on the ground. Without a place: a sky, a color, a size. */
export interface Undone { name: string; at?: [number, number | undefined, number] }

const lists = {
  blocks: "", lights: "light", models: "model", effects: "effect", decals: "decal", signs: "sign", zones: "volume", entities: "entrance",
  marks: "", plants: "plant", cast: "character", scenes: "scene", people: "name or voice",
} as const satisfies Partial<Record<keyof Studio, string>>;
const settings: Partial<Record<keyof Studio, string>> = {
  backdrop: "3D skybox", paint: "materials", surface: "ground material", sea: "sea level", ocean: "sea", waters: "water settings", wind: "wind", sounds: "sounds",
  sky: "sky and light", fill: "sky and light", sun: "sky and light", azimuth: "sky and light", elevation: "sky and light", atmosphere: "sky and light",
  light: "sky and light", climate: "climate", rules: "game rules", game: "game screen", ranger: "ranger", dive: "diving rules", inputs: "use prompt",
};
const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

function place(p: Piece): Undone["at"] {
  if (p.poses) return p.poses.length ? place(p.poses[p.poses.length - 1]) : undefined;
  // Waters, roads and woods: across, along, and how high.
  if (p.points) { const at = p.points[p.points.length >> 1]; return at && [at[0], at[2], at[1]]; }
  return p.x === undefined || p.z === undefined ? undefined : [p.x, p.y, p.z];
}
/** What a step of Undo changed, in a word or two, or nothing where the drawing is as it was. */
export function undone(before: Recipe, after: Recipe): Undone | undefined {
  if (before === after) return;
  const a = before.studio, b = after.studio;
  for (const [key, name] of Object.entries(lists)) {
    const was = (a?.[key as keyof Studio] ?? []) as Piece[], now = (b?.[key as keyof Studio] ?? []) as Piece[];
    if (was === now) continue;
    // From the end: what was built last stands there.
    for (let i = 1; i <= Math.max(was.length, now.length); i++) {
      const old = was[was.length - i], next = now[now.length - i];
      if (same(old, next)) continue;
      const longer = was.length === now.length ? next : was.length > now.length ? old : next, piece = longer ?? old ?? next;
      return { name: name || piece.type || piece.kind || "piece", at: place(piece) };
    }
  }
  if (!same(before.boundsMm, after.boundsMm)) return { name: "map size" };
  if (before.edits !== after.edits) {
    const more = before.edits.length >= after.edits.length ? before.edits : after.edits, less = more === before.edits ? after.edits : before.edits;
    const s = more.find((e, i) => e !== less[i] && !same(e, less[i])), at = s?.pointsMm[s.pointsMm.length >> 1];
    if (s) return { name: "ground", at: at && [at[0], at[1], at[2]] };
  }
  if (!same(before.terrain, after.terrain)) return { name: "ground" };
  for (const key of new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})]) as Set<keyof Studio>)
    if (!same(a?.[key], b?.[key])) return { name: settings[key] ?? "a setting of this world" };
}
