/**
 * One label atlas: every written label in a world (`textSprite`, `speechSprite`: door names, signs, name cards, speech
 * bubbles) drawn from shared pages, one draw for each page, where each label was a draw of its own (and a texture of
 * its own). docs/controls-kit.md "Labels share one atlas".
 *
 * - A page is 1024 × 1024. Labels are packed on it in shelves, each with its own edge drawn again round it (a gutter),
 *   so neither a neighbour nor the page's smaller pictures (mipmaps) bleed into it. A new page opens when one is full.
 * - Every label on a page, in one state (depth test, depth write, draw order, layers), is one instance of one
 *   InstancedMesh of quads. Each instance has its rectangle on the page, its centre, its rotation, its size, its tint
 *   and its opacity. The quad is turned to face the camera in the vertex shader, as three's own Sprite does, with the
 *   view matrix of whichever eye is being drawn.
 * - A label is still a `THREE.Sprite` (an `AtlasLabel`), where its maker puts it, with its own material and its own
 *   canvas. It is never drawn itself (its material reads as not visible to the renderer). Each time its scene is drawn
 *   the atlas reads it: where it is in the world, whether it and everything over it is visible, its opacity. Code that
 *   moves, hides, fades, raycasts or disposes it works as it did.
 * - Its words drawn again repaint only its own rectangle of the page (`texSubImage2D` of that rectangle, through
 *   `renderer.copyTextureToTexture`). A page is never sent whole: 1024² is about 4 MB, a long task on a headset.
 * - A label wider or taller than a page, or one made with `{ atlas: false }`, is drawn as a sprite of its own, as
 *   before.
 */
import * as THREE from "three";

/**
 * Pixels across and down one page of the atlas: two columns of `textSprite`'s 1024-wide labels with their gutters
 * (2 × (1024 + 2 × `ATLAS_GUTTER`)). A page of 1024 held about three of a world's labels, and four starter worlds
 * stayed over the draw budget; this one holds 28 one-line labels, a page or two a world (Performance, 2026-12-16).
 * Not a power of two, which WebGL2 draws, smaller pictures and all; under 4096, which every headset takes. About
 * 17 MB a page with its smaller pictures, against today's 1024-wide texture for every label.
 */
export const ATLAS_PAGE = 2064;
/** Pixels of a label's own edge drawn again round it: what its own texture's clamped edge was. */
export const ATLAS_GUTTER = 4;
/** Every rectangle starts on a multiple of this, so the page's first smaller pictures halve each label exactly. */
const ALIGN = 4;
const aligned = (n: number) => Math.ceil(n / ALIGN) * ALIGN;

/** Where something is on a page, in its pixels from the top left (a canvas's way round). */
export interface AtlasRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Span {
  x: number;
  w: number;
  used: boolean;
}
interface Shelf {
  y: number;
  h: number;
  /** What is taken and what is free along it, left to right, up to `end`. */
  spans: Span[];
  end: number;
}

/**
 * Rectangles packed on one page in shelves: a rectangle goes on the lowest shelf it fits that wastes least of its
 * height, else on a new shelf under the last. A freed rectangle is joined to free space beside it, and given to the
 * next that fits.
 */
