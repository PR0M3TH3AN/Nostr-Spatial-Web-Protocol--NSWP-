/**
 * THE INSTRUMENTS, stand-ins made from code until the artist's models replace them by name (the owner: "code
 * stand-ins first"). Each is described as data (`instrument.json`'s shape, settled name): what it is, where its player
 * stands to it, and how its player's hands meet it. The model is built here from plain shapes.
 *
 * - **keys** (organ, piano): a console before the player; each hand over the keys by the notes sounding, the left on
 *   the lowest, the right on the highest, pressed as a note begins.
 * - **held** (strings, winds): the instrument in its player's hands, as `held` says where it rests (under the chin, on
 *   the floor between the knees, at the lips); a bowed string's left hand stopping each note on the string its pitch
 *   picks, its bow drawn across that string, turned at each note; a wind's hands on its keys, a breath before each
 *   phrase (`music-held.ts`). Its music stand before it.
 * - any other: a music stand before the player, its hands held as a singer's.
 *
 * Each stand-in is built in the instrument's own frame (`held`): its origin where it rests on its player, +y along it,
 * +z out of its front. The artist's model of an instrument, made in the same frame, replaces the stand-in by its name
 * (`held-<id>`, its bow `bow-<id>`).
 */
import * as THREE from "three";
import { MeshBuilder } from "./mesh.js";
import { addBench, addStool } from "./models.js";

export interface InstrumentDecl {
  /** Its id, as the archive names its sound ("church-organ", "violin"). */
  id: string;
  kind: "keys" | "stand";
  /** The lowest and highest key its keyboard spans (MIDI), for where a hand goes. */
  keys?: [number, number];
  /** The keyboard's width (metres), height and how far before the player. */
  keyboard?: { width: number; y: number; z: number };
  /**
   * What its player sits on, as an orchestra's do, each the kit's own piece (models.ts): a `"bench"` this long across,
   * backless (an organ's); a `"chair"`, a kit bench one place wide with its back; a `"stool"` this tall (a double
   * bass player's). Left out, its player stands.
   */
  seat?: { kind: "bench"; length: number } | { kind: "chair" } | { kind: "stool"; height: number };
  /** How its player holds it, where it is held (strings, winds): `music-held.ts` places it and its player's hands. */
  held?: HeldDecl;
}

/**
 * An instrument held in its player's hands, in its own frame: its origin where it rests on its player (a violin's end
 * under the chin, a cello's spike on the floor, an oboe's reed at the lips), +y along it to its far end, +z out of its
 * front (its strings' side; a wind's keys).
 */
export interface HeldDecl {
  /**
   * Where it rests: `"chin"` on the left collarbone under the chin, its neck out to the left and forward (violin,
   * viola); `"floor"` on its spike on the floor between the knees, leaning back to the left shoulder (cello, double
   * bass); `"mouth"` its reed at the lips, pointing forward and down (oboe).
   */
  on: "chin" | "floor" | "mouth";
  /** End to end, metres, its spike included. */
  length: number;
  /** A floor instrument's spike, metres: its body begins this far along. */
  spike?: number;
  /** A bowed string's open strings, MIDI, lowest first: a note is stopped on the highest at or below it. */
  strings?: number[];
  /** A bowed string's bow, metres. */
  bow?: number;
  /** A wind's lowest and highest notes, MIDI. */
  range?: [number, number];
}

/** The top of a kit bench's seat, where a player's hips go (models.ts, `addBench`). */
export const BENCH_TOP = 0.485;
/** The top of its player's seat: where its hips go. Null where its player stands. */
export const seatTop = (d: InstrumentDecl): number | null => (!d.seat ? null : d.seat.kind === "stool" ? d.seat.height : BENCH_TOP);

