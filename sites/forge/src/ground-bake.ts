import * as T from "three";
import { BakeQueue, PAGE_MM, pageKey, pagesAcross, residentPlan } from "./bake-plan.js";

// Baked ground, a test switch (paint-and-bake design, step 2). Each 32 m page
// is drawn once from above with the live ground shader, writing the ground's
// own colour, and the shader then reads that colour on flat-enough ground
// instead of running the layering. Two levels: every page at 128 × 128
// (25 cm, the terrain cell) and up to nine pages near the viewer at 512 × 512
// (6.25 cm). Steep faces, caves and pages not baked yet stay live. Nothing
// here is saved with the world.

/** Terrain meshes carry this layer so a bake draws the ground and nothing else. */
export const BAKE_LAYER = 7;
export const COARSE = 128,
  FINE = 512,
  FINE_SLOTS = 9;

type BakeUniforms = {
  on: { value: boolean }; out: { value: boolean }; half: { value: number }; pages: { value: number };
  index: { value: T.Texture | null }; coarse: { value: T.Texture | null }; fine: { value: T.Texture | null };
};
function target(side: number, depth: number) {
  const t = new T.WebGLArrayRenderTarget(side, side, depth, { depthBuffer: true });
  t.texture.minFilter = T.LinearFilter;
  t.texture.magFilter = T.LinearFilter;
  t.texture.generateMipmaps = false;
  t.texture.wrapS = t.texture.wrapT = T.ClampToEdgeWrapping;
  return t;
}