export class ShelfPacker {
  readonly shelves: Shelf[] = [];
  constructor(readonly size = ATLAS_PAGE) {}
  /** The top of the space under the last shelf. */
  get top(): number {
    const last = this.shelves[this.shelves.length - 1];
    return last ? last.y + last.h : 0;
  }
  /** Whether nothing is on the page. */
  get empty(): boolean {
    return this.shelves.length === 0;
  }
  place(w: number, h: number): AtlasRect | null {
    if (w <= 0 || h <= 0 || w > this.size || h > this.size) return null;
    let fit: { shelf: Shelf; span: number } | null = null;
    for (const shelf of this.shelves) {
      if (shelf.h < h || (fit && fit.shelf.h <= shelf.h)) continue;
      const span = shelf.spans.findIndex((s) => !s.used && s.w >= w);
      if (span >= 0) fit = { shelf, span };
      else if (this.size - shelf.end >= w) fit = { shelf, span: -1 };
    }
    const fresh = this.top + h <= this.size;
    // A shelf half as tall again as the label is taken only where no new shelf can be.
    if (!fit || (fit.shelf.h > h * 1.5 && fresh)) {
      if (!fresh) return fit ? this.take(fit.shelf, fit.span, w, h) : null;
      const shelf: Shelf = { y: this.top, h, spans: [], end: 0 };
      this.shelves.push(shelf);
      return this.take(shelf, -1, w, h);
    }
    return this.take(fit.shelf, fit.span, w, h);
  }
  private take(shelf: Shelf, at: number, w: number, h: number): AtlasRect {
    if (at < 0) {
      shelf.spans.push({ x: shelf.end, w, used: true });
      shelf.end += w;
      return { x: shelf.end - w, y: shelf.y, w, h };
    }
    const span = shelf.spans[at]!;
    if (span.w > w) shelf.spans.splice(at + 1, 0, { x: span.x + w, w: span.w - w, used: false });
    span.w = w;
    span.used = true;
    return { x: span.x, y: shelf.y, w, h };
  }
  free(rect: AtlasRect): void {
    const s = this.shelves.findIndex((sh) => sh.y === rect.y);
    const shelf = this.shelves[s];
    if (!shelf) return;
    const i = shelf.spans.findIndex((sp) => sp.x === rect.x && sp.used);
    if (i < 0) return;
    shelf.spans[i]!.used = false;
    // Joined to free space on either side.
    const next = shelf.spans[i + 1];
    if (next && !next.used) {
      shelf.spans[i]!.w += next.w;
      shelf.spans.splice(i + 1, 1);
    }
    const before = shelf.spans[i - 1];
    if (before && !before.used) {
      before.w += shelf.spans[i]!.w;
      shelf.spans.splice(i, 1);
    }
    // Free space at the shelf's end is the shelf's end again; an empty last shelf goes, and the page's top with it.
    while (shelf.spans.length && !shelf.spans[shelf.spans.length - 1]!.used) shelf.end = shelf.spans.pop()!.x;
    while (this.shelves.length && this.shelves[this.shelves.length - 1]!.spans.length === 0) this.shelves.pop();
  }
}

/** What the atlas needs of a renderer: three's WebGLRenderer. */
export interface AtlasRenderer {
  copyTextureToTexture(src: THREE.Texture, dst: THREE.Texture, srcRegion?: THREE.Box2 | null, dstPosition?: THREE.Vector2 | null): void;
  domElement?: { addEventListener?(type: string, fn: () => void): void };
}

/** A page: its texture on the graphics card, sent to only a label's rectangle at a time, and what is packed on it. */
export interface AtlasPage {
  index: number;
  texture: THREE.DataTexture;
  packer: ShelfPacker;
}

/** A label's place: its page, its rectangle (gutter and all), and where its own pixels start inside it. */
export interface AtlasSlot {
  page: AtlasPage;
  rect: AtlasRect;
  padX: number;
  padY: number;
  /** The label's own pixels, as its canvas was when it was placed or last drawn. */
  w: number;
  h: number;
}

/** How a label's canvas is drawn for its words, and how big the sprite is for that canvas. */
export interface LabelMaker {
  paint(canvas: HTMLCanvasElement, text: string): void;
  shape(sprite: THREE.Sprite, canvas: HTMLCanvasElement): void;
}

export interface LabelOptions {
  /**
   * `false`: drawn as a sprite of its own, with its own texture and its own draw, as before the atlas. For a label
   * that must be sorted on its own against something transparent beside it. Default: in the atlas.
   */
  atlas?: boolean;
}

