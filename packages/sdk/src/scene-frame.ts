/**
 * Work done each time a scene is drawn, after three has worked out where everything is and before it chooses what to
 * draw: three's `scene.onBeforeRender`, shared. The label atlas and the doors' shared draws (`door-batch.ts`) each
 * gather what is to be drawn there; with one hook a scene, neither takes the other's place, and a world's own
 * `scene.onBeforeRender`, set before or after, chained onto the hook or not, is kept and called first.
 */
import type * as THREE from "three";

/** What three hands `onBeforeRender`: the renderer, the scene and the camera drawing it. */
export type SceneFrame = (renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) => void;

const hooked = new WeakMap<THREE.Scene, SceneFrame[]>();
/** How many of a world's own functions a scene keeps (each it was handed, newest last); past that the oldest go. */
const KEPT_MOST = 64;

/**
 * Calls `run` each time `scene` is drawn (once a scene for the same `run`).
 *
 * The scene's `onBeforeRender` becomes one function, `fire`, for good: what a world sets there is kept, not put in its
 * place. A world that chains the usual way (`const previous = scene.onBeforeRender; scene.onBeforeRender =
 * function (...a) { …; previous.apply(this, a); }`) takes `fire` as its previous: so every function it is handed is
 * kept, newest last, and `fire` calls the newest, then, each time it is called again within that, the next older one,
 * down to three's own. The kit's own work runs once, after them. A plain overwrite still keeps the kit's work, and
 * what it overwrote is never called. Handed `fire` itself (a world putting its previous back), the newest goes.
 * (0.166.0 called the newest again and again, each calling `fire`: the stack ran out inside an XR frame, and three's
 * XR loop asked for no other frame. COMBATRIG's, the worlds session, 2026-12-16.)
 */
export function onSceneFrame(scene: THREE.Scene, run: SceneFrame): void {
  let runs = hooked.get(scene);
  if (!runs) {
    const list: SceneFrame[] = [];
    runs = list;
    hooked.set(scene, list);
    const owns: THREE.Scene["onBeforeRender"][] = [scene.onBeforeRender];
    let depth = 0;
    const fire = function (this: THREE.Scene, ...args: Parameters<THREE.Scene["onBeforeRender"]>) {
      if (depth > 0) {
        // Called again from within a world's own: the next older of the world's, or nothing past the oldest.
        const older = owns[owns.length - 1 - depth];
        if (!older) return;
        const was = depth;
        depth = was + 1;
        try {
          older.apply(this, args);
        } finally {
          depth = was;
        }
        return;
      }
      depth = 1;
      try {
        owns[owns.length - 1]!.apply(this, args);
      } finally {
        depth = 0;
      }
      for (const r of list) r(args[0], scene, args[2]);
    };
    Object.defineProperty(scene, "onBeforeRender", {
      configurable: true,
      enumerable: true,
      get: () => fire,
      set: (fn: THREE.Scene["onBeforeRender"]) => {
        if (fn === fire) {
          if (owns.length > 1) owns.pop();
          return;
        }
        owns.push(fn);
        if (owns.length > KEPT_MOST) owns.shift();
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
