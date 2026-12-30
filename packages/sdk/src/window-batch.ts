/**
 * Every portal window in a scene drawn together, glass or water (`surface`, carried per window): one draw where each window was a draw of its own (a hall of
 * thirteen doors, thirteen draws an eye, BitPortal's Cyberspace, 2026-12-16).
 *
 * A window (`createPortalWindow`, three.ts) is listed here the first time it draws itself, with the scene it is drawn
 * in. From then on, each time that scene is drawn (`onSceneFrame`, before three chooses what to draw), every listed
 * window three would draw that shows only its field, or its small soft picture over it (`pano-soft`, at most
 * `HALL_SOFT_SIZE`), goes into the scene's shared draw, an instanced quad a window, and its own material is put out
 * of the drawing for that drawing only (put back by `onSceneFrameEnd`). A window showing its full picture (or fading
 * one in or out), one a ripple is spreading on, one of another shape than a plane, or one its owner has hidden (its
 * material's `visible`) draws itself, as before. Nothing changes for a world.
 *
 * Its soft pictures are layers of one texture array, each copied on the graphics card from the picture three already
 * holds (`copyTextureToTexture`), once, the first time a shared draw shows it. That copy leaves three drawing to the
 * page's own canvas, so what was being drawn to is bound again after it (`sendLayers`).
 */
import * as THREE from "three";
import { batchPut3, batchPut4, batchPutMatrix } from "./batch-put.js";
import { onSceneFrame, onSceneFrameEnd } from "./scene-frame.js";
import { isPortalWindow, PORTAL_WATER, portalWindowNow, whenWindowDrawn, windowFragment } from "./three.js";
import { holdUntilWarm, WARM } from "./warm.js";

/** The size of a layer of the soft pictures' array: a hall's soft picture (`HALL_SOFT_SIZE`). */
export const WINDOW_SOFT_LAYER = { width: 256, height: 128 } as const;
/** How many soft pictures the array holds at most; past that a window draws itself. */
const LAYERS_MOST = 256;

// ---- The soft pictures, a layer each.

interface Layer {
  texture: THREE.Texture;
  layer: number;
  sent: boolean;
  /** The frame it was last shown in: the oldest is given up first when the array is full. */
  shown: number;
}
let softs: THREE.DataArrayTexture | null = null;
const layers = new Map<THREE.Texture, Layer>();
let frameNo = 0;
const watched = new WeakSet<object>();

function arrayOf(depth: number): THREE.DataArrayTexture {
  const t = new THREE.DataArrayTexture(null, WINDOW_SOFT_LAYER.width, WINDOW_SOFT_LAYER.height, depth);
  t.name = "nswp window soft pictures";
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  // As a soft picture is drawn on its own: no mipmaps (the wrap behind the viewer would show as a seam).
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.flipY = false;
  // Made on the graphics card empty, never sent whole: each layer is copied in on its own (as the tile sheet's pages).
  t.source.dataReady = false;
  t.needsUpdate = true;
  return t;
}
/** Whether a soft picture can be a layer: a picture of the layer's size. */
const fits = (t: THREE.Texture): boolean => {
  const img = t.image as { width?: number; height?: number } | null;
  return !!img && img.width === WINDOW_SOFT_LAYER.width && img.height === WINDOW_SOFT_LAYER.height;
};
/** This soft picture's layer: kept, or a free one, or the one shown longest ago (not this frame), or a bigger array. */
function layerFor(texture: THREE.Texture): Layer | null {
  let l = layers.get(texture);
  if (l) {
    l.shown = frameNo;
    return l;
  }
  if (!softs) softs = arrayOf(16);
  const used = new Set([...layers.values()].map((x) => x.layer));
  let at = -1;
  for (let i = 0; i < softs.image.depth; i++)
    if (!used.has(i)) {
      at = i;
      break;
    }
  if (at < 0) {
    let oldest: Layer | null = null;
    for (const x of layers.values()) if (x.shown < frameNo && (!oldest || x.shown < oldest.shown)) oldest = x;
    if (oldest) {
      layers.delete(oldest.texture);
      at = oldest.layer;
    } else if (softs.image.depth < LAYERS_MOST) {
      // Every layer shown this frame: twice as many, every picture sent again.
      at = softs.image.depth;
      softs.dispose();
      softs = arrayOf(Math.min(LAYERS_MOST, softs.image.depth * 2));
      for (const x of layers.values()) x.sent = false;
      for (const b of everyBatch) b.mesh.material.uniforms.softs!.value = softs;
    } else return null;
  }
  l = { texture, layer: at, sent: false, shown: frameNo };
  layers.set(texture, l);
  if (!watched.has(texture)) {
    watched.add(texture);
    // Given back by its owner: its layer is free.
    texture.addEventListener("dispose", () => {
      if (layers.get(texture)?.texture === texture) layers.delete(texture);
    });
  }
  return l;
}
const at3 = new THREE.Vector3();
/** Copy the layers not yet on the graphics card, each from the picture three already holds. */
function sendLayers(renderer: THREE.WebGLRenderer, shown: Iterable<Layer>): void {
  const canvas = renderer.domElement as HTMLCanvasElement | undefined;
  if (canvas && !watched.has(canvas)) {
    watched.add(canvas);
    canvas.addEventListener?.("webglcontextrestored", () => {
      for (const l of layers.values()) l.sent = false;
    });
  }
  let copied = false;
  for (const l of shown) {
    if (l.sent) continue;
    // On the graphics card first, so the copy is the card's own (no image read again, whatever its orientation).
    renderer.initTexture(l.texture);
    renderer.copyTextureToTexture(l.texture, softs!, null, at3.set(0, 0, l.layer));
    l.sent = copied = true;
  }
  // three's copy unbinds what is being drawn to (`WebGLRenderer.copyTextureToTexture`), and nothing binds it again
  // before the scene is drawn. On a page that is its canvas either way; in a headset, or into a picture, everything in
  // that frame went to the canvas instead, and the frame came out empty, once for each door's picture as it came.
  if (copied) renderer.setRenderTarget(renderer.getRenderTarget(), renderer.getActiveCubeFace(), renderer.getActiveMipmapLevel());
}

