import * as THREE from "three";
import { expect, it, vi } from "vitest";
import { createCrossing } from "../src/chamber.js";
import { createPortalWindow, glassPassage, portalWindowNow, ripplePortal, setPortalPicture } from "../src/three.js";

function setup() {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera();
  const eyes = [new THREE.PerspectiveCamera(), new THREE.PerspectiveCamera()];
  const failure = vi.fn(), prepared = vi.fn();
  const crossing = createCrossing({ scene, camera, accent: "#fff", style: "wormhole", onFailure: failure });
  const draws: string[] = [];
  const renderer = {
    autoClear: true, shadowMap: { enabled: true }, xr: { isPresenting: true, getCamera: () => ({ cameras: eyes }), getReferenceSpace: () => ({}), getFrame: () => ({ getViewerPose: () => ({ views: [{}, {}] }) }) },
    getClearColor: (v: THREE.Color) => v, getClearAlpha: () => 0, getScissorTest: () => true,
    setScissorTest: vi.fn(), setClearColor: vi.fn(), clear: vi.fn(),
    getContext: () => ({ isContextLost: () => false }),
    render: (s: THREE.Scene) => draws.push(s.name),
  } as unknown as THREE.WebGLRenderer;
  const world = vi.fn((views = eyes) => {
    draws.push("world");
    for (const eye of views) scene.getObjectByName("nswp-view-probe")?.onAfterRender(renderer, scene, eye, null!, null!, null!);
  });
  return { scene, renderer, crossing, failure, prepared, world, draws, eyes };
}

it("V01/V04 covers both eyes on a lean and returns to the world without departure or a probe", () => {
  const { crossing, renderer, world } = setup();
  crossing.preview({ cover: true });
  crossing.renderFrame(renderer, world);
  expect(world).not.toHaveBeenCalled();
  expect(crossing.state).toBe("none");
  expect(renderer.clear).toHaveBeenCalled();
  expect(renderer.autoClear).toBe(true);
  expect(renderer.setScissorTest).toHaveBeenLastCalledWith(true);
  expect(renderer.shadowMap.enabled).toBe(true);
  crossing.preview({ cover: false });
  crossing.renderFrame(renderer, world);
  expect(world).toHaveBeenCalledOnce();
  crossing.dispose();
});

it("P01/A03 skips world work while held and opens only after both concealed views succeed", async () => {
  const { crossing, renderer, world, prepared, draws, scene } = setup();
  await crossing.leave({ title: "next" });
  expect(crossing.state).toBe("shut");
  let hold = true;
  crossing.arrive({ title: "next", hold: () => hold, onPrepared: prepared });
  crossing.update(5, 0.02);
  crossing.renderFrame(renderer, world);
  expect(world).not.toHaveBeenCalled();
  hold = false;
  crossing.renderFrame(renderer, world);
  expect(draws.at(-1)).toBe("nswp-wormhole");
  expect(scene.children).toHaveLength(0);
  expect(prepared).toHaveBeenCalledOnce();
  expect(crossing.frameMode()).toBe("reveal");
  crossing.update(6, 1);
  expect(crossing.state).toBe("none");
});

it("A01 incomplete sets, thrown draws and rejected readiness cannot reveal", async () => {
  for (const mode of ["partial", "throws", "rejected"]) {
    const { crossing, renderer, world, failure, prepared, eyes } = setup();
    crossing.arrive({ title: "safe", onPrepared: prepared, ready: mode === "rejected" ? Promise.reject(Error("spawn")) : undefined });
    await Promise.resolve();
    crossing.renderFrame(renderer, () => {
      if (mode === "throws") throw Error("draw");
      world(eyes.slice(0, 1));
    });
    crossing.update(1, 0.01);
    expect(failure).toHaveBeenCalledOnce();
    expect(crossing.frameMode()).toBe("cover");
    expect(prepared).not.toHaveBeenCalled();
    crossing.dismiss();
    crossing.renderFrame(renderer, world);
    expect(crossing.frameMode()).toBe("reveal");
  }
});

it("M05 ignores a late readiness answer after cancellation", async () => {
  const { crossing, renderer, world, failure, prepared } = setup();
  crossing.arrive({ title: "old", ready: Promise.reject(Error("late")), onPrepared: prepared });
  crossing.dismiss();
  await Promise.resolve();
  crossing.renderFrame(renderer, world);
  expect(prepared).not.toHaveBeenCalled();
  expect(failure).not.toHaveBeenCalled();
});

