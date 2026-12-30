import { Vector3, type Group } from "three";
import { chrFlat } from "../../../packages/sdk/src/characters/index.js";
import { ChrCast } from "./character-cast.js";
import { ChrActor, chrStep } from "./character-course.js";
import { chrExample } from "./character-examples.js";
import type { ChrFigure } from "./character-skin.js";
import { normalize } from "./voxel/recipe.js";
import { studio, type Mark } from "./voxel/studio.js";

type ChrSource = string | URL | (() => Worker);
const chrCastIds = ["dog", "spider", "villager", "child", "mara", "tobin"] as const;

// Each id is requested only once. The figure worker transfers its buffers
// and retains the modelling code off the page for the whole sequence.
export async function chrRequest(worker: Worker, id: string, signal?: AbortSignal) {
  let timer: ReturnType<typeof setTimeout> | undefined, cancel: (()=>void) | undefined;
  try {
    return await new Promise<ChrFigure>((resolve, reject) => {
      signal?.throwIfAborted();
      cancel=()=>reject(signal?.reason);
      signal?.addEventListener("abort",cancel,{once:true});
      timer = setTimeout(() => reject(Error("Timed out loading " + id)), 20000);
      worker.onmessage = ({ data }: MessageEvent<{ result?: ChrFigure; error?: string }>) => {
        if (data?.result?.id === id) resolve(data.result);
        else reject(Error(data?.error ?? "Unexpected figure for " + id));
      };
      worker.onerror = worker.onmessageerror = () => reject(Error("Could not load " + id));
      worker.postMessage(id);
    });
  } finally {
    if(cancel)signal?.removeEventListener("abort",cancel);
    clearTimeout(timer);
    worker.onmessage = worker.onerror = worker.onmessageerror = null;
  }
}

// Distance along two straights and two semicircles. The animals have their
// own smaller circular paths. The larger loop gives a side view of each stride.
class ChrCircuit {
  private readonly halfLap;
  constructor(
    private readonly members: ChrActor[],
    private readonly x: number,
    private readonly z: number,
    private readonly radius: number,
    private readonly straight: number,
    private readonly speed: number,
    private distance: number,
    private readonly direction = 1,
  ) {
    this.halfLap = straight + Math.PI * radius;
  }

  private place(distance: number, r: ChrActor["root"]) {
    const along = distance % (2 * this.halfLap);
    const side = along < this.halfLap ? 1 : -1;
    const d = along % this.halfLap,
      turn = Math.max(0, d - this.straight) / this.radius;
    r.x = this.x + this.direction * side * (Math.min(d, this.straight) - this.straight / 2 + this.radius * Math.sin(turn));
    r.z = this.z + side * this.radius * Math.cos(turn);
    r.yaw = this.direction * ((side * Math.PI) / 2 + turn);
  }

  // A worn trail gives the eye a fixed reference at ground level. Surface
  // paint follows the very same curve and leaves the floor height unchanged.
  trail(): Mark {
    const points: Mark["points"] = [];
    const p = { x: 0, y: 0, z: 0, yaw: 0 };
    const count = Math.ceil((2 * this.halfLap) / 0.26);
    for (let i = 0; i < count; i++) {
      this.place((2 * this.halfLap * i) / count, p);
      points.push([Math.round(p.x * 1000), Math.round(p.z * 1000), 0]);
    }
    return { kind: "soil", radius: 470, softness: 85, points, facing: points.map(() => 2) };
  }

  step(eye: Vector3) {
    let clear = true;
    for (let i = 0; i < this.members.length; i++) {
      const a = this.members[i],
        r = a.root;
      this.place(this.distance + (i * 2 * this.halfLap) / this.members.length, r);
      const dx = eye.x - r.x,
        dz = eye.z - r.z;
      const near = dx * dx + dz * dz;
      const ahead = dx * Math.sin(r.yaw) + dz * Math.cos(r.yaw);
      if (near < 1.25 ** 2 && ahead > 0.05) clear = false;
      a.input.look = near < 5 ** 2 && ahead > -0.3 ? eye : undefined;
      a.input.greet = near < 3 ** 2 && ahead > 0;
    }
    if (clear) this.distance = (this.distance + this.speed * chrStep) % (2 * this.halfLap);
  }
}

export class ChrMovementScene {
  readonly recipe;
  private readonly eye = new Vector3();
  private readonly circuits;
  private head?: Vector3;
  private elapsed = 0;
  private disposed = false;
  private host?: {group: Group; farPictures?: boolean};
  cast;

  constructor(actors: ChrActor[]) {
    this.cast = new ChrCast(actors.length, actors);
    this.circuits = [
      new ChrCircuit([actors[0]], -2, -0.35, 1.35, 0, 1.05, 0.15),
      new ChrCircuit([actors[1]], 1.8, -0.05, 1.1, 0, 0.55, 0.18, -1),
      new ChrCircuit(actors.slice(2), 0, -4.75, 1.45, 5.4, 0.94, 2.15),
    ];
    this.recipe = normalize({
      seed: 1227,
      terrain: { baseMm: 0, heightMm: 0 },
      studio: {
        ...studio(),
        surface: "natural",
        sky: 0xb7d8e7,
        // The sun stands where the flat light of old stood.
        azimuth: 205,
        elevation: 38,
        atmosphere: { minutes: 915, clouds: 24, scale: 60, speed: 20, haze: 14, shadows: true },
        marks: this.circuits.map((c) => c.trail()),
      },
    });
  }

  enter(kit: { head: Vector3 }, forge: { group: Group; farPictures?: boolean; blockout?:{coatings?:{fine?: import("./character-wear.js").ChrWalls}} }) {
    if (this.disposed || this.head) return;
    this.head = kit.head;
    this.host = forge;
    this.cast.batch.wear(forge.blockout?.coatings?.fine);
    const group = this.cast.batch.group;
    group.name = "Walk with the cast";
    forge.group.add(group);
    this.frame(chrStep);
  }

  frame(dt: number) {
    if (!this.head || !(dt > 0) || !Number.isFinite(dt)) return;
    // Drop time spent outside the headset instead of racing to catch up.
    this.elapsed += Math.min(dt / chrStep, 2);
    const ticks = Math.floor(this.elapsed + 1e-9);
    this.cast.setPictures(!!this.host?.farPictures);
    if (ticks < 1 && !this.cast.needsDisplay) return;
    this.elapsed -= ticks;
    this.cast.batch.group.worldToLocal(this.eye.copy(this.head));
    if (!ticks) this.cast.frame(this.eye, true);
    for (let tick = 0; tick < ticks; tick++) {
      for (let i = 0; i < this.circuits.length; i++) this.circuits[i].step(this.eye);
      this.cast.frame(this.eye, false, tick === ticks - 1);
    }
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.head = undefined;
    this.host = undefined;
    this.cast.dispose();
  }
}

export async function chrMovementQuest(source: ChrSource) {
  const worker = typeof source === "function" ? source() : new Worker(source, { type: "module" });
  const actors: ChrActor[] = [];
  try {
    for (const id of chrCastIds) {
      const skin = await chrRequest(worker, id);
      const actor = new ChrActor(chrExample(id === "mara" || id === "tobin" ? "villager" : id, skin));
      actor.ground = chrFlat;
      actors.push(actor);
    }
  } finally {
    worker.terminate();
  }
  return new ChrMovementScene(actors);
}
