// A doorway taken away for good (home.ts, `PortalGate.dispose()`), and the wire frame a neon place draws its doorways
// with (`frame: "wire"`): for a hall of doors, whose doors come and go as the visitor walks. The page's canvas is a
// stand-in that takes any drawing and keeps none.
import * as THREE from "three";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const pen = new Proxy({}, { get: (_t, key) => (key === "measureText" ? () => ({ width: 10 }) : () => {}), set: () => true });
const page = () => {
  (globalThis as { document?: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) };
};
// Every module the tests import, imported once before any test's own time starts: on a busy machine the first import
// took 3 s of the first test's 5 (0.168.0's gate, at load 10). Each test's own `await import` is then the same module,
// at once. The import has its own minute here; the tests keep their limit.
beforeAll(async () => {
  page();
  await Promise.all([import("../src/home.js"), import("../src/door-batch.js"), import("../src/door-offers.js"), import("../src/warm.js"), import("@nswp/core")]);
  delete (globalThis as { document?: unknown }).document;
}, 60_000);
beforeEach(page);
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
    const { archFrameGeometry, createPortalGate, gateGlowGeometry } = await import("../src/home.js");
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
    // The shape of its light is every doorway's too (`gateGlowGeometry`): kept.
    // So is what a doorway's own opening and light draw with (nothing: door-batch.ts draws every doorway's together).
    const { DRAWS_NOTHING } = await import("../src/door-batch.js");
    const kept = [...things].filter(([t, done]) => !done && t !== (shared as never) && t !== spriteShape && t !== (gateGlowGeometry() as never) && t !== (DRAWS_NOTHING as never));
    // The opening's mask is every doorway's too: kept; and so is the empty picture every window's soft layer starts with
    // (three.ts `blank`). Everything else given back, the picture it was handed included.
    expect(kept.map(([t]) => (t as unknown as { constructor: { name: string } }).constructor.name).sort()).toEqual(["CanvasTexture", "DataTexture"]);
    expect(things.get(pano as never)).toBe(true);
    expect(things.get(shared as never)).toBe(false);
    expect(things.get(gateGlowGeometry() as never)).toBe(false);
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
    // Drawn with every neon doorway's (door-batch.ts): unlit, each in its own colour (its instance's), and not dimmed
    // by tone mapping: lit edges on dark. Its own mesh draws nothing.
    const { DRAWS_NOTHING, doorWireMaterial } = await import("../src/door-batch.js");
    expect(fa.material).toBe(DRAWS_NOTHING);
    expect(fb.material).toBe(DRAWS_NOTHING);
    expect(doorWireMaterial().fragmentShader).toContain("gl_FragColor = vec4(vColor, 1.0)");
    expect(doorWireMaterial().fragmentShader).not.toContain("tonemapping");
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

describe("a hall's doorways drawn without waste (BitPortal's soak trial, 2026-12-03)", () => {
  const counted = () => {
    const made = { canvases: 0, signs: 0 };
    (globalThis as { Path2D?: unknown }).Path2D ??= class {};
    // A sign is drawn on a rounded panel: each panel drawn is a sign drawn.
    const counting = new Proxy({}, { get: (_t, key) => (key === "roundRect" ? () => void made.signs++ : (pen as Record<string | symbol, unknown>)[key]), set: () => true });
    (globalThis as { document?: unknown }).document = { createElement: () => (made.canvases++, { width: 0, height: 0, getContext: () => counting }) };
    return made;
  };

  it("keeps a picture it was handed to keep, and forgets a window taken out of it", async () => {
    const { createPortalGate } = await import("../src/home.js");
    const gate = createPortalGate({ url: "https://world.example/" }, { label: "A world" });
    const kept = new THREE.Texture();
    let keptGone = false;
    kept.addEventListener("dispose", () => void (keptGone = true));
    const first = gate.showThrough(kept, { keepPicture: true });
    // Taken out by its caller, and shown again: the doorway holds the one window, the picture still the caller's.
    first.removeFromParent();
    (first.material as THREE.Material).dispose();
    const second = gate.showThrough(kept, { keepPicture: true });
    expect(second.parent).toBe(gate.target);
    gate.dispose();
    expect(keptGone).toBe(false);
  });

  it("draws its sign once for a kind, an items rule and a rating set together", async () => {
    const { createPortalGate } = await import("../src/home.js");
    const made = counted();
    const gate = createPortalGate({ url: "https://world.example/" }, { label: "A world" });
    const atFirst = made.signs;
    const canvases = made.canvases;
    gate.setCategory("game");
    gate.setItems({ items: "none" });
    gate.setRating("★ 4.5 (12)");
    expect(made.signs).toBe(atFirst);
    await Promise.resolve();
    expect(made.signs).toBe(atFirst + 1);
    // Drawn again on its own canvas (in the label atlas, only its own rectangle is sent again): no canvas made.
    expect(made.canvases).toBe(canvases);
    // The same again: nothing drawn.
    gate.setCategory("game");
    gate.setRating("★ 4.5 (12)");
    await Promise.resolve();
    expect(made.signs).toBe(atFirst + 1);
    gate.dispose();
  });

  it("shares its tiles' pictures with every door showing the same, and draws nothing for offers it already shows", async () => {
    const { worldOffers } = await import("@nswp/core");
    const { createPortalGate, offerTilesInfo, OFFER_TILES_KEPT } = await import("../src/home.js");
    const made = counted();
    const offers = worldOffers({ modes: ["immersive-vr"], capabilities: ["rooms"], items: "play" });
    const a = createPortalGate({ url: "https://a.example/" }, { color: 0x123456 });
    a.setOffers(offers);
    const drawnForOne = made.canvases;
    const b = createPortalGate({ url: "https://b.example/" }, { color: 0x123456 });
    const signOnly = made.canvases;
    b.setOffers(offers);
    // The second door's tiles: the first's pictures, none drawn.
    expect(made.canvases).toBe(signOnly);
    expect(b.offers.targets.map((t) => t.userData.tile)).toEqual(a.offers.targets.map((t) => t.userData.tile));
    // Told the same offers again: the same tiles, nothing drawn.
    const tiles = [...a.offers.targets];
    a.setOffers(worldOffers({ modes: ["immersive-vr"], capabilities: ["rooms"], items: "play" }));
    expect(a.offers.targets).toEqual(tiles);
    expect(made.canvases).toBe(signOnly);
    // Pointed at and back: the pointed picture drawn once, the plain one shared still.
    a.offers.point(a.offers.offerOf(a.offers.targets[0]!));
    a.offers.point(null);
    expect(made.canvases).toBeLessThanOrEqual(signOnly + 1);
    // Taken away: the pictures wait to be shown again, kept while a door still shows them.
    const drawn = offerTilesInfo().drawn;
    a.dispose();
    expect(offerTilesInfo().drawn).toBe(drawn);
    b.dispose();
    expect(offerTilesInfo().drawn).toBe(drawn);
    expect(offerTilesInfo().idle).toBeLessThanOrEqual(OFFER_TILES_KEPT);
    expect(drawnForOne).toBeGreaterThan(1);
  });
});

