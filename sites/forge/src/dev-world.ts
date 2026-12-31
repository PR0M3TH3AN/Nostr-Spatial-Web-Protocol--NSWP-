/**
 * The dev world (/dev/): a round entrance and five green halls, with a door to every world, room and test we have made.
 * Its doors come from the build (dev-doors.mjs); how the halls share the kit's limits is dev-halls.ts, where things
 * stand dev-plan.ts. Not announced anywhere: a workshop's own page, found from My Worlds.
 */
import * as THREE from "three";
import { configure } from "nswp-sdk";
import { currentForm, watchFov } from "nswp-sdk/three";
import type { UiAction } from "nswp-sdk/ui";
import { startWorld } from "../../shared/world.js";
import { carry } from "./carried-test.js";
import { createDevHalls } from "./dev-halls.js";
import { atDoor, ENTRY, FLOOR, RADIUS, turnOf, viewFor } from "./dev-plan.js";
import { devDoorLeft, noteDevDoor, openOwnPage } from "./dev-way.js";
import { throughLevel } from "./level-link.js";
import { devWorld, doorRows } from "./dev-list.js";
import { testNotes } from "./share-tests.js";

const { halls, doors } = devWorld();
const NIGHT = 0x03100a, TEXT = "#d8ffe6";
const back = devDoorLeft(doors);
let tell = (_line:string) => {};

/** A dark floor with a fine green grid, which fades before it can shimmer. */
function floor() {
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(70, 48).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { night: { value: new THREE.Color(NIGHT) }, ground: { value: new THREE.Color(0x07180f) }, line: { value: new THREE.Color(0x1f8f55) } },
    vertexShader: "varying vec2 at; varying float far; void main() { at = position.xz; vec4 v = modelViewMatrix * vec4(position, 1.); far = length(v.xyz); gl_Position = projectionMatrix * v; }",
    fragmentShader: `uniform vec3 night, ground, line; varying vec2 at; varying float far;
void main() {
  vec2 wide = fwidth(at), near = abs(fract(at - .5) - .5);
  vec2 lit = (1. - smoothstep(vec2(.008), vec2(.008) + wide * 1.5, near)) * min(vec2(1.), .02 / wide);
  gl_FragColor = vec4(mix(mix(ground, line, max(lit.x, lit.y) * .8), night, smoothstep(10., 45., far)), 1.);
  #include <colorspace_fragment>
}`,
  }));
  mesh.name = "dev-floor";
  return mesh;
}

/** A name over each mouth, all in one picture and one draw, each turned to whoever has just arrived. */
function names() {
  const wide = 1024, high = 256, canvas = Object.assign(document.createElement("canvas"), { width: wide, height: high * halls.length });
  const g = canvas.getContext("2d")!, at: number[] = [], uv: number[] = [], index: number[] = [];
  g.textAlign = "center";
  g.textBaseline = "middle";
  halls.forEach((hall, i) => {
    // On two lines, so every one is as large and the outer ones stay in view.
    const words = hall.name.split(" "), half = Math.ceil(words.length / 2);
    const lines = [words.slice(0, half).join(" "), words.slice(half).join(" ")].filter(Boolean);
    g.font = "700 112px system-ui, sans-serif";
    g.fillStyle = new THREE.Color(hall.color).lerp(new THREE.Color(0xffffff), 0.45).getStyle();
    lines.forEach((line, n) => g.fillText(line, wide / 2, i * high + high / 2 + (n - (lines.length - 1) / 2) * 118, wide - 20));
    const a = turnOf(i), x = Math.sin(a) * (RADIUS - 0.05), z = -Math.cos(a) * (RADIUS - 0.05), turn = Math.atan2(-x, ENTRY - z);
    const w = 5.1, h = (w * high) / wide, y = 3.95, from = at.length / 3;
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) {
      const across = (u - 0.5) * w;
      at.push(x + Math.cos(turn) * across, y + (v - 0.5) * h, z - Math.sin(turn) * across);
      uv.push(u, 1 - (i + 1 - v) / halls.length);
    }
    index.push(from, from + 1, from + 2, from, from + 2, from + 3);
  });
  const shape = new THREE.BufferGeometry();
  shape.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  shape.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  shape.setIndex(index);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const mesh = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, fog: false, toneMapped: false }));
  mesh.name = "dev-names";
  return mesh;
}

/** Each mouth framed in its hall's color: two posts and a beam, one draw for all. */
function mouths() {
  const post = new THREE.BoxGeometry(0.07, 3.1, 0.07).translate(0, 1.55, 0), beam = new THREE.BoxGeometry(5.37, 0.07, 0.07).translate(0, 3.1, 0);
  const at: number[] = [], paint: number[] = [], index: number[] = [], v = new THREE.Vector3(), c = new THREE.Color();
  halls.forEach((hall, i) => {
    c.set(hall.color);
    const place = new THREE.Matrix4().makeRotationY(-turnOf(i)).setPosition(Math.sin(turnOf(i)) * RADIUS, 0, -Math.cos(turnOf(i)) * RADIUS);
    for (const [part, x] of [[post, -2.65], [post, 2.65], [beam, 0]] as const) {
      const from = at.length / 3, p = part.getAttribute("position");
      for (let n = 0; n < p.count; n++) {
        v.fromBufferAttribute(p, n).setX(p.getX(n) + x).applyMatrix4(place);
        at.push(v.x, v.y, v.z);
        paint.push(c.r, c.g, c.b);
      }
      for (const n of part.getIndex()!.array) index.push(from + n);
    }
  });
  const shape = new THREE.BufferGeometry();
  shape.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  shape.setAttribute("color", new THREE.Float32BufferAttribute(paint, 3));
  shape.setIndex(index);
  const mesh = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false }));
  mesh.name = "dev-mouths";
  return mesh;
}

