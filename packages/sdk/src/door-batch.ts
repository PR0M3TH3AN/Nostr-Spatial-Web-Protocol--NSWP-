/**
 * Every doorway's opening (its veil) and every doorway's light (`gateGlow`'s two sheets and its pool), drawn together:
 * one draw for all the veils a scene and one for all the lights, where each doorway was two draws of its own (a draw
 * for each eye in a headset). With three doorways in view that was six draws an eye; it is two. A door hall's row of
 * doorways is still two.
 *
 * - Each doorway keeps its own meshes, where they were, as what a ray meets (`target`, the opening) and as where its
 *   light stands, with a material that draws nothing. Each time a scene is drawn (`onSceneFrame`), after three has
 *   worked out where everything is, every doorway's meshes that three would draw (everything over them visible, up to
 *   that scene) are written into the scene's two instanced meshes: where they stand, their colour and how aimed at they
 *   are. Nothing is made new in a frame.
 * - The shaders are the doorway's own, with its colour and aim read from the instance instead of a uniform; the
 *   clock is every doorway's (they were all handed the same one). The lights add, so their order never mattered;
 *   the veils are solid.
 * - A veil a picture covers is not drawn (`covered`): the window stands 4 mm before it, too little where distance is kept
 *   in 16 bits. It is there again in the first drawing the window isn't in.
 * - Each point is brought before the eye first and projected then: `projectionMatrix * (viewMatrix * …)`. Without the
 *   brackets the card multiplies the matrices first, and 600 m from the world's middle that loses more than those 4 mm:
 *   the veil stood before the picture, a whole door at a time, and changed with every move of the head.
 * - Their frames too: every polished arch (alloy) one draw, every neon one (`frame: "wire"`) another, each in its
 *   doorway's colour and answering its aim, as its own material did.
 * - The main place's door is not here: its frame, hyperspace, light and sign are its own two draws (main-door.ts).
 */
import * as THREE from "three";
import { DOOR_GLOW_STRENGTH, PORTAL_HEIGHT, PORTAL_SPRING as SPRING, PORTAL_WIDTH } from "./gate-size.js";
import { createAlloy } from "./alloy.js";
import { batchPut, batchPut3, batchPutMatrix } from "./batch-put.js";
import { onSceneFrameLast } from "./scene-frame.js";
import { holdUntilWarm, WARM } from "./warm.js";
import { windowDrawnNow } from "./window-batch.js";

/** A doorway drawn here: its opening and light meshes, their colours (read each frame) and how aimed at it is. */
export interface BatchedDoor {
  veil: THREE.Mesh;
  glow: THREE.Mesh;
  /** Its frame, polished (`"alloy"`) or neon (`"wire"`), in `veilColor`, the colour the doorway was made with. */
  frame: THREE.Mesh;
  frameKind: "alloy" | "wire";
  veilColor: THREE.Color;
  glowColor: THREE.Color;
  aim: number;
}
/** The shapes every doorway shares (home.ts): its light's, and its frame's in either look. */
export interface DoorShapes {
  glow: () => THREE.BufferGeometry;
  arch: () => THREE.BufferGeometry;
  wire: () => THREE.BufferGeometry;
}

const doors = new Set<BatchedDoor>();
const shared = { time: { value: 0 } };

/** What draws nothing: a doorway's own opening and light, kept for rays and to say where they stand. */
export const DRAWS_NOTHING = new THREE.MeshBasicMaterial({ visible: false });

