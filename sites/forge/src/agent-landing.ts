// Disposable rehearsals only. Use the real staged instances and the light counts of
// the incoming drawing. Never attach a temporary lamp to the visitor's scene.
import * as T from "three";
import { prepareRain } from "./agent-rain.js";
import type { WorldKit } from "../../shared/world.js";
import type { Blockout } from "./blockout.js";
import { Celestial } from "./celestial.js";
import { PreparedModels } from "./studio-instances.js";
import { lampCount } from "./voxel/placed.js";
import { MAX_LIGHTS, type Studio } from "./voxel/studio.js";
import type { RegionMaps, RegionStage } from "./region-stage.js";
import type { Time } from "./landing.js";
import { castsShadows } from "./solar.js";

type Batch = NonNullable<ReturnType<PreparedModels["take"]>>;
// Take ownership once, then hand each prepared batch to placing() or dispose it on Stop.
class ReadyModels extends PreparedModels {
  readonly batches = new Map<string, Batch>();
  constructor(world: T.Group, s: Studio, source: PreparedModels) {
    super(world, []);
    for (const a of s.models ?? []) {
      const batch = source.take(a.hash);
      if (batch) this.batches.set(a.hash, batch);
    }
    source.dispose();
  }
  override take(hash: string) {
    const batch = this.batches.get(hash);
    this.batches.delete(hash);
    return batch;
  }
  override dispose() {
    for (const batch of this.batches.values()) batch.dispose();
    this.batches.clear();
  }
}

type Program = { isReady?(): boolean; getUniforms?(): unknown };
type Draw = T.Mesh & { isInstancedMesh?: boolean; instanceColor?: unknown };
export async function warmScene(renderer: T.WebGLRenderer, world: T.Group, camera: T.Camera, scene: T.Scene,
  s: Studio, maps: RegionMaps, stage: RegionStage, valid: () => boolean, time: Time, wide: boolean, particles: T.Object3D, kit: WorldKit, b: Blockout, offset:number) {
  const target = new T.Scene(), lamps: T.Light[] = [], draws = new Map<string, Draw>();
  function compile(mesh:T.Object3D, environment:T.Scene) {
    const alone = { traverse: (visit: (o:T.Object3D)=>void) => visit(mesh), traverseVisible: () => {} } as unknown as T.Object3D;
    renderer.compile(alone, camera, environment);
    return (renderer.properties.get((mesh as Draw).material) as { currentProgram?: Program }).currentProgram;
  }
  const programs = new Set<Program>();
  const collect = (o: T.Object3D) => {
    const m = o as Draw, mat = m.material;
    if (!mat || Array.isArray(mat) || !mat.visible) return;
    draws.set([mat.uuid, o.type, !!m.isInstancedMesh, !!m.instanceColor, m.receiveShadow, Object.keys(m.geometry?.attributes ?? {})].join(), m);
  };
  function* prepare() {
    const rain=prepareRain(kit,b,s,offset);
    if(rain) { collect(rain); yield "rain"; }
    if (s.atmosphere && (s.atmosphere.stars ?? 70)) {
      const sky = new Celestial();
      sky.apply({ ...s.atmosphere, body: "None" }, 1, 0);
      yield "stars";
      if (sky.uniforms.starAtlas.value) renderer.initTexture(sky.uniforms.starAtlas.value);
      yield "star texture";
    }
    if (maps.models) {
      const ready = new ReadyModels(world, s, maps.models);
      maps.models = ready;
      const seen = new Set<T.Texture>();
      for (const batch of ready.batches.values()) for (const mesh of batch.fullGeometry) {
        collect(mesh);
        const m = mesh.material as T.MeshStandardMaterial;
        for (const texture of [m.map, m.roughnessMap, m.metalnessMap, m.bumpMap]) {
          if (!texture || seen.has(texture)) continue;
          seen.add(texture);
          renderer.initTexture(texture);
          yield "model textures";
        }
      }
    }
    const day = s.atmosphere;
    target.fog = day && !day.space && (day.haze || s.climate?.amount) ? new T.FogExp2(0x8797af) : null;
    target.environment = scene.environment;
    scene.traverseVisible(o => {
      if (o instanceof T.Light) {
        if (o.parent?.name === "forge-effects") return;
        if (o.parent === world && o instanceof T.PointLight) return;
        lamps.push(o);
      } else collect(o);
    });
    const dome = scene.getObjectByName("forge-daylight");
    if (day && dome) collect(dome);
    if (s.effects?.length) collect(particles);
    const count = lampCount(s);
    for (let i = 0; i < (wide && count ? MAX_LIGHTS : Math.min(count, MAX_LIGHTS)); i++) lamps.push(new T.PointLight());
    if (s.effects?.some(e => (e.kind === "Emitter" || e.kind === "Paint") && e.burst === "Fire")) lamps.push(new T.PointLight());
    if (s.effects?.some(e => e.kind === "Lamp")) {
      const lamp = new T.SpotLight();
      lamp.castShadow = !!(s.paint?.effects?.light?.shadow ?? 1);
      lamps.push(lamp);
    }
    target.traverseVisible = visit => lamps.forEach(visit);
    const shadow = lamps.some(l => l instanceof T.SpotLight && l.castShadow) || castsShadows(s);
    yield "shader list";
    for (const mesh of draws.values()) {
      const enabled = renderer.shadowMap.enabled;
      try {
        renderer.shadowMap.enabled = shadow;
        const program = compile(mesh,target);
        if (program) programs.add(program);
      } finally { renderer.shadowMap.enabled = enabled; }
      yield "compile";
    }
  }
  // A driver can make its link work visible only at the next draw. Submit one
  // material or texture per picture even if the call itself returned immediately.
  const work=time("warm",prepare());
  while(valid() && !work.next().done) await stage.flush();
  if (!valid()) return;
  // Let parallel compilers finish before three asks for uniform locations.
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const end = performance.now() + 3000;
  const fence = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  if (fence) {
    try {
      while (valid() && performance.now()<end && !gl.isContextLost() &&
        gl.getSyncParameter(fence, gl.SYNC_STATUS)!==gl.SIGNALED) await stage.flush();
    } finally { gl.deleteSync(fence); }
  }
  for (const p of programs) {
    while (valid() && performance.now() < end && p.isReady?.() === false) await stage.flush();
    if (!valid()) return;
  }
  function* uniforms() { for (const p of programs) { p.getUniforms?.(); yield; } }
  await stage.assemble(time("uniforms", uniforms()), valid);
  await stage.flush();
  // FX creates the heat plane only when it adopts the drawing. Keep this one
  // mesh out of both eyes while it links. Its own visibility follows flicker.
  return function hideHeat(root:T.Group) {
    const heat=root.getObjectByName("forge-heat");
    if (!heat) return;
    const mask=heat.layers.mask;
    heat.layers.disableAll();
    return (function* finish() {
      try {
        const program=compile(heat!,scene);
        const until=performance.now()+3000;
        yield "heat shader";
        while(program?.isReady?.()===false && performance.now()<until && !gl.isContextLost()) yield "link heat";
        program?.getUniforms?.();
      } catch (error) {
        // The layout is committed. Let the normal draw retry and finish placing the solids.
        console.warn("The heat shader was not ready in advance.",error);
      } finally { heat!.layers.mask=mask; }
    })();
  };
}
