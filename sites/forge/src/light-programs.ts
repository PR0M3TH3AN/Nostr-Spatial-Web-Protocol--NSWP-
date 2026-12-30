// What the walls' programs carry. The light that fills rooms and the probe view: most worlds have both off, and a headset would pay for the
// longer programs and their textures all the same. And what a place has no use for goes out of them: mirrors, a finish's own pictures, planning lines. A define on the material decides: three.js makes it part of a program's name, and
// the material's own change to the shader reads it back, so a program and its name can never say different things.
import * as T from "three";
import { Refused, SurfacePreparation, type Drawn } from "./surface-prepare.js";

const names = {
  rooms: "FG_ROOMS", probes: "FG_PROBES",
  /** The light in rooms, read from a file that was finished ahead of time (place-light.ts). Whether there is one decides, and nothing else. */ finished: "FG_FINISHED",
  /** Lamp shadows baked on the page, for the trials that hold them against the live ones (room-mask.ts). */ oldShadows: "FG_OLD_SHADOWS",
  // These take something out, so that a material which doesn't ask has all of it.
  noMirrors: "FG_NO_MIRRORS", noMaps: "FG_NO_MAPS", noLines: "FG_NO_LINES", /** Holes from a finish's own picture. */ cut: "FG_OPACITY", /** The close-up detail's cheaper kind and no other. */ cheapClose: "FG_CHEAP_CLOSE",
  /** What things show from close by (surface-things.ts): paint, metal, wood and cloth have a program each. */ paint: "FG_THING_PAINT", metal: "FG_THING_METAL", wood: "FG_THING_WOOD", cloth: "FG_THING_CLOTH",
} as const;
export type LightPart = keyof typeof names;
type Parts = Record<"rooms" | "probes", boolean> & Partial<Record<LightPart, boolean>>;
type Defined = { defines?: Record<string, unknown> };
export const carries = (shader: Defined, part: LightPart) => shader.defines?.[names[part]] !== undefined;
const every = Object.keys(names) as LightPart[];
/** Those that make a program longer by not being there. */
const lean: ReadonlySet<LightPart> = new Set<LightPart>(["noMirrors", "noMaps", "noLines", "cheapClose"]);
/** Whether a program with these parts has what this one is about. */
const has = (p: Parts, part: LightPart) => !!p[part] !== lean.has(part);
const same = (a: Parts, b: Parts) => every.every((part) => !a[part] === !b[part]);
/** For a shader: `inside` as a constant where a program goes without the part, and else what it was. */
export const without = (part: LightPart, inside: string, else_: string) => `#ifdef ${names[part]}\n${inside}\n#else\n${else_}\n#endif\n`;

/** The materials as they are drawn, each with the defines it is to have: its own hooks run as if it were itself. */
class Copies extends SurfacePreparation {
  constructor(drawn: Drawn, private readonly list: [T.Material, T.Object3D][], private readonly give: (copy: T.Material, live: T.Material) => void, private readonly turn: () => boolean) { super(); this.view = drawn; }
  protected override drawn() { return this.list; }
  protected override may() { return this.turn(); }
  /** The walls stand as they are meanwhile. A chip that takes its time gets it: to give up would make the program within a picture, and that picture would take as long. */
  protected override get patience() { return { still: Infinity, whole: Infinity }; }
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
  /** What this chip turned down, and which parts were new in it. */
  private readonly refused: { want: Parts; gained: readonly LightPart[] }[] = [];
  /** Hears which parts were asked for that this chip can't draw, so that whatever switched them on shows that they are off. */
  readonly declined = new Set<(parts: readonly LightPart[]) => void>();
  private told = "";
  /** The other programs are ready: may they take their place in this picture? Until it says yes, what is drawn stays. */
  may = () => true;
  /** Not before, ms: the graphics were interrupted. */
  private again = 0;
  constructor(private readonly asked: () => Parts) {}
  get preparing() { return !!this.making; }
  /** Whether the walls are drawn with what was asked for, and nothing is on its way. Never where this chip can't. */
  get settled() { return !this.making && same(this.asks(), this.shown); }
  /** What was asked for, without what this chip has turned down: not by itself, and not with more besides. */
  private wanted(): Parts {
    const want = { ...this.asks() };
    for (const { want: no, gained } of this.refused) {
      if (every.some((part) => has(no, part) && !has(want, part))) continue;
      // Shorter than what is drawn, and refused all the same: what is drawn stays.
      if (!gained.length && same(no, want)) return this.shown;
      for (const part of gained) want[part] = lean.has(part);
    }
    return want;
  }
  private asks(): Parts {
    const want = this.asked();
    // Whoever builds walks through a world and goes on building, again and again. Once drawn, the lines stay in the programs.
    if (want.noLines && this.made && !this.shown.noLines) want.noLines = false;
    return want;
  }

