import * as T from "three";
import type { ChrFigure } from "./figure-index.js";

// Keep the catalogue and the modelling tools on the worker side of this import.
// Fill from the middle out so the first three arrive in the visitor's view.
export const figureCast = [
  { id: "villager", name: "Otis" },
  { id: "dog", name: "Bracken" },
  { id: "spider", name: "Kiln spider" },
  { id: "mara", name: "Mara" },
  { id: "child", name: "Pip" },
  { id: "robot", name: "Rivet" },
  { id: "spirit", name: "Wick" },
  { id: "wolf", name: "Wolf" },
  { id: "tobin", name: "Tobin" },
] as const;

type Member = (typeof figureCast)[number];
export type FigureView = Member["id"] | "all";
type Source = string | URL | (() => Worker);

function request(source: Source, id: Member["id"], signal: AbortSignal) {
  return new Promise<ChrFigure | undefined>((resolve, reject) => {
    const worker = typeof source === "function" ? source() : new Worker(source, { type: "module" });
    const stop = () => {
      signal.removeEventListener("abort", cancel);
      worker.onmessage = worker.onerror = worker.onmessageerror = null;
      worker.terminate();
    };
    const cancel = () => {
      stop();
      resolve(undefined);
    };
    signal.addEventListener("abort", cancel);
    worker.onmessage = ({ data }: { data: { result?: ChrFigure; error?: string } }) => {
      stop();
      if (data?.result?.id === id) resolve(data.result);
      else reject(Error(data?.error ?? "Unexpected gallery figure"));
    };
    worker.onerror = worker.onmessageerror = () => {
      stop();
      reject(Error("Cannot load gallery figure " + id));
    };
    try {
      worker.postMessage(id);
    } catch (error) {
      stop();
      reject(error);
    }
  });
}

// One opaque pass, including the brass and lit details. Reuse the worker's
// one-byte surface IDs instead of splitting the geometry by material.
function paint(figure: ChrFigure) {
  const palette = figure.materials.map((m) => new T.Vector3(
    m.roughness, "metalness" in m ? m.metalness : 0, "emissive" in m ? m.emissive : 0,
  ));
  const material = new T.MeshPhongMaterial({ name: "Figure gallery", vertexColors: true });
  material.customProgramCacheKey = () => "forge-gallery-" + palette.length;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.castPalette = { value: palette };
    shader.vertexShader = `
      attribute float castSurface;
      uniform vec3 castPalette[${palette.length}];
      varying vec3 vCastFinish;
    ` + shader.vertexShader.replace("#include <color_vertex>", `
      #include <color_vertex>
      vCastFinish = castPalette[int(castSurface)];
    `);
    shader.fragmentShader = "varying vec3 vCastFinish;\n" +
      shader.fragmentShader.replace("#include <lights_phong_fragment>", `
        #include <lights_phong_fragment>
        material.specularColor = mix(vec3(0.045), diffuseColor.rgb, vCastFinish.y);
        material.specularShininess = mix(100.0, 4.0, vCastFinish.x);
        material.specularStrength = 1.0 - 0.9 * vCastFinish.x;
        totalEmissiveRadiance += diffuseColor.rgb * vCastFinish.z;
      `);
  };
  return material;
}

function geometry(level: ChrFigure["levels"][number]) {
  return new T.BufferGeometry()
    .setIndex(new T.BufferAttribute(level.index, 1))
    .setAttribute("position", new T.BufferAttribute(level.position, 3))
    .setAttribute("normal", new T.BufferAttribute(level.normal, 3))
    .setAttribute("color", new T.BufferAttribute(level.color, 3, true))
    .setAttribute("castSurface", new T.BufferAttribute(level.surface, 1))
    .setAttribute("skinIndex", new T.BufferAttribute(level.joint, 4))
    .setAttribute("skinWeight", new T.BufferAttribute(level.weight, 4, true));
}

class Exhibit {
  readonly mesh;
  readonly levels;
  readonly head;
  readonly tail;
  readonly canine;
  readonly slot;
  tier = 1;

  constructor(readonly member: Member, figure: ChrFigure, material: T.MeshPhongMaterial) {
    this.levels = figure.levels.map(geometry);
    const mesh = new T.SkinnedMesh(this.levels[this.tier], material);
    this.mesh = mesh;
    mesh.name = member.name;
    mesh.userData.figureId = member.id;
    mesh.userData.nswpNoHit = true;
    mesh.raycast = () => {};
    // A fixed envelope for all three cuts and small idle movements. Avoid
    // Three's first-frame CPU skin of every point to measure the bounds.
    mesh.boundingSphere = new T.Sphere(new T.Vector3(0, figure.height / 2, 0), 1.35);

    const bones: T.Bone[] = [];
    for (const { name, rest, parent } of figure.joints) {
      const bone = new T.Bone();
      bone.name = name;
      bone.position.copy(rest);
      if (parent >= 0) {
        bone.position.sub(figure.joints[parent].rest);
        bones[parent].add(bone);
      } else mesh.add(bone);
      bones.push(bone);
    }
    // Bind in model space, before the gallery or its parent moves the rig.
    mesh.bind(new T.Skeleton(bones));
    this.head = mesh.skeleton.getBoneByName("head")!;
    this.tail = mesh.skeleton.getBoneByName("tail")!;
    this.canine = member.id === "dog" || member.id === "wolf";
    this.slot = figureCast.indexOf(member);
  }