export const INSTRUMENTS: Record<string, InstrumentDecl> = {
  // Its organist sits on a bench, the manual at a seated player's height, as a church organ's console is.
  "church-organ": { id: "church-organ", kind: "keys", keys: [36, 96], keyboard: { width: 0.9, y: 0.78, z: 0.42 }, seat: { kind: "bench", length: 0.9 } },
  // The archive's strings and oboe (its soundfonts, MuseScore General): seated on chairs, the double bass on a stool.
  // Each held as its player holds it, its sizes a full-size instrument's, its strings as tuned (the bass's sounding).
  violin: { id: "violin", kind: "stand", seat: { kind: "chair" }, held: { on: "chin", length: 0.6, strings: [55, 62, 69, 76], bow: 0.75 } },
  viola: { id: "viola", kind: "stand", seat: { kind: "chair" }, held: { on: "chin", length: 0.68, strings: [48, 55, 62, 69], bow: 0.74 } },
  cello: { id: "cello", kind: "stand", seat: { kind: "chair" }, held: { on: "floor", length: 1.5, spike: 0.3, strings: [36, 43, 50, 57], bow: 0.72 } },
  contrabass: { id: "contrabass", kind: "stand", seat: { kind: "stool", height: 0.72 }, held: { on: "floor", length: 2.0, spike: 0.25, strings: [28, 33, 38, 43], bow: 0.7 } },
  oboe: { id: "oboe", kind: "stand", seat: { kind: "chair" }, held: { on: "mouth", length: 0.65, range: [58, 91] } },
};

export const instrumentFor = (sound: string): InstrumentDecl => INSTRUMENTS[sound] ?? { id: sound, kind: "stand" };

/**
 * Where a hand goes for a key, across the keyboard, in the player's own frame (+z the way it faces, so +x is its left):
 * the lowest key at its left, the highest at its right, as a keyboard is.
 */
export function keyX(d: InstrumentDecl, key: number): number {
  const [lo, hi] = d.keys ?? [36, 96];
  const w = d.keyboard?.width ?? 0.9;
  return (0.5 - (Math.max(lo, Math.min(hi, key)) - lo) / (hi - lo)) * w;
}

/**
 * An orchestra player's chair, plain: `addBench`'s seat (0.6 m), back and legs as unbevelled boxes, with its line of
 * light under the seat's front. A band's chairs are seen from the nave under their players, where a bench's bevels,
 * slats and rails don't show, and seven of those were 4,382 triangles a view, as much as the hall's next mesh (the
 * Messiah's band in a headset, 2026-12-14). This is 74 a chair; the top of its seat is the bench's (`BENCH_TOP`).
 */
export function addOrchestraChair(b: MeshBuilder, soft: THREE.ColorRepresentation): void {
  b.box([0.6, 0.07, 0.46], [0, 0.45, 0], { color: soft });
  b.line([-0.26, 0.412, 0.2], [0.26, 0.412, 0.2], 0.018, [0, -1, 0], { glow: 0.9 });
  b.box([0.5, 0.3, 0.03], [0, 0.69, -0.2], { color: soft });
  for (const x of [-0.24, 0.24]) {
    b.box([0.05, 0.86, 0.05], [x, 0.45, -0.2], {});
    b.box([0.05, 0.42, 0.05], [x, 0.21, 0.18], {});
  }
}

/**
 * What its player sits on, in the player's own frame (+z the way it faces): a kit bench or stool, solid and in the
 * kit's own style, or an orchestra's plain chair (`addOrchestraChair`), drawn in `material` (a world's own alloy, so it
 * matches its other benches), or null where its player stands.
 */
export function instrumentSeat(d: InstrumentDecl, material: THREE.Material): THREE.Mesh | null {
  if (!d.seat) return null;
  const b = new MeshBuilder().at();
  if (d.seat.kind === "stool") addStool(b, "#3a2f45", { height: d.seat.height });
  else if (d.seat.kind === "chair") addOrchestraChair(b, "#3a2f45");
  else addBench(b, "#3a2f45", { length: d.seat.length, back: false });
  const bench = b.build(material);
  bench.name = `seat-${d.id}`;
  return bench;
}

