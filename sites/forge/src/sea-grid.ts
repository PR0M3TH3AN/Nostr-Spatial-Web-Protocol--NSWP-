// A sheet of water that is fine around the viewer and coarser further out, without gaps between the steps. Its points stand
// on fixed places in the world: a step of the viewer brings new points at the edges and never drags the waves along.
import * as T from "three";

/** Squares across one level. A level reaches twice as far as the one inside it. */
const across = 48, half = across / 2, row = across + 1;
export class SeaGrid {
  readonly geometry = new T.BufferGeometry();
  /** Middle of each level and the width of its squares, in metres. */
  readonly levels: T.Vector3[];
  private holes: number[] = [];
  private readonly counts: number[] = [];
  constructor(readonly finest: number, reach: number) {
    const count = Math.max(2, Math.ceil(Math.log2(reach / (finest * half))) + 1);
    this.levels = Array.from({ length: count }, (_, i) => new T.Vector3(NaN, NaN, finest * 2 ** i));
    const at = new Float32Array(count * row * row * 3);
    for (let l = 0, k = 0; l < count; l++)
      for (let j = 0; j < row; j++) for (let i = 0; i < row; i++) { at[k++] = i - half; at[k++] = l; at[k++] = j - half; }
    this.geometry.setAttribute("position", new T.BufferAttribute(at, 3));
    // Each level but the first leaves out the squares under the level inside it.
    const inside = (across / 2) ** 2;
    for (let l = 0; l < count; l++) this.counts.push((across * across - (l ? inside : 0)) * 6);
    this.geometry.setIndex(new T.BufferAttribute(new (row * row * count > 65535 ? Uint32Array : Uint16Array)(this.counts.reduce((a, b) => a + b)), 1));
    this.geometry.boundingSphere = new T.Sphere(new T.Vector3(), Infinity);
  }
  get triangles() { return this.counts.reduce((a, b) => a + b) / 3; }
  /** Puts the finest squares around this point. Only a level whose hole moved is written again. */
  center(x: number, z: number) {
    const index = this.geometry.index!;
    let changed = false, start = 0;
    this.levels.forEach((level, l) => {
      // Twice its own square, so that every second point stands on the next level's points.
      const step = level.z * 2, cx = Math.floor(x / step + 0.5) * step, cz = Math.floor(z / step + 0.5) * step;
      level.x = cx; level.y = cz;
      const inner = this.levels[l - 1];
      const dx = inner ? Math.round((inner.x - cx) / level.z) : 0, dz = inner ? Math.round((inner.y - cz) / level.z) : 0;
      const hole = (dx + 8) * 32 + dz + 8;
      if (this.holes[l] !== hole) {
        this.holes[l] = hole;
        this.write(l, start, inner ? half / 2 + dx : Infinity, half / 2 + dz);
        index.addUpdateRange(start, this.counts[l]);
        changed = true;
      }
      start += this.counts[l];
    });
    if (changed) index.needsUpdate = true;
    return changed;
  }
  private write(l: number, k: number, left: number, top: number) {
    const out = this.geometry.index!.array, base = l * row * row;
    for (let j = 0; j < across; j++) for (let i = 0; i < across; i++) {
      if (i >= left && i < left + half && j >= top && j < top + half) continue;
      const a = base + i + j * row, b = a + 1, c = a + row, d = c + 1;
      // Every other square is cut the other way: no direction stands out, and the squares fold into the next level's.
      if ((i + j) & 1) { out[k++] = a; out[k++] = c; out[k++] = b; out[k++] = b; out[k++] = c; out[k++] = d; }
      else { out[k++] = a; out[k++] = c; out[k++] = d; out[k++] = a; out[k++] = d; out[k++] = b; }
    }
  }
  dispose() { this.geometry.dispose(); }
}
/**
 * Where a point of the sheet stands. Towards the edge of its level the odd points slide onto the even ones, which are the next
 * level's, so nothing jumps as a level follows the viewer.
 */
export const gridGLSL = (count: number) => `
      uniform vec3 levels[${count}];
      uniform vec2 viewer;
      // x and z of the point, and how far apart its neighbours stand.
      vec3 gridPoint(vec3 cell){
        vec3 level=levels[int(cell.y+.5)];
        vec2 at=level.xy+cell.xz*level.z;
        vec2 away=abs(at-viewer)/(level.z*${half}.);
        float fold=smoothstep(.62,.9,max(away.x,away.y));
        // The rim itself is always whole, wherever the viewer stands between two steps.
        if(max(abs(cell.x),abs(cell.z))>${half}.-.5)fold=1.;
        return vec3(at-mod(cell.xz,2.)*level.z*fold,level.z*(1.+fold));
      }`;
