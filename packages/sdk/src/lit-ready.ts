/**
 * The programs for one light more, made before it shines. three gives every lit material another program when the number
 * of lights in the scene changes, all of them in the picture that first shows the new light: that picture then takes as
 * long as an arrival. This makes them beside the ones in use, one in a picture, and three keeps both, so turning the
 * light on and off afterwards makes nothing.
 *
 * Used by the lights on held things (held-light.ts, and the Forge's own).
 */
import * as THREE from "three";

type Program = { isReady?: () => boolean; getUniforms?: () => unknown };
type Drawn = THREE.Mesh & { isInstancedMesh?: boolean; instanceColor?: unknown; isSkinnedMesh?: boolean };

const quiet = (): void => {};
/** What a picture may spend on it, in ms, besides one new program. */
const SHARE_MS = 1.5;
/** Whether light falls on it: what has another program for another number of lights. */
export const isLit = (m: THREE.Material): boolean => {
  const k = m as unknown as Record<string, boolean>;
  return !!(k.isMeshLambertMaterial || k.isMeshStandardMaterial || k.isMeshPhongMaterial || k.isMeshToonMaterial || k.lights);
};
const materialsOf = (m: THREE.Mesh): THREE.Material[] => (Array.isArray(m.material) ? m.material : [m.material]).filter(Boolean);

/** Things with the same of this share a program for their depths: all that three looks at when it picks one. */
const depthOf = (m: Drawn, material: THREE.Material, own?: THREE.Material | null): string => {
  const { alphaMap, map, displacementMap } = material as THREE.MeshStandardMaterial, { morphAttributes: morph, attributes } = m.geometry;
  const cut = material.alphaTest > 0 || material.alphaToCoverage;
  return [
    !!m.isInstancedMesh, !!m.instanceColor, !!m.isSkinnedMesh, !!(m as THREE.Mesh & { isBatchedMesh?: boolean }).isBatchedMesh, (own ?? m.customDepthMaterial)?.uuid,
    material.shadowSide ?? material.side, cut, !!alphaMap && alphaMap.channel, !!map && [map.channel, map.colorSpace], !!displacementMap,
    Object.keys(morph).map((k) => k + morph[k as "position"]?.length), attributes.color?.itemSize, !!attributes.tangent,
  ].join();
};

export interface LitReady<Kind extends string> {
  /** Whether the light of this kind can shine without anything being made for it. */
  has(kind: Kind): boolean;
  /** Prioritize a late model or a normally hidden effect over the scene scan. */
  prime(mesh: THREE.Mesh, kind: Kind): void;
  primeStep(renderer: THREE.WebGLRenderer, camera: THREE.Camera): void;
  /**
   * A little more of it: call once a picture, inside the scene's own `onBeforeRender` or right before it is drawn. Of several kinds the
   * first that isn't ready goes first, and once all are, each is looked at again when something new was drawn. While a light shines,
   * `usual` is one of them: what comes into the scene then would otherwise be made in the picture the light goes out in.
   */
  step(renderer: THREE.WebGLRenderer, camera: THREE.Camera, kinds: Kind | readonly Kind[]): void;
  /** Nobody holds a light now: what is half done is left. What is made stays made. */
  rest(): void;
  /** For a trial: the parts that took a millisecond or more. */
  readonly slow: { kind: Kind; ms: number }[];
  dispose(): void;
}

/**
 * `lit` runs what it is given with the lights as they stand while the new one shines, and puts them back. `unseen`: what
 * comes into the picture with the light and had none yet, like the glow in a lens. `depth`: what draws a mesh's depths
 * while the light shines, where that is something else than usual (`castingBodies`). `usual`: the kind that is the scene with none of
 * these lights, whose programs three makes itself, but for what comes while one shines.
 */
