// One label atlas (label-atlas.ts): labels packed on shared 1024² pages in shelves, each page one InstancedMesh, a
// label's words drawn again sent as its own rectangle only, and a label still a sprite where its maker put it. The
// page's canvas and the renderer are stand-ins: three.js runs here without WebGL.
import * as THREE from "three";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ATLAS_GUTTER, ATLAS_PAGE, AtlasLabel, LabelAtlas, makeLabel, setLabelText, ShelfPacker, type AtlasRenderer, type LabelMaker } from "../src/label-atlas.js";

/** These atlases' page: 1024², small enough to fill in a test (the kit's shared atlas is `ATLAS_PAGE`, 2064²). */
const PAGE = 1024;
const pen = new Proxy(
  {},
  {
    get: (_t, key) => (key === "measureText" ? () => ({ width: 10 }) : key === "createRadialGradient" ? () => ({ addColorStop() {} }) : () => {}),
    set: () => true,
  },
);
const g = globalThis as Record<string, unknown>;
const standIns = () => {
  g.document = { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) };
};
beforeAll(async () => {
  standIns();
  await import("../src/presence.js");
}, 60_000);
beforeEach(standIns);
afterEach(() => {
  delete g.document;
});

/** A label maker of a fixed size: `w` pixels across, `rowH` for each line of its words. */
const boxes = (w: number, rowH: number, metres = 1): LabelMaker => ({
  paint(canvas, text) {
    canvas.width = w;
    canvas.height = rowH * text.split("\n").length;
  },
  shape(sprite, canvas) {
    sprite.scale.set(metres, (metres * canvas.height) / canvas.width, 1);
  },
});
/** A renderer that keeps what it was asked to send. */
const renderer = () => {
  const sent: { src: { width: number; height: number }; dst: THREE.Texture; at: [number, number] }[] = [];
  const r: AtlasRenderer = {
    copyTextureToTexture(src, dst, _region, at) {
      const image = src.image as { width: number; height: number };
      sent.push({ src: { width: image.width, height: image.height }, dst, at: [at!.x, at!.y] });
    },
  };
  return { r, sent };
};
const world = () => {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(0, 1.6, 5);
  camera.updateMatrixWorld();
  return { scene, camera };
};
/** One drawing of the scene, as three's renderer begins it: matrices first, then the scene's own hook. */
const draw = (scene: THREE.Scene, camera: THREE.Camera, r: AtlasRenderer) => {
  scene.updateMatrixWorld();
  scene.onBeforeRender(r as unknown as THREE.WebGLRenderer, scene, camera, null as unknown as THREE.WebGLRenderTarget);
};

describe("the shelf packer", () => {
  it("packs along a shelf, opens a shelf under the last, says when the page is full, and reuses what is freed", () => {
    const p = new ShelfPacker(100);
    const a = p.place(40, 30)!;
    const b = p.place(40, 30)!;
    expect([a, b]).toEqual([{ x: 0, y: 0, w: 40, h: 30 }, { x: 40, y: 0, w: 40, h: 30 }]);
    // No room left on the shelf: a new shelf under it.
    const c = p.place(40, 30)!;
    expect(c).toEqual({ x: 0, y: 30, w: 40, h: 30 });
    // A short one on the shelf it wastes least of.
    expect(p.place(20, 25)).toEqual({ x: 80, y: 0, w: 20, h: 25 });
    // Too tall for what is left, and too big for any page.
    expect(p.place(10, 50)).toBeNull();
    expect(p.place(101, 10)).toBeNull();
    // Freed and given again; free space side by side joined into one.
    p.free(a);
    p.free(b);
    expect(p.shelves[0]!.spans[0]).toEqual({ x: 0, w: 80, used: false });
    expect(p.place(70, 30)).toEqual({ x: 0, y: 0, w: 70, h: 30 });
    // The last shelf emptied goes, and its height is the page's again.
    p.free(c);
    expect(p.shelves.length).toBe(1);
    expect(p.place(100, 70)).toEqual({ x: 0, y: 30, w: 100, h: 70 });
  });
});

