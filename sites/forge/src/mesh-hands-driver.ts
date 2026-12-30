import type { V } from "./mesh/core.js";
import type { Command } from "./mesh/edit.js";
import type { Job, Mark, Picture, Probe, Reply } from "./mesh-bench-session.js";
import type { Study } from "./mesh-bench-studies.js";
import { displacement, mode, stroke, type Tool } from "./mesh-hands.js";

type Work = { job: Job; done: (reply: Reply) => void };
type Drag = {
  start: Probe; now: Probe; previous?: Mark; mark?: Mark; released: boolean;
  tool: Tool; mirror: boolean; radius: number;
};
type Book = { steps: Command[][]; next: Command[][]; undo: number };
export type Port = {
  send: (id: number, job: Job) => void;
  releaseInput?: () => void;
  show: (picture: Picture, preview: boolean) => void;
  highlight: (mark?: Mark) => void;
  guide?: (delta: V) => void;
  changed: () => void;
};

// A single outstanding request and one replaceable trailing sample. A grip
// owns its initial pick even when it closes and opens before the reply.
export class HandDriver {
  tool: Tool = "grab";
  mirror = false;
  radius = 35;
  name?: Study;
  error = "";
  busy = false;
  selected?: Mark;
  committed?: Picture;
  private readonly books = new Map<Study, Book>();
  private serial = 0;
  private pending?: Work;
  private queued?: Work;
  private nextStudy?: Study;
  private drag?: Drag;
  private lastDelta?: V;
  private adjusting = false;
  private offline = false;
  private epoch = 0;

  constructor(private port: Port) {}
  get holding() { return !!this.drag || this.adjusting; }
  get canUndo() { return !!this.name && !!this.books.get(this.name)?.undo; }
  get canRedo() { return !!this.name && !!this.books.get(this.name)?.next.length; }
  get dirty() { return [...this.books.values()].some(book => book.steps.length > 0); }
  get ready() { return !!this.committed && !this.busy && !this.offline; }

  private enqueue(job: Job, done: Work["done"]) {
    if (this.pending) {
      this.queued = { job, done };
      return;
    }
    this.pending = { job, done };
    this.port.send(++this.serial, job);
  }

  receive({ id, result, error }: { id: number; result?: Reply; error?: string }) {
    if (id !== this.serial || !this.pending) return;
    const work = this.pending;
    this.pending = undefined;
    if (result) work.done(result);
    else if (work.job[0] !== "preview") {
      if (work.job[0] !== "pick" || (!this.busy && !this.queued)) {
        this.busy = false;
        this.nextStudy = undefined;
        this.restore();
        this.error = error || "Try a smaller change.";
        this.port.changed();
      }
    }
    if (!this.pending && this.queued) {
      const { job, done } = this.queued;
      this.queued = undefined;
      this.enqueue(job, done);
    }
    if (this.nextStudy && !this.busy && !this.drag?.released) {
      const name = this.nextStudy;
      this.nextStudy = undefined;
      this.open(name);
    }
  }

  // Rebuild the accepted steps in a replacement worker after losing one.
  lost() {
    this.pending = this.queued = undefined;
    this.nextStudy = undefined;
    this.busy = false;
    this.restore();
    this.offline = true;
    this.error = "Interrupted. Choose the model again to resume.";
    this.port.changed();
  }

  private change(job: Job, accept: (p: Picture) => void, accepted?: () => void) {
    this.busy = true;
    this.error = "";
    this.epoch++;
    this.queued = undefined;
    this.port.highlight();
    this.enqueue(job, result => {
      if (!("picture" in result)) return;
      this.busy = false;
      this.selected = undefined;
      accept(result.picture);
      this.committed = result.picture;
      this.port.show(result.picture, false);
      this.port.changed();
      accepted?.();
    });
  }

  open(name: Study) {
    // A released drag already belongs to this study, even if the worker
    // hasn't picked its start yet. Keep only the latest requested switch.
    if (this.busy || this.drag?.released) {
      this.nextStudy = name;
      return;
    }
    this.port.releaseInput?.();
    this.cancel();
    const book = this.books.get(name) ?? { steps: [], next: [], undo: 0 };
    this.change(["open", name, book.steps], picture => {
      this.offline = false;
      this.books.set(name, book);
      this.name = name;
      this.tool = "grab";
      this.mirror = name === "Chair";
      this.radius = picture.span * (name === "Mug" ? .31 : .16);
    });
  }

