// A sheet of water that is fine around the viewer and coarser further out, without gaps between the steps. Its points stand
// on fixed places in the world: a step of the viewer brings new points at the edges and never drags the waves along.
import * as T from "three";

/** Squares across one level. A level reaches twice as far as the one inside it. */
const across = 48, half = across / 2, row = across + 1;
export class SeaGrid {
  readonly geometry = new T.BufferGeometry();
  /** Middle of each level and the width of its squares, in metres. */
  readonly levels: T.Vector3[];
  /** For each level: where its hole is, and where in its squares the viewer stands. */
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
  /**
   * Puts the finest squares around the viewer, and draws them all from far to near. The sheet writes no
   * depth, so whatever is drawn last is on top: in any other order a trough paints over the crest in front of it, and
   * leaves teeth of it standing. Only a level whose hole or whose square under the viewer changed is written again.
   */
  center(x: number, z: number) {
    const index = this.geometry.index!;
    let changed = false, start = 0;
    this.levels.forEach((level) => {
      // Twice its own square, so that every second point stands on the next level's points.
      const step = level.z * 2;
      level.x = Math.floor(x / step + 0.5) * step; level.y = Math.floor(z / step + 0.5) * step;
    });
    // The outermost level first: it lies behind all the others.
    for (let l = this.levels.length - 1; l >= 0; l--) {
      const level = this.levels[l], inner = this.levels[l - 1];
      const dx = inner ? Math.round((inner.x - level.x) / level.z) : 0, dz = inner ? Math.round((inner.y - level.y) / level.z) : 0;
      // The square under the viewer, and which half of it either cut leaves them on.
      const ex = (x - level.x) / level.z + half, ez = (z - level.y) / level.z + half;
      const i = Math.floor(ex), j = Math.floor(ez), down = Math.floor(ex - ez), up = Math.floor(ex + ez);
      const hole = [dx, dz, i, j, down, up].reduce((key, v) => key * 128 + v + 8, 0);
      if (this.holes[l] !== hole) {
        this.holes[l] = hole;
        this.write(l, start, inner ? half / 2 + dx : Infinity, half / 2 + dz, i, j, down, up);
        index.addUpdateRange(start, this.counts[l]);
        changed = true;
      }
      start += this.counts[l];
    }
    if (changed) index.needsUpdate = true;
    return changed;
  }
  /**
   * Row by row towards the viewer, and each row from both its ends towards them. The viewer's own row and the two beside it
   * go together, column by column: an eye stands a little beside the head, and may see along a line from its other side.
   * Of the two sides the one behind an odd line comes last: that line slides across the view (gridGLSL).
   */
  private write(l: number, k: number, left: number, top: number, ownI: number, ownJ: number, down: number, up: number) {
    const out = this.geometry.index!.array, base = l * row * row;
    const square = (i: number, j: number) => {
      if (i >= left && i < left + half && j >= top && j < top + half) return;
      const a = base + i + j * row, b = a + 1, c = a + row, d = c + 1;
      // Every other square is cut the other way: no direction stands out, and the squares fold into the next level's.
      // Of its two triangles the one across the cut from the viewer comes first.
      if ((i + j) & 1) {
        if (up < i + j + 1) { out[k++] = b; out[k++] = c; out[k++] = d; out[k++] = a; out[k++] = c; out[k++] = b; }
        else { out[k++] = a; out[k++] = c; out[k++] = b; out[k++] = b; out[k++] = c; out[k++] = d; }
      } else if (down < i - j) { out[k++] = a; out[k++] = d; out[k++] = b; out[k++] = a; out[k++] = c; out[k++] = d; }
      else { out[k++] = a; out[k++] = c; out[k++] = d; out[k++] = a; out[k++] = d; out[k++] = b; }
    };
    const rows = (...js: number[]) => {
      const left = () => { for (let i = 0; i < ownI; i++) for (const j of js) square(i, j); };
      const right = () => { for (let i = across - 1; i > ownI; i--) for (const j of js) square(i, j); };
      if (ownI & 1) { right(); left(); } else { left(); right(); }
      for (const j of js) square(ownI, j);
    };
    for (let j = 0; j < ownJ - 1; j++) rows(j);
    for (let j = across - 1; j > ownJ + 1; j--) rows(j);
    if (ownJ & 1) rows(ownJ + 1, ownJ - 1, ownJ); else rows(ownJ - 1, ownJ + 1, ownJ);
  }
  dispose() { this.geometry.dispose(); }
}
/**
 * Where a point of the sheet stands. Towards the edge of its level the odd points slide onto the even ones, which are the next
 * level's, so nothing jumps as a level follows the viewer. They slide towards the viewer's own row and column: slid away
 * from them, a row would bend across a line of sight, and be both in front of and behind the next one.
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
        vec2 side=vec2(at.x<viewer.x?-1.:1.,at.y<viewer.y?-1.:1.);
        return vec3(at-side*mod(cell.xz,2.)*level.z*fold,level.z*(1.+fold));
      }`;
