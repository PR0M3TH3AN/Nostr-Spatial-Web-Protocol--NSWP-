import { farScenery } from "./far-switch.js";
import { fitShader } from "./far-render.js";
import type { Backdrop } from "./voxel/studio.js";
import * as THREE from "three";
import type { Recipe } from "./voxel/recipe.js";
import type { sceneryMesh } from "./scenery.js";

// One opaque, unpickable mesh. Scene lighting and background belong to the playable world.
export class Skybox {
  private readonly anchor = new THREE.Vector3();
  private readonly material = new THREE.MeshLambertMaterial({ vertexColors: true });
  readonly mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.material);
  private fitted = false;
  private readonly turn = new THREE.Vector2();
  private key = "";
  private worker?: Worker;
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
    const geometry = this.mesh.geometry;
    return {
      ready: Promise.resolve(),
      same: () => geometry === this.mesh.geometry && this.triangles > 0,
      show: (on: boolean) => { this.hiddenForTest = !on; },
      release: () => { this.hiddenForTest = false; },
    };
  }
  show(overview: boolean) {
    this.mesh.visible = !this.hiddenForTest && (farScenery || !overview) && this.triangles > 0;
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
  apply(r: Recipe, horizon?:THREE.Color) {
    const v = r.studio?.backdrop;
    if (v) {
      this.sky.value = horizon ?? new THREE.Color(r.studio!.sky);
      this.place(r,v);
    }
    const key = v ? JSON.stringify(v.source) : "";
    if (this.key === key) return;
    this.key = key;
    this.worker?.terminate();
    this.worker = undefined;
    this.mesh.geometry.dispose();
    this.mesh.geometry = new THREE.BufferGeometry();
    this.mesh.visible = false;
    if (!v) return;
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
        const g = this.mesh.geometry;
        g.setAttribute("position", new THREE.BufferAttribute(m.positions, 3));
        g.setAttribute("normal", new THREE.BufferAttribute(m.normals, 3));
        g.setAttribute("color", new THREE.BufferAttribute(m.colors, 3));
        g.setIndex(new THREE.BufferAttribute(m.indices, 1));
        g.computeBoundingSphere();
        this.report();
      };
      job.postMessage(v.source);
    } catch {
      fail("Skybox worker unavailable.");
    }
  }
}
