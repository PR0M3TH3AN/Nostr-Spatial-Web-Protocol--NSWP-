import * as T from "three";
import { expect, it, vi } from "vitest";
import { Atmosphere } from "../src/atmosphere.js";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { noon } from "../src/environment.js";
import { lighting, glazing } from "../src/fx-data.js";
import { finish } from "../src/glazing.js";
import { LocalReflection } from "../src/local-reflection.js";
import { RainFilm } from "../src/rain-film.js";
import { studio } from "../src/voxel/studio.js";
import { Weather } from "../src/weather.js";

function renderer() {
  const original = new T.WebGLRenderTarget(8, 8);
  let target = original;
  const passes: { caster: boolean; objects: T.Mesh[]; camera: T.Camera; shift?: number[] }[] = [];
  const spy = {
    xr: { enabled: true }, shadowMap: { enabled: true },
    getRenderTarget: () => target, getActiveCubeFace: () => 1, getActiveMipmapLevel: () => 2,
    setRenderTarget: vi.fn((t: T.WebGLRenderTarget) => { target = t; }), clear: vi.fn(),
    render: vi.fn((scene: T.Scene, camera: T.Camera) => {
      const objects = scene.children.slice() as T.Mesh[];
      const mat = objects[0]?.material;
      passes.push({ caster: !!target.depthTexture, objects, camera,
        shift: mat instanceof T.ShaderMaterial ? mat.uniforms.rainShift.value.toArray() : undefined });
    }),
  };
  return { spy, original, passes, r: spy as unknown as T.WebGLRenderer };
}

it("looks down on actual overhangs, cave shells and roof instances even while the observer is under cover", () => {
  const { r, spy, original, passes } = renderer();
  const model = new T.Group(), scene = new T.Scene();
  scene.add(model);
  model.position.y = -10;
  const shell = new T.Mesh(new T.TorusGeometry(), new T.MeshLambertMaterial());
  shell.position.y = 7;
  const wall = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshStandardMaterial(), 1);
  wall.setMatrixAt(0, new T.Matrix4().makeTranslation(0, 4, 0));
  const nested = new T.Group();
  nested.add(wall);
  model.add(nested, shell, new T.Mesh(new T.BoxGeometry(), new T.MeshBasicMaterial({ transparent: true })));
  const sky = new Atmosphere(scene, model, new T.DirectionalLight(), new T.HemisphereLight());
  const weather = new Weather(scene);
  const kit = { drawnWith: { renderer: r }, head: new T.Vector3(), controls: { theme: { motion: true } } };
  const state = { ...studio(), atmosphere: noon };
  sky.apply(state, new T.Color(), new T.Vector4());
  const block = { state, atmosphere: sky, clear: () => false, terrainRevision: 1, structureRevision: 1,
    wind: { vector: { value: new T.Vector3() } } };
  const tick = () => weather.update(kit as never, .05, undefined, block as never, false, 0);
  tick();
  expect(passes).toHaveLength(0);
  sky.previewWeather({ kind: "Rain", amount: 100, sound: 0, channel: 0 });
  // An inn warms the particle batch with a zero-time tick before it opens.
  weather.update(kit as never, 0, undefined, block as never, false, 0);
  expect(passes).toHaveLength(0);
  expect(sky.rain.enabled).toBe(false);
  tick();
  const drops = scene.getObjectByName("forge-weather") as T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>;
  expect(drops?.visible).toBe(true);
  expect(drops.geometry.instanceCount).toBe(420);
  const uniforms = drops.material.uniforms;
  expect(uniforms.dropCover.value).toBe(sky.rain.uniforms.rainMap.value);
  const shader = drops.material.vertexShader;
  expect(shader).toContain("dropUnderCover(p,groundOffset,size.y)");
  const first = shader.indexOf("if(fade<=0.)");
  expect(first).toBeGreaterThan(0);
  expect(first).toBeLessThan(shader.indexOf("dropUnderCover(p,groundOffset,size.y)"));
  expect(shader.lastIndexOf("if(fade<=0.)")).toBeGreaterThan(shader.indexOf("if(code>1.5)fade*="));
  expect(shader.lastIndexOf("if(fade<=0.)")).toBeLessThan(shader.indexOf("torchLit=fgTorchPoint(p)"));
  expect(passes.map(p => p.caster)).toEqual([true, false]);
  const [roof, cave] = passes[0].objects;
  expect((roof as T.InstancedMesh).instanceMatrix).toBe(wall.instanceMatrix);
  expect(cave.geometry).toBe(shell.geometry);
  expect(cave.matrixWorld.elements[13]).toBe(7);
  expect(passes[0].camera.getWorldDirection(new T.Vector3()).y).toBeCloseTo(-1);
  expect(shell.parent).toBe(model);
  expect(spy.setRenderTarget).toHaveBeenLastCalledWith(original, 1, 2);
  expect([spy.xr.enabled, spy.shadowMap.enabled]).toEqual([true, true]);
  tick();
  expect(passes).toHaveLength(2);
  block.terrainRevision++;
  tick();
  expect(passes).toHaveLength(2);
  tick();
  tick();
  expect(passes.map(p => p.caster)).toEqual([true, false, true, false]);
  expect(uniforms.dropCover.value).toBe(sky.rain.uniforms.rainMap.value);
  sky.previewWeather({ kind: "Snow", amount: 100, sound: 0, channel: 0 });
  tick();
  expect(drops.visible).toBe(false);
  sky.previewWeather();
  expect(sky.rain.enabled).toBe(false);
});