export class GroundBaker {
  readonly queue: BakeQueue;
  readonly n: number;
  private readonly coarse: T.WebGLArrayRenderTarget;
  private readonly fine: T.WebGLArrayRenderTarget;
  private readonly index: T.DataTexture;
  private readonly fineOwner: (string | undefined)[] = new Array(FINE_SLOTS).fill(undefined);
  private readonly camera = new T.OrthographicCamera(-16, 16, 16, -16, 0.1, 550);
  private readonly local = new T.Matrix4();
  // A top-down bake cannot distinguish a cave floor from ground above it.
  // Leave pages touched by volume tools live, including at the cave mouth.
  setVolumes(pages:Set<string>) {
    const data=this.index.image.data as Uint8Array;
    for (let j=0;j<this.n;j++) for(let i=0;i<this.n;i++)
      data[4*(i+j*this.n)+3]=pages.has(pageKey(i,j))?255:0;
    this.index.needsUpdate=true;
  }
  /** Number of valid coarse pages, excluding fine upgrades. */
  baked = 0;
  constructor(readonly half: number, private readonly uniforms: BakeUniforms) {
    this.n = pagesAcross(half);
    this.queue = new BakeQueue(half, [3, 1]);
    this.queue.stale("all");
    this.coarse = target(COARSE, this.n * this.n);
    this.fine = target(FINE, FINE_SLOTS);
    this.index = new T.DataTexture(new Uint8Array(this.n * this.n * 4), this.n, this.n);
    this.index.magFilter = this.index.minFilter = T.NearestFilter;
    this.index.needsUpdate = true;
    this.camera.layers.set(BAKE_LAYER);
    this.camera.matrixAutoUpdate = false;
    this.camera.matrixWorldAutoUpdate = false;
    uniforms.half.value = half / 1000;
    uniforms.pages.value = this.n;
    uniforms.index.value = this.index;
    uniforms.coarse.value = this.coarse.texture;
    uniforms.fine.value = this.fine.texture;
  }
  set enabled(on: boolean) {
    this.uniforms.on.value = on;
  }
  get enabled() {
    return this.uniforms.on.value;
  }
  /** Forget what an edit changed; those pages shade live until they bake again. */
  stale(pages: Set<string> | "all") {
    this.queue.stale(pages);
    const data = this.index.image.data as Uint8Array;
    const clear = (key: string) => {
      const [i, j] = key.split(",").map(Number),
        q = 4 * (i + j * this.n);
      if (data[q] || data[q+1]) this.baked--;
      data[q] = data[q + 1] = data[q + 2] = 0;
      const slot = this.fineOwner.indexOf(key);
      if (slot >= 0) this.fineOwner[slot] = undefined;
    };
    if (pages === "all") for (let j = 0; j < this.n; j++) for (let i = 0; i < this.n; i++) clear(pageKey(i, j));
    else for (const k of pages) clear(k);
    this.index.needsUpdate = true;
  }
  // A fine slot for a page: its own, an empty one, or one whose page no longer wants the fine level.
  private slotFor(key: string, x: number, z: number) {
    const own = this.fineOwner.indexOf(key);
    if (own >= 0) return own;
    const free = this.fineOwner.indexOf(undefined);
    if (free >= 0) return free;
    const plan = residentPlan(this.half, x, z);
    const far = this.fineOwner.findIndex((k) => k !== undefined && (plan.get(k) ?? 4) > 1);
    if (far < 0) return -1;
    const previous = this.fineOwner[far]!;
    this.queue.evictFine(previous, 3);
    const [i, j] = previous.split(",").map(Number);
    (this.index.image.data as Uint8Array)[4 * (i + j * this.n) + 2] = 0;
    this.index.needsUpdate = true;
    this.fineOwner[far] = undefined;
    return far;
  }
  /**
   * Bake the next page for a viewer at (x, z) recipe metres. `root` is the group the terrain is drawn in; its world
   * matrix carries the tabletop's scale. Returns whether anything was drawn.
   */
  step(renderer: T.WebGLRenderer, root: T.Object3D, x: number, z: number) {
    const job = this.queue.next(x, z);
    if (!job) return false;
    const [i, j] = job.key.split(",").map(Number);
    const fine = job.level === 1;
    const slot = fine ? this.slotFor(job.key, x, z) : i + j * this.n;
    if (slot < 0) return false;
    const size = PAGE_MM / 1000,
      cx = -this.half / 1000 + (i + 0.5) * size,
      cz = -this.half / 1000 + (j + 0.5) * size;
    // Above the page, looking down: right is +X and the image's top is -Z.
    this.local.makeRotationX(-Math.PI / 2).setPosition(cx, 400, cz);
    root.updateMatrixWorld();
    this.camera.matrixWorld.multiplyMatrices(root.matrixWorld, this.local);
    this.camera.matrixWorldInverse.copy(this.camera.matrixWorld).invert();
    // Restore everything a bake touches, as LocalReflection.step does.
    const before = renderer.getRenderTarget(),
      face = renderer.getActiveCubeFace(),
      mip = renderer.getActiveMipmapLevel(),
      xr = renderer.xr.enabled,
      shadows = renderer.shadowMap.enabled,
      clear = renderer.getClearColor(new T.Color()),
      alpha = renderer.getClearAlpha();
    const rt = fine ? this.fine : this.coarse;
    // WebGL rejects a sampled attachment even if the bake branch never reads it.
    const output = fine ? this.uniforms.fine : this.uniforms.coarse;
    const previous = output.value;
    try {
      output.value = null;
      renderer.xr.enabled = false;
      renderer.shadowMap.enabled = false;
      this.uniforms.out.value = true;
      renderer.setRenderTarget(rt, slot);
      renderer.setClearColor(0x000000, 0);
      renderer.clear(true, true, false);
      renderer.render(root, this.camera);
    } finally {
      output.value = previous;
      this.uniforms.out.value = false;
      renderer.setClearColor(clear, alpha);
      renderer.setRenderTarget(before, face, mip);
      renderer.xr.enabled = xr;
      renderer.shadowMap.enabled = shadows;
    }
    if (!this.queue.done(job.key, job.level, job.version)) return true;
    const data = this.index.image.data as Uint8Array,
      q = 4 * (i + j * this.n);
    if (fine) {
      this.fineOwner[slot] = job.key;
      data[q + 2] = slot + 1;
    } else {
      data[q] = (slot + 1) >> 8;
      data[q + 1] = (slot + 1) & 255;
    }
    this.index.needsUpdate = true;
    if (!fine) this.baked++;
    return true;
  }
  dispose() {
    this.uniforms.on.value = false;
    this.uniforms.index.value = this.uniforms.coarse.value = this.uniforms.fine.value = null;
    this.coarse.dispose();
    this.fine.dispose();
    this.index.dispose();
  }
}
