import { countScenery } from "./far-cost.js";
import { normalize } from "./voxel/recipe.js";
import { farScenery } from "./far-switch.js";
import { fitShader } from "./far-render.js";
import type { Backdrop } from "./voxel/studio.js";
import * as THREE from "three";
import type { Recipe } from "./voxel/recipe.js";
import type { sceneryMesh } from "./scenery.js";

type SceneryMesh = ReturnType<typeof sceneryMesh>;

// One opaque, unpickable mesh. Scene lighting and background belong to the playable world.
export class Skybox {
  private readonly anchor = new THREE.Vector3();
  private readonly material = new THREE.MeshLambertMaterial({ vertexColors: true });
  readonly mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.material);
  private fitted = false;
  private readonly turn = new THREE.Vector2();
  private key = "";
  private worker?: Worker;
  private staged?: { key: string; data: SceneryMesh };
  private cancelStage?: () => void;
  private readonly lift = { value: 0 };
  private readonly sky = { value: new THREE.Color() };
  constructor(
    parent: THREE.Group,
    private readonly report: (error?: string) => void,
  ) {
    this.mesh.name = "forge-skybox";
    this.mesh.raycast = () => {};
    this.mesh.visible = false;
    parent.add(this.mesh);
    this.material.customProgramCacheKey = () => this.fitted ? "forge-backdrop-fit" : "forge-backdrop";
    this.material.onBeforeCompile = (shader) => {
      shader.uniforms.skyOrigin = { value: this.anchor };
      shader.uniforms.originHeight = this.lift;
      shader.uniforms.haze = this.sky;
      // An unfitted program can leave its uniform map on a fitted cache hit.
      if (farScenery) shader.uniforms.farTurn = { value: this.turn };
      if (farScenery && this.fitted) return fitShader(shader, this.turn);
      shader.vertexShader =
        "varying vec2 horizon; uniform vec3 skyOrigin; uniform float originHeight;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
        horizon=(position.xz-skyOrigin.xy)*skyOrigin.z;
        // Drop the near rim below the playable floor even for a raised miniature.
        float apron = 1.0 - smoothstep(49., 78., length(horizon));
        transformed.y -= apron * (max(0., position.y - originHeight) + 10. / skyOrigin.z);`,
        );
      shader.fragmentShader =
        "varying vec2 horizon; uniform vec3 haze;\n" +
        shader.fragmentShader
          .replace(
            "#include <clipping_planes_fragment>",
            `#include <clipping_planes_fragment>
        if(dot(horizon,horizon)<2116.) discard;`,
          )
          .replace(
            "#include <opaque_fragment>",
            `
        outgoingLight=mix(outgoingLight,haze,0.16+0.60*smoothstep(50.,320.,length(horizon)));
        #include <opaque_fragment>`,
          );
    };
  }
  get triangles() {
    return (this.mesh.geometry.index?.count ?? 0) / 3;
  }
  private hiddenForTest = false;
  holdTest() {
    const geometry = this.mesh.geometry, after = this.mesh.onAfterRender;
    let drawn = false;
    this.mesh.onAfterRender = function(renderer, scene, camera, geometry, material, group) {
      if (renderer.xr.isPresenting ? renderer.xr.enabled : !renderer.getRenderTarget()) drawn = true;
      after.call(this,renderer,scene,camera,geometry,material,group);
    };
    return {
      ready: Promise.resolve(),
      same: () => geometry === this.mesh.geometry && this.triangles > 0,
      drawn: () => drawn,
      show: (on: boolean) => { drawn = false; this.hiddenForTest = !on; },
      release: () => { this.mesh.onAfterRender = after; this.hiddenForTest = false; },
    };
  }
  show(overview: boolean, editing = false) {
    this.mesh.visible = !this.hiddenForTest && (!overview || farScenery && (this.fitted || editing)) && this.triangles > 0;
  }
  // Dragging never hashes, clones, or meshes the source.
  place(r: Recipe, v: Backdrop) {
    const fit = farScenery && !!v.fit;
    if (fit !== this.fitted) {
      this.fitted = fit;
      this.material.needsUpdate = true;
      // A fitted snapshot can lie wholly beyond the normal far plane.
      this.mesh.frustumCulled = !fit;
    }
    const scale = v.scale * (fit ? r.boundsMm[3] / 32000 : 1);
    this.lift.value = v.y / 1000;
    this.anchor.set(v.x / 1000, v.z / 1000, v.scale);
    this.mesh.scale.setScalar(scale);
    this.mesh.rotation.y = (v.yaw * Math.PI) / 180;
    if (fit) this.turn.set(Math.cos(this.mesh.rotation.y), Math.sin(this.mesh.rotation.y));
    this.mesh.position.set(v.x, v.y, v.z).multiplyScalar(-scale / 1000).applyQuaternion(this.mesh.quaternion);
    this.mesh.position.y += r.terrain.baseMm / 1000;
  }
  // A candidate never touches the displayed source, including its pending
  // load. Keep at most one transferred mesh until the verified layout lands.
  async prepare(source: Recipe): Promise<number> {
    const checked = normalize(source), key = JSON.stringify(checked);
    this.cancelStage?.();
    if (this.key === key && this.triangles) return countScenery(source, this.triangles);
    if (this.staged?.key === key) return countScenery(source, this.staged.data.indices.length / 3);
    this.staged = undefined;
    const job = new Worker(new URL("./sky-worker.js", document.baseURI), { type: "module" });
    let cancel: (() => void) | undefined;
    try {
      const data = await new Promise<SceneryMesh>((resolve, reject) => {
        this.cancelStage = cancel = () => reject(Error("Scenery changed. Choose it again."));
        job.onerror = job.onmessageerror = () => reject(Error("Could not prepare far scenery."));
        job.onmessage = ({data}: MessageEvent<SceneryMesh | {error:string}>) => {
          if ("error" in data) reject(Error(data.error));
          else if (!data.indices.length) reject(Error("This world has no scenery to show."));
          else resolve(data);
        };
        job.postMessage(checked);
      });
      this.staged = { key, data };
      return countScenery(source, data.indices.length / 3);
    } finally {
      job.terminate();
      if (this.cancelStage === cancel) this.cancelStage = undefined;
    }
  }
  prepared(key: string) {
    return this.staged?.key === key || (this.key === key && this.triangles > 0);
  }
  private install(source: Recipe, m: SceneryMesh) {
    const g = this.mesh.geometry;
    g.setAttribute("position", new THREE.BufferAttribute(m.positions, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(m.normals, 3));
    g.setAttribute("color", new THREE.BufferAttribute(m.colors, 3));
    g.setIndex(new THREE.BufferAttribute(m.indices, 1));
    g.computeBoundingSphere();
    countScenery(source, this.triangles);
    this.report();
  }
  apply(r: Recipe, horizon?:THREE.Color) {
    const v = r.studio?.backdrop;
    if (v) {
      this.sky.value = horizon ?? new THREE.Color(r.studio!.sky);
      this.place(r,v);
    }
    const key = v ? JSON.stringify(v.source) : "";
    // A pending initial load has the key but no mesh. A ready copy wins.
    if (this.key === key && (this.triangles || this.staged?.key !== key)) {
      if (v && this.triangles) countScenery(v.source, this.triangles);
      return;
    }
    this.cancelStage?.();
    const staged = this.staged;
    this.staged = undefined;
    this.key = key;
    this.worker?.terminate();
    this.worker = undefined;
    this.mesh.geometry.dispose();
    this.mesh.geometry = new THREE.BufferGeometry();
    this.mesh.visible = false;
    if (!v) return;
    if (staged?.key === key) return this.install(v.source, staged.data);
    const fail = (why: string) => {
      this.key = "";
      this.worker?.terminate();
      this.worker = undefined;
      this.report(why);
    };
    try {
      const job = (this.worker = new Worker(new URL("./sky-worker.js", document.baseURI), { type: "module" }));
      job.onerror = () => {
        if (job === this.worker) fail("Could not prepare the skybox.");
      };
      job.onmessage = ({ data: m }: MessageEvent<ReturnType<typeof sceneryMesh> | { error: string }>) => {
        if (job !== this.worker) return;
        if ("error" in m) return fail(m.error);
        job.terminate();
        this.worker = undefined;
        this.install(v.source, m);
      };
      job.postMessage(v.source);
    } catch {
      fail("Skybox worker unavailable.");
    }
  }
}
