// The names beside a controller's parts: a short word with a thin line to each part that does something now. It takes only the words
// and a hand, knows nothing of the Forge, and is one draw for each hand, so the kit can take it as it is.
import * as THREE from "three";
import { letter, type ControllerPart, type Hand, type HandLines } from "./button-names.js";

export type NamesSetting = "look" | "always" | "off";
/** The parts from the top of a hand down, and the nodes of the kit's controller files they are found by. */
const PARTS: readonly (readonly [ControllerPart, readonly string[]])[] = [
  ["trigger", ["trigger"]], ["upper", ["b_button", "y_button"]], ["stick", ["thumbstick"]], ["lower", ["a_button", "x_button"]], ["grip", ["squeeze"]],
];

export const NAMES = {
  /** One label's height in metres. At half a metre that is 1.9 degrees, and its capitals 0.8. */
  row: 0.0165, gap: 0.0035,
  /** From the hand's middle to the labels, so that they never lie over the hand. */
  aside: 0.072,
  /** Within how many degrees of the middle of the view a hand counts as looked at, to come and to stay: a look between both hands is on both. */
  come: 22, stay: 28,
  /** The same for somebody's first minutes. */
  comeNew: 30, stayNew: 36,
  fade: 0.16,
} as const;

export interface NamesState { k: number; seen: boolean; used: boolean }
export const NAMES_START: NamesState = { k: 0, seen: false, used: false };
/**
 * One frame. `degrees` is how far the hand is from the middle of the view. A pull of the trigger or the grip sends the names away, and
 * they come back when the hand has been looked away from. With "always" they are away only while something is held down.
 */
export function stepNames(s: NamesState, o: { dt: number; setting: NamesSetting; degrees: number; holding: boolean; newcomer: boolean; any: boolean }): NamesState {
  const dt = Number.isFinite(o.dt) ? Math.max(0, o.dt) : 0;
  const reach = s.seen ? (o.newcomer ? NAMES.stayNew : NAMES.stay) : o.newcomer ? NAMES.comeNew : NAMES.come;
  const seen = o.degrees <= reach, used = seen && (s.used || o.holding);
  const want = o.any && !o.holding && (o.setting === "always" || (o.setting === "look" && seen && !used));
  return { seen, used, k: Math.min(1, Math.max(0, s.k + (want ? dt : -dt) / NAMES.fade)) };
}

/** The middle of what is drawn under a node, in its own measure: a controller's parts all hang near its origin, and are drawn elsewhere. */
function middleOf(node: THREE.Object3D): THREE.Vector3 {
  const box = new THREE.Box3(), part = new THREE.Box3(), into = new THREE.Matrix4();
  node.updateWorldMatrix(true, true);
  const back = node.matrixWorld.clone().invert();
  node.traverse((o) => {
    const g = (o as THREE.Mesh).isMesh ? (o as THREE.Mesh).geometry : null;
    if (!g?.getAttribute("position")) return;
    if (!g.boundingBox) g.computeBoundingBox();
    box.union(part.copy(g.boundingBox!).applyMatrix4(into.multiplyMatrices(back, o.matrixWorld)));
  });
  return box.isEmpty() ? new THREE.Vector3() : box.getCenter(new THREE.Vector3());
}

export interface Spot { part: ControllerPart; x: number; y: number }
/** Two parts change places in the column only once one is this much higher (metres), so that a hand held still never shuffles its names. */
const SWAP = 0.004;
/**
 * Where the labels go, in the plane that faces the eyes: one column on the hand's outer side, in the order of their parts from top to
 * bottom, so that no label meets another and no line crosses another. Given in the order they had last, they keep it while they can.
 */
export function placeNames(spots: readonly Spot[], hand: Hand, size = 1): (Spot & { atX: number; atY: number })[] {
  const step = (NAMES.row + NAMES.gap) * size, out = [...spots];
  for (let i = 1; i < out.length; i++) for (let j = i; j > 0 && out[j].y - out[j - 1].y > SWAP * size; j--) [out[j - 1], out[j]] = [out[j], out[j - 1]];
  const middle = out.reduce((n, p) => n + p.y, 0) / (out.length || 1), side = hand === "right" ? 1 : -1;
  const edge = Math.max(NAMES.aside * size, ...out.map((p) => p.x * side + 0.02 * size));
  return out.map((p, i) => ({ ...p, atX: side * edge, atY: middle + ((out.length - 1) / 2 - i) * step }));
}

/** Over the kit's controller (40) and the hand that holds it (41): a line has to be seen to end on its button. */
const OVER_HANDS = 42;
const W = 512, H = 80, PAD = 24, ROWS = PARTS.length;
const INK = new THREE.Color(0xdcebf5), LIT = new THREE.Color(0xffd27a);

