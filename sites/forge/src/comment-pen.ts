import { commentVoice, nativeDictationAvailable, openNativeDictation } from "./comment-voice.js";
import * as T from "three";
import type { UiAction } from "nswp-sdk/ui";
import { ReviewPanel } from "./review-panel.js";
import type { Forge } from "./forge.js";
import type { Recipe } from "./voxel/recipe.js";
import { Notebook, versionWords } from "./comment-book.js";
import { near } from "./device.js";
import { drawn, pointedAt, Sends } from "./comment-send.js";
import { Straight, straight, type StraightWay } from "./comment-straight.js";
import { holdToSpeak, type Speaking } from "./comment-speak.js";
import { DRAWING_ONLY, feedback, inks, limits, mm, viewpoint, type Comment, type Ink, type Mark } from "./comments.js";

/**
 * Over the room, the water and the sky, under the kit's menu (30) and the visitor's own hands (40, input.ts), which are drawn
 * last. All of them are in the see-through pass: a solid line would be painted over by the sky.
 */
export const INK_ORDER = 28;

// One selected drawing. One reusable buffer, even with a long stroke in each hand's view.
class InkLayer {
  readonly mesh = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshBasicMaterial({ depthWrite: false, depthTest: false, transparent: true }),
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
    this.mesh.renderOrder = INK_ORDER;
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
      this.current() && !this.active && !this.choosing ? { book: this.book!, selected: this.selected, prefix: this.prefix } : undefined,
    (comment) => {
      this.index = this.book!.saved.findIndex((c) => c.id === comment.id);
      this.removal = false;
      this.redraw();
    },
    () => this.refresh(),
  );
  private layer?: InkLayer;
  private prefix = "";
  private active?: { hand: number | "mouse"; mark: Mark; view: Comment["view"]; object?: Comment["object"] };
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
  readonly sends = new Sends((said) => {
    if (said) this.say(said);
    this.refresh();
  });
  /** Straight to one of their own sessions, where their sign-in address offers it here. */
  readonly straight: Straight;
  /** The list of who can get it is open. */
  get choosing() { return this.straight.choosing; }
  /** The comment made last on this visit. */
  private fresh = "";
  /**
   * B in a headset sends the comment that was just made, while it is shown. Any other goes from the list: B takes a step back
   * with every other tool, so it must not send something old.
   */
  get sendable() {
    const c = this.selected;
    return !!c && c.id === this.fresh && !this.f.guest?.wasTold(c.id) && !this.finishing && !this.speaking && !this.sends.busy(c) && !this.sends.done(c) &&
      !(this.straight.offered && (this.straight.has(c) || this.straight.busy()));
  }
  private get about() { return { name: this.f.guest?.worldSaid ?? this.f.reviewAbout().name ?? "A world that isn't saved", id: this.book!.world }; }
  /** Goes on by itself: what the sender says is shown, and the comment stays in the list whatever comes of it. */
  send() {
    const c = this.selected;
    // What went to an agent already isn't told a second time.
    if (c && this.f.guest?.hears) return this.straight.has(c) ? undefined : this.f.guest.tell(c.id, c.text, this.spotOf(c));
    if (c && this.straight.builder) return this.buildWith(c);
    if (c) void (this.straight.offered ? this.straight.press(c, this.about) : this.sends.send(c, this.about));
  }
  /** Where a comment stands, in metres. */
  private spotOf(c: Comment) { const [x, y, z] = c.marks[0]!.pointsMm[0]!; return { x: x / 1000, y: y / 1000, z: z / 1000 }; }
  /** Who "Let … build here" stands for, under a comment that went to them. `can` false: their chat has no tools for it. */
  private get letsIn() {
    const { guest } = this.f;
    return this.selected && !this.removal && this.straight.offered && guest?.welcome && !guest.wasTold(this.selected.id) ? this.straight.mayLetIn(this.selected) : undefined;
  }
  /** The press that lets the agent build here. Nothing else on this page makes an invitation. */
  private letIn() {
    const c = this.selected, { guest } = this.f, to = this.letsIn;
    if (!c || !guest || !to) return;
    this.straight.letIn(c, this.about, (name) => guest.invite(name, this.spotOf(c)), () => (to.by ? this.awaits(c) : guest.awaits(to.name, c.id) && (this.say(this.straight.given(c) ? guest.onItsWay : guest.state()), true)));
  }
  /** "Send, and let Claude build here": the comment and the leave in one press, on a row that says both. */
  private buildWith(c: Comment) {
    const { guest } = this.f;
    if (guest?.welcome) this.straight.letBuild(c, this.about, (name) => guest.invite(name, this.spotOf(c)), () => this.awaits(c));
  }
  /** The one who was let in hasn't come: their leave ends first, and only then a new one gets it. */
  private get letsOther() {
    const { guest } = this.f;
    return this.selected && !this.removal && this.straight.offered && guest?.late && guest.comment === this.selected.id ? this.straight.instead : undefined;
  }
  private letOther() {
    const c = this.selected, { guest } = this.f;
    if (!c || !guest || !this.letsOther) return;
    this.straight.letOther(c, this.about, (name) => guest.invite(name, this.spotOf(c)), () => this.awaits(c));
  }
  /** One who gets the comment along with the leave. Whoever was awaited before is no more. */
  private awaits(c: Comment) {
    const guest = this.f.guest!;
    guest.noMore();
    if (!guest.awaits("Claude", c.id, true)) return false;
    this.say(guest.onItsWay);
    return true;
  }
  /** On with the next one: what is shown stays in the list. */
  another() { if (this.current() && !this.active) { this.straight.shut(); this.show(-1); this.refresh(); } }
  /** Laid ready in BitAgents, where they choose who gets it. */
  leave() {
    const c = this.selected;
    if (c) void this.sends.send(c, this.about);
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
    way?: StraightWay,
  ) {
    this.straight = new Straight({
      prefix: () => this.prefix || f.prefix, store: near, inXR: () => this.f.inXR, say: (s) => this.say(s), refresh: () => this.refresh(),
      builds: () => !!this.f.guest?.welcome, world: () => this.about,
      leave: (comment, step, build) => this.f.guest?.leave(comment, step, build),
      dropped: (why) => this.f.guest?.noMore(why),
    }, way);
    if (typeof window === "undefined") return;
    window.addEventListener("pagehide", () => { this.resume(); this.noteVersion(); });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) this.noteVersion();
      if (document.hidden && this.finishing && !this.nativeClose) this.stopInput();
    });
  }
  /** An unsaved world has no name to keep comments under: its place goes along with it through its versions. */
  private trail?: Notebook;
  private noteVersion() {
    const { f } = this;
    if (f.root) this.following()?.seen(f.root);
  }
  private following() {
    const { trail, f } = this;
    return trail && !trail.empty && f.prefix === this.trailPrefix && f.reviewWorld() === null ? trail : undefined;
  }
  /**
   * This version is about to be written down. The comments are found by it from then on, however the page ends. A drawing opened
   * again without a world (`?resume=1`) brings its own along, though nobody opens them; an empty map brings none, since every
   * new world begins on one. Whatever goes wrong here, it is written.
   */
  becomes(root: string, drawing: () => Recipe) {
    const { f } = this;
    try {
      const drawn = () => { const r = drawing(); return !!r.edits.length || !!r.studio; };
      if (near.loaded && f.reviewWorld() === null && (!this.trail || this.trailPrefix !== f.prefix) && drawn()) {
        this.trail = new Notebook(near, f.prefix, root, null);
        this.trailPrefix = f.prefix;
      }
      this.following()?.remember(root);
    } catch { /* Closed storage: the comments are found from the versions known before. */ }
  }
  /**
   * An older Forge noted the versions of an unsaved drawing only while its comments were open, or when the page closed in peace.
   * What was left behind is found by the drawings this browser keeps: one of them led to the one that is open.
   */
  private async findOlder(book: Notebook) {
    if (!book.astray) return;
    const from = await this.f.cameFrom().catch(() => []), shown = this.selected?.id;
    if (this.book !== book || !book.cameFrom(from)) return;
    if (shown) this.index = book.saved.findIndex((c) => c.id === shown);
    this.redraw();
    this.refresh();
  }
  private trailPrefix = "";
  /** Another world is about to be opened in this page. */
  leaving() {
    this.noteVersion();
    this.trail = undefined;
  }
  private phase: "draw" | "message" = "draw";
  /** The hand that holds the button while its owner says the comment. */
  speaking?: { hand: number; it: Speaking };
  private voice?: ReturnType<typeof commentVoice>;
  private nativeClose?: () => void;
  private status = "";
  private speechToken = 0;
  private note = "";
  /** Lines or words of this visit that aren't a saved comment yet. */
  get unsaved() { return !!this.book?.touched || !!this.note || !!this.speaking; }
  private noteId = "";
  get finishing() {
    return this.phase !== "draw";
  }
  private stopInput() {
    this.speechToken++;
    this.voice?.cancel();
    this.nativeClose?.();
    this.nativeClose = undefined;
    this.status = "";
  }
  resume() {
    if (!this.finishing) return;
    this.phase = "draw";
    this.straight.shut();
    this.stopInput();
    this.refresh();
  }
  finish() {
    if (!this.f.inXR || !this.current() || this.reviews.open || this.finishing) return false;
    if (this.speaking) return this.letGo(), false;
    if (this.active) this.end();
    if (this.sendable) {
      if (this.f.guest?.hears || !this.straight.offered) return this.send(), false;
      if (this.straight.byButton(this.selected, this.about) !== "open") return false;
      this.f.wrist.open();
      return true;
    }
    const draft = this.book?.draft;
    if (!draft || this.selected) return false;
    if (this.noteId !== draft.id) this.note = "";
    this.noteId = draft.id;
    this.phase = "message";
    this.listen();
    this.straight.look();
    this.f.wrist.open();
    this.refresh();
    return true;
  }
  private listen() {
    if (this.voice) return;
    this.voice = commentVoice(() => this.f.headset);
    this.voice.subscribe(() => {
      if (this.finishing) this.refresh();
    });
  }
  /**
   * A button held while pointing: a pin where the hand points, or the lines that are drawn already, and the words said until it
   * is let go. Then the comment is made. Gives back whether the wrist should open instead, because nothing here can listen.
   */
  speak(at: T.Vector3 | null, hand: number, camera: T.Camera): boolean {
    if (!this.current() || this.finishing || this.reviews.open || this.speaking || this.voice?.state === "working") return false;
    if (this.active) this.end();
    if (this.book!.draft) {
      if (this.selected) this.show(-1);
    } else {
      if (!at) return this.say("Point at a spot first, then hold to speak."), false;
      if (!this.begin(at, hand, camera)) return false;
      this.end();
    }
    const draft = this.book!.draft, book = this.book;
    if (!draft) return false;
    this.listen();
    if (!this.voice!.source) {
      this.say("This browser can't turn speech into words. Type them.");
      return this.finish();
    }
    const it = holdToSpeak(this.voice!, {
      say: (line) => this.say(line),
      done: (words, why) => {
        this.speaking = undefined;
        if (this.book !== book || !this.current()) return;
        if (this.active) this.end();
        if (!words) this.say(why || "Nothing was heard. Hold to speak again, or press B to type.");
        else if (this.book!.draft?.id !== draft.id) this.say("The drawing is gone, so the words weren't kept.");
        else {
          // Kept beside the drawing too, if there is no room for the comment.
          this.note = words.slice(0, limits.text);
          this.noteId = draft.id;
          this.attempt(() => this.save(this.note, words.length > limits.text ? "Saved the first 500 characters. " : ""));
        }
        this.refresh();
      },
    });
    // It may have ended before it began: a question to answer first, or no microphone.
    if (this.voice!.state === "listening") this.speaking = { hand, it };
    this.refresh();
    return false;
  }
  letGo() {
    this.speaking?.it.letGo();
  }
  private show(index: number) {
    this.index = index;
    this.removal = false;
    this.redraw();
  }
  private dictate(native: boolean) {
    const draft = this.book?.draft;
    const token = this.voice?.state === "listening" ? this.speechToken : ++this.speechToken;
    const valid = () =>
      token === this.speechToken &&
      this.f.inXR &&
      this.current() &&
      this.book?.draft === draft &&
      this.phase === "message";
    const show = (text: string) => {
      if (!valid()) return;
      this.status = text;
      this.refresh();
    };
    const accept = (text: string) => {
      if (!valid()) return;
      if (text.length > limits.text) return this.say("Over 500 characters. Try a shorter message.");
      this.note = text.trim();
      show("");
    };
    if (native) {
      this.nativeClose =
        openNativeDictation(this.note, (text) => {
          if (!valid()) return;
          this.nativeClose = undefined;
          if (text === null) show("Dictation cancelled.");
          else accept(text);
        }) ?? undefined;
      show(
        this.nativeClose ? "Use the keyboard mic, then return the text." : "Browser window blocked. Try typing here.",
      );
      return;
    }
    this.voice!.toggle({ onText: (text) => accept((this.note + " " + text).trim()), say: show });
  }
  private save(text: string, before = "") {
    const { id } = this.book!.save(text);
    this.fresh = id;
    this.index = this.book!.saved.findIndex((c) => c.id === id);
    this.note = this.noteId = "";
    this.resume();
    this.say(before + (!this.f.inXR ? "Comment saved." : "Comment saved. " + (this.f.guest?.hears ? "B tells " + this.f.guest.name + "." : this.straight.offered ? this.straight.forButton() : "B sends it to an agent.")));
  }
  private attempt(fn: () => void) {
    try {
      fn();
    } catch (e) {
      this.say(
        e instanceof DOMException
          ? "This browser has no room left, so that wasn't kept. " + (this.note ? "Your words are still here. " : "") + "Delete a comment you no longer need, then try again."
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
    // What a full browser kept elsewhere is read once, a moment after the page opened.
    if (!near.loaded) return void near.ready.then(() => { if (f.panel === "comments" && !this.book) this.open(), this.refresh(); });
    near.onLost = () => this.say("This browser has no room left. Keep this page open, and send your comment or copy its words.");
    this.attempt(() => {
      const world = f.reviewWorld(), trail = this.trailPrefix === f.prefix && this.trail && !this.trail.empty ? this.trail.shelf : undefined;
      const book = new Notebook(near, f.prefix, f.root!, world, { versions: f.reviewAbout().versions.map((v) => v.root), shelf: trail });
      this.trail = world === null ? book : undefined;
      this.trailPrefix = f.prefix;
      const color = near.getItem(f.prefix + "comment-ink");
      this.ink = color && Object.hasOwn(inks, color) ? (color as Ink) : "Amber";
      this.weight = Number(near.getItem(f.prefix + "comment-weight")) === 2 ? 2 : 1;
      this.prefix = f.prefix;
      this.book = book;
      this.index = book.draft || !book.saved.length ? -1 : 0;
      this.layer ??= new InkLayer(f.group);
      this.mode = "surface";
      // Asks for nothing yet. It only finds out who could listen, so that the first hold is heard.
      if (f.inXR) this.listen();
      this.straight.look();
      void this.findOlder(book);
      if (book.unread) this.say("Some older comments here can't be read. They are left as they are.");
    });
  }
  close() {
    this.speaking?.it.cancel();
    this.speaking = undefined;
    this.resume();
    this.straight.shut();
    this.note = this.noteId = "";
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
      // Another version of the same world: somebody builds on beside you. The comments stay open.
      !!f.root &&
      this.book.world === f.reviewWorld() &&
      !f.playing &&
      f.panel === "comments"
    );
  }
  /** The drawing was saved for the first time while its comments are open: it is still the same one, and so is what is shown. */
  private named(): boolean {
    const { book, f, active, finishing } = this, shown = this.selected?.id;
    if (!book || book.world !== null || f.reviewWorld() === null || f.prefix !== this.prefix || f.panel !== "comments" || f.playing || active || finishing || !book.was(f.root)) return false;
    if (!f.ready) return true;
    this.open();
    if (!this.current()) return false;
    this.show(this.book!.saved.findIndex((c) => c.id === shown));
    this.refresh();
    return true;
  }
  update() {
    if (!this.current() && !this.named()) {
      this.f.setMode("off");
      this.refresh();
      return;
    }
    if (this.book!.root !== this.f.root) this.book!.seen(this.f.root!);
    if (!this.f.inXR && this.speaking) this.letGo();
    if (!this.f.inXR && this.finishing) this.resume();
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
    if (!this.current() || this.finishing || this.active || !this.f.ready) return false;
    if ((this.book!.draft?.marks.length ?? 0) >= limits.marks) {
      this.say("Save the drawing first.");
      return false;
    }
    this.reviews.close();
    this.straight.shut();
    this.removal = false;
    this.index = -1;
    const mode = this.mode === "tip" && hand === "mouse" ? "surface" : this.mode;
    if (mode === "plane") {
      const normal = camera
        .getWorldDirection(new T.Vector3())
        .applyQuaternion(this.f.group.getWorldQuaternion(new T.Quaternion()).invert());
      this.plane.setFromNormalAndCoplanarPoint(normal, at);
    }
    const object = mode === "tip" ? undefined : pointedAt(this.f);
    this.active = { hand, mark: { mode, pointsMm: [mm(at)] }, view: viewpoint(this.f.group, camera, this.f.inXR), ...(object ? { object } : {}) };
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
    this.attempt(() => this.book!.append(line.mark, line.view, this.ink, this.weight, line.object));
  }
  cancel() {
    this.letGo();
    if (!this.active) return;
    this.active = undefined;
    this.redraw();
  }
  undo(redo = false) {
    if (!this.current()) return;
    if (this.speaking) {
      this.speaking.it.cancel();
      this.speaking = undefined;
      return this.say("Stopped listening. The drawing is still here.");
    }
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
  actions(
    add: (r: UiAction) => void,
    login: () => void,
    requestMessages: () => boolean,
    setup: () => UiAction["label"] | undefined,
    publish: () => boolean,
  ) {
    const row = (
      id: string,
      label: UiAction["label"],
      act: (v?: string) => void,
      show = () => true,
      extra: Partial<UiAction> = {},
    ) => {
      // The list of who can get it stands alone, while it is open.
      const visible = () => (id.startsWith("who") ? this.straight.offered && this.straight.choosing : !(this.straight.choosing && this.straight.offered) && this.finishing === id.startsWith("step-")) && show();
      add({
        id: "fg-comment-" + id,
        label,
        hidden: () => !this.current() || this.reviews.open || !visible(),
        act: (v) => {
          if (this.current() && !this.reviews.open && !this.active && visible()) this.attempt(() => act(v));
        },
        ...extra,
      });
    };
    const selected = () => !!this.selected;
    const draft = () => !!this.book?.draft && !selected();
    const message = () => this.phase === "message";
    const idle = () => message() && !this.nativeClose && (this.voice?.state === "idle" || this.voice?.state === "kept");
    const direct = () => this.straight.offered;
    const hasVoice = () => !!this.voice?.source;
    row(
      "finish",
      "Finish · B",
      () => this.finish(),
      () => this.f.inXR && draft(),
      { tone: "primary" },
    );
    // The first thing anybody sees: a finished comment and its one press to an agent.
    // Not "send": that is a row of the private reviews, and of two rows with one id only the last is shown.
    const guest = () => this.f.guest;
    const sendLabel = (otherwise: () => string) => (guest()?.hears ? "Tell " + guest()!.name : direct() ? this.straight.send().label : otherwise());
    const sendDetail = () => (direct() && !guest()?.hears ? this.straight.send().detail : "");
    row(
      "to-agent",
      () => sendLabel(() => (this.sends.done(this.selected) ? "Send to an agent again" : "Send to an agent")),
      () => this.send(),
      () => selected() && !this.removal && !guest()?.wasTold(this.selected!.id) && !this.sends.busy(this.selected) && !(direct() && (this.straight.has(this.selected) || this.straight.waits(this.selected))),
      { tone: () => (this.sends.done(this.selected) || guest()?.asks ? "normal" : "primary"), careful: true, ...(straight.agentCard ? { detail: sendDetail } : {}) },
    );
    // The yes itself, where Send stood: this row's own press, never B's and never another row's.
    const lets = () => { const to = this.letsIn; return to?.can === false ? undefined : to; };
    // The words of the yes stand under whichever press is the yes: this one, Send while it lets somebody build, or the one for another.
    const building = () => !!this.straight.builder && !guest()?.hears;
    const yes = (n: number) => {
      const to = this.letsIn;
      if (to?.can === false) return guest()!.cant(this.straight.asleep)[n] ?? "";
      const name = to?.name ?? (this.letsOther || (building() && !this.straight.has(this.selected)) ? "Claude" : "");
      return name ? guest()!.yes(name)[n] ?? "" : "";
    };
    const comes = () => { const to = this.letsIn; return !to ? "" : !to.by ? `${to.name} goes on here.` : `${to.by.starts ? "A new Claude does it" : "Claude goes on here"}. It gets what you just said.`; };
    row("let-in", () => `Let ${lets()?.name ?? "it"} build here`, () => this.letIn(), () => !!lets(), { tone: "primary", careful: true, detail: comes });
    row("let-new", () => (this.letsOther?.starts ? "Let a new Claude build here" : "Let Claude build here"), () => this.letOther(), () => !!this.letsOther, { careful: true, detail: "It hasn't come." });
    for (let n = 0; n < 5; n++) row("let-in-" + (n + 1), () => yes(n), () => {}, () => selected() && !!yes(n), { kind: "line" });
    if (straight.agentCard) {
      row("other", () => this.straight.other(this.selected).label, () => this.straight.pressOther(this.selected),
        () => direct() && !guest()?.hears && selected() && !this.removal && !this.sends.busy(this.selected) && ((!this.straight.has(this.selected) && !this.straight.waits(this.selected)) || this.straight.mustLeave(this.selected)),
        { careful: true, detail: () => this.straight.other(this.selected).detail });
      row("again", "Send again", () => this.straight.again(this.selected), () => direct() && selected() && !this.removal && this.straight.unsure(this.selected), { careful: true });
      this.straight.rows((id, extra) => {
        const { label, act, hidden, ...rest } = extra;
        row(id, label, () => void act(), () => !hidden?.(), rest);
      }, () => {
        if (this.finishing) this.save(this.note || DRAWING_ONLY);
        this.leave();
      });
    }
    const became = () => guest()?.saidOf(this.selected?.id) || (direct() && this.straight.said(this.selected)) || this.sends.said(this.selected);
    row("sent", became, () => {}, () => selected() && !!became(), { kind: "line" });
    // What a plain comment doesn't do is said before anybody waits for a house.
    row("sent-only", "It can answer, but not build.", () => {}, () => !!this.letsIn, { kind: "line" });
    const stepColor = () => row(
      "step-color",
      () => "Color · " + this.book!.draft!.ink,
      () => {
        const palette = Object.keys(inks) as Ink[];
        const ink = palette[(palette.indexOf(this.book!.draft!.ink) + 1) % palette.length];
        this.book!.recolor(ink);
        this.f.penColour();
      },
      idle,
    );
    row(
      "step-title",
      () => this.note || "What should change here?",
      () => {},
      () => message() && !this.status,
      { kind: "line" },
    );
    row(
      "step-status",
      () => this.status,
      () => {},
      () => message() && !!this.status,
      { kind: "line" },
    );
    // Kept first, then sent. A spot alone needs words: an agent couldn't know what it is about.
    row(
      "step-send",
      () => sendLabel(() => "Send to an agent"),
      () => {
        this.save(this.note || DRAWING_ONLY);
        this.send();
      },
      () => idle() && (!!this.note || drawn(this.book!.draft!)),
      { tone: () => (this.note ? "primary" : "normal"), careful: true, ...(straight.agentCard ? { detail: sendDetail } : {}) },
    );
    const ready = () => idle() && (!!this.note || drawn(this.book!.draft!));
    for (let n = 0; n < 5; n++) row("step-yes-" + (n + 1), () => (building() ? guest()!.yes("Claude")[n] ?? "" : ""), () => {}, () => ready() && building() && !!guest()!.yes("Claude")[n], { kind: "line" });
    if (straight.agentCard)
      row("step-other", () => this.straight.other().label, () => this.straight.pressOther(),
        () => direct() && !guest()?.hears && idle() && (!!this.note || drawn(this.book!.draft!)), { careful: true, detail: () => this.straight.other().detail });
    row(
      "step-native",
      "Keyboard mic · BitBrowser",
      () => this.dictate(true),
      () => idle() && nativeDictationAvailable(),
      { tone: "primary" },
    );
    row(
      "step-voice",
      () =>
        this.voice?.state === "listening"
          ? "Done"
          : this.voice?.state === "asking"
            ? "Go ahead"
            : this.note
              ? "Say more"
              : "Speak",
      () => this.dictate(false),
      () => message() && hasVoice() && !this.nativeClose && this.voice?.state !== "working",
      { tone: "primary" },
    );
    row(
      "step-stop",
      "Stop listening",
      () => this.stopInput(),
      () => message() && !idle(),
    );
    row(
      "step-type",
      () => (this.note ? "Change the words" : "Type"),
      (v) => {
        if (!v?.trim() || v.length > limits.text) return this.say("Enter 1–500 characters.");
        this.note = v.trim();
        this.status = "";
      },
      idle,
      { kind: "field", holds: () => this.note ?? "" },
    );
    row(
      "step-headset",
      "For a system mic, exit VR and tap the comment field. Your keyboard provider may receive audio.",
      () => {},
      () => idle() && (!hasVoice() || !!this.status) && !nativeDictationAvailable(),
      { kind: "line" },
    );
    row(
      "step-save",
      () => (this.note ? "Save comment" : "Save without words"),
      () => this.save(this.note || DRAWING_ONLY),
      idle,
    );
    stepColor();
    row(
      "step-back",
      "Back to drawing",
      () => this.resume(),
      () => this.finishing,
    );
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
            this.selected.text
          : "Drawing · " + (this.book?.draft?.marks.length ?? 0) + " / " + limits.marks + " strokes · " + this.ink,
      () => {},
      () => true,
      { kind: "line" },
    );
    row(
      "version",
      () => versionWords(this.selected!, this.book!.root, this.f.reviewAbout().versions),
      () => {},
      () => selected() && this.selected!.root !== this.book!.root,
      { kind: "line" },
    );
    row(
      "save",
      "Your comment",
      (v) => this.save(v ?? ""),
      () => !this.f.inXR && draft(),
      { kind: "field" },
    );
    row("undo", "Undo stroke", () => this.book!.undo(), draft);
    row(
      "redo",
      "Restore stroke",
      () => this.book!.redo(),
      () => !!this.book?.canRedo && !selected(),
    );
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
      () => "Pen color · " + this.ink,
      () => {
        const all = Object.keys(inks) as Ink[];
        const color = all[(all.indexOf(this.ink) + 1) % all.length];
        near.setItem(this.prefix + "comment-ink", color);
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
        near.setItem(this.prefix + "comment-weight", String(weight));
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
      () => (selected() ? "Next comment" : "Saved comments (" + this.book!.saved.length + ")"),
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
      "Download this comment · JSON",
      () => {
        this.download(new Blob([feedback(this.selected!)], { type: "application/json" }), this.selected!.id + ".json");
      },
      () => selected() && !this.f.inXR,
    );
    row(
      "picture",
      "Download a picture · PNG",
      () => {
        this.picture = this.selected;
      },
      () => selected() && !this.f.inXR,
    );
    row(
      "delete",
      () => (this.removal ? "Yes, delete it" : "Delete from this device"),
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
    // Sync between your own devices, and the older way to an agent's inbox. They stand last.
    this.reviews.actions(add, login, requestMessages, setup, publish);
  }
}
