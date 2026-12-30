// The page trials/door-pictures.mjs looks at: three of the kit's doorways with pictures in them, 600 m out as in
// BitPortal's Cyberspace, drawn into a picture of its own as a headset's frame is, never straight to the page. Bundled by
// the trial when it runs; never built into a site.
import * as THREE from "three";
import { createPortalGate, type PortalGate } from "../../packages/sdk/src/home.js";
import { doorVeilMaterial } from "../../packages/sdk/src/door-batch.js";
import { windowBatchesOf } from "../../packages/sdk/src/window-batch.js";
import { setPortalPicture } from "../../packages/sdk/src/three.js";

const W = 640;
const H = 480;
const FAR_OUT = 600;
const renderer = new THREE.WebGLRenderer();
renderer.setSize(W, H);
document.body.append(renderer.domElement);

/** A door's small soft picture: one plain red. */
const picture = (): THREE.Texture => {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = "#d02010";
  g.fillRect(0, 0, 256, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearFilter;
  return t;
};
const settle = () => new Promise<void>((done) => setTimeout(done, 30));

/** Three doors, 4, 10 and 20 m ahead, and a picture of `bits` of distance to draw them in. */
const setup = (bits: 16 | 24) => {
  const depth = new THREE.DepthTexture(W, H, bits === 16 ? THREE.UnsignedShortType : THREE.UnsignedIntType);
  const target = new THREE.WebGLRenderTarget(W, H, { depthTexture: depth });
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x2040c0);
  const camera = new THREE.PerspectiveCamera(62, W / H, 0.05, 700);
  const gates: PortalGate[] = [4, 10, 20].map((ahead, i) => {
    const gate = createPortalGate({ url: `https://door-${i}.example/` }, { color: 0x20ff60, frame: "wire" });
    gate.group.position.set((i - 1) * ahead * 0.32, 0, FAR_OUT - ahead);
    scene.add(gate.group);
    return gate;
  });
  const pixels = new Uint8Array(W * H * 4);
  let t = 0;
  const look = (x: number, y: number, turn: number) => {
    camera.position.set(x, 1.6 + y, FAR_OUT);
    camera.rotation.set(0, turn, 0);
  };
  /** One frame into the picture, wiped before it: its pixels. */
  const draw = (at = (t += 0.016)) => {
    for (const g of gates) g.update(at, 0.016);
    renderer.setRenderTarget(target);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(target, 0, 0, W, H, pixels);
    renderer.setRenderTarget(null);
    return pixels.slice();
  };
  /** How many pixels the veils change in this very frame: drawn with them, and with them put out. */
  const veilSeen = () => {
    const at = (t += 0.016);
    const as = draw(at);
    doorVeilMaterial().visible = false;
    const bare = draw(at);
    doorVeilMaterial().visible = true;
    let n = 0;
    for (let i = 0; i < as.length; i += 4) if (Math.abs(as[i]! - bare[i]!) + Math.abs(as[i + 1]! - bare[i + 1]!) + Math.abs(as[i + 2]! - bare[i + 2]!) > 60) n++;
    return n;
  };
  return { scene, camera, gates, look, draw, veilSeen, done: () => (gates.forEach((g) => g.dispose()), target.dispose(), depth.dispose()) };
};
const shared = (scene: THREE.Scene) => windowBatchesOf(scene).reduce((n, m) => n + (m.visible ? m.count : 0), 0);

const w = window as unknown as Record<string, unknown>;
/** Pictures come to the doors one at a time: in which frames nothing at all was drawn, and how the last one looks. */
w.__come = async () => {
  const s = setup(24);
  s.look(0, 0, 0);
  const windows = s.gates.map((g) => g.showThrough(null));
  for (let i = 0; i < 40 && shared(s.scene) < 3; i++) (s.draw(), await settle());
  const together = shared(s.scene);
  let frames = 0;
  const empty: number[] = [];
  for (const window of windows) {
    setPortalPicture(window, picture(), { fade: 0, layer: "soft" });
    for (let i = 0; i < 4; i++) {
      const p = s.draw();
      // The world's own background, in every corner of every frame.
      if (p[2]! < 40) empty.push(frames);
      frames++;
      await settle();
    }
  }
  s.done();
  return { together, frames, empty };
};
/** The head moves a little, sixty frames: in how many the veils come through the pictures, and how much. */
w.__move = async (bits: 16 | 24, by: "shared" | "own") => {
  const s = setup(bits);
  s.look(0, 0, 0);
  const windows = s.gates.map((g) => g.showThrough(null));
  for (const window of windows) setPortalPicture(window, picture(), by === "own" ? { fade: 0 } : { fade: 0, layer: "soft" });
  for (let i = 0; i < 40 && (by === "own" ? i < 5 : shared(s.scene) < 3); i++) (s.draw(), await settle());
  const together = shared(s.scene);
  const seen: number[] = [];
  for (let i = 0; i < 60; i++) {
    s.look(0.08 * Math.sin(i * 0.7), 0.03 * Math.sin(i * 1.1), 0.06 * Math.sin(i * 0.4));
    seen.push(s.veilSeen());
  }
  // With the pictures hidden the veils fill the openings again: that this measure sees a veil at all.
  for (const window of windows) window.visible = false;
  const hidden = s.veilSeen();
  s.done();
  return { together, framesWithVeil: seen.filter((n) => n > 0).length, mostPixels: Math.max(...seen), hidden };
};
/** The doors with their pictures, for a look. */
w.__show = async () => {
  const s = setup(16);
  s.look(0, 0, 0);
  for (const g of s.gates) setPortalPicture(g.showThrough(null), picture(), { fade: 0, layer: "soft" });
  for (let i = 0; i < 40 && shared(s.scene) < 3; i++) (s.draw(), await settle());
  const p = s.draw();
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const img = g.createImageData(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W * 4; x++) img.data[y * W * 4 + x] = x % 4 === 3 ? 255 : p[(H - 1 - y) * W * 4 + x]!;
  g.putImageData(img, 0, 0);
  s.done();
  return c.toDataURL("image/png");
};
w.__ready = true;
