import * as T from "three";
import { decodeNaddr, encodeNaddr } from "@nswp/core";
import { createPortalWindow, type DoorSurface } from "nswp-sdk/three";
import type { WorldKit } from "../../shared/world.js";
import { catalog, visit } from "./doors.js";
import { bounds, isPanel, isExit, type Zone } from "./zones.js";
import type { Circuits } from "./circuits.js";
import { Score } from "./score.js";

const colors = {
  boundary: 0xff8654,
  trigger: 0xffde66,
  travel: 0x4ee9ec,
  sound: 0xd99fff,
  door: 0xcd9263,
  bitportal: 0x5be8b9,
  portal: 0x74faff,
};
const rad = Math.PI / 180;
function position(m: T.Object3D, p: Zone) {
  m.position.set(p.x / 1000, (p.y + p.h / 2) / 1000, p.z / 1000);
  m.rotation.y = p.yaw * rad;
  m.scale.set(p.w / 1000, p.h / 1000, p.d / 1000);
}
type Region = { p: Zone; inside: ReturnType<typeof bounds>; spawnOverlap: boolean };
export class Volumes {
  readonly overlays = new T.Group();
  private box = new T.BoxGeometry();
  private selection = new T.LineSegments(
    new T.EdgesGeometry(this.box),
    new T.LineBasicMaterial({ color: 0xffefb1, depthTest: false, transparent: true }),
  );
  private preview = new T.Mesh(this.box, new T.MeshBasicMaterial({ transparent: true, opacity: 0.46, depthWrite: false }));
  private editingZones=false;
  showSounds(editing:boolean){
    this.editingZones=editing;
    if(this.marks)this.marks.count=this.regions.filter(r=>editing||r.p.kind!=="sound").length;
  }
  private marks?: T.InstancedMesh<T.BoxGeometry, T.MeshBasicMaterial>;
  private regions: Region[] = [];
  private trim?: T.InstancedMesh<T.BoxGeometry, T.MeshStandardMaterial>;
  private occupied = 0;
  private faces: DoorSurface[] = [];
  panels() {
    return this.playing ? this.faces : undefined;
  }
  private doors = new Map<T.Mesh, Zone>();
  private means?: ReturnType<WorldKit["controls"]["means"]>;
  private playing = false;
  private armed = false;
  private signature = "";
  readonly score: Score;
  constructor(
    private group: T.Group,
    private kit: WorldKit,
    private signals: Circuits,
  ) {
    this.overlays.name = "Forge editing volumes";
    group.add(this.overlays);
    this.preview.visible = false;
    this.selection.visible = false;
    this.selection.renderOrder = 10;
    this.overlays.add(this.preview, this.selection);
    this.score = new Score(kit);
    signals.onSignal((s) => {
      if (!this.playing) return;
      if (!s.on) this.score.stop(s.channel);
      // An addressed door wins over other destinations sharing its signal.
      const direct = this.regions.find((r) => r.p.id === s.source)?.p;
      let exit =
        s.on && direct && isExit(direct.kind)
          ? direct
          : undefined;
      for (const { p } of this.regions) {
        if (p.channel !== s.channel || !s.on) continue;
        if (p.kind === "sound") this.score.play(p.cue!, s.channel);
        if (p.kind === "travel" && direct?.kind !== "sound") exit ??= p;
      }
      if (exit && !(s.source === "timeline" && this.sharedMachines())) this.cross(exit);
    });
  }
  sharedMachines: () => boolean = () => false;
  private cross(p: Zone) {
    const door = catalog.find((v) => v.slug === p.level);
    if (door) visit(this.kit, door);
    else if (p.level?.startsWith("naddr1")) {
      // Drop untrusted relay hints. Only the Airlock resolves, checks and asks.
      const { kind, pubkey, identifier } = decodeNaddr(p.level);
      this.kit.visitWorld?.(undefined, "World door", encodeNaddr({ kind, pubkey, identifier }));
    } else {
      this.signals.refused(p.channel, p.id, "NO DESTINATION");
      this.kit.controls.say("This destination is unavailable.");
    }
  }
  select(id: string) {
    const p = id ? this.regions.find((r) => r.p.id === id)?.p : undefined;
    this.selection.visible = !!p;
    if (p) position(this.selection, p);
  }
  previewZone(p?: Zone) {
    this.preview.visible = !!p;
    if (p) {
      position(this.preview, p);
      this.preview.material.color.setHex(colors[p.kind]);
    }
  }
  apply(list: Zone[] = []) {
    const sig = JSON.stringify(list);
    if (sig === this.signature) return;
    this.signature = sig;
    this.armed = false;
    this.score.stop();
    this.regions = list.map((p) => ({ p, inside: bounds(p), spawnOverlap: false }));
    for (const m of this.doors.keys()) {
      m.removeFromParent();
      if (m.geometry !== this.box) m.geometry.dispose();
      (m.material as T.Material).dispose();
    }
    this.doors.clear();
    this.faces.length = 0;
    if (this.trim) {
      this.trim.removeFromParent();
      this.trim.material.dispose();
      this.trim.dispose();
      this.trim = undefined;
    }
    if (list.length && !this.marks) {
      this.marks = new T.InstancedMesh(
        this.box,
        new T.MeshBasicMaterial({ transparent: true, opacity: 0.28, depthWrite: false }),
        32,
      );
      this.overlays.add(this.marks);
    }
    const temp = new T.Object3D();
    let regular=0,sound=list.filter(p=>p.kind!=="sound").length;
    list.forEach(p => {
      const i=p.kind==="sound"?sound++:regular++;
      if (isPanel(p.kind)) {
        const m =
          p.kind !== "door"
            ? createPortalWindow(new T.PlaneGeometry(1, 1), null, p.kind==="bitportal" ? { field: 0x0b5247 } : { field: 0x155b7c })
            : new T.Mesh(this.box, new T.MeshStandardMaterial({ color: 0x97623c, roughness: 0.78 }));
        position(m, p);
        m.name = p.kind === "door" ? "Level door" : p.kind==="bitportal" ? "BitPortal door" : "BitPortal water door";
        this.group.add(m);
        this.doors.set(m, p);
        // Cancel the box scale so the shared probe and shader work in metres.
        const frame = new T.Object3D();
        frame.position.y = -0.5;
        frame.scale.set(1 / m.scale.x, 1 / m.scale.y, 1 / m.scale.z);
        m.add(frame);
        this.faces.push({
          key: m.uuid, revision: 0, frame, pane: m, sides: "both", eligible: true,
          profile: { width: m.scale.x * 0.89, height: m.scale.y * 0.95, shape: "rect", spring: 0 },
          useOnly: { faceOffset: p.kind === "door" ? m.scale.z * 0.59 : 0 },
        });
      }
      position(temp, p);
      temp.updateMatrix();
      this.marks!.setMatrixAt(i, temp.matrix);
      this.marks!.setColorAt(i, new T.Color(colors[p.kind]));
    });
    if (this.doors.size) this.frameDoors();
    if (this.marks) {
      this.marks.count = list.length;
      this.marks.visible = !!list.length;
      this.marks.instanceMatrix.needsUpdate = true;
      if (this.marks.instanceColor) this.marks.instanceColor.needsUpdate = true;
      this.marks.computeBoundingSphere();
      this.showSounds(this.editingZones);
    }
    this.bind();
  }
  // One batch for jambs, lintels, raised panels and handles on both faces.
  private frameDoors() {
    const trim = (this.trim = new T.InstancedMesh(
      this.box,
      new T.MeshStandardMaterial({ roughness: 0.65 }),
      this.doors.size * 11,
    ));
    const piece = new T.Object3D(),
      matrix = new T.Matrix4(),
      color = new T.Color();
    let count = 0;
    for (const [m, p] of this.doors) {
      m.updateMatrix();
      const water = p.kind === "portal",
        frame = p.kind==="bitportal" ? 0x12272e : water ? 0x204255 : 0x523629;
      function bar(x: number, y: number, z: number, w: number, h: number, d: number, tint: number) {
        piece.position.set(x, y, z);
        piece.scale.set(w, h, d);
        piece.updateMatrix();
        trim.setMatrixAt(count, matrix.multiplyMatrices(m.matrix, piece.matrix));
        trim.setColorAt(count++, color.setHex(tint));
      }
      bar(0, 0.48, 0, 1.08, 0.06, 1.5, frame);
      for (const sign of [-1, 1]) {
        bar(0.49 * sign, 0, 0, 0.09, 1, 1.5, frame);
        if (water) continue;
        if (p.kind==="bitportal") {
          bar(0.46*sign, 0, 0, 0.018, 0.9, 1.55, 0x58eac4);
          bar(0, sign*0.455, 0, 0.94, 0.018, 1.55, 0x58eac4);
          bar(0, -0.48, sign*0.5, 1.08, 0.04, 0.72, frame);
          continue;
        }
        bar(0, 0.215, sign * 0.54, 0.7, 0.34, 0.1, 0x70402b);
        bar(0, -0.255, sign * 0.54, 0.7, 0.32, 0.1, 0x70402b);
        bar(0.36, -0.035, sign * 0.57, 0.065, 0.12, 0.16, frame);
        bar(0.326, -0.035, sign * 0.73, 0.126, 0.026, 0.22, 0xd0a258);
      }
    }
    trim.name = "Door frames";
    trim.count = count;
    this.group.add(trim);
  }
  private bind() {
    this.means?.done();
    this.means = undefined;
    if (!this.playing || !this.doors.size) return;
    const m = (this.means = this.kit.controls.means(
      [...this.doors].map(([thing, p]) => ({
        meaning: "use",
        things: [thing],
        says: "Travel · " + (catalog.find((d) => d.slug === p.level)?.name ?? "World door"),
      })),
    ));
    m.on("use", (on, thing) => {
      const p = this.doors.get(thing as T.Mesh);
      if (p && on && this.playing) this.signals.volume(p, "use");
    });
  }
  play(on: boolean) {
    if (on === this.playing) return;
    this.overlays.visible = !on;
    this.armed = false;
    this.playing = on;
    this.score.stop();
    this.bind();
  }
  clear(x: number, y: number, z: number, h: number) {
    for (const r of this.regions) {
      if ((r.p.kind === "boundary" || isPanel(r.p.kind)) && r.inside(x, y, z, h, 0.25))
        return false;
    }
    return true;
  }
  step(x: number, y: number, z: number) {
    if (!this.playing || !this.regions.length) return;
    // Combine overlapping regions before emitting any edges, independent of list order.
    let insideMask = 0;
    for (const r of this.regions) {
      const p = r.p;
      if (p.kind !== "trigger" && p.kind !== "sound" && p.kind !== "travel") continue;
      const inside = r.inside(x, y, z, 1.5);
      if (!this.armed) r.spawnOverlap = inside; // Ignore spawn overlaps until the first exit.
      if (!inside) r.spawnOverlap = false;
      if (inside && !r.spawnOverlap) insideMask |= 1 << p.channel;
    }
    let changed = insideMask ^ this.occupied;
    this.occupied = insideMask;
    if (this.armed && changed) {
      for (const r of this.regions) {
        const p = r.p,
          bit = 1 << p.channel;
        if (!(changed & bit) || (p.kind !== "trigger" && p.kind !== "sound" && p.kind !== "travel")) continue;
        if (insideMask & bit) {
          if (r.spawnOverlap || !r.inside(x, y, z, 1.5)) continue;
          this.signals.volume(p, "enter");
        } else this.signals.volume(p, "leave");
        changed &= ~bit;
        if (!changed) break;
      }
    }
    this.armed = true;
  }
}
