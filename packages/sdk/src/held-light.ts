/**
 * The light of the lamps on held things (held-lamp.ts says which there are, and where): a cone of 45 degrees and 20
 * metres, a bright middle, a faint ring and a soft edge, a cool white that is a little warm at its edge.
 *
 *   createHeldLight({ scene, lamps: kit.lamps });   // once: it follows the scene's drawing by itself
 *
 * - **This visitor's own** throws shadows of everything in the cone, the other visitors and the items as well, though
 *   those throw none in the world's own light. Not of the thing it is on, nor of this visitor's own hands: they are right
 *   at the lens, and would darken half the room.
 * - **Other people's**: the nearest two light, without shadows. The rest show their lens only, which is held-lamp.ts's.
 * - **Off it isn't there**: no light in the scene, no picture of depths, the programs the world had before.
 * - **It is made ready when somebody takes a thing with a lamp**, a program in each picture (lit-ready.ts). Turned on
 *   before that is done, it shines as soon as it is.
 *
 * A world's materials need nothing for it. A world that makes this light in a way of its own (the Forge does) leaves
 * this out.
 */
import * as THREE from "three";
import type { HeldLamp, HeldLamps } from "./held-lamp.js";
import { createLitReady, isLit } from "./lit-ready.js";
import { onSceneFrame, onSceneFrameEnd } from "./scene-frame.js";

/** Metres and radians. */
export const HELD_LIGHT = {
  half: Math.PI / 8,
  far: 20,
  /** Nothing nearer to the lens than this throws a shadow. */
  near: 0.1,
  /** How many of other people's light. */
  others: 2,
  /** Points across the picture of depths: on a computer, and on anything else. */
  depth: { fine: 1024, light: 512 },
} as const;

const step = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** How bright the light is, and its color, `r` of the way from the middle of the cone to its edge. */
export function lampProfile(r: number): [number, number, number] {
  const ring = (r - 0.76) * 18, light = (0.27 + 0.07 * Math.exp(-ring * ring)) * (1 - step(0.82, 1, r)) + 0.88 * Math.exp(-8 * r * r) * (1 - step(0.9, 1, r)), warm = step(0.45, 1, r);
  return [light * (0.93 + 0.07 * warm), light * (0.97 - 0.02 * warm), light * (1 - 0.14 * warm)];
}
/** That, as the small picture three lays into a spotlight. */
function lens(size = 128): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const rgb = lampProfile(Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / (size / 2)), at = 4 * (y * size + x);
      // As a screen counts: a byte has room for the faint edge that way.
      rgb.forEach((v, i) => (data[at + i] = Math.round(255 * Math.pow(Math.min(1, v / 1.15), 1 / 2.2))));
      data[at + 3] = 255;
    }
  const t = new THREE.DataTexture(data, size, size);
  t.colorSpace = THREE.SRGBColorSpace;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export interface CastingBodies {
  /** Lets what throws no shadow throw one, and what a lamp is on throw none, until `back`. */
  lend(lamps: readonly HeldLamp[]): void;
  back(): void;
}
/** What a world knows better than its meshes show. */
export interface CastingRules {
  /** Solid and lit, and still not to be lent a shadow. What throws one in the sun keeps it. */
  leave?(mesh: THREE.Mesh): boolean;
  /** Unlit, and still a solid thing that throws one: a sign's face, a button. */
  also?(mesh: THREE.Mesh): boolean;
  /** What draws its depths, for a shape that is made or cut in its own program. */
  depth?(mesh: THREE.Mesh): THREE.Material | null | undefined;
  /** The lamp's own shadow. Every other light's in the scene is drawn without what is lent. */
  shadow?: object;
}
/** Whether a lamp's light falls on all of it and none goes through. */
export function isSolid(mesh: THREE.Mesh, unlit = false): boolean {
  const all = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  return !!mesh.isMesh && all.length > 0 && all.every((x) => (unlit || isLit(x)) && !x.transparent && x.depthWrite && x.colorWrite);
}
/**
 * Everything solid a lamp lights throws a shadow in it, however the sun's or a room's own light treats it: a world leaves much out of those
 * for what it costs there. `castShadow` of what throws none is turned on for the lamp's own depths and back again. What says `nswpNoLampShadow` in
 * its `userData`, and all that hangs on it, throws none in a lamp's light, whatever it does in the sun's: this visitor's own hands do.
 */
