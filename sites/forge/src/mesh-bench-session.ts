// Only the worker owns connectivity, picks, history and evaluated geometry.
import { ends, normal, type V } from "./mesh/core.js";
import { MeshDesk, type Command } from "./mesh/edit.js";
import { check } from "./mesh/inspect.js";
import { MeshSession } from "./mesh/session.js";
import type { Hit, PickMode } from "./mesh/pick.js";
import type { surface } from "./mesh/surface.js";
import { study, type Study } from "./mesh-bench-studies.js";

export type Probe = { origin: V; direction: V; tip?: V; radius: number };
export type Mark = Hit & { outline: V[]; normal: V; slot: number };
export type Picture = {
  skin: ReturnType<typeof surface>;
  wire: { position: Float32Array; index: Uint32Array };
  centre: V;
  span: number;
};
export type Job =
  | ["open", Study, Command[][]]
  | ["pick", PickMode, Probe[]]
  | ["preview" | "run", Command[]]
  | ["undo" | "redo"];
export type Reply = { mark?: Mark } | { picture: Picture };

export class BenchSession {
  private desk = new MeshDesk();
  private session = new MeshSession(this.desk);

  private picture(desk: MeshDesk, session: MeshSession): Picture {
    const result = session.request(["show"]);
    const lines = session.request(["wire"]);
    if (!result || typeof result !== "object" || !("cage" in result) ||
        !lines || typeof lines !== "object" || !("buffers" in lines) || !("position" in lines.buffers) || !lines.buffers.index) {
      throw Error("No surface");
    }
    const lo: V = [Infinity, Infinity, Infinity], hi: V = [-Infinity, -Infinity, -Infinity];
    for (const p of desk.state.points) if (p) for (let i = 0; i < 3; i++) {
      lo[i] = Math.min(lo[i], p[i]);
      hi[i] = Math.max(hi[i], p[i]);
    }
    const centre = lo.map((v, i) => (v + hi[i]) / 2) as V;
    return {
      skin: result.buffers,
      wire: { position: lines.buffers.position, index: lines.buffers.index },
      centre, span: Math.max(...hi.map((v, i) => v - lo[i])),
    };
  }

  private pick(mode: PickMode, probes: Probe[]): Mark | undefined {
    let best: Hit | undefined, slot = 0;
    // An actual touch always wins over the other hand's distant ray.
    for (const near of [true, false]) {
      probes.forEach((p, i) => {
        if (near && !p.tip) return;
        const hit = this.session.request(near ? ["touch", p.tip!, p.radius, mode] : ["ray", p.origin, p.direction, mode]);
        if (hit && typeof hit === "object" && "at" in hit && (!best || hit.distance < best.distance)) {
          best = hit;
          slot = i;
        }
      });
      if (best) break;
    }
    if (!best) return;
    const mesh = this.desk.state, v = mesh.faces[best.face]!.v;
    const { kind, ids } = best.selection;
    const outline = (kind === "face" ? v : kind === "edge" ? ends(ids[0]) : ids).map(i => mesh.points[i]!);
    return { ...best, outline, normal: normal(mesh, v), slot };
  }

  request(job: Job): Reply {
    if (job[0] === "pick") return { mark: this.pick(job[1], job[2]) };
    if (job[0] === "open") {
      const next = new MeshDesk(study(job[1]));
      for (const commands of job[2]) next.run(commands);
      const session = new MeshSession(next);
      const picture = this.picture(next, session);
      session.request(["prepare"]);
      this.desk = next;
      this.session = session;
      return { picture };
    }
    if (job[0] === "preview" || job[0] === "run") {
      let picture: Picture | undefined;
      const draw = (mesh: MeshDesk["state"]) => {
        // A brush can land between all the corners. Keep empty strokes
        // and collapsed walls out of the user's undo stack.
        const original = this.desk.state;
        if (job[0] === "run") {
          const changed = mesh.points.some((p, i) => p !== original.points[i] &&
            p?.some((value, axis) => value !== original.points[i]?.[axis]));
          if (!changed) throw Error("Nothing moved. Try a wider brush or touch a point.");
        }
        const issues = check(mesh);
        if (issues.thin.length || issues.folded.length) throw Error("That pull folded the surface. Try a shorter pull.");
        const draft = new MeshDesk(mesh);
        const session = new MeshSession(draft);
        picture = this.picture(draft, session);
        if (job[0] === "run") session.request(["prepare"]);
        return session;
      };
      if (job[0] === "preview") draw(this.desk.preview(job[1]));
      else {
        // Check the entire draw and pick index before changing history.
        let prepared: MeshSession | undefined;
        this.desk.run(job[1], mesh => { prepared = draw(mesh); });
        this.session = prepared!;
      }
      return { picture: picture! };
    }
    if (!this.desk[job[0]]()) throw Error("No more steps");
    this.session = new MeshSession(this.desk);
    const picture = this.picture(this.desk, this.session);
    this.session.request(["prepare"]);
    return { picture };
  }
}