export class HandNames {
  readonly group = new THREE.Group();
  state = NAMES_START;
  /** How often the words were drawn: for tests, and to see that a still table draws nothing. */
  drawn = 0;
  private readonly canvas = typeof document === "undefined" ? null : document.createElement("canvas");
  private readonly map = this.canvas ? new THREE.CanvasTexture(this.canvas) : null;
  private readonly material = new THREE.MeshBasicMaterial({ map: this.map, vertexColors: true, transparent: true, opacity: 0, depthTest: false, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, toneMapped: false });
  private readonly geometry = new THREE.BufferGeometry();
  private readonly at = new Float32Array(ROWS * 2 * 4 * 3);
  private readonly uv = new Float32Array(ROWS * 2 * 4 * 2);
  private readonly tint = new Float32Array(ROWS * 2 * 4 * 3);
  /** The words as they were last drawn, part by part: compared so, a frame that changes nothing makes no garbage. */
  private readonly words: (string | undefined)[] = PARTS.map(() => undefined);
  /** From top to bottom, as they stood last. */
  private order: ControllerPart[] = PARTS.map(([p]) => p);
  private readonly widths = new Map<ControllerPart, number>();
  private nodes?: Map<ControllerPart, { node: THREE.Object3D; middle: THREE.Vector3 }>;
  private from?: THREE.Object3D;
  private readonly right = new THREE.Vector3(); private readonly up = new THREE.Vector3(); private readonly out = new THREE.Vector3();
  private readonly middle = new THREE.Vector3(); private readonly eye = new THREE.Vector3(); private readonly p = new THREE.Vector3();
  constructor(readonly hand: Hand) {
    this.group.name = "nswp-hand-names-" + hand;
    this.group.visible = false;
    if (this.canvas) { this.canvas.width = W; this.canvas.height = H * ROWS; }
    if (this.map) { this.map.colorSpace = THREE.SRGBColorSpace; this.map.anisotropy = 4; }
    const index: number[] = [];
    for (let q = 0; q < ROWS * 2; q++) index.push(q * 4, q * 4 + 1, q * 4 + 2, q * 4, q * 4 + 2, q * 4 + 3);
    this.geometry.setIndex(index);
    for (const [name, list, n] of [["position", this.at, 3], ["uv", this.uv, 2], ["color", this.tint, 3]] as const)
      this.geometry.setAttribute(name, new THREE.BufferAttribute(list, n).setUsage(THREE.DynamicDrawUsage));
    const mesh = new THREE.Mesh(this.geometry, this.material);
    mesh.frustumCulled = false; mesh.renderOrder = OVER_HANDS; mesh.raycast = () => {}; mesh.userData.nswpNoHit = true;
    this.group.add(mesh);
  }
  private write(lines: HandLines) {
    let same = this.drawn > 0;
    for (let i = 0; i < PARTS.length; i++) {
      const word = lines[PARTS[i][0]]?.word;
      if (word !== this.words[i]) { this.words[i] = word; same = false; }
    }
    if (same) return;
    const g = this.canvas?.getContext("2d");
    if (!g) return;
    this.drawn++;
    g.clearRect(0, 0, W, H * ROWS);
    g.font = "600 46px system-ui, sans-serif"; g.textBaseline = "middle";
    PARTS.forEach(([part], i) => {
      const line = lines[part]; if (!line) return;
      const key = letter(this.hand, part), room = W - PAD * 2 - (key ? 58 : 0), wide = Math.min(room, g.measureText(line.word).width);
      const w = Math.ceil(wide + PAD * 2 + (key ? 58 : 0)), y = i * H;
      this.widths.set(part, w);
      g.fillStyle = "rgba(9,18,26,.88)"; g.beginPath(); g.roundRect(1, y + 3, w - 2, H - 6, 18); g.fill();
      g.strokeStyle = "rgba(159,232,255,.55)"; g.lineWidth = 2; g.stroke();
      g.fillStyle = "#fff";
      if (key) { g.globalAlpha = .65; g.fillText(key, PAD, y + H / 2 + 2); g.globalAlpha = 1; }
      g.fillText(line.word, PAD + (key ? 58 : 0), y + H / 2 + 2, room);
      // The lines take their color from this corner of the picture.
      g.fillRect(W - 6, y, 6, 6);
    });
    if (this.map) this.map.needsUpdate = true;
  }
  private quad(q: number, corners: readonly (readonly [number, number])[], uv: readonly [number, number, number, number], tint: THREE.Color) {
    corners.forEach(([x, y], i) => {
      const n = q * 4 + i;
      this.at.set([x, y, 0], n * 3);
      this.uv.set([i === 0 || i === 3 ? uv[0] : uv[2], i < 2 ? uv[1] : uv[3]], n * 2);
      this.tint.set([tint.r, tint.g, tint.b], n * 3);
    });
  }
  /**
   * Each frame in a headset. The camera is read as it stands: a headset's has its place written straight into `matrixWorld`. `held` is what the controller's file is under (its parts are found by name), null without one: a bare
   * hand has no buttons. Null too for a hand that holds a thing, or whose arm wears the menu. `thumb` is the part a finger rests on.
   */
  update(dt: number, o: { held: THREE.Object3D | null; camera: THREE.Camera; lines: HandLines; setting: NamesSetting; holding: boolean; newcomer: boolean; thumb?: ControllerPart }) {
    if (this.from !== o.held) { this.from = o.held ?? undefined; this.nodes = undefined; }
    if (o.held && !this.nodes) {
      const found = new Map<ControllerPart, { node: THREE.Object3D; middle: THREE.Vector3 }>();
      for (const [part, names] of PARTS) for (const n of names) { const node = o.held.getObjectByName(n); if (node) found.set(part, { node, middle: middleOf(node) }); }
      if (found.size) this.nodes = found;
    }
    const nodes = this.nodes, any = !!nodes && PARTS.some(([p]) => o.lines[p] && nodes.has(p));
    let degrees = 180;
    if (o.held && nodes) {
      o.held.getWorldPosition(this.middle); this.eye.setFromMatrixPosition(o.camera.matrixWorld);
      this.out.copy(this.eye).sub(this.middle).normalize();
      this.p.setFromMatrixColumn(o.camera.matrixWorld, 2).normalize().negate();
      degrees = THREE.MathUtils.radToDeg(this.p.angleTo(this.up.copy(this.out).negate()));
    }
    this.state = stepNames(this.state, { dt, setting: o.setting, degrees, holding: o.holding, newcomer: o.newcomer, any });
    this.group.visible = this.state.k > 0 && any;
    if (!this.group.visible || !nodes) return;
    this.material.opacity = this.state.k;
    this.write(o.lines);
    // Upright to the eyes: the way up is the head's, so a tilted head reads them level.
    this.up.setFromMatrixColumn(o.camera.matrixWorld, 1).normalize();
    this.right.crossVectors(this.up, this.out).normalize(); this.up.crossVectors(this.out, this.right);
    const size = THREE.MathUtils.clamp(this.middle.distanceTo(this.eye) / 0.5, 0.8, 1.5);
    const spots: Spot[] = [];
    for (const part of this.order) {
      const at = nodes.get(part); if (!o.lines[part] || !at) continue;
      this.p.copy(at.middle).applyMatrix4(at.node.matrixWorld).sub(this.middle);
      spots.push({ part, x: this.p.dot(this.right), y: this.p.dot(this.up) });
    }
    const m = (NAMES.row / H) * size, side = this.hand === "right" ? 1 : -1, thin = 0.0006 * size;
    this.at.fill(0);
    const placed = placeNames(spots, this.hand, size);
    if (placed.length === PARTS.length || placed.some((s, i) => s.part !== spots[i].part)) {
      const rest = this.order.filter((p) => !placed.some((s) => s.part === p));
      this.order = [...placed.map((s) => s.part), ...rest];
    }
    placed.forEach((s, i) => {
      const row = PARTS.findIndex(([p]) => p === s.part), w = this.widths.get(s.part) ?? W, tint = o.thumb === s.part ? LIT : INK;
      const x0 = side > 0 ? s.atX : s.atX - w * m, x1 = x0 + w * m, h = (NAMES.row * size) / 2, top = 1 - row / ROWS;
      this.quad(i * 2, [[x0, s.atY + h], [x1, s.atY + h], [x1, s.atY - h], [x0, s.atY - h]].map((p) => p as [number, number]), [0, 0, 0, 0], tint);
      const a = this.uv, n = i * 8, u = w / W, low = 1 - (row + 1) / ROWS;
      a.set([0, top, u, top, u, low, 0, low], n * 2);
      const dx = s.x - s.atX, dy = s.y - s.atY, far = Math.hypot(dx, dy) || 1, nx = (-dy / far) * thin, ny = (dx / far) * thin;
      this.quad(i * 2 + 1, [[s.atX + nx, s.atY + ny], [s.x + nx * END, s.y + ny * END], [s.x - nx * END, s.y - ny * END], [s.atX - nx, s.atY - ny]], [0, 0, 0, 0], tint);
      const cu = (W - 3) / W, cv = 1 - (row * H + 3) / (H * ROWS);
      a.set([cu, cv, cu, cv, cu, cv, cu, cv], (n + 4) * 2);
    });
    for (const name of ["position", "uv", "color"]) this.geometry.getAttribute(name).needsUpdate = true;
    this.group.position.copy(this.middle);
    this.group.quaternion.setFromRotationMatrix(basis.makeBasis(this.right, this.up, this.out));
  }
  hide() { this.state = NAMES_START; this.group.visible = false; }
  dispose() { this.geometry.dispose(); this.material.dispose(); this.map?.dispose(); this.group.removeFromParent(); }
}
const basis = new THREE.Matrix4();
/** How many times wider a line is where it ends on its part. */
const END = 2.2;
