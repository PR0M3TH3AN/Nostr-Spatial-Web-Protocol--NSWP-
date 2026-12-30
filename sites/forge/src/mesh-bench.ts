import { zoomed, type Steer } from "./view-steer.js";
import * as T from "three";
import type { WorldKit } from "../../shared/world.js";
import type { UiAction } from "nswp-sdk/ui";
import { brush, Lift, probe } from "./mesh-hands.js";
import { HandDriver } from "./mesh-hands-driver.js";
import { BenchView } from "./mesh-bench-view.js";
import { meshPanel, type AskClaude } from "./mesh-panel.js";
import type { Command, V } from "./mesh/index.js";
import type { Job, Probe } from "./mesh-bench-session.js";

declare const __roomFittings: boolean;
declare const __questTour: boolean;

// An empty or busy history still owns Undo. Never fall through to the draft.
export interface BenchHistory {
  readonly editHint: string;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  /** A queued worker job is not yet a history change. */
  stepHistory(redo: boolean, accepted?: () => void): void;
}

// Explicit local study only. Keep world links, GLB imports and tour pages on
// their regular paths. The worker owns temporary edits, never a world draft.
export function trialBench(kit: WorldKit) {
  if ((typeof __forgePreview !== "undefined" && __forgePreview) ||
      typeof location === "undefined" || location.search !== "?mesh=1") return;
  if ((typeof __roomFittings !== "undefined" && __roomFittings) ||
      (typeof __questTour !== "undefined" && __questTour && location.pathname === "/")) {
    return new MeshBench(kit);
  }
}

export class MeshBench implements BenchHistory {
  readonly view = new BenchView();
  readonly hands = new HandDriver({
    send: (id, job) => void this.send(id, job),
    releaseInput: () => this.releaseInput(),
    guide: delta => this.view.guide(this.hands, delta),
    highlight: mark => this.view.highlight(this.hands, mark),
    show: picture => this.view.show(picture, this.hands.name),
    changed: () => this.changed(),
  });
  askClaude?: AskClaude;
  private worker?: Worker;
  private watch?: ReturnType<typeof setTimeout>;
  private xr = false;
  private pointer?: { id: number; x: number; y: number; pan: boolean; rotate: boolean };
  private held?: number;
  private finger = false;
  private lift?: Lift;
  private wait = false;
  private readonly ray = new T.Raycaster();
  private readonly blur = () => this.cancel();

  constructor(private kit: WorldKit) {}
  get dirty() { return this.hands.dirty || this.hands.holding || this.hands.busy; }
  get editHint() {
    return this.xr ? "Grip to pull · Two grips to lift, turn and size" : "Drag to shape · Right drag to turn · Scroll to size";
  }
  get holding(){return this.hands.holding || !!this.pointer || this.held!==undefined || !!this.lift;}
  private get idle() {
    return this.hands.ready && !this.hands.holding && !this.pointer && this.held === undefined && !this.lift;
  }
  get canUndo() { return this.idle && this.hands.canUndo; }
  get canRedo() { return this.idle && this.hands.canRedo; }
  stepHistory(redo: boolean, accepted?: () => void) {
    if (redo ? this.canRedo : this.canUndo) this.hands.history(redo, accepted);
  }

  private changed() {
    this.view.highlight(this.hands, this.hands.selected);
    // The wrist reads live actions on open. Avoid notifying every UI subscriber
    // for a closed palette or a worker reply after Studio was detached.
    if (!this.view.stage.parent || (this.xr && this.kit.editorPaletteOpen?.() === false)) return;
    this.kit.controls.add();
  }