it("M01 gives only confirmed glass a short ripple and drops it on reuse", () => {
  const time = vi.spyOn(performance, "now").mockReturnValue(0);
  try {
    const a = createPortalWindow(new THREE.PlaneGeometry(1.5, 2.1), null);
    const b = createPortalWindow(a.geometry, null);
    ripplePortal(a, a.position);
    expect(portalWindowNow(a)?.rippling).toBe(false);
    glassPassage(a, a.position);
    expect(portalWindowNow(a)?.rippling).toBe(true);
    expect(portalWindowNow(b)?.rippling).toBe(false);
    time.mockReturnValue(801);
    expect(portalWindowNow(a)?.rippling).toBe(false);
    glassPassage(a, a.position, false);
    expect(portalWindowNow(a)?.rippling).toBe(true);
    setPortalPicture(a, null, { fade: 0 });
    expect(portalWindowNow(a)?.rippling).toBe(false);
  } finally { time.mockRestore(); }
});

it("V04/A02 never probes a stale XR camera, and reduced motion skips the opening", () => {
  const { renderer, crossing, world, prepared } = setup();
  const getFrame = vi.spyOn(renderer.xr, "getFrame").mockReturnValueOnce(null);
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  try {
    crossing.arrive({title: "test", onPrepared: prepared});
    crossing.renderFrame(renderer, world);
    expect(world).not.toHaveBeenCalled();
    expect(crossing.frameMode()).toBe("cover");
    crossing.renderFrame(renderer, world);
    expect(prepared).toHaveBeenCalledOnce();
    expect(crossing.frameMode()).toBe("world");
  } finally {
    getFrame.mockRestore();
    vi.unstubAllGlobals();
  }
});

it("P03 keeps Stop, the destination address and a trusted card without drawing the source scene", async () => {
  const pen: object = new Proxy(function () {}, {
    get: (_t, key) => key === "measureText" ? () => ({ width: 10 }) : () => pen,
    apply: () => pen,
  });
  vi.stubGlobal("document", { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) });
  const { crossing, renderer, world } = setup();
  const shown: string[] = [];
  renderer.render = (s) => { for (const child of s.children) shown.push(child.name); };
  try {
    await crossing.leave({ title: "next", address: "destination.example" });
    void crossing.stop();
    crossing.update(1, 0.01);
    crossing.renderFrame(renderer, world);
    expect(shown).toContain("nswp-crossing-address");
    expect(shown).toContain("nswp-crossing-card");
    expect(crossing.read()?.sign.address).toBe("destination.example");
    crossing.dismiss();
    void crossing.ask({ title: "change", address: "other.example", buttons: [{ id: "back", label: "Back" }] });
    crossing.update(2, 0.01);
    crossing.renderFrame(renderer, world);
    expect(crossing.read()?.sign.address).toBe("other.example");
    expect(world).not.toHaveBeenCalled();
    crossing.dismiss();
    crossing.renderFrame(renderer, world);
    expect(world).toHaveBeenCalledOnce();
  } finally {
    crossing.dispose();
    vi.unstubAllGlobals();
  }
});

it("A03 a scene can advance its own rendering while held without authorizing reveal", () => {
  const { crossing, renderer, world, prepared } = setup();
  crossing.arrive({ title: "next", hold: () => !world.mock.calls.length, probeWhileHeld: true, onPrepared: prepared });
  crossing.renderFrame(renderer, world);
  expect(world).toHaveBeenCalledOnce();
  expect(prepared).not.toHaveBeenCalled();
  expect(crossing.frameMode()).toBe("cover");
  crossing.renderFrame(renderer, world);
  expect(prepared).toHaveBeenCalledOnce();
});

it("P01 keeps the rig and its HUD out of a warm-up, hiding camera HUD for a trusted prompt", () => {
  const { renderer } = setup();
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(), rig = new THREE.Group();
  const hud = new THREE.Group();
  camera.add(hud);
  rig.add(camera);
  scene.add(rig);
  let offered = false;
  const crossing = createCrossing({ scene, camera, accent: "#fff", keep: [rig], style: "wormhole", showControls: () => offered });
  const drawn: THREE.Object3D[] = [];
  renderer.render = (s) => s.traverseVisible((o) => drawn.push(o));
  crossing.arrive({ title: "room", hold: () => true });
  crossing.renderFrame(renderer, () => { throw Error(); });
  expect(drawn).not.toContain(rig);
  offered = true;
  crossing.renderFrame(renderer, () => { throw Error(); });
  expect(drawn).toContain(rig);
  expect(drawn).not.toContain(hud);
  expect(camera.visible).toBe(true);
  expect(rig.parent).toBe(scene);
});
