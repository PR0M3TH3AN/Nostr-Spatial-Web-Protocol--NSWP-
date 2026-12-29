import { transferNormals } from "./transfer.js";
import { bind, type Span, type WeightStep } from "./weights.js";
// A desk in a worker. Keep the version tree and pick index on that side.
// Only a successful run changes the picking target. A preview is disposable.
import { crossings } from "./crossings.js";
import { need, select, topology, type Mesh, type Query, type V } from "./core.js";
import { openPart } from "./legacy.js";
import type { Part } from "../studio-model.js";
import { MeshDesk, type Command } from "./edit.js";
import { check, summary } from "./inspect.js";
import { evaluate } from "./modifiers.js";
import { PickIndex, type PickMode } from "./pick.js";
import { surface } from "./surface.js";

export type Request =
  | ["transfer", Command[], number, number?]
  | ["weights", number, Span[], WeightStep[]]
  | ["open", Part]
  | ["run" | "preview", Command[]]
  | ["drag", Command[]]
  | ["wire"]
  | ["undo" | "redo" | "show" | "state" | "crossings" | "check" | "prepare"]
  | ["query", Query]
  | ["ray", V, V, PickMode, number?]
  | ["touch", V, number, PickMode];

export class MeshSession {
  private picks?: PickIndex;
  constructor(private desk = new MeshDesk()) {}
  private index() {
    return (this.picks ??= new PickIndex(this.desk.state));
  }
  request(request: Request) {
    const d = this.desk;
    switch (request[0]) {
      case "transfer":
        return transferNormals(
          evaluate(new MeshDesk().preview(request[1])),
          evaluate(d.state),
          request[2],
          request[3],
        );
      case "weights":
        return { buffers: bind(d.state, request[1], request[2], request[3]) };
      case "open": {
        const next = openPart(request[1]);
        this.desk = next;
        this.picks = undefined;
        return summary(next.state);
      }
      case "wire": {
        const m = d.state,
          position = new Float32Array(m.points.length * 3);
        m.points.forEach((p, i) => {
          if (p) for (let j = 0; j < 3; j++) position[3 * i + j] = p[j] * 0.001;
        });
        const { sides } = topology(m),
          index = new Uint32Array(sides.size * 2);
        let slot = 0;
        for (const hs of sides.values()) {
          index[slot++] = hs[0].a;
          index[slot++] = hs[0].b;
        }
        return { buffers: { position, index } };
      }
      case "drag": {
        const commands = request[1];
        need(
          commands.every((c) =>
            [
              "move",
              "turn",
              "scale",
              "pull",
              "select",
              "normal",
              "snap",
              "snapTo",
              "relax",
              "brush",
              "shape",
              "slide",
            ].includes(c[0]),
          ),
          "Use full preview for topology or finish changes",
        );
        const draft = d.preview(commands),
          ids: number[] = [],
          xyz: number[] = [];
        draft.points.forEach((p, i) => {
          if (p && p !== d.state.points[i]) {
            ids.push(i);
            xyz.push(0.001 * p[0], 0.001 * p[1], 0.001 * p[2]);
          }
        });
        return { buffers: { pointIds: Uint32Array.from(ids), position: Float32Array.from(xyz) } };
      }
      case "state":
        return summary(d.state);
      case "crossings":
        return crossings(evaluate(d.state));
      case "check":
        return check(d.state);
      case "prepare":
        this.index();
        return true;
      case "query":
        return select(d.state, request[1]);
      case "ray":
        return this.index().ray(request[1], request[2], request[3], request[4]);
      case "touch":
        return this.index().touch(request[1], request[2], request[3]);
      case "undo":
      case "redo": {
        const changed = request[0] === "undo" ? d.undo() : d.redo();
        if (changed) this.picks = undefined;
        return changed;
      }
      case "show":
      case "preview":
      case "run": {
        const build = (draft: Mesh) => {
          const result = evaluate(draft);
          return { cage: summary(draft), result: summary(result), buffers: surface(result) };
        };
        let packet: ReturnType<typeof build> | undefined;
        if (request[0] === "run") {
          const log = d.run(request[1], (m) => {
            packet = build(m);
          });
          if (request[1].some((c) => c[0] !== "select" && c[0] !== "name")) this.picks = undefined;
          return { log, ...packet! };
        }
        const draft = request[0] === "preview" ? d.preview(request[1]!) : d.state;
        return { log: [], ...build(draft) };
      }
      default:
        throw Error("Unknown desk request");
    }
  }
}
