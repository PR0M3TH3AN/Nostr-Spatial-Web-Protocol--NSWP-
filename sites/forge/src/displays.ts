import * as T from "three";
import type { WorldKit } from "../../shared/world.js";
import { Circuits } from "./circuits.js";
import { button, defaults, type Sign } from "./signs.js";
import type { Blockout } from "./blockout.js";
import { catalog, visit } from "./doors.js";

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
  const font = Math.min(42, Math.floor(88 / rows));
  c.font = "bold " + font + "px " + s.font;
  c.textAlign = "center";
  c.textBaseline = "middle";
  if (s.style === "Letters") {
    c.shadowColor = "#000";
    c.shadowBlur = 4;
  }
  for (let j = 0; j < rows; j++)
    c.fillText(text.slice(j * n, j * n + n).join(""), 128, 62 + (j - (rows - 1) / 2) * font, 222);
  if (button(s)) {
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
  private signature = "";
  private playing = false;
  private hit = "";
  private ray = new T.Raycaster();
  constructor(
    private group: T.Group,
    private kit: WorldKit,
    private b: Blockout,
  ) {
    this.signals.onSignal((s) => {
      if (!this.playing) return;
      this.render();
      this.b.wind.direct(
        this.list.some((p) => p.action === "wind" && this.signals.active(p.channel)) ? { strength: 85 } : null,
      );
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
      this.kit.controls.say("Sign selected · Open Editor to change it.");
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
    this.playing = on;
    this.signals.reset();
    this.b.wind.direct(null);
    this.render();
    this.bind();
  }
  private bind() {
    this.means?.done();
    this.means = undefined;
    if (!this.playing || !this.targets.length) return;
    const means = (this.means = this.kit.controls.means([{ meaning: "use", says: "Press button", things: this.targets }]));
    means.on("use", (on, which) => {
      if (!on || !this.playing) return;
      const t = this.targets.find((t) => t === which);
      if (!t) return;
      const p = this.list[t.userData.index];
      if (p.action === "level") {
        const door = catalog.find((d) => d.slug === p.level);
        if (door) visit(this.kit, door);
        else this.kit.controls.say("Level unavailable.");
      } else this.signals.press(p);
    });
  }
  apply(list: Sign[] = [], reset = false) {
    if (reset) {
      this.selected = "";
      this.draft = { ...defaults };
      this.signals.reset();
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
    this.mesh?.removeFromParent();
    this.mesh?.geometry.dispose();
    this.mesh?.material.map?.dispose();
    this.mesh?.material.dispose();
    this.mesh = undefined;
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
  private render() {
    this.solids = [];
    if (this.props) this.props.visible = false;
    if (!this.mesh) return;
    const uv = this.mesh.geometry.getAttribute("uv"),
      height = 128 * Math.ceil(this.list.length / 2);
    for (const [i, p] of this.list.entries()) {
      const on = this.playing && this.signals.active(p.channel),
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
