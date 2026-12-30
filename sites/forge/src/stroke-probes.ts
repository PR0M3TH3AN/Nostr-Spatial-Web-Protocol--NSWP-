import { parseKey } from "./voxel/field.js";

const stride = 1048576, cell = 8000;
export type Touched = (x: number, z: number) => boolean;

// The same signed keys used by the mesh workers, independent of chunk height.
// Index as the probes arrive, including rejected candidates and worker probes.
export class StrokeProbes extends Map<number, number> {
  private columns = new Map<number, number[]>();

  override set(key: number, height: number) {
    if (!this.has(key)) {
      const x = Math.round(key / stride), z = key - x * stride;
      const column = Math.floor(x / cell) * stride + Math.floor(z / cell);
      const list = this.columns.get(column);
      if (list) list.push(key);
      else this.columns.set(column, [key]);
    }
    return super.set(key, height);
  }

  override clear() {
    this.columns.clear();
    super.clear();
  }

  override delete(key: number) {
    if (!super.delete(key)) return false;
    const x = Math.round(key / stride), z = key - x * stride;
    const column = Math.floor(x / cell) * stride + Math.floor(z / cell);
    const list = this.columns.get(column)!;
    list.splice(list.indexOf(key), 1);
    if (!list.length) this.columns.delete(column);
    return true;
  }

  *near(keys: string[], span: number, touched?: Touched) {
    const columns = new Set<number>();
    for (const key of keys) {
      const { cx, cz } = parseKey(key);
      // Include both neighbors for boundary interpolation.
      for (let i = cx - 1; i <= cx + 1; i++)
        for (let j = cz - 1; j <= cz + 1; j++) columns.add(i * stride + j);
    }
    if (span === cell) {
      for (const id of columns) {
        const list = this.columns.get(id);
        if (!list) continue;
        for (const key of list) {
          const x = Math.round(key / stride), z = key - x * stride;
          if (!touched || touched(x, z)) yield key;
        }
      }
      return;
    }
    // Other grids keep the original exact selection.
    for (const key of this.keys()) {
      const x = Math.round(key / stride), z = key - x * stride;
      if (columns.has(Math.floor(x / span) * stride + Math.floor(z / span)) && (!touched || touched(x, z))) yield key;
    }
  }
}

// Shade.recanopy has an exact 20 m test. Keep its order and give it every
// possible neighbor, without comparing each distant tree to every change.
export function nearCrowns<T extends {x:number; z:number}>(trees: T[], changed: T[]) {
  if (!changed.length) return [];
  const bins = new Set<number>();
  for (const p of changed) {
    const x = Math.floor(p.x / 20000), z = Math.floor(p.z / 20000);
    for (let i = x-1; i <= x+1; i++)
      for (let j = z-1; j <= z+1; j++) bins.add(i*1024+j);
  }
  return trees.filter(p=>bins.has(Math.floor(p.x / 20000)*1024 + Math.floor(p.z / 20000)));
}
