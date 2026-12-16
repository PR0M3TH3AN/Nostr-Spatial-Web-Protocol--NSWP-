/**
 * `holdUntilWarm` (warm.ts): what the kit adds after the warm (a hall's doorways as they arrive, the doors' shared
 * draws, a door's offer tiles, the held hands) kept undrawn until its programs are made between frames, not inside the
 * frame that first shows it. On BitPortal's Cyberspace those were 13 programs and 58 to 133 ms of waiting in frames.
 */
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetModules();
});
afterEach(() => {
  vi.useRealTimers();
});

const load = () => import("../src/warm.js");

/** A renderer as far as the hold asks: which materials have programs, the browser's parallel compiling, compileAsync. */
const fakeRenderer = (o: { parallel?: boolean; made?: THREE.Material[] } = {}) => {
  const programs = new Map<THREE.Material, { isReady: () => boolean; getUniforms: ReturnType<typeof vi.fn> }>();
  const give = (m: THREE.Material) => programs.set(m, { isReady: () => true, getUniforms: vi.fn(() => ({})) });
  for (const m of o.made ?? []) give(m);
  let finish: (() => void) | null = null;
  const renderer = {
    properties: { get: (m: THREE.Material) => ({ currentProgram: programs.get(m) }) },
    extensions: { has: (name: string) => name === "KHR_parallel_shader_compile" && o.parallel !== false },
    compileAsync: vi.fn((object: THREE.Object3D) => {
      object.traverse((x) => {
        const m = (x as THREE.Mesh).material as THREE.Material | undefined;
        if (m && !programs.has(m)) give(m);
      });
      return new Promise<void>((done) => (finish = done));
    }),
  };
  return { renderer, programs, finish: () => finish?.() };
};
const scene = () => {
  const s = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera();
  return { s, camera, draw: (renderer: unknown) => s.onBeforeRender(renderer as THREE.WebGLRenderer, s, camera, null as never, null as never, null as never) };
};
const thing = (name = "doorway") => {
  const g = new THREE.Group();
  g.name = name;
  g.add(new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({ name: `${name} water` })));
  return g;
};

