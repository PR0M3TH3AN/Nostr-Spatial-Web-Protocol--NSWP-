/**
 * `warmPrograms` (warm.ts): a world's shader programs made before its first frame is shown, not inside it. On
 * BitPortal's Cyberspace arrival that first frame spent 260 to 420 ms compiling (2026-12-15). And the kit's own veil,
 * a headset session held since arriving (`arriveImmersive`), stays up until they are made.
 */
import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetModules();
});

/** A program as three keeps it: `ready` is the browser's word (KHR_parallel_shader_compile), `checked` three's first use. */
const program = (ready: () => boolean = () => true) => ({ isReady: vi.fn(ready), getUniforms: vi.fn(() => ({})) });

/**
 * A renderer that makes a program for each material it is asked to, as three does, and says what it was asked, in
 * order. `async: false` is a three with no `compileAsync`.
 */
const fakeRenderer = (o: { async?: boolean; ready?: () => boolean; presenting?: boolean; throws?: boolean } = {}) => {
  const order: string[] = [];
  const programs = new Map<THREE.Material, ReturnType<typeof program>>();
  const info = { programs: [] as unknown[], render: {} };
  const make = (scene: THREE.Object3D) => {
    if (o.throws) throw new Error("a shader three couldn't make");
    const made = new Set<THREE.Material>();
    scene.traverse((x) => {
      const m = (x as THREE.Mesh).material as THREE.Material | undefined;
      if (!m || programs.has(m)) return;
      const p = program(o.ready);
      p.getUniforms.mockImplementation(() => (order.push(`checked ${m.name}`), {}));
      programs.set(m, p);
      info.programs.push(p);
      made.add(m);
    });
    return made;
  };
  const xrEvents = new EventTarget();
  const renderer = {
    info,
    properties: { get: (m: THREE.Material) => ({ currentProgram: programs.get(m) }) },
    compile: vi.fn((scene: THREE.Object3D) => {
      order.push("compile");
      return make(scene);
    }),
    ...(o.async === false
      ? {}
      : {
          compileAsync: vi.fn(async (scene: THREE.Object3D) => {
            order.push("compileAsync");
            make(scene);
            // three waits on each program's own word, ten ms at a time.
            while ([...programs.values()].some((p) => !p.isReady())) await new Promise((r) => setTimeout(r, 10));
            order.push("compiled");
            return scene;
          }),
        }),
    getContext: () => ({}),
    xr: Object.assign(xrEvents, {
      isPresenting: !!o.presenting,
      session: null as unknown,
      setSession: vi.fn(async (s: unknown) => {
        order.push("setSession");
        renderer.xr.session = s;
        renderer.xr.isPresenting = true;
      }),
      getSession: () => renderer.xr.session,
      getReferenceSpace: () => null,
    }),
  };
  return { renderer, order, programs };
};

/** A scene of two meshes, and the camera that looks at it. */
const world = () => {
  const scene = new THREE.Scene();
  const a = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ name: "floor" }));
  const b = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial({ name: "sign" }));
  scene.add(a, b);
  const camera = new THREE.PerspectiveCamera();
  const rig = new THREE.Group();
  rig.add(camera);
  scene.add(rig);
  return { scene, camera, rig };
};

