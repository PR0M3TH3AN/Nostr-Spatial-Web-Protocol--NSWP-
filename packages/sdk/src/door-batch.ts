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
 * - The main place's door is not here: its frame, hyperspace, light and sign are its own two draws (main-door.ts).
 */
import * as THREE from "three";
import { DOOR_GLOW_STRENGTH, PORTAL_HEIGHT, PORTAL_SPRING as SPRING, PORTAL_WIDTH } from "./gate-size.js";
import { onSceneFrame } from "./scene-frame.js";
import { holdUntilWarm } from "./warm.js";

/** A doorway drawn here: its opening and light meshes, their colours (read each frame) and how aimed at it is. */
export interface BatchedDoor {
  veil: THREE.Mesh;
  glow: THREE.Mesh;
  veilColor: THREE.Color;
  glowColor: THREE.Color;
  aim: number;
}

const doors = new Set<BatchedDoor>();
const shared = { time: { value: 0 } };

/** What draws nothing: a doorway's own opening and light, kept for rays and to say where they stand. */
export const DRAWS_NOTHING = new THREE.MeshBasicMaterial({ visible: false });

const VEIL_SHADER = {
  vertexShader: `attribute vec3 aColor; attribute float aAim; varying vec2 vUv; varying vec3 vColor; varying float vAim;
    void main(){ vUv = uv; vColor = aColor; vAim = aAim; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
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
    void main(){ vAt = position.xy; vFloor = floor; vColor = aColor; vAim = aAim; vec3 p = floor > 0.5 ? vec3(position.x, 0.014, position.y) : position; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0); }`,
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
  /** These meshes, these colours and aims, drawn this frame. */
  write(meshes: THREE.Mesh[], colors: THREE.Color[], aims: number[]): void {
    const n = meshes.length;
    this.room(n);
    const mesh = this.mesh;
    if (mesh.parent !== this.root) this.root.add(mesh);
    const box = this.box.makeEmpty();
    const shape = this.geometry();
    if (!shape.boundingSphere) shape.computeBoundingSphere();
    const c = this.colors.array as Float32Array;
    const a = this.aims.array as Float32Array;
    for (let i = 0; i < n; i++) {
      const m = meshes[i]!;
      mesh.setMatrixAt(i, m.matrixWorld);
      const color = colors[i]!;
      c[i * 3] = color.r;
      c[i * 3 + 1] = color.g;
      c[i * 3 + 2] = color.b;
      a[i] = aims[i]!;
      this.sphere.copy(shape.boundingSphere!).applyMatrix4(m.matrixWorld);
      const r = this.sphere.radius;
      box.expandByPoint(this.corner.copy(this.sphere.center).addScalar(r));
      box.expandByPoint(this.corner.copy(this.sphere.center).addScalar(-r));
    }
    mesh.count = n;
    mesh.visible = n > 0;
    if (n > 0) {
      mesh.instanceMatrix.needsUpdate = true;
      this.colors.needsUpdate = true;
      this.aims.needsUpdate = true;
      // Where three culls and sorts it: round every doorway drawn.
      box.getBoundingSphere(mesh.boundingSphere!);
    }
  }
}

interface SceneBatches {
  root: THREE.Group;
  veils: Batch;
  glows: Batch;
}
const scenes = new WeakMap<THREE.Scene, SceneBatches>();
/** The plane every veil is drawn on: the opening's (`PORTAL_WIDTH` × `PORTAL_HEIGHT`). */
let veilShape: THREE.PlaneGeometry | null = null;
let glowShape: (() => THREE.BufferGeometry) | null = null;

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

const drawn = { veils: [] as THREE.Mesh[], veilColors: [] as THREE.Color[], veilAims: [] as number[], glows: [] as THREE.Mesh[], glowColors: [] as THREE.Color[], glowAims: [] as number[] };
function frame(scene: THREE.Scene): void {
  let own = scenes.get(scene);
  if (!own) {
    const root = new THREE.Group();
    root.name = "nswp-door-batch";
    root.matrixAutoUpdate = false;
    root.matrixWorldAutoUpdate = false;
    root.userData.nswpNoHit = true;
    // Its programs made between frames, not inside the frame that first draws a doorway this way.
    holdUntilWarm(root);
    own = { root, veils: new Batch(() => (veilShape ??= new THREE.PlaneGeometry(PORTAL_WIDTH, PORTAL_HEIGHT)), doorVeilMaterial(), "nswp door veils", root), glows: new Batch(glowShape!, doorGlowMaterial(), "nswp door lights", root) };
    scenes.set(scene, own);
  }
  if (own.root.parent !== scene) scene.add(own.root);
  const d = drawn;
  d.veils.length = d.veilColors.length = d.veilAims.length = d.glows.length = d.glowColors.length = d.glowAims.length = 0;
  for (const door of doors) {
    if (shownIn(door.veil, scene)) {
      d.veils.push(door.veil);
      d.veilColors.push(door.veilColor);
      d.veilAims.push(door.aim);
    }
    if (shownIn(door.glow, scene)) {
      d.glows.push(door.glow);
      d.glowColors.push(door.glowColor);
      d.glowAims.push(door.aim);
    }
  }
  own.veils.write(d.veils, d.veilColors, d.veilAims);
  own.glows.write(d.glows, d.glowColors, d.glowAims);
}
const run = (_renderer: THREE.WebGLRenderer, scene: THREE.Scene) => frame(scene);

/**
 * A doorway drawn by its scene's shared veil and light from now on. `glowGeometry` is the light's shape every doorway
 * shares (home.ts `gateGlowGeometry`).
 */
export function batchDoor(door: BatchedDoor, glowGeometry: () => THREE.BufferGeometry): void {
  glowShape ??= glowGeometry;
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
  if ((root as THREE.Scene).isScene) onSceneFrame(root as THREE.Scene, run);
}
/** This scene's two meshes, for tests and the draw-budget trial. */
export function doorBatchesOf(scene: THREE.Scene): THREE.InstancedMesh[] {
  const own = scenes.get(scene);
  return own ? [own.veils.mesh, own.glows.mesh] : [];
}