const VEIL_SHADER = {
  vertexShader: `attribute vec3 aColor; attribute float aAim; varying vec2 vUv; varying vec3 vColor; varying float vAim;
    void main(){ vUv = uv; vColor = aColor; vAim = aAim; gl_Position = projectionMatrix * (modelViewMatrix * (instanceMatrix * vec4(position, 1.0))); }`,
  fragmentShader: `uniform float uTime; uniform vec2 uSize; uniform float uSpring; varying vec2 vUv; varying vec3 vColor; varying float vAim;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      // Distance to the nearest edge of a honeycomb, and which cell this is.
      vec3 comb(vec2 p){
        vec2 r = vec2(1.0, 1.7320508);
        vec2 a = mod(p, r) - r * 0.5;
        vec2 b = mod(p - r * 0.5, r) - r * 0.5;
        vec2 g = dot(a, a) < dot(b, b) ? a : b;
        float edge = 0.5 - max(abs(g.x), dot(abs(g), normalize(r)));
        return vec3(edge, p - g);
      }
      void main(){
        vec3 uColor = vColor;
        float uAim = vAim;
        vec2 p = vec2((vUv.x - 0.5) * uSize.x, vUv.y * uSize.y);
        float half_ = uSize.x * 0.5;
        float d = p.y < uSpring ? half_ - abs(p.x) : half_ - length(p - vec2(0.0, uSpring));
        if (d < 0.0) discard;
        vec2 mid = vec2(0.0, uSize.y * 0.52);
        float deep = 1.0 - smoothstep(0.0, 1.15, length((p - mid) * vec2(1.0, 0.72)));
        vec3 c = mix(vec3(0.004, 0.007, 0.012), uColor * 0.2, deep);
        // The honeycomb: faint lines, and a cell here and there lit for a while.
        vec3 h = comb(p * 9.0 + vec2(0.0, uTime * 0.12));
        float cell = hash(h.yz);
        float lit = smoothstep(0.86, 1.0, sin(uTime * (0.35 + cell * 0.6) + cell * 40.0) * 0.5 + 0.5) * step(0.7, cell);
        c += uColor * (smoothstep(0.045, 0.0, h.x) * (0.1 + 0.2 * deep) + lit * 0.32 * smoothstep(0.0, 0.2, h.x));
        // A band of light rising, and the glow at the heart of it.
        float band = smoothstep(0.16, 0.0, abs(fract(p.y * 0.36 - uTime * 0.07) - 0.5) - 0.02);
        c += uColor * band * 0.12;
        c += (uColor * 0.85 + 0.25) * pow(deep, 3.0) * (0.36 + 0.4 * uAim);
        // Darker towards the frame, so it reads as set back into it.
        c *= 0.45 + 0.55 * smoothstep(0.0, 0.22, d);
        c *= 1.0 + uAim * 0.5;
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
};

const GLOW_SHADER = {
  vertexShader: `attribute float floor; attribute vec3 aColor; attribute float aAim; varying vec2 vAt; varying float vFloor; varying vec3 vColor; varying float vAim;
    void main(){ vAt = position.xy; vFloor = floor; vColor = aColor; vAim = aAim; vec3 p = floor > 0.5 ? vec3(position.x, 0.014, position.y) : position; gl_Position = projectionMatrix * (modelViewMatrix * (instanceMatrix * vec4(p, 1.0))); }`,
  fragmentShader: `uniform float uSpring; uniform float uRadius; uniform float uStrength; varying vec2 vAt; varying float vFloor; varying vec3 vColor; varying float vAim;
      void main(){
        float a;
        if (vFloor > 0.5) {
          // On the floor: brightest under the opening, gone a couple of metres out.
          vec2 q = vAt / vec2(1.7, 2.4);
          a = pow(max(1.0 - dot(q, q), 0.0), 2.0) * 0.2;
        } else {
          float d = vAt.y < uSpring ? abs(abs(vAt.x) - uRadius) : abs(length(vAt - vec2(0.0, uSpring)) - uRadius);
          a = (exp(-d * 5.0) * 0.16 + exp(-d * 18.0) * 0.2) * smoothstep(-0.02, 0.5, vAt.y);
        }
        gl_FragColor = vec4(vColor, a * (0.8 + 0.6 * vAim) * uStrength);
        #include <colorspace_fragment>
      }`,
};

let veilMaterial: THREE.ShaderMaterial | null = null;
let glowMaterial: THREE.ShaderMaterial | null = null;
/** The veils' material, every scene's (its clock is every doorway's). */
export function doorVeilMaterial(): THREE.ShaderMaterial {
  return (veilMaterial ??= new THREE.ShaderMaterial({
    name: "nswp door veils",
    side: THREE.DoubleSide,
    uniforms: { uTime: shared.time, uSize: { value: new THREE.Vector2(PORTAL_WIDTH, PORTAL_HEIGHT) }, uSpring: { value: SPRING } },
    ...VEIL_SHADER,
  }));
}
/** The lights' material, every scene's: added light, drawn at the owner's strength (`DOOR_GLOW_STRENGTH`). */
export function doorGlowMaterial(): THREE.ShaderMaterial {
  return (glowMaterial ??= new THREE.ShaderMaterial({
    name: "nswp door lights",
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { uSpring: { value: SPRING }, uRadius: { value: PORTAL_WIDTH / 2 + 0.09 }, uStrength: { value: DOOR_GLOW_STRENGTH } },
    ...GLOW_SHADER,
  }));
}

let frameMaterial: THREE.ShaderMaterial | null = null;
/**
 * The polished frames' material, every scene's: alloy at a doorway's gloss, its colour (`uAccent`) and aim (`uAim`)
 * read from the instance, on every doorway's clock.
 */
export function doorFrameMaterial(): THREE.ShaderMaterial {
  if (frameMaterial) return frameMaterial;
  const m = createAlloy(0xffffff, { gloss: 0.75 });
  m.name = "nswp door frames";
  m.uniforms.uTime = shared.time;
  m.vertexShader = m.vertexShader.replace("attribute vec3 tone;", "attribute vec3 aColor; attribute float aAim; varying vec3 vAccent; varying float vAimed; attribute vec3 tone;").replace("vTone = tone;", "vTone = tone; vAccent = aColor; vAimed = aAim;");
  const f = m.fragmentShader;
  if (!f.includes("uniform vec3 uAccent; ") || !f.includes("uniform float uAim; ")) throw new Error("nswp-sdk: alloy's shader changed; door-batch.ts reads its accent and aim");
  m.fragmentShader = `varying vec3 vAccent; varying float vAimed;\n#define uAccent vAccent\n#define uAim vAimed\n${f.replace("uniform vec3 uAccent; ", "").replace("uniform float uAim; ", "")}`;
  return (frameMaterial = m);
}
let wireMaterial: THREE.ShaderMaterial | null = null;
/** The neon frames' material, every scene's: each doorway's colour, unlit and untouched by tone mapping. */
export function doorWireMaterial(): THREE.ShaderMaterial {
  return (wireMaterial ??= new THREE.ShaderMaterial({
    name: "nswp door neon",
    vertexShader: `attribute vec3 aColor; varying vec3 vColor; void main(){ vColor = aColor; gl_Position = projectionMatrix * (modelViewMatrix * (instanceMatrix * vec4(position, 1.0))); }`,
    fragmentShader: `varying vec3 vColor; void main(){ gl_FragColor = vec4(vColor, 1.0);\n#include <colorspace_fragment>\n}`,
  }));
}