const VERTEX = /* glsl */ `
attribute vec4 labelUv;
attribute vec4 labelLook;
attribute vec4 labelTint;
varying vec2 vLabelUv;
varying vec4 vLabelTint;
#include <common>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	vLabelUv = mix( labelUv.xy, labelUv.zw, uv );
	vLabelTint = labelTint;
	// three's sprite.glsl, with the instance's world matrix for the sprite's: its middle, its size, facing the eye.
	vec4 mvPosition = viewMatrix * vec4( instanceMatrix[ 3 ].xyz, 1.0 );
	vec2 scale = vec2( length( instanceMatrix[ 0 ].xyz ), length( instanceMatrix[ 1 ].xyz ) );
	if ( labelLook.w < 0.5 ) {
		bool isPerspective = isPerspectiveMatrix( projectionMatrix );
		if ( isPerspective ) scale *= - mvPosition.z;
	}
	vec2 alignedPosition = ( position.xy - ( labelLook.xy - vec2( 0.5 ) ) ) * scale;
	vec2 rotatedPosition;
	rotatedPosition.x = cos( labelLook.z ) * alignedPosition.x - sin( labelLook.z ) * alignedPosition.y;
	rotatedPosition.y = sin( labelLook.z ) * alignedPosition.x + cos( labelLook.z ) * alignedPosition.y;
	mvPosition.xy += rotatedPosition;
	gl_Position = projectionMatrix * mvPosition;
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
}
`;

const FRAGMENT = /* glsl */ `
uniform sampler2D atlas;
varying vec2 vLabelUv;
varying vec4 vLabelTint;
#include <common>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vLabelTint;
	#include <clipping_planes_fragment>
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	diffuseColor *= texture2D( atlas, vLabelUv );
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
}
`;

/** Each label's state that three sorts or draws by: labels that differ in any are drawn in different meshes. */
interface LabelState {
  flags: number;
  blending: THREE.Blending;
  renderOrder: number;
  groupOrder: number;
  layers: number;
}
const flagsOf = (m: THREE.SpriteMaterial) =>
  (m.depthTest ? 1 : 0) | (m.depthWrite ? 2 : 0) | (m.transparent ? 4 : 0) | (m.fog ? 8 : 0) | (m.toneMapped ? 16 : 0);