describe("making a world's programs before its first frame", () => {
  it("makes them with compileAsync where three has it, and runs three's first-use check before any frame would", async () => {
    const { renderer, order } = fakeRenderer();
    const { warmPrograms } = await import("../src/warm.js");
    const { scene, camera } = world();
    const warmed = await warmPrograms(renderer as unknown as THREE.WebGLRenderer, scene, camera);
    expect(renderer.compileAsync).toHaveBeenCalledWith(scene, camera);
    expect(renderer.compile).not.toHaveBeenCalled();
    expect(order).toEqual(["compileAsync", "compiled", "checked floor", "checked sign"]);
    expect([warmed.programs, warmed.whole]).toEqual([2, true]);
  });

  it("makes them with compile where three has no compileAsync, the wait then coming at once rather than in a frame", async () => {
    const { renderer, order } = fakeRenderer({ async: false });
    const { warmPrograms } = await import("../src/warm.js");
    const { scene, camera } = world();
    const warmed = await warmPrograms(renderer as unknown as THREE.WebGLRenderer, scene, camera);
    expect(order).toEqual(["compile", "checked floor", "checked sign"]);
    expect([warmed.programs, warmed.whole]).toEqual([2, true]);
  });

  it("makes them with compile where the browser has no parallel compiling, asking three in a way that writes nothing", async () => {
    const { renderer, order } = fakeRenderer();
    const asked: string[] = [];
    const extensions = {
      has: vi.fn((name: string) => (asked.push(`has ${name}`), false)),
      // three's own get warns once ("…extension not supported."): never called for this.
      get: vi.fn((name: string) => (asked.push(`get ${name}`), null)),
    };
    const { warmPrograms } = await import("../src/warm.js");
    const { scene, camera } = world();
    const r = Object.assign(renderer, { extensions }) as unknown as THREE.WebGLRenderer;
    const warmed = await warmPrograms(r, scene, camera);
    expect(asked).toEqual(["has KHR_parallel_shader_compile"]);
    expect(renderer.compileAsync).not.toHaveBeenCalled();
    expect(order).toEqual(["compile", "checked floor", "checked sign"]);
    expect(warmed.whole).toBe(true);
  });

  it("waits for a browser still compiling on its own threads, and holds nothing up past WARM.withinMs", async () => {
    vi.useFakeTimers();
    let finished = false;
    const { renderer, order } = fakeRenderer({ ready: () => finished });
    const { warmPrograms, WARM } = await import("../src/warm.js");
    const { scene, camera } = world();
    let warmed: Awaited<ReturnType<typeof warmPrograms>> | null = null;
    void warmPrograms(renderer as unknown as THREE.WebGLRenderer, scene, camera).then((w) => (warmed = w));
    await vi.advanceTimersByTimeAsync(500);
    // Still compiling: nothing checked yet, which would wait for it on the page's own thread.
    expect(warmed).toBeNull();
    expect(order).toEqual(["compileAsync"]);
    finished = true;
    await vi.advanceTimersByTimeAsync(20);
    expect(warmed).toMatchObject({ programs: 2, whole: true });
    expect(order).toEqual(["compileAsync", "compiled", "checked floor", "checked sign"]);

    // A driver that never says it has finished: let go at the limit, its programs left to the first frame unasked.
    const never = fakeRenderer({ ready: () => false });
    let late: Awaited<ReturnType<typeof warmPrograms>> | null = null;
    void warmPrograms(never.renderer as unknown as THREE.WebGLRenderer, world().scene, camera).then((w) => (late = w));
    await vi.advanceTimersByTimeAsync(WARM.withinMs - 1);
    expect(late).toBeNull();
    await vi.advanceTimersByTimeAsync(2);
    expect(late).toMatchObject({ whole: false });
    expect(never.order).toEqual(["compileAsync"]);
  });

  it("does nothing in a session already drawing, and never throws for a material three can't make", async () => {
    const { warmPrograms } = await import("../src/warm.js");
    const { scene, camera } = world();
    const drawing = fakeRenderer({ presenting: true });
    expect(await warmPrograms(drawing.renderer as unknown as THREE.WebGLRenderer, scene, camera)).toMatchObject({ programs: 0, whole: false });
    expect(drawing.order).toEqual([]);
    const broken = fakeRenderer({ throws: true });
    expect(await warmPrograms(broken.renderer as unknown as THREE.WebGLRenderer, scene, camera)).toMatchObject({ programs: 0, whole: false });
  });
});

