/**
 * `pauseForStars` (arrive.ts): a world's start gives the held room (the stars) a frame between two pieces of its work.
 * One long piece held the picture still in front of the visitor's eyes for as long as the world took to build.
 */
import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetModules();
});

/** A page that came from a headset session, with a held room that draws when `frame()` is called. */
const held = async (o: { answer?: "given" | "refused" | "later" } = {}) => {
  let work = 1000;
  vi.stubGlobal("performance", { now: () => work, mark: () => {}, measure: () => {} });
  const gl = new Proxy({} as Record<string, unknown>, { get: (t, k) => (k === "getExtension" ? () => null : k in t ? t[k as string] : /^[A-Z_0-9]+$/.test(String(k)) ? 1 : () => ({})) });
  const paint = new Proxy({} as Record<string, unknown>, { get: (t, k) => (k in t ? t[k as string] : () => ({ width: 10, addColorStop() {} })), set: () => true });
  const canvas = () => ({ width: 0, height: 0, remove() {}, getContext: (kind: string) => (kind === "2d" ? paint : gl) });
  vi.stubGlobal("document", Object.assign(new EventTarget(), { createElement: canvas }));
  vi.stubGlobal("XRWebGLLayer", class { framebuffer = null; getViewport = () => ({ x: 0, y: 0, width: 1, height: 1 }); });
  vi.stubGlobal("location", { hostname: "world.test", hash: "" });
  let frames: ((t: number, f: unknown) => void)[] = [];
  const session: EventTarget & { renderState: { baseLayer?: unknown } } = Object.assign(new EventTarget(), {
    renderState: {} as { baseLayer?: unknown },
    inputSources: [],
    updateRenderState: async (s: { baseLayer?: unknown }) => void Object.assign(session.renderState, s),
    requestReferenceSpace: async () => ({}),
    requestAnimationFrame: (run: (t: number, f: unknown) => void) => frames.push(run),
  });
  let answer!: (s: unknown) => void, refuse!: (e: unknown) => void;
  const xr = Object.assign(new EventTarget(), { requestSession: () => new Promise((yes, no) => ((answer = yes), (refuse = no))) });
  vi.stubGlobal("navigator", { xr, userAgent: "a headset" });
  const arrive = await import("../src/arrive.js");
  arrive.arriveImmersive({ immersive: true });
  const settle = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
  if (o.answer === "refused") refuse(Object.assign(new Error("no"), { name: "SecurityError" }));
  else if (o.answer !== "later") answer(session);
  await settle();
  return {
    arrive,
    settle,
    session,
    /** So much work was done. */
    worked: (ms: number) => void (work += ms),
    frame: (pose = true) => {
      const now = frames;
      frames = [];
      for (const run of now) run(work, { session, getViewerPose: () => (pose ? { views: [], transform: { position: { x: 0, y: 1.6, z: 0 }, orientation: { x: 0, y: 0, z: 0, w: 1 }, matrix: new Float32Array(16) } } : null) });
    },
    waiting: () => frames.length,
  };
};
/** Past the tasks posted so far (a message each, as the pause's own), with no clock in it. */
const task = async () => {
  for (let i = 0; i < 3; i++) await new Promise<void>((done) => {
    const c = new MessageChannel();
    c.port1.onmessage = () => (c.port1.close(), done());
    c.port2.postMessage(0);
  });
};
/** Whether a pause is over, as it stands now. */
const watch = (p: Promise<void>) => {
  const w = { over: false };
  void p.then(() => (w.over = true));
  return w;
};

