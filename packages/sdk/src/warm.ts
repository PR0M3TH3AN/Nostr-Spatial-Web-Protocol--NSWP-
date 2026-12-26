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
 * While that quiet room is up the programs are made a few at a time, with a frame of it between (`pauseForStars`): on a
 * headset whose browser can't compile on its own threads, all of them at once held the stars still for as long.
 *
 * It never throws, and it never holds anything up for long: a driver that never says it has finished is waited for
 * `WARM.withinMs` at most, and what it hadn't finished is left to the first frame, as before.
 */
import type * as THREE from "three";
import { pauseForStars, starsHeld } from "./arrive.js";
import { labelAtlas, type AtlasRenderer } from "./label-atlas.js";
import { noteWorld } from "./noted.js";
import { onSceneFrame, sceneFrames, type SceneFrame } from "./scene-frame.js";

export const WARM = {
  /** The longest the warm waits for the browser to finish compiling, in ms: past it, the rest is left to the first frame. */
  withinMs: 3000,
  /**
   * The longest `holdUntilWarm` keeps the held hands and controllers undrawn, in ms. A visitor entering a headset who
   * sees no hands reads it as broken, so past this they are shown and the rest of their programs is made in a frame.
   */
  handsWithinMs: 150,
  /**
   * The longest `holdUntilWarm` keeps a hall's doorways, each kind of the doors' shared draws (veils, lights, frames)
   * and a door's offer tiles undrawn, in ms: a visitor looks at the hall first, and bare doors for half a second (81 to
   * 473 ms at a Quest's speed, uncapped) read as broken. Past it they are shown, and what three hadn't finished is made
   * in a frame: a shorter hitch than before, the browser having compiled for this long already.
   */
  doorsWithinMs: 200,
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
  if (starsHeld()) {
    // The way in and the world's own start both ask behind the stars: one after the other, never the same work twice.
    const before = warming.get(scene) ?? Promise.resolve();
    let last = true;
    const mine = before.then(async () => void (last = renderer.xr?.isPresenting ? false : await warmInPieces(renderer, scene, camera, within)));
    warming.set(scene, mine);
    await mine;
    noteWorld("open", { step: "shaders", result: last ? "ok" : "slow", ms: performance.now() - start });
    return counted(last);
  }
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
    noteWorld("open", { step: "shaders", result: "failed", ms: performance.now() - start });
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
  noteWorld("open", { step: "shaders", result: whole ? "ok" : "slow", ms: performance.now() - start });
  return counted(whole);
}

// ---- In pieces, while the stars are up.

const warming = new WeakMap<THREE.Object3D, Promise<void>>();
/** What was warmed already, so a second ask makes only what came since. */
const warmedHere = new WeakSet<THREE.Object3D>();
/**
 * How much is given to three at a time: so many new programs, or so many things in all. Each time three walks the whole
 * scene for its lights, so not one thing at a time.
 */
const PIECE = { programs: 6, things: 24 } as const;
let piecesMade = 0;
let piecesMs = 0;
/** For tests and trials: how many pieces were given to three behind the stars, and what they took together, in ms. */
export const warmedInPieces = (): { pieces: number; ms: number } => ({ pieces: piecesMade, ms: Math.round(piecesMs) });
/** How a thing is drawn, where that alone gives its material another program. */
const wayOf = (o: Drawn): string => {
  const x = o as Drawn & { isInstancedMesh?: boolean; instanceColor?: unknown; isBatchedMesh?: boolean; isSkinnedMesh?: boolean; geometry?: THREE.BufferGeometry };
  return [x.isInstancedMesh && (x.instanceColor ? "many, coloured" : "many"), x.isBatchedMesh && "batch", x.isSkinnedMesh && "skin", x.receiveShadow && "shadow", x.geometry?.morphAttributes && Object.keys(x.geometry.morphAttributes).length > 0 && "morph"].filter(Boolean).join(" ");
};