  history(redo = false, accepted?: () => void) {
    if (!this.ready || this.holding || !this.name || !(redo ? this.canRedo : this.canUndo)) return;
    this.cancel();
    const book = this.books.get(this.name)!;
    // Re-running a step also works after a model switch or worker restart.
    this.change(redo ? ["run", book.next.at(-1)!] : ["undo"], () => {
      if (redo) {
        book.steps.push(book.next.pop()!);
        book.undo++;
      } else {
        book.next.push(book.steps.pop()!);
        book.undo--;
      }
    }, accepted);
  }

  choose(tool: Tool) {
    this.cancel();
    this.error = "";
    this.selected = undefined;
    this.tool = tool;
    this.port.changed();
  }

  hover(probes: Probe[]) {
    if (!this.ready || this.holding) return;
    const epoch = this.epoch;
    this.enqueue(["pick", mode(this.tool), probes], reply => {
      if (epoch === this.epoch && "mark" in reply) this.port.highlight(reply.mark ?? this.selected);
    });
  }

  down(p: Probe) {
    if (!this.ready || this.holding) return;
    this.error = "";
    this.epoch++;
    this.lastDelta = undefined;
    this.queued = undefined;
    const drag: Drag = this.drag = { start: p, now: p, previous: this.selected, released: false,
      tool: this.tool, mirror: this.mirror, radius: this.radius };
    this.enqueue(["pick", mode(this.tool), [p]], reply => {
      if (drag !== this.drag) return;
      if (!("mark" in reply) || !reply.mark) {
        this.restore();
        return;
      }
      drag.mark = this.selected = reply.mark;
      this.port.highlight(reply.mark);
      this.sample(drag);
    });
  }

  move(now: Probe) {
    const drag = this.drag;
    if (!drag || drag.released) return;
    drag.now = now;
    if (drag.mark && drag.tool !== "cut") this.sample(drag);
  }

  release() {
    if (!this.drag || this.drag.released) return;
    this.drag.released = true;
    if (this.drag.mark) this.sample(this.drag);
  }

  private sample(drag: Drag) {
    const mark = drag.mark!;
    let delta = displacement(drag.start, drag.now, mark);
    // A head-on desktop drag lies in the face itself. Give it depth so a
    // pull towards the eye makes walls instead of flattening them.
    if (drag.tool === "extrude" && !drag.start.tip &&
        Math.abs(mark.normal.reduce((n, v, i) => n + v * drag.start.direction[i], 0)) > .95) {
      const length = Math.hypot(...delta);
      delta = mark.normal.map(v => v * length) as V;
    }
    if (!drag.released && this.lastDelta?.every((v, i) => Math.abs(v - delta[i]) < .05)) return;
    this.lastDelta = delta;
    if (!drag.released) this.port.guide?.(delta);
    const commands = stroke(drag.tool, mark, delta, drag.radius, drag.mirror);
    if (!commands.length) {
      this.epoch++;
      this.queued = undefined;
      this.port.show(this.committed!, false);
      if (drag.released) {
        this.drag = undefined;
        this.port.changed();
      }
      return;
    }
    if (drag.released) this.drag = undefined;
    this.edit(commands, drag.released);
  }

  adjust(mark: Mark, command: Command, commit: boolean) {
    if (!this.ready || this.drag || this.selected !== mark) return;
    this.adjusting = !commit;
    this.edit([["select", mark.selection], command], commit);
  }

  private edit(commands: Command[], commit: boolean) {
    if (!commit) {
      const epoch = this.epoch;
      this.enqueue(["preview", commands], reply => {
        if (epoch === this.epoch && "picture" in reply) this.port.show(reply.picture, true);
      });
      return;
    }
    const book = this.books.get(this.name!)!;
    this.change(["run", commands], () => {
      book.steps.push(commands);
      book.undo = Math.min(64, book.undo + 1);
      book.next.length = 0;
    });
  }

  cancel() {
    if (this.busy || this.drag?.released) return;
    this.restore();
  }

  private restore() {
    this.epoch++;
    this.adjusting = false;
    if (this.drag) this.selected = this.drag.previous;
    this.drag = this.queued = undefined;
    this.port.highlight();
    if (this.committed) this.port.show(this.committed, false);
  }
}