describe("the label atlas", () => {
  it("puts a full-width label in a rectangle of its own size with a gutter above and below, and a new page when one is full", () => {
    const atlas = new LabelAtlas(PAGE);
    // A one-line textSprite: 1024 × 136.
    const labels = Array.from({ length: 8 }, () => makeLabel("one", boxes(1024, 136), { depthWrite: false }, {}, atlas) as AtlasLabel);
    expect(labels.every((l) => l instanceof AtlasLabel && l instanceof THREE.Sprite && l.isSprite)).toBe(true);
    const first = labels[0]!.slot!;
    expect(first.rect).toEqual({ x: 0, y: 0, w: 1024, h: 136 + 2 * ATLAS_GUTTER });
    expect([first.padX, first.padY]).toEqual([0, ATLAS_GUTTER]);
    // Seven to a page (7 × 144 = 1008), the eighth on a second.
    expect(labels.map((l) => l.slot!.page.index)).toEqual([0, 0, 0, 0, 0, 0, 0, 1]);
    expect(atlas.pages.map((p) => [p.texture.image.width, p.texture.image.height])).toEqual([
      [PAGE, PAGE],
      [PAGE, PAGE],
    ]);
  });

  it("the kit's own page holds two columns of 1024-wide labels with their edges: sixteen one-line labels on one page", () => {
    expect(ATLAS_PAGE).toBe(2 * (1024 + 2 * ATLAS_GUTTER));
    const atlas = new LabelAtlas(ATLAS_PAGE);
    // Fourteen rows of 144 is 2016; two of 1032 to a row, so 28 fit. Sixteen, as at the Tour's arrival, are one page.
    const labels = Array.from({ length: 16 }, () => makeLabel("one", boxes(1024, 136), { depthWrite: false }, {}, atlas) as AtlasLabel);
    expect(new Set(labels.map((l) => l.slot!.page.index))).toEqual(new Set([0]));
    expect(new Set(labels.map((l) => l.slot!.rect.x))).toEqual(new Set([0, 1024 + 2 * ATLAS_GUTTER]));
  });

  it("draws ten labels on one page as one InstancedMesh of ten, each with its own rectangle and size", () => {
    const atlas = new LabelAtlas(PAGE);
    const { scene, camera } = world();
    const { r, sent } = renderer();
    const labels = Array.from({ length: 10 }, (_, i) => {
      const l = makeLabel("x", boxes(200, 50, 0.5 + i * 0.1), { depthWrite: false }, {}, atlas) as AtlasLabel;
      l.position.set(i - 5, 2, -i);
      scene.add(l);
      return l;
    });
    draw(scene, camera, r);
    const batches = atlas.batchesOf(scene);
    expect(batches.length).toBe(1);
    const mesh = batches[0]!.mesh;
    expect(mesh).toBeInstanceOf(THREE.InstancedMesh);
    expect(mesh.count).toBe(10);
    expect(mesh.visible).toBe(true);
    // Each rectangle sent once, of its own size, never the page.
    expect(sent.length).toBe(10);
    // 200 × 50 with its gutter, each side on a multiple of four: 208 × 60.
    expect(sent.every((s) => s.src.width === 208 && s.src.height === 60 && s.dst === atlas.pages[0]!.texture)).toBe(true);
    // The instances are drawn farthest first; each carries its own label's rectangle and size.
    const uv = mesh.geometry.getAttribute("labelUv");
    const m = new THREE.Matrix4();
    for (let i = 0; i < 10; i++) {
      mesh.getMatrixAt(i, m);
      const at = new THREE.Vector3().setFromMatrixPosition(m);
      const label = labels.find((l) => l.position.equals(at))!;
      expect(label, `instance ${i}`).toBeDefined();
      const s = label.slot!;
      const left = (s.rect.x + s.padX) / PAGE;
      const top = 1 - (s.rect.y + s.padY) / PAGE;
      expect([uv.getX(i), uv.getY(i), uv.getZ(i), uv.getW(i)].map((v) => +v.toFixed(5))).toEqual([left, top - 50 / PAGE, left + 200 / PAGE, top].map((v) => +Math.fround(v).toFixed(5)));
      expect(new THREE.Vector3().setFromMatrixScale(m).toArray().map((v) => +v.toFixed(5))).toEqual(label.scale.toArray().map((v) => +v.toFixed(5)));
    }
    // Farthest first: the deepest (z -9) is the first drawn.
    mesh.getMatrixAt(0, m);
    expect(new THREE.Vector3().setFromMatrixPosition(m).z).toBe(-9);
  });

  it("sends its page's buffers again only when a label moved or changed, at places a 32-bit number can't hold", () => {
    const atlas = new LabelAtlas(PAGE);
    const { scene, camera } = world();
    const { r } = renderer();
    const labels = Array.from({ length: 3 }, (_, i) => {
      const l = makeLabel("x", boxes(200, 50, 0.7), { depthWrite: false }, {}, atlas) as AtlasLabel;
      l.position.set(0.1 + i, 1.3, -2.7 - i);
      scene.add(l);
      return l;
    });
    draw(scene, camera, r);
    const mesh = atlas.batchesOf(scene)[0]!.mesh;
    const sends = () => [mesh.instanceMatrix.version, mesh.geometry.getAttribute("labelUv").version];
    const first = sends();
    draw(scene, camera, r);
    draw(scene, camera, r);
    expect(sends()).toEqual(first);
    labels[1]!.position.y += 0.5;
    draw(scene, camera, r);
    expect(sends()).toEqual([first[0]! + 1, first[1]! + 1]);
  });

  it("follows its parent's world transform each frame, a hidden parent hides it, and the material's visible still hides it", () => {
    const atlas = new LabelAtlas(PAGE);
    const { scene, camera } = world();
    const { r } = renderer();
    const head = new THREE.Group();
    scene.add(head);
    const card = makeLabel("Ana", boxes(1024, 136, 0.5), { depthWrite: false }, {}, atlas) as AtlasLabel;
    card.position.set(0, 0.42, 0);
    head.add(card);
    head.position.set(3, 1.6, -2);
    head.rotation.y = 1;
    draw(scene, camera, r);
    const mesh = () => atlas.batchesOf(scene)[0]!.mesh;
    const m = new THREE.Matrix4();
    mesh().getMatrixAt(0, m);
    expect(m.toArray().map((v) => +v.toFixed(5))).toEqual(card.matrixWorld.toArray().map((v) => +Math.fround(v).toFixed(5)));
    expect(new THREE.Vector3().setFromMatrixPosition(m).toArray().map((v) => +v.toFixed(5))).toEqual([3, 2.02, -2]);
    head.position.x = -1;
    draw(scene, camera, r);
    mesh().getMatrixAt(0, m);
    expect(+new THREE.Vector3().setFromMatrixPosition(m).x.toFixed(5)).toBe(-1);
    // Three never draws the card itself while the atlas does.
    expect(card.material.visible).toBe(false);
    head.visible = false;
    draw(scene, camera, r);
    expect(mesh().count).toBe(0);
    expect(mesh().visible).toBe(false);
    head.visible = true;
    card.material.visible = false;
    draw(scene, camera, r);
    expect(mesh().count).toBe(0);
    card.material.visible = true;
    card.material.opacity = 0.4;
    draw(scene, camera, r);
    expect(mesh().count).toBe(1);
    expect(mesh().geometry.getAttribute("labelTint").getW(0)).toBeCloseTo(0.4);
    // Taken out of the scene: not drawn.
    head.remove(card);
    draw(scene, camera, r);
    expect(mesh().count).toBe(0);
  });

  it("sends only a label's own rectangle when its words change, and moves it when they outgrow it", () => {
    const atlas = new LabelAtlas(PAGE);
    const { scene, camera } = world();
    const { r, sent } = renderer();
    const sign = makeLabel("Door\naddress", boxes(1024, 72), { depthWrite: false }, {}, atlas) as AtlasLabel;
    const other = makeLabel("Other", boxes(1024, 72), { depthWrite: false }, {}, atlas) as AtlasLabel;
    scene.add(sign, other);
    draw(scene, camera, r);
    expect(sent.length).toBe(2);
    sent.length = 0;
    // Nothing changed: nothing sent.
    draw(scene, camera, r);
    expect(sent.length).toBe(0);
    const slot = sign.slot!;
    // The same size: its own rectangle, where it was.
    expect(setLabelText(sign, "Door\nnew address")).toBe(true);
    draw(scene, camera, r);
    expect(sent).toEqual([{ src: { width: slot.rect.w, height: slot.rect.h }, dst: slot.page.texture, at: [slot.rect.x, PAGE - slot.rect.y - slot.rect.h] }]);
    expect(sign.slot).toBe(slot);
    sent.length = 0;
    // A line more than its rectangle holds: a new rectangle, the old one freed, and only the new one sent.
    const was = { ...slot.rect };
    setLabelText(sign, "Door\naddress\n4.5 stars");
    expect(sign.slot!.rect).not.toEqual(was);
    expect(sign.scale.y).toBeCloseTo((3 * 72) / 1024);
    draw(scene, camera, r);
    expect(sent.length).toBe(1);
    expect(sent[0]!.src).toEqual({ width: 1024, height: 3 * 72 + 2 * ATLAS_GUTTER });
    // The freed rectangle is given to the next label that fits it.
    const next = makeLabel("Next\ntwo", boxes(1024, 72), { depthWrite: false }, {}, atlas) as AtlasLabel;
    expect(next.slot!.rect).toEqual(was);
  });

  it("frees its rectangle and lowers the count when its material is given back", () => {
    const atlas = new LabelAtlas(PAGE);
    const { scene, camera } = world();
    const { r } = renderer();
    const labels = Array.from({ length: 3 }, () => makeLabel("x", boxes(300, 60), { depthWrite: false }, {}, atlas) as AtlasLabel);
    scene.add(...labels);
    draw(scene, camera, r);
    expect(atlas.batchesOf(scene)[0]!.mesh.count).toBe(3);
    const gone = labels[1]!;
    const rect = gone.slot!.rect;
    scene.remove(gone);
    gone.material.map?.dispose();
    gone.material.dispose();
    expect(gone.slot).toBeNull();
    expect(atlas.labels).not.toContain(gone);
    draw(scene, camera, r);
    expect(atlas.batchesOf(scene)[0]!.mesh.count).toBe(2);
    expect(atlas.pages[0]!.packer.shelves[0]!.spans.find((s) => s.x === rect.x)!.used).toBe(false);
  });

  it("draws labels in a different state (depth test off, a draw order) in a mesh of their own, with that state", () => {
    const atlas = new LabelAtlas(PAGE);
    const { scene, camera } = world();
    const { r } = renderer();
    const plain = makeLabel("a", boxes(300, 60), { depthWrite: false }, {}, atlas);
    const over = makeLabel("b", boxes(300, 60), { depthWrite: false }, {}, atlas);
    over.renderOrder = 5;
    over.material.depthTest = false;
    scene.add(plain, over);
    draw(scene, camera, r);
    const batches = atlas.batchesOf(scene);
    expect(batches.length).toBe(2);
    const own = batches.find((b) => b.mesh.renderOrder === 5)!;
    expect(own.mesh.count).toBe(1);
    expect(own.material.depthTest).toBe(false);
    expect(own.material.depthWrite).toBe(false);
    expect(own.material.transparent).toBe(true);
    expect(batches.find((b) => b !== own)!.material.depthTest).toBe(true);
  });

  it("keeps a world's own scene.onBeforeRender, set before or after its first label", () => {
    const atlas = new LabelAtlas(PAGE);
    const { scene, camera } = world();
    const { r } = renderer();
    const calls: string[] = [];
    scene.onBeforeRender = () => void calls.push("before");
    scene.add(makeLabel("a", boxes(300, 60), { depthWrite: false }, {}, atlas));
    draw(scene, camera, r);
    // A world that sets its own afterwards (the Forge does) keeps the atlas's too.
    scene.onBeforeRender = () => void calls.push("after");
    draw(scene, camera, r);
    expect(calls).toEqual(["before", "after"]);
    expect(atlas.batchesOf(scene)[0]!.mesh.count).toBe(1);
  });

  it("is found by a ray as the sprite it is; the page's mesh never is", () => {
    const atlas = new LabelAtlas(PAGE);
    const { scene, camera } = world();
    const { r } = renderer();
    const sign = makeLabel("a", boxes(300, 60, 2), { depthWrite: false }, {}, atlas);
    sign.position.set(0, 1.6, 0);
    scene.add(sign);
    draw(scene, camera, r);
    const ray = new THREE.Raycaster(new THREE.Vector3(0, 1.6, 5), new THREE.Vector3(0, 0, -1));
    ray.camera = camera;
    const hits = ray.intersectObject(scene, true);
    expect(hits.map((h) => h.object)).toEqual([sign]);
  });

  it("leaves a label bigger than a page to draw itself, as a sprite of its own", () => {
    const atlas = new LabelAtlas(PAGE);
    const big = makeLabel("x", boxes(2048, 100), { depthWrite: false }, {}, atlas) as AtlasLabel;
    expect(big.slot).toBeNull();
    expect(big.material.visible).toBe(true);
    expect(big.material.map).toBeInstanceOf(THREE.CanvasTexture);
    // Words that fit a page again: into the atlas.
    big.maker.paint = (canvas, text) => {
      canvas.width = 512;
      canvas.height = 40 * text.length;
    };
    setLabelText(big, "y");
    expect(big.slot).not.toBeNull();
    expect(big.material.visible).toBe(false);
  });
});

