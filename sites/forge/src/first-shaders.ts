import type * as T from "three";
import { holdUntilWarm } from "nswp-sdk/three";

type Program = { isReady?: () => boolean; getUniforms?: () => unknown };
type Drawn = T.Mesh & { isInstancedMesh?: boolean; isSkinnedMesh?: boolean; instanceColor?: unknown };
/** The longest a finished world waits for its shaders. What isn't made by then is made in its first picture, as before. */
export const SHADERS_WITHIN = 3000;
/** How long the page works on them before it lets a picture through. A single shader can take longer. */
const SLICE = 8;

/**
 * What may have no corner at all in most worlds, and a large shader all the same: the pieces on the walls of rooms, the walls traced
 * by hand. Its shader is left out while that is so. Such a thing calls `shaped` whenever it has been filled. Only for a thing that
 * does: what else is empty on arrival has its shader made beforehand, as ever. Made while it has no normals either, the shader was
 * three's flat one, which the filled thing never took. The number drawn is no sign: that can be none for now.
 */
const mayStayEmpty = new WeakMap<T.Object3D, "ready" | "left out">();
export function emptyAtFirst<M extends T.Mesh>(mesh: M): M { mayStayEmpty.set(mesh, "ready"); return mesh; }
function leaveOut(mesh: T.Mesh) {
  if (!mayStayEmpty.has(mesh) || mesh.geometry.getAttribute("position")?.count) return false;
  mayStayEmpty.set(mesh, "left out");
  return true;
}
/** It has its first corners: it shows as soon as its shader is made, between pictures. */
export function shaped(mesh: T.Mesh, hold: (o: T.Object3D) => void = holdUntilWarm) {
  if (mayStayEmpty.get(mesh) !== "left out" || !mesh.geometry.getAttribute("position")?.count) return;
  mayStayEmpty.set(mesh, "ready");
  hold(mesh);
}
/** Whether it has its corners and waits for its shader: until then it is in no picture, no shadow and no reflection. */
export const waiting = (mesh: T.Mesh) => !!Object.getOwnPropertyDescriptor(mesh, "visible")?.get;

/**
 * Make the shaders of a world that is in place but not on show yet, one after another with pictures between, so that its
 * first picture doesn't stand still for all of them. `world` is hidden meanwhile. `light` sets the shadows as for a
 * picture that shows it: a shader for a world without them is another one. The kit's `holdUntilWarm` is for a
 * thing without lights, and for browsers that make shaders beside the page: three counts only the lights that show, and
 * the Forge's sun and lamps belong to the world.
 */
export async function firstShaders(renderer: T.WebGLRenderer, world: T.Object3D, camera: T.Camera, scene: T.Scene, light: () => void, frame: () => Promise<void>, within = SHADERS_WITHIN) {
  const shown = world.visible, end = performance.now() + within, kinds = new Map<string, Drawn>();
  // three makes another shader for the same material on another kind of thing.
  world.traverse((o) => {
    const m = o as Drawn, material = m.material;
    if (material && !Array.isArray(material) && !leaveOut(m))
      kinds.set([material.uuid, o.type, !!m.isInstancedMesh, !!m.instanceColor, !!m.isSkinnedMesh, m.receiveShadow, Object.keys(m.geometry?.attributes ?? {})].join(), m);
  });
  const programs = new Set<Program>();
  let slice = performance.now();
  const pause = async (wait = false) => {
    if (wait || performance.now() - slice >= SLICE) {
      await new Promise((r) => setTimeout(r, wait ? 10 : 0));
      slice = performance.now();
    }
    return performance.now() < end;
  };
  world.visible = false;
  try {
    // The next picture's own work puts the fog in, and the weather.
    await frame();
    for (const thing of kinds.values()) {
      // Only this one, not what hangs on it; and with the world's lights, which three takes from what shows.
      const alone = { traverse: (f: (o: T.Object3D) => void) => f(thing), traverseVisible: () => {} } as unknown as T.Object3D;
      world.visible = true;
      try {
        light();
        renderer.compile(alone, camera, scene);
      } catch { /* said in the first picture */ }
      world.visible = false;
      const program = (renderer.properties.get(thing.material) as { currentProgram?: Program }).currentProgram;
      if (program) programs.add(program);
      if (!await pause()) return programs.size;
    }
    // Asked for now, the first one would hold the page up for all of them. The graphics side says when it got this far.
    const gl = renderer.getContext() as WebGL2RenderingContext, sent = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (sent) {
      gl.flush();
      while (!gl.isContextLost() && gl.getSyncParameter(sent, gl.SYNC_STATUS) !== gl.SIGNALED)
        if (!await pause(true)) return programs.size;
      gl.deleteSync(sent);
    }
    for (const program of programs) {
      while (program.isReady?.() === false) if (!await pause(true)) return programs.size;
      // three's own look at a finished shader. Where the browser makes none beside the page, it is made here.
      try { program.getUniforms?.(); } catch { /* said in the first picture */ }
      if (!await pause()) break;
    }
    return programs.size;
  } finally {
    world.visible = shown;
  }
}

/**
 * A world on show is about to have more lamps, and three makes every shader anew for another number of lights. Made here
 * beforehand, one in a picture. A single one can't be split: it takes as long as it takes.
 */
export function* warmLights(renderer: T.WebGLRenderer, world: T.Object3D, camera: T.Camera, scene: T.Scene, extra: readonly T.Light[]) {
  const kinds = new Map<string, Drawn>();
  world.traverse((o) => {
    const m = o as Drawn, material = m.material;
    if (material && !Array.isArray(material) && (material as T.Material & { lights?: boolean }).type !== "MeshBasicMaterial" && !leaveOut(m))
      kinds.set([material.uuid, o.type, !!m.isInstancedMesh, !!m.instanceColor, !!m.isSkinnedMesh, m.receiveShadow, Object.keys(m.geometry?.attributes ?? {})].join(), m);
  });
  yield;
  for (const thing of kinds.values()) {
    const alone = { traverse: (f: (o: T.Object3D) => void) => f(thing), traverseVisible: (f: (o: T.Object3D) => void) => extra.forEach(f) } as unknown as T.Object3D;
    try { renderer.compile(alone, camera, scene); } catch { /* said in the picture that shows it */ }
    yield;
  }
}