describe("a frame for the stars between two pieces of a world's start", () => {
  it("costs a page with no carried session nothing: settled at once, in the same task", async () => {
    vi.stubGlobal("navigator", { userAgent: "a desk" });
    vi.stubGlobal("location", { hostname: "world.test", hash: "" });
    const { pauseForStars, starsHeld } = await import("../src/arrive.js");
    expect(starsHeld()).toBe(false);
    let task2 = false;
    setTimeout(() => (task2 = true), 0);
    for (let i = 0; i < 20; i++) await pauseForStars();
    expect(task2).toBe(false);
  });

  it("waits for a frame of the held room, and goes on in a task after it, not inside it", async () => {
    const h = await held();
    expect(h.waiting()).toBe(1);
    expect(h.arrive.starsHeld()).toBe(true);
    const p = watch(h.arrive.pauseForStars());
    await task();
    expect(p.over).toBe(false);
    h.frame();
    await h.settle();
    expect(p.over).toBe(false);
    await task();
    expect(p.over).toBe(true);
  });

  it("isn't taken before enough work was done since the last one", async () => {
    const h = await held();
    const first = h.arrive.pauseForStars();
    h.frame();
    await first;
    h.worked(h.arrive.STARS_TURN.afterMs - 1);
    const soon = watch(h.arrive.pauseForStars());
    await h.settle();
    expect(soon.over).toBe(true);
    h.worked(1);
    const due = watch(h.arrive.pauseForStars());
    await task();
    expect(due.over).toBe(false);
  });

  it("lets one of two waiting parts go on for each frame", async () => {
    const h = await held();
    const a = watch(h.arrive.pauseForStars());
    const b = watch(h.arrive.pauseForStars());
    h.frame();
    await task();
    expect([a.over, b.over]).toEqual([true, false]);
    h.frame();
    await task();
    expect(b.over).toBe(true);
  });

  it("never hangs on a headset that draws nothing (taken off): it goes on at the limit, and waits less the next time", async () => {
    const h = await held();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const { waitMs, againMs } = h.arrive.STARS_TURN;
    const p = watch(h.arrive.pauseForStars());
    h.frame(false);
    await vi.advanceTimersByTimeAsync(waitMs - 1);
    expect(p.over).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(p.over).toBe(true);
    h.worked(1000);
    const again = watch(h.arrive.pauseForStars());
    await vi.advanceTimersByTimeAsync(againMs);
    expect(again.over).toBe(true);
  });

  it("lets everyone waiting go on as the session ends, and holds nothing after it", async () => {
    const h = await held();
    const all = [h.arrive.pauseForStars(), h.arrive.pauseForStars(), h.arrive.pauseForStars()].map(watch);
    h.session.dispatchEvent(new Event("end"));
    await task();
    expect(all.every((p) => p.over)).toBe(true);
    expect(h.arrive.starsHeld()).toBe(false);
  });

  it("lets them go on, too, as the world's own picture takes the held room's place", async () => {
    const h = await held();
    const p = watch(h.arrive.pauseForStars());
    h.session.renderState.baseLayer = {};
    h.frame();
    await task();
    expect(p.over).toBe(true);
    expect(h.arrive.starsHeld()).toBe(false);
  });

  it("gives only a turn while the browser hasn't answered yet, and holds nothing once it refused", async () => {
    const later = await held({ answer: "later" });
    expect(later.arrive.starsHeld()).toBe(true);
    await later.arrive.pauseForStars();
    vi.unstubAllGlobals();
    vi.resetModules();
    const refused = await held({ answer: "refused" });
    expect(refused.arrive.starsHeld()).toBe(false);
  });
});

describe("a world's programs, made while the stars are up", () => {
  const renderer = (parallel: boolean) => {
    const order: string[] = [];
    const programs = new Map<THREE.Material, { isReady(): boolean; getUniforms(): unknown }>();
    const r = {
      info: { programs: [] as unknown[] },
      extensions: { has: () => parallel },
      properties: { get: (m: THREE.Material) => ({ currentProgram: programs.get(m) }) },
      compile: vi.fn((piece: THREE.Object3D) => {
        const names: string[] = [];
        piece.traverse((o) => {
          const m = (o as THREE.Mesh).material as THREE.Material;
          names.push(o.name);
          if (!programs.has(m)) programs.set(m, { isReady: () => true, getUniforms: () => order.push(`checked ${m.name}`) });
        });
        order.push(`compile ${names.join(" ")}`);
      }),
      compileAsync: vi.fn(),
      initTexture: vi.fn((t: THREE.Texture) => order.push(`picture ${t.name}`)),
      xr: { isPresenting: false },
    };
    return { r, order };
  };
  const world = () => {
    const scene = new THREE.Scene();
    const picture = (name: string, image: unknown = { width: 1, height: 1 }) => Object.assign(new THREE.Texture(image as never), { name, needsUpdate: true });
    const add = (name: string, map: THREE.Texture | null, visible = true) => {
      const m = new THREE.Mesh(new THREE.BufferGeometry(), Object.assign(new THREE.MeshBasicMaterial({ map }), { name }));
      m.name = name;
      m.visible = visible;
      scene.add(m);
    };
    for (let i = 0; i < 8; i++) add(`t${i}`, i === 0 ? picture("wall") : i === 1 ? picture("loading", { complete: false }) : null);
    add("hidden", picture("behind"), false);
    return { scene, camera: new THREE.PerspectiveCamera() };
  };

  for (const parallel of [true, false]) {
    it(`${parallel ? "with" : "without"} parallel compiling: every one, a few at a time, with frames between, then the pictures in sight`, async () => {
      const h = await held();
      const { warmPrograms } = await import("../src/warm.js");
      const { r, order } = renderer(parallel);
      const { scene, camera } = world();
      let frames = 0;
      const compiled = r.compile.getMockImplementation()!;
      r.compile.mockImplementation((p) => (h.worked(100), compiled(p)));
      const beat = setInterval(() => (frames++, h.frame()), 1);
      const warmed = await warmPrograms(r as unknown as THREE.WebGLRenderer, scene, camera);
      clearInterval(beat);
      expect(warmed.whole).toBe(true);
      expect(r.compileAsync).not.toHaveBeenCalled();
      expect(order.filter((x) => x.startsWith("compile"))).toEqual(["compile t0 t1 t2 t3 t4 t5", "compile t6 t7 hidden"]);
      expect(order.filter((x) => x.startsWith("checked"))).toHaveLength(9);
      expect(order.filter((x) => x.startsWith("picture"))).toEqual(["picture wall"]);
      expect(frames).toBeGreaterThanOrEqual(2);
      // Asked a second time (the way in asks too): only what came since.
      order.length = 0;
      scene.add(Object.assign(new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial()), { name: "late" }));
      const again = setInterval(() => h.frame(), 1);
      await warmPrograms(r as unknown as THREE.WebGLRenderer, scene, camera);
      clearInterval(again);
      expect(order.filter((x) => x.startsWith("compile"))).toEqual(["compile late"]);
    });
  }
});