/**
 * The stand-in model, in the player's own frame (+z the way it faces): an organ console, or a music stand. `front`:
 * which way an organ's pipes face, turned from the player's +z (radians about y): a console turned across a stage keeps
 * its pipes' front to the audience (`-facing`), never seen edge-on. Left out, the way its player faces.
 */
export function instrumentModel(d: InstrumentDecl, o: { front?: number } = {}): THREE.Group {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x4a2f1f, roughness: 0.7 });
  if (d.kind === "keys") {
    const kb = d.keyboard ?? { width: 0.9, y: 0.95, z: 0.42 };
    const body = new THREE.Mesh(new THREE.BoxGeometry(kb.width + 0.3, kb.y - 0.05, 0.55), wood);
    body.position.set(0, (kb.y - 0.05) / 2, kb.z + 0.3);
    g.add(body);
    const keys = new THREE.Mesh(new THREE.BoxGeometry(kb.width, 0.04, 0.16), new THREE.MeshStandardMaterial({ color: 0xf2efe6, roughness: 0.4 }));
    keys.position.set(0, kb.y, kb.z);
    g.add(keys);
    // Pipes behind, tallest in the middle: a church organ's front, plainly, turned to face where `front` says.
    const metal = new THREE.MeshStandardMaterial({ color: 0xc9c2b0, metalness: 0.8, roughness: 0.3 });
    const pipes = new THREE.Group();
    pipes.name = "pipes";
    pipes.position.set(0, 0, kb.z + 0.52);
    pipes.rotation.y = o.front ?? 0;
    for (let i = -5; i <= 5; i++) {
      const h = 1.2 + (5 - Math.abs(i)) * 0.18;
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, h, 10), metal);
      pipe.position.set(i * 0.1, kb.y + 0.25 + h / 2, 0);
      pipes.add(pipe);
    }
    g.add(pipes);
  } else {
    // Its desk at a reader's eyes less a little: standing, 1.1 m; seated, half a metre over the seat.
    const top = seatTop(d);
    const deskY = top === null ? 1.1 : top + 0.5;
    const black = new THREE.MeshStandardMaterial({ color: 0x222222 });
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, deskY - 0.05, 8), black);
    stand.position.set(0, (deskY - 0.05) / 2, 0.5);
    g.add(stand);
    const desk = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.32, 0.02), black);
    desk.position.set(0, deskY, 0.5);
    desk.rotation.x = -0.4;
    g.add(desk);
  }
  return oneStandIn(g);
}

/** Where along a bowed string's length (its body's, from where its spike ends) each of its parts is, as a share. */
export const BOWED = { bridge: 0.27, nut: 0.8, tail: 0.08, lowerBout: 0.17, upperBout: 0.43, board: 0.45 } as const;

/** A bowed string's body's length: its whole less its spike. */
const bodyLength = (h: HeldDecl) => h.length - (h.spike ?? 0);
/** How deep a bowed string's body is, and how far over its top its strings run, as shares of its body's length. */
const DEPTH = { chin: 0.075, floor: 0.11, mouth: 0 } as const;

/** The top of a bowed string's body (+z), where its bridge stands, in its own frame. */
export const bowedTop = (h: HeldDecl): number => (DEPTH[h.on] * bodyLength(h)) / 2;
/** How far over its top its strings run. */
export const stringsOver = (h: HeldDecl): number => 0.03 * bodyLength(h);
/** Where string `k` of a bowed string's crosses its bridge, across (x), in its own frame: the lowest on its -x side. */
export const stringX = (h: HeldDecl, k: number): number => {
  const n = h.strings?.length ?? 4;
  return (k - (n - 1) / 2) * 0.013 * bodyLength(h);
};

/**
 * The stand-in of an instrument held in its player's hands, in its own frame (`HeldDecl`), named `held-<id>`: a bowed
 * string's body, spike, fingerboard, scroll, bridge and strings, or a wind's reed, bore and bell. Null for any other.
 */
