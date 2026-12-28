// Which walls carry the light that fills rooms and the probe view in their programs. Most worlds have both off, and a headset would pay for
// the longer programs and their textures all the same. A define on the material decides: three.js makes it part of a program's name, and
// the material's own change to the shader reads it back, so a program and its name can never say different things.
import * as T from "three";
import { SurfacePreparation, type Drawn } from "./surface-prepare.js";

const names = { rooms: "FG_ROOMS", probes: "FG_PROBES" } as const;
export type LightPart = keyof typeof names;
type Parts = Record<LightPart, boolean>;
type Defined = { defines?: Record<string, unknown> };
export const carries = (shader: Defined, part: LightPart) => shader.defines?.[names[part]] !== undefined;
const every: readonly LightPart[] = ["rooms", "probes"];
const same = (a: Parts, b: Parts) => every.every((part) => a[part] === b[part]);

/** The materials as they are drawn, each with the defines it is to have: its own hooks run as if it were itself. */
class Copies extends SurfacePreparation {
  constructor(drawn: Drawn, private readonly list: [T.Material, T.Object3D][], private readonly give: (copy: T.Material, live: T.Material) => void) { super(); this.view = drawn; }
  protected override drawn() { return this.list; }
  protected override dress(copy: T.Material, live: T.Material) {
    copy.customProgramCacheKey = () => live.customProgramCacheKey();
    copy.onBeforeCompile = (shader, renderer) => live.onBeforeCompile(shader, renderer);
    this.give(copy, live);
  }
}

export class LightPrograms {
  /** What the walls carry now. */
  shown: Parts = { rooms: false, probes: false };
  private readonly parts = new WeakMap<T.Material, readonly LightPart[]>();
  private users: WeakRef<T.Material>[] = [];
  /** Whether a program was made already. Before that a change costs nothing. */
  private made = false;
  private making?: Parts;
  constructor(private readonly wanted: () => Parts) {}
  get preparing() { return !!this.making; }

  /** A material whose shader asks `carries`, and what it may carry. Before its first picture. */
  own<M extends T.Material>(m: M, ...parts: LightPart[]): M {
    this.touch();
    const had = this.parts.get(m);
    this.parts.set(m, had ? [...new Set([...had, ...parts])] : parts);
    if (!had) {
      if (this.users.length % 64 === 63) this.users = this.users.filter((u) => u.deref());
      this.users.push(new WeakRef(m));
    }
    // One that arrives during a change is made for what comes.
    if (this.give(m, this.making ?? this.shown) && m.version) m.needsUpdate = true;
    return m;
  }
  compiled() { this.made = true; }

  private give(m: T.Material, want: Parts, of = m) {
    const defines: Record<string, unknown> = { ...of.defines };
    let changed = m !== of;
    for (const part of this.parts.get(of) ?? []) {
      if (carries({ defines }, part) === want[part]) continue;
      changed = true;
      if (want[part]) defines[names[part]] = 1; else delete defines[names[part]];
    }
    if (changed) m.defines = Object.keys(defines).length ? defines : undefined;
    return changed;
  }
  private show(want: Parts) {
    this.shown = { ...want };
    for (const user of this.users) { const m = user.deref(); if (m && this.give(m, want)) m.needsUpdate = true; }
  }
  /** Nothing drawn yet: the first programs are the right ones already. */
  touch() { if (!this.made && !same(this.wanted(), this.shown)) this.show(this.wanted()); }

  /**
   * Once a picture, from the visitor's own. What was drawn gets its other program in the background, a part a picture, and all of it
   * changes over at once. `quiet`: whether nobody else is preparing programs just now.
   */
  follow(drawn: Drawn, quiet: boolean) {
    const want = this.wanted();
    if (this.making) {
      // Changed again meanwhile: nobody gets what was coming, nor does what arrived during it.
      if (!same(want, this.making)) { this.making = undefined; this.show(this.shown); }
      return;
    }
    if (same(want, this.shown)) return;
    const list = this.drawnNow(drawn);
    if (!list.length) return this.show(want);
    if (!quiet) return;
    const mine = (this.making = want), publish = () => { this.making = undefined; this.show(want); };
    new Copies(drawn, list, (copy, live) => this.give(copy, want, live)).stage(null, () => this.making === mine, publish)
      // Then they are made with the next picture, as three.js makes any other.
      .catch(() => { if (this.making === mine) publish(); });
  }
  private drawnNow({ renderer, scene }: Drawn) {
    const seen = new Set<string>(), list: [T.Material, T.Object3D][] = [];
    // Whatever had a picture once, also behind the visitor just now.
    scene.traverse((o) => {
      const mesh = o as T.Mesh<T.BufferGeometry, T.Material | T.Material[]> & Partial<T.InstancedMesh & T.SkinnedMesh>;
      if (!mesh.isMesh) return;
      for (const m of [mesh.material].flat()) {
        if (!this.parts.has(m) || !(renderer.properties.get(m) as { currentProgram?: object }).currentProgram) continue;
        // One material can need several programs, by what draws it.
        const kind = [m.id, mesh.isInstancedMesh, !!mesh.instanceColor, mesh.isSkinnedMesh, mesh.receiveShadow, Object.keys(mesh.geometry.attributes), Object.keys(mesh.geometry.morphAttributes)].join();
        if (seen.has(kind)) continue;
        seen.add(kind);
        list.push([m, mesh]);
      }
    });
    return list;
  }
}