/** One page's labels in one state, as drawn in one scene: one InstancedMesh, one draw. */
export class AtlasBatch {
  readonly holder = new THREE.Group();
  mesh: THREE.InstancedMesh;
  readonly material: THREE.ShaderMaterial;
  /** This frame's labels in it, farthest first once written. */
  readonly members: AtlasLabel[] = [];
  private capacity = 0;
  private uv!: THREE.InstancedBufferAttribute;
  private look!: THREE.InstancedBufferAttribute;
  private tint!: THREE.InstancedBufferAttribute;
  private readonly sphere = new THREE.Sphere();
  constructor(
    readonly scene: THREE.Object3D,
    readonly page: AtlasPage,
    readonly state: LabelState,
  ) {
    const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog]);
    uniforms.atlas = { value: page.texture };
    this.material = new THREE.ShaderMaterial({
      name: "nswp label atlas",
      uniforms,
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      depthTest: (state.flags & 1) !== 0,
      depthWrite: (state.flags & 2) !== 0,
      transparent: (state.flags & 4) !== 0,
      fog: (state.flags & 8) !== 0,
      toneMapped: (state.flags & 16) !== 0,
      blending: state.blending,
      clipping: true,
    });
    this.holder.name = "nswp-label-batch";
    // three's sort: the nearest group over an object gives its group order; this one stands for the labels' own.
    this.holder.renderOrder = state.groupOrder;
    this.holder.matrixAutoUpdate = false;
    this.holder.matrixWorldAutoUpdate = false;
    this.mesh = this.makeMesh(16);
  }
  private makeMesh(capacity: number): THREE.InstancedMesh {
    const geometry = new THREE.BufferGeometry();
    // three's Sprite quad: the same corners and the same way round.
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
    geometry.setAttribute("uv", new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    const attribute = () => new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.uv = attribute();
    this.look = attribute();
    this.tint = attribute();
    geometry.setAttribute("labelUv", this.uv);
    geometry.setAttribute("labelLook", this.look);
    geometry.setAttribute("labelTint", this.tint);
    const mesh = new THREE.InstancedMesh(geometry, this.material, capacity);
    mesh.name = `nswp label atlas page ${this.page.index}`;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0;
    mesh.visible = false;
    // Instances anywhere in the world, each facing the eye: three's own test of the quads would be wrong, so the
    // labels themselves (still sprites, where their makers put them) are what a ray finds.
    mesh.frustumCulled = false;
    mesh.raycast = () => {};
    mesh.matrixAutoUpdate = false;
    mesh.matrixWorldAutoUpdate = false;
    mesh.renderOrder = this.state.renderOrder;
    mesh.layers.mask = this.state.layers;
    mesh.userData.nswpNoHit = true;
    mesh.boundingSphere = this.sphere;
    this.capacity = capacity;
    return mesh;
  }
  /** Write this frame's labels in, the farthest first (three's order for things seen through), and say how many. */
  write(): void {
    const m = this.members;
    const n = m.length;
    // Farthest first, as three sorts each sprite: mostly in last frame's order already, so put in place one by one.
    for (let i = 1; i < n; i++) {
      const l = m[i]!;
      let j = i - 1;
      while (j >= 0 && (m[j]!.depth < l.depth || (m[j]!.depth === l.depth && m[j]!.id > l.id))) {
        m[j + 1] = m[j]!;
        j--;
      }
      m[j + 1] = l;
    }
    if (n > this.capacity) {
      let capacity = this.capacity;
      while (capacity < n) capacity *= 2;
      this.holder.remove(this.mesh);
      this.mesh.geometry.dispose();
      this.mesh.dispose();
      this.mesh = this.makeMesh(capacity);
    }
    if (!this.mesh.parent) this.holder.add(this.mesh);
    const mesh = this.mesh;
    const matrices = mesh.instanceMatrix.array as Float32Array;
    const uv = this.uv.array as Float32Array;
    const look = this.look.array as Float32Array;
    const tint = this.tint.array as Float32Array;
    let changed = mesh.count !== n;
    let cx = 0;
    let cy = 0;
    let cz = 0;
    for (let i = 0; i < n; i++) {
      const label = m[i]!;
      const e = label.matrixWorld.elements;
      for (let k = 0; k < 16; k++) {
        if (matrices[i * 16 + k] !== e[k]) {
          matrices[i * 16 + k] = e[k]!;
          changed = true;
        }
      }
      cx += e[12]!;
      cy += e[13]!;
      cz += e[14]!;
      const s = label.slot!;
      const p = s.page.texture.image.width;
      const left = (s.rect.x + s.padX) / p;
      const top = 1 - (s.rect.y + s.padY) / p;
      changed = put4(uv, i, left, top - s.h / p, left + s.w / p, top) || changed;
      const mat = label.material;
      changed = put4(look, i, label.center.x, label.center.y, mat.rotation, mat.sizeAttenuation ? 1 : 0) || changed;
      changed = put4(tint, i, mat.color.r, mat.color.g, mat.color.b, mat.opacity) || changed;
    }
    mesh.count = n;
    mesh.visible = n > 0;
    if (!n || !changed) return;
    // Where three sorts the whole page against other things seen through: the middle of its labels.
    this.sphere.center.set(cx / n, cy / n, cz / n);
    let r = 0;
    for (let i = 0; i < n; i++) {
      const e = m[i]!.matrixWorld.elements;
      const half = Math.hypot(Math.hypot(e[0]!, e[1]!, e[2]!), Math.hypot(e[4]!, e[5]!, e[6]!)) / 2;
      r = Math.max(r, Math.hypot(e[12]! - this.sphere.center.x, e[13]! - this.sphere.center.y, e[14]! - this.sphere.center.z) + half);
    }
    this.sphere.radius = r;
    for (const a of [mesh.instanceMatrix, this.uv, this.look, this.tint]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, n * a.itemSize);
      a.needsUpdate = true;
    }
  }
  dispose(): void {
    this.holder.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.dispose();
    this.material.dispose();
  }
}