/** Every program of `scene`, a few at a time. True when they are all made; it never throws. */
async function warmInPieces(renderer: THREE.WebGLRenderer, scene: THREE.Object3D, camera: THREE.Camera, within: number): Promise<boolean> {
  let whole = true;
  const parallel = renderer.extensions?.has?.("KHR_parallel_shader_compile") ?? true;
  const until = performance.now() + Math.max(0, within);
  // All a material has: drawn plain and in many copies, say, it has a program for each.
  const check = (material: THREE.Material): boolean => {
    const { programs, currentProgram } = renderer.properties.get(material) as { programs?: Map<string, ProgramLike>; currentProgram?: ProgramLike };
    const all = programs?.size ? [...programs.values()] : currentProgram ? [currentProgram] : [];
    if (all.some((p) => p.isReady?.() === false)) return false;
    for (const program of all) {
      try {
        program.getUniforms?.();
      } catch {
        /* its fault is told at its first frame, as before */
      }
    }
    return true;
  };
  try {
    await pauseForStars();
    if ((scene as THREE.Scene).isScene && !warmedHere.has(scene)) {
      warmedHere.add(scene);
      scene.updateMatrixWorld();
      labelAtlas.frame(renderer as unknown as AtlasRenderer, scene, camera);
      await pauseForStars();
      // What the kit makes as a scene is drawn (its doors' shared shapes, their pictures), made now, and what is put back
      // after a drawing put back. In one go: between the two the scene is as for a drawing, and nobody else may see it so.
      const { before, after } = sceneFrames(scene as THREE.Scene);
      for (const run of [...before, ...after]) {
        try {
          run(renderer, scene as THREE.Scene, camera);
        } catch {
          /* it says so at its first frame; the programs are made all the same */
        }
      }
      await pauseForStars();
    }
    const things: Drawn[] = [];
    scene.traverse((o) => {
      if (materialsOf(o as Drawn).length && !warmedHere.has(o)) things.push(o as Drawn);
    });
    const seen = new Map<THREE.Material, Set<string>>();
    // With nobody else to compile them, a piece ends at its first new program: the graphics are worked through in order,
    // so of several given over together the first would be waited for as long as all of them.
    const most = parallel ? PIECE.programs : 1;
    for (let i = 0; i < things.length; ) {
      const some: Drawn[] = [];
      const fresh = new Set<THREE.Material>();
      for (let made = 0; i < things.length && made < most && some.length < PIECE.things; i++) {
        const o = things[i]!;
        const way = wayOf(o);
        some.push(o);
        for (const material of materialsOf(o)) {
          const ways = seen.get(material) ?? new Set<string>();
          seen.set(material, ways);
          if (ways.has(way)) continue;
          ways.add(way);
          fresh.add(material);
          made++;
        }
      }
      // three compiles what a walk through its first argument meets, in the light of the scene: here, these few.
      const piece = { traverse: (fn: (o: THREE.Object3D) => void) => some.forEach(fn), traverseVisible: () => {} } as unknown as THREE.Object3D;
      const from = performance.now();
      renderer.compile(piece, camera, scene as THREE.Scene);
      for (const o of some) warmedHere.add(o);
      // With nobody else to compile it, the wait is here.
      if (!parallel) for (const material of fresh) check(material);
      piecesMade++;
      piecesMs += performance.now() - from;
      await pauseForStars();
    }
    if (parallel) {
      for (const material of seen.keys()) {
        while (!check(material)) {
          if (performance.now() >= until) {
            whole = false;
            break;
          }
          await new Promise((next) => setTimeout(next, 10));
        }
        await pauseForStars();
      }
    }
    // The pictures they are drawn with, sent up one by one: else the first frame sends them all. Those there is no time
    // left for are the frames': nobody is kept behind the stars by a world with many large ones.
    const pictures = new Set<THREE.Texture>();
    for (const o of things) for (const material of materialsOf(o)) if (seenFrom(o, scene)) picturesOf(material, pictures);
    for (const picture of pictures) {
      if (renderer.xr?.isPresenting || performance.now() >= until) break;
      renderer.initTexture(picture);
      await pauseForStars();
    }
  } catch {
    return false;
  }
  return whole;
}

const seenFrom = (o: THREE.Object3D, top: THREE.Object3D): boolean => {
  for (let at: THREE.Object3D | null = o; at && at !== top; at = at.parent) if (!at.visible) return false;
  return true;
};

/** The pictures a material is drawn with that are here already: not one still loading, a film, or one drawn by the page. */
function picturesOf(material: THREE.Material, into: Set<THREE.Texture>): void {
  const add = (v: unknown) => {
    const t = v as (THREE.Texture & { isVideoTexture?: boolean; isRenderTargetTexture?: boolean }) | null;
    if (!t?.isTexture || t.isVideoTexture || t.isRenderTargetTexture || !(t.version > 0)) return;
    const image = t.image as { complete?: boolean } | null | undefined;
    if (image && image.complete !== false) into.add(t);
  };
  for (const v of Object.values(material)) if (v && typeof v === "object") add(v);
  const { uniforms } = material as THREE.ShaderMaterial;
  if (uniforms) for (const u of Object.values(uniforms)) add(u?.value);
}

type Drawn = THREE.Object3D & { material?: THREE.Material | THREE.Material[]; isMesh?: boolean; isPoints?: boolean; isLine?: boolean; isSprite?: boolean };
const materialsOf = (o: Drawn): THREE.Material[] =>
  !(o.isMesh || o.isPoints || o.isLine || o.isSprite) || !o.material ? [] : Array.isArray(o.material) ? o.material.filter(Boolean) : [o.material];

// ---- Held until warm: what the kit adds after the warm, shown once its programs are made, not made inside a frame.

/**
 * What a scene gains after `warmPrograms` (a hall's doorways as they arrive, the doors' shared draws, a door's offer
 * tiles, the held hands and controllers on entering a headset) was made inside a frame: on BitPortal's Cyberspace, 13
 * programs and 58 to 133 ms of waiting in the first seconds, made-up Quest 3 at a quarter speed (the performance
 * session, 2026-12-16). `holdUntilWarm` keeps such a thing undrawn until its programs are made: at the next frame of
 * its scene, before three chooses what to draw, it is shown at once if every material in it already has its program;
 * otherwise three makes them between frames (`compileAsync`, the scene's own lights and fog, on the browser's own
 * threads), and it is shown when they are done. Where the browser can't compile on its own threads it is shown at once,
 * as before: the wait would be the page's either way. Never held longer than `withinMs` (`WARM.withinMs` unless given:
 * the kit's held hands and controllers take `WARM.handsWithinMs`).
 *
 * Held, its `visible` reads false; what its owner sets meanwhile is kept and given back when it is shown. For the kit's
 * own objects, and a world's that it adds once its world is standing.
 */
