// The page trials/door-pictures.mjs looks at: three of the kit's doorways with pictures in them, 600 m out as in
// BitPortal's Cyberspace, drawn into a picture of its own as a headset's frame is, never straight to the page. Bundled by
// the trial when it runs; never built into a site.
import * as THREE from "three";
import { createPortalGate, type PortalGate } from "../../packages/sdk/src/home.js";
import { doorVeilMaterial } from "../../packages/sdk/src/door-batch.js";
import { PORTAL_HEIGHT, PORTAL_WIDTH } from "../../packages/sdk/src/gate-size.js";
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
/**
 * The head moves a little, sixty frames: in how many the veils come through the pictures, and how much. `both`: the pictures
 * a centimetre aside, so that the veils are drawn behind them too and distance alone decides.
 */
w.__move = async (bits: 16 | 24, by: "shared" | "own", both = false) => {
  const s = setup(bits);
  s.look(0, 0, 0);
  const windows = s.gates.map((g) => g.showThrough(null));
  for (const window of windows) {
    setPortalPicture(window, picture(), by === "own" ? { fade: 0 } : { fade: 0, layer: "soft" });
    if (both) window.position.x = 0.01;
  }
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
  // Beside the pictures a centimetre of each veil is seen, some 200 pixels in all. The smallest opening here is some 1160.
  return { together, framesWithVeil: seen.filter((n) => n > (both ? 400 : 0)).length, mostPixels: Math.max(...seen), hidden };
};
/**
 * One door seen large, near and at 8 m, straight on and from the side: whether the place shows through between the picture
 * and the frame. A plain sheet in the exact shape of the opening stands where the veil does and is taken away again: each
 * pixel that changes was seen through a gap. `open`: the same with no picture there, so that this measure sees a gap.
 */
w.__rim = async (frame: "alloy" | "wire", spot: { away: number; side: number; at: number; fov: number }, shot = false) => {
  const [RW, RH] = [960, 960];
  const target = new THREE.WebGLRenderTarget(RW, RH, { samples: 4 });
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xffffff);
  const gate = createPortalGate({ url: "https://rim.example/" }, { color: 0x20ff60, frame });
  scene.add(gate.group);
  const window = gate.showThrough(null);
  setPortalPicture(window, picture(), { fade: 0, layer: "soft" });
  const spring = PORTAL_HEIGHT - PORTAL_WIDTH / 2;
  const arch = new THREE.Shape();
  arch.moveTo(-PORTAL_WIDTH / 2, 0).lineTo(-PORTAL_WIDTH / 2, spring).absarc(0, spring, PORTAL_WIDTH / 2, Math.PI, 0, true).lineTo(PORTAL_WIDTH / 2, 0);
  const sheet = new THREE.Mesh(new THREE.ShapeGeometry(arch, 256), new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide }));
  scene.add(sheet);
  const camera = new THREE.PerspectiveCamera(spot.fov, RW / RH, 0.05, 700);
  const a = (spot.side * Math.PI) / 180;
  camera.position.set(Math.sin(a) * spot.away, 1.6, Math.cos(a) * spot.away);
  camera.lookAt(0, spot.at, 0);
  const pixels = new Uint8Array(RW * RH * 4);
  const draw = (withSheet: boolean) => {
    sheet.visible = withSheet;
    gate.update(1, 0.016);
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(target, 0, 0, RW, RH, pixels);
    renderer.setRenderTarget(null);
    return pixels.slice();
  };
  const changed = (x: Uint8Array, y: Uint8Array) => {
    let n = 0;
    let most = 0;
    for (let i = 0; i < x.length; i += 4) {
      const d = Math.max(Math.abs(x[i]! - y[i]!), Math.abs(x[i + 1]! - y[i + 1]!), Math.abs(x[i + 2]! - y[i + 2]!));
      if (d > 24) n++;
      most = Math.max(most, d);
    }
    return { n, most };
  };
  for (let i = 0; i < 40 && shared(scene) < 1; i++) (draw(false), await settle());
  const together = shared(scene);
  const through = changed(draw(true), draw(false));
  const seen = shot ? toPng(draw(false), RW, RH) : null;
  // No picture and no veil: the opening is open.
  window.visible = false;
  doorVeilMaterial().visible = false;
  const open = changed(draw(true), draw(false)).n;
  doorVeilMaterial().visible = true;
  gate.dispose();
  target.dispose();
  return { together, through: through.n, most: through.most, open, seen };
};
/** A place seen all round: red ahead of its door's front; behind it magenta, and yellow a little to the right of that. */
const allRound = (): THREE.Texture => {
  const t = picture();
  const g = (t.image as HTMLCanvasElement).getContext("2d")!;
  const paint = (colour: string, from: number, to: number) => ((g.fillStyle = colour), g.fillRect(from * 256, 0, (to - from) * 256, 128));
  paint("#ff0000", 0, 1);
  paint("#ff00ff", 0.7, 1);
  paint("#ffdc00", 0, 0.3);
  // A word to read, across the way straight out of the door's back: never mirrored.
  g.fillStyle = "#000000";
  g.font = "bold 11px sans-serif";
  g.textAlign = "center";
  for (const x of [0, 256]) g.fillText("BACK", x, 67);
  t.needsUpdate = true;
  return t;
};
/**
 * A door seen from behind, 6.8 m off, as Cyberspace's nearer rows are from its start: in how many of sixty frames of a
 * moving head its veil is seen, how much of each colour, on which side, and how many draws a frame takes.
 */