export function castingBodies(scene: THREE.Scene, rules: CastingRules = {}): CastingBodies {
  const lent: THREE.Object3D[] = [];
  /** Those that need something for it: turned on, both their sides drawn, or depths of their own. */
  let bodies: { mesh: THREE.Mesh; turned: boolean; depth: THREE.Material | null }[] = [];
  /** Marked as throwing none in a lamp's light (`nswpNoLampShadow`), itself or by what it hangs on: this visitor's own hands. */
  let marked: THREE.Mesh[] = [];
  const depths: [THREE.Mesh, THREE.Material | undefined][] = [];
  const sides: THREE.Material[] = [];
  /** Of what throws a shadow anyway. Which sides do is said by the material: a shelf made of a wall's must not turn the wall's face on, which would then lie in its own shadow. */
  let theirOwn = new Set<THREE.Material>();
  let looked = -Infinity;
  /** What was gone through, and how many it held, with the last of them: a thing that comes into the scene throws its shadow at once. */
  let held: [THREE.Object3D, number, THREE.Object3D | undefined][] = [];
  const theirs = new WeakSet<object>();
  const back = (): void => {
    for (const o of lent) o.castShadow = !o.castShadow;
    for (const m of sides) m.shadowSide = null;
    for (const [mesh, was] of depths) mesh.customDepthMaterial = was;
    lent.length = sides.length = depths.length = 0;
  };
  const look = (o: THREE.Object3D, none = false): void => {
    none ||= o.userData.nswpNoLampShadow === true;
    const m = o as THREE.Mesh, { shadow } = o as THREE.SpotLight;
    if (rules.shadow && shadow && shadow !== rules.shadow && !theirs.has(shadow)) {
      theirs.add(shadow);
      // three asks for it right before it draws them.
      const s = shadow as unknown as { getFrustum(...view: unknown[]): THREE.Frustum }, { getFrustum } = s;
      s.getFrustum = function (this: unknown, ...view) {
        back();
        return getFrustum.apply(this as typeof s, view);
      };
    }
    if (m.isMesh && none) marked.push(m);
    else if (m.isMesh && !rules.leave?.(m)) {
      const solid = m.castShadow || isSolid(m) || (!!rules.also?.(m) && isSolid(m, true)), depth = (solid && rules.depth?.(m)) || null;
      if (solid && (!m.castShadow || depth)) bodies.push({ mesh: m, turned: !m.castShadow, depth });
      else if (m.castShadow) for (const x of Array.isArray(m.material) ? m.material : [m.material]) theirOwn.add(x);
    }
    if (o.children.length) held.push([o, o.children.length, o.children.at(-1)]);
    for (const c of o.children) look(c, none);
  };
  const same = (): boolean => held.every(([o, n, last]) => o.children.length === n && o.children[n - 1] === last);
  const turn = (o: THREE.Object3D): void => {
    o.castShadow = !o.castShadow;
    lent.push(o);
  };
  return {
    lend(lamps) {
      if (lent.length) return;
      const now = performance.now();
      if (now - looked > 500 || !same()) {
        looked = now;
        bodies = [];
        marked = [];
        held = [];
        theirOwn = new Set();
        look(scene);
      }
      const own = new Set<THREE.Object3D>();
      for (const lamp of lamps) if (lamp.own) lamp.model.traverse((o) => void own.add(o));
      for (const o of own) if (o.castShadow) turn(o);
      for (const o of marked) if (o.castShadow && !own.has(o)) turn(o);
      for (const { mesh, turned, depth } of bodies) {
        if (own.has(mesh)) continue;
        if (turned && !mesh.castShadow) turn(mesh);
        // A blanket or a leaf has no other side that three would draw instead.
        for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) if (m.shadowSide === null && !theirOwn.has(m)) (m.shadowSide = THREE.DoubleSide), sides.push(m);
        if (depth) depths.push([mesh, mesh.customDepthMaterial]), (mesh.customDepthMaterial = depth);
      }
    },
    back,
  };
}

export interface HeldLight {
  /** three's candela, at the middle of the cone. */
  power: number;
  /** Whether this visitor's own would shine at once. */
  readonly ready: boolean;
  dispose(): void;
}
export interface HeldLightOptions {
  scene: THREE.Scene;
  lamps: HeldLamps;
  /** A computer: a finer picture of depths. */
  fine?: boolean;
}
type Kind = "own" | "all" | "off";

