/**
 * A refresh in a headset (stay.ts, turn.ts): the first session after it has the visitor stand and look as before, whether
 * the browser carried it over or they pressed for it, and no later one does. The sums are in arrive-facing.test.ts.
 */
import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

const yaw = (deg: number) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(deg));

/** A page put back at (3, -4) facing 70°, in a browser with a headset whose head is turned 130° in its room. */
const page = async (stood: { headset: boolean } | null | undefined) => {
  const head = { position: { x: 0.9, y: 1.6, z: -0.6 }, orientation: yaw(130) };
  let give: (s: object) => void = () => {};
  const xr = Object.assign(new EventTarget(), {
    isSessionSupported: async () => true,
    requestSession: vi.fn(async () => session()),
    offerSession: vi.fn(() => new Promise((r) => (give = r))),
  });
  const session = () => Object.assign(new EventTarget(), { inputSources: [], requestAnimationFrame: (fn: (t: number, f: object) => void) => void setTimeout(() => fn(0, { getViewerPose: () => ({ transform: head }) }), 0) });
  vi.stubGlobal("navigator", { xr, userAgent: "a headset" });
  vi.stubGlobal("location", { hostname: "world.test", host: "world.test", hash: "", search: "", pathname: "/", href: "https://world.test/", origin: "https://world.test" });
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });
  vi.stubGlobal("document", Object.assign(new EventTarget(), { createElement: () => ({ getContext: () => null }), fullscreenElement: null }));
  const at = Object.assign(new EventTarget(), {
    isPresenting: false,
    getReferenceSpace: () => ({}),
    setSession: async (s: EventTarget) => {
      at.isPresenting = true;
      s.addEventListener("end", () => (at.isPresenting = false));
    },
  });
  const renderer = { xr: at, info: { render: {}, programs: [] }, getContext: () => ({}), compile: () => {}, domElement: new EventTarget() };
  const rig = new THREE.Group(), camera = new THREE.PerspectiveCamera(), scene = new THREE.Scene();
  rig.add(camera);
  scene.add(rig);
  rig.position.set(3, 0, -4);
  rig.rotation.y = THREE.MathUtils.degToRad(70);
  const { addViewControls } = await import("../src/three.js");
  const { createControls } = await import("../src/ui/model.js");
  const controls = createControls({ title: "A world" });
  controls.add({ id: "fresh", label: "Fresh", act: () => {} });
  const onFaced = vi.fn();
  await addViewControls(controls, { renderer: renderer as unknown as THREE.WebGLRenderer, rig, camera, monitor: false, comments: false, onFaced, ...(stood === undefined ? {} : { stood }) });
  /** Where the head is and looks, in the world. */
  const seen = () => {
    rig.updateMatrixWorld(true);
    const p = rig.localToWorld(new THREE.Vector3(head.position.x, 0, head.position.z));
    const q = new THREE.Vector3(0, 0, -1).applyQuaternion(rig.quaternion.clone().multiply(head.orientation));
    return [p.x, p.z, THREE.MathUtils.radToDeg(Math.atan2(-q.x, -q.z))].map((n) => Math.round(n * 1000) / 1000 + 0);
  };
  const enter = async () => {
    const s = session();
    await vi.waitFor(() => expect(xr.offerSession).toHaveBeenCalled());
    xr.offerSession.mockClear();
    give(s);
    await vi.waitFor(() => expect(at.isPresenting).toBe(true));
    await new Promise((r) => setTimeout(r, 30));
    return s;
  };
  return { rig, onFaced, seen, enter, grant: () => xr.dispatchEvent(new Event("sessiongranted")), presenting: () => at.isPresenting };
};

describe("the first session after a refresh in a headset", () => {
  it("has them stand and look as before, though they pressed for it; the next one leaves them be", async () => {
    const w = await page({ headset: true });
    const first = await w.enter();
    expect(w.seen()).toEqual([3, -4, 70]);
    expect(w.onFaced).toHaveBeenCalledTimes(1);
    first.dispatchEvent(new Event("end"));
    const rig = [w.rig.position.x, w.rig.position.z, w.rig.rotation.y];
    await w.enter();
    expect([w.rig.position.x, w.rig.position.z, w.rig.rotation.y]).toEqual(rig);
    expect(w.onFaced).toHaveBeenCalledTimes(1);
  });

  it("does so too where the browser carried it over", async () => {
    const w = await page({ headset: true });
    w.grant();
    await vi.waitFor(() => expect(w.onFaced).toHaveBeenCalledTimes(1));
    expect(w.seen()).toEqual([3, -4, 70]);
  });

  it("is let be where they were at a screen before it, or arrived", async () => {
    for (const stood of [{ headset: false }, null, undefined]) {
      const w = await page(stood);
      await w.enter();
      expect(w.onFaced).not.toHaveBeenCalled();
      expect([w.rig.position.x, w.rig.position.z]).toEqual([3, -4]);
      vi.resetModules();
    }
  });
});