w.__behind = async (by: "shared" | "own") => {
  const s = setup(24);
  for (const g of s.gates) g.group.visible = false;
  const gate = s.gates[0]!;
  gate.group.visible = true;
  gate.group.position.set(0, 0, FAR_OUT - 6.8);
  gate.group.rotation.y = Math.PI;
  const window = gate.showThrough(null);
  setPortalPicture(window, allRound(), by === "own" ? { fade: 0 } : { fade: 0, layer: "soft" });
  s.look(0, 0, 0);
  for (let i = 0; i < 40 && (by === "own" ? i < 5 : shared(s.scene) < 1); i++) (s.draw(), await settle());
  const together = shared(s.scene);
  let withVeil = 0;
  for (let i = 0; i < 60; i++) {
    s.look(0.08 * Math.sin(i * 0.7), 0.03 * Math.sin(i * 1.1), 0.06 * Math.sin(i * 0.4));
    if (s.veilSeen() > 0) withVeil++;
  }
  s.look(0, 0, 0);
  const p = s.draw();
  const draws = renderer.info.render.calls;
  const of = (is: (r: number, g: number, b: number) => boolean) => {
    let n = 0;
    let x = 0;
    for (let i = 0; i < p.length; i += 4) if (is(p[i]!, p[i + 1]!, p[i + 2]!)) (n++, (x += (i / 4) % W));
    return { n, x: n ? Math.round(x / n) : null };
  };
  const magenta = of((r, g, b) => r > 120 && b > 120 && g < 70);
  const yellow = of((r, g, b) => r > 120 && g > 90 && b < 70);
  const red = of((r, g, b) => r > 120 && g < 50 && b < 50);
  s.camera.fov = 26;
  s.camera.updateProjectionMatrix();
  const seen = toPng(s.draw(), W, H);
  // With the picture hidden the veil fills the opening: that this measure sees one.
  window.visible = false;
  const hidden = s.veilSeen();
  s.done();
  return { together, withVeil, magenta, yellow, red, draws, hidden, seen };
};
const toPng = (p: Uint8Array, wide: number, high: number): string => {
  const c = document.createElement("canvas");
  c.width = wide;
  c.height = high;
  const g = c.getContext("2d")!;
  const img = g.createImageData(wide, high);
  for (let y = 0; y < high; y++) for (let x = 0; x < wide * 4; x++) img.data[y * wide * 4 + x] = x % 4 === 3 ? 255 : p[(high - 1 - y) * wide * 4 + x]!;
  g.putImageData(img, 0, 0);
  return c.toDataURL("image/png");
};
/** The doors with their pictures, for a look. */
w.__show = async () => {
  const s = setup(16);
  s.look(0, 0, 0);
  for (const g of s.gates) setPortalPicture(g.showThrough(null), picture(), { fade: 0, layer: "soft" });
  for (let i = 0; i < 40 && shared(s.scene) < 3; i++) (s.draw(), await settle());
  const seen = toPng(s.draw(), W, H);
  s.done();
  return seen;
};
w.__ready = true;