export function createLitReady<Kind extends string>(scene: THREE.Scene, lit: (kind: Kind, run: () => void) => void, unseen: () => readonly THREE.Object3D[] = () => [], depth?: (mesh: THREE.Mesh) => THREE.Material | null | undefined, usual?: Kind): LitReady<Kind> {
  /** For each kind, the programs that have their other one: a material may change its own, and then needs another again. */
  const ready = new Map<Kind, WeakSet<Program>>();
  const done = new Set<Kind>();
  /** For each kind, what has its program for depths: a thing that comes later, or gets its colors then, may need another. */
  const deep = new Map<Kind, Set<string>>();
  const tried = new WeakSet<THREE.Object3D>();
  const slow: { kind: Kind; ms: number }[] = [];
  let work: { kind: Kind; steps: Generator<void, void> } | null = null;
  /** For each kind, what had been drawn when the scene was last gone through for it, and which look that was. */
  const looked = new Map<Kind, { had: string | undefined; look: number }>();
  let looks = 0, rests = 0;
  /** Made, and not yet drawn with where nobody looks: still to do where the work was left half done. */
  const owed = new Map<Kind, Map<Program, Drawn>>();
  /** What changes whenever something new is drawn. Undefined where that can't be told: then it is looked at again and again. */
  const drawnSoFar = (renderer: THREE.WebGLRenderer): string | undefined => {
    const { programs, memory } = (renderer.info ?? {}) as Partial<THREE.WebGLInfo>;
    if (!programs || !memory) return undefined;
    let is = `${programs.length} ${(programs.at(-1) as { id?: number } | undefined)?.id} ${memory.geometries}`;
    for (const o of unseen()) is += ` ${o.id}`;
    return is;
  };
  // A render state of its own: three would otherwise forget the lights of the picture it is about to draw.
  const stand = Object.create(scene) as THREE.Scene;
  let blank: THREE.WebGLRenderTarget | null = null;
  const doubles = new Map<THREE.Light, THREE.SpotLight>();
  /** A light with a shadow is stood in for by one with a picture of a single point: its own picture is left alone. */
  const double = (light: THREE.Light): THREE.SpotLight => {
    let d = doubles.get(light);
    if (!d) {
      d = new (light.constructor as new () => THREE.SpotLight)();
      d.castShadow = true;
      d.shadow.mapSize.set(1, 1);
      doubles.set(light, d);
    }
    const { map } = light as THREE.SpotLight;
    if (map) d.map = map;
    return d;
  };
  const shining = (): THREE.Light[] => {
    const lights: THREE.Light[] = [];
    scene.traverseVisible((o) => void ((o as THREE.Light).isLight && lights.push(o as THREE.Light)));
    return lights;
  };
  /** One stage for all: three keeps the number of lights with it from one drawing to the next. */
  const stage = new THREE.Scene();
  stage.matrixWorldAutoUpdate = false;
  /**
   * Draws the depths of one thing where nobody looks: three makes the programs for that only by doing it. It draws the
   * depths before it counts the picture's lights, so their programs are named by the lights of the picture before. So
   * first the lights as they are, then twice as they will be: the first picture of the new light, and every one after.
   * And once more with both its sides, which is how a thing is drawn that throws its shadow in this light alone (`castingBodies`).
   */
  const rehearse = (renderer: THREE.WebGLRenderer, mesh: Drawn, plain: THREE.Light[], own?: THREE.Material | null): void => {
    const layers = new THREE.Layers();
    layers.set(30);
    const none = { value: quiet };
    const proxy = Object.create(mesh, {
      ...(own && { customDepthMaterial: { value: own } }),
      children: { value: [] }, castShadow: { value: true }, visible: { value: true }, frustumCulled: { value: false }, layers: { value: layers },
      onBeforeRender: none, onAfterRender: none, onAfterShadow: none,
      // three doesn't look for another program for depths when only the lights have changed. This makes it look.
      onBeforeShadow: { value: (...a: unknown[]) => void ((a[5] as THREE.Material).needsUpdate = true) },
      ...(mesh.isInstancedMesh && { count: { value: 0 } }),
    }) as THREE.Mesh;
    const lights = shining();
    let drawn = false;
    const actors = [proxy, ...lights.map((l) => {
      if (!l.castShadow) return l;
      const d = double(l);
      // One of them draws it, the others only have to be counted.
      const draws = !drawn && !(l as THREE.PointLight).isPointLight;
      drawn ||= draws;
      d.shadow.camera.layers.set(draws ? 30 : 31);
      return d;
    })];
    // Sees every light, or three draws no depths at all, and not the thing: only its depths are wanted.
    const eye = new THREE.PerspectiveCamera();
    eye.layers.enableAll();
    eye.layers.disable(30);
    const { xr, shadowMap } = renderer;
    const kept = [xr.enabled, shadowMap.enabled, shadowMap.autoUpdate] as const, turned: THREE.Material[] = [];
    const target = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), level = renderer.getActiveMipmapLevel();
    xr.enabled = false;
    shadowMap.enabled = shadowMap.autoUpdate = true;
    try {
      renderer.setRenderTarget((blank ??= new THREE.WebGLRenderTarget(1, 1)));
      const draw = (): void => {
        for (const children of [plain, actors, actors]) {
          stage.children = children;
          for (const d of doubles.values()) d.shadow.needsUpdate = true;
          renderer.render(stage, eye);
        }
      };
      draw();
      for (const m of materialsOf(mesh)) if (m.shadowSide === null && m.side !== THREE.DoubleSide) (m.shadowSide = THREE.DoubleSide), turned.push(m);
      if (turned.length) draw();
    } finally {
      for (const m of turned) m.shadowSide = null;
      stage.children = [];
      [xr.enabled, shadowMap.enabled, shadowMap.autoUpdate] = kept;
      renderer.setRenderTarget(target, face, level);
    }
  };
  const nowhere = new THREE.Matrix4().set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
  let spot: THREE.WebGLRenderTarget | null = null;
  /**
   * Draws things with the programs they will have, where they cover nothing and nobody looks. A browser that hasn't seen a program
   * before ends its work on it (3 to 9 ms on a laptop) when it is used again after its first drawing, not when it is made. Left to
   * itself that is the first lit picture, for all of them. No clock of the page sees it: it happens in the graphics process.
   */
  const touch = (renderer: THREE.WebGLRenderer, meshes: Drawn[]): void => {
    const { xr, shadowMap } = renderer;
    const kept = [xr.enabled, shadowMap.autoUpdate, shadowMap.needsUpdate] as const;
    const target = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), level = renderer.getActiveMipmapLevel();
    if (!spot) {
      spot = new THREE.WebGLRenderTarget(1, 1);
      // three picks a program by where its colors go too. This makes it take the one for the screen, or for the headset.
      (spot as THREE.WebGLRenderTarget & { isXRRenderTarget?: boolean }).isXRRenderTarget = true;
    }
    spot.texture.colorSpace = target ? target.texture.colorSpace : renderer.outputColorSpace;
    const none = { value: quiet };
    const things = meshes.map((mesh) => Object.create(mesh, {
      children: { value: [] }, visible: { value: true }, frustumCulled: { value: false }, matrixWorld: { value: nowhere },
      modelViewMatrix: { value: new THREE.Matrix4() }, normalMatrix: { value: new THREE.Matrix3() }, onBeforeRender: none, onAfterRender: none,
      ...(mesh.isInstancedMesh && { count: { value: Math.min(1, (mesh as unknown as THREE.InstancedMesh).instanceMatrix.count) } }),
    }) as THREE.Mesh);
    const eye = new THREE.PerspectiveCamera();
    eye.layers.enableAll();
    xr.enabled = shadowMap.autoUpdate = shadowMap.needsUpdate = false;
    try {
      renderer.setRenderTarget(spot);
      stage.children = [...things, ...shining()];
      const { environment, environmentIntensity, environmentRotation, fog } = scene;
      Object.assign(stage, { environment, environmentIntensity, fog });
      stage.environmentRotation.copy(environmentRotation);
      renderer.render(stage, eye);
    } finally {
      stage.children = [];
      stage.environment = stage.fog = null;
      [xr.enabled, shadowMap.autoUpdate, shadowMap.needsUpdate] = kept;
      renderer.setRenderTarget(target, face, level);
    }
  };
  const programOf = (renderer: THREE.WebGLRenderer, m: THREE.Material) => (renderer.properties.get(m) as { currentProgram?: Program }).currentProgram;

  const priority: { mesh: THREE.Mesh; kind: Kind }[] = [];
  const linking = new Set<Program>();
  const reflected = new WeakSet<Program>();
  const remember = (program: Program) => {
    if (!reflected.has(program)) linking.add(program);
  };
  const compile = (renderer: THREE.WebGLRenderer, camera: THREE.Camera, kind: Kind, mesh: THREE.Mesh) => {
    lit(kind, () => {
      try {
        renderer.compile({ traverse: (fn: (o: THREE.Object3D) => void) => fn(mesh), traverseVisible: quiet } as unknown as THREE.Object3D, camera, stand);
      } catch { /* its fault is told in the picture that shows it */ }
    });
  };

  function* making(renderer: THREE.WebGLRenderer, camera: THREE.Camera, kind: Kind, plainNow: boolean): Generator<void, void> {
    const made = ready.get(kind) ?? new WeakSet<Program>();
    ready.set(kind, made);
    const drawn = deep.get(kind) ?? new Set<string>();
    deep.set(kind, drawn);
    // Seen while none of these lights shines, a thing has its usual program for depths already.
    const asEver = usual !== undefined && plainNow ? (deep.get(usual) ?? new Set<string>()) : null;
    if (asEver) deep.set(usual!, asEver);
    const list = new Map<string, Drawn>();
    const depths = new Map<string, [Drawn, (THREE.Material | null)?]>();
    for (const root of unseen())
      root.traverse((o) => {
        const m = o as Drawn;
        if (m.isMesh && !tried.has(m) && materialsOf(m).some((x) => !programOf(renderer, x))) tried.add(m), list.set(m.uuid, m);
      });
    scene.traverse((o) => {
      const m = o as Drawn;
      if (!m.isMesh) return;
      for (const material of materialsOf(m)) {
        if (kind === usual) {
          const way = depthOf(m, material, null);
          if (m.castShadow && !drawn.has(way)) depths.set(way, [m, null]);
        }
        // Also what is solid and unlit: a world may let a sign's face throw one (`castingBodies`).
        else if (m.castShadow || isLit(material) || (!material.transparent && material.depthWrite && material.colorWrite)) {
          // What has depths of its own in this light throws its usual shadow in the others beside it.
          const own = depth?.(m);
          for (const by of own && m.castShadow ? [own, null] : [own]) {
            const way = depthOf(m, material, by);
            if (!drawn.has(way)) depths.set(way, [m, by]);
            if (asEver && !by && m.castShadow && programOf(renderer, material)) asEver.add(way);
          }
        }
        if (!isLit(material)) continue;
        const way = [!!m.isInstancedMesh, !!m.instanceColor, !!m.isSkinnedMesh, m.receiveShadow, Object.keys(m.geometry.attributes)].join();
        // Not what has had no picture yet: that is made as it is first drawn, as ever, and found here after it.
        const program = programOf(renderer, material);
        if (program && !made.has(program)) list.set(material.uuid + way, m);
      }
    });
    const programs = owed.get(kind) ?? new Map<Program, Drawn>();
    owed.set(kind, programs);
    // Many materials share a program. One that finds its own made already costs next to nothing, and doesn't wait for a picture.
    const count = (): number | undefined => (renderer.info as THREE.WebGLRenderer["info"] | undefined)?.programs?.length;
    let from = performance.now();
    for (const mesh of list.values()) {
      const had = count();
      const own = materialsOf(mesh).map((m) => programOf(renderer, m));
      compile(renderer, camera, kind, mesh);
      for (const material of materialsOf(mesh)) {
        const program = programOf(renderer, material);
        if (!program) continue;
        made.add(program);
        // The link alone does not populate three's uniform cache. Share
        // that first-use cost across the frames of the scene scan.
        if (kind !== usual) remember(program);
        // The usual ones were drawn with before the light went on, but for what is made here.
        if (kind !== usual || had === undefined || count() !== had) programs.set(program, mesh);
      }
      for (const program of own) if (program) made.add(program);
      if (had !== undefined && count() === had && performance.now() - from < SHARE_MS) continue;
      yield;
      from = performance.now();
    }
    // Start the expensive colour programs first. The GPU can finish
    // linking them while the depth variants are rehearsed.
    for (const [way, [mesh, own]] of depths) {
      // As they are now: while the light shines, one of them may throw a shadow that throws none yet.
      const plain = shining().map((l) => (l.castShadow ? double(l) : (Object.create(l, { castShadow: { value: false } }) as THREE.Light)));
      drawn.add(way);
      lit(kind, () => {
        try { rehearse(renderer, mesh, plain, own); } catch { /* made with the first light then, as without this */ }
      });
      yield;
    }
    const draw = (...meshes: Drawn[]): void => lit(kind, () => {
      try { touch(renderer, meshes); } catch { /* as above */ }
    });
    let last: Drawn | null = null;
    const pending = (program: Program): boolean => {
      try { return program.isReady?.() === false; } catch { return false; /* gone meanwhile, with what it was made for */ }
    };
    for (const [program, mesh] of programs) {
      while (pending(program)) yield;
      // three's first look at a finished program takes a moment too.
      try { program.getUniforms?.(); reflected.add(program); } catch { /* as above */ }
      linking.delete(program);
      // The one before a second time: other programs were in use since.
      if (last) draw(last, mesh); else draw(mesh);
      last = mesh;
      programs.delete(program);
      yield;
    }
    if (last) {
      draw(last);
      yield;
    }
    done.add(kind);
  }

  /** What is half done is gone through again when it is asked for next. */
  const leave = (): void => {
    if (work) looked.delete(work.kind);
    work = null;
  };
  return {
    slow,
    prime(mesh, kind) { priority.push({ mesh, kind }); },
    primeStep(renderer, camera) {
      const job = priority.shift();
      if (job) {
        compile(renderer, camera, job.kind, job.mesh);
        for (const m of materialsOf(job.mesh)) {
          const program = programOf(renderer, m);
          if (program) remember(program);
        }
      }
      for (const program of linking) {
        try {
          if (program.isReady?.() === false) continue;
          program.getUniforms?.();
          reflected.add(program);
        } catch { /* disposed while linking */ }
        linking.delete(program);
        return;
      }
    },
    has: (kind) => done.has(kind),
    step(renderer, camera, asked) {
      const kinds = typeof asked === "string" ? [asked] : asked;
      if (work && !kinds.includes(work.kind)) leave();
      if (!work) {
        let kind = kinds.find((k) => !done.has(k));
        // What comes into the scene later gets its own soon after.
        if (kind === undefined && rests > 0) return void rests--;
        const had = drawnSoFar(renderer);
        if (kind === undefined) for (const k of kinds) if ((had === undefined || looked.get(k)?.had !== had) && (kind === undefined || (looked.get(k)?.look ?? 0) < (looked.get(kind)?.look ?? 0))) kind = k;
        if (kind === undefined) return;
        looked.set(kind, { had, look: ++looks });
        work = { kind, steps: making(renderer, camera, kind, usual !== undefined && !kinds.includes(usual)) };
      }
      const { kind } = work, from = performance.now();
      if (work.steps.next().done) (work = null), (rests = 30);
      const ms = performance.now() - from;
      if (ms >= 1 && slow.length < 400) slow.push({ kind, ms });
    },
    rest: leave,
    dispose() {
      work = null;
      priority.length = 0; linking.clear();
      blank?.dispose();
      spot?.dispose();
      for (const d of doubles.values()) d.shadow.dispose();
      doubles.clear();
    },
  };
}
