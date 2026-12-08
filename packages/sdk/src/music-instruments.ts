/**
 * THE INSTRUMENTS, stand-ins made from code until the artist's models replace them by name (the owner: "code
 * stand-ins first"). Each is described as data (`instrument.json`'s shape, settled name): what it is, where its player
 * stands to it, and how its player's hands meet it. The model is built here from plain shapes.
 *
 * - **keys** (organ, piano): a console before the player; each hand over the keys by the notes sounding, the left on
 *   the lowest, the right on the highest, pressed as a note begins.
 * - any other: a music stand before the player, its hands held as a singer's, until its own model and motion come
 *   (strings' bows and fingers, a wind player's breath: the plan, section 10).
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
}

/** The top of a kit bench's seat, where a player's hips go (models.ts, `addBench`). */
export const BENCH_TOP = 0.485;
/** The top of its player's seat: where its hips go. Null where its player stands. */
export const seatTop = (d: InstrumentDecl): number | null => (!d.seat ? null : d.seat.kind === "stool" ? d.seat.height : BENCH_TOP);

export const INSTRUMENTS: Record<string, InstrumentDecl> = {
  // Its organist sits on a bench, the manual at a seated player's height, as a church organ's console is.
  "church-organ": { id: "church-organ", kind: "keys", keys: [36, 96], keyboard: { width: 0.9, y: 0.78, z: 0.42 }, seat: { kind: "bench", length: 0.9 } },
  // The archive's strings and oboe (its soundfonts, MuseScore General): seated on chairs, the double bass on a stool.
  violin: { id: "violin", kind: "stand", seat: { kind: "chair" } },
  viola: { id: "viola", kind: "stand", seat: { kind: "chair" } },
  cello: { id: "cello", kind: "stand", seat: { kind: "chair" } },
  contrabass: { id: "contrabass", kind: "stand", seat: { kind: "stool", height: 0.72 } },
  oboe: { id: "oboe", kind: "stand", seat: { kind: "chair" } },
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
 * What its player sits on, in the player's own frame (+z the way it faces): a kit bench, solid and in the kit's own
 * style, drawn in `material` (a world's own alloy, so it matches its other benches), or null where its player stands.
 */
export function instrumentSeat(d: InstrumentDecl, material: THREE.Material): THREE.Mesh | null {
  if (!d.seat) return null;
  const b = new MeshBuilder().at();
  if (d.seat.kind === "stool") addStool(b, "#3a2f45", { height: d.seat.height });
  else if (d.seat.kind === "chair") addBench(b, "#3a2f45", { length: 0.6 });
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
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, deskY - 0.05, 8), new THREE.MeshStandardMaterial({ color: 0x222222 }));
    stand.position.set(0, (deskY - 0.05) / 2, 0.5);
    g.add(stand);
    const desk = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.32, 0.02), new THREE.MeshStandardMaterial({ color: 0x222222 }));
    desk.position.set(0, deskY, 0.5);
    desk.rotation.x = -0.4;
    g.add(desk);
  }
  return g;
}