/** On a phone held upright only the middle hall fits. This board, seen there alone, says which way the others are. */
function pointer() {
  const canvas = Object.assign(document.createElement("canvas"), { width: 1024, height: 460 }), g = canvas.getContext("2d")!;
  g.fillStyle = "rgba(4,24,14,.88)";
  g.beginPath();
  g.roundRect(0, 0, 1024, 460, 36);
  g.fill();
  g.textBaseline = "middle";
  halls.forEach((hall, i) => {
    g.font = "600 56px system-ui, sans-serif";
    g.fillStyle = hall.color;
    g.fillText(["←", "↖", "↑", "↗", "→"][i]!, 40, 58 + i * 86);
    g.fillStyle = TEXT;
    g.fillText(hall.name, 130, 58 + i * 86, 860);
  });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.764), new THREE.MeshBasicMaterial({ map, transparent: true, fog: false, toneMapped: false }));
  mesh.name = "dev-pointer";
  mesh.position.set(0, 0.75, ENTRY - 3.4);
  mesh.rotation.x = -0.35;
  return mesh;
}

configure({ signerRetry: "in-place" });
let world: ReturnType<typeof createDevHalls> | undefined;
/** Beside the door they went through, or where everybody arrives. */
function arriveAt() {
  if (!back) return { position: [0, 0, ENTRY] as [number, number, number], yaw: 0 };
  const own = doors.filter((d) => d.hall === back.hall);
  return atDoor(halls.findIndex((h) => h.id === back.hall), own.indexOf(back), own.length);
}
void startWorld({
  site: "forge-dev",
  title: "Dev Worlds",
  purpose: "Every world, room and test we've made. Walk through a door, or find one by name in Travel.",
  palette: { ground: NIGHT, accent: 0x36e08a, text: TEXT },
  environment: { skyline: false, constellations: false, dust: false },
  roomPresence: false,
  comments: false,
  items: "none",
  mainDoor: false,
  doors: [],
  entryPoints: { "main-entrance": arriveAt() },
  middle: [0, 0],
  reach: FLOOR,
  welcome: [0, 6.1, -RADIUS - 1],
  sounds: { music: ["/sounds/kit/music/default.ogg", "/sounds/kit/music/default-2.ogg"] },
  openDoor(door, immersive) {
    const dev = world?.devDoorOf(door);
    if (!dev) return door.destination;
    noteDevDoor(dev.id);
    if (!dev.to.path) return door.destination;
    if (dev.test) carry(dev.test);
    const path=throughLevel(dev.to.path,tell);
    if(path)openOwnPage(path, immersive);
    return null;
  },
  build(kit) {
    const { scene, controls } = kit;
    tell=line=>{controls.signal("show:travel");controls.say(line);};
    const sky = scene.getObjectByName("environment");
    if (sky) sky.visible = false;
    scene.background = new THREE.Color(NIGHT);
    scene.fog = new THREE.Fog(NIGHT, 14, 60);
    const board = pointer(), renderer = kit.drawnWith?.renderer;
    const hall = (world = createDevHalls({ halls, doors, text: TEXT, motion: () => controls.theme.motion,
      device: () => (renderer?.xr.isPresenting ? "headset" : currentForm() === "touch" ? "phone" : "desk") }));
    scene.add(floor(), mouths(), names(), board, hall.group);
    if (kit.drawnWith) addEventListener("resize", watchFov(kit.drawnWith.camera as THREE.PerspectiveCamera, { own: () => viewFor(innerWidth, innerHeight), presenting: () => !!renderer?.xr.isPresenting }));
    kit.useHall(hall, { section: false });
    const leave = (path: string) => { noteDevDoor(null); openOwnPage(path, !!renderer?.xr.isPresenting); };
    const toForge: UiAction = { id: "back-to-forge", section: "travel", icon: "raise", label: "Back to Forge", hotbar: true, short: "Forge", act: () => leave("/?tour=return") };
    controls.add(toForge, ...doorRows(halls, doors, (door) => door.resolved ? openOwnPage(door.to.path!, !!renderer?.xr.isPresenting) : kit.takeDoor?.(hall.asHallDoor(door)), () => controls.add(toForge), { head: { tests: testNotes(kit, "travel") } }));
    kit.note("dev-doors", doors);
    let welcome: THREE.Sprite | undefined;
    if (back) controls.say("Back from " + back.name + ".");
    return {
      update() {
        board.visible = !renderer?.xr.isPresenting && innerWidth < innerHeight && hall.active < 0;
        // Looking back from inside a hall, the entrance's sign would stand behind the doors' names.
        if ((welcome ??= kit.standing?.().signs[0])) welcome.visible = hall.active < 0;
        const { gates, pictures, softs, settled } = hall.info();
        kit.note("dev", { active: hall.active, gates, pictures, softs, settled, back: back?.id ?? null });
      },
    };
  },
});
