import { UseBadge, controllerHint, obstacle } from "./use-badge.js";
import { DeviceInputs, desktopUse, defaults as bindings, type ActionBinding } from "./input-map.js";
import * as T from "three";
import type { WorldKit } from "../../shared/world.js";
import { Circuits } from "./circuits.js";
import { button, defaults, type Sign } from "./signs.js";
import type { Blockout } from "./blockout.js";
import { catalog, visit } from "./doors.js";

import type { Mechanics } from "./mechanics.js";
import type { Workshop } from "./fx.js";
const pad = (s: Sign) => (button(s) && s.switch !== "Panel" ? (s.switch === "Left" ? -1 : 1) : 0);
const rad = Math.PI / 180;
const round = (n: number) => Math.round(n) || 0;
const degrees = (v: number) => (round(v / rad) + 360) % 360;
function paint(c: CanvasRenderingContext2D, s: Sign, i: number, on: boolean) {
  const x = (i % 4) * 256,
    y = Math.floor(i / 4) * 128;
  c.save();
  c.translate(x, y);
  c.beginPath();
  c.rect(1, 1, 254, 126);
  c.clip();
  const ink = "#" + s.color.toString(16).padStart(6, "0");
  if (s.style !== "Letters") {
    c.fillStyle = s.style === "Glass" ? "#103343" : "#231e1b";
    c.fillRect(1, 1, 254, 126);
    c.strokeStyle = ink;
    c.lineWidth = button(s) ? 3 : 1;
    c.strokeRect(6, 6, 244, 116);
  }
  c.fillStyle = ink;
  const text = Array.from(on && s.next ? s.next : s.text);
  const rows = Math.ceil(text.length / 24);
  const n = Math.ceil(text.length / rows);
  const side = pad(s);
  const font = Math.min(40, Math.floor((side ? 70 : 88) / rows));
  c.font = "bold " + font + "px " + s.font;
  if (side && rows === 1)
    c.font =
      "bold " +
      Math.min(font, Math.floor((font * 148) / Math.max(1, c.measureText(text.join("")).width))) +
      "px " +
      s.font;
  c.textAlign = "center";
  c.textBaseline = "middle";
  if (s.style === "Letters") {
    c.shadowColor = "#000";
    c.shadowBlur = 4;
  }
  for (let j = 0; j < rows; j++)
    c.fillText(
      text.slice(j * n, j * n + n).join(""),
      128 - 34 * side,
      (side ? 50 : 62) + (j - (rows - 1) / 2) * font,
      side ? 148 : 222,
    );
  if (side) {
    const x = 128 + 82 * side;
    c.beginPath();
    c.arc(x, 64, 34, 0, Math.PI * 2);
    c.strokeStyle = ink;
    c.lineWidth = 2;
    c.stroke();
    c.font = "bold 16px monospace";
    c.fillText(on ? "● " + (s.activeLabel || "ON") : "○ " + (s.idleLabel || "OFF"), 128 - 34 * side, 96, 142);
  } else if (button(s)) {
    c.fillRect(108, 110, 40, 3);
    if (on) c.fillRect(108, 104, 40, 3);
  }
  c.restore();
}
export class Displays {
  readonly signals = new Circuits();
  selected = "";
  draft = { ...defaults };
  private list: Sign[] = [];
  private targets: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>[] = [];
  private means?: ReturnType<WorldKit["controls"]["means"]>;
  private mesh?: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>;
  private props?: T.InstancedMesh;
  private solids: { x: number; y: number; z: number; cos: number; sin: number; w: number; h: number; d: number }[] = [];
  private caps?: T.InstancedMesh;
  private machines = new Map<T.Object3D, { channel: number; kind: string }>();
  private focus?: T.Object3D;
  /** Whom one can press here, each with `userData.person`: what it does, and `userData.use`. Not to be seen: nobody to press now. */
  private people: readonly T.Object3D[] = [];
  greet(people: readonly T.Object3D[]) {
    this.people = people;
    this.bind();
  }
  private prompt?: HTMLButtonElement;
  private tap?: { target: T.Object3D; pointer: number; crate?: number; action: string };
  private badge?: UseBadge;
  readonly device = new DeviceInputs();
  /** Whether somebody here is being talked with. F then says the lit reply (the kit's `addTalk`), never the thing in front. */
  talking: () => boolean = () => false;
  /** Whether the thing in hand has a flashlight: F is that then, and E uses what is in front, whichever of the two did. */
  lampInHand: () => boolean = () => false;
  private get plainKeys() { return this.lampInHand() ? "E" : this.inputs.desktop ?? bindings.desktop; }
  /** The keys that use what is in front just now, as its hint names them. Empty: none, while F is the conversation's. */
  private keysFor(action: ActionBinding | undefined): string {
    const keys = action?.desktop ?? this.plainKeys;
    return this.talking() ? keys.split(" / ").filter((k) => k !== "F").join(" / ") : keys;
  }
  get inputs() {
    return this.device.resolve(this.b.state.inputs);
  }
  get controllerPrompt() {
    return this.badge?.mesh.visible ? this.badge.mesh.userData.prompt : undefined;
  }
  private eye = new T.Vector3();
  private rayOrigin = new T.Vector3();
  private forward = new T.Vector3();
  private delta = new T.Vector3();
  private point = new T.Vector3();
  private normal = new T.Vector3();
  private signature = "";
  private playing = false;
  // Two presses can start another visit in the same world between frames.
  playSession = 0;
  /** The sign under the last aim, or "". */
  hit = "";
  private ray = new T.Raycaster();
  constructor(
    private group: T.Group,
    private kit: WorldKit,
    private b: Blockout,
    private carrying?: Mechanics,
  ) {
    this.signals.refresh = () => {
      if (!this.playing) return;
      this.render();
      this.b.wind.direct(
        this.list.some((p) => p.action === "wind" && this.signals.active(p.channel)) ? { strength: 85 } : null,
      );
    };
    this.signals.onSignal((s) => {
      if (!this.playing) return;
      this.signals.refresh?.();
      kit.note("forge-signal", s);
    });
  }
  get current() {
    return this.list.find((s) => s.id === this.selected) ?? this.draft;
  }
  aim(o: T.Vector3, d: T.Vector3, p: T.Vector3 | null) {
    this.hit = "";
    if (!this.mesh) return p;
    this.mesh.updateWorldMatrix(true, false);
    this.ray.ray.set(o, d).applyMatrix4(this.group.matrixWorld);
    const h = this.ray.intersectObject(this.mesh, false)[0];
    if (!h || h.faceIndex == null) return p;
    const at = this.group.worldToLocal(h.point);
    if (p && o.distanceTo(at) > o.distanceTo(p) + 0.02) return p;
    this.hit = this.list[Math.floor(h.faceIndex / 2)].id;
    return at;
  }
  place(at: T.Vector3) {
    if (this.hit) {
      this.selected = this.hit;
      this.kit.controls.add();
      this.kit.controls.say("Sign selected · Open Properties to change it.");
      return;
    }
    const normal = this.b.faceNormal;
    const yaw = degrees(
      Math.abs(normal.y) > 0.999 ? Math.atan2(-this.b.aimDir.x, -this.b.aimDir.z) : Math.atan2(normal.x, normal.z),
    );
    if (this.list.length >= 16) {
      this.kit.controls.say("Delete a sign first. This scene holds 16.");
      return;
    }
    const id = crypto.randomUUID().replaceAll("-", "").slice(0, 12);
    const x = round(at.x * 1000),
      z = round(at.z * 1000);
    const item: Sign = {
      ...this.draft,
      id,
      x,
      z,
      y: this.b.onSoil ? 0 : round(at.y * 1000),
      yaw,
      tilt: round(Math.asin(T.MathUtils.clamp(normal.y, -1, 1)) / rad),
      ...(this.b.onSoil ? { soil: true } : {}),
    };
    this.selected = id;
    return [...this.list, item];
  }
  play(on: boolean) {
    if (on === this.playing) return;
    this.release();
    this.playing = on;
    if (on) {
      this.playSession++;
      this.signals.trace.length = 0;
    } else this.carrying?.endPlay();
    this.signals.reset();
    if (on) this.signals.startRules(this.b.state.rules);
    this.b.wind.direct(null);
    this.render();
    this.bind();
  }