/** The lights themselves, made with the first lamp in anyone's hand: a world where nobody holds one has nothing of this. */
function lights(scene: THREE.Scene, lamps: HeldLamps, fine: boolean) {
  const map = lens();
  const make = (own: boolean): THREE.SpotLight => {
    const l = new THREE.SpotLight(0xffffff, 0, HELD_LIGHT.far, HELD_LIGHT.half, own ? 0.02 : 0.6, 2);
    l.name = "held-light";
    l.visible = false;
    l.matrixAutoUpdate = l.target.matrixAutoUpdate = false;
    // They are placed in the picture they are for, after three has worked out where everything is.
    l.updateMatrixWorld = l.target.updateMatrixWorld = () => {};
    if (own) {
      l.map = map;
      l.castShadow = true;
      l.shadow.mapSize.setScalar(fine ? HELD_LIGHT.depth.fine : HELD_LIGHT.depth.light);
      l.shadow.camera.near = HELD_LIGHT.near;
      l.shadow.bias = -0.0004;
      l.shadow.normalBias = 0.012;
    }
    scene.add(l);
    return l;
  };
  const mine = make(true), others = Array.from({ length: HELD_LIGHT.others }, () => make(false)), bodies = castingBodies(scene, { shadow: mine.shadow });
  const show = (kind: Kind | null): void => {
    mine.visible = !!kind;
    for (const l of others) l.visible = kind === "all";
  };
  // three asks for the view's bounds right before it draws it: from there on they cast, and not in the world's lights before it.
  const { shadow } = mine, bounds = shadow.getFrustum;
  shadow.getFrustum = function (this: THREE.SpotLightShadow) {
    bodies.lend(lamps.lamps);
    return bounds.call(this);
  };
  let renderer: THREE.WebGLRenderer | null = null;
  const programs = createLitReady<Kind>(scene, (kind, run) => {
    const { shadowMap } = renderer!, was = [mine.visible, others[0]!.visible, shadowMap.enabled] as const;
    show(kind === "off" ? null : kind);
    if (kind !== "off") shadowMap.enabled = true;
    try { run(); } finally {
      show(was[0] ? (was[1] ? "all" : "own") : null);
      shadowMap.enabled = was[2];
    }
  }, () => lamps.lamps.map((l) => l.model), undefined, "off");
  return {
    mine, others, bodies, show, programs,
    on: (r: THREE.WebGLRenderer) => void (renderer = r),
    dispose() {
      bodies.back();
      programs.dispose();
      for (const l of [mine, ...others]) { l.removeFromParent(); l.dispose(); }
      map.dispose();
    },
  };
}

export function createHeldLight({ scene, lamps, fine = false }: HeldLightOptions): HeldLight {
  let made: ReturnType<typeof lights> | null = null;
  let gone = false;
  let enabled: boolean | null = null;
  lamps.ready = false;
  const light: HeldLight = {
    power: 90,
    get ready() { return !!made?.programs.has("own"); },
    dispose() {
      gone = true;
      made?.dispose();
      made = null;
    },
  };
  const place = (l: THREE.SpotLight, lamp: HeldLamp | undefined, power: number): void => {
    l.intensity = lamp ? power : 0;
    if (!lamp) return;
    l.matrixWorld.setPosition(lamp.at);
    l.target.matrixWorld.setPosition(lamp.at.x + lamp.way.x, lamp.at.y + lamp.way.y, lamp.at.z + lamp.way.z);
  };
  const from = new THREE.Vector3();
  onSceneFrame(scene, (renderer, _scene, camera) => {
    if (gone) return;
    const { xr } = renderer;
    // A picture for a mirror or a thumbnail takes what there is, and nothing is made in it.
    const main = xr.isPresenting ? camera === xr.getCamera() : !renderer.getRenderTarget();
    // One lies near, for the taking: its light is made before it is in hand, and then nothing more until it is.
    const soon = !lamps.lamps.length && main && !light.ready && lamps.nearby(from.setFromMatrixPosition(camera.matrixWorld));
    if (!made && !lamps.lamps.length && !soon) return;
    const { mine, others, bodies, show, programs, on } = (made ??= lights(scene, lamps, fine));
    on(renderer);
    bodies.back();
    lamps.update();
    const own = lamps.lamps.find((l) => l.own), theirs = lamps.lamps.filter((l) => !l.own);
    if (soon) programs.step(renderer, camera, "own");
    else if (!lamps.lamps.length) programs.rest();
    // This visitor's first: another's may come and go.
    else if (main) programs.step(renderer, camera, [...(own ? ["own" as const] : []), ...(theirs.length && !(own && !programs.has("own")) ? ["all" as const] : []), ...(mine.visible ? ["off" as const] : [])]);
    lamps.ready = programs.has("own");
    const lit = theirs.filter((l) => l.on);
    const kind: Kind | null = lit.length && programs.has("all") ? "all" : own?.on && programs.has("own") ? "own" : null;
    show(kind);
    if (!kind) return;
    from.setFromMatrixPosition(camera.matrixWorld);
    lit.sort((a, b) => a.at.distanceToSquared(from) - b.at.distanceToSquared(from));
    // The brightest the small picture holds is 1.15.
    place(mine, own?.on ? own : undefined, light.power * 1.15);
    mine.shadow.autoUpdate = !!own?.on;
    others.forEach((l, i) => place(l, lit[i], light.power * 0.32));
    if (!renderer.shadowMap.enabled) {
      enabled = false;
      renderer.shadowMap.enabled = true;
    }
  });
  onSceneFrameEnd(scene, (renderer) => {
    made?.bodies.back();
    if (enabled === null) return;
    renderer.shadowMap.enabled = enabled;
    enabled = null;
  });
  return light;
}