describe("the kit's veil, a headset session held since arriving", () => {
  it("stays up until the world's programs are made, and only then is the session handed to the world's view", async () => {
    // A browser that carried the visitor's headset session here: asked for at once, and held (arrive.ts).
    const xr = Object.assign(new EventTarget(), {
      isSessionSupported: async () => true,
      requestSession: vi.fn(async () => Object.assign(new EventTarget(), { inputSources: [] })),
    });
    const kept = new Map<string, string>();
    // They pulled a trigger among the stars, which browsers count as a press on the page.
    vi.stubGlobal("navigator", { xr, userAgent: "a headset", userActivation: { hasBeenActive: true, isActive: false } });
    vi.stubGlobal("location", { hostname: "world.test", host: "world.test", hash: "", search: "", pathname: "/", href: "https://world.test/", origin: "https://world.test" });
    vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
    // A page with no WebGL for the quiet room itself: the session is held all the same.
    vi.stubGlobal("document", Object.assign(new EventTarget(), { createElement: () => ({ getContext: () => null }), fullscreenElement: null }));
    let finished = false;
    const { renderer, order } = fakeRenderer({ ready: () => finished });
    const { arriveImmersive } = await import("../src/arrive.js");
    arriveImmersive({ immersive: true });
    expect(xr.requestSession).toHaveBeenCalledOnce();
    const { addViewControls, onArrivalTimed } = await import("../src/three.js");
    const { createControls } = await import("../src/ui/model.js");
    const { scene, rig, camera } = world();
    const controls = createControls({ title: "A world" });
    // The world's own "is there a newer version" row, so the kit's (which watches the page) isn't added here.
    controls.add({ id: "fresh", label: "Fresh", act: () => {} });
    await addViewControls(controls, { renderer: renderer as unknown as THREE.WebGLRenderer, rig, camera });
    // Taken over, and its programs being made: the world's view hasn't been given the session yet.
    await vi.waitFor(() => expect(order).toEqual(["compileAsync"]));
    await new Promise((r) => setTimeout(r, 50));
    expect(renderer.xr.setSession).not.toHaveBeenCalled();
    finished = true;
    await vi.waitFor(() => expect(renderer.xr.setSession).toHaveBeenCalledOnce());
    expect(order).toEqual(["compileAsync", "compiled", "checked floor", "checked sign", "setSession"]);
    // Its first picture there is an arrival's all the same (arrival-time.ts).
    const eyes = new THREE.ArrayCamera();
    Object.assign(renderer.xr, { getCamera: () => eyes });
    const figures: string[] = [];
    onArrivalTimed((figure) => void figures.push(figure));
    scene.onAfterRender(renderer as unknown as THREE.WebGLRenderer, scene, eyes, null as never, null as never, null as never);
    expect(figures).toEqual(["drawn", "headset"]);
  });

  it("offers the browser's own way in with the world's session features (sessionFeatures), read at the offer", async () => {
    const offerSession = vi.fn(() => new Promise<never>(() => {}));
    const xr = Object.assign(new EventTarget(), { isSessionSupported: async () => true, requestSession: vi.fn(), offerSession });
    vi.stubGlobal("navigator", { xr, userAgent: "a headset" });
    vi.stubGlobal("location", { hostname: "world.test", host: "world.test", hash: "", search: "", pathname: "/", href: "https://world.test/", origin: "https://world.test" });
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });
    vi.stubGlobal("document", Object.assign(new EventTarget(), { createElement: () => ({ getContext: () => null }), fullscreenElement: null }));
    const { renderer } = fakeRenderer();
    const { sessionFeatures } = await import("../src/three.js");
    sessionFeatures("layers");
    const { addViewControls } = await import("../src/three.js");
    const { createControls } = await import("../src/ui/model.js");
    const { rig, camera } = world();
    const controls = createControls({ title: "A world" });
    controls.add({ id: "fresh", label: "Fresh", act: () => {} });
    await addViewControls(controls, { renderer: renderer as unknown as THREE.WebGLRenderer, rig, camera });
    await vi.waitFor(() => expect(offerSession).toHaveBeenCalled());
    expect(offerSession).toHaveBeenCalledWith("immersive-vr", { optionalFeatures: ["local-floor", "hand-tracking", "layers"] });
    expect(xr.requestSession).not.toHaveBeenCalled();
  });
});

describe("the shared label atlas", () => {
  it("is put in the scene and made with everything else, so a label's program isn't left to the first frame", async () => {
    const pen = new Proxy({}, { get: () => () => {}, set: () => true });
    vi.stubGlobal("document", { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) });
    const { warmPrograms } = await import("../src/warm.js");
    const { makeLabel, labelAtlas } = await import("../src/label-atlas.js");
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera();
    const sign = makeLabel("Welcome", { paint: (c) => ((c.width = 200), (c.height = 50)), shape: () => {} }, { depthWrite: false });
    scene.add(sign);
    const { renderer, order } = fakeRenderer();
    const sent = vi.fn();
    (renderer as unknown as { copyTextureToTexture: unknown }).copyTextureToTexture = sent;
    await warmPrograms(renderer as unknown as THREE.WebGLRenderer, scene, camera);
    expect(labelAtlas.batchesOf(scene)).toHaveLength(1);
    expect(order).toContain("checked nswp label atlas");
    // Its words went on their page here too, not in the first frame.
    expect(sent).toHaveBeenCalledTimes(1);
    sign.material.dispose();
  });
});