/** One instanced mesh of a scene: grown as more doorways come, never shrunk. */
class Batch {
  mesh: THREE.InstancedMesh;
  private colors: THREE.InstancedBufferAttribute;
  private aims: THREE.InstancedBufferAttribute;
  private readonly box = new THREE.Box3();
  private readonly sphere = new THREE.Sphere();
  private readonly corner = new THREE.Vector3();
  constructor(
    private readonly geometry: () => THREE.BufferGeometry,
    private readonly material: THREE.ShaderMaterial,
    private readonly name: string,
    private readonly root: THREE.Object3D,
  ) {
    this.mesh = this.make(4);
    // Its program made between frames, not inside the frame that first draws a doorway this way: each kind shown when
    // its own is ready (the frames' never holds the veils), and never past WARM.doorsWithinMs. Only the first mesh: a
    // bigger one in its place shares the program, and is never held a frame.
    holdUntilWarm(this.mesh, { withinMs: WARM.doorsWithinMs });
    this.colors = this.mesh.geometry.getAttribute("aColor") as THREE.InstancedBufferAttribute;
    this.aims = this.mesh.geometry.getAttribute("aAim") as THREE.InstancedBufferAttribute;
  }
  private make(size: number): THREE.InstancedMesh {
    // A geometry of its own that shares the doorway's attributes: the instance attributes are this batch's.
    const shape = this.geometry();
    const g = new THREE.BufferGeometry();
    g.setIndex(shape.getIndex());
    for (const [name, attr] of Object.entries(shape.attributes)) g.setAttribute(name, attr);
    g.setAttribute("aColor", new THREE.InstancedBufferAttribute(new Float32Array(size * 3), 3));
    g.setAttribute("aAim", new THREE.InstancedBufferAttribute(new Float32Array(size), 1));
    const mesh = new THREE.InstancedMesh(g, this.material, size);
    mesh.name = this.name;
    mesh.count = 0;
    mesh.visible = false;
    mesh.matrixAutoUpdate = false;
    mesh.matrixWorldAutoUpdate = false;
    mesh.userData.nswpNoHit = true;
    // Rays meet each doorway's own meshes, never these.
    mesh.raycast = () => {};
    mesh.boundingSphere = new THREE.Sphere();
    return mesh;
  }
  /** Room for `n`: a bigger mesh in this one's place when it is full. */
  private room(n: number): void {
    const size = this.colors.count;
    if (n <= size) return;
    let next = size;
    while (next < n) next *= 2;
    const old = this.mesh;
    this.mesh = this.make(next);
    this.colors = this.mesh.geometry.getAttribute("aColor") as THREE.InstancedBufferAttribute;
    this.aims = this.mesh.geometry.getAttribute("aAim") as THREE.InstancedBufferAttribute;
    // Its shape's own attributes are every doorway's: only its instances are given back.
    old.removeFromParent();
    old.dispose();
  }
  /** These meshes, these colours and aims, drawn this frame: each buffer sent again only if it changed (`batch-put.ts`). */
  write(meshes: THREE.Mesh[], colors: THREE.Color[], aims: number[]): void {
    const n = meshes.length;
    this.room(n);
    const mesh = this.mesh;
    if (mesh.parent !== this.root) this.root.add(mesh);
    const matrices = mesh.instanceMatrix.array as Float32Array;
    const c = this.colors.array as Float32Array;
    const a = this.aims.array as Float32Array;
    let moved = mesh.count !== n;
    let tinted = false;
    let aimed = false;
    for (let i = 0; i < n; i++) {
      if (batchPutMatrix(matrices, i, meshes[i]!.matrixWorld.elements)) moved = true;
      const color = colors[i]!;
      if (batchPut3(c, i, color.r, color.g, color.b)) tinted = true;
      if (batchPut(a, i, aims[i]!)) aimed = true;
    }
    mesh.count = n;
    mesh.visible = n > 0;
    if (!n) return;
    if (tinted) this.colors.needsUpdate = true;
    if (aimed) this.aims.needsUpdate = true;
    if (!moved) return;
    mesh.instanceMatrix.needsUpdate = true;
    // Where three culls and sorts it: round every doorway drawn.
    const box = this.box.makeEmpty();
    const shape = this.geometry();
    if (!shape.boundingSphere) shape.computeBoundingSphere();
    for (let i = 0; i < n; i++) {
      this.sphere.copy(shape.boundingSphere!).applyMatrix4(meshes[i]!.matrixWorld);
      const r = this.sphere.radius;
      box.expandByPoint(this.corner.copy(this.sphere.center).addScalar(r));
      box.expandByPoint(this.corner.copy(this.sphere.center).addScalar(-r));
    }
    box.getBoundingSphere(mesh.boundingSphere!);
  }
}

