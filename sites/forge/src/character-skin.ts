import * as T from "three";
import { chrMeasure, type ChrBone, type ChrRig } from "../../../packages/sdk/src/characters/index.js";
import type { ChrActor } from "./character-course.js";
import { nearFade } from "./near-reach.js";
import { figureDetail } from "./surface-figure.js";
import type { ChrWardrobe } from "./character-wear.js";
import { chrFinishId, chrLean } from "./character-fine.js";
import { chrClothMap, chrClothPars, chrClothSet, chrClothVertex, chrDress } from "./character-cloth.js";
import { ChrFurBounds, chrFurMap, chrFurPars, chrFurSet, chrFurVertex, chrPelt } from "./character-fur.js";

export type ChrLevel = {
  position: Float32Array;
  normal: Float32Array;
  color: Uint8Array;
  surface: Uint8Array;
  index: Uint16Array | Uint32Array;
  joint: Uint8Array;
  weight: Uint8Array;
};
export type ChrFigure = {
  id: string;
  levels: readonly [ChrLevel, ChrLevel, ChrLevel];
  height: number;
  joints: readonly ChrBone[];
  materials: readonly { name?: string; roughness?: number; metalness?: number; emissive?: number }[];
  forward?: "+Z" | "-Z";
};
const chrLimit = 32;
const chrTurn = (f: ChrFigure) => (f.forward === "-Z" ? -1 : 1);

// The model supplies the pivots. Preserve named solver chains and their order
// even when vertices index a differently ordered joint table.
export function chrRest(base: ChrRig, f: ChrFigure) {
  const r = structuredClone(base),
    sign = chrTurn(f);
  if (
    f.levels.length !== 3 ||
    !Number.isFinite(f.height) ||
    f.joints.length > chrLimit ||
    new Set(f.joints.map((v) => v.name)).size !== f.joints.length ||
    !(f.height > 0)
  )
    throw Error("Use up to 32 distinct joints and a positive height.");
  for (const joint of f.joints) {
    const index = r.bones.findIndex((b) => b.name === joint.name);
    const parent = joint.parent < 0 ? -1 : r.bones.findIndex((b) => b.name === f.joints[joint.parent]?.name);
    const { x, y, z } = joint.rest;
    const rest = { x: x * sign, y, z: z * sign };
    if (index < 0) {
      if (parent < 0) throw Error("Give " + joint.name + " a parent before it.");
      r.bones.push({ name: joint.name, parent, rest, limit: joint.limit ?? 1 });
    } else {
      if (parent !== r.bones[index].parent) throw Error("Check the parent of " + joint.name + ".");
      r.bones[index].rest = rest;
      if (joint.limit > 0) r.bones[index].limit = joint.limit;
    }
  }
  for (const b of base.bones)
    if (!f.joints.some((j) => j.name === b.name) && b.name !== "tail") throw Error("Include " + b.name + " in the figure.");
  for (const joint of f.joints) {
    if (joint.mirror === undefined) continue;
    const other = f.joints[joint.mirror];
    const index = r.bones.findIndex((b) => b.name === other?.name);
    if (index < 0) throw Error("Check the mirror of " + joint.name + ".");
    r.bones.find((b) => b.name === joint.name)!.mirror = index;
  }
  chrFitSkin(r, f);
  return r;
}
// Measure the shoe at bind time. The support function gives ankle height
// for every pitch. Its integral gives the travel of a rolling shoe.
function chrSoleProfile(r: ChrRig, f: ChrFigure, leg: ChrRig["legs"][number], level: ChrLevel) {
  const bone = r.bones[leg.first + 2],
    foot = bone.rest,
    joint = f.joints.findIndex((b) => b.name === bone.name),
    sign = chrTurn(f);
  let extent = 0;
  const points: number[] = [];
  for (let k = 0; k < level.joint.length; k++) {
    if (level.joint[k] !== joint || level.weight[k] < 128) continue;
    const i = 3 * Math.floor(k / 4),
      z = sign * level.position[i + 2] - foot.z;
    points.push(foot.y - level.position[i + 1], z);
    extent = Math.max(extent, Math.abs(z), Math.abs(sign * level.position[i] - foot.x));
  }
  if (r.legs.length !== 2 || !points.length) return { extent };
  const up: number[] = [],
    along: number[] = [];
  for (let i = -32; i <= 32; i++) {
    const s = Math.sin(i / 32),
      c = Math.cos(i / 32);
    let h = -Infinity;
    for (let n = 0; n < points.length; n += 2) h = Math.max(h, c * points[n] + s * points[n + 1]);
    up.push(h);
  }
  along[32] = 0;
  for (const d of [-1, 1])
    for (let i = 32 + d; i >= 0 && i <= 64; i += d) along[i] = along[i - d] + (d * (up[i] + up[i - d])) / 64;
  return { extent, roll: { up, along } };
}