it("reprojects the patch, freezes motion, preserves the original film through previews and dries after the rain", () => {
  const { r, passes } = renderer();
  const film = new RainFilm(new T.Group()), eye = new T.Vector3();
  const tick = (rate: number, motion = true) => film.update(r, .2, eye, rate, motion, "1");
  tick(1);
  const first = film.uniforms.rainMap.value;
  tick(1, false);
  expect(film.uniforms.rainPatch.value.z).toBe(.2);
  expect(film.uniforms.rainMap.value).not.toBe(first);
  expect(passes.map(p => p.caster)).toEqual([true, false, false]);
  eye.set(2, 0, -2);
  tick(1);
  expect(passes.at(-1)?.shift).toEqual([2 / 32, 2 / 32]);
  const actual = film.uniforms.rainMap.value;
  film.preview("Rain");
  tick(1);
  expect(film.uniforms.rainMap.value).not.toBe(actual);
  film.preview("Fog");
  expect(film.enabled).toBe(false);
  film.preview(undefined);
  expect(film.uniforms.rainMap.value).toBe(actual);
  tick(0);
  expect(film.enabled).toBe(true);
  for (let i = 0; i < 151; i++) tick(0);
  expect(film.enabled).toBe(false);
  const count = passes.length;
  tick(0);
  expect(passes.length).toBe(count);
});

it("restores the XR target and disables the film if a capture fails", () => {
  const { r, spy, original } = renderer();
  spy.render.mockImplementationOnce(() => { throw Error("capture"); });
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  try {
    const film = new RainFilm(new T.Group());
    film.update(r, .2, new T.Vector3(), 1, true, "1");
    expect(film.enabled).toBe(false);
    expect(warn).toHaveBeenCalledOnce();
    expect(spy.setRenderTarget).toHaveBeenLastCalledWith(original, 1, 2);
    expect([spy.xr.enabled, spy.shadowMap.enabled]).toEqual([true, true]);
  } finally { warn.mockRestore(); }
});

it("layers wetness before fog on natural and worn land, roofs, walls, glass and a later model", () => {
  const scene = new T.Scene(), model = new T.Group(), ground = groundMaterial();
  const b = new Blockout(scene, model, ground);
  b.apply({ ...studio(), atmosphere: noon, climate: { kind: "Rain", amount: 100, sound: 0, channel: 0 } });
  b.atmosphere.update(.2, true, false, false, .033);
  const { r } = renderer();
  const check = (mesh: T.Mesh, m: T.Material, source: { vertexShader: string; fragmentShader: string } = T.ShaderLib.lambert) => {
    mesh.onBeforeRender(r, scene, new T.Camera(), mesh.geometry, m, null as never);
    const shader = { vertexShader: source.vertexShader, fragmentShader: source.fragmentShader, uniforms: {} } as T.WebGLProgramParametersWithUniforms;
    m.onBeforeCompile(shader, r);
    expect(shader.uniforms.rainMap).toBe(b.atmosphere.rain.uniforms.rainMap);
    const f = shader.fragmentShader;
    expect(f).not.toContain("}#define");
    expect(f.split("gl_FragColor.rgb=wetSurface")).toHaveLength(2);
    expect(f.indexOf("gl_FragColor.rgb=wetSurface")).toBeLessThan(f.indexOf("gl_FragColor.rgb=forgeSurfaceAir"));
    // Wet ground mirrors the lamps where the material knows them, and compiles where it doesn't.
    expect(f.split("vec3 wetLamps(vec3 ray,vec3 reflected,float still)")).toHaveLength(3);
    expect(f.includes("pointLights[i]")).toBe(source.fragmentShader.includes("#include <lights_pars_begin>"));
    return f;
  };
  const land = new T.Mesh(new T.BufferGeometry(), ground);
  model.add(land);
  expect(check(land, ground)).toContain(":.65),1.,false);");
  expect(check(land, b.terrainMaterial(true))).toContain("#if 0");
  check(b.roofs.cap, b.roofs.cap.material);
  const wall = model.children.find(o => o instanceof T.InstancedMesh && o.receiveShadow && o.geometry.hasAttribute("planCenter")) as T.Mesh;
  check(wall, wall.material as T.Material);
  const glass = finish(new LocalReflection(), b.water.sky, glazing, lighting);
  const pane = new T.Mesh(new T.PlaneGeometry(), glass);
  model.add(pane);
  const paneShader = check(pane, glass, glass);
  // The same finish also draws the opaque probe ball (negative pattern).
  expect(paneShader).toContain("vForgePath.xyz,optics.z,0.,pattern.x>=0.");
  expect(paneShader).toContain("if(pane && upright && roof>p.y+.052)");
  expect(paneShader).toContain("delta-offset");
  const child = new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial());
  model.add(new T.Group().add(child));
  expect(check(child, child.material, T.ShaderLib.standard)).toContain("roughnessFactor,0.,false");
});

