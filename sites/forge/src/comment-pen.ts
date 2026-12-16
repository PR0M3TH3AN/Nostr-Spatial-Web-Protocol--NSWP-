import * as T from "three";
import type { UiAction } from "nswp-sdk/ui";
import { ReviewPanel } from "./review-panel.js";
import type { Forge } from "./forge.js";
import { feedback, inks, limits, mm, Notebook, viewpoint, type Comment, type Ink, type Mark } from "./comments.js";

// One selected drawing. One reusable buffer, even with a long stroke in each hand's view.
class InkLayer {
  readonly mesh = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshBasicMaterial({ depthWrite: false, depthTest: false }),
    limits.marks * limits.points,
  );
  private transform = new T.Object3D();
  private start = new T.Vector3();
  private end = new T.Vector3();
  private delta = new T.Vector3();
  private forward = new T.Vector3(0, 0, 1);
  constructor(parent: T.Group) {
    this.mesh.name = "forge-review-ink";
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 900;
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.mesh.raycast = () => {};
    parent.add(this.mesh);
  }
  draw(mark: Mark, from: number, width: number) {
    const { mesh, start, end, transform: t, delta } = this;
    const points = mark.pointsMm;
    const first = mesh.count;
    if (from) start.fromArray(points[from - 1]).multiplyScalar(0.001);
    for (let i = from; i < points.length; i++) {
      end.fromArray(points[i]).multiplyScalar(0.001);
      if (i === 0) {
        t.position.copy(end);
        t.scale.setScalar(width * 3);
        t.quaternion.identity();
      } else {
        t.position.lerpVectors(start, end, 0.5);
        delta.subVectors(end, start);
        t.scale.set(width, width, delta.length() + width);
        t.quaternion.setFromUnitVectors(this.forward, delta.normalize());
      }
      t.updateMatrix();
      mesh.setMatrixAt(mesh.count++, t.matrix);
      start.copy(end);
    }
    mesh.instanceMatrix.addUpdateRange(first * 16, (mesh.count - first) * 16);
    mesh.instanceMatrix.needsUpdate = true;
  }
}

export class CommentPen {
  book?: Notebook;
  readonly reviews = new ReviewPanel(
    () =>
      this.current() && !this.active ? { book: this.book!, selected: this.selected, prefix: this.prefix } : undefined,
    (comment) => {
      this.index = this.book!.saved.findIndex((c) => c.id === comment.id);
      this.removal = false;
      this.redraw();
    },
    () => this.refresh(),
  );
  private layer?: InkLayer;
  private prefix = "";
  private active?: { hand: number | "mouse"; mark: Mark; view: Comment["view"] };
  private ink: Ink = "Amber";
  private index = -1;
  private scale = 1;
  private removal = false;
  private picture?: Comment;
  private weight = 1;
  mode: Mark["mode"] = "surface";
  private plane = new T.Plane();
  private ray = new T.Ray();
  project(origin: T.Vector3, direction: T.Vector3) {
    if (this.active?.mark.mode !== "plane") return;
    const point = this.ray.set(origin, direction).intersectPlane(this.plane, new T.Vector3());
    return point && Math.max(Math.abs(point.x), Math.abs(point.y), Math.abs(point.z)) <= 128 ? point : null;
  }
  get mesh() {
    return this.layer?.mesh;
  }
  get hand() {
    return this.active?.hand;
  }
  get selected() {
    return this.book?.saved[this.index];
  }
  get enabled() {
    return !!this.book;
  }
  get color() {
    return inks[this.book?.draft?.ink ?? this.ink];
  }
  constructor(
    private f: Forge,
    private refresh: () => void,
    private say: (s: string) => void,
  ) {}
  private attempt(fn: () => void) {
    try {
      fn();
    } catch (e) {
      this.say(
        e instanceof DOMException
          ? "Device storage unavailable or full. Comment not saved."
          : e instanceof Error
            ? e.message
            : "Cannot save comment.",
      );
    }
    this.redraw();
    this.refresh();
  }
  open() {
    if (this.current()) return;
    this.close();
    const f = this.f;
    if (!f.ready || !f.root || f.playing) return this.say("Return to Edit and wait for the world to finish.");
    this.attempt(() => {
      const book = new Notebook(localStorage, f.prefix, f.root!, f.reviewWorld());
      const color = localStorage.getItem(f.prefix + "comment-ink");
      this.ink = color && Object.hasOwn(inks, color) ? (color as Ink) : "Amber";
      this.weight = Number(localStorage.getItem(f.prefix + "comment-weight")) === 2 ? 2 : 1;
      this.prefix = f.prefix;
      this.book = book;
      this.index = book.draft || !book.saved.length ? -1 : 0;
      this.layer ??= new InkLayer(f.group);
      this.mode = "surface";
    });
  }
  close() {
    this.reviews.close();
    this.picture = undefined;
    this.book = undefined;
    this.active = undefined;
    this.index = -1;
    this.removal = false;
    if (this.mesh) this.mesh.visible = false;
  }
  current() {
    const f = this.f;
    return (
      !!this.book &&
      f.prefix === this.prefix &&
      this.book.root === f.root &&
      this.book.world === f.reviewWorld() &&
      !f.playing &&
      f.panel === "comments"
    );
  }
  update() {
    if (!this.current()) {
      this.f.setMode("off");
      this.refresh();
      return;
    }
    if (!this.f.inXR && this.mode === "tip") this.mode = "surface";
    if (this.scale !== this.f.group.scale.x) this.redraw();
  }
  private width() {
    return (
      Math.min(0.45, 0.017 / this.scale) *
      ((this.active ? this.book?.draft : (this.selected ?? this.book?.draft))?.weight ?? this.weight)
    );
  }