describe("held until its programs are made", () => {
  it("reads unseen while held, and what its owner sets meanwhile is kept and given back", async () => {
    const { holdUntilWarm, heldUntilWarm, WARM } = await load();
    const g = thing();
    holdUntilWarm(g);
    expect(g.visible).toBe(false);
    expect(heldUntilWarm()).toBe(1);
    g.visible = false; // the owner hides it meanwhile (a hall's doorway not yet arrived)
    vi.advanceTimersByTime(WARM.withinMs + 200);
    expect(heldUntilWarm()).toBe(0);
    expect(g.visible).toBe(false);
    // Its own plain property again: set and read as ever.
    g.visible = true;
    expect(g.visible).toBe(true);
    expect(Object.getOwnPropertyDescriptor(g, "visible")).toMatchObject({ value: true, writable: true });
  });

  it("is shown at its scene's next frame, before three chooses what to draw, where its programs are made already", async () => {
    const { holdUntilWarm, heldUntilWarm } = await load();
    const { s, draw } = scene();
    const g = thing();
    s.add(g);
    const { renderer } = fakeRenderer({ made: [(g.children[0] as THREE.Mesh).material as THREE.Material] });
    holdUntilWarm(g);
    draw(renderer);
    expect(g.visible).toBe(true);
    expect(heldUntilWarm()).toBe(0);
    expect(renderer.compileAsync).not.toHaveBeenCalled();
  });

  it("otherwise has three make them between frames, with its scene and camera, and is shown once they are made", async () => {
    const { holdUntilWarm, heldUntilWarm } = await load();
    const { s, camera, draw } = scene();
    const g = thing();
    s.add(g);
    const { renderer, programs, finish } = fakeRenderer();
    holdUntilWarm(g);
    draw(renderer);
    // Not inside three's drawing.
    expect(renderer.compileAsync).not.toHaveBeenCalled();
    expect(g.visible).toBe(false);
    vi.advanceTimersByTime(0);
    expect(renderer.compileAsync).toHaveBeenCalledWith(g, camera, s);
    draw(renderer);
    expect(g.visible).toBe(false);
    finish();
    await vi.advanceTimersByTimeAsync(0);
    expect(g.visible).toBe(true);
    expect(heldUntilWarm()).toBe(0);
    // three's first-use check was asked between frames, not by the frame that shows it.
    const material = (g.children[0] as THREE.Mesh).material as THREE.Material;
    expect(programs.get(material)!.getUniforms).toHaveBeenCalled();
  });

  it("is shown at once where the browser can't compile on its own threads: the wait would be the page's either way", async () => {
    const { holdUntilWarm } = await load();
    const { s, draw } = scene();
    const g = thing();
    s.add(g);
    const { renderer } = fakeRenderer({ parallel: false });
    holdUntilWarm(g);
    draw(renderer);
    expect(g.visible).toBe(true);
    expect(renderer.compileAsync).not.toHaveBeenCalled();
  });

  it("is watched for in its scene once it is added there, and never held past WARM.withinMs", async () => {
    const { holdUntilWarm, heldUntilWarm, WARM } = await load();
    const { s, draw } = scene();
    const g = thing();
    const { renderer } = fakeRenderer({ made: [(g.children[0] as THREE.Mesh).material as THREE.Material] });
    holdUntilWarm(g);
    // Not in a scene yet: nothing to do at a frame.
    draw(renderer);
    expect(g.visible).toBe(false);
    s.add(g);
    vi.advanceTimersByTime(120);
    draw(renderer);
    expect(g.visible).toBe(true);
    // One never added is shown when the time is up, and nothing is left watching.
    const lost = thing("lost");
    holdUntilWarm(lost);
    vi.advanceTimersByTime(WARM.withinMs + 200);
    expect(lost.visible).toBe(true);
    expect(heldUntilWarm()).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("is found in a scene it is added to in the same task, and a shorter cap of its own is kept", async () => {
    const { holdUntilWarm, WARM } = await load();
    const { s, draw } = scene();
    const g = thing();
    const { renderer } = fakeRenderer({ made: [(g.children[0] as THREE.Mesh).material as THREE.Material] });
    holdUntilWarm(g);
    s.add(g);
    await Promise.resolve();
    draw(renderer);
    expect(g.visible).toBe(true);
    // The held hands' way: shown when their cap is up, however long three takes.
    const hands = thing("hands");
    s.add(hands);
    const slow = fakeRenderer();
    holdUntilWarm(hands, { withinMs: WARM.handsWithinMs });
    draw(slow.renderer);
    vi.advanceTimersByTime(0);
    expect(slow.renderer.compileAsync).toHaveBeenCalled();
    vi.advanceTimersByTime(WARM.handsWithinMs - 1);
    expect(hands.visible).toBe(false);
    vi.advanceTimersByTime(1);
    expect(hands.visible).toBe(true);
    expect(WARM.handsWithinMs).toBeLessThanOrEqual(150);
    // three finishing later changes nothing.
    slow.finish();
    await vi.advanceTimersByTimeAsync(0);
    expect(hands.visible).toBe(true);
  });

  it("is shown by the first frame past its cap, though the timer waits behind a long task", async () => {
    const { holdUntilWarm } = await load();
    const { s, draw } = scene();
    const g = thing();
    s.add(g);
    const slow = fakeRenderer();
    const at = performance.now();
    const now = vi.spyOn(performance, "now").mockReturnValue(at);
    holdUntilWarm(g, { withinMs: 200 });
    await Promise.resolve();
    draw(slow.renderer);
    expect(g.visible).toBe(false);
    // 250 ms on, and no timer has run: the frame shows it before three chooses what to draw.
    now.mockReturnValue(at + 250);
    draw(slow.renderer);
    expect(g.visible).toBe(true);
    now.mockRestore();
  });

  it("holds once, and leaves alone a visible a world made its own", async () => {
    const { holdUntilWarm, heldUntilWarm } = await load();
    const g = thing();
    holdUntilWarm(g);
    holdUntilWarm(g);
    expect(heldUntilWarm()).toBe(1);
    const own = thing("own");
    let shown = true;
    Object.defineProperty(own, "visible", { configurable: true, get: () => shown, set: (v: boolean) => void (shown = v) });
    holdUntilWarm(own);
    expect(own.visible).toBe(true);
    expect(heldUntilWarm()).toBe(1);
  });
});