export function chrFitSkin(r: ChrRig, f: ChrFigure) {
  for (const leg of r.legs) {
    const { extent, roll } = chrSoleProfile(r, f, leg, f.levels[0]);
    delete leg.heel;
    delete leg.toe;
    if (extent > 0) leg.halfDepth = extent + 0.006;
    leg.sole = r.bones[leg.first + 2].rest.y;
    if (roll) leg.roll = roll;
    else delete leg.roll;
    if (leg.sole < 0) throw Error("Place feet above the sole.");
  }
  chrMeasure(r);
}

// Check the source before splitting seams. A remap could otherwise hide
// an invalid index or an unused vertex with a bad weight.
function chrCheckLevel(level: ChrLevel, f: ChrFigure) {
  const n = level.position.length / 3;
  if (
    !Number.isInteger(n) ||
    !n ||
    !level.index.length ||
    level.position.some((v) => !Number.isFinite(v)) ||
    level.normal.some((v) => !Number.isFinite(v)) ||
    level.normal.length !== 3 * n ||
    level.color.length !== 3 * n ||
    level.surface.length !== n ||
    level.joint.length !== 4 * n ||
    level.weight.length !== 4 * n ||
    level.index.length % 3 ||
    level.index.some((i) => i >= n)
  )
    throw Error("Check figure attributes and triangles.");
  for (let i = 0; i < n; i++) {
    let total = 0;
    for (let j = i * 4; j < i * 4 + 4; j++) {
      total += level.weight[j];
      if (level.joint[j] >= f.joints.length && level.weight[j] > 0) throw Error("Joint outside the figure.");
    }
    if (total !== 255) throw Error("Use weights adding to 255.");
    const m = f.materials[level.surface[i]];
    if (m === undefined) throw Error("Choose a figure material.");
  }
}
function chrGeometry(level: ChrLevel, f: ChrFigure, close=false) {
  const g = new T.InstancedBufferGeometry();
  const finish=new Float32Array(level.position.length);
  for(let i=0;i<level.surface.length;i++){
    const m=f.materials[level.surface[i]];
    finish.set([m.roughness ?? 0.7, m.metalness ?? 0, m.emissive ?? 0], i * 3);
  }
  g.setIndex(new T.BufferAttribute(level.index, 1));
  g.setAttribute("position", new T.BufferAttribute(level.position, 3));
  g.setAttribute("normal", new T.BufferAttribute(level.normal, 3));
  g.setAttribute("color", new T.BufferAttribute(level.color, 3, true));
  if(close){
    const labels=f.materials.map(chrFinishId);
    g.setAttribute("chrSurfaceId",new T.BufferAttribute(Uint8Array.from(level.surface,id=>labels[id]),1));
  }
  g.setAttribute("chrSurface", new T.BufferAttribute(finish, 3));
  g.setAttribute("chrJoints", new T.BufferAttribute(level.joint, 4));
  g.setAttribute("chrWeights", new T.BufferAttribute(level.weight, 4, true));
  return g;
}

