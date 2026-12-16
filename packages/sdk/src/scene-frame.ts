/**
 * Work done each time a scene is drawn, after three has worked out where everything is and before it chooses what to
 * draw: three's `scene.onBeforeRender`, shared. The label atlas and the doors' shared draws (`door-batch.ts`) each
 * gather what is to be drawn there; with one hook a scene, neither takes the other's place, and a world's own
 * `scene.onBeforeRender`, set before or after, is kept and called first.
 */
import type * as THREE from "three";

/** What three hands `onBeforeRender`: the renderer, the scene and the camera drawing it. */
export type SceneFrame = (renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) => void;

const hooked = new WeakMap<THREE.Scene, SceneFrame[]>();

/** Calls `run` each time `scene` is drawn (once a scene for the same `run`). */
export function onSceneFrame(scene: THREE.Scene, run: SceneFrame): void {
  let runs = hooked.get(scene);
  if (!runs) {
    const list: SceneFrame[] = [];
    runs = list;
    hooked.set(scene, list);
    let own = scene.onBeforeRender;
    const fire = function (this: THREE.Scene, ...args: Parameters<THREE.Scene["onBeforeRender"]>) {
      own.apply(this, args);
      for (const r of list) r(args[0], scene, args[2]);
    };
    Object.defineProperty(scene, "onBeforeRender", {
      configurable: true,
      enumerable: true,
      get: () => fire,
      set: (fn: THREE.Scene["onBeforeRender"]) => {
        own = fn;
      },
    });
  }
  if (!runs.includes(run)) runs.push(run);
}

const ended = new WeakMap<THREE.Scene, SceneFrame[]>();

/**
 * Calls `run` each time `scene` has been drawn (three's `scene.onAfterRender`, shared the same way): to put back what
 * was changed for that drawing only. A world's own `onAfterRender` is kept and called first.
 */
export function onSceneFrameEnd(scene: THREE.Scene, run: SceneFrame): void {
  let runs = ended.get(scene);
  if (!runs) {
    const list: SceneFrame[] = [];
    runs = list;
    ended.set(scene, list);
    let own = scene.onAfterRender;
    const fire = function (this: THREE.Scene, ...args: Parameters<THREE.Scene["onAfterRender"]>) {
      own.apply(this, args);
      for (const r of list) r(args[0], scene, args[2]);
    };
    Object.defineProperty(scene, "onAfterRender", {
      configurable: true,
      enumerable: true,
      get: () => fire,
      set: (fn: THREE.Scene["onAfterRender"]) => {
        own = fn;
      },
    });
  }
  if (!runs.includes(run)) runs.push(run);
}