/** What each of a scene's meshes draws: which of a doorway's meshes, in which colour. */
const KINDS = [
  { name: "nswp door veils", material: doorVeilMaterial, shape: () => (veilShape ??= new THREE.PlaneGeometry(PORTAL_WIDTH, PORTAL_HEIGHT)), mesh: (d: BatchedDoor) => d.veil, color: (d: BatchedDoor) => d.veilColor },
  { name: "nswp door lights", material: doorGlowMaterial, shape: () => shapes!.glow(), mesh: (d: BatchedDoor) => d.glow, color: (d: BatchedDoor) => d.glowColor },
  { name: "nswp door frames", material: doorFrameMaterial, shape: () => shapes!.arch(), mesh: (d: BatchedDoor) => (d.frameKind === "alloy" ? d.frame : null), color: (d: BatchedDoor) => d.veilColor },
  { name: "nswp door neon", material: doorWireMaterial, shape: () => shapes!.wire(), mesh: (d: BatchedDoor) => (d.frameKind === "wire" ? d.frame : null), color: (d: BatchedDoor) => d.veilColor },
] as const;
interface SceneBatches {
  root: THREE.Group;
  batches: Batch[];
}
const scenes = new WeakMap<THREE.Scene, SceneBatches>();
/** The plane every veil is drawn on: the opening's (`PORTAL_WIDTH` × `PORTAL_HEIGHT`). */
let veilShape: THREE.PlaneGeometry | null = null;
let shapes: DoorShapes | null = null;

/** Drawn only where three would draw it: it and everything over it visible, up to `scene`. */
function shownIn(mesh: THREE.Object3D, scene: THREE.Scene): boolean {
  let o: THREE.Object3D | null = mesh;
  let top: THREE.Object3D = mesh;
  for (; o; o = o.parent) {
    if (!o.visible) return false;
    top = o;
  }
  return top === scene;
}