describe("textSprite and speechSprite", () => {
  it("come from the shared atlas at today's canvas size, and as a plain sprite as before with { atlas: false }", async () => {
    const { textSprite, speechSprite } = await import("../src/presence.js");
    const { labelAtlas } = await import("../src/label-atlas.js");
    const sign = textSprite("Gallery\nwss://example", "#fff", 2.2);
    expect(sign).toBeInstanceOf(AtlasLabel);
    expect(labelAtlas.labels).toContain(sign);
    const s = (sign as AtlasLabel).slot!;
    expect([s.w, s.h]).toEqual([1024, 64 + 2 * 72]);
    expect(sign.scale.toArray().map((v) => +v.toFixed(4))).toEqual([2.2, +((2.2 * 208) / 1024).toFixed(4), 1]);
    expect(sign.material.depthWrite).toBe(false);
    sign.material.dispose();
    expect(labelAtlas.labels).not.toContain(sign);

    const own = textSprite("Gallery", "#fff", 2.2, { atlas: false });
    expect(own).not.toBeInstanceOf(AtlasLabel);
    expect(own.constructor).toBe(THREE.Sprite);
    expect(own.material.visible).toBe(true);
    expect((own.material.map!.image as { width: number; height: number }).height).toBe(136);
    expect(setLabelText(own, "Gallery\nmore")).toBe(true);
    expect((own.material.map!.image as { height: number }).height).toBe(208);
    expect(own.scale.y).toBeCloseTo((2.2 * 208) / 1024);

    const bubble = speechSprite("hello");
    expect(bubble).toBeInstanceOf(AtlasLabel);
    expect(bubble.center.toArray()).toEqual([0.5, 0]);
    expect(bubble.material.transparent).toBe(true);
    bubble.material.dispose();
  });
});

