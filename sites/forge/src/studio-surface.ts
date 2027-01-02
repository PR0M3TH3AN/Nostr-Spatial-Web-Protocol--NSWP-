import * as T from "three";
import type { UiAction } from "nswp-sdk/ui";
import type { Forge } from "./forge.js";
import { transmissionControls } from "./studio-transmission-controls.js";
import { layerTools } from "./layer-tools.js";
import { slots } from "./environment.js";
import { Particles } from "./particles.js";
import { bursts, type Burst, type Effects } from "./fx-data.js";
import { enamel, type Parts } from "./studio-mesh.js";
import type { Draft, Model } from "./studio-model.js";
import { assetId } from "./studio-assets.js";
import type { Studio } from "./voxel/studio.js";

// One pool only while a model with attached effects is open. Exclude from
// Parts.compact, never play sounds, simulate damage or touch live paint.
export class StudioSurface {
  private particles?: Particles;
  private sources: { point: T.Vector3; key: Burst }[] = [];
  private last = 0;
  private seed = 0;
  private age = 0;
  private model?: Model;
  attach(parts: Parts, world: Studio, model: Model) {
    if (this.model === model) return;
    this.model = model;
    this.sources = [];
    this.particles?.reset();
    const attached = world.effects?.filter((s) => s.studioFace) ?? [];
    const hash = attached.length ? assetId(model) : "";
    const copy = world.models?.find((v) => v.hash === hash)?.poses[0];
    model.parts.forEach((p, i) => {
      const mesh = parts.meshes[i];
      if (p.stamp) {
        const [key, x, y, z] = p.stamp;
        this.sources.push({ point: new T.Vector3(x, y, z).multiplyScalar(0.001).applyMatrix4(mesh.matrix), key });
      } else if (copy)
        for (const s of attached) {
          const ref = s.studioFace!;
          if (ref.hash !== hash || ref.copy !== 0 || ref.part !== p.id) continue;
          const point = new T.Vector3(s.x, s.y, s.z)
            .multiplyScalar(0.1 / copy.scale)
            .applyQuaternion(mesh.quaternion)
            .add(mesh.position);
          this.sources.push({ point, key: s.burst });
        }
    });
    if (this.sources.length && !this.particles) {
      this.particles = new Particles();
      this.particles.mesh.name = "forge-studio-particles";
      parts.group.add(this.particles.mesh);
    }
  }
  tick(effects?: Effects) {
    const pool = this.particles;
    if (!pool || !this.sources.length) return;
    const now = performance.now(),
      dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if ((this.age += dt) > 0.055) {
      this.age = 0;
      for (const { point, key } of this.sources)
        pool.emit(effects ?? {}, key, point, undefined, 1, this.seed++, point, 0.4);
    }
    pool.tick(dt, 0, 0);
  }
  dispose() {
    const mesh = this.particles?.mesh;
    if (!mesh) return;
    mesh.removeFromParent();
    mesh.geometry.dispose();
    (mesh.material as T.Material).dispose();
  }
  static actions(add: (a: UiAction) => void, d: Draft, f: Forge, refresh: () => void) {
    const row = (a: UiAction) => add({ ...a, id: "fg-studio-surface-" + a.id });
    const finish = () => d.model.glaze ?? enamel;
    const commit = (edit: () => void) => {
      try {
        edit();
        refresh();
      } catch (e) {
        f.warning((e as Error).message);
      }
    };
    let showing = false;
    const layers = layerTools(
      (a) => row({ ...a, id: a.id.replace(/^fg-mat-/, "") }),
      () => !showing,
      () => f.inXR,
      () => finish().color ?? 0x808080,
      () => finish().layers ?? [],
      async (list) =>
        commit(() => {
          d.change((m) => {
            m.glaze = { ...finish() };
            if (list.length) m.glaze.layers = list;
            else delete m.glaze.layers;
          });
        }),
      (msg) => f.warning(msg),
      () => {},
    );
    row({
      id: "settings",
      label: () => (showing ? "Close enamel editor" : "Edit shared enamel"),
      act: () => {
        showing = !showing;
        layers.close();
      },
    });
    const hide = () => !showing || layers.visible();
    row({
      id: "coat",
      label: () => "Coat " + (d.members.length > 1 ? d.members.length + " parts" : "part #" + d.part.id) + " in enamel",
      hidden: () => hide() || d.finish === "Enamel",
      act: () => commit(() => d.coat("Enamel")),
    });
    row({
      id: "reset",
      label: "Restore default enamel",
      hidden: () => hide() || !d.model.glaze,
      act: () =>
        commit(() =>
          d.change((m) => {
            delete m.glaze;
          }),
        ),
    });
    transmissionControls(row, d, hide, refresh);
    for (const [i, key] of ["Red", "Green", "Blue"].entries()) {
      const shift = (2 - i) * 8;
      const channel = () => ((finish().color ?? 0x808080) >> shift) & 255;
      row({
        id: "base-" + i,
        label: "Base " + key,
        kind: "slider",
        hidden: hide,
        slider: { value: channel, max: () => 255, text: () => String(channel()) },
        act: (v) =>
          commit(() =>
            d.change((m) => {
              const n = Number(v);
              if (!Number.isInteger(n) || n < 0 || n > 255) return;
              m.glaze = { ...finish(), color: ((finish().color ?? 0x808080) & ~(255 << shift)) | (n << shift) };
            }),
          ),
      });
    }
    for (const [k, name] of [
      ["rough", "Roughness"],
      ["reflect", "Metalness"],
      ["bump", "Bump"],
    ] as const) {
      const value = () => finish()[k] ?? (k === "rough" ? 38 : 0);
      row({
        id: k,
        kind: "slider",
        label: name,
        hidden: hide,
        slider: { value, max: () => 100, text: () => value() + "%" },
        act: (v) =>
          commit(() =>
            d.change((m) => {
              m.glaze = { ...finish(), [k]: Number(v) };
            }),
          ),
      });
    }
    for (const slot of slots) {
      const source = () => f.blockout.state.paint?.finishes?.[slot];
      row({
        id: "copy-" + slot,
        label: "Copy " + slot + " layers",
        hidden: () => hide() || !source()?.layers?.length || source()?.pattern === "image",
        act: () =>
          commit(() =>
            d.change((m) => {
              m.glaze = structuredClone(source()!);
            }),
          ),
      });
    }
    row({
      id: "paint",
      label: () => (f.bench?.stamp ? "Stop adding " + f.bench.stamp.toLowerCase() : "Add fire or sparks"),
      act: () => {
        if (f.bench) {
          if (f.bench.edit.editing) return f.warning("Switch to Object mode before adding fire or sparks.");
          f.bench.stamp = f.bench.stamp ? undefined : "Fire";
          refresh();
        }
      },
    });
    row({
      id: "help",
      kind: "line",
      label: "Choose one, then press a top or a side of a part. One per part, up to eight per model.",
      hidden: () => !f.bench?.stamp,
      act() {},
    });
    for (const key of bursts)
      row({
        id: "paint-" + key,
        label: key,
        on: () => f.bench?.stamp === key,
        hidden: () => !f.bench?.stamp,
        act: () => {
          if (f.bench) {
            f.bench.stamp = key;
            refresh();
          }
        },
      });
    row({
      id: "erase",
      label: () => "Remove " + d.part.stamp?.[0] + " from #" + d.part.id,
      hidden: () => !d.part.stamp,
      act: () =>
        commit(() =>
          d.change((_, p) => {
            delete p.stamp;
          }),
        ),
    });
  }
}