  place(solo: boolean) {
    const slot = this.slot;
    const angle = solo ? 0 : (slot % 2 ? -1 : 1) * Math.ceil(slot / 2) * T.MathUtils.degToRad(21.5);
    const radius = solo ? 2.1 : 4.2;
    this.mesh.position.set(radius * Math.sin(angle), this.member.id === "spirit" ? 0.55 : 0, -radius * Math.cos(angle));
    this.mesh.rotation.y = -angle + (this.canine ? 0.62 : 0);
    this.setTier(solo ? 0 : 1);
  }

  private setTier(tier: number) {
    if (this.tier === tier) return;
    this.tier = tier;
    this.mesh.geometry = this.levels[tier];
  }

  update(distance: number, seconds: number) {
    // Both eyes share the cut. Give each switch a dead band for head motion.
    const near = this.tier === 0 ? 3.3 : 3;
    const far = this.tier === 2 ? 8 : 8.6;
    this.setTier(distance < near ? 0 : distance < far ? 1 : 2);
    const t = seconds + this.slot * 2.4;
    this.head.rotation.y = 0.085 * Math.sin(1.2 * t);
    if (this.canine) this.tail.rotation.y = 0.24 * Math.sin(3.6 * t);
    if (this.member.id === "spirit") {
      this.mesh.position.y = 0.55 + 0.045 * Math.sin(2 * t);
      this.head.rotation.z = 0.09 * Math.cos(1.8 * t);
    }
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.skeleton.dispose();
    for (const g of this.levels) g.dispose();
  }
}

// Anchor the parent at floor level, with local -Z pointing into the gallery.
// One instance per visit. The host owns the frame loop and selection UI.
export class FigureGallery {
  readonly root = new T.Group();
  private readonly exhibits = new Map<Member["id"], Exhibit>();
  private readonly centre = new T.Vector3();
  private material?: T.MeshPhongMaterial;
  private current?: { view: FigureView; controller: AbortController; done: Promise<boolean> };
  private closed = false;

  constructor(parent: T.Object3D, private readonly source: Source) {
    this.root.name = "Forge cast";
    parent.add(this.root);
  }

  // True when the requested view has loaded. Superseded visits return false.
  show(view: FigureView = "all"): Promise<boolean> {
    if (this.closed) return Promise.resolve(false);
    if (this.current?.view === view) return this.current.done;
    if (view !== "all" && !figureCast.some((m) => m.id === view)) return Promise.reject(Error("Unknown figure"));
    this.current?.controller.abort();
    const controller = new AbortController();
    const done = this.load(view, controller.signal).catch((error) => {
      if (controller.signal.aborted) return false;
      this.current = undefined;
      throw error;
    });
    this.current = { view, controller, done };
    return done;
  }

  private async load(view: FigureView, signal: AbortSignal) {
    for (const [id, exhibit] of this.exhibits) {
      if (view === "all" || id === view) exhibit.place(view !== "all");
      else {
        exhibit.dispose();
        this.exhibits.delete(id);
      }
    }
    for (const member of figureCast) {
      if (signal.aborted) return false;
      if ((view !== "all" && view !== member.id) || this.exhibits.has(member.id)) continue;
      const figure = await request(this.source, member.id, signal);
      if (!figure || signal.aborted) return false;
      this.material ??= paint(figure);
      const exhibit = new Exhibit(member, figure, this.material);
      exhibit.place(view !== "all");
      this.exhibits.set(member.id, exhibit);
      this.root.add(exhibit.mesh);
    }
    return true;
  }

  // World-space centre eye in metres and elapsed time in seconds.
  update(eye: T.Vector3Like, seconds: number) {
    if (!this.exhibits.size) return;
    this.root.updateWorldMatrix(true, false);
    for (const exhibit of this.exhibits.values()) {
      const p = this.centre.copy(exhibit.mesh.position);
      p.y += exhibit.mesh.boundingSphere!.center.y;
      p.applyMatrix4(this.root.matrixWorld);
      exhibit.update(Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z), seconds);
    }
  }

  // Diagnostics for the tour. Counts submitted by the gallery before culling.
  costs() {
    return Array.from(this.exhibits.values(), ({ member, mesh, tier, levels }) => ({
      id: member.id,
      tier,
      joints: mesh.skeleton.bones.length,
      triangles: mesh.geometry.index!.count / 3,
      bytes: levels.reduce(
        (n, g) => n + g.index!.array.byteLength +
          Object.values(g.attributes).reduce((sum, a) => sum + a.array.byteLength, 0),
        0,
      ),
    }));
  }

  dispose() {
    if (this.closed) return;
    this.closed = true;
    this.current?.controller.abort();
    this.current = undefined;
    this.root.removeFromParent();
    for (const exhibit of this.exhibits.values()) exhibit.dispose();
    this.exhibits.clear();
    this.material?.dispose();
    this.material = undefined;
  }
}