export function holdUntilWarm(object: THREE.Object3D, o: { withinMs?: number } = {}): void {
  if (held.has(object)) return;
  const own = Object.getOwnPropertyDescriptor(object, "visible");
  // Only a plain `visible` (three's own) is taken over: one a world made its own accessor is left alone.
  if (own && !("value" in own)) return;
  const within = Math.max(0, o.withinMs ?? WARM.withinMs);
  const hold: Held = { object, wanted: object.visible !== false, warming: false, cap: null, until: performance.now() + within };
  held.set(object, hold);
  hold.cap = setTimeout(() => release(hold), within);
  Object.defineProperty(object, "visible", {
    configurable: true,
    enumerable: true,
    get: () => false,
    set: (v: boolean) => void (hold.wanted = v),
  });
  look();
  // Added to its scene in the same task (the doors' shared draws are, in a frame): found as that task ends.
  queueMicrotask(look);
  timer ??= setInterval(look, 50);
}

/** For tests and trials: how many things are held now. */
export function heldUntilWarm(): number {
  return held.size;
}

interface Held {
  object: THREE.Object3D;
  wanted: boolean;
  warming: boolean;
  cap: ReturnType<typeof setTimeout> | null;
  /** When it is shown whatever three is doing: read at each frame too, since a timer can wait behind a long task. */
  until: number;
}
const held = new Map<THREE.Object3D, Held>();
let timer: ReturnType<typeof setInterval> | null = null;
const hooked = new WeakSet<THREE.Scene>();

const sceneHolding = (o: THREE.Object3D): THREE.Scene | null => {
  let top = o;
  while (top.parent) top = top.parent;
  return (top as THREE.Scene).isScene ? (top as THREE.Scene) : null;
};
const release = (hold: Held): void => {
  if (held.get(hold.object) !== hold) return;
  held.delete(hold.object);
  if (hold.cap) clearTimeout(hold.cap);
  delete (hold.object as { visible?: boolean }).visible;
  hold.object.visible = hold.wanted;
  if (!held.size && timer) {
    clearInterval(timer);
    timer = null;
  }
};
/** While anything is held, twenty times a second: a scene something held stands in is watched. */
const look = (): void => {
  for (const hold of held.values()) {
    const scene = sceneHolding(hold.object);
    if (scene && !hooked.has(scene)) {
      hooked.add(scene);
      onSceneFrame(scene, pump);
    }
  }
};
const materialsIn = (o: THREE.Object3D): THREE.Material[] => {
  const seen = new Set<THREE.Material>();
  o.traverse((x) => {
    const m = (x as THREE.Object3D & { material?: THREE.Material | THREE.Material[] }).material;
    if (!((x as THREE.Mesh).isMesh || (x as THREE.Points).isPoints || (x as THREE.Line).isLine || (x as THREE.Sprite).isSprite)) return;
    for (const material of Array.isArray(m) ? m : m ? [m] : []) seen.add(material);
  });
  return [...seen];
};
const programOf = (renderer: THREE.WebGLRenderer, m: THREE.Material): ProgramLike | undefined =>
  (renderer.properties.get(m) as { currentProgram?: ProgramLike }).currentProgram;
/** Each frame of a scene something held stands in, before three chooses what to draw. */
const pump: SceneFrame = (renderer, scene, camera) => {
  if (!held.size) return;
  const r = renderer;
  for (const hold of [...held.values()]) {
    if (sceneHolding(hold.object) !== scene) continue;
    if (performance.now() >= hold.until) {
      release(hold);
      continue;
    }
    if (hold.warming) continue;
    const materials = materialsIn(hold.object);
    const unmade = materials.filter((m) => !programOf(r, m));
    const parallel = r.extensions?.has?.("KHR_parallel_shader_compile") ?? false;
    if (!unmade.length || !parallel || typeof r.compileAsync !== "function") {
      release(hold);
      continue;
    }
    hold.warming = true;
    // Never inside three's drawing: from the frame's end.
    setTimeout(() => {
      if (held.get(hold.object) !== hold) return;
      let made: Promise<unknown>;
      try {
        made = r.compileAsync(hold.object, camera, scene);
      } catch {
        return release(hold);
      }
      made
        .then(() => {
          // three's first-use check, quick now the browser has finished: so the frame that shows it doesn't ask.
          for (const m of materials) {
            const program = programOf(r, m);
            if (!program || program.isReady?.() === false) continue;
            try {
              program.getUniforms?.();
            } catch {
              /* told at its first frame, as before */
            }
          }
        })
        .catch(() => {})
        .finally(() => release(hold));
    }, 0);
  }
};