// One row per visible copy. An entire row is 32 affine transforms stored as
// four columns apiece. The sun and both eyes read the same palette.
const chrVertex = `
uniform highp sampler2D chrPalette;
attribute vec4 chrJoints;
attribute vec4 chrWeights;
attribute float chrRow;
attribute vec3 chrSurface;
varying vec3 chrFinish;
mat4 chrBone(float j) {
  ivec2 p=ivec2(4*int(j),int(chrRow));
  return mat4(texelFetch(chrPalette,p,0),texelFetch(chrPalette,p+ivec2(1,0),0),
              texelFetch(chrPalette,p+ivec2(2,0),0),texelFetch(chrPalette,p+ivec2(3,0),0));
}
`;
export class ChrSkin {
  readonly palette;
  readonly middleRoll;
  readonly meshes: T.Mesh<T.InstancedBufferGeometry, T.MeshPhongMaterial>[] = [];
  readonly data: Float32Array;
  private readonly depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking });
  private readonly material = new T.MeshPhongMaterial({ vertexColors: true });
  private readonly indices;
  private readonly inverse;
  private readonly tmp = new T.Matrix4();
  private readonly fine: T.MeshPhongMaterial[] = [];
  private count = 0;
  private furBounds?:ChrFurBounds[];
  private eye?:{x:number;y:number;z:number};
  constructor(
    readonly figure: ChrFigure,
    rig: ChrRig,
    capacity: number,
    /** Weave and fur close by. Without it the figure is drawn as it was modelled. */
    private readonly wardrobe?: ChrWardrobe,
  ) {
    const fine=this.wardrobe;
    for(const level of figure.levels)chrCheckLevel(level,figure);
    this.indices = figure.joints.map((v) => rig.bones.findIndex((b) => b.name === v.name));
    this.inverse = this.bind(rig);
    // Simplifying a shoe can move the edge touching the ground. Only the
    // difference between the two profiles is needed, independent of pivot.
    this.middleRoll = rig.legs.map((leg) => {
      if (!leg.roll || figure.levels[0] === figure.levels[1]) return;
      const { roll } = chrSoleProfile(rig, figure, leg, figure.levels[1]);
      if (!roll) return;
      for (let i = 0; i < roll.up.length; i++) {
        roll.up[i] -= leg.roll.up[i];
        roll.along[i] -= leg.roll.along[i];
      }
      return roll;
    });
    this.data = new Float32Array(16 * chrLimit * capacity);
    this.palette = new T.DataTexture(this.data, 4 * chrLimit, capacity, T.RGBAFormat, T.FloatType);
    const skin = (more?: "cloth" | "fur", shell = false) => (shader: T.WebGLProgramParametersWithUniforms) => {
      shader.uniforms.chrPalette = { value: this.palette };
      if (more==="cloth") shader.uniforms.chrSheets=fine!.sheets;
      if (more==="fur") shader.uniforms.chrHair={value:fine!.hair};
      shader.vertexShader =
        chrVertex +
        (more === "cloth" ? chrClothVertex : more === "fur" ? chrFurVertex : "") +
        shader.vertexShader
          .replace(
            "#include <skinbase_vertex>",
            `
        chrFinish=chrSurface;
        mat4 chrBlend=mat4(0.0);
        if(chrWeights.x>0.0)chrBlend+=chrBone(chrJoints.x)*chrWeights.x;
        if(chrWeights.y>0.0)chrBlend+=chrBone(chrJoints.y)*chrWeights.y;
        if(chrWeights.z>0.0)chrBlend+=chrBone(chrJoints.z)*chrWeights.z;
        if(chrWeights.w>0.0)chrBlend+=chrBone(chrJoints.w)*chrWeights.w;`,
          )
          .replace("#include <skinnormal_vertex>", "objectNormal = mat3(chrBlend)*objectNormal;")
          .replace("#include <skinning_vertex>", "transformed = (chrBlend*vec4(transformed,1.0)).xyz;")
          .replace("#include <begin_vertex>", "#include <begin_vertex>\n" + (more === "cloth" ? chrClothSet : more === "fur" ? chrFurSet.replace(/objectNormal/g, "normal") : ""));
      shader.fragmentShader =
        (shell ? "#define CHR_SKIN\n" : "") + "varying vec3 chrFinish;\n" +
        (more ? shader.fragmentShader
          .replace("#include <lights_phong_pars_fragment>", "#include <lights_phong_pars_fragment>\n" + (more === "cloth" ? chrClothPars : chrFurPars) + chrLean)
          .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\nfloat chrGain=${nearFade("figureRange","length(vViewPosition)")};\nfloat chrRough=chrFinish.x;\n` + (more === "cloth" ? chrClothMap : chrFurMap)) : shader.fragmentShader).replace(
          "#include <lights_phong_fragment>",
          `#include <lights_phong_fragment>
        material.specularColor=mix(vec3(0.045),diffuseColor.rgb,chrFinish.y);
        material.specularShininess=mix(100.0,4.0,${more ? "chrRough" : "chrFinish.x"});
        material.specularStrength=1.0-${more ? "chrRough" : "chrFinish.x"}*0.9;
        totalEmissiveRadiance+=diffuseColor.rgb*chrFinish.z;`,
        );
      if(more)figureDetail(shader,fine!.range,false);
    };
    this.material.onBeforeCompile = this.depth.onBeforeCompile = skin();
    const pelt = fine && chrPelt(figure, fine.supplied.skins), more = pelt ? "fur" : "cloth";
    const close = (shell: boolean) => {
      const m = new T.MeshPhongMaterial({ vertexColors: true, alphaToCoverage: shell });
      // How much of a point the hair covers is for the edge alone: the picture itself stays whole there.
      if (shell) Object.assign(m, { blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.ZeroFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor });
      m.name="people_"+(shell?"shell":more);
      m.onBeforeCompile = skin(more, shell);
      m.customProgramCacheKey = () => "chr-" + more + shell;
      this.fine.push(m);
      return m;
    };
    const body = fine && close(false), shell = pelt && close(true);
    const add = (level: ChrLevel, material: T.MeshPhongMaterial, extra?: Float32Array, row?: T.BufferAttribute, other?: Uint8Array) => {
      const g = chrGeometry(level, figure,!!extra);
      g.setAttribute("chrRow", row ?? new T.InstancedBufferAttribute(new Float32Array(capacity), 1).setUsage(T.DynamicDrawUsage));
      if (extra) {
        const b = new T.InterleavedBuffer(extra, pelt ? 7 : 6), part = (n: number, at: number) => new T.InterleavedBufferAttribute(b, n, at);
        if (pelt) {
          // Along, across, length, how high.
          const four = new Float32Array((extra.length / 7) * 4), way = new Float32Array((extra.length / 7) * 3);
          for (let i = 0; i < extra.length / 7; i++) {
            four.set([extra[7 * i], extra[7 * i + 1], extra[7 * i + 2], extra[7 * i + 6]], 4 * i);
            way.set(extra.subarray(7 * i + 3, 7 * i + 6), 3 * i);
          }
          g.setAttribute("chrFur", new T.BufferAttribute(four, 4));
          g.setAttribute("chrWay", new T.BufferAttribute(way, 3));
          g.setAttribute("chrOther", new T.BufferAttribute(other!, 4, true));
        } else {
          g.setAttribute("chrCloth", part(4, 0));
          g.setAttribute("chrCut", part(2, 4));
        }
      }
      const mesh = new T.Mesh(g, material);
      if(fine && extra)mesh.onBeforeRender=renderer=>fine.observe(renderer,!pelt);
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      mesh.castShadow = !row;
      mesh.customDepthMaterial = this.depth;
      this.meshes.push(mesh);
    };
    figure.levels.forEach((level, tier) => {
      if (!body || tier === 2) return add(level, this.material);
      if (pelt) return add(pelt.body[tier].level, body, pelt.body[tier].extra, undefined, pelt.body[tier].other);
      const worn = chrDress(figure, level);
      add(worn.level, body, worn.extra);
    });
    // The fur's skins stand after the three bodies, and have the same rows as the body they lie on.
    if (shell) this.furBounds=pelt.skin.map(s=>new ChrFurBounds(s));
    if (shell) pelt.skin.forEach((s, tier) => add(s.level, shell, s.extra, this.meshes[tier].geometry.attributes.chrRow as T.BufferAttribute, s.other));
    this.begin();
  }
  bind(rig: ChrRig) {
    const sign = chrTurn(this.figure);
    return this.indices.map((i) => {
      const p = rig.bones[i].rest;
      return new T.Matrix4().makeScale(sign, 1, sign).setPosition(-p.x, -p.y, -p.z);
    });
  }
  begin(eye?:{x:number;y:number;z:number}) {
    this.eye=eye;
    this.count = 0;
    for (const m of this.meshes) m.geometry.instanceCount = 0;
  }
  draw(tier: number, matrices: T.Matrix4[], delta: T.Matrix4, inverse = this.inverse) {
    const row = this.count++,
      g = this.meshes[Math.min(tier, 2)].geometry;
    g.attributes.chrRow.setX(g.instanceCount++, row);
    for (let i = 0; i < this.indices.length; i++) {
      this.tmp
        .multiplyMatrices(matrices[this.indices[i]], inverse[i])
        .premultiply(delta)
        .toArray(this.data, (row * chrLimit + i) * 16);
    }
  }
  finish() {
    this.palette.needsUpdate = true;
    for (let i = 0; i < this.meshes.length; i++) {
      const m = this.meshes[i];
      if (i > 2) {
        const body=this.meshes[i-3].geometry;
        // Rows are shared. Keep the whole draw if any copy needs hair.
        for(let k=0;k<body.instanceCount;k++){
          const row=body.attributes.chrRow.getX(k);
          if(!this.eye || this.furBounds![i-3].visible(this.eye,this.wardrobe!.range.value.x,this.data,row*chrLimit*16)){
            m.geometry.instanceCount=body.instanceCount;
            break;
          }
        }
      }
      m.visible = m.geometry.instanceCount > 0;
      m.geometry.attributes.chrRow.needsUpdate = true;
    }
  }
  dispose() {
    for (const m of this.meshes) m.geometry.dispose();
    this.palette.dispose();
    for (const m of this.fine) m.dispose();
    this.material.dispose();
    this.depth.dispose();
  }
}

// Local offsets are relative to a parent's model-space pivot. Ears, fingers,
// jaw and tail tip inherit its full turn even when their own turn is zero.
export class ChrDetails {
  private readonly offset = new T.Vector3();
  private readonly rotate = new T.Matrix4();
  private readonly angles = new T.Euler();
  solve(actor: ChrActor, matrices: T.Matrix4[]) {
    const { pose } = actor,
      { bones, legs, arms } = pose.rig;
    for (let i = 4 + 3 * (legs.length + arms.length); i < bones.length; i++) {
      const b = bones[i],
        p = bones[b.parent].rest,
        t = pose.joints[i].turn;
      const v = this.offset.set(b.rest.x - p.x, b.rest.y - p.y, b.rest.z - p.z).applyMatrix4(matrices[b.parent]);
      const a = pose.joints[i].at;
      a.x = v.x;
      a.y = v.y;
      a.z = v.z;
      matrices[i]
        .copy(matrices[b.parent])
        .setPosition(v)
        .multiply(this.rotate.makeRotationFromEuler(this.angles.set(t.x, t.y, t.z, "YXZ")));
    }
  }
}
