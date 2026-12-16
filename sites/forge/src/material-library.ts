import { coatings, type FinishLayer, type Slot } from "./environment.js";
import { canonical, sha256Hex } from "./voxel/canonical.js";
import type { Paint } from "./catalog.js";
export type Material = { name: string; layer: FinishLayer; tile?: string };
function validate(m: Material): Material {
  if (
    !m ||
    typeof m.name !== "string" ||
    !/^[A-Za-z0-9][A-Za-z0-9 _-]{0,31}$/.test(m.name) ||
    !m.layer ||
    m.layer.color === undefined
  )
    throw Error("Use a material name of 1–32 letters, numbers, spaces, underscores or dashes.");
  const p = coatings({ finishes: { rock: m.layer }, tile: m.tile });
  return { name: m.name, layer: p.finishes!.rock!, ...(m.layer.pattern === "image" ? { tile: p.tile } : {}) };
}
export async function encodeMaterial(m: Material) {
  const body = canonical(validate(m));
  if (body.length + 69 > 2560) throw Error("Material exceeds the sharing budget.");
  return "fm1." + (await sha256Hex(body)) + "." + body;
}
export async function decodeMaterial(code: string) {
  try {
    if (code.length <= 2560 && /^fm1\.[a-f0-9]{64}\./.test(code)) {
      const m = validate(JSON.parse(code.slice(69)));
      if ((await encodeMaterial(m)) === code) return m;
    }
  } catch {}
  throw Error("Invalid Forge material code.");
}
export function applyMaterial(p: Paint, slot: Slot, m: Material) {
  const { layer, tile } = validate(m);
  if (layer.layers && (slot === "water" || slot === "deep")) throw Error("Choose a solid material.");
  if (tile && tile !== p.tile && Object.entries(p.finishes ?? {}).some(([k, f]) => k !== slot && f.pattern === "image"))
    throw Error("Another material uses the shared relief stamp. Reset that stamp first.");
  if (tile) p.tile = tile;
  p.finishes = { ...p.finishes, [slot]: { ...layer } };
  if (!Object.values(p.finishes).some((f) => f.pattern === "image")) delete p.tile;
}
const key = "forge/materials/1";
export function shelf() {
  try {
    const raw = localStorage.getItem(key);
    if (raw && raw.length <= 81920) {
      const entries = JSON.parse(raw);
      if (Array.isArray(entries) && entries.length <= 32) return entries.map(validate) as Material[];
    }
  } catch {}
  return [] as Material[];
}
export function saveShelf(entries: Material[]) {
  if (entries.length > 32) throw Error("Delete a saved material to make room.");
  localStorage.setItem(key, JSON.stringify(entries.map(validate)));
}