/** How far before its veil a window may stand and still be the one that covers it (home.ts `showThrough`: 4 mm). */
const COVERS_WITHIN = 0.05;
const eye = new THREE.Vector3();
const at = new THREE.Vector3();
const ahead = new THREE.Vector3();
/**
 * Whether what fills this doorway from where they look is a window drawn in this drawing, so that its veil isn't: one of
 * the doorway's own (its opening's own shape, where `showThrough` puts it). From either side: a window shows the place in
 * the way they look, so from behind it is the other half of the same picture, the right way round. A flat picture has one
 * side only and would stand mirrored: from behind such a door the veil, the nearer of the two there, is what they see.
 */
function covered(veil: THREE.Mesh, scene: THREE.Scene, camera: THREE.Camera): boolean {
  for (const w of veil.children as THREE.Mesh[]) {
    if (w.geometry !== veil.geometry || !windowDrawnNow(w, scene)) continue;
    const { position: p, quaternion: q, scale: s } = w;
    if (p.x || p.y || p.z <= 0 || p.z > COVERS_WITHIN || Math.abs(q.w) < 1 || s.x !== 1 || s.y !== 1) continue;
    if (!((w.material as THREE.ShaderMaterial).uniforms.flatPicture!.value > 0.5)) return true;
    ahead.setFromMatrixColumn(w.matrixWorld, 2);
    if (eye.setFromMatrixPosition(camera.matrixWorld).sub(at.setFromMatrixPosition(w.matrixWorld)).dot(ahead) > 0) return true;
  }
  return false;
}

const drawn = KINDS.map(() => ({ meshes: [] as THREE.Mesh[], colors: [] as THREE.Color[], aims: [] as number[] }));
function frame(scene: THREE.Scene, camera: THREE.Camera): void {
  let own = scenes.get(scene);
  if (!own) {
    const root = new THREE.Group();
    root.name = "nswp-door-batch";
    root.matrixAutoUpdate = false;
    root.matrixWorldAutoUpdate = false;
    root.userData.nswpNoHit = true;
    own = { root, batches: KINDS.map((k) => new Batch(k.shape, k.material(), k.name, root)) };
    scenes.set(scene, own);
  }
  if (own.root.parent !== scene) scene.add(own.root);
  for (const d of drawn) d.meshes.length = d.colors.length = d.aims.length = 0;
  for (const door of doors) {
    for (let k = 0; k < KINDS.length; k++) {
      const mesh = KINDS[k]!.mesh(door);
      if (!mesh || !shownIn(mesh, scene) || (mesh === door.veil && covered(mesh, scene, camera))) continue;
      const d = drawn[k]!;
      d.meshes.push(mesh);
      d.colors.push(KINDS[k]!.color(door));
      d.aims.push(door.aim);
    }
  }
  for (let k = 0; k < KINDS.length; k++) own.batches[k]!.write(drawn[k]!.meshes, drawn[k]!.colors, drawn[k]!.aims);
}
// After the windows' shared draw has chosen what it draws: a veil goes by that.
const run = (_renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) => frame(scene, camera);

/**
 * A doorway drawn by its scene's shared veil, light and frame from now on. `doorShapes` are the shapes every doorway
 * shares (home.ts `gateGlowGeometry`, `archFrameGeometry`, `wireFrameGeometry`).
 */
export function batchDoor(door: BatchedDoor, doorShapes: DoorShapes): void {
  shapes ??= doorShapes;
  doors.add(door);
}
/** A doorway given back: drawn no more. */
export function unbatchDoor(door: BatchedDoor): void {
  doors.delete(door);
}
/** Each frame, from each doorway's `update`: its scene drawn through the shared meshes, and the doorways' clock. */
export function noticeDoor(door: BatchedDoor, t: number): void {
  shared.time.value = t;
  let root: THREE.Object3D = door.veil;
  while (root.parent) root = root.parent;
  if ((root as THREE.Scene).isScene) onSceneFrameLast(root as THREE.Scene, run);
}
/** This scene's meshes (veils, lights, polished frames, neon frames), for tests and the draw-budget trial. */
export function doorBatchesOf(scene: THREE.Scene): THREE.InstancedMesh[] {
  return scenes.get(scene)?.batches.map((b) => b.mesh) ?? [];
}