export function heldModel(d: InstrumentDecl): THREE.Group | null {
  const h = d.held;
  if (!h) return null;
  const g = new THREE.Group();
  g.name = `held-${d.id}`;
  const dark = new THREE.MeshStandardMaterial({ color: 0x15110e, roughness: 0.45 });
  if (h.on === "mouth") {
    const L = h.length;
    const reed = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.005, 0.06, 8), new THREE.MeshStandardMaterial({ color: 0xc8a96a, roughness: 0.6 }));
    reed.position.y = 0.03;
    g.add(reed);
    const bore = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.014, L - 0.12, 12), dark);
    bore.position.y = 0.06 + (L - 0.12) / 2;
    g.add(bore);
    const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.03, 0.06, 16), dark);
    bell.position.y = L - 0.03;
    g.add(bell);
    // Its keys, silver, along its front.
    const silver = new THREE.MeshStandardMaterial({ color: 0xd9dde2, metalness: 0.9, roughness: 0.25 });
    for (let i = 0; i < 7; i++) {
      const key = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.01, 0.006), silver);
      key.position.set(0, 0.14 + i * 0.055, 0.012);
      g.add(key);
    }
    return oneStandIn(g);
  }
  const e = h.spike ?? 0;
  const B = bodyLength(h);
  const top = bowedTop(h);
  const depth = 2 * top;
  const wood = new THREE.MeshStandardMaterial({ color: 0x8a4b1e, roughness: 0.45, metalness: 0.05 });
  if (e > 0) {
    const spike = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.004, e, 8), new THREE.MeshStandardMaterial({ color: 0x9aa0a6, metalness: 0.8, roughness: 0.3 }));
    spike.position.y = e / 2;
    g.add(spike);
  }
  // Its body: two bouts and a waist, its axis across its depth.
  const bout = (r: number, at: number) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, depth, 24), wood);
    m.rotation.x = Math.PI / 2;
    m.position.y = e + at * B;
    g.add(m);
  };
  bout(0.2 * B * 0.62, BOWED.lowerBout + 0.02);
  bout(0.16 * B * 0.62, BOWED.upperBout - 0.03);
  const waist = new THREE.Mesh(new THREE.BoxGeometry(0.15 * B, 0.18 * B, depth), wood);
  waist.position.y = e + 0.3 * B;
  g.add(waist);
  // Its neck and scroll, behind its fingerboard.
  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.04 * B, (1 - BOWED.upperBout) * B, 0.04 * B), wood);
  neck.position.set(0, e + ((BOWED.upperBout + 1) / 2) * B, top - 0.02 * B);
  g.add(neck);
  const scroll = new THREE.Mesh(new THREE.SphereGeometry(0.035 * B, 12, 8), wood);
  scroll.position.set(0, e + 0.97 * B, top - 0.01 * B);
  g.add(scroll);
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.05 * B, (BOWED.nut - BOWED.board) * B, 0.012 * B), dark);
  board.position.set(0, e + ((BOWED.board + BOWED.nut) / 2) * B, top + 0.012 * B);
  g.add(board);
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.07 * B, 0.006 * B, stringsOver(h)), new THREE.MeshStandardMaterial({ color: 0xe2c48f, roughness: 0.6 }));
  bridge.position.set(0, e + BOWED.bridge * B, top + stringsOver(h) / 2);
  g.add(bridge);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.05 * B, 0.15 * B, 0.01 * B), dark);
  tail.position.set(0, e + (BOWED.tail + 0.075) * B, top + 0.01 * B);
  g.add(tail);
  // Its strings, from the tailpiece over the bridge to the nut.
  const gut = new THREE.MeshStandardMaterial({ color: 0xeee6d0, metalness: 0.4, roughness: 0.35 });
  const run = (BOWED.nut - BOWED.tail) * B;
  (h.strings ?? [0, 0, 0, 0]).forEach((_, k) => {
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0012, run, 4), gut);
    st.position.set(stringX(h, k), e + ((BOWED.tail + BOWED.nut) / 2) * B, top + stringsOver(h) * 0.9);
    g.add(st);
  });
  return oneStandIn(g);
}