  get interactive() {
    return !!(this.targets.length || this.machines.size || this.people.length);
  }
  private workshop?: Workshop;
  private travelRevision = -1;
  equipment(fx: Workshop) {
    this.workshop = fx;
    this.machines.clear();
    for (const [i, m] of fx.fixtures) {
      const s = fx.list[i];
      if (s.kind === "Crate" ? s.pickup === 0 : !s.channel || (s.kind !== "Gate" && s.kind !== "Valve")) continue;
      // The hub, spokes and the gaps between them form a single target.
      let target = m;
      if (s.kind === "Valve") {
        target =
          m.getObjectByName("wheel-hit") ??
          new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ side: T.DoubleSide }));
        target.visible = false;
        target.name = "wheel-hit";
        if (!target.parent) m.add(target);
      }
      target.userData.impactTarget = !!s.onHit;
      this.machines.set(target, { channel: s.channel, kind: s.kind });
    }
    this.bind();
  }
  private title(t: T.Object3D): string {
    if (t.userData.person) return t.userData.person;
    const m = this.machines.get(t);
    if (m) {
      if (m.kind === "Crate")
        return (
          (this.carrying?.held === t.userData.crate ? "Drop" : "Pick up") +
          (t.userData.burning ? " burning" : "") + (t.userData.studioProp ? " prop" : " crate")
        );
      if (m.kind === "Gate") return this.signals.active(m.channel) ? "Close gate" : "Open gate";
      const panel = this.list.find((p) => p.channel === m.channel && button(p));
      return "Turn valve" + (panel ? " · " + ((this.signals.active(m.channel) && panel.next) || panel.text) : "");
    }
    const p = this.list[t.userData.index];
    return p.action === "benchmark" ? "Performance test" : (this.signals.active(p.channel) && p.next) || p.text;
  }
  // Only a reachable, locally operated panel opens the kit prompt. No circuit,
  // Director, network or replay event can start a test or opt the visitor in.
  /** `order`: the test of three drawing orders, not the nine views. */
  comparison?: (order?: boolean) => void;
  private travel(t: T.Object3D) {
    if (t.userData.person) return;
    if (this.panel(t)?.action === "benchmark") return;
    const ch = this.machines.get(t)?.channel ?? this.list[t.userData.index]?.channel;
    return this.playing && ch && this.list[t.userData.index]?.action !== "level"
      ? this.workshop?.travel.get(ch)
      : undefined;
  }
  private held?: { target: T.Object3D; key: string };
  private panel(t: T.Object3D) {
    return this.machines.has(t) || t.userData.person ? undefined : this.list[t.userData.index];
  }
  private binding(t: T.Object3D) {
    const slot = this.panel(t)?.input;
    return slot && this.inputs[slot];
  }
  release(key?: string) {
    if (!this.held || (key && key !== this.held.key)) return;
    this.held = undefined;
    this.signals.release();
  }
  // Only actual down events can start a hold. Kit "use" is a completed
  // click/select and can arrive after a walk, even after the player let go.
  private use(t: T.Object3D, key?: string) {
    if (!this.playing || this.held) return;
    if (this.carrying?.held !== undefined) {
      this.carrying.drop();
      return;
    }
    if (!this.all.includes(t)) return;
    if (t.userData.person) {
      if (this.reachable(t)) t.userData.use();
      return;
    }
    const panel = this.panel(t);
    if (panel?.hold && !key) return;
    if (!this.reachable(t)) {
      const machine = this.machines.get(t);
      this.signals.refused(machine?.channel ?? panel?.channel ?? 0, machine?.kind ?? panel!.id, "OUT OF REACH");
      this.kit.controls.say("Move closer with a clear view.");
      return;
    }
    if (panel?.input && !this.binding(t)) {
      this.signals.refused(panel.channel, panel.id, "NO BINDING");
      return;
    }
    if (panel?.action === "benchmark") {
      this.comparison?.();
      return;
    }
    if (t.userData.crate !== undefined) {
      this.carrying?.toggle(t.userData.crate);
      return;
    }
    const state = this.travel(t);
    if (
      (state === "LOCKED" || state === "NO TRACK") &&
      (this.machines.has(t) || this.list[t.userData.index]?.action !== "level")
    ) {
      const m = this.machines.get(t),
        panel = this.list[t.userData.index];
      const ch = m?.channel ?? panel?.channel;
      if (ch) this.signals.refused(ch, m?.kind ?? panel.id, state);
      this.kit.controls.say(state === "LOCKED" ? "Gate locked" : "Gate has no motion track");
      return;
    }
    const m = this.machines.get(t);
    if (m) this.signals.send(m.channel, !this.signals.active(m.channel), m.kind);
    else {
      const p = this.list[t.userData.index];
      if (p.action === "level") {
        const door = catalog.find((d) => d.slug === p.level);
        if (door) visit(this.kit, door);
        else {
          this.signals.refused(p.channel, p.id, "NO DESTINATION");
          this.kit.controls.say("Level unavailable.");
        }
      } else {
        if (p.hold && key) this.held = { target: t, key };
        this.signals.press(p);
      }
    }
  }
  /** What the switch in front of the player does in a headset, and the button it is on. */
  offer(): { word: string; on: "A" | "B" | "Y" | "Trigger" } | undefined {
    const t = this.focus;
    if (!t || !this.playing || this.itemUse) return;
    const action = this.binding(t);
    if (this.panel(t)?.input && !action) return;
    return { word: action?.name ?? this.title(t), on: action?.vr ?? this.inputs.vr ?? "Trigger" };
  }
  private reachable(t: T.Object3D) {
    const person = !!t.userData.person;
    if ((t.userData.crate !== undefined || person) && !t.visible) return false;
    t.getWorldPosition(this.point);
    this.group.worldToLocal(this.point);
    this.delta.subVectors(this.point, this.eye);
    if (this.delta.x ** 2 + this.delta.z ** 2 > (person ? 9 : 4.1) || Math.abs(this.delta.y) > 2) return false;
    if (!person && !this.machines.has(t) && this.normal.set(0, 0, 1).applyQuaternion(t.quaternion).dot(this.delta) >= 0)
      return false;
    return !this.b.obstructed(this.eye, this.point);
  }
  private itemUse = false;
  private squeezing = false;
  private gripHold = false;
  update(eye: T.Vector3, camera: T.Camera | null, ray?: T.Object3D, squeeze = false) {
    if (this.playing && this.itemUse !== !!this.kit.itemUsesPress?.()) this.bind();
    if (this.playing && this.workshop && this.travelRevision !== this.workshop.travelRevision) {
      this.travelRevision = this.workshop.travelRevision;
      this.render();
    }
    this.eye.copy(eye);
    const previous = this.focus;
    this.focus = undefined;
    if (this.playing && (camera || ray) && this.interactive) {
      if (ray) {
        this.group.worldToLocal(ray.getWorldPosition(this.rayOrigin));
        this.forward.set(0, 0, -1).transformDirection(ray.matrixWorld);
      } else camera!.getWorldDirection(this.forward);
      let score = ray ? 0.97 : 0.78;
      for (const t of this.all) {
        // What stands in front of somebody is pressed before them (`greet` puts them last).
        if (t.userData.person && this.focus && !this.focus.userData.person) break;
        if (this.carrying?.held !== undefined) {
          if (t.userData.crate === this.carrying.held) this.focus = t;
          continue;
        }
        if (!this.reachable(t)) continue;
        if (ray) this.delta.subVectors(this.point, this.rayOrigin);
        const dot = this.delta.normalize().dot(this.forward);
        if (dot > score) {
          score = dot;
          this.focus = t;
        }
      }
    } else this.carrying?.drop();
    if (this.held && (this.focus !== this.held.target || !!ray !== this.held.key.startsWith("xr:"))) this.release();
    if (
      squeeze &&
      !this.squeezing &&
      ray &&
      this.focus?.userData.crate !== undefined &&
      this.carrying?.held === undefined
    ) {
      this.use(this.focus);
      this.gripHold = true;
    }
    if (!squeeze && this.gripHold) {
      this.carrying?.drop();
      this.gripHold = false;
    }
    this.squeezing = squeeze;
    if (this.carrying?.held !== undefined) this.carrying.aim(eye, ray ? this.rayOrigin : eye, this.forward, !!ray);
    if (previous !== this.focus && this.caps) {
      for (const t of this.targets) {
        if ((t === previous || t === this.focus) && t.userData.cap !== undefined) this.tintCap(t);
      }
    }
    if (this.focus && ray) {
      const target = this.focus;
      const crate = target.userData.crate !== undefined;
      const held = crate && this.carrying?.held === target.userData.crate;
      const action = this.binding(target);
      const key = action?.vr ?? controllerHint(
        this.inputs,
        crate,
        held,
        this.gripHold,
        !!(this.itemUse && (crate || target.userData.impactTarget)),
      );
      target.getWorldPosition(this.point);
      this.group.worldToLocal(this.point);
      (this.badge ??= new UseBadge(this.group)).show(
        this.point,
        this.eye,
        (this.held ? "Release " : this.panel(target)?.hold ? "Hold " : "") + key,
        this.title(target),
        this.travel(target),
      );
    } else this.badge?.hide();
    if (previous !== this.focus || ray) this.tap = undefined;
    if (!this.focus || ray) {
      if (this.prompt && !this.prompt.hidden) this.prompt.hidden = true;
      return;
    }
    if (!this.prompt) {
      const b = (this.prompt = document.createElement("button"));
      b.type = "button";
      b.id = "forge-use";
      b.style.cssText =
        "position:fixed;z-index:9;bottom:min(36vh,clamp(192px,26vh,215px));width:max-content;left:50%;transform:translateX(-50%);padding:10px 16px;max-width:86vw;border-radius:8px;border:1px solid #ffde96;background:#151917ed;color:#fff0cf;font:600 15px system-ui;box-shadow:0 3px 16px #0005;cursor:pointer";
      b.style.touchAction = "none";
      b.onpointerdown = (e) => {
        e.stopPropagation();
        if (e.button !== 0 || !this.focus) return;
        if (!this.panel(this.focus)?.hold) {
          this.tap = { target: this.focus, pointer: e.pointerId, crate: this.carrying?.held, action: this.title(this.focus) };
          return;
        }
        b.setPointerCapture(e.pointerId);
        this.use(this.focus, "pointer:" + e.pointerId);
      };
      b.onpointercancel = () => { this.tap = undefined; };
      b.onlostpointercapture = (e) => this.release("pointer:" + e.pointerId);
      b.onclick = (e) => {
        e.stopPropagation();
        // The same button can now be offering a different action. Keyboard clicks have no down event.
        const tap = this.tap;
        this.tap = undefined;
        if (e.detail && (!tap || tap.target !== this.focus || tap.crate !== this.carrying?.held ||
          tap.action !== this.title(tap.target) || ("pointerId" in e && e.pointerId !== tap.pointer))) return;
        this.activate();
      };
      document.body.append(b);
    }
    const input = this.inputs;
    const placement = input.placement ?? bindings.placement;
    if (this.prompt.dataset.placement !== placement) {
      this.prompt.dataset.placement = placement;
      this.prompt.style.left = placement === "Center" ? "50%" : placement === "Left" ? "7%" : "auto";
      this.prompt.style.right = placement === "Right" ? "7%" : "auto";
      this.prompt.style.transform = placement === "Center" ? "translateX(-50%)" : "none";
    }
    const action = this.binding(this.focus);
    const touch = matchMedia("(pointer:coarse)").matches, keys = this.keysFor(action);
    if (!touch && !keys) {
      if (!this.prompt.hidden) this.prompt.hidden = true;
      return;
    }
    const hint = (this.held ? "Release " : this.panel(this.focus)?.hold ? "Hold " : "") +
      (touch
        ? (action?.name ?? input.touch ?? bindings.touch) : keys);
    const state = this.travel(this.focus);
    const why = obstacle(state);
    const text = hint + "   ·   " + this.title(this.focus) + (state ? " · " + (why ?? state) : "");
    if (this.prompt.textContent !== text) this.prompt.textContent = text;
    if (this.prompt.hidden) this.prompt.hidden = false;
  }
  activate(key?: string) {
    const target = this.focus;
    if (!target || !this.playing) return false;
    const action = this.binding(target);
    if (key) {
      if (key.startsWith("xr:")) {
        const name = key.slice(3);
        if (name === "Trigger") {
          // Taps come through the kit. Do not steal the held item's trigger.
          if (action || this.itemUse || !this.panel(target)?.hold) return false;
        } else if (name !== (action?.vr ?? this.inputs.vr)) return false;
      } else if (key === "KeyF" && this.talking()) return false;
      // A key this world gives to an action of its own stays that action's, before the thing it is for.
      else if (action ? key !== "Key" + action.desktop : !desktopUse({ desktop: this.plainKeys }, key)) return false;
    }
    this.use(target, key);
    return true;
  }
  // Handle a direct press on a physical button independently of the HUD.
  // Ordinary taps retain the kit's hit ordering and approach behaviour.
  pointerHold(ray: T.Raycaster, id: number) {
    if (!this.playing || !this.focus || !this.panel(this.focus)?.hold || this.held) return false;
    if (!ray.intersectObject(this.focus, false).length) return false;
    this.use(this.focus, "pointer:" + id);
    return !!this.held;
  }
  /**
   * A click while the view holds the mouse. The kit gives such a click to panels and to what is in hand, never to a
   * thing in the world, so the switch under the dot is used here, as E uses it. With something in hand that a click
   * uses, the click stays that thing's.
   */
  clicked(ray: T.Raycaster) {
    if (!this.playing || !this.focus || this.held || this.kit.itemUsesPress?.()) return;
    const carried = this.carrying?.held !== undefined && this.focus.userData.crate === this.carrying.held;
    if (carried || ray.intersectObject(this.focus, false).length) return this.focus;
  }
  click(target?: T.Object3D) {
    if (target && this.playing && this.all.includes(target)) this.use(target);
  }
  private all: T.Object3D[] = [];
  private bind() {
    this.release();
    this.tap = undefined;
    this.means?.done();
    this.means = undefined;
    this.focus = undefined;
    this.badge?.hide();
    if (this.prompt) this.prompt.hidden = true;
    this.itemUse = !!this.kit.itemUsesPress?.();
    this.all = [...this.targets, ...this.machines.keys(), ...this.people];
    if (!this.playing || !this.all.length) return;
    // A 'use' ray takes precedence over firing and can even walk toward
    // an out-of-reach crate. Keep keyboard, touch prompt and grip separate.
    const clickable = this.itemUse
      ? this.all.filter((t) => t.userData.crate === undefined && !t.userData.impactTarget)
      : this.all;
    if (!clickable.length) return;
    const means = (this.means = this.kit.controls.means(
      clickable.map((t) => ({
        meaning: "use",
        says:
          t.userData.person ? "Talk to somebody"
          : t.userData.crate !== undefined
            ? (t.userData.studioProp ? "Pick up or drop prop" : "Pick up or drop crate")
            : this.machines.has(t)
              ? this.machines.get(t)?.kind === "Valve"
                ? "Turn valve"
                : "Use gate"
              : "Press button",
        things: [t],
      })),
    ));
    means.on("use", (on, which) => {
      if (on && which && this.all.includes(which as T.Object3D)) this.use(which as T.Object3D);
    });
  }
  apply(list: Sign[] = [], reset = false) {
    if (reset) {
      this.signals.trace.length = 0;
      this.selected = "";
      this.draft = { ...defaults };
      this.signals.reset();
      if (this.playing) this.signals.startRules(this.b.state.rules);
      this.b.wind.direct(null);
    }
    if (!list.length && !this.list.length) return;
    const signature = JSON.stringify([list, list.map((s) => (s.soil ? this.b.soil?.(s.x, s.z) : null))]);
    if (this.signature === signature) {
      if (reset) this.render();
      return;
    }
    this.signature = signature;
    this.list = list;
    this.signals.configure(list);
    if (!list.some((p) => p.id === this.selected)) this.selected = "";
    for (const t of this.targets) {
      t.removeFromParent();
      t.geometry.dispose();
      t.material.dispose();
    }
    this.targets = [];
    if (this.caps) {
      this.caps.removeFromParent();
      this.caps.geometry.dispose();
      (this.caps.material as T.Material).dispose();
      this.caps.dispose();
      this.caps = undefined;
    }
    this.mesh?.removeFromParent();
    this.mesh?.geometry.dispose();
    this.mesh?.material.map?.dispose();
    this.mesh?.material.dispose();
    this.mesh = undefined;
    this.lastPaint.clear();
    this.redrawn.clear();
    if (list.length) {
      // One draw for all panels. Both pages are baked once, switching only changes UVs.
      const canvas = document.createElement("canvas");
      canvas.width = 1024;
      canvas.height = 128 * Math.ceil(list.length / 2);
      const c = canvas.getContext("2d")!,
        g = new T.BufferGeometry(),
        indices: number[] = [],
        xyz: number[] = [];
      for (const [i, p] of list.entries()) {
        paint(c, p, 2 * i, false);
        paint(c, p, 2 * i + 1, true);
        const q = new T.Quaternion().setFromEuler(new T.Euler(-p.tilt * rad, p.yaw * rad, 0, "YXZ"));
        const ground = p.soil ? this.b.soil?.(p.x, p.z) : 0;
        const center = new T.Vector3(p.x / 1000, Number.isFinite(ground) ? (ground! + p.y) / 1000 : -100, p.z / 1000);
        const w = p.width / 1000;
        for (const x of [-1, 1])
          for (const y of [-1, 1]) {
            const a = new T.Vector3((x * w) / 2, (y * w) / 4, 0.016).applyQuaternion(q).add(center);
            xyz.push(a.x, a.y, a.z);
          }
        const k = i * 4;
        indices.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
        if (button(p) && Number.isFinite(ground)) {
          const t = new T.Mesh(new T.PlaneGeometry(w, w / 2), new T.MeshBasicMaterial());
          t.visible = false;
          t.userData.index = i;
          t.quaternion.copy(q);
          t.position.copy(center);
          t.translateZ(0.017);
          this.group.add(t);
          if (pad(p) && !this.caps) {
            this.caps = new T.InstancedMesh(
              new T.CylinderGeometry(1, 1, 1, 20).rotateX(Math.PI / 2),
              new T.MeshBasicMaterial({ toneMapped: false }),
              16,
            );
            this.caps.name = "Forge push buttons";
            this.group.add(this.caps);
          }
          this.targets.push(t);
        }
      }
      g.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
      g.setAttribute("uv", new T.BufferAttribute(new Float32Array(list.length * 8), 2));
      g.setIndex(indices);
      const map = new T.CanvasTexture(canvas);
      map.colorSpace = T.SRGBColorSpace;
      this.mesh = new T.Mesh(g, new T.MeshBasicMaterial({ map, alphaTest: 0.4, toneMapped: false }));
      this.mesh.name = "Forge panels";
      this.group.add(this.mesh);
    }
    this.render();
    this.bind();
  }
  private lastPaint = new Map<number, string>();
  /** Panels drawn anew since the last picture. */
  private readonly redrawn = new Set<number>();
  private strip?: T.CanvasTexture;
  /**
   * Once a picture, last of all: the panels drawn anew go to the chip, and only they. They share one sheet, and a door would otherwise
   * send all of it, megabytes, as it begins to move and again as it stops.
   */
  send(renderer?: Partial<Pick<T.WebGLRenderer, "copyTextureToTexture">> | null) {
    if (!this.redrawn.size) return;
    const map = this.mesh?.material.map;
    if (map && renderer?.copyTextureToTexture) {
      const sheet = map.image as HTMLCanvasElement, strip = (this.strip ??= new T.CanvasTexture(document.createElement("canvas")));
      const own = strip.image as HTMLCanvasElement, wide = 512, tall = 128, at = new T.Vector2();
      own.width = wide; own.height = tall;
      const c = own.getContext("2d")!;
      for (const i of this.redrawn) {
        const x = (i % 2) * wide, y = Math.floor(i / 2) * tall;
        c.clearRect(0, 0, wide, tall);
        c.drawImage(sheet, x, y, wide, tall, 0, 0, wide, tall);
        renderer.copyTextureToTexture(strip, map, null, at.set(x, sheet.height - y - tall));
      }
    } else if (map) map.needsUpdate = true;
    this.redrawn.clear();
  }
  private tintCap(t: T.Object3D) {
    const caps = this.caps!,
      p = this.list[t.userData.index];
    const active = this.playing && p.action !== "benchmark" && this.signals.active(p.channel);
    const state = this.travel(t);
    const color = new T.Color(
      state === "LOCKED" || state === "BLOCKED" || state === "JAMMED" || state === "NO TRACK"
        ? 0xf05146
        : state
          ? 0xffce4d
          : active
            ? 0x62f8c5
            : 0xff9236,
    );
    if (t === this.focus) color.lerp(new T.Color(0xffffff), 0.38);
    caps.setColorAt(t.userData.cap, color);
    caps.instanceColor!.needsUpdate = true;
  }
  private render() {
    this.solids = [];
    if (this.props) this.props.visible = false;
    if (!this.mesh) return;
    if (this.caps) {
      const caps = this.caps;
      caps.count = 0;
      for (const t of this.targets) {
        const p = this.list[t.userData.index],
          side = pad(p);
        if (!side) continue;
        const w = p.width / 1000,
          on = this.playing && p.action !== "benchmark" && this.signals.active(p.channel);
        const cap = new T.Object3D();
        cap.position.copy(t.position);
        cap.quaternion.copy(t.quaternion);
        cap.translateX((w * side * 82) / 252);
        cap.translateZ(w * (on ? 0.011 : 0.026));
        cap.scale.set(w * 0.102, w * 0.102, w * (on ? 0.02 : 0.05));
        cap.updateMatrix();
        caps.setMatrixAt(caps.count, cap.matrix);
        t.userData.cap = caps.count++;
        this.tintCap(t);
      }
      caps.instanceMatrix.needsUpdate = true;
      if (caps.instanceColor) caps.instanceColor.needsUpdate = true;
      caps.computeBoundingSphere();
    }
    // Redraw only on phase changes, never every frame of an animation.
    const sheet = this.mesh.material.map!;
    for (const [i, p] of this.list.entries()) {
      if (!pad(p)) continue;
      const status = (this.playing && p.action !== "level" && p.action !== "benchmark" && this.workshop?.travel.get(p.channel)) || "";
      if (status === (this.lastPaint.get(i) ?? "")) continue;
      const c = (sheet.image as HTMLCanvasElement).getContext("2d")!;
      const panel = status ? { ...p, idleLabel: status, activeLabel: status } : p;
      c.clearRect((i % 2) * 512, Math.floor(i / 2) * 128, 512, 128);
      paint(c, panel, 2 * i, false);
      paint(c, panel, 2 * i + 1, true);
      this.lastPaint.set(i, status);
      this.redrawn.add(i);
    }
    const uv = this.mesh.geometry.getAttribute("uv"),
      height = 128 * Math.ceil(this.list.length / 2);
    for (const [i, p] of this.list.entries()) {
      const on = this.playing && p.action !== "benchmark" && this.signals.active(p.channel),
        tile = i * 2 + Number(on);
      let k = i * 4;
      for (const x of [2, 254])
        for (const y of [126, 2])
          uv.setXY(k++, ((tile % 4) * 256 + x) / 1024, 1 - (128 * Math.floor(tile / 4) + y) / height);
      if (!((p.action === "gate" && !on) || (p.action === "spawn" && on) || (p.action === "remove" && !on))) continue;
      const floor = p.soil ? this.b.soil?.(p.x, p.z) : 0;
      if (!Number.isFinite(floor)) continue;
      if (!this.props) {
        this.props = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshLambertMaterial(), 16);
        this.props.name = "Forge gates and props";
        this.group.add(this.props);
      }
      const w = p.width / 1000,
        h = p.action === "gate" ? 2.4 : Math.min(2, w),
        d = p.action === "gate" ? 0.12 : h;
      const cos = Math.cos(p.yaw * rad),
        sin = Math.sin(p.yaw * rad);
      const x = p.x / 1000 - (sin * d) / 2,
        y = (p.y + floor!) / 1000,
        z = p.z / 1000 - (cos * d) / 2;
      const matrix = new T.Matrix4()
        .makeRotationY(p.yaw * rad)
        .scale(new T.Vector3(w, h, d))
        .setPosition(x, y + h / 2, z);
      this.props.setMatrixAt(this.solids.length, matrix);
      this.props.setColorAt(this.solids.length, new T.Color(p.color));
      this.solids.push({ x, y, z, w, h, d, cos, sin });
    }
    uv.needsUpdate = true;
    if (this.props) {
      this.props.count = this.solids.length;
      this.props.visible = !!this.props.count;
      this.props.instanceMatrix.needsUpdate = true;
      if (this.props.instanceColor) this.props.instanceColor.needsUpdate = true;
      this.props.computeBoundingSphere();
    }
  }
  clear(x: number, y: number, z: number, height: number) {
    for (const s of this.solids) {
      if (y >= s.y + s.h || y + height <= s.y) continue;
      const dx = x - s.x,
        dz = z - s.z;
      if (Math.abs(dx * s.cos - dz * s.sin) < s.w / 2 + 0.24 && Math.abs(dx * s.sin + dz * s.cos) < s.d / 2 + 0.24)
        return false;
    }
    return true;
  }
}