it("distinguishes an opening from a covered floor in the same sculpted terrain mesh", () => {
  const { r, passes } = renderer();
  const model = new T.Group(), geometry = new T.BufferGeometry();
  // The floor extends across both halves. Only the left half has rock
  // overhead, wound with the face pointing down into the cave.
  geometry.setAttribute("position", new T.Float32BufferAttribute([
    -4,0,-4, -4,0,4, 4,0,4, 4,0,-4,
    -4,3,-4, -4,3,4, 0,3,4, 0,3,-4,
  ], 3));
  geometry.setIndex([0,1,2, 0,2,3, 4,6,5, 4,7,6]);
  model.add(new T.Mesh(geometry, groundMaterial()));
  const film = new RainFilm(model);
  const tick = (revision: string) => film.update(r, .2, new T.Vector3(), 1, true, revision);
  const roof = (x: number) => {
    const pass = passes.at(-2)!;
    pass.camera.updateMatrixWorld();
    const ray = new T.Raycaster();
    ray.setFromCamera(new T.Vector2(x / 16, 0), pass.camera);
    return ray.intersectObjects(pass.objects)[0]?.point.y;
  };
  tick("1");
  expect(roof(-2)).toBeCloseTo(3);
  expect(roof(2)).toBeCloseTo(0);
  geometry.setDrawRange(0, 6);
  tick("2");
  expect(roof(-2)).toBeCloseTo(0);
  film.reset();
});

it("coalesces continuous edits at the same rain rate as a still scene", () => {
  const { r, passes } = renderer();
  const model = new T.Group(), film = new RainFilm(model), eye = new T.Vector3();
  const local = vi.spyOn(model, "worldToLocal");
  for (let frame = 0; frame < 72; frame++) {
    film.update(r, 1 / 72, eye, 1, true, String(frame));
  }
  expect(passes.filter(p => p.caster)).toHaveLength(5);
  expect(passes.filter(p => !p.caster)).toHaveLength(5);
  expect(local).toHaveBeenCalledTimes(5);
  film.reset();
});

it("refreshes shelter at the first resumed raindrop while the pane keeps the drying film", () => {
  const { r, passes } = renderer();
  const scene = new T.Scene(), model = new T.Group();
  scene.add(model);
  const pane = new T.Mesh(new T.PlaneGeometry(), finish(new LocalReflection(), new T.Color(), glazing, lighting));
  model.add(pane);
  const sky = new Atmosphere(scene, model, new T.DirectionalLight(), new T.HemisphereLight());
  const weather = new Weather(scene);
  const climate = { kind: "Rain", amount: 100, fog: 40, channel: 1, sound: 0 } as const;
  const state = { ...studio(), atmosphere: noon, climate };
  sky.apply(state, new T.Color(), new T.Vector4());
  const head = new T.Vector3(0, 1.6, -1);
  const clear = vi.fn(() => head.z < 0);
  const kit = { drawnWith: { renderer: r }, head, controls: { theme: { motion: true } } };
  const block = { state, atmosphere: sky, clear, wind: { vector: { value: new T.Vector3() } } };
  const frame = (on: boolean, dt = 1 / 72) => {
    weather.update(kit as never, dt, on ? climate : undefined, block as never, false, 0);
    sky.update(dt, true, false, false, weather.fog, weather.tint, on);
  };
  frame(true);
  const outside = weather.fog;
  const drops = scene.getObjectByName("forge-weather") as T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>;
  const glass = pane.material;
  pane.onBeforeRender(r, scene, new T.Camera(), pane.geometry, glass, null as never);
  const shader = { vertexShader: glass.vertexShader, fragmentShader: glass.fragmentShader, uniforms: {} } as T.WebGLProgramParametersWithUniforms;
  glass.onBeforeCompile(shader, r);
  const map = shader.uniforms.rainMap;
  expect(map.value).toBe(drops.material.uniforms.dropCover.value);
  expect(map.value).toBeTruthy();
  for (let i = 0; i < 36; i++) frame(false);
  expect(drops.visible).toBe(false);
  expect(map.value).toBeTruthy();
  expect(shader.uniforms.rainPatch.value.w).toBe(1);
  expect(clear).toHaveBeenCalledTimes(1);
  const drying = map.value;
  head.z = 1;
  frame(true);
  expect(weather.fog).toBeCloseTo(outside * .23);
  expect(drops.visible).toBe(true);
  expect(drops.material.uniforms.dropCover.value).toBe(drying);
  expect(shader.uniforms.rainPatch.value.w).toBe(2);
  frame(true);
  expect(clear).toHaveBeenCalledTimes(2);
  frame(false);
  head.z = -1;
  frame(true);
  expect(weather.fog).toBeCloseTo(outside);
  expect(clear).toHaveBeenCalledTimes(3);
  expect(passes.filter(p => p.caster)).toHaveLength(1);
  expect(scene.children.filter(o => o.name === "forge-weather")).toEqual([drops]);
  sky.rain.reset();
});