describe("createHalo", () => {
  it("draws a world's halos as one batch of added light, each in its own colour, apart from the words", async () => {
    const { createHalo } = await import("../src/home.js");
    const { textSprite } = await import("../src/presence.js");
    const { labelAtlas } = await import("../src/label-atlas.js");
    const { scene, camera } = world();
    const { r } = renderer();
    const colours = ["#ff3366", "#33ccff", "#ffcc00", "#66ff99", "#cc66ff", "#ffffff", "#ff9933", "#3366ff"];
    const halos = colours.map((c, i) => {
      const h = createHalo(c, 1.2);
      h.position.set(i * 2 - 7, 1.64, -3);
      scene.add(h);
      return h;
    });
    const signs = [textSprite("One", "#fff", 2), textSprite("Two", "#fff", 2)];
    scene.add(...signs);
    draw(scene, camera, r);
    expect(halos.every((h) => h instanceof AtlasLabel && labelAtlas.labels.includes(h as AtlasLabel))).toBe(true);
    expect(halos.map((h) => h.material.color.getHexString())).toEqual(colours.map((c) => c.slice(1)));
    expect(halos[0]!.scale.toArray()).toEqual([1.2, 1.2, 1.2]);
    const batches = labelAtlas.batchesOf(scene);
    expect(batches.length).toBe(2);
    const added = batches.find((b) => b.material.blending === THREE.AdditiveBlending)!;
    expect(added.mesh.count).toBe(8);
    expect(added.material.depthWrite).toBe(false);
    expect(batches.find((b) => b !== added)!.mesh.count).toBe(2);
    for (const o of [...halos, ...signs]) o.material.dispose();
  }, 60_000);
});
