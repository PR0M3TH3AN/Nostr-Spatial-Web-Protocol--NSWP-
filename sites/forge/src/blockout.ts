import * as THREE from "three";
import { approach, type Face, footprint, pieces, layout, studio, MAX_BLOCKS, MAX_LIGHTS, type Block, type Brush, type Finish, type Studio } from "./voxel/studio.js";

import { gridColors as colors, construction, original, type Paint } from "./catalog.js";

export type Tool = Brush | "light" | "select";
// Use the same circular footprint to find support and clearance. Otherwise the leading
// edge hits a threshold before the centre reaches it, and the trailing edge catches on exit.
const FOOT = 0.23;
function overlaps(b: THREE.Box3, x: number, z: number) {
  const dx = Math.max(0, b.min.x - x, x - b.max.x);
  const dz = Math.max(0, b.min.z - z, z - b.max.z);
  return dx * dx + dz * dz < FOOT * FOOT;
}

const up = new THREE.Vector3(0, 1, 0);
const white = new THREE.Color(0xffffff);
const boxOf = (p: Block) =>
  new THREE.Box3(
    new THREE.Vector3(p.x, p.y, p.z).multiplyScalar(0.001),
    new THREE.Vector3(p.x + p.w, p.y + p.h, p.z + p.d).multiplyScalar(0.001),
  );

/** Recipe-space grid. Box faces and the terrain share a metre. Fade subpixel lines by footprint in each eye. */
function gridMaterial(instanced: boolean) {
  const mat = new THREE.MeshLambertMaterial({ color: instanced ? 0xffffff : colors.gray });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      "varying vec3 coord;\nvarying vec3 axis;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\naxis=abs(normal);\ncoord=" + (instanced ? "(instanceMatrix*vec4(position,1.)).xyz" : "position") + ";",
      );
    shader.fragmentShader =
      `
      varying vec3 coord;
      varying vec3 axis;
      float ruled(vec2 uv,float width){
        vec2 footprint=max(fwidth(uv),vec2(.00001));
        vec2 d=abs(fract(uv+.5)-.5);
        vec2 edge=1.-smoothstep(vec2(0.),footprint*width,d);
        edge*=1.-smoothstep(vec2(.12),vec2(.55),footprint);
        return max(edge.x,edge.y);
      }
    ` +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        `
      #include <color_fragment>
      vec2 plane=axis.y>=max(axis.x,axis.z)?coord.xz:(axis.x>axis.z?coord.zy:coord.xy);
      float minor=ruled(plane*4.,.82);
      float major=ruled(plane,1.3);
      float section=ruled(plane*.25,1.65);
      diffuseColor.rgb*=1.-.16*minor-.32*major;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.84,.89,.97),section*.55);
    `,
      );
  };
  mat.customProgramCacheKey = () => (instanced ? "building-grid" : "terrain-grid");
  return mat;
}

// Choose at vertices, before interpolation, just like the original Float32 RGB attribute.
export function groundMaterial() {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
  const grass = new THREE.Color(), rock = new THREE.Color();
  mat.onBeforeCompile = shader => {
    shader.uniforms.forgeGrass = { value: grass };
    shader.uniforms.forgeRock = { value: rock };
    shader.vertexShader = "attribute float surfaceId; uniform vec3 forgeGrass, forgeRock; varying vec3 pigment;\n" +
      shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\npigment=mix(forgeRock,forgeGrass,surfaceId);");
    shader.fragmentShader = "varying vec3 pigment;\n" +
      shader.fragmentShader.replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb*=pigment;");
  };
  return Object.assign(mat, {
    paint(p: Paint) {
      grass.setRGB(p.grass[0] / 1000, p.grass[1] / 1000, p.grass[2] / 1000);
      rock.setRGB(p.rock[0] / 1000, p.rock[1] / 1000, p.rock[2] / 1000);
    },
  });
}

