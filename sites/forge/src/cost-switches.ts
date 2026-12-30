// The switches of "What costs what" (costs.ts): each takes one part of the picture away while the page runs, and puts it
// back exactly. Materials get a second program beside their own, so the order of drawing and all shapes stay as they are.
import * as T from "three";
import type { Switch } from "./costs.js";
import { TerrainMesh } from "./visibility.js";

type Shader = Parameters<T.Material["onBeforeCompile"]>[0];
type Mode = "ground" | "leaves" | "bed" | "sums";
type Drawable = T.Object3D & { material?: T.Material | T.Material[] };
const drawable = (o: Drawable) => !!o.material;
const isPlant = (o: T.Object3D) => o.userData.formKey !== undefined;
const isSea = (o: T.Object3D) => o.name === "forge-sea" || o.name === "forge-water" || o.name === "forge-ocean";
const materials = (o: Drawable) => (o.material ? [o.material].flat() : []);

const resolve = (text: string): string => text.replace(/^[ \t]*#include +<([\w\d./]+)>/gm, (all, name: string) => {
  const chunk = (T.ShaderChunk as Record<string, string>)[name];
  return chunk === undefined ? all : resolve(chunk);
});
/** What the vertex program and three's own first lines declare too: both sides must have the same precision, or nothing links. */
const uniforms = (text: string) => [...text.matchAll(/uniform\s+(?:(?:highp|mediump|lowp)\s+)?(\w+)\s+([^;]+);/g)].map(([, type, names]) => ({ type: type!, names: names!.split(",").map((n) => n.trim().replace(/\s*\[.*$/, "")) }));
/**
 * A pixel program with every sum in 16 bits that may be. What decides where a leaf is cut keeps its 32: with other holes
 * other pixels would be drawn, and the step would measure those. Nothing for a program that cuts in a way of its own.
 */
export function halfSums(vertex: string, fragment: string, cuts: boolean): string | undefined {
  if (!cuts && /\bdiscard\b/.test(fragment)) return;
  const shared = uniforms(resolve(vertex)), names = new Set(shared.flatMap((u) => u.names)), kinds = new Set(shared.map((u) => u.type));
  let text = resolve(fragment).replace(/precision\s+highp\s+float\s*;/g, "precision mediump float;");
  text = text.replace(/uniform\s+(float|[iu]?vec[234]|mat[234]|int|uint)\s+([^;]+);/g, (all, type: string, list: string) =>
    list.split(",").some((n) => names.has(n.trim().replace(/\s*\[.*$/, ""))) ? `uniform highp ${type} ${list};` : all);
  // The lights' own records, where the vertex program reads them as well.
  text = text.replace(/struct\s+(\w+)\s*\{([^}]*)\}/g, (all, name: string, body: string) =>
    kinds.has(name) ? `struct ${name} {${body.replace(/(^|[;{\s])(float|vec[234]|mat[234])(?=\s+\w)/g, "$1highp $2")}}` : all);
  text = text.replace(/varying\s+(float|vec[234])\s+(vForgeFade|vForgeDot|vMapUv|vAlphaMapUv)\s*;/g, "varying highp $1 $2;").replace(/float (threshold ?)=/g, "highp float $1=");
  // A raw program starts with its own version of three's first lines, and #extension must stay before all else.
  return /^\s*#extension/.test(text) ? undefined : "precision mediump float;\n" + text;
}
const main = /void\s+main\s*\(\s*(?:void)?\s*\)\s*\{/;
/** Changes a program that is about to be made. */
export function change(shader: Pick<Shader, "vertexShader" | "fragmentShader">, mode: Mode, cuts: boolean, seaM = 0) {
  const from = shader.fragmentShader;
  if (mode === "ground") shader.fragmentShader = "void main() { gl_FragColor = vec4(.3, .3, .26, 1.); }";
  // The leaf's own color and holes stay, and all its light goes.
  else if (mode === "leaves") shader.fragmentShader = from.replace("#include <specularmap_fragment>", "gl_FragColor = vec4(diffuseColor.rgb, 1.);\nreturn;\n#include <specularmap_fragment>");
  else if (mode === "bed") shader.fragmentShader = from.replace(main, (start) => `${start}\nif (vLand.y < ${seaM.toFixed(3)}) { gl_FragColor = vec4(.3, .3, .26, 1.); return; }`);
  else shader.fragmentShader = halfSums(shader.vertexShader, from, cuts) ?? from;
  return shader.fragmentShader !== from;
}

type Own = { compile: T.Material["onBeforeCompile"]; key: T.Material["customProgramCacheKey"]; hadCompile: boolean; hadKey: boolean; cuts: boolean; mode?: Mode; can: boolean };
/** Of a program that reads another material's change, only the outermost adds the switch's. */
let depth = 0;
const mark = "|cost:";

const heavy = `precision highp float; precision highp int;
uniform int loops; out vec4 color;
void main() {
  vec4 v = fract(gl_FragCoord.xyxy * vec4(.13, .17, .19, .23));
  for (int i = 0; i < loops; i++) v = fract(v * 1.37 + v.yzwx * .61 + .11);
  color = vec4(v.xyz * .1 + .2, 1.);
}`;
/** A sheet over the whole of each eye, at one depth. It writes depth, as a wall does. */
function sheet(name: string, z: number, order: number, fragmentShader: string, uniforms: Record<string, T.IUniform>) {
  const geometry = new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const mesh = new T.Mesh(geometry, new T.RawShaderMaterial({ name, glslVersion: T.GLSL3, toneMapped: false, uniforms, fragmentShader,
    vertexShader: `in vec3 position; void main() { gl_Position = vec4(position.xy, ${z.toFixed(4)}, 1.); }` }));
  mesh.name = name; mesh.frustumCulled = mesh.visible = false; mesh.renderOrder = order;
  return mesh;
}

export class CostSwitches {
  private readonly owns = new Map<T.Material, Own>();
  private readonly masks = new Map<T.Object3D, number>();
  private now: Switch = "usual";
  private readonly loops = { value: 0 };
  private readonly wall = sheet("forge-cost-wall", .9999, -3, heavy, { loops: this.loops });
  private readonly solid = sheet("forge-cost-box", 0, -2, "precision mediump float; out vec4 color; void main() { color = vec4(.35, .3, .25, 1.); }", {});
  /** The hole never opens: no pixel stands left of -1. The compiler can't know. */
  private readonly cut = sheet("forge-cost-cut", 0, -2, "precision mediump float; uniform float edge; out vec4 color; void main() { if (gl_FragCoord.x < edge) discard; color = vec4(.35, .3, .25, 1.); }", { edge: { value: -1 } });
  private readonly sheets = [this.wall, this.solid, this.cut];
  constructor(private readonly programOf: (m: T.Material) => string | undefined, private readonly scene: T.Scene, private readonly seaM: () => number | undefined) {
    scene.add(...this.sheets);
  }
  private each(f: (o: Drawable) => void) {
    this.scene.traverse((o) => { if (drawable(o) && !this.sheets.includes(o as never)) f(o); });
  }
  private hides(what: Switch, o: Drawable) {
    return what === "hidden" || what === "wall" || what === "solid" || what === "cut" || (what === "plants" || what === "both") && isPlant(o) || what === "sea" && isSea(o);
  }
  private modeOf(what: Switch, o: Drawable): Mode | undefined {
    if (what === "sums") return "sums";
    const land = o instanceof TerrainMesh;
    return (what === "ground" || what === "both") && land ? "ground" : what === "bed" && land ? "bed" : what === "leaves" && isPlant(o) ? "leaves" : undefined;
  }
  /** Asks for this material's program, its own again without a mode. */
  private give(m: T.Material, mode?: Mode, cuts = false) {
    let own = this.owns.get(m);
    if (!own) {
      if (!mode) return;
      const { onBeforeCompile: compile, customProgramCacheKey: key } = m;
      own = { compile, key, hadCompile: Object.hasOwn(m, "onBeforeCompile"), hadKey: Object.hasOwn(m, "customProgramCacheKey"), cuts, can: true };
      this.owns.set(m, own);
      const mine = own;
      m.onBeforeCompile = (shader, renderer) => {
        depth++;
        try { compile.call(m, shader, renderer); } finally { depth--; }
        if (!depth && mine.mode) mine.can = change(shader, mine.mode, mine.cuts, this.seaM());
      };
      // three's own key is the text of the change, which is this one's now.
      m.customProgramCacheKey = () => (key === T.Material.prototype.customProgramCacheKey ? compile.toString() : key.call(m)) + (mine.mode ? mark + mine.mode : "");
    }
    if (own.mode === mode) return;
    own.mode = mode;
    m.needsUpdate = true;
  }
  /** Every material that is drawn here, with what this switch makes of it. */
  private wanted(what: Switch) {
    const wanted = new Map<T.Material, { mode?: Mode; cuts: boolean }>();
    this.each((o) => {
      const mode = this.modeOf(what, o);
      for (const m of materials(o)) if (mode || !wanted.has(m)) wanted.set(m, { mode, cuts: isPlant(o) });
    });
    return wanted;
  }
  set(what: Switch) {
    this.now = what;
    this.each((o) => {
      const kept = this.masks.get(o);
      if (this.hides(what, o)) {
        if (kept === undefined) this.masks.set(o, o.layers.mask);
        o.layers.mask = 0;
      } else if (kept !== undefined) { o.layers.mask = kept; this.masks.delete(o); }
    });
    for (const [m, { mode, cuts }] of this.wanted(what)) this.give(m, mode, cuts);
    this.wall.visible = what === "wall" || what === "solid" || what === "cut";
    this.solid.visible = what === "solid";
    this.cut.visible = what === "cut";
  }
  /** How often the wall repeats its sum. */
  heavy(loops: number) { this.loops.value = loops; this.wall.material.uniformsNeedUpdate = true; }
  /** Has every program of these steps made where they stand now, one material a frame, so that none is made while a step counts. */
  async prepare(steps: readonly Switch[], frame: () => Promise<void>) {
    for (const what of new Set(steps)) {
      if (this.hides(what, this.wall)) { this.set(what); await frame(); await frame(); continue; }
      this.set("usual");
      for (const [m, { mode, cuts }] of this.wanted(what)) if (mode) { this.give(m, mode, cuts); await frame(); }
    }
    this.set("usual");
    await frame();
  }
  /** Whether all that is drawn stands as this step asks, also what was built since. */
  inPlace(what: Switch) {
    if (what !== this.now) return false;
    let all = true, touched = 0;
    this.each((o) => {
      const hidden = this.hides(what, o);
      if (hidden) touched++;
      if (hidden !== (o.layers.mask === 0)) all = false;
    });
    for (const [m, { mode }] of this.wanted(what)) {
      const own = this.owns.get(m);
      if (own?.mode !== mode) all = false;
      const key = this.programOf(m);
      // A material that wasn't drawn since the switch says nothing, and one that can't be changed keeps its own.
      if (key !== undefined && key.includes(mark + (mode ?? "")) !== !!mode && own?.can !== false) all = false;
      if (mode && own?.can && key !== undefined) touched++;
    }
    return all && (what === "usual" || touched > 0);
  }
  /** Everything as it was. */
  dispose() {
    this.set("usual");
    for (const [o, mask] of this.masks) o.layers.mask = mask;
    this.masks.clear();
    for (const [m, own] of this.owns) {
      if (own.hadCompile) m.onBeforeCompile = own.compile; else delete (m as Partial<T.Material>).onBeforeCompile;
      if (own.hadKey) m.customProgramCacheKey = own.key; else delete (m as Partial<T.Material>).customProgramCacheKey;
      m.needsUpdate = true;
    }
    this.owns.clear();
    for (const s of this.sheets) { this.scene.remove(s); s.geometry.dispose(); s.material.dispose(); }
  }
}