describe("every door's offer tiles in one draw (the tile sheet, door-offers.ts)", () => {
  // A tile's icon is a line drawing (Path2D), which this test's page has none of.
  beforeEach(() => void ((globalThis as { Path2D?: unknown }).Path2D ??= class {}));
  const drawer = () => {
    const sent: { to: string; x: number; y: number }[] = [];
    // What is copied to the tile pages: a scene's frame copies other things too (a doorway's words, to the label atlas).
    const copy = (_s: THREE.Texture, dst: THREE.Texture, _r: unknown, at: THREE.Vector2) => void (/^nswp offer tiles page /.test(dst.name) && sent.push({ to: dst.name, x: at.x, y: at.y }));
    const renderer = { extensions: { has: () => false }, properties: { get: () => ({}) }, copyTextureToTexture: copy };
    const draw = (scene: THREE.Scene) => {
      scene.updateMatrixWorld(true);
      scene.onBeforeRender(renderer as unknown as THREE.WebGLRenderer, scene, new THREE.PerspectiveCamera(), null as unknown as THREE.WebGLRenderTarget);
    };
    return { sent, draw };
  };
  const rects = (mesh: THREE.InstancedMesh) => Array.from((mesh.geometry.getAttribute("aRect").array as Float32Array).slice(0, mesh.count * 4));

  it("draws every door's tiles in a scene as one mesh from one page, the columns and tiles drawing nothing", async () => {
    const { worldOffers } = await import("@nswp/core");
    const { createPortalGate } = await import("../src/home.js");
    const { offerTilesOf } = await import("../src/door-offers.js");
    const { DRAWS_NOTHING } = await import("../src/door-batch.js");
    const offers = worldOffers({ modes: ["immersive-vr"], capabilities: ["rooms"], items: "play" });
    const scene = new THREE.Scene();
    const a = createPortalGate({ url: "https://a.example/" }, { color: 0x123456 });
    const b = createPortalGate({ url: "https://b.example/" }, { color: 0x123456 });
    b.group.position.set(4, 0, 0);
    scene.add(a.group, b.group);
    a.setOffers(offers);
    b.setOffers(offers);
    await Promise.resolve();
    const n = a.offers.targets.length;
    expect(n).toBeGreaterThan(1);
    // The columns stay where they stand, drawing nothing; so do the tiles, for rays.
    for (const g of [a, b]) {
      expect((g.offers.group.getObjectByName("offer-tiles") as THREE.Mesh).material).toBe(DRAWS_NOTHING);
      for (const t of g.offers.targets) expect((t.material as THREE.Material).visible).toBe(false);
    }
    const { draw } = drawer();
    draw(scene);
    // One page: one draw for both doors' tiles, where each door's column was a draw of its own.
    const meshes = offerTilesOf(scene);
    expect(meshes).toHaveLength(1);
    const tiles = meshes[0]!;
    expect(tiles.count).toBe(2 * n);
    expect(tiles.visible).toBe(true);
    expect((tiles.material as THREE.Material).name).toBe("nswp offer tiles");
    // Where each column puts its tiles: the second door's 4 m along.
    const at = new THREE.Matrix4();
    const first = new THREE.Vector3();
    const second = new THREE.Vector3();
    tiles.getMatrixAt(0, at);
    first.setFromMatrixPosition(at);
    tiles.getMatrixAt(n, at);
    second.setFromMatrixPosition(at);
    expect(second.x - first.x).toBeCloseTo(4);
    expect(first.distanceTo(a.offers.targets[0]!.getWorldPosition(new THREE.Vector3()))).toBeLessThan(1e-6);
    // The same colour: the same cells.
    const both = rects(tiles);
    expect(both.slice(4 * n)).toEqual(both.slice(0, 4 * n));
    // Pointed at: that tile looks at another cell; the others don't move.
    a.offers.point(a.offers.offerOf(a.offers.targets[0]!));
    draw(scene);
    const after = rects(offerTilesOf(scene)[0]!);
    expect(after.slice(0, 4)).not.toEqual(both.slice(0, 4));
    expect(after.slice(4)).toEqual(both.slice(4));
    // A door hidden, or taken away: its tiles aren't drawn.
    b.group.visible = false;
    draw(scene);
    expect(offerTilesOf(scene)[0]!.count).toBe(n);
    a.dispose();
    draw(scene);
    expect(offerTilesOf(scene)[0]!.count).toBe(0);
    expect(offerTilesOf(scene)[0]!.visible).toBe(false);
    b.dispose();
  });

  it("makes nothing again for a frame made from the same, and makes it again for anything that changes it", async () => {
    const { worldOffers } = await import("@nswp/core");
    const { createPortalGate } = await import("../src/home.js");
    const { offerTilesOf } = await import("../src/door-offers.js");
    const offers = worldOffers({ modes: ["immersive-vr"], capabilities: ["rooms"], items: "play" });
    const scene = new THREE.Scene();
    // Colours of its own: the tile pictures (and whether each is sent) are shared by every test here.
    const a = createPortalGate({ url: "https://a.example/" }, { color: 0x2a7f3c });
    const b = createPortalGate({ url: "https://b.example/" }, { color: 0x7f2a6b });
    b.group.position.set(3, 0, -1);
    scene.add(a.group, b.group);
    a.setOffers(offers);
    b.setOffers(offers);
    await Promise.resolve();
    // A renderer whose canvas can lose its context and get it back.
    const canvas = new EventTarget();
    const copied: string[] = [];
    const renderer = { domElement: canvas, extensions: { has: () => false }, properties: { get: () => ({}) }, copyTextureToTexture: (_s: THREE.Texture, dst: THREE.Texture) => void (/^nswp offer tiles page /.test(dst.name) && copied.push(dst.name)) };
    const draw = () => {
      scene.updateMatrixWorld(true);
      scene.onBeforeRender(renderer as unknown as THREE.WebGLRenderer, scene, new THREE.PerspectiveCamera(), null as unknown as THREE.WebGLRenderTarget);
    };
    draw();
    draw();
    const tiles = offerTilesOf(scene)[0]!;
    const n = tiles.count;
    // The same: no tile's matrix made again (each was a copy and a multiply), nothing sent.
    const made = vi.spyOn(THREE.Matrix4.prototype, "makeTranslation");
    const before = sends(tiles);
    for (let i = 0; i < 5; i++) draw();
    expect(made).not.toHaveBeenCalled();
    expect(sends(tiles)).toEqual(before);
    /** The tiles as a frame made from nothing would make them: each column's matrix times its tile's place. */
    const fresh = () => {
      const want: number[] = [];
      for (const g of [a, b]) {
        if (!g.group.visible) continue;
        const col = g.offers.group.getObjectByName("offer-tiles")!;
        for (const t of g.offers.targets) want.push(...new THREE.Matrix4().copy(col.matrixWorld).multiply(new THREE.Matrix4().makeTranslation(t.position.x, t.position.y, t.position.z)).elements);
      }
      return want.map((v) => Math.fround(v));
    };
    const held = () => Array.from((offerTilesOf(scene)[0]!.instanceMatrix.array as Float32Array).slice(0, offerTilesOf(scene)[0]!.count * 16));
    // Made again, and right, for each thing a frame is made from:
    // a door moved,
    b.group.position.z = -2;
    draw();
    expect(made).toHaveBeenCalled();
    expect(held()).toEqual(fresh());
    // a tile moved within its column, with nothing else told,
    made.mockClear();
    b.offers.targets[1]!.position.y += 0.05;
    draw();
    expect(made).toHaveBeenCalled();
    expect(held()).toEqual(fresh());
    // a door hidden, and shown again,
    a.group.visible = false;
    draw();
    expect(offerTilesOf(scene)[0]!.count).toBe(n / 2);
    expect(held()).toEqual(fresh());
    a.group.visible = true;
    draw();
    expect(offerTilesOf(scene)[0]!.count).toBe(n);
    expect(held()).toEqual(fresh());
    // a tile pointed at (another cell),
    const rectsBefore = sends(offerTilesOf(scene)[0]!).aRect;
    a.offers.point(a.offers.offerOf(a.offers.targets[0]!));
    draw();
    expect(sends(offerTilesOf(scene)[0]!).aRect).toBe(rectsBefore + 1);
    // and the context lost and got back: every cell sent again.
    copied.length = 0;
    draw();
    expect(copied).toEqual([]);
    canvas.dispatchEvent(new Event("webglcontextrestored"));
    draw();
    expect(copied.length).toBeGreaterThan(0);
    made.mockRestore();
    a.dispose();
    b.dispose();
  });

  it("sends its matrices and cells again only when a tile moved or looks at another cell", async () => {
    const { worldOffers } = await import("@nswp/core");
    const { createPortalGate } = await import("../src/home.js");
    const { offerTilesOf } = await import("../src/door-offers.js");
    const offers = worldOffers({ modes: ["immersive-vr"], capabilities: ["rooms"], items: "play" });
    const scene = new THREE.Scene();
    const a = createPortalGate({ url: "https://a.example/" }, { color: 0x123456 });
    a.group.position.set(0.1, 0, -2.3);
    a.group.rotation.y = 0.3;
    scene.add(a.group);
    a.setOffers(offers);
    await Promise.resolve();
    const { draw } = drawer();
    draw(scene);
    const tiles = offerTilesOf(scene)[0]!;
    const first = sends(tiles);
    draw(scene);
    draw(scene);
    expect(sends(tiles)).toEqual(first);
    // Pointed at: that tile's cell sent, the matrices not.
    a.offers.point(a.offers.offerOf(a.offers.targets[0]!));
    draw(scene);
    expect(sends(tiles).aRect).toBe(first.aRect + 1);
    expect(sends(tiles).matrices).toBe(first.matrices);
    // The door moved: the matrices sent, culled round where the tiles are now.
    a.group.position.x = 6;
    draw(scene);
    expect(sends(tiles).matrices).toBe(first.matrices + 1);
    const at = new THREE.Matrix4();
    tiles.getMatrixAt(0, at);
    expect(tiles.boundingSphere!.containsPoint(new THREE.Vector3().setFromMatrixPosition(at))).toBe(true);
    a.dispose();
  });

  it("sends each cell once, on its own, the first time a scene showing it is drawn", async () => {
    const { worldOffers } = await import("@nswp/core");
    const { createPortalGate } = await import("../src/home.js");
    const scene = new THREE.Scene();
    const a = createPortalGate({ url: "https://a.example/" }, { color: 0x654321 });
    scene.add(a.group);
    a.setOffers(worldOffers({ modes: ["immersive-vr"], capabilities: ["rooms"], items: "play" }));
    await Promise.resolve();
    const { sent, draw } = drawer();
    draw(scene);
    expect(sent).toHaveLength(a.offers.targets.length);
    expect(new Set(sent.map((c) => `${c.x},${c.y}`)).size).toBe(sent.length);
    // Drawn again (the other eye, the next frame): nothing more is sent.
    draw(scene);
    expect(sent).toHaveLength(a.offers.targets.length);
    a.dispose();
  });

  it("finds a door's scene though its tiles were set before it stood in one", async () => {
    vi.useFakeTimers();
    try {
      const { worldOffers } = await import("@nswp/core");
      const { createPortalGate } = await import("../src/home.js");
      const { offerTilesOf } = await import("../src/door-offers.js");
      const a = createPortalGate({ url: "https://a.example/" }, { color: 0x224466 });
      a.setOffers(worldOffers({ modes: ["immersive-vr"], capabilities: ["rooms"], items: "play" }));
      await vi.advanceTimersByTimeAsync(1000);
      const scene = new THREE.Scene();
      scene.add(a.group);
      await vi.advanceTimersByTimeAsync(300);
      drawer().draw(scene);
      expect(offerTilesOf(scene)[0]!.count).toBe(a.offers.targets.length);
      a.dispose();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("a doorway's light in its own picture's colour (docs/plans/door-glow-from-its-picture.md)", () => {
  it("eases its light to the colour it is given, keeps its frame's own, and goes back on null; at once with no fade", async () => {
    const { createPortalGate, DOOR_GLOW_FADE_S } = await import("../src/home.js");
    const gate = createPortalGate({ url: "https://world.example/" }, { label: "A world", color: 0x4cc9f0 });
    expect(gate.glowColor).toBe("#4cc9f0");
    gate.setGlow("#fac36e");
    gate.update(0, DOOR_GLOW_FADE_S / 2);
    const half = gate.glowColor;
    expect(half).not.toBe("#4cc9f0");
    expect(half).not.toBe("#fac36e");
    gate.update(0, DOOR_GLOW_FADE_S);
    expect(gate.glowColor).toBe("#fac36e");
    // Back to the colour it was made with, at once.
    gate.setGlow(null, { fade: 0 });
    expect(gate.glowColor).toBe("#4cc9f0");
    gate.dispose();
  });

  it("is drawn at the stronger strength the owner chose, 1.8 x, whatever its colour", async () => {
    const THREE = await import("three");
    const { createPortalGate, DOOR_GLOW_STRENGTH } = await import("../src/home.js");
    expect(DOOR_GLOW_STRENGTH).toBe(1.8);
    const { doorGlowMaterial } = await import("../src/door-batch.js");
    const gate = createPortalGate({ url: "https://world.example/" }, { label: "A world", color: 0x4cc9f0 });
    // Every doorway's light is drawn by its scene's one light (door-batch.ts), at that strength; its own draws nothing.
    let own = 0;
    gate.group.traverse((o) => void (o.name === "gate-glow" && own++));
    expect(own).toBe(1);
    expect(doorGlowMaterial().uniforms.uStrength!.value).toBe(DOOR_GLOW_STRENGTH);
    expect(doorGlowMaterial().blending).toBe(THREE.AdditiveBlending);
    gate.dispose();
  });
});


describe("a doorway's light is one thing drawn (the performance session: three a doorway, the floor's never left out)", () => {
  it("is the two sheets and the pool in one shape every doorway shares, bounded where the shader draws it", async () => {
    const THREE = await import("three");
    const { createPortalGate, gateGlowGeometry } = await import("../src/home.js");
    const a = createPortalGate({ url: "https://a.example/" }, { label: "A" });
    const b = createPortalGate({ url: "https://b.example/" }, { label: "B", frame: "wire" });
    const lights = (g: typeof a) => {
      const out: THREE.Mesh[] = [];
      g.group.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh && m.name === "gate-glow") out.push(m);
      });
      return out;
    };
    expect(lights(a).length).toBe(1);
    expect(lights(a)[0]!.geometry).toBe(gateGlowGeometry());
    expect(lights(b)[0]!.geometry).toBe(gateGlowGeometry());
    const shape = gateGlowGeometry();
    // Three planes of four corners; the pool's four on the floor.
    expect(shape.getAttribute("position").count).toBe(12);
    expect(Array.from(shape.getAttribute("floor").array)).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1]);
    expect(shape.getIndex()!.count).toBe(18);
    // Drawn where the shader puts the pool too (2.4 m in front and behind), and left out once behind the visitor.
    const box = shape.boundingBox!;
    expect(box.min.z).toBeCloseTo(-2.4);
    expect(box.max.z).toBeCloseTo(2.4);
    expect(lights(a)[0]!.frustumCulled).toBe(true);
    a.dispose();
    b.dispose();
    expect(gateGlowGeometry()).toBe(shape);
  });
});

