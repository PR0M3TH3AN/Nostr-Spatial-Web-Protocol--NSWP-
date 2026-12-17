// The page trials/world-details-panel.mjs presses: the kit's world details panel (packages/sdk/src/world-details-panel.ts)
// hung through the kit's panels in a bare scene, pressed the way a world's page presses panels (a ray from the pointer
// at a desk or on a phone, from a controller in a headset). Bundled by the trial when it runs; never built into a
// site, never deployed.
import * as THREE from "three";
import { buildWorldEvent, parseWorldEvent, worldDetails, type WorldInput } from "@nswp/core";
import { createPanels } from "../../packages/sdk/src/panels.js";
import { createDetailsPanel, type DetailsHandle, type DetailsTarget } from "../../packages/sdk/src/world-details-panel.js";

const KEY = "b".repeat(64);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.xr.enabled = true;
document.body.style.margin = "0";
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x02030a);
const rig = new THREE.Group();
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 100);
camera.position.y = 1.6;
rig.add(camera);
scene.add(rig);
const panels = createPanels({ scene, camera });
const details = createDetailsPanel({ panels, camera, flat: () => !renderer.xr.isPresenting });

const w = window as unknown as Record<string, unknown>;
const entered: string[] = [];
let handle: DetailsHandle | null = null;
const input = (await (await fetch("/world.json")).json()) as WorldInput & { warned?: WorldInput };
const detailsOf = (i: WorldInput) => {
  const r = parseWorldEvent({ ...buildWorldEvent(i), pubkey: KEY });
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return worldDetails(r.value);
};
w.__open = (warned = false) => {
  handle = details.open(detailsOf(warned ? input.warned! : input), { onEnter: (d) => void entered.push(d.url) });
  return true;
};
w.__entered = () => entered;
w.__view = () => (handle ? { page: handle.view().view.page, shot: handle.view().view.shot, shots: handle.view().view.shots, revealed: handle.view().view.revealed, boxes: handle.view().layout.boxes.map((b) => b.id) } : null);
w.__videos = () => panels.info().filter((p) => p.kind === "video").map((p) => p.title);
w.__presenting = () => renderer.xr.isPresenting;
/** How large its words are seen from where the eyes are (the headset's own camera while presenting): degrees. */
w.__wordsSeen = () => {
  if (!handle) return null;
  const body = handle.panel.group.getObjectByName(`${handle.panel.id}:body`) as THREE.Mesh | undefined;
  if (!body) return null;
  body.updateWorldMatrix(true, false);
  body.geometry.computeBoundingBox();
  const bb = body.geometry.boundingBox!;
  const left = body.localToWorld(new THREE.Vector3(bb.min.x, 0, 0));
  const right = body.localToWorld(new THREE.Vector3(bb.max.x, 0, 0));
  const eyes = new THREE.Vector3().setFromMatrixPosition((renderer.xr.isPresenting ? renderer.xr.getCamera() : camera).matrixWorld);
  const mid = left.clone().add(right).multiplyScalar(0.5);
  const far = eyes.distanceTo(mid);
  const width = left.distanceTo(right);
  // The description's words: 1.2 of the menu's 13 px, on a panel 640 px wide.
  return { width: Math.round(width * 100) / 100, far: Math.round(far * 100) / 100, degrees: Math.round(THREE.MathUtils.radToDeg(Math.atan((width * (1.2 * 13)) / 640 / far)) * 100) / 100 };
};
w.__closeVideos = () => panels.list().filter((p) => p.source.kind === "video").forEach((p) => p.close());

/** Where a box's centre is in the world: on the panel's body, from its place on the drawing. */
const whereIs = (id: DetailsTarget): THREE.Vector3 | null => {
  if (!handle) return null;
  const L = handle.view().layout;
  const b = L.boxes.find((x) => x.id === id);
  const body = handle.panel.group.getObjectByName(`${handle.panel.id}:body`) as THREE.Mesh | undefined;
  if (!b || !body) return null;
  body.updateWorldMatrix(true, false);
  body.geometry.computeBoundingBox();
  const bb = body.geometry.boundingBox!;
  const u = (b.x + b.w / 2) / L.width;
  const v = (b.y + b.h / 2) / L.height;
  return body.localToWorld(new THREE.Vector3(bb.min.x + u * (bb.max.x - bb.min.x), bb.max.y - v * (bb.max.y - bb.min.y), 0));
};
w.__whereIs = (id: DetailsTarget) => whereIs(id)?.toArray() ?? null;
/** And on the screen, in CSS pixels: for a real press at a desk or on a phone. */
w.__screenOf = (id: DetailsTarget) => {
  const p = whereIs(id);
  if (!p) return null;
  p.project(camera);
  return [((p.x + 1) / 2) * innerWidth, ((1 - p.y) / 2) * innerHeight];
};

// Pressed as a world's page presses panels: a ray, then the panel's own pick and press.
const ray = new THREE.Raycaster();
renderer.domElement.addEventListener("pointerup", (e) => {
  ray.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1), camera);
  const hit = panels.pick(ray);
  if (hit) panels.press(hit);
});
for (const i of [0, 1]) {
  const c = renderer.xr.getController(i);
  rig.add(c);
  c.addEventListener("select", () => {
    c.updateMatrixWorld(true);
    const m = new THREE.Matrix4().extractRotation(c.matrixWorld);
    ray.ray.origin.setFromMatrixPosition(c.matrixWorld);
    ray.ray.direction.set(0, 0, -1).applyMatrix4(m);
    const hit = panels.pick(ray);
    if (hit) panels.press(hit);
  });
}

let last = performance.now();
renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  panels.update(now / 1000, dt);
  renderer.render(scene, camera);
});

const enter = document.createElement("button");
enter.textContent = "Enter VR";
enter.style.cssText = "position:fixed;top:8px;left:8px;z-index:9";
enter.onclick = async () => {
  const session = await (navigator as Navigator & { xr: XRSystem }).xr.requestSession("immersive-vr", { optionalFeatures: ["local-floor"] });
  await renderer.xr.setSession(session);
};
document.body.append(enter);
w.__ready = true;
