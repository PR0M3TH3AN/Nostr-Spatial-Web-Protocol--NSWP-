// The page trials/main-door.mjs looks at: the door to the visitor's main place (packages/sdk/src/main-door.ts) beside a
// standard door, in the kit's own environment. The main place is this page's own (`configure({ defaultMain })`), as a
// world opened by itself has, and the door is told nothing more: the kit finds that it leads there. Bundled by the
// trial when it runs; never built into a site, never deployed.
import * as THREE from "three";
import { configure } from "../../packages/sdk/src/index.js";
import { createPortalGate } from "../../packages/sdk/src/home.js";
import { createEnvironment } from "../../packages/sdk/src/environment.js";

const MAIN = "https://portal.test/walk/cyberspace/";
configure({ defaultAirlock: "https://portal.test/go/", defaultMain: { title: "Cyberspace", url: MAIN } });

const params = new URLSearchParams(location.search);
/** `both`: the main place's door with a standard one beside it; `main` or `plain`: one door, filling the view, for frame times. */
const show = params.get("show") ?? "both";
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.xr.enabled = true;
document.body.style.margin = "0";
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x02030a);
const env = createEnvironment(0x4cc9f0);
scene.add(env.group);
const rig = new THREE.Group();
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 300);
camera.position.y = 1.6;
rig.add(camera);
scene.add(rig);

const gates: ReturnType<typeof createPortalGate>[] = [];
if (show !== "plain") {
  const main = createPortalGate({ url: MAIN }, { label: "Cyberspace", color: 0x4cc9f0 });
  main.group.position.set(show === "both" ? 0.9 : 0, 0, 0);
  gates.push(main);
}
if (show !== "main") {
  const plain = createPortalGate({ url: "https://gallery.test/" }, { label: "The Gallery", color: 0x4cc9f0 });
  plain.group.position.set(show === "both" ? -1.9 : 0, 0, 0);
  gates.push(plain);
}
for (const g of gates) scene.add(g.group);

/** Where the visitor stands and looks: `x`, `z` on the floor, looking at a point at `ly` metres up the door's middle. */
const stand = (x: number, z: number, lx = 0, ly = 1.5) => {
  rig.position.set(x, 0, z);
  if (renderer.xr.isPresenting) {
    // In a headset the head is the device's: the rig is turned so that it looks the way asked.
    rig.rotation.y = Math.atan2(x - lx, z);
    return;
  }
  rig.rotation.y = 0;
  camera.position.set(0, 1.6, 0);
  camera.lookAt(new THREE.Vector3(lx, ly, 0).sub(rig.position));
};
stand(-0.5, 5.2, -0.5, 1.6);

// Frame times, over a count of frames: the gap between frames, as the page sees it.
const gaps: number[] = [];
let last = performance.now();
let t0 = performance.now();
renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.1, (now - last) / 1000);
  gaps.push(now - last);
  if (gaps.length > 600) gaps.shift();
  last = now;
  const t = (now - t0) / 1000;
  for (const g of gates) g.update(t, dt);
  env.update?.(t);
  renderer.render(scene, camera);
});

const w = window as unknown as Record<string, unknown>;
w.__stand = stand;
w.__gates = () => gates.map((g) => ({ main: g.main, height: new THREE.Box3().setFromObject(g.target).getSize(new THREE.Vector3()).y, glow: g.glowColor }));
w.__drawn = () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, programs: renderer.info.programs?.length ?? 0 });
w.__gaps = (n: number) => gaps.slice(-n);
w.__resetGaps = () => void (gaps.length = 0);
/** Draw the view `n` times, each waited on to the end (gl.finish), and say how long each took, in milliseconds. */
w.__timeDraws = (n: number) => {
  const gl = renderer.getContext();
  const out: number[] = [];
  renderer.setAnimationLoop(null);
  for (let i = 0; i < n; i++) {
    const t = performance.now();
    renderer.render(scene, camera);
    gl.finish();
    out.push(performance.now() - t);
  }
  return out;
};
w.__presenting = () => renderer.xr.isPresenting;
w.__restart = () => void (t0 = performance.now());
const enter = document.createElement("button");
enter.textContent = "Enter VR";
enter.style.cssText = "position:fixed;top:8px;left:8px;z-index:9";
enter.onclick = async () => {
  const session = await (navigator as Navigator & { xr: XRSystem }).xr.requestSession("immersive-vr", { optionalFeatures: ["local-floor"] });
  await renderer.xr.setSession(session);
  enter.remove();
};
document.body.append(enter);
w.__ready = true;