  private async send(id: number, job: Job) {
    const lost = () => {
      clearTimeout(this.watch);
      this.worker?.terminate();
      this.worker = undefined;
      this.hands.lost();
    };
    try {
      if (!this.worker) {
        // Keep the import behind build-time flags so normal builds can omit it.
        const entry = ((typeof __questTour !== "undefined" && __questTour) ||
          (typeof __roomFittings !== "undefined" && __roomFittings)) &&
          (typeof __forgePreview === "undefined" || !__forgePreview)
          ? await import("./mesh-bench-worker.js") : undefined;
        if (!entry) throw Error("Trial worker unavailable");
        const worker = this.worker = entry.start();
        worker.onmessage = event => {
          if (this.worker !== worker) return;
          clearTimeout(this.watch);
          this.hands.receive(event.data);
        };
        worker.onmessageerror = worker.onerror = () => { if (this.worker === worker) lost(); };
      }
      this.watch = setTimeout(lost, 10000);
      this.worker.postMessage({ id, job });
    } catch { lost(); }
  }

  // Subject for Studio's shared TransformHandles. Its parent and pivot
  // are in metres. Commands and the translation readout use millimetres.
  handleSubject() {
    const h = this.hands, mark = h.selected;
    if (!mark || !this.idle || brush(h.tool) || h.tool === "cut") return;
    const box = new T.Box3(), center = new T.Vector3();
    for (const p of mark.outline) {
      const at = new T.Vector3(...p).multiplyScalar(.001);
      box.expandByPoint(at);
      center.add(at);
    }
    center.divideScalar(mark.outline.length);
    type Operation = "x" | "y" | "z" | "turn" | "size";
    const command = (op: Operation, value: number): Command => {
      const pivot: V = center.clone().multiplyScalar(1000).toArray();
      if (op === "turn") return ["turn", [0, 1, 0], value, pivot];
      if (op === "size") return ["scale", [value, value, value], pivot];
      const delta = new T.Vector3();
      delta[op] = value;
      return ["move", delta.toArray()];
    };
    return {
      parent: this.view.model, center, extent: box.getSize(new T.Vector3()), yaw: 0,
      axes: mark.selection.kind === "point" ? "xyz" : "xyzrs", step: 1, angle: 15,
      preview: (op: Operation, value: number) => h.adjust(mark, command(op, value), false),
      commit: (op: Operation, value: number) => h.adjust(mark, command(op, value), true),
      restore: () => { if (h.selected === mark) h.cancel(); },
    };
  }

  actions(add: (row: UiAction) => void) {
    meshPanel(add, this.hands, this, () => this.changed(), () => {
      this.cancel();
      if (this.hands.committed) this.view.centre(this.hands.committed);
    }, () => this.askClaude);
  }

  attach(root: T.Group, xr: boolean) {
    this.cancel();
    this.xr = xr;
    root.add(this.view.stage);
    window.addEventListener("blur", this.blur);
    if (this.hands.committed) this.view.centre(this.hands.committed);
    else if (!this.hands.busy) this.hands.open("Chair");
  }

  detach() {
    this.cancel();
    window.removeEventListener("blur", this.blur);
    this.view.dispose();
  }

  private releaseInput() {
    this.pointer = this.held = this.lift = undefined;
    this.wait = true;
  }

  cancel() {
    this.releaseInput();
    this.hands.cancel();
  }

  down(e: PointerEvent, ray: T.Ray, pan: boolean) {
    if (this.xr || !this.idle) return;
    const rotate = !pan && (e.button === 2 || e.shiftKey);
    this.pointer = { id: e.pointerId, x: e.clientX, y: e.clientY, pan, rotate };
    if (!rotate && !pan) this.hands.down(probe(this.view.model, ray));
  }

  move(e: PointerEvent) {
    if (this.xr) return;
    const p = this.pointer;
    if (p && e.pointerId !== p.id) return;
    if (p?.rotate || p?.pan) {
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      this.slide(p.rotate, dx, dy);
      return;
    }
    const draw = this.kit.drawnWith;
    if (!draw) return;
    const box = draw.renderer.domElement.getBoundingClientRect();
    this.ray.setFromCamera(new T.Vector2((e.clientX - box.left) * 2 / box.width - 1,
      1 - (e.clientY - box.top) * 2 / box.height), draw.camera);
    const sample = probe(this.view.model, this.ray.ray);
    if (p) this.hands.move(sample);
    else this.hands.hover([sample]);
  }

  release(id: number, cancel: boolean) {
    if (id !== this.pointer?.id) return;
    this.pointer = undefined;
    if (cancel || this.kit.editorCovered?.()) this.hands.cancel();
    else this.hands.release();
  }