/** How many times each of a shared draw's buffers was marked to be sent: its matrices, then each instanced attribute. */
const sends = (mesh: THREE.InstancedMesh) => ({
  matrices: mesh.instanceMatrix.version,
  ...Object.fromEntries(Object.entries(mesh.geometry.attributes).filter(([, a]) => (a as THREE.InstancedBufferAttribute).isInstancedBufferAttribute).map(([k, a]) => [k, (a as THREE.BufferAttribute).version])),
});
describe("every doorway's veil, light and frame drawn together, a draw for each a scene (door-batch.ts)", () => {
  /** One drawing of the scene, as three's renderer begins it: matrices first, then the scene's own hook. */
  const draw = (scene: THREE.Scene) => {
    const camera = new THREE.PerspectiveCamera();
    camera.updateMatrixWorld();
    scene.updateMatrixWorld();
    const r = { copyTextureToTexture() {}, extensions: { has: () => false } };
    scene.onBeforeRender(r as unknown as THREE.WebGLRenderer, scene, camera, null as unknown as THREE.WebGLRenderTarget);
  };
  // Kept as 32-bit floats on the graphics card's side: the same within a float's reach.
  const near = (m: THREE.Matrix4, n: THREE.Matrix4) => m.elements.every((v, k) => Math.abs(v - n.elements[k]!) < 1e-6);
  const color3 = (m: THREE.InstancedMesh, i: number) => Array.from((m.geometry.getAttribute("aColor").array as Float32Array).slice(i * 3, i * 3 + 3));

  it("draws each shown doorway's opening and light in its scene's two meshes, where they stand, in their colours", async () => {
    const { createPortalGate } = await import("../src/home.js");
    const { doorBatchesOf, DRAWS_NOTHING } = await import("../src/door-batch.js");
    const scene = new THREE.Scene();
    const room = new THREE.Group();
    scene.add(room);
    const a = createPortalGate({ url: "https://a.example/" }, { color: 0xff0000 });
    const b = createPortalGate({ url: "https://b.example/" }, { color: 0x00ff00, frame: "wire" });
    const hidden = createPortalGate({ url: "https://c.example/" }, { color: 0x0000ff });
    a.group.position.set(-3, 0, -4);
    b.group.position.set(3, 0, -4);
    b.group.rotation.y = 0.5;
    hidden.group.visible = false;
    room.add(a.group, b.group, hidden.group);
    // Each doorway's own opening and light draw nothing: they are what rays meet and where the light stands.
    expect(a.target.material).toBe(DRAWS_NOTHING);
    for (const g of [a, b, hidden]) g.update(1, 0.016);
    draw(scene);
    const [veils, lights, frames, neon] = doorBatchesOf(scene);
    expect(veils!.name).toBe("nswp door veils");
    expect(lights!.name).toBe("nswp door lights");
    expect(frames!.name).toBe("nswp door frames");
    expect(neon!.name).toBe("nswp door neon");
    // The hidden one left out, as three would leave it; each frame in the draw of its look.
    expect(veils!.count).toBe(2);
    expect(lights!.count).toBe(2);
    expect(frames!.count).toBe(1);
    expect(neon!.count).toBe(1);
    const at = new THREE.Matrix4();
    veils!.getMatrixAt(0, at);
    expect(near(at, a.target.matrixWorld)).toBe(true);
    veils!.getMatrixAt(1, at);
    expect(near(at, b.target.matrixWorld)).toBe(true);
    const lightA = a.group.getObjectByName("gate-glow")!;
    lights!.getMatrixAt(0, at);
    expect(near(at, lightA.matrixWorld)).toBe(true);
    const red = new THREE.Color(0xff0000);
    const green = new THREE.Color(0x00ff00);
    expect(color3(veils!, 0)).toEqual([red.r, red.g, red.b].map(Math.fround));
    // Its frame where it stands, in the colour it was made with; the neon one in its own.
    const frameA = a.group.children.find((c) => (c as THREE.Mesh).isMesh && c !== a.target && c.name !== "gate-glow") as THREE.Mesh;
    expect(frameA.material).toBe(DRAWS_NOTHING);
    frames!.getMatrixAt(0, at);
    expect(near(at, frameA.matrixWorld)).toBe(true);
    expect(color3(frames!, 0)).toEqual([red.r, red.g, red.b].map(Math.fround));
    expect(color3(neon!, 0)).toEqual([green.r, green.g, green.b].map(Math.fround));
    // The light in its own colour (`setGlow`), the veil keeping the colour it was made with.
    a.setGlow("#ffffff", { fade: 0 });
    a.update(1.1, 0.016);
    draw(scene);
    expect(color3(lights!, 0)).toEqual([1, 1, 1]);
    expect(color3(veils!, 0)).toEqual([red.r, red.g, red.b].map(Math.fround));
    // Aimed at: that doorway's instance alone.
    a.aimed = 1;
    for (let i = 0; i < 60; i++) a.update(2 + i / 60, 1 / 60);
    draw(scene);
    const aims = lights!.geometry.getAttribute("aAim").array as Float32Array;
    expect(aims[0]).toBeGreaterThan(0.99);
    expect(aims[1]).toBe(0);
    // Its frame's lights answer too, as its own alloy's did.
    expect((frames!.geometry.getAttribute("aAim").array as Float32Array)[0]).toBeGreaterThan(0.99);
    // Culled and sorted round the doorways drawn.
    expect(veils!.boundingSphere!.containsPoint(new THREE.Vector3(-3, 1, -4))).toBe(true);
    expect(veils!.boundingSphere!.containsPoint(new THREE.Vector3(3, 1, -4))).toBe(true);
    // Shown again, and one given back.
    hidden.group.visible = true;
    a.dispose();
    draw(scene);
    expect(doorBatchesOf(scene)[0]!.count).toBe(2);
    for (const g of [b, hidden]) g.dispose();
    draw(scene);
    expect(doorBatchesOf(scene)[0]!.count).toBe(0);
    expect(doorBatchesOf(scene)[0]!.visible).toBe(false);
  });

  describe("the veil behind a picture that covers it", () => {
    /** A doorway with a picture in it, drawn as three draws a scene: the hooks, then each window three draws itself. */
    const setup = async () => {
      vi.stubGlobal("matchMedia", () => ({ matches: false }));
      const { createPortalGate } = await import("../src/home.js");
      const { doorBatchesOf } = await import("../src/door-batch.js");
      const { windowBatchesOf } = await import("../src/window-batch.js");
      const { setPortalPicture } = await import("../src/three.js");
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera();
      camera.position.set(0, 1.6, 4);
      const made = { is: true };
      const r = {
        copyTextureToTexture() {},
        initTexture() {},
        getRenderTarget: () => null,
        getActiveCubeFace: () => 0,
        getActiveMipmapLevel: () => 0,
        setRenderTarget() {},
        extensions: { has: (n: string) => n === "KHR_parallel_shader_compile" },
        properties: { get: (m: THREE.Material) => ({ currentProgram: made.is || m.name !== "nswp portal windows" ? { isReady: () => true, getUniforms: () => ({}) } : undefined }) },
        compileAsync: () => new Promise(() => {}),
      } as unknown as THREE.WebGLRenderer;
      const gate = createPortalGate({ url: "https://seen.example/" }, { color: 0xff0000 });
      scene.add(gate.group);
      let t = 0;
      /** One drawing: how many veils it draws, and what draws the picture. */
      const draw = () => {
        gate.update((t += 0.016), 0.016);
        camera.updateMatrixWorld();
        scene.updateMatrixWorld();
        scene.onBeforeRender(r, scene, camera, null as unknown as THREE.WebGLRenderTarget);
        const own = gate.target.children.filter((c) => c.visible && ((c as THREE.Mesh).material as THREE.Material).visible) as THREE.Mesh[];
        const shared = windowBatchesOf(scene).reduce((n, m) => n + (m.visible ? m.count : 0), 0);
        for (const w of own) w.onBeforeRender(r, scene, camera, w.geometry, w.material as THREE.Material, null as never);
        const veils = doorBatchesOf(scene)[0]!.count;
        scene.onAfterRender(r, scene, camera, null as unknown as THREE.WebGLRenderTarget);
        return { veils, own: own.length, shared };
      };
      return { gate, scene, camera, draw, made, setPortalPicture };
    };
    afterEach(() => {
      vi.unstubAllGlobals();
      vi.useRealTimers();
    });

    it("isn't drawn while the window draws itself, or the shared draw draws it, and is there in every other drawing", async () => {
      const { gate, draw, setPortalPicture } = await setup();
      expect(draw()).toEqual({ veils: 1, own: 0, shared: 0 });
      const w = gate.showThrough(null);
      // From its first drawing, by itself; then the shared draw's; and never a drawing with neither, nor with both.
      const seen = Array.from({ length: 8 }, () => draw());
      expect(seen[0]).toEqual({ veils: 0, own: 1, shared: 0 });
      expect(seen.at(-1)).toEqual({ veils: 0, own: 0, shared: 1 });
      for (const s of seen) expect(s.veils + Math.max(s.own, s.shared)).toBe(1);
      // Its full picture: the window draws itself again.
      setPortalPicture(w, new THREE.Texture(), { fade: 0 });
      expect(draw()).toEqual({ veils: 0, own: 1, shared: 0 });
      setPortalPicture(w, null, { fade: 0 });
      expect(draw()).toEqual({ veils: 0, own: 0, shared: 1 });
      // Hidden, put out by its owner, or taken out: the veil in that same drawing.
      w.visible = false;
      expect(draw()).toEqual({ veils: 1, own: 0, shared: 0 });
      w.visible = true;
      expect(draw().veils).toBe(0);
      (w.material as THREE.Material).visible = false;
      expect(draw()).toEqual({ veils: 1, own: 0, shared: 0 });
      (w.material as THREE.Material).visible = true;
      expect(draw().veils).toBe(0);
      w.removeFromParent();
      expect(draw()).toEqual({ veils: 1, own: 0, shared: 0 });
    });

    it("goes by the window's own drawing while the shared draw's program is being made", async () => {
      vi.useFakeTimers();
      const { gate, draw, made } = await setup();
      made.is = false;
      gate.showThrough(null);
      for (let i = 0; i < 6; i++) expect(draw()).toEqual({ veils: 0, own: 1, shared: 0 });
    });

    it("is there behind a window held back until its own program is made, see-through, smaller, or somewhere else", async () => {
      const { gate, draw } = await setup();
      const w = gate.showThrough(null);
      expect(draw().veils).toBe(0);
      // As `holdUntilWarm` holds a thing: it says it is hidden, whatever it was told.
      Object.defineProperty(w, "visible", { configurable: true, enumerable: true, get: () => false, set: () => {} });
      expect(draw().veils).toBe(1);
      delete (w as { visible?: boolean }).visible;
      w.visible = true;
      expect(draw().veils).toBe(0);
      const m = w.material as THREE.ShaderMaterial;
      m.transparent = true;
      expect(draw().veils).toBe(1);
      m.transparent = false;
      w.scale.setScalar(0.5);
      expect(draw().veils).toBe(1);
      w.scale.setScalar(1);
      w.position.x = 0.4;
      expect(draw().veils).toBe(1);
      w.position.x = 0;
      expect(draw().veils).toBe(0);
    });

    it("isn't drawn from behind either, but behind a flat picture, which would stand mirrored there", async () => {
      const { gate, camera, draw } = await setup();
      const w = gate.showThrough(null);
      // In front, behind, and right in the doorway's plane, where each eye may be on a side of its own.
      for (const z of [4, -4, 0.002, 0]) {
        camera.position.set(z ? 0 : 3, 1.6, z);
        for (let i = 0; i < 4; i++) expect(draw().veils).toBe(0);
      }
      camera.position.set(0, 1.6, -4);
      w.removeFromParent();
      expect(draw().veils).toBe(1);
      gate.showThrough(null, { picture: "flat" });
      expect(draw().veils).toBe(1);
      camera.position.z = 4;
      expect(draw().veils).toBe(0);
    });

    it("leaves the opening pointed at, whatever fills it", async () => {
      const { gate, draw, scene } = await setup();
      gate.showThrough(null);
      expect(draw().veils).toBe(0);
      const hits = () => new THREE.Raycaster(new THREE.Vector3(0, 1, 3), new THREE.Vector3(0, 0, -1)).intersectObject(gate.target, false).length;
      expect(hits()).toBe(1);
      expect(scene.children).toContain(gate.group);
    });
  });

  it("sends a mesh's buffers again only when something in them changed, and is culled round where the doorways are", async () => {
    const { createPortalGate } = await import("../src/home.js");
    const { doorBatchesOf } = await import("../src/door-batch.js");
    const scene = new THREE.Scene();
    const a = createPortalGate({ url: "https://a.example/" }, { color: 0xff0000 });
    const b = createPortalGate({ url: "https://b.example/" }, { color: 0x00ff00 });
    // Where a 32-bit number can't hold them exactly.
    a.group.position.set(-3.1, 0.1, -4.3);
    b.group.position.set(3.3, 0, -4.7);
    b.group.rotation.y = 0.7;
    scene.add(a.group, b.group);
    for (const g of [a, b]) g.update(1, 0.016);
    draw(scene);
    const [veils, lights] = doorBatchesOf(scene);
    const first = { veils: sends(veils!), lights: sends(lights!) };
    // Nothing moved, nothing changed colour: nothing sent again, however many frames.
    for (let i = 0; i < 3; i++) {
      for (const g of [a, b]) g.update(1.1 + i / 60, 1 / 60);
      draw(scene);
    }
    expect({ veils: sends(veils!), lights: sends(lights!) }).toEqual(first);
    // A door moved: the matrices sent, and the mesh culled round its new place; the colours not.
    a.group.position.x = -9;
    draw(scene);
    expect(sends(veils!).matrices).toBe(first.veils.matrices + 1);
    expect(sends(veils!).aColor).toBe(first.veils.aColor);
    expect(veils!.boundingSphere!.containsPoint(new THREE.Vector3(-9, 1, -4.3))).toBe(true);
    // A light's colour changed: its colours sent, its matrices not.
    a.setGlow("#ffffff", { fade: 0 });
    a.update(2, 0.016);
    draw(scene);
    expect(sends(lights!).aColor).toBe(first.lights.aColor + 1);
    expect(sends(lights!).matrices).toBe(first.lights.matrices + 1);
    for (const g of [a, b]) g.dispose();
  });

  it("grows past its first room, keeps one mesh each, and shares the scene's hook with the world's own and the labels'", async () => {
    const { createPortalGate } = await import("../src/home.js");
    const { doorBatchesOf } = await import("../src/door-batch.js");
    const scene = new THREE.Scene();
    let own = 0;
    scene.onBeforeRender = () => void own++;
    const gates = Array.from({ length: 9 }, (_, i) => createPortalGate({ url: `https://d${i}.example/` }, { label: `D${i}`, color: 0x336699 }));
    gates.forEach((g, i) => {
      g.group.position.x = i * 2;
      scene.add(g.group);
      g.update(1, 0.016);
    });
    draw(scene);
    expect(own).toBe(1);
    // Set after the kit hooked it: still called, and the doorways still drawn.
    let later = 0;
    scene.onBeforeRender = () => void later++;
    draw(scene);
    expect(later).toBe(1);
    const [veils, lights] = doorBatchesOf(scene);
    expect(veils!.count).toBe(9);
    expect(lights!.count).toBe(9);
    const root = scene.getObjectByName("nswp-door-batch")!;
    expect(root.children.filter((o) => (o as THREE.InstancedMesh).isInstancedMesh).length).toBe(4);
    // Nine polished frames, one draw.
    expect(doorBatchesOf(scene)[2]!.count).toBe(9);
    // Rays meet the doorways' own openings, never the shared meshes.
    const ray = new THREE.Raycaster(new THREE.Vector3(0, 1, 5), new THREE.Vector3(0, 0, -1));
    ray.camera = new THREE.PerspectiveCamera();
    const hits = ray.intersectObject(scene, true).map((h) => h.object);
    expect(hits).toContain(gates[0]!.target);
    expect(hits.some((o) => (o as THREE.InstancedMesh).isInstancedMesh)).toBe(false);
    for (const g of gates) g.dispose();
  });
});