  private redraw() {
    if (!this.layer || !this.book) return;
    const mesh = this.layer.mesh;
    this.scale = this.f.group.scale.x;
    mesh.count = 0;
    mesh.instanceMatrix.clearUpdateRanges();
    const c = this.active ? this.book.draft : (this.selected ?? this.book.draft);
    mesh.material.color.setHex(inks[c?.ink ?? this.ink]);
    for (const mark of c?.marks ?? []) this.layer.draw(mark, 0, this.width());
    if (this.active) this.layer.draw(this.active.mark, 0, this.width());
    mesh.visible = !!mesh.count;
  }
  begin(at: T.Vector3, hand: number | "mouse", camera: T.Camera) {
    if (!this.current() || this.active || !this.f.ready) return false;
    if ((this.book!.draft?.marks.length ?? 0) >= limits.marks) {
      this.say("Save the drawing first.");
      return false;
    }
    this.reviews.close();
    this.removal = false;
    this.index = -1;
    const mode = this.mode === "tip" && hand === "mouse" ? "surface" : this.mode;
    if (mode === "plane") {
      const normal = camera
        .getWorldDirection(new T.Vector3())
        .applyQuaternion(this.f.group.getWorldQuaternion(new T.Quaternion()).invert());
      this.plane.setFromNormalAndCoplanarPoint(normal, at);
    }
    this.active = { hand, mark: { mode, pointsMm: [mm(at)] }, view: viewpoint(this.f.group, camera, this.f.inXR) };
    this.redraw();
    return true;
  }
  move(at: T.Vector3) {
    if (!this.active) return;
    const { mark } = this.active,
      points = mark.pointsMm,
      prev = points.at(-1)!;
    const gap = Math.hypot(at.x - prev[0] / 1000, at.y - prev[1] / 1000, at.z - prev[2] / 1000);
    if (gap < Math.min(0.25, 0.012 / this.scale)) return;
    // A discontinuity across sky or a distant surface must not become a line through the world.
    if (mark.mode === "surface" && gap > Math.min(8, 1.5 / this.scale)) {
      this.end();
      this.say("Depth changed. Use Plane to sketch across surfaces.");
      return;
    }
    points.push(mm(at));
    this.layer!.draw(mark, points.length - 1, this.width());
    if (points.length >= limits.points) {
      this.end();
      this.say("Stroke full. Continue with another stroke.");
    }
  }
  end() {
    const line = this.active;
    this.active = undefined;
    if (!line || !this.current()) return this.redraw();
    this.attempt(() => this.book!.append(line.mark, line.view, this.ink, this.weight));
  }
  cancel() {
    if (!this.active) return;
    this.active = undefined;
    this.redraw();
  }
  undo(redo = false) {
    if (!this.current()) return;
    if (this.active) return this.cancel();
    this.reviews.close();
    this.attempt(() => {
      this.index = -1;
      this.removal = false;
      if (redo) this.book!.redo();
      else this.book!.undo();
    });
  }
  // Copy only the just-rendered WebGL canvas. No DOM, system windows or background recording.
  // This is the current view, which may differ from the view at the first mark.
  capture(renderer: T.WebGLRenderer) {
    const note = this.picture;
    this.picture = undefined;
    if (
      !note ||
      renderer.getRenderTarget() ||
      renderer.xr.isPresenting ||
      this.selected !== note ||
      !this.current() ||
      !this.mesh?.visible ||
      document.hidden ||
      !this.f.inspectingComments
    )
      return;
    try {
      const source = renderer.domElement;
      const image = document.createElement("canvas");
      const scale = Math.min(1, 1600 / Math.max(source.width, source.height));
      image.width = Math.round(source.width * scale);
      image.height = Math.round(source.height * scale);
      const context = image.getContext("2d");
      if (!context) throw Error();
      context.drawImage(source, 0, 0, image.width, image.height);
      image.toBlob((blob) => {
        if (!this.current() || this.selected !== note || document.hidden) return;
        if (blob) this.download(blob, note.id + ".png");
        else this.say("Cannot save this image.");
      });
    } catch {
      this.say("Cannot capture this view.");
    }
  }
  private download(blob: Blob, name: string) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "forge-feedback-" + name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  actions(add: (r: UiAction) => void, login: () => void, requestMessages: () => boolean) {
    const row = (
      id: string,
      label: UiAction["label"],
      act: (v?: string) => void,
      show = () => true,
      extra: Partial<UiAction> = {},
    ) => {
      add({
        id: "fg-comment-" + id,
        label,
        hidden: () => !this.current() || this.reviews.open || !show(),
        act: (v) => {
          if (this.current() && !this.reviews.open && !this.active && show()) this.attempt(() => act(v));
        },
        ...extra,
      });
    };
    const selected = () => !!this.selected;
    const draft = () => !!this.book?.draft && !selected();
    const browse = (dir: number) => {
      const n = this.book!.saved.length;
      this.index = this.index === -1 ? (dir > 0 ? 0 : n - 1) : (this.index + dir + n) % n;
      this.removal = false;
    };
    row(
      "status",
      () =>
        this.selected
          ? "Comment " +
            (this.index + 1) +
            " of " +
            this.book!.saved.length +
            " · " +
            this.selected.ink +
            " · " +
            this.selected.text
          : "Drawing · " + (this.book?.draft?.marks.length ?? 0) + " / " + limits.marks + " strokes · " + this.ink,
      () => {},
      () => true,
      { kind: "line" },
    );
    row(
      "save",
      "Save comment on device",
      (v) => {
        this.book!.save(v ?? "");
        this.index = 0;
        this.say("Comment saved on this device.");
      },
      draft,
      { kind: "field" },
    );
    row("undo", "Undo stroke", () => this.book!.undo(), draft);
    row(
      "redo",
      "Restore stroke",
      () => this.book!.redo(),
      () => !!this.book?.canRedo && !selected(),
    );
    this.reviews.actions(add, login, requestMessages);
    row(
      "pen",
      () =>
        this.mode === "plane"
          ? "Pen · Plane through first point"
          : this.mode === "tip" && this.f.inXR
            ? "Pen · Controller tip"
            : "Pen · Surface",
      () => {
        this.mode = this.mode === "surface" ? "plane" : this.mode === "plane" && this.f.inXR ? "tip" : "surface";
      },
    );
    row(
      "ink",
      () => "Pen colour · " + this.ink,
      () => {
        const all = Object.keys(inks) as Ink[];
        const color = all[(all.indexOf(this.ink) + 1) % all.length];
        localStorage.setItem(this.prefix + "comment-ink", color);
        this.ink = color;
        this.index = -1;
        this.f.penColour();
      },
      () => !this.book?.draft,
    );
    row(
      "weight",
      () => "Width · " + (this.weight === 1 ? "Fine" : "Bold"),
      () => {
        const weight = this.weight === 1 ? 2 : 1;
        localStorage.setItem(this.prefix + "comment-weight", String(weight));
        this.weight = weight;
        this.index = -1;
      },
      () => !this.book?.draft,
    );
    row(
      "resume",
      () => (this.book?.draft ? "Resume drawing" : "New drawing"),
      () => {
        this.index = -1;
        this.removal = false;
      },
      selected,
    );
    row(
      "next",
      () => (selected() ? "Next comment" : "Review saved (" + this.book!.saved.length + ")"),
      () => browse(1),
      () => !!this.book?.saved.length && (!selected() || this.book!.saved.length > 1),
    );
    row(
      "previous",
      "Previous comment",
      () => browse(-1),
      () => selected() && this.book!.saved.length > 2,
    );
    row(
      "export",
      "Download selected feedback · JSON",
      () => {
        this.download(new Blob([feedback(this.selected!)], { type: "application/json" }), this.selected!.id + ".json");
      },
      () => selected() && !this.f.inXR,
    );
    row(
      "picture",
      "Download marked view · PNG",
      () => {
        this.picture = this.selected;
      },
      () => selected() && !this.f.inXR,
    );
    row(
      "delete",
      () => (this.removal ? "Confirm local delete" : "Delete from this device"),
      () => {
        if (!this.removal) {
          this.removal = true;
          return;
        }
        this.book!.remove(this.selected!);
        this.index = -1;
        this.removal = false;
      },
      selected,
      { tone: "warn" },
    );
    row(
      "keep",
      "Keep comment",
      () => {
        this.removal = false;
      },
      () => selected() && this.removal,
    );
  }
}