/** A bowed string's bow, in its own frame: its origin at the frog where the hand holds it, +y along its stick to the tip, its hair on its -z side. */
export function bowModel(d: InstrumentDecl): THREE.Group | null {
  const len = d.held?.bow;
  if (!len) return null;
  const g = new THREE.Group();
  g.name = `bow-${d.id}`;
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.003, len, 6), new THREE.MeshStandardMaterial({ color: 0x5b2c14, roughness: 0.5 }));
  stick.position.y = len / 2;
  g.add(stick);
  const hair = new THREE.Mesh(new THREE.BoxGeometry(0.008, len - 0.04, 0.001), new THREE.MeshStandardMaterial({ color: 0xf3efe4, roughness: 0.8 }));
  hair.position.set(0, len / 2, -0.014);
  g.add(hair);
  const frog = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.04, 0.018), new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.4 }));
  frog.position.set(0, 0.01, -0.008);
  g.add(frog);
  return oneStandIn(g);
}

/**
 * The one material every stand-in is drawn in: each piece's colour, roughness and metalness read from a texel of a
 * small palette (`STAND_IN_SLOTS` wide), so a whole instrument, bow or console is one draw and looks as it did in a
 * material of its own for each part. Shared by every choir; never let go.
 */
export const STAND_IN_SLOTS = 64;
let palette: { material: THREE.MeshStandardMaterial; color: THREE.DataTexture; surface: THREE.DataTexture; slots: Map<string, number> } | null = null;

function standInPalette(): NonNullable<typeof palette> {
  if (palette) return palette;
  const texture = (space: THREE.ColorSpace) => {
    const t = new THREE.DataTexture(new Uint8Array(STAND_IN_SLOTS * 4), STAND_IN_SLOTS, 1, THREE.RGBAFormat);
    t.magFilter = t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    t.colorSpace = space;
    t.needsUpdate = true;
    return t;
  };
  const color = texture(THREE.SRGBColorSpace);
  const surface = texture(THREE.NoColorSpace);
  const material = new THREE.MeshStandardMaterial({ map: color, roughnessMap: surface, metalnessMap: surface, roughness: 1, metalness: 1 });
  material.name = "stand-ins";
  palette = { material, color, surface, slots: new Map() };
  return palette;
}

/** Whether `m` is the stand-ins' shared material (not to be let go with one choir). */
export const isStandInMaterial = (m: THREE.Material): boolean => m === palette?.material;

/** The palette's texel for a paint (made the first time it is asked for), as the u of its middle. */
function paletteU(m: THREE.MeshStandardMaterial): number {
  const p = standInPalette();
  const hex = m.color.getHex(THREE.SRGBColorSpace);
  const key = `${hex}:${Math.round(m.roughness * 255)}:${Math.round(m.metalness * 255)}`;
  let slot = p.slots.get(key);
  if (slot === undefined) {
    slot = p.slots.size;
    if (slot >= STAND_IN_SLOTS) throw new Error("the stand-ins' palette is full");
    p.slots.set(key, slot);
    (p.color.image.data as Uint8Array).set([(hex >> 16) & 255, (hex >> 8) & 255, hex & 255, 255], slot * 4);
    (p.surface.image.data as Uint8Array).set([0, Math.round(m.roughness * 255), Math.round(m.metalness * 255), 255], slot * 4);
    p.color.needsUpdate = p.surface.needsUpdate = true;
  }
  return (slot + 0.5) / STAND_IN_SLOTS;
}

/**
 * A stand-in as one mesh in the stand-ins' material: each of its pieces (plain `MeshStandardMaterial`s, none moving
 * apart from the rest) given its paint's texel and put into one geometry, where it was in `g`'s frame. `g` keeps its
 * name and place; its pieces' own geometries and materials are let go.
 */
function oneStandIn<T extends THREE.Object3D>(g: T): T {
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !(m.material instanceof THREE.MeshStandardMaterial)) return;
    const u = paletteU(m.material);
    const n = m.geometry.attributes.position!.count;
    const uv = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) uv.set([u, 0.5], i * 2);
    m.geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    m.material.dispose();
    m.material = standInPalette().material;
  });
  return onePerMaterial(g);
}