  /** From the buttons in the corner and a touchpad: as a drag of the mouse does it. */
  steer(kind: Steer, dx: number, dy: number) {
    if (this.pointer || this.xr || this.hands.holding) return;
    const { stage } = this.view;
    if (kind === "zoom") stage.scale.setScalar(T.MathUtils.clamp(stage.scale.x * zoomed(dx, dy), .2, 5));
    else this.slide(kind === "turn", dx, dy);
  }
  private slide(rotate: boolean, dx: number, dy: number) {
    const { stage } = this.view;
    if (rotate) {
      stage.rotation.y += dx * .01;
      stage.rotation.x = T.MathUtils.clamp(stage.rotation.x + dy * .01, -Math.PI / 2, Math.PI / 2);
    } else {
      const unit = .55 / Math.min(window.innerWidth, window.innerHeight);
      stage.position.x += dx * unit;
      stage.position.y -= dy * unit;
    }
  }

  wheel(delta: number) {
    if (this.pointer || this.xr || this.hands.holding) return;
    const s = this.view.stage.scale;
    s.setScalar(T.MathUtils.clamp(s.x * Math.exp(-delta * .001), .2, 5));
  }

  private hand(xr: T.WebXRManager, i: number): Probe | undefined {
    const c = xr.getController(i), hand = xr.getHand(i), tip = hand.joints["index-finger-tip"];
    if (this.kit.editorPaletteOpen?.() && this.kit.editorRayBlocked?.(i)) return;
    if (this.held === i && hand.visible !== this.finger) return;
    if (hand.visible) {
      if (!tip?.visible || !hand.joints["thumb-tip"]?.visible) return;
      const at = tip.getWorldPosition(new T.Vector3());
      const direction = c.visible ? c.getWorldDirection(new T.Vector3()).negate() : new T.Vector3(0, 0, -1);
      return probe(this.view.model, new T.Ray(at, direction), at);
    }
    if (!c.visible) return;
    const ray = new T.Ray(c.getWorldPosition(new T.Vector3()), c.getWorldDirection(new T.Vector3()).negate());
    return probe(this.view.model, ray, ray.at(.085, new T.Vector3()));
  }

  // Forge has already filtered system UI and interpreted the two squeezes
  // (or fingertip pinches). Never poll a second copy of the gamepad here.
  grab(a: T.Vector3 | null, b: T.Vector3 | null, blocked: boolean) {
    const xr = this.kit.editorXR?.(), parent = this.view.stage.parent;
    const session = xr?.getSession();
    if (blocked || !xr || !session || !parent ||
        session.visibilityState === "hidden" || session.visibilityState === "visible-blurred") {
      if (!this.wait || this.hands.holding) this.cancel();
      return false;
    }
    if (!a && !b) this.wait = false;
    if (this.wait) return true;
    if (a && b) {
      if (!this.lift) {
        this.hands.cancel();
        this.held = undefined;
      }
      const left = parent.worldToLocal(a.clone()), right = parent.worldToLocal(b.clone());
      this.lift ??= new Lift(this.view.stage, left, right);
      this.lift.move(left, right);
      return true;
    }
    if (this.lift) {
      this.lift = undefined;
      this.wait = !!(a || b);
      return true;
    }
    if (this.held !== undefined) {
      const sample = this.hand(xr, this.held);
      if (!sample || (a && this.held !== 0) || (b && this.held !== 1)) this.cancel();
      else if (a || b) this.hands.move(sample);
      else {
        this.held = undefined;
        this.hands.release();
      }
      return true;
    }
    if (a || b) {
      const i = a ? 0 : 1, sample = this.hand(xr, i);
      if (sample && this.idle) {
        this.held = i;
        this.finger = xr.getHand(i).visible;
        this.hands.down(sample);
      } else this.wait = true;
      return true;
    }
    const probes = [this.hand(xr, 0), this.hand(xr, 1)].filter((p): p is Probe => !!p);
    this.hands.hover(probes);
    return false;
  }
}
