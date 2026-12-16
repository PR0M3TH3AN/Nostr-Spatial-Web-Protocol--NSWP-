/**
 * A world's shader programs, made before its first frame is shown rather than inside it.
 *
 * three.js makes a material's program the first time a frame draws it, and waits there for the driver to finish
 * (three's first-use check, `getProgramInfoLog` and `getShaderInfoLog`). A world's first frame draws nearly everything
 * at once, so it waits for every program together: on BitPortal's Cyberspace arrival, in a made-up headset with the
 * processor slowed four times, that first frame spent 260 to 420 ms inside three's render, all of it compiling
 * (2026-12-15). COMBATRIG, which met the same thing, makes its programs behind its loading screen; this is that, for
 * the kit.
 *
 * `warmPrograms` makes them now. Where the browser compiles on its own threads (`KHR_parallel_shader_compile`, which
 * three's `compileAsync` uses), the page keeps running meanwhile and the wait is spent off the page's thread. Where it
 * doesn't, the wait comes here, at once, instead of in a frame. Either way the first frame finds its programs made.
 *
 *   await warmPrograms(renderer, scene, camera);
 *   renderer.setAnimationLoop(frame);
 *
 * The kit does it itself behind its own veil: a headset session held since arriving (`arriveImmersive`) keeps its
 * quiet room, "Arriving at …", until the world's programs are made, and only then is handed to the world's view
 * (`addViewControls`). A world that hides its own view while it loads calls it before its first frame.
 *
 * It never throws, and it never holds anything up for long: a driver that never says it has finished is waited for
 * `WARM.withinMs` at most, and what it hadn't finished is left to the first frame, as before.
 */
import type * as THREE from "three";
import { labelAtlas, type AtlasRenderer } from "./label-atlas.js";

export const WARM = {
  /** The longest the warm waits for the browser to finish compiling, in ms: past it, the rest is left to the first frame. */
  withinMs: 3000,
} as const;

export interface Warmed {
  /** How many new programs three made. */
  programs: number;
  /** How long it took, in ms. */
  ms: number;
  /** Whether everything was finished in time (false: some were left to the first frame, or three couldn't make them). */
  whole: boolean;
}

/** What the kit reads of a program: its link checked (three's first use), and whether the driver has finished it. */
type ProgramLike = { getUniforms?: () => unknown; isReady?: () => boolean };

/**
 * Make every program `scene` needs, for `camera` (in a headset, the world's own camera: three's headset view takes its
 * layers), before a frame draws it. Resolves when they are made, or after `within` ms at most.
 */
export async function warmPrograms(renderer: THREE.WebGLRenderer, scene: THREE.Object3D, camera: THREE.Camera, within: number = WARM.withinMs): Promise<Warmed> {
  const start = performance.now();
  const before = renderer.info?.programs?.length ?? 0;
  const counted = (whole: boolean): Warmed => ({ programs: Math.max(0, (renderer.info?.programs?.length ?? 0) - before), ms: performance.now() - start, whole });
  // In a session already, its frames are drawing: the first-use check below would stall one of them. The warm is for
  // before the first frame, only.
  if (renderer.xr?.isPresenting) return counted(false);
  let whole = true;
  try {
    // The shared label atlas makes its meshes in the scene's own drawing (label-atlas.ts): put them in now, and their
    // words on their pages, so their program is made here too and nothing of theirs is left to the first frame.
    if ((scene as THREE.Scene).isScene) {
      scene.updateMatrixWorld();
      labelAtlas.frame(renderer as unknown as AtlasRenderer, scene, camera);
    }
    // compileAsync where the browser compiles on its own threads (KHR_parallel_shader_compile): it waits on them. Where
    // it doesn't, compileAsync only adds a wait to the same compile, and three's own question for the extension
    // ("…extension not supported.") lands in the console of every world at load: asked with `has`, which says nothing.
    const parallel = renderer.extensions?.has?.("KHR_parallel_shader_compile") ?? true;
    const made = parallel && typeof renderer.compileAsync === "function" ? renderer.compileAsync(scene, camera) : Promise.resolve(renderer.compile(scene, camera));
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<"late">((done) => (timer = setTimeout(() => done("late"), Math.max(0, within))));
    whole = (await Promise.race([made, late])) !== "late";
    clearTimeout(timer);
  } catch {
    // A material three can't make says so at its first frame, as it always did.
    return counted(false);
  }
  // three's own first-use check, now rather than in the first frame: quick for a program the browser has finished, and
  // the whole wait for one where the browser can't say (no parallel compiling). One still unfinished when the time ran
  // out is left alone: asking would wait for it here.
  const seen = new Set<THREE.Material>();
  scene.traverse((o) => {
    const m = (o as THREE.Object3D & { material?: THREE.Material | THREE.Material[] }).material;
    for (const material of Array.isArray(m) ? m : m ? [m] : []) seen.add(material);
  });
  for (const material of seen) {
    const program = (renderer.properties.get(material) as { currentProgram?: ProgramLike }).currentProgram;
    if (!program) continue;
    if (program.isReady?.() === false) {
      whole = false;
      continue;
    }
    try {
      program.getUniforms?.();
    } catch {
      /* its fault is told at its first frame, as before */
    }
  }
  return counted(whole);
}