it("finds the cover of shapes that change form, single ones and many of a kind", () => {
  const { r, spy } = renderer(), model = new T.Group(), film = new RainFilm(model);
  const shape = () => { const g = new T.BoxGeometry(); g.morphAttributes.position = [g.getAttribute("position").clone()]; return g; };
  const near = new T.Mesh(shape(), new T.MeshStandardMaterial()), many = new T.InstancedMesh(shape(), new T.MeshStandardMaterial(), 2), late = new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial());
  near.morphTargetInfluences![0] = .4;
  // Its shape came later than the mesh did.
  late.geometry = shape();
  model.add(near, many, late);
  const amounts: (readonly number[] | undefined)[] = [];
  spy.render.mockImplementation((scene: T.Scene) => scene.traverse((o) => { if (o instanceof T.Mesh && o.geometry.morphAttributes.position) amounts.push(o.morphTargetInfluences); }));
  film.update(r, .25, new T.Vector3(), 1, true, "one");
  expect(amounts).toHaveLength(3);
  expect(amounts.every((a) => a?.length === 1)).toBe(true);
  expect(amounts[0]).toBe(near.morphTargetInfluences);
  expect(film.enabled).toBe(true);
});

it("reuses unchanged roof depth while the film flows, and refreshes on changes", () => {
  const { r, passes } = renderer(), model = new T.Group(), film = new RainFilm(model);
  const roof = new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial());
  const cover = new T.InstancedMesh(roof.geometry, roof.material, 1);
  model.add(roof, cover);
  const eye = new T.Vector3();
  const tick = (revision = "1") => film.update(r, .2, eye, 1, true, revision);
  const captures = () => passes.filter(p => p.caster).length;
  const second = () => { for (let i = 0; i < 5; i++) tick(); };
  tick(); second(); second();
  expect(captures()).toBe(1);
  expect(passes.filter(p => !p.caster)).toHaveLength(11);
  roof.position.x++;
  second();
  expect(captures()).toBe(2);
  cover.setMatrixAt(0, new T.Matrix4().makeTranslation(1,2,3));
  cover.instanceMatrix.needsUpdate = true;
  second();
  expect(captures()).toBe(3);
  roof.geometry.setDrawRange(0, 6);
  second();
  expect(captures()).toBe(4);
  cover.count = 0;
  second();
  expect(captures()).toBe(5);
  roof.geometry.getAttribute("position").needsUpdate = true;
  second();
  expect(captures()).toBe(6);
  model.remove(roof);
  second();
  expect(captures()).toBe(7);
  second();
  expect(captures()).toBe(7);
  eye.x += 2;
  tick();
  tick("2");
  expect(captures()).toBe(9);
  film.reset();
});

it("invalidates cached cover on context restore, replacement or deformation", () => {
  const { r, passes } = renderer(), model = new T.Group(), film = new RainFilm(model);
  const canvas = new EventTarget();
  Object.assign(r, { domElement: canvas });
  const release = vi.spyOn(canvas, "removeEventListener");
  const roof = new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial());
  model.add(roof);
  const tick = () => film.update(r, .2, new T.Vector3(), 1, true, "1");
  const second = () => { for (let i = 0; i < 5; i++) tick(); };
  const count = () => passes.filter(p => p.caster).length;
  tick(); second();
  canvas.dispatchEvent(new Event("webglcontextrestored"));
  tick();
  expect(count()).toBe(2);
  model.remove(roof);
  model.add(roof.clone());
  second();
  expect(count()).toBe(3);
  roof.geometry.index!.needsUpdate = true;
  second();
  expect(count()).toBe(4);
  roof.geometry.morphAttributes.position = [roof.geometry.getAttribute("position").clone()];
  second(); second();
  expect(count()).toBe(6);
  film.reset();
  expect(release).toHaveBeenCalledWith("webglcontextrestored", expect.any(Function));
});
