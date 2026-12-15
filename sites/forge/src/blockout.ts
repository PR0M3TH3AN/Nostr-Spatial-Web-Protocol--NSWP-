import { angleFrame, connected, freeWall, radians, shifted, toPlan, translate, type Frame } from "./voxel/frame.js";
import { Roofs } from "./roofs.js";
import { resize, sockets } from "./voxel/joints.js";
import { architecture, MAX_PARTS, type Part } from "./voxel/architecture.js";
import { Handles, pull } from "./handles.js";
import * as THREE from "three";
import { approach, type Face, footprint, layout, studio, MAX_BLOCKS, MAX_LIGHTS, type Block, type Brush, type Finish, type Studio } from "./voxel/studio.js";

import { gridColors as colors, construction, original, type Paint, type Profile } from "./catalog.js";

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
const boxOf = (p: Part) =>
  new THREE.Box3(
    new THREE.Vector3(p.x, p.y, p.z).multiplyScalar(0.001),
    new THREE.Vector3(p.x + p.w, p.y + p.h, p.z + p.d).multiplyScalar(0.001),
  );

/** Recipe-space grid. Box faces and the terrain share a metre. Fade subpixel lines by footprint in each eye. */
function gridMaterial(instanced: boolean, guides: { value: number }) {
  const mat = new THREE.MeshLambertMaterial({ color: instanced ? 0xffffff : colors.gray });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.showGuides = guides;
    shader.vertexShader =
      (instanced ? "attribute float finishKind; attribute vec2 planCenter; varying float surfaceKind;\n" : "") +
      "varying vec3 coord;\nvarying vec3 axis;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\naxis=abs(normal);\n" + (instanced ? `
          surfaceKind=finishKind;
          // Measure in the brush plane so an oblique wall still has metre marks.
          coord.xz=planCenter+position.xz*vec2(length(instanceMatrix[0].xz),length(instanceMatrix[2].xz));
          coord.y=instanceMatrix[3].y+position.y*instanceMatrix[1].y;
        ` : "coord=position;"),
      );
    shader.fragmentShader =
      (instanced ? "varying float surfaceKind;\n" : "") +
      `
      uniform float showGuides;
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
      ${instanced ? "if(surfaceKind<0.5){" : ""}
      vec2 plane=axis.y>=max(axis.x,axis.z)?coord.xz:(axis.x>axis.z?coord.zy:coord.xy);
      float minor=ruled(plane*4.,.82);
      float major=ruled(plane,1.3);
      float section=ruled(plane*.25,1.65);
      diffuseColor.rgb*=1.-showGuides*(.16*minor+.32*major);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.84,.89,.97),section*.55*showGuides);
      ${instanced ? "}else if(surfaceKind>1.5){totalEmissiveRadiance+=diffuseColor.rgb*0.85;}" : ""}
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
  free = false;
  get interval() { return this.free ? 1 : this.snap; }
  private workPlane?: Frame;
  private sharedEdge?: 0 | 2;
  private readonly localAim = new THREE.Ray();
  private readonly previewFrame = new THREE.Matrix4();
  private transform(frame?: Frame, m = new THREE.Matrix4()) {
    if (!frame) return m.identity();
    const x = frame.x/1000, z = frame.z/1000;
    m.makeRotationY(-radians(frame));
    const e = m.elements;
    return m.setPosition(x-x*e[0]-z*e[8], 0, z-x*e[2]-z*e[10]);
  }
  profile?: Profile;
  readonly roofs = new Roofs();
  private readonly ranges: { start: number; end: number; bounds: THREE.Box3; matrix: THREE.Matrix4; inverse: THREE.Matrix4 }[] = [];
  private invalid = "";
  readonly handles = new Handles();
  readonly screenUp = new THREE.Vector3(0,0,-1);
  private lastDelta = 0;
  private moving: number[] = [];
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
  readonly guides = { value:1 };
  private readonly ground = gridMaterial(false,this.guides);
  private readonly boxes = new THREE.InstancedMesh(new THREE.BoxGeometry(), gridMaterial(true,this.guides), MAX_BLOCKS * MAX_PARTS);
  private readonly planCenter = new THREE.InstancedBufferAttribute(new Float32Array(MAX_BLOCKS * MAX_PARTS * 2),2);
  private readonly finishKind = new THREE.InstancedBufferAttribute(new Uint8Array(MAX_BLOCKS * MAX_PARTS),1);
  private readonly lamps = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.13, 1), new THREE.MeshBasicMaterial(), MAX_LIGHTS);
  private readonly outline = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry()),
    new THREE.LineBasicMaterial({ color: 0xffbb58, depthTest: false, transparent: true }),
  );
  door: Face | "Auto" = "Auto";
  private inferred?: Face;
  // Reuse one instanced preview for a room and up to four neighbours. Only update matrices on a snap change.
  private readonly ghost = new THREE.InstancedMesh(this.boxes.geometry,
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.48, depthWrite: false }), MAX_PARTS * 5);
  private readonly threshold = new THREE.Mesh(this.boxes.geometry,
    new THREE.MeshBasicMaterial({ color: 0x91ffcf, depthTest: false, transparent: true, opacity: 0.86 }));
  private readonly previewMatrix = new THREE.Matrix4();
  private readonly opening = new THREE.LineSegments(
    this.outline.geometry, new THREE.LineBasicMaterial({ color: 0x91ffcf, depthTest: false, transparent: true }),
  );
  private readonly fill = new THREE.HemisphereLight(0xf3f7ff, 0x636979);
  private readonly sun = new THREE.DirectionalLight(0xfff2db);
  private readonly lights: THREE.PointLight[] = [];
  private colliders: { box: THREE.Box3; index: number; floor: boolean; ceiling?: boolean; detail?: boolean }[] = [];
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
    model.add(this.roofs.cap, this.roofs.peak, this.handles.mesh, this.opening, this.threshold, this.ghost);
    this.outline.renderOrder = 5;
    this.boxes.geometry.setAttribute("planCenter",this.planCenter);
    this.boxes.geometry.setAttribute("finishKind",this.finishKind);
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
    if (this.handles.active === "move" && p && this.selectedBlock) {
      return "Move " + (p.x-this.selectedBlock.x)/1000 + " × " + (p.z-this.selectedBlock.z)/1000 + " m";
    }
    if (this.handles.active === "turn" && p) return (p.frame?.angle ?? 0)/100 + "°";
    return this.invalid || (p ? [p.w, p.d, p.h].map((n) => n / 1000).join(" × ") + " m" +
      (this.inferred ? " · Door meets floor" : "") : "");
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
    this.ranges.length = 0;
    this.roofs.reset();
    const ports = sockets(s.blocks, s.joints);
    const matrix = new THREE.Matrix4(), color = new THREE.Color();
    let i = 0;
    s.blocks.forEach((b, index) => {
      const bounds = new THREE.Box3(), plan = this.transform(b.frame);
      const start = i;
      const primary = b.tint ?? palette[b.finish];
      const accent = palette[b.finish === "gray" ? "orange" : "gray"];
      for (const piece of architecture(b, ports[index])) {
        const box = boxOf(piece);
        const ceiling = !!b.roof && piece.y === b.y + b.h;
        bounds.union(box);
        this.colliders.push({ box, index, floor: !!piece.support, detail: piece.detail, ceiling });
        if (ceiling) matrix.makeScale(0,0,0);
        else matrix.makeScale(piece.w / 1000, piece.h / 1000, piece.d / 1000).setPosition(box.getCenter(this.tmp));
        this.boxes.setMatrixAt(i, matrix.premultiply(plan));
        this.planCenter.setXY(i,(piece.x+piece.w/2)/1000,(piece.z+piece.d/2)/1000);
        this.finishKind.setX(i,piece.glow ? 2 : b.profile ? 1 : 0);
        color.setHex(piece.accent ? accent : primary);
        if (b.profile && piece.accent && !piece.glow) color.multiplyScalar(b.profile === "timber" ? 0.42 : 0.73);
        if (b.profile && piece.support && piece.y + piece.h === b.y) color.multiplyScalar(0.72);
        this.boxes.setColorAt(i++,color);
      }
      this.ranges.push({ start, end:i, bounds:bounds.clone().applyMatrix4(plan),
        matrix:plan, inverse:plan.clone().invert() });
      this.roofs.add(b,index,accent,plan);
    });
    this.roofs.finish();
    this.boxes.count = i;
    for (const attr of [this.finishKind, this.planCenter]) {
      attr.clearUpdateRanges();
      if (i) attr.addUpdateRange(0,i * attr.itemSize);
      attr.needsUpdate = true;
    }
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
      m.instanceMatrix.clearUpdateRanges();
      if (m.count) m.instanceMatrix.addUpdateRange(0, m.count * 16);
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) {
        m.instanceColor.clearUpdateRanges();
        if (m.count) m.instanceColor.addUpdateRange(0, m.count * 3);
        m.instanceColor.needsUpdate = true;
      }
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
    if (!this.drawing) this.handleSetup();
    for (let i = 0; i < this.lights.length; i++) {
      const l = this.state.lights[i];
      this.lights[i].intensity = l.power * scale * scale;
      this.lights[i].distance = l.range * 0.001 * scale;
    }
  }
  private handleSetup() {
    const linked = this.state.joints?.some(pair => pair.includes(this.pick?.index ?? -1));
    this.handles.show(this.tool === "select" ? this.selectedBlock : undefined, this.model.scale.x, !linked);
  }
  floor(x: number, z: number, from: number, base: number | null) {
    if (base === null) return null;
    for (const group of this.ranges) {
      if (!overlaps(group.bounds,x,z)) continue;
      const local = this.tmp.set(x,0,z).applyMatrix4(group.inverse);
      for (let i=group.start; i<group.end; i++) {
        const { box: b, floor } = this.colliders[i];
        if (floor && b.max.y <= from && b.max.y > base && overlaps(b, local.x, local.z)) base = b.max.y;
      }
    }
    return base;
  }
  clear(x: number, y: number, z: number, head: number) {
    for (const group of this.ranges) {
      if (!overlaps(group.bounds,x,z)) continue;
      const local = this.tmp.set(x,0,z).applyMatrix4(group.inverse);
      for (let i=group.start; i<group.end; i++) {
        const { box: b, detail } = this.colliders[i];
        if (!detail && b.min.y < y + head + 0.12 && b.max.y > y + 0.025 && overlaps(b,local.x,local.z)) return false;
      }
    }
    return true;
  }
  cutaway(hide: boolean) {
    this.roofs.cutaway = hide;
    for (const mesh of [this.roofs.peak,this.roofs.cap]) mesh.visible = !hide && mesh.count > 0;
  }
  // Intersect only the small analytic brush boxes. During a drag use the plane through its first point.
  aim(o: THREE.Vector3, d: THREE.Vector3, terrain: THREE.Vector3 | null, landing: boolean) {
    this.ray.set(o, d);
    this.hover = null;
    if (this.handles.active) return this.handles.project(this.ray, this.at);
    if (this.tool === "select" && !landing && this.handles.mesh.visible) {
      const handle = this.handles.hit(this.ray, this.at);
      if (handle) return handle;
    }
    if (this.start && this.tool !== "light" && Math.abs(d.y) > 0.0001) {
      const t = (this.start[1] - o.y) / d.y;
      if (t >= 0) return this.ray.at(t, this.at);
    }
    let best = terrain ? o.distanceToSquared(terrain) : Infinity;
    let hit = terrain;
    for (const group of this.ranges) {
      if (!this.ray.intersectsBox(group.bounds)) continue;
      const local = this.localAim.copy(this.ray).applyMatrix4(group.inverse);
      for (let i=group.start; i<group.end; i++) {
        const { box, index, floor, ceiling, detail } = this.colliders[i];
        if (detail || (ceiling && this.roofs.cutaway) || !local.intersectBox(box, this.tmp)) continue;
        this.tmp.applyMatrix4(group.matrix);
        const dist = o.distanceToSquared(this.tmp);
        if (dist > best) continue;
        best = dist;
        this.hover = { index, light: false };
        hit = landing && !floor ? null : this.at.copy(this.tmp);
      }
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
      const selected = this.selectedBlock;
      // A first tap selects. Drag the selected surface itself to reposition.
      if (selected && (this.handles.begin(this.ray, at, this.screenUp) ||
          (this.hover && !this.hover.light && this.pick?.index === this.hover.index && this.handles.slide(this.ray, at)))) {
        if (this.handles.active === "move") this.moving = [...connected(this.state,this.pick!.index)];
        this.start = at.toArray();
        this.lastDelta = 0;
        this.pending = this.selectedBlock;
        return true;
      }
      this.pick = this.hover;
      this.highlight();
      return false;
    }
    this.pick = null;
    this.workPlane = undefined;
    this.sharedEdge = undefined;
    this.start = at.toArray();
    if (this.tool === "room" && this.hover && !this.hover.light) {
      const room = this.state.blocks[this.hover.index];
      if (room.type === "room") {
        // Starting on the edge of a neighbour should extend its storey.
        const {x,z} = toPlan(room.frame,at.x*1000,at.z*1000,true);
        this.workPlane = room.frame;
        this.start = [x/1000,at.y,z/1000];
        const nearest = [room.x,room.x+room.w,room.z,room.z+room.d];
        const distances = nearest.map((v,i) => Math.abs((i < 2 ? x : z)-v));
        const min = Math.min(...distances);
        if (min <= room.thickness + 1) {
          const i = distances.indexOf(min);
          this.sharedEdge = i < 2 ? 0 : 2;
          this.start[this.sharedEdge] = nearest[i]/1000;
          this.start[1] = (room.y - 50) / 1000;
        }
      }
    }
    this.move(at);
    return true;
  }
  move(at: THREE.Vector3) {
    if (!this.start || !this.tool) return;
    if (this.tool === "light") {
      this.target.copy(at).addScaledVector(up, this.lightHeight * 0.001);
      this.outline.rotation.y = 0;
      this.outline.position.copy(this.target);
      this.outline.scale.setScalar(0.3);
    } else {
      let b: Block;
      const old = this.pending;
      if (this.tool === "select") {
        if (!this.handles.active || !this.selectedBlock) return;
        if (this.handles.active === "move") {
          const dx = at.x - this.start[0], dz = at.z - this.start[2];
          // Ignore a small amount of controller jitter on taps at tabletop scale.
          if (old === this.selectedBlock && Math.hypot(dx,dz)*this.model.scale.x < 0.004) return;
          const step = this.interval;
          b = shifted(this.selectedBlock, Math.round(dx*1000/step)*step, Math.round(dz*1000/step)*step);
        } else {
          const delta = this.handles.delta(at, this.interval);
          if (this.lastDelta === delta) return;
          this.lastDelta = delta;
          if (this.handles.active === "turn") {
            b = { ...this.selectedBlock, frame: angleFrame(this.selectedBlock,(this.selectedBlock.frame?.angle ?? 0) + delta) };
          } else b = pull(this.selectedBlock, this.handles.active, delta);
        }
      } else if (this.free && this.tool === "wall") {
        b = freeWall(this.start,at.toArray(),this.height,this.thickness,this.finish);
      } else {
        const end = toPlan(this.workPlane,at.x*1000,at.z*1000,true);
        b = footprint(this.tool,this.start,[end.x/1000,at.y,end.z/1000],this.interval,this.height,this.thickness,this.finish,this.sharedEdge);
        if (this.workPlane) b.frame = this.workPlane;
      }
      this.pending = b;
      if (this.tool !== "select" && b.type === "room") {
        if (this.profile) Object.assign(b, { profile: this.profile, roof: true, windows: true, trim: true });
        this.inferred = this.door === "Auto" ? approach(b, this.state.blocks) : undefined;
        b.door = this.door === "Auto" ? this.inferred ?? "+Z" : this.door;
      }
      if (!old || old.x !== b.x || old.y !== b.y || old.z !== b.z || old.w !== b.w || old.d !== b.d ||
          old.frame?.angle !== b.frame?.angle || old.h !== b.h || old.door !== b.door || old.thickness !== b.thickness || old.finish !== b.finish) {
        this.showOpening(b);
        this.ghost.visible = b.w >= 100 && b.d >= 100 && (b.type !== "room" || this.opening.visible);
        if (this.ghost.visible) {
          this.invalid = "";
          let parts: Part[];
          try {
            if (this.moving.length > 1) {
              // For a whole building preview only its envelopes, bounded by
              // MAX_BLOCKS even when every room has dozens of trim pieces.
              const dx = b.x-this.selectedBlock!.x, dz = b.z-this.selectedBlock!.z;
              parts = this.moving.map(i => shifted(this.state.blocks[i],dx,dz));
              this.maskSelection(true, this.moving);
            } else if (this.handles.active && this.pick) {
              const draft = { ...this.state, blocks: this.state.blocks.slice() };
              const changed = resize(draft, this.pick.index, b);
              const ports = sockets(draft.blocks, draft.joints);
              parts = changed.flatMap(i => architecture(draft.blocks[i], ports[i]));
              this.maskSelection(true, changed);
            } else parts = architecture(b);
          } catch (e) {
            this.invalid = (e as Error).message;
            this.ghost.visible = false;
            this.maskSelection(false);
            this.outline.material.color.setHex(0xff6a56);
            return;
          }
          this.outline.material.color.setHex(0xffbb58);
          this.ghost.material.color.setHex(b.tint ?? (this.state.paint ?? original)[b.finish]);
          this.transform(b.frame,this.previewFrame);
          this.ghost.count = parts.length;
          for (const [i, p] of parts.entries()) {
            this.previewMatrix.makeScale(p.w / 1000, p.h / 1000, p.d / 1000)
              .setPosition((p.x + p.w / 2) / 1000, (p.y + p.h / 2) / 1000, (p.z + p.d / 2) / 1000);
            this.ghost.setMatrixAt(i, this.previewMatrix.premultiply(this.previewFrame));
          }
          this.ghost.instanceMatrix.clearUpdateRanges();
          this.ghost.instanceMatrix.addUpdateRange(0, parts.length * 16);
          this.ghost.instanceMatrix.needsUpdate = true;
        }
      }
      this.orientOutline(b);
      this.outline.scale.set(Math.max(0.02, b.w * 0.001), b.h * 0.001, Math.max(0.02, b.d * 0.001));
    }
    this.outline.visible = true;
  }
  private orientOutline(b: Block) {
    boxOf(b).getCenter(this.outline.position).applyMatrix4(this.transform(b.frame,this.previewFrame));
    this.outline.rotation.y = -radians(b.frame);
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
    this.opening.position.applyMatrix4(this.transform(b.frame,this.previewFrame));
    this.opening.rotation.y = this.threshold.rotation.y = -radians(b.frame);
    this.threshold.position.copy(this.opening.position);
    this.threshold.position.y = (b.y + 10) / 1000;
    this.threshold.scale.set(across ? 1.2 : 1.5, 0.02, across ? 1.5 : 1.2);
    this.opening.scale.set(across ? b.thickness : 1500, 2200, across ? 1500 : b.thickness).multiplyScalar(0.001);
  }
  // Keep collision at the committed revision. Hide only the old instance
  // transforms while the ghost is shown, restoring them even on cancellation.
  private masked: number[] = [];
  private maskSelection(hide: boolean, changed: number[] = []) {
    if (hide === !!this.masked.length) return;
    const owners = hide ? changed : this.masked;
    this.masked = hide ? owners : [];
    this.roofs.mask(owners, hide);
    for (const index of owners) {
      const { start, end, matrix: plan } = this.ranges[index];
      for (let i = start; i < end; i++) {
        const { box, ceiling } = this.colliders[i];
        if (ceiling) continue;
        const size = box.getSize(this.tmp);
        const matrix = hide ? this.previewMatrix.makeScale(0,0,0) :
          this.previewMatrix.makeScale(size.x,size.y,size.z).setPosition(box.getCenter(this.tmp));
        this.boxes.setMatrixAt(i, matrix.premultiply(plan));
      }
      this.boxes.instanceMatrix.addUpdateRange(start * 16, (end-start) * 16);
    }
    this.boxes.instanceMatrix.needsUpdate = true;
  }
  overlays() {
    return [this.handles.mesh, this.ghost, this.opening, this.threshold, this.outline];
  }
  cancel() {
    this.maskSelection(false);
    this.invalid = "";
    this.outline.material.color.setHex(0xffbb58);
    this.handles.active = undefined;
    this.moving = [];
    this.ghost.visible = false;
    this.inferred = undefined;
    this.start = null;
    this.pending = null;
    this.highlight();
  }
  highlight() {
    const b = this.selectedBlock,
      l = this.selectedLight;
    this.handleSetup();
    this.showOpening(b);
    this.outline.visible = !!b || !!l;
    if (b) {
      this.orientOutline(b);
      this.outline.scale.set(b.w, b.h, b.d).multiplyScalar(0.001);
    } else if (l) {
      this.outline.rotation.y = 0;
      this.outline.position.set(l.x, l.y, l.z).multiplyScalar(0.001);
      this.outline.scale.setScalar(0.38);
    }
  }
  finishDrag() {
    const s = structuredClone(this.state);
    const b = this.pending;
    const pulled = this.handles.active;
    this.cancel();
    if (pulled && b && this.pick) {
      const p = this.selectedBlock!;
      if (p.frame?.angle === b.frame?.angle && p.x === b.x && p.y === b.y && p.z === b.z && p.w === b.w && p.h === b.h && p.d === b.d) return this.state;
      if (pulled === "move") translate(s, this.pick.index, b.x-p.x, b.z-p.z);
      else resize(s, this.pick.index, b);
      return layout(s);
    }
    if (b) {
      if (b.w < 100 || b.d < 100) throw Error("Drag out a larger footprint.");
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