describe("the doors' shared draws, each shown when its own program is made (holdUntilWarm, warm.ts)", () => {
  afterEach(() => {
    vi.useRealTimers();
  });
  it("shows a kind whose program is made at once, never holds it for another's, and holds none past WARM.doorsWithinMs", async () => {
    vi.useFakeTimers();
    const { createPortalGate } = await import("../src/home.js");
    const { doorBatchesOf } = await import("../src/door-batch.js");
    const { WARM } = await import("../src/warm.js");
    const scene = new THREE.Scene();
    const a = createPortalGate({ url: "https://made.example/" }, { color: 0xff0000 });
    scene.add(a.group);
    a.update(1, 0.016);
    // A browser that compiles on its own threads; the veils' and lights' programs made, the frames' never finishing.
    const made = new Set<THREE.Material>();
    const r = {
      copyTextureToTexture() {},
      extensions: { has: (n: string) => n === "KHR_parallel_shader_compile" },
      properties: { get: (m: THREE.Material) => ({ currentProgram: made.has(m) ? { isReady: () => true, getUniforms: () => ({}) } : undefined }) },
      compileAsync: vi.fn(() => new Promise(() => {})),
    };
    const draw = () => {
      const camera = new THREE.PerspectiveCamera();
      scene.updateMatrixWorld();
      scene.onBeforeRender(r as unknown as THREE.WebGLRenderer, scene, camera, null as unknown as THREE.WebGLRenderTarget);
    };
    draw();
    const [veils, lights, frames] = doorBatchesOf(scene);
    made.add(veils!.material as THREE.Material).add(lights!.material as THREE.Material);
    expect([veils!.visible, lights!.visible, frames!.visible]).toEqual([false, false, false]);
    await Promise.resolve();
    draw();
    // The veil and the light at once; the frame waits on its own program, not theirs.
    expect([veils!.visible, lights!.visible, frames!.visible]).toEqual([true, true, false]);
    vi.advanceTimersByTime(0);
    // Each kind still waiting made on its own: the polished frames and the neon ones.
    expect(r.compileAsync.mock.calls.map((c) => (c as unknown as [THREE.Object3D])[0].name)).toEqual(["nswp door frames", "nswp door neon"]);
    expect(WARM.doorsWithinMs).toBeLessThanOrEqual(200);
    vi.advanceTimersByTime(WARM.doorsWithinMs);
    // Shown when the cap is up, whatever three is still doing: a short hitch in a frame, never bare doors for long.
    expect(frames!.visible).toBe(true);
  });
});
