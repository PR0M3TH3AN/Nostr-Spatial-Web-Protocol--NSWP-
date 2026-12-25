// The page public-home-room.mjs opens: a Home's room as a visitor arrives in it, with as many doors as asked for. The
// name, the worlds and their pictures are made up here or are this checkout's own previews; nothing is fetched elsewhere.
import * as THREE from "three";
import { FOYER, buildLayoutEvent, parseLayoutEvent } from "../packages/core/src/index.js";
import { createHome, createPortalGate, mainDoorTries, type PortalGate } from "../packages/sdk/src/home.js";
import { createNameplate } from "../packages/sdk/src/nameplate.js";

const NAMES = ["Night Orchard", "The Glass Library", "Lantern Tarn", "Paper Harbour", "Low Tide", "Moth Station", "The Quiet Mill", "Cloud Allotment", "Copper Garden", "Snowline", "Tin Cathedral"];
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
document.body.style.margin = "0";
renderer.domElement.style.display = "block";
document.body.append(renderer.domElement);
const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 700);
const loader = new THREE.TextureLoader();
const pictures = ((window as unknown as { previews: string[] }).previews ?? []).map(async (p) => {
  const t = await loader.loadAsync(p);
  t.colorSpace = THREE.SRGBColorSpace;
  t.mapping = THREE.EquirectangularReflectionMapping;
  return t;
});
let gates: PortalGate[] = [];
const sees = (x: number, z: number) => z > FOYER.open || (Math.abs(x) < FOYER.side - 0.2 && z > FOYER.back + 0.2);

async function stand(o: { doors: number; arrive: number; main: "found" | readonly [number, number, number]; skip?: readonly number[]; last?: string; fov?: number; yaw?: number; from?: readonly [number, number] }) {
  renderer.setPixelRatio(devicePixelRatio);
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.fov = o.fov ?? 70;
  camera.updateProjectionMatrix();
  const scene = new THREE.Scene();
  const places = FOYER.doors.map((p, i) => [p, i + 1] as const).filter(([, n]) => !o.skip?.includes(n)).slice(0, o.doors);
  const at = (p: readonly number[]) => [p[0]!, p[1]!, p[2]!] as [number, number, number];
  const event = buildLayoutEvent({
    d: "public-home",
    room: { template: "foyer", color: "#101622", accent: "#62c8d8" },
    items: places.map(([p, n], i) => ({ type: "portal", position: at(p), rotation: p[3], args: [`https://world${i + 1}.example/`, o.last && n === 5 ? o.last : NAMES[i]!] })),
  });
  const read = parseLayoutEvent(event);
  if (!read.ok) throw new Error(JSON.stringify(read.errors));
  const home = createHome(read.value);
  scene.add(home.group);
  gates = [...home.portals];
  const doors = places.map(([p]) => [p[0], p[2]] as [number, number]);
  let place: readonly [number, number, number];
  let why = "";
  if (o.main === "found") {
    const got = mainDoorTries({ at: [0, o.arrive], yaw: 0, doors, canStand: sees, canSee: sees }).find((t) => t.why === null)!;
    place = [got.x, got.z, THREE.MathUtils.radToDeg(Math.atan2(-got.x, o.arrive - got.z))];
    why = got.leastBlocked?.was ?? "clear";
  } else place = o.main;
  const back = createPortalGate({ url: "https://bitblocks.network/" }, { label: "Cyberspace", main: true });
  back.group.position.set(place[0], 0, place[1]);
  back.group.rotation.y = THREE.MathUtils.degToRad(place[2]);
  scene.add(back.group);
  const far = (window as unknown as { farNames?: () => { update(dt: number, g: Iterable<PortalGate>, eyes: THREE.Vector3): void } }).farNames?.();
  scene.add(createNameplate({ name: "Ada", about: "I build small places to walk through at night. Most of them have water." }).object);
  const all = await Promise.all(pictures);
  gates.forEach((g, i) => all.length && g.showThrough(all[i % all.length]!, { keepPicture: true }));
  camera.position.set(o.from?.[0] ?? 0, 1.6, o.from?.[1] ?? o.arrive);
  camera.rotation.set(0, THREE.MathUtils.degToRad(o.yaw ?? 0), 0);
  scene.add(camera);
  camera.updateMatrixWorld(true);
  // A door's light and frame are drawn once they are made ready, a few pictures later.
  const eyes = new THREE.Vector3();
  for (let t = 0; t < 3; t += 0.1) {
    home.update(t, 0.1);
    back.update(t, 0.1);
    far?.update(0.1, gates, camera.getWorldPosition(eyes));
    renderer.render(scene, camera);
    await new Promise((r) => requestAnimationFrame(r));
  }
  // Which openings are whole in the view, by their number.
  const whole = places.filter(([p]) => {
    const r = THREE.MathUtils.degToRad(p[3]);
    return [-0.75, 0.75].every((s) => {
      const v = new THREE.Vector3(p[0] + Math.cos(r) * s, 1, p[2] - Math.sin(r) * s).project(camera);
      return v.z < 1 && Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1;
    });
  }).map(([, n]) => n);
  const m = new THREE.Vector3(place[0], 1.4, place[1]).project(camera);
  return { main: place.map((n) => Math.round(n * 100) / 100), why, mainSeen: m.z < 1 && Math.abs(m.x) < 1, whole };
}
(window as unknown as { trial: unknown }).trial = { stand };