/**
 * Everything under `g` that is drawn in one material (and doesn't move apart from the rest) put into one mesh for that
 * material, each piece where it was in `g`'s frame, keeping every attribute the pieces share: so a stage of stands and
 * consoles is one draw, and its seats another. `g` keeps its name and place; the pieces' geometries are let go, and the
 * names of those merged are kept in the new mesh's `userData.names`. Pieces in several materials are left as they are.
 */
export function onePerMaterial<T extends THREE.Object3D>(g: T): T {
  g.updateMatrixWorld(true);
  const toG = new THREE.Matrix4().copy(g.matrixWorld).invert();
  const byMaterial = new Map<THREE.Material, THREE.Mesh[]>();
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || Array.isArray(m.material) || !m.geometry.attributes.position) return;
    byMaterial.set(m.material, [...(byMaterial.get(m.material) ?? []), m]);
  });
  const many = [...byMaterial].filter(([, list]) => list.length > 1);
  if (!many.length) return g;
  for (const [material, pieces] of many) {
    const matrices = pieces.map((m) => new THREE.Matrix4().multiplyMatrices(toG, m.matrixWorld));
    for (const m of pieces) m.removeFromParent();
    const names = Object.keys(pieces[0]!.geometry.attributes).filter((a) => pieces.every((m) => m.geometry.attributes[a]?.itemSize === pieces[0]!.geometry.attributes[a]!.itemSize));
    let vertices = 0;
    let indices = 0;
    for (const m of pieces) {
      vertices += m.geometry.attributes.position!.count;
      indices += m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position!.count;
    }
    const out = new Map(names.map((a) => [a, new Float32Array(vertices * pieces[0]!.geometry.attributes[a]!.itemSize)]));
    const index = vertices > 65535 ? new Uint32Array(indices) : new Uint16Array(indices);
    const v = new THREE.Vector3();
    const normals = new THREE.Matrix3();
    let at = 0;
    let ai = 0;
    pieces.forEach((m, k) => {
      const geo = m.geometry;
      const count = geo.attributes.position!.count;
      normals.getNormalMatrix(matrices[k]!);
      for (const a of names) {
        const src = geo.attributes[a]!;
        const dst = out.get(a)!;
        const size = src.itemSize;
        for (let i = 0; i < count; i++) {
          if (a === "position") (v.fromBufferAttribute(src as THREE.BufferAttribute, i).applyMatrix4(matrices[k]!), dst.set([v.x, v.y, v.z], (at + i) * 3));
          else if (a === "normal") (v.fromBufferAttribute(src as THREE.BufferAttribute, i).applyMatrix3(normals).normalize(), dst.set([v.x, v.y, v.z], (at + i) * 3));
          else for (let c = 0; c < size; c++) dst[(at + i) * size + c] = src.getComponent(i, c);
        }
      }
      if (geo.index) for (let i = 0; i < geo.index.count; i++) index[ai + i] = geo.index.getX(i) + at;
      else for (let i = 0; i < count; i++) index[ai + i] = at + i;
      ai += geo.index ? geo.index.count : count;
      at += count;
      geo.dispose();
    });
    const geometry = new THREE.BufferGeometry();
    for (const a of names) geometry.setAttribute(a, new THREE.BufferAttribute(out.get(a)!, pieces[0]!.geometry.attributes[a]!.itemSize));
    geometry.setIndex(new THREE.BufferAttribute(index, 1));
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.userData.names = pieces.map((m) => m.name).filter(Boolean);
    g.add(mesh);
  }
  // Groups left with nothing in them go.
  const empty: THREE.Object3D[] = [];
  g.traverse((o) => o !== g && !(o as THREE.Mesh).isMesh && o.children.length === 0 && empty.push(o));
  for (const o of empty) o.removeFromParent();
  return g;
}