function put4(a: Float32Array, i: number, x: number, y: number, z: number, w: number): boolean {
  const o = i * 4;
  // Compared as the buffer keeps them (32-bit), so an unchanged label is never counted as changed.
  if (a[o] === Math.fround(x) && a[o + 1] === Math.fround(y) && a[o + 2] === Math.fround(z) && a[o + 3] === Math.fround(w)) return false;
  a[o] = x;
  a[o + 1] = y;
  a[o + 2] = z;
  a[o + 3] = w;
  return true;
}

/**
 * A label drawn from the atlas: a sprite where its maker put it, with its own material (opacity, colour, depth test,
 * rotation as a sprite's) and its own canvas (`material.map`, for anything that reads its picture), never drawn
 * itself while it has a place on a page.
 */
export class AtlasLabel extends THREE.Sprite {
  declare material: THREE.SpriteMaterial;
  readonly canvas: HTMLCanvasElement;
  text: string;
  slot: AtlasSlot | null = null;
  /** Its rectangle is to be sent again. */
  dirty = false;
  /** How far it is along the camera's view this frame: the farthest are drawn first. */
  depth = 0;
  /** What its material's `visible` was last set to: three reads `false` while the atlas draws it. */
  shown = true;
  /** The mesh it went in last frame, and the state that chose it. */
  batch: AtlasBatch | null = null;
  readonly state: LabelState = { flags: -1, blending: THREE.NormalBlending, renderOrder: 0, groupOrder: 0, layers: 0 };
  constructor(
    readonly atlas: LabelAtlas,
    text: string,
    readonly maker: LabelMaker,
    params: THREE.SpriteMaterialParameters,
  ) {
    const canvas = document.createElement("canvas");
    maker.paint(canvas, text);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    super(new THREE.SpriteMaterial({ map, ...params }));
    this.canvas = canvas;
    this.text = text;
    this.shown = this.material.visible;
    Object.defineProperty(this.material, "visible", {
      configurable: true,
      enumerable: true,
      get: () => (this.slot ? false : this.shown),
      set: (v: boolean) => {
        this.shown = v;
      },
    });
    maker.shape(this, canvas);
    // Given back with its material, as every sprite's texture is today (`material.map.dispose(); material.dispose()`).
    this.material.addEventListener("dispose", () => atlas.remove(this));
    this.addEventListener("added", () => atlas.notice(this));
    atlas.add(this);
  }
  /** Its words drawn again: its own rectangle repainted, or a new one where it no longer fits its own. */
  setText(text: string): void {
    this.text = text;
    repaint(this, this.maker, this.canvas, text);
    this.atlas.redrawn(this);
  }
  override updateMatrixWorld(force?: boolean): void {
    super.updateMatrixWorld(force);
    if (this.slot) this.atlas.notice(this);
  }
}

/** The pages, every label on them, and each scene's meshes that draw them. */
export class LabelAtlas {
  readonly pages: AtlasPage[] = [];
  readonly labels: AtlasLabel[] = [];
  private readonly scenes = new WeakMap<THREE.Object3D, { root: THREE.Group; batches: Map<string, AtlasBatch> }>();
  private readonly hooked = new WeakSet<THREE.Object3D>();
  private renderer: AtlasRenderer | null = null;
  private readonly watched = new WeakSet<object>();
  private scratch: HTMLCanvasElement | null = null;
  private scratchTexture: THREE.CanvasTexture | null = null;
  private readonly at = new THREE.Vector2();
  constructor(readonly pageSize = ATLAS_PAGE) {}