export class Blockout {
  state = studio();
  tool: Tool | null = null;
  snap: number = construction[0].settings.snap;
  height: number = construction[0].settings.height;
  thickness: number = construction[0].settings.thickness;
  finish: Finish = construction[0].settings.finish;
  light = { color: 0xffdda0, power: 55, range: 8000 };
  lightHeight = 2000;
  pick: { light: boolean; index: number } | null = null;
  private start: number[] | null = null;
  private pending: Block | null = null;
  private target = new THREE.Vector3();
  private readonly ground = gridMaterial(false);
  private readonly boxes = new THREE.InstancedMesh(new THREE.BoxGeometry(), gridMaterial(true), MAX_BLOCKS * 7);
  private readonly lamps = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.13, 1), new THREE.MeshBasicMaterial(), MAX_LIGHTS);
  private readonly outline = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry()),
    new THREE.LineBasicMaterial({ color: 0xffbb58, depthTest: false, transparent: true }),
  );
  door: Face | "Auto" = "Auto";
  private inferred?: Face;
  // Reuse seven boxes and one threshold. Only update matrices on a snap change.
  private readonly ghost = new THREE.InstancedMesh(this.boxes.geometry,
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.48, depthWrite: false }), 7);
  private readonly threshold = new THREE.Mesh(this.boxes.geometry,
    new THREE.MeshBasicMaterial({ color: 0x91ffcf, depthTest: false, transparent: true, opacity: 0.86 }));
  private readonly previewMatrix = new THREE.Matrix4();
  private readonly opening = new THREE.LineSegments(
    this.outline.geometry, new THREE.LineBasicMaterial({ color: 0x91ffcf, depthTest: false, transparent: true }),
  );
  private readonly fill = new THREE.HemisphereLight(0xf3f7ff, 0x636979);
  private readonly sun = new THREE.DirectionalLight(0xfff2db);
  private readonly lights: THREE.PointLight[] = [];
  private colliders: { box: THREE.Box3; index: number; floor: boolean }[] = [];
  private readonly ray = new THREE.Ray();
  private readonly tmp = new THREE.Vector3();
  private readonly at = new THREE.Vector3();
  private hover: typeof this.pick = null;
  private lastScale = 0;
  constructor(
    private scene: THREE.Scene,
    private model: THREE.Group,
    private natural: THREE.Material & { paint?: (p: Paint) => void },
  ) {
    this.opening.visible = this.outline.visible = false;
    this.opening.renderOrder = 6;
    this.threshold.visible = this.ghost.visible = false;
    this.threshold.renderOrder = 5;
    this.ghost.frustumCulled = false;
    this.ghost.renderOrder = 4;
    model.add(this.opening, this.threshold, this.ghost);
    this.outline.renderOrder = 5;
    this.boxes.count = this.lamps.count = 0;
    model.add(this.boxes, this.lamps, this.outline, this.fill, this.sun, this.sun.target);
    this.apply(studio());
  }

  get material() {
    return this.state.surface === "natural" ? this.natural : this.ground;
  }
  get drawing() {
    return !!this.start;
  }
  get dimensions() {
    const p = this.pending;
    return p ? [p.w, p.d, p.h].map((n) => n / 1000).join(" × ") + " m" +
      (this.inferred ? " · Door meets floor" : "") : "";
  }
  get selectedLight() {
    return this.pick?.light ? this.state.lights[this.pick.index] : undefined;
  }
  get selectedBlock() {
    return this.pick && !this.pick.light ? this.state.blocks[this.pick.index] : undefined;
  }

  apply(s: Studio) {
    this.state = s;
    if (!this.selectedBlock && !this.selectedLight) this.pick = null;
    const palette = s.paint ?? original;
    this.natural.paint?.(palette);
    if (s.surface !== "natural") this.ground.color.setHex(palette[s.surface]);
    this.scene.background = new THREE.Color(s.sky);
    this.fill.intensity = s.fill / 100;
    this.sun.intensity = s.sun / 100;
    this.sun.position.setFromSphericalCoords(10, ((90 - s.elevation) * Math.PI) / 180, (s.azimuth * Math.PI) / 180);
    this.colliders = [];
    const matrix = new THREE.Matrix4(),
      color = new THREE.Color();
    let i = 0;
    s.blocks.forEach((b, index) => {
      for (const piece of pieces(b)) {
        const box = boxOf(piece);
        this.colliders.push({ box, index, floor: b.type === "floor" || (b.type === "room" && piece.y < b.y) });
        matrix.makeScale(piece.w / 1000, piece.h / 1000, piece.d / 1000).setPosition(box.getCenter(this.tmp));
        this.boxes.setMatrixAt(i, matrix);
        this.boxes.setColorAt(i++, color.setHex(piece.tint ?? palette[piece.finish]));
      }
    });
    this.boxes.count = i;
    this.lamps.count = s.lights.length;
    while (this.lights.length > s.lights.length) this.lights.pop()!.removeFromParent();
    s.lights.forEach((l, index) => {
      if (!this.lights[index]) {
        const light = new THREE.PointLight();
        this.lights.push(light);
        this.model.add(light);
      }
      const light = this.lights[index];
      light.position.set(l.x, l.y, l.z).multiplyScalar(0.001);
      light.color.setHex(l.color);
      this.lamps.setMatrixAt(index, matrix.makeTranslation(light.position));
      this.lamps.setColorAt(index, light.color.clone().lerp(white, 0.4));
    });
    for (const m of [this.boxes, this.lamps]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere();
      m.visible = m.count > 0;
    }
    this.lastScale = 0;
    this.rescale();
    this.highlight();
  }
  rescale() {
    const scale = this.model.scale.x;
    if (scale === this.lastScale) return;
    this.lastScale = scale;
    for (let i = 0; i < this.lights.length; i++) {
      const l = this.state.lights[i];
      this.lights[i].intensity = l.power * scale * scale;
      this.lights[i].distance = l.range * 0.001 * scale;
    }
  }
  floor(x: number, z: number, from: number, base: number | null) {
    if (base === null) return null;
    for (const { box: b, floor } of this.colliders)
      if (floor && b.max.y <= from && b.max.y > base && overlaps(b, x, z)) base = b.max.y;
    return base;
  }
  clear(x: number, y: number, z: number, head: number) {
    for (const { box: b } of this.colliders) {
      if (!overlaps(b, x, z)) continue;
      if (b.min.y < y + head + 0.12 && b.max.y > y + 0.025) return false;
    }
    return true;
  }
  // Intersect only the small analytic brush boxes. During a drag use the plane through its first point.
  aim(o: THREE.Vector3, d: THREE.Vector3, terrain: THREE.Vector3 | null, landing: boolean) {
    this.ray.set(o, d);
    this.hover = null;
    if (this.start && this.tool !== "light" && Math.abs(d.y) > 0.0001) {
      const t = (this.start[1] - o.y) / d.y;
      if (t >= 0) return this.ray.at(t, this.at);
    }
    let best = terrain ? o.distanceToSquared(terrain) : Infinity;
    let hit = terrain;
    for (const { box, index, floor } of this.colliders) {
      if (!this.ray.intersectBox(box, this.tmp)) continue;
      const dist = o.distanceToSquared(this.tmp);
      if (dist > best) continue;
      best = dist;
      this.hover = { index, light: false };
      hit = landing && !floor ? null : this.at.copy(this.tmp);
    }
    if (this.tool === "select")
      for (let i = 0; i < this.lights.length; i++) {
        const p = this.lights[i].position;
        const dist = o.distanceToSquared(p);
        if (dist < best && this.ray.distanceSqToPoint(p) < 0.09) {
          best = dist;
          this.hover = { index: i, light: true };
          hit = this.at.copy(p);
        }
      }
    return hit;
  }
  begin(at: THREE.Vector3) {
    if (this.tool === "select") {
      this.pick = this.hover;
      this.highlight();
      return false;
    }
    this.pick = null;
    this.start = at.toArray();
    this.move(at);
    return true;
  }
  move(at: THREE.Vector3) {
    if (!this.start || !this.tool || this.tool === "select") return;
    if (this.tool === "light") {
      this.target.copy(at).addScaledVector(up, this.lightHeight * 0.001);
      this.outline.position.copy(this.target);
      this.outline.scale.setScalar(0.3);
    } else {
      const b = footprint(this.tool, this.start, at.toArray(), this.snap, this.height, this.thickness, this.finish);
      const old = this.pending;
      this.pending = b;
      if (b.type === "room") {
        this.inferred = this.door === "Auto" ? approach(b, this.state.blocks) : undefined;
        b.door = this.door === "Auto" ? this.inferred ?? "+Z" : this.door;
      }
      if (!old || old.x !== b.x || old.z !== b.z || old.w !== b.w || old.d !== b.d ||
          old.h !== b.h || old.door !== b.door || old.thickness !== b.thickness || old.finish !== b.finish) {
        this.showOpening(b);
        this.ghost.visible = b.w >= 100 && b.d >= 100 && (b.type !== "room" || this.opening.visible);
        if (this.ghost.visible) {
          this.ghost.material.color.setHex((this.state.paint ?? original)[b.finish]);
          const parts = pieces(b);
          this.ghost.count = parts.length;
          for (const [i, p] of parts.entries()) {
            this.previewMatrix.makeScale(p.w / 1000, p.h / 1000, p.d / 1000)
              .setPosition((p.x + p.w / 2) / 1000, (p.y + p.h / 2) / 1000, (p.z + p.d / 2) / 1000);
            this.ghost.setMatrixAt(i, this.previewMatrix);
          }
          this.ghost.instanceMatrix.needsUpdate = true;
        }
      }
      boxOf(b).getCenter(this.outline.position);
      this.outline.scale.set(Math.max(0.02, b.w * 0.001), b.h * 0.001, Math.max(0.02, b.d * 0.001));
    }
    this.outline.visible = true;
  }
  private showOpening(b?: Block) {
    this.threshold.visible = this.opening.visible = !!b && b.type === "room" && b.w >= 3000 && b.d >= 3000;
    if (!this.opening.visible || !b) return;
    const side = b.door ?? "+Z";
    const across = side === "+X" || side === "-X";
    const sign = side === "+X" || side === "+Z" ? 1 : -1;
    this.opening.position.set(
      b.x + b.w / 2 + (across ? sign * (b.w - b.thickness) / 2 : 0),
      b.y + 1100,
      b.z + b.d / 2 + (across ? 0 : sign * (b.d - b.thickness) / 2),
    ).multiplyScalar(0.001);
    this.threshold.position.copy(this.opening.position);
    this.threshold.position.y = (b.y + 10) / 1000;
    this.threshold.scale.set(across ? 1.2 : 1.5, 0.02, across ? 1.5 : 1.2);
    this.opening.scale.set(across ? b.thickness : 1500, 2200, across ? 1500 : b.thickness).multiplyScalar(0.001);
  }
  cancel() {
    this.ghost.visible = false;
    this.inferred = undefined;
    this.start = null;
    this.pending = null;
    this.highlight();
  }
  highlight() {
    const b = this.selectedBlock,
      l = this.selectedLight;
    this.showOpening(b);
    this.outline.visible = !!b || !!l;
    if (b) {
      boxOf(b).getCenter(this.outline.position);
      this.outline.scale.set(b.w, b.h, b.d).multiplyScalar(0.001);
    } else if (l) {
      this.outline.position.set(l.x, l.y, l.z).multiplyScalar(0.001);
      this.outline.scale.setScalar(0.38);
    }
  }
  finishDrag() {
    const s = structuredClone(this.state);
    const b = this.pending;
    this.cancel();
    if (b) {
      if (b.w < 100 || b.d < 100) throw Error("Drag out a larger footprint on the grid.");
      s.blocks.push(b);
    } else if (this.tool === "light") {
      const [x, y, z] = this.target.toArray().map((v) => Math.round(v * 1000));
      s.lights.push({ x, y, z, ...this.light });
    } else throw Error("Choose a brush.");
    const next = layout(s);
    this.pick = { light: !b, index: (b ? next.blocks : next.lights).length - 1 };
    return next;
  }
}
