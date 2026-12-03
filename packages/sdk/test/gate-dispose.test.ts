// A doorway taken away for good (home.ts, `PortalGate.dispose()`), and the wire frame a neon place draws its doorways
// with (`frame: "wire"`): for a hall of doors, whose doors come and go as the visitor walks. The page's canvas is a
// stand-in that takes any drawing and keeps none.
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const pen = new Proxy({}, { get: (_t, key) => (key === "measureText" ? () => ({ width: 10 }) : () => {}), set: () => true });
beforeEach(() => {
  (globalThis as { document?: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) };
});
afterEach(() => {
  delete (globalThis as { document?: unknown }).document;
});

/** Everything a gate's group holds that can be given back, each with whether it was. */
const watch = (root: THREE.Object3D) => {
  const things = new Map<{ dispose(): void } & THREE.EventDispatcher<{ dispose: object }>, boolean>();
  const add = (t: unknown) => {
    const d = t as { dispose?: () => void; addEventListener?: (type: "dispose", fn: () => void) => void };
    if (!d || typeof d.dispose !== "function" || things.has(d as never)) return;
    things.set(d as never, false);
    d.addEventListener?.("dispose", () => things.set(d as never, true));
  };
  root.traverse((o) => {
    const m = o as THREE.Mesh & THREE.Sprite;
    add(m.geometry);
    for (const mat of [m.material].flat()) {
      add(mat);
      for (const v of Object.values((mat as THREE.Material & { uniforms?: Record<string, { value: unknown }> })?.uniforms ?? {})) if (v.value instanceof THREE.Texture) add(v.value);
      const map = (mat as THREE.SpriteMaterial | undefined)?.map;
      if (map) add(map);
    }
  });
  return things;
};

describe("a doorway taken away for good", () => {
  it("leaves whatever held it, gives back everything it made, keeps the shapes every doorway shares, and does nothing after", async () => {
    const { archFrameGeometry, createPortalGate } = await import("../src/home.js");
    const room = new THREE.Group();
    const gate = createPortalGate({ url: "https://world.example/" }, { label: "A world" });
    room.add(gate.group);
    const pano = new THREE.Texture();
    gate.showThrough(pano);
    const things = watch(gate.group);
    // three.js gives every sprite (the sign) one shape it shares: never the doorway's to give back.
    let spriteShape: unknown = null;
    gate.group.traverse((o) => void ((o as THREE.Sprite).isSprite && (spriteShape = (o as THREE.Sprite).geometry)));
    expect(things.size).toBeGreaterThan(6);
    gate.dispose();
    expect(gate.group.parent).toBeNull();
    const shared = archFrameGeometry();
    const kept = [...things].filter(([t, done]) => !done && t !== (shared as never) && t !== spriteShape);
    // The opening's mask is every doorway's too: kept. Everything else given back, the picture it was handed included.
    expect(kept.map(([t]) => (t as unknown as { constructor: { name: string } }).constructor.name)).toEqual(["CanvasTexture"]);
    expect(things.get(pano as never)).toBe(true);
    expect(things.get(shared as never)).toBe(false);
    // Twice, or a frame after: nothing.
    gate.dispose();
    expect(() => gate.update(1, 0.016)).not.toThrow();
  });
});

describe("a wire frame, for a neon place", () => {
  it("is lit lines of the doorway's colour, one shape for every wire doorway, kept when one is taken away", async () => {
    const { createPortalGate, wireFrameGeometry } = await import("../src/home.js");
    const a = createPortalGate({ url: "https://a.example/" }, { frame: "wire", color: 0x00ffd5 });
    const b = createPortalGate({ url: "https://b.example/" }, { frame: "wire", color: 0xff3df2 });
    const frameOf = (g: typeof a) => g.group.children.find((c) => (c as THREE.Mesh).geometry === wireFrameGeometry()) as THREE.Mesh | undefined;
    const fa = frameOf(a)!;
    const fb = frameOf(b)!;
    expect(fa && fb).toBeTruthy();
    // Unlit, of its own colour, and not dimmed by tone mapping: lit edges on dark.
    expect(fa.material).toBeInstanceOf(THREE.MeshBasicMaterial);
    expect((fa.material as THREE.MeshBasicMaterial).toneMapped).toBe(false);
    expect((fa.material as THREE.MeshBasicMaterial).color.getHex()).toBe(0x00ffd5);
    expect((fb.material as THREE.MeshBasicMaterial).color.getHex()).toBe(0xff3df2);
    // The shape stands as the arch does: as wide as the opening and a little more, from the floor to over its top.
    const box = wireFrameGeometry().boundingBox!;
    // Its feet's round tubes reach a few millimetres below the floor, no more.
    expect(box.min.y).toBeLessThan(0);
    expect(box.min.y).toBeGreaterThan(-0.02);
    expect(box.max.x).toBeGreaterThan(0.75);
    expect(box.max.x).toBeLessThan(0.95);
    expect(box.max.y).toBeGreaterThan(2.1);
    // Light enough for a hall of them: under 1,200 triangles a doorway (a hall stands 24 at a desk, 16 in a headset).
    expect(wireFrameGeometry().getAttribute("position").count / 3).toBeLessThan(1200);
    expect(() => a.update(1, 0.016)).not.toThrow();
    a.dispose();
    expect(wireFrameGeometry().getAttribute("position").count).toBeGreaterThan(0);
    expect(frameOf(b)!.geometry).toBe(wireFrameGeometry());
    b.dispose();
  });

  it("the polished frame stays the default", async () => {
    const { archFrameGeometry, createPortalGate } = await import("../src/home.js");
    const g = createPortalGate({ url: "https://c.example/" });
    expect(g.group.children.some((c) => (c as THREE.Mesh).geometry === archFrameGeometry())).toBe(true);
    g.dispose();
  });
});