// ---- The shared draw: an instanced quad a window.

const quad = new THREE.PlaneGeometry(1, 1);
const VERTEX = `attribute vec4 aLook; attribute vec4 aState; attribute vec3 aField;
  // What is a window's own is the same over its quad: flat, never worked out again for each point drawn.
  varying vec3 vWorld; varying vec2 vUv; flat varying vec4 vLook; flat varying vec4 vState; flat varying vec3 vField; flat varying vec3 vCenter; flat varying mat3 vToLocal;
  void main(){
    vUv = uv; vLook = aLook; vState = aState; vField = aField;
    mat4 m = modelMatrix * instanceMatrix;
    vec4 w = m * vec4(position, 1.0);
    vWorld = w.xyz;
    vCenter = m[3].xyz;
    // Into the window's own space: the inverse of its turn (its size taken out), as its own material is given.
    vToLocal = transpose(mat3(normalize(m[0].xyz), normalize(m[1].xyz), normalize(m[2].xyz)));
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;

class Batch {
  mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private look!: THREE.InstancedBufferAttribute;
  private state!: THREE.InstancedBufferAttribute;
  private field!: THREE.InstancedBufferAttribute;
  private readonly box = new THREE.Box3();
  private readonly sphere = new THREE.Sphere();
  private readonly m = new THREE.Matrix4();
  private readonly material: THREE.ShaderMaterial;
  constructor(
    readonly mask: THREE.Texture | null,
    private readonly root: THREE.Object3D,
  ) {
    this.material = materialFor(mask);
    this.mesh = this.make(8);
    root.add(this.mesh);
    // Its program made between frames before it is first shown; until then every window draws itself.
    holdUntilWarm(this.mesh, { withinMs: WARM.doorsWithinMs });
  }
  private make(size: number): THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
    const g = new THREE.BufferGeometry();
    g.setIndex(quad.getIndex());
    for (const [name, attr] of Object.entries(quad.attributes)) g.setAttribute(name, attr);
    this.look = new THREE.InstancedBufferAttribute(new Float32Array(size * 4), 4);
    this.state = new THREE.InstancedBufferAttribute(new Float32Array(size * 4), 4);
    this.field = new THREE.InstancedBufferAttribute(new Float32Array(size * 3), 3);
    g.setAttribute("aLook", this.look);
    g.setAttribute("aState", this.state);
    g.setAttribute("aField", this.field);
    const mesh = new THREE.InstancedMesh(g, this.material, size);
    mesh.name = "nswp portal windows";
    mesh.count = 0;
    mesh.visible = false;
    mesh.matrixAutoUpdate = false;
    mesh.matrixWorldAutoUpdate = false;
    mesh.userData.nswpNoHit = true;
    mesh.raycast = () => {};
    mesh.boundingSphere = new THREE.Sphere();
    return mesh;
  }
  /** These windows drawn this frame. Says whether the shared draw is drawing (false while its program is made). */
  write(list: Drawn[]): boolean {
    const n = list.length;
    if (n > this.look.count) {
      let next = this.look.count;
      while (next < n) next *= 2;
      const old = this.mesh;
      this.mesh = this.make(next);
      old.removeFromParent();
      old.geometry.dispose();
      this.root.add(this.mesh);
    }
    const mesh = this.mesh;
    if (mesh.parent !== this.root) this.root.add(mesh);
    mesh.material.uniforms.softs!.value = softs;
    const matrices = mesh.instanceMatrix.array as Float32Array;
    const look = this.look.array as Float32Array;
    const state = this.state.array as Float32Array;
    const field = this.field.array as Float32Array;
    // Each buffer sent again only if it changed (batch-put.ts): a window's time moves every frame, its place rarely.
    let moved = mesh.count !== n;
    let looked = false;
    let stated = false;
    let fielded = false;
    for (let i = 0; i < n; i++) {
      const d = list[i]!;
      const u = d.now.material.uniforms;
      this.m.copy(d.window.matrixWorld).multiply(SCALE.makeScale(d.width, d.height, 1));
      if (batchPutMatrix(matrices, i, this.m.elements)) moved = true;
      if (batchPut4(look, i, u.aspect!.value, u.reach!.value, u.flatPicture!.value, u.water!.value)) looked = true;
      if (batchPut4(state, i, d.now.time, d.now.still ? 1 : 0, d.layer, d.layer >= 0 ? d.now.softAmount : 0)) stated = true;
      const c = u.field!.value as THREE.Color;
      if (batchPut3(field, i, c.r, c.g, c.b)) fielded = true;
    }
    mesh.count = n;
    mesh.visible = n > 0;
    if (n > 0) {
      if (looked) this.look.needsUpdate = true;
      if (stated) this.state.needsUpdate = true;
      if (fielded) this.field.needsUpdate = true;
    }
    if (n > 0 && moved) {
      mesh.instanceMatrix.needsUpdate = true;
      const box = this.box.makeEmpty();
      for (let i = 0; i < n; i++) {
        const d = list[i]!;
        this.sphere.set(CENTER.setFromMatrixPosition(d.window.matrixWorld), 0.5 * Math.hypot(d.width, d.height) * d.window.matrixWorld.getMaxScaleOnAxis());
        box.expandByPoint(CORNER.copy(this.sphere.center).addScalar(this.sphere.radius));
        box.expandByPoint(CORNER.copy(this.sphere.center).addScalar(-this.sphere.radius));
      }
      box.getBoundingSphere(mesh.boundingSphere!);
    }
    // Held until its program is made: read back through the hold.
    return n > 0 && mesh.visible;
  }
}
/**
 * The shared draw's material for windows cut out with `mask`: one for every scene, made as the first such window is
 * (`batchPortalWindows`), not at its first frame. three draws what is solid in the order its materials were made
 * before it looks at distance: made with the windows, it is drawn before the doorways' veils behind them (made at
 * their first frame), as each window's own was, so what a window covers is never worked out. Made at its first frame
 * instead, it came after the veils: on a software renderer, 16 windows of water took 55 ms a frame where they took 49.
 */
const materials = new Map<THREE.Texture | null, THREE.ShaderMaterial>();
function materialFor(mask: THREE.Texture | null): THREE.ShaderMaterial {
  let m = materials.get(mask);
  if (m) return m;
  m = new THREE.ShaderMaterial({
    name: "nswp portal windows",
    uniforms: {
      softs: { value: softs },
      mask: { value: mask },
      useMask: { value: mask ? 1 : 0 },
      // Never read (a window a ripple spreads on draws itself), but declared by the shared body.
      rippleS: { value: PORTAL_WATER.rippleS },
      ripples: { value: Array.from({ length: PORTAL_WATER.ripples }, () => new THREE.Vector4(0, 0, -1e4, 0)) },
    },
    vertexShader: VERTEX,
    fragmentShader: windowFragment(true),
    side: THREE.DoubleSide,
  });
  materials.set(mask, m);
  return m;
}
const SCALE = new THREE.Matrix4();
const CENTER = new THREE.Vector3();
const CORNER = new THREE.Vector3();
const everyBatch = new Set<Batch>();

// ---- Each frame.

interface Drawn {
  window: THREE.Mesh;
  now: NonNullable<ReturnType<typeof portalWindowNow>>;
  width: number;
  height: number;
  layer: number;
  /** How far from the eye, squared. */
  far: number;
}
interface SceneWindows {
  root: THREE.Group;
  /** A shared draw for each mask the windows are cut out with (a doorway's arch, mostly). */
  batches: Map<THREE.Texture | null, Batch>;
  /** The windows put out of this drawing (the shared draw draws them), to be put back once it is drawn. */
  hidden: Set<THREE.Material>;
}
const listed = new Set<THREE.Mesh>();
const scenes = new WeakMap<THREE.Scene, SceneWindows>();

/** Drawn only where three would draw it: it and everything over it visible, up to `scene`. */
function shownIn(o: THREE.Object3D | null, scene: THREE.Scene): boolean {
  let top: THREE.Object3D | null = null;
  for (; o; o = o.parent) {
    if (!o.visible) return false;
    top = o;
  }
  return top === scene;
}
const groups = new Map<THREE.Texture | null, Drawn[]>();
const sending: Layer[] = [];
const eye = new THREE.Vector3();
const byNearest = (a: Drawn, b: Drawn): number => a.far - b.far;
function frame(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): void {
  const own = scenes.get(scene);
  if (!own) return;
  frameNo++;
  if (own.root.parent !== scene) scene.add(own.root);
  for (const g of groups.values()) g.length = 0;
  sending.length = 0;
  eye.setFromMatrixPosition(camera.matrixWorld);
  for (const window of listed) {
    const now = portalWindowNow(window);
    // Given back (its material disposed, its owner done with it): forgotten.
    if (!now || (now.material as { nswpGone?: boolean }).nswpGone) {
      listed.delete(window);
      continue;
    }
    const geometry = window.geometry as THREE.PlaneGeometry;
    if (!now.material.visible || now.full > 0 || now.rippling || geometry.type !== "PlaneGeometry" || !shownIn(window, scene)) continue;
    let layer = -1;
    if (now.soft && now.softAmount > 0) {
      const l = fits(now.soft) ? layerFor(now.soft) : null;
      if (!l) continue;
      layer = l.layer;
      sending.push(l);
    }
    const mask = (now.material.uniforms.useMask!.value as number) > 0.5 ? (now.material.uniforms.mask!.value as THREE.Texture) : null;
    let g = groups.get(mask);
    if (!g) groups.set(mask, (g = []));
    g.push({ window, now, width: geometry.parameters.width, height: geometry.parameters.height, layer, far: eye.distanceToSquared(CENTER.setFromMatrixPosition(window.matrixWorld)) });
  }
  if (sending.length) sendLayers(renderer, sending);
  for (const [mask, list] of groups) {
    let b = own.batches.get(mask);
    if (!b && !list.length) continue;
    if (!b) {
      own.batches.set(mask, (b = new Batch(mask, own.root)));
      everyBatch.add(b);
    }
    // Nearest first, as three would have drawn them one by one: what is behind a near window is never worked out.
    list.sort(byNearest);
    // While the shared draw's program is made, each window draws itself, as before.
    if (!b.write(list)) continue;
    for (const d of list) {
      d.now.material.visible = false;
      own.hidden.add(d.now.material);
    }
  }
  for (const [mask, b] of own.batches) if (!groups.has(mask)) b.write([]);
}
function frameEnd(_renderer: THREE.WebGLRenderer, scene: THREE.Scene): void {
  const own = scenes.get(scene);
  if (!own) return;
  for (const m of own.hidden) m.visible = true;
  own.hidden.clear();
}

/** A window that drew itself: listed, and its scene's frames watched from now on. */
function drawn(_renderer: THREE.WebGLRenderer, scene: THREE.Scene, window: THREE.Mesh): void {
  if (!listed.has(window)) {
    listed.add(window);
    const material = window.material as THREE.Material & { nswpGone?: boolean };
    material.addEventListener("dispose", () => {
      material.nswpGone = true;
      listed.delete(window);
    });
  }
  if (!scene?.isScene || scenes.has(scene)) return;
  const root = new THREE.Group();
  root.name = "nswp-window-batch";
  root.matrixAutoUpdate = false;
  root.matrixWorldAutoUpdate = false;
  root.userData.nswpNoHit = true;
  scenes.set(scene, { root, batches: new Map(), hidden: new Set() });
  onSceneFrame(scene, frame);
  onSceneFrameEnd(scene, frameEnd);
}

/**
 * Whether this window is drawn in the drawing now beginning, all of it solid: by its scene's shared draw, or by itself.
 * Asked once the shared draw has chosen (`onSceneFrameLast`). Whether anything over it is hidden is the asker's to know.
 */
export function windowDrawnNow(window: THREE.Object3D, scene: THREE.Scene): boolean {
  if (!window.visible || !isPortalWindow(window) || !window.layers.isEnabled(0)) return false;
  const material = window.material as THREE.ShaderMaterial;
  if (material.transparent || material.opacity < 1) return false;
  // Put out by its owner, or by the shared draw, which then draws it.
  return material.visible || !!scenes.get(scene)?.hidden.has(material);
}

let on = false;
/**
 * Turn the windows' shared draw on: done by the kit's doorways (home.ts) as each makes its window, with the arch it is
 * cut out with, whose shared material is made now (`materialFor`).
 */
export function batchPortalWindows(mask: THREE.Texture | null = null): void {
  materialFor(mask);
  if (on) return;
  on = true;
  whenWindowDrawn(drawn);
}

/** This scene's shared draws of windows, for tests and the draw-budget trial. */
export function windowBatchesOf(scene: THREE.Scene): THREE.InstancedMesh[] {
  return [...(scenes.get(scene)?.batches.values() ?? [])].map((b) => b.mesh);
}