  /** A label placed on a page, or left to draw itself where it is too big for one. */
  add(label: AtlasLabel): void {
    this.labels.push(label);
    this.place(label);
  }
  remove(label: AtlasLabel): void {
    const i = this.labels.indexOf(label);
    if (i < 0) return;
    this.labels.splice(i, 1);
    this.unplace(label);
  }
  /** Its canvas changed: kept in its rectangle where it still fits, else moved to one that does. */
  redrawn(label: AtlasLabel): void {
    if (!this.labels.includes(label)) return;
    const s = label.slot;
    const w = label.canvas.width;
    const h = label.canvas.height;
    if (s && w <= s.rect.w - 2 * s.padX && h <= s.rect.h - 2 * s.padY) {
      s.w = w;
      s.h = h;
      label.dirty = true;
      return;
    }
    this.unplace(label);
    this.place(label);
  }
  private place(label: AtlasLabel): void {
    const w = label.canvas.width;
    const h = label.canvas.height;
    const size = this.pageSize;
    if (!(w > 0 && h > 0 && w <= size && h <= size)) return;
    const padX = w + 2 * ATLAS_GUTTER <= size ? ATLAS_GUTTER : 0;
    const padY = h + 2 * ATLAS_GUTTER <= size ? ATLAS_GUTTER : 0;
    const rw = padX ? Math.min(size, aligned(w + 2 * padX)) : w;
    const rh = padY ? Math.min(size, aligned(h + 2 * padY)) : h;
    for (const page of [...this.pages, null]) {
      const p = page ?? this.newPage();
      const rect = p.packer.place(rw, rh);
      if (!rect) continue;
      label.slot = { page: p, rect, padX, padY, w, h };
      label.dirty = true;
      return;
    }
  }
  private unplace(label: AtlasLabel): void {
    if (!label.slot) return;
    label.slot.page.packer.free(label.slot.rect);
    label.slot = null;
    label.dirty = false;
    label.batch = null;
  }
  private newPage(): AtlasPage {
    const size = this.pageSize;
    // Made on the graphics card empty, never sent whole: each label's rectangle is sent on its own.
    const texture = new THREE.DataTexture(null, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.flipY = true;
    texture.unpackAlignment = 4;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.source.dataReady = false;
    texture.name = `nswp label atlas page ${this.pages.length}`;
    texture.needsUpdate = true;
    const page: AtlasPage = { index: this.pages.length, texture, packer: new ShelfPacker(size) };
    this.pages.push(page);
    return page;
  }

  /** A label is in the world: its scene is drawn through the atlas from now on. */
  notice(label: AtlasLabel): void {
    let root: THREE.Object3D = label;
    while (root.parent) root = root.parent;
    if ((root as THREE.Scene).isScene) this.hook(root as THREE.Scene);
  }
  /**
   * Each time the scene is drawn, after three has worked out where everything is and before it chooses what to draw:
   * three's `scene.onBeforeRender`. A world's own is kept and called first, set before or after.
   */
  private hook(scene: THREE.Scene): void {
    if (this.hooked.has(scene)) return;
    this.hooked.add(scene);
    let own = scene.onBeforeRender;
    const atlas = this;
    const run = function (this: THREE.Scene, ...args: Parameters<THREE.Scene["onBeforeRender"]>) {
      own.apply(this, args);
      atlas.frame(args[0] as unknown as AtlasRenderer, scene, args[2]);
    };
    Object.defineProperty(scene, "onBeforeRender", {
      configurable: true,
      enumerable: true,
      get: () => run,
      set: (fn: THREE.Scene["onBeforeRender"]) => {
        own = fn;
      },
    });
  }

  /** The meshes drawing this scene's labels (for tests and the draw-budget trial). */
  batchesOf(scene: THREE.Object3D): AtlasBatch[] {
    return [...(this.scenes.get(scene)?.batches.values() ?? [])];
  }

  /** One drawing of `scene` by `camera`: rectangles sent where words changed, and every visible label put in its mesh. */
  frame(renderer: AtlasRenderer, scene: THREE.Object3D, camera: THREE.Camera): void {
    this.send(renderer);
    let own = this.scenes.get(scene);
    if (!own) {
      const root = new THREE.Group();
      root.name = "nswp-label-atlas";
      root.matrixAutoUpdate = false;
      root.matrixWorldAutoUpdate = false;
      root.userData.nswpNoHit = true;
      own = { root, batches: new Map() };
      this.scenes.set(scene, own);
    }
    if (own.root.parent !== scene) scene.add(own.root);
    for (const b of own.batches.values()) b.members.length = 0;
    const c = camera.matrixWorld.elements;
    for (const label of this.labels) {
      const slot = label.slot;
      if (!slot || !label.visible || !label.shown || !(label.material.opacity > 0)) continue;
      // Drawn only where three would draw it: everything over it visible, up to this scene.
      let o: THREE.Object3D | null = label.parent;
      let group: number | null = null;
      let top: THREE.Object3D = label;
      for (; o; o = o.parent) {
        if (!o.visible) break;
        if (group === null && (o as THREE.Group).isGroup) group = o.renderOrder;
        top = o;
      }
      if (o || top !== scene) continue;
      const batch = this.batchFor(own, scene, label, slot.page, group ?? 0);
      const e = label.matrixWorld.elements;
      // Along the camera's view (its -z), as three sorts sprites: the farthest drawn first.
      label.depth = -((e[12]! - c[12]!) * c[8]! + (e[13]! - c[13]!) * c[9]! + (e[14]! - c[14]!) * c[10]!);
      batch.members.push(label);
    }
    for (const b of own.batches.values()) {
      if (!b.holder.parent) own.root.add(b.holder);
      b.write();
    }
  }
  private batchFor(own: { root: THREE.Group; batches: Map<string, AtlasBatch> }, scene: THREE.Object3D, label: AtlasLabel, page: AtlasPage, groupOrder: number): AtlasBatch {
    const m = label.material;
    const s = label.state;
    const flags = flagsOf(m);
    const b = label.batch;
    if (b && b.scene === scene && b.page === page && s.flags === flags && s.blending === m.blending && s.renderOrder === label.renderOrder && s.groupOrder === groupOrder && s.layers === label.layers.mask) return b;
    s.flags = flags;
    s.blending = m.blending;
    s.renderOrder = label.renderOrder;
    s.groupOrder = groupOrder;
    s.layers = label.layers.mask;
    const key = `${page.index}:${flags}:${s.blending}:${s.renderOrder}:${groupOrder}:${s.layers}`;
    let batch = own.batches.get(key);
    if (!batch) {
      batch = new AtlasBatch(scene, page, { ...s });
      own.batches.set(key, batch);
    }
    label.batch = batch;
    return batch;
  }

  /** Every label's rectangle whose words changed, sent on its own; a page's smaller pictures made once, after its last. */
  private send(renderer: AtlasRenderer): void {
    if (renderer !== this.renderer) {
      // Another renderer (or the first): it has none of the pages yet.
      this.renderer = renderer;
      for (const l of this.labels) if (l.slot) l.dirty = true;
    }
    const canvas = renderer.domElement;
    if (canvas && !this.watched.has(canvas)) {
      this.watched.add(canvas);
      // A lost and restored context comes back with empty pages.
      canvas.addEventListener?.("webglcontextrestored", () => {
        for (const l of this.labels) if (l.slot) l.dirty = true;
      });
    }
    let last: Map<AtlasPage, AtlasLabel> | null = null;
    for (const l of this.labels) if (l.dirty && l.slot) (last ??= new Map()).set(l.slot.page, l);
    if (!last) return;
    for (const l of this.labels) {
      if (!l.dirty || !l.slot) continue;
      const { page, rect } = l.slot;
      const scratch = this.paint(l);
      page.texture.mipmapsAutoUpdate = last.get(page) === l;
      // The page is the right way up as a canvas would be (flipY): a rectangle's bottom row is counted from the bottom.
      renderer.copyTextureToTexture(scratch, page.texture, null, this.at.set(rect.x, page.texture.image.height - rect.y - rect.h));
      page.texture.mipmapsAutoUpdate = true;
      l.dirty = false;
    }
  }
  /** A label's rectangle, drawn on a canvas of its size: its canvas, and its edges drawn again into the gutter. */
  private paint(label: AtlasLabel): THREE.CanvasTexture {
    const s = label.slot!;
    const c = (this.scratch ??= document.createElement("canvas"));
    const texture = (this.scratchTexture ??= new THREE.CanvasTexture(c));
    c.width = s.rect.w;
    c.height = s.rect.h;
    const g = c.getContext("2d")!;
    g.clearRect(0, 0, c.width, c.height);
    g.imageSmoothingEnabled = false;
    const src = label.canvas;
    const { padX, padY, w, h } = s;
    g.drawImage(src, padX, padY);
    const below = s.rect.h - padY - h;
    if (padY) g.drawImage(src, 0, 0, w, 1, padX, 0, w, padY);
    if (below > 0) g.drawImage(src, 0, h - 1, w, 1, padX, padY + h, w, below);
    const right = s.rect.w - padX - w;
    if (padX) g.drawImage(c, padX, 0, 1, s.rect.h, 0, 0, padX, s.rect.h);
    if (right > 0) g.drawImage(c, padX + w - 1, 0, 1, s.rect.h, padX + w, 0, right, s.rect.h);
    return texture;
  }
}

/** The atlas every label in the page shares. */
export const labelAtlas = new LabelAtlas();

const makers = new WeakMap<THREE.Sprite, { maker: LabelMaker; text: string }>();

/**
 * A label: from the shared atlas, or with `{ atlas: false }` a sprite of its own exactly as before (its own canvas,
 * texture and material). Either way a `THREE.Sprite`, placed, hidden, faded and given back as one.
 */
export function makeLabel(text: string, maker: LabelMaker, params: THREE.SpriteMaterialParameters, opts: LabelOptions = {}, atlas: LabelAtlas = labelAtlas): THREE.Sprite {
  if (opts.atlas !== false) return new AtlasLabel(atlas, text, maker, params);
  const canvas = document.createElement("canvas");
  maker.paint(canvas, text);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, ...params }));
  maker.shape(sprite, canvas);
  makers.set(sprite, { maker, text });
  return sprite;
}