  /** A material whose shader asks `carries`, and what it may carry. Before its first picture. */
  own<M extends T.Material>(m: M, ...parts: LightPart[]): M {
    this.touch();
    if (parts.includes("rooms")) parts.push("finished", "oldShadows");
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
  /** Whether it asks for the light by itself, as walls and ground do. */
  has(m: T.Material) { return this.parts.has(m); }
  compiled() { this.made = true; }

  /** Whether a material's program is another one with these parts. */
  private differs(m: T.Material, want: Parts) { return !!this.parts.get(m)?.some((part) => carries(m as Defined, part) !== !!want[part]); }
  private give(m: T.Material, want: Parts, of = m) {
    const defines: Record<string, unknown> = { ...of.defines };
    let changed = m !== of;
    for (const part of this.parts.get(of) ?? []) {
      if (carries({ defines }, part) === !!want[part]) continue;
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
  /** At once and in the picture: as if nothing had been drawn yet: for a trial that holds programs against each other. */
  now() { this.making = undefined; this.made = false; this.show(this.wanted()); }
  /** Nothing drawn yet: the first programs are the right ones already. */
  touch() { if (!this.made && !same(this.wanted(), this.shown)) this.show(this.wanted()); }

  /**
   * Once a picture, from the visitor's own. What was drawn gets its other program in the background, a part a picture, and all of it
   * changes over at once. `quiet`: whether nobody else is preparing programs just now.
   */
  follow(drawn: Drawn, quiet: boolean) {
    const want = this.wanted();
    this.tell(want);
    if (this.making) {
      // Changed again meanwhile: nobody gets what was coming, nor does what arrived during it.
      if (!same(want, this.making)) { this.making = undefined; this.show(this.shown); }
      return;
    }
    if (same(want, this.shown) || performance.now() < this.again) return;
    const list = this.drawnNow(drawn, want);
    if (!list.length) { if (this.may()) this.show(want); return; }
    if (!quiet) return;
    const mine = (this.making = want), publish = () => { this.making = undefined; this.show(want); };
    new Copies(drawn, list, (copy, live) => this.give(copy, want, live), () => this.may()).stage(null, () => this.making === mine, publish)
      .catch((e: unknown) => {
        if (this.making !== mine) return;
        // What is drawn stays. Shown all the same, the walls would be gone.
        this.making = undefined;
        if (e instanceof Refused) this.refused.push({ want: { ...want }, gained: every.filter((part) => has(want, part) && !has(this.shown, part)) });
        else this.again = performance.now() + 5000;
        this.show(this.shown);
      });
  }
  /** Each time something is asked for that can't be. */
  private tell(want: Parts) {
    const asks = this.asks(), parts = every.filter((part) => has(asks, part) && !has(want, part)), now = parts.join();
    if (now === this.told) return;
    this.told = now;
    if (parts.length) for (const heard of this.declined) heard(parts);
  }
  private drawnNow({ renderer, scene }: Drawn, want: Parts) {
    const seen = new Set<string>(), list: [T.Material, T.Object3D][] = [];
    // Whatever had a picture once, also behind the visitor just now.
    scene.traverse((o) => {
      const mesh = o as T.Mesh<T.BufferGeometry, T.Material | T.Material[]> & Partial<T.InstancedMesh & T.SkinnedMesh>;
      if (!mesh.isMesh) return;
      for (const m of [mesh.material].flat()) {
        if (!this.differs(m, want) || !(renderer.properties.get(m) as { currentProgram?: object }).currentProgram) continue;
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
