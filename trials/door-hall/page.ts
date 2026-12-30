// The page trials/door-hall.mjs walks: the kit's hall of doors (packages/sdk/src/door-hall.ts) standing in the kit's
// own environment, fed by the trial's server a page at a time, and a visitor walked along it by the trial. Bundled
// by the trial when it runs; never built into a site, never deployed.
import * as THREE from "three";
import { createDoorHall, type HallDevice, type HallPage } from "../../packages/sdk/src/door-hall.js";
import { createEnvironment } from "../../packages/sdk/src/environment.js";
import { PORTAL_HEIGHT, PORTAL_WIDTH } from "../../packages/sdk/src/gate-size.js";
import { portalPictureShown } from "../../packages/sdk/src/three.js";

const params = new URLSearchParams(location.search);
const device = (params.get("device") ?? "desk") as HallDevice;
const look = params.get("look") === "neon" ? "neon" : "plain";
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.xr.enabled = true;
document.body.style.margin = "0";
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x02030a);
scene.add(new THREE.HemisphereLight(0xbfd0ff, 0x1b2a24, 1.2));
const env = createEnvironment(look === "neon" ? 0x00ffd5 : 0x4cc9f0);
scene.add(env.group);
const rig = new THREE.Group();
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 300);
camera.position.y = 1.6;
rig.add(camera);
scene.add(rig);

const hall = createDoorHall({
  device: () => device,
  look,
  color: look === "neon" ? 0x00ffd5 : 0x4cc9f0,
  feed: async (cursor): Promise<HallPage> => {
    const res = await fetch(`/feed?cursor=${encodeURIComponent(cursor ?? "")}`);
    if (!res.ok) throw new Error(`the feed said ${res.status}`);
    return (await res.json()) as HallPage;
  },
});
scene.add(hall.group);

/** Whether a doorway shows its picture, all of it: its window is there from the start, as water, whatever it shows. */
const showsPicture = (gate: ReturnType<typeof hall.gates>[number]) => gate.target.children.some((c) => (portalPictureShown(c) ?? 0) > 0.95);
let along = 0;
let target = 0;
const head = new THREE.Vector3();
let last = performance.now();
renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  // Walked by the trial: a walk's pace towards where it is sent, kept to where the hall lets them stand.
  const step = Math.sign(target - along) * Math.min(Math.abs(target - along), 2.4 * dt * 6);
  if (step && hall.canStand(0, -(along + step))) along += step;
  rig.position.z = -along;
  // Where their head is, as a world's page reads it: its own camera, under the rig, in a headset too (three.js's XR
  // camera is only placed while it draws, so between frames it says where they were at the start).
  camera.getWorldPosition(head);
  hall.update(dt, head, camera);
  env.update?.(now / 1000);
  renderer.render(scene, camera);
});

const w = window as unknown as Record<string, unknown>;
w.__walkTo = (metres: number) => void (target = metres);
w.__along = () => along;
w.__hall = () => hall.info();
w.__drawn = () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures });
/**
 * The doorways whose opening has some part in the picture that was drawn last, nearest first: whether each one's picture may
 * load, and whether it shows. Worked out here, from the opening's own points, and not by asking the hall.
 */
w.__inSight = () => {
  const view = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorld.clone().invert()));
  const at = new THREE.Vector3();
  return hall
    .gates()
    .filter((gate) => {
      for (let x = -4; x <= 4; x++) for (let y = 1; y <= 8; y++) if (view.containsPoint(gate.group.localToWorld(at.set((x / 9) * PORTAL_WIDTH, (y / 9) * PORTAL_HEIGHT, 0)))) return true;
      return false;
    })
    .map((gate) => ({ far: gate.group.getWorldPosition(at).distanceTo(head), mayLoad: hall.doorOf(gate)?.pictureNow === true, shows: showsPicture(gate) }))
    .sort((a, b) => a.far - b.far);
};
w.__presenting = () => renderer.xr.isPresenting;
w.__canStand = (z: number) => hall.canStand(0, z);
let pressed: ReturnType<typeof hall.gates>[number] | null = null;
w.__seeFirstHeld = () => {
  const held = hall.gates().find((gate) => hall.doorOf(gate)?.pictureNow === false);
  if (!held) return null;
  pressed = held;
  hall.seeWhereItLeads(held);
  return hall.doorOf(held)!.picture!.url;
};
/** Whether the door pressed shows where it leads. */
w.__pressedShows = () => !!pressed && showsPicture(pressed);
// A headset session, at a real press (the trial's).
const enter = document.createElement("button");
enter.textContent = "Enter VR";
enter.style.cssText = "position:fixed;top:8px;left:8px;z-index:9";
enter.onclick = async () => {
  const session = await (navigator as Navigator & { xr: XRSystem }).xr.requestSession("immersive-vr", { optionalFeatures: ["local-floor"] });
  await renderer.xr.setSession(session);
};
document.body.append(enter);
w.__ready = true;