/**
 * A label's words drawn again in place, in the atlas or out: only its own rectangle is sent again (or, on its own,
 * its own texture). False for a sprite that isn't a label.
 */
export function setLabelText(sprite: THREE.Sprite, text: string): boolean {
  if (sprite instanceof AtlasLabel) {
    if (sprite.text !== text) sprite.setText(text);
    return true;
  }
  const own = makers.get(sprite);
  const map = sprite.material.map;
  if (!own || !map) return false;
  if (own.text === text) return true;
  own.text = text;
  repaint(sprite, own.maker, map.image as HTMLCanvasElement, text);
  return true;
}

/**
 * A sprite's canvas drawn again for new words. Where its size changed it gets a new texture (three keeps a texture's
 * size on the graphics card), and the old one is given back; else its texture is sent again.
 */
function repaint(sprite: THREE.Sprite, maker: LabelMaker, canvas: HTMLCanvasElement, text: string): void {
  const w = canvas.width;
  const h = canvas.height;
  maker.paint(canvas, text);
  maker.shape(sprite, canvas);
  const was = sprite.material.map!;
  if (canvas.width === w && canvas.height === h) {
    was.needsUpdate = true;
    return;
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = was.colorSpace;
  sprite.material.map = map;
  sprite.material.needsUpdate = true;
  was.dispose();
}
