// Damage on the walls of a room, drawn: see damage-shapes.ts for what it is made of. One mesh for all broken places, one lid
// for them, and one thin film for dust and dirt round about. Three draws, however many there are.
//
// It takes the room's light just as the wall beside it does, so that no seam shows, and shades itself from each lamp by how
// high its own edges stand in that direction. Within three metres the depth is let go smoothly, and past that it is flat paint in the wall's own light.
import * as T from "three";
import { BEFORE_GROUND } from "./before-ground.js";
import type { CoatingShader } from "./coating-shader.js";
import { closeSlice, closeSpan, type CloseSheet } from "./close-tiles.js";
import { damageShape, looks, sectors, type Damage, type Shape } from "./damage-shapes.js";
import { reflectionGLSL } from "./local-reflection.js";
import { roomShares } from "./room-light.js";
import { CloseUp } from "./surface-close.js";

const V = T.Vector3;
/** The face's own axes in the world: to the right, up and out, as seen by somebody in front of it. */
export function faceAxes(normal: readonly [number, number, number], turn = 0) {
  const out = new V(...normal).normalize(), up = Math.abs(out.y) > .9 ? new V(0, 0, -out.y) : new V(0, 1, 0), right = new V().crossVectors(up, out).normalize();
  up.crossVectors(out, right);
  const c = Math.cos(turn), s = Math.sin(turn);
  return { right: right.clone().multiplyScalar(c).addScaledVector(up, s), up: up.clone().multiplyScalar(c).addScaledVector(right, -s), out };
}

type Lists = { position: number[]; normal: number[]; wall: number[]; lift: number[]; tone: number[]; look: number[]; rimA: number[]; rimB: number[]; index: number[]; lid: number[]; lidIndex: number[]; stain: number[]; stainTone: number[]; stainIndex: number[] };
export function damageLists(list: readonly Damage[], shapes: readonly Shape[] = list.map(damageShape)): Lists {
  const out: Lists = { position: [], normal: [], wall: [], lift: [], tone: [], look: [], rimA: [], rimB: [], index: [], lid: [], lidIndex: [], stain: [], stainTone: [], stainIndex: [] };
  const p = new V(), a = new V(), b = new V(), c = new V(), n = new V();
  for (const [k, d] of list.entries()) {
    const s = shapes[k]!, x = faceAxes(d.normal, d.turn), base = out.lift.length, lids = out.lid.length / 3, stains = out.stain.length / 3;
    const place = (u: number, v: number, off = 0) => p.set(...d.at).addScaledVector(x.right, u).addScaledVector(x.up, v).addScaledVector(x.out, off);
    for (let i = 0; i < s.lift.length; i++) {
      const u = s.flat[2 * i]!, v = s.flat[2 * i + 1]!, [e, f, g] = s.normal.slice(3 * i, 3 * i + 3) as [number, number, number];
      out.position.push(...place(u, v).toArray());
      out.normal.push(...n.set(0, 0, 0).addScaledVector(x.right, e).addScaledVector(x.up, f).addScaledVector(x.out, g).normalize().toArray());
      out.wall.push(...x.out.toArray());
      out.lift.push(s.lift[i]!);
      out.tone.push(...s.tone.slice(4 * i, 4 * i + 4));
      out.look.push(u, v, s.look[2 * i]!, s.look[2 * i + 1]!);
      out.rimA.push(...s.rim.slice(sectors * i, sectors * i + 4)); out.rimB.push(...s.rim.slice(sectors * i + 4, sectors * i + 8));
    }
    const at = (i: number, q: T.Vector3) => q.set(s.flat[2 * i]!, s.flat[2 * i + 1]!, s.lift[i]!);
    for (let i = 0; i < s.index.length; i += 3) {
      const [j, k, l] = s.index.slice(i, i + 3) as [number, number, number];
      at(j, a); at(k, b); at(l, c);
      n.crossVectors(b.sub(a), c.sub(a));
      if (n.length() < 1e-12) continue;
      // Whichever way it was put together, its front looks out of the wall. One that stands straight up looks where its light says.
      const facing = Math.abs(n.z) > .03 * n.length() ? n.z : [j, k, l].reduce((sum, m) => sum + n.x * s.normal[3 * m]! + n.y * s.normal[3 * m + 1]! + n.z * s.normal[3 * m + 2]!, 0);
      out.index.push(base + j, base + (facing < 0 ? l : k), base + (facing < 0 ? k : l));
    }
    for (let i = 0; i < s.lid.length; i += 2) out.lid.push(...place(s.lid[i]!, s.lid[i + 1]!).toArray());
    for (const i of s.lidIndex) out.lidIndex.push(lids + i);
    for (let i = 0; i < s.stain.length; i += 2) out.stain.push(...place(s.stain[i]!, s.stain[i + 1]!, .0004).toArray());
    out.stainTone.push(...s.stainTone);
    for (const i of s.stainIndex) out.stainIndex.push(stains + i);
  }
  return out;
}

const slices: Record<keyof typeof looks, CloseSheet> = { broken: "broken", brick: "brick", mortar: "mineral", steel: "metal", tile: "metal", dark: "mineral" };
const sliceOf = `float[${Object.keys(looks).length}](${(Object.keys(looks) as (keyof typeof looks)[]).map((k) => closeSlice(slices[k]) + ".").join(",")})`;

const vertexPars = `
attribute vec3 dmgWall;attribute float dmgLift;attribute vec4 dmgTone,dmgLook,dmgRimA,dmgRimB;
uniform vec4 dmgDepth;
varying vec4 vDmgTone,vDmgRimA,vDmgRimB;varying vec3 vDmgLook;varying float vDmgAmount;flat varying int vDmgKind;flat varying vec3 vDmgFace;
`;
const fragmentPars = `
varying vec4 vDmgTone,vDmgRimA,vDmgRimB;varying vec3 vDmgLook;varying float vDmgAmount;flat varying int vDmgKind;flat varying vec3 vDmgFace;
uniform highp sampler2DArray fineSheet;
uniform float dmgJoints;
uniform vec4 dmgDepth;
vec2 dmgSlope=vec2(0.);
float dmgGloss=0.;
vec3 dmgPaint=vec3(1.);
// How much of a lamp gets past the edges round about. way: to the lamp, in view space. facing: its height over the wall.
float dmgSeen(vec3 way,float facing){
  float rim[8]=float[8](vDmgRimA.x,vDmgRimA.y,vDmgRimA.z,vDmgRimA.w,vDmgRimB.x,vDmgRimB.y,vDmgRimB.z,vDmgRimB.w);
  float a=mod(atan(dot(way,closeB),dot(way,closeA))*${(4 / Math.PI).toFixed(6)}+8.,8.);
  int i=int(a)%8,j=(i+1)%8;
  float high=mix(rim[i],rim[j],fract(a));
  return mix(1.,smoothstep(high-.10,high+.10,facing),vDmgAmount);
}
`;

const close1 = (1 / closeSpan).toFixed(4);
const surface = `
  vec3 dmgSx=dFdx(-vViewPosition),dmgSy=dFdy(-vViewPosition);
  vec2 dmgPx=dFdx(vDmgLook.xy),dmgPy=dFdy(vDmgLook.xy);
  float dmgFar=length(vViewPosition),dmgDot=max(length(dmgPx),length(dmgPy));
  closeFace=normalize(vDmgFace);
  {
    // The face's own axes. On a steep edge the slopes of the flat coordinates on the screen say nothing, so by the wall.
    vec3 rx=cross(dmgSy,closeFace),ry=cross(closeFace,dmgSx);
    float det=dot(dmgSx,rx);
    if(abs(det)>1e-14){closeA=(rx*dmgPx.x+ry*dmgPy.x)/det;closeB=(rx*dmgPx.y+ry*dmgPy.y)/det;}
    closeA-=closeFace*dot(closeA,closeFace);closeB-=closeFace*dot(closeB,closeFace);
    closeA/=max(length(closeA),1e-5);closeB/=max(length(closeB),1e-5);
  }
  closeLean=1.-smoothstep(dmgDepth.y,dmgDepth.z,dmgFar);
  diffuseColor.rgb=vDmgTone.rgb*vDmgTone.a;
  vec2 dmgAt=vDmgLook.xy;
  dmgGloss=vDmgLook.z;
  if(vDmgKind==${looks.brick}){
    vec3 v=vViewPosition/dmgFar;
    float up=max(dot(v,closeFace),.08);
    vec2 s=-vec2(dot(v,closeA),dot(v,closeB))/up;
    vec4 wall=closeBricks(dmgAt,s*dmgJoints*vDmgAmount*smoothstep(.08,.3,up),dmgSlope);
    dmgAt=wall.xy;
    float joint=wall.z;
    vec4 id=closeHash(vec2(wall.w,floor(wall.w*.013)));
    vec3 fired=mix(mix(vec3(.175,.072,.047),vec3(.225,.112,.075),id.x),vec3(.085,.050,.042),smoothstep(.62,1.,id.y));
    // The side of a brick, down in the joint, has nothing but shade: the picture would run along it in streaks.
    float side=joint*(1.-joint)*4.;
    diffuseColor.rgb*=mix(fired*(.82+.4*id.z),vec3(.150,.132,.106),joint)*(1.-.45*side);
    // Render that stayed behind on some bricks and in the joints.
    float left=texture(fineSheet,vec3(dmgAt*1.7+id.xy,1.)).b+texture(fineSheet,vec3(dmgAt*4.1,1.)).b*.5;
    if(closeSheets)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.29,.26,.215)*vDmgTone.a,.10+.62*smoothstep(.70,.93,left+.10*id.w));
  }
  if(closeSheets){
    float layer=${sliceOf}[vDmgKind];
    float fine=1.-smoothstep(1.6,3.,dmgFar),near=1.-smoothstep(.0008,.0024,dmgDot);
    if(vDmgKind==${looks.tile})fine=near=0.;
    if(fine>0.){
      vec4 m=(textureGrad(fineSheet,vec3(dmgAt*2.,vDmgKind==${looks.steel}?2.:1.),dmgPx*2.,dmgPy*2.)-128./255.)*(255./127.);
      diffuseColor.rgb*=max(.3,1.+m.b*.55*fine);dmgSlope+=m.rg*.6*fine;
    }
    if(near>0.){
      vec4 m=(textureGrad(fineSheet,vec3(dmgAt*${close1},layer),dmgPx*${close1},dmgPy*${close1})-128./255.)*(255./127.)*near;
      diffuseColor.rgb*=max(.25,1.+m.b*(vDmgKind==${looks.broken}?1.05:.75));dmgSlope+=m.rg*(vDmgKind==${looks.broken}?1.5:1.);
    }
  }
  // Lit as if it were the wall, and its own colour laid on afterwards. Else a strong lamp would bleach red brick to pink.
  dmgPaint=diffuseColor.rgb/.36;
  diffuseColor.rgb=vec3(.36);
`;

/**
 * Light that is laid over a room's walls afterwards (light-pool.ts) lies exactly on them, where the lid is too, and under tiles. This
 * puts it a centimetre nearer in depth alone: it then falls on both, and stays where it was in the picture.
 */
export function overDamage(m: T.ShaderMaterial) {
  const end = "gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);";
  if (!m.vertexShader.includes(end) || m.userData.overDamage) return;
  m.userData.overDamage = true;
  m.vertexShader = m.vertexShader.replace(end, end + "vec4 over=projectionMatrix*modelViewMatrix*vec4(position+normal*.01,1.);if(over.w>.05)gl_Position.z=over.z/over.w*gl_Position.w;");
  m.needsUpdate = true;
}

/** The shapes, worked out beside the page: a third of a second of work that nobody should have to stand still for. */
export function shapesBeside(list: readonly Damage[]) {
  return new Promise<Shape[]>((done, fail) => {
    const worker = new Worker(new URL("./material-worker.js", document.baseURI), { type: "module" });
    const end = () => worker.terminate();
    worker.onerror = (e) => { e.preventDefault(); end(); fail(Error("The damage could not be worked out.")); };
    worker.onmessage = ({ data }: MessageEvent<Shape[]>) => { end(); done(data); };
    worker.postMessage({ damage: list });
  });
}

/** Three ways to see the same damage: with its depth, painted flat, or not at all. */
export const damageModes = ["shapes", "flat", "off"] as const;
export type DamageMode = (typeof damageModes)[number];

export class RoomDamage {
  readonly group = new T.Group();
  readonly uniforms = {
    /** How much depth, then the metres from the eye at which it starts to go and is gone. */
    dmgDepth: { value: new T.Vector4(1, 1.8, 3, 0) },
    /** Depth of the joints between the bricks, worked out for each pixel. */
    dmgJoints: { value: 1 },
    dmgShine: { value: 1 },
  };
  readonly triangles: { broken: number; lid: number; stain: number };
  private how: DamageMode = "shapes";
  private readonly meshes: T.Mesh[];
  constructor(readonly list: readonly Damage[], coat: CoatingShader, shapes?: readonly Shape[]) {
    const all = damageLists(list, shapes), set = (g: T.BufferGeometry, name: string, values: number[], size: number) => g.setAttribute(name, new T.Float32BufferAttribute(values, size));
    const g = new T.BufferGeometry();
    set(g, "position", all.position, 3); set(g, "normal", all.normal, 3); set(g, "dmgWall", all.wall, 3); set(g, "dmgLift", all.lift, 1);
    set(g, "dmgTone", all.tone, 4); set(g, "dmgLook", all.look, 4); set(g, "dmgRimA", all.rimA, 4); set(g, "dmgRimB", all.rimB, 4);
    g.setIndex(all.index);
    const lidShape = new T.BufferGeometry();
    set(lidShape, "position", all.lid, 3); lidShape.setIndex(all.lidIndex);
    const film = new T.BufferGeometry();
    set(film, "position", all.stain, 3); set(film, "tone", all.stainTone, 3); film.setIndex(all.stainIndex);
    this.triangles = { broken: all.index.length / 3, lid: all.lidIndex.length / 3, stain: all.stainIndex.length / 3 };
    const broken = new T.Mesh(g, this.material(coat)), lid = new T.Mesh(lidShape, new T.MeshBasicMaterial({ colorWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }));
    const stain = new T.Mesh(film, this.film(coat));
    // What is broken first, then the lid over it, and only then the wall, which finds the place taken.
    broken.renderOrder = BEFORE_GROUND - .2; lid.renderOrder = BEFORE_GROUND - .1; stain.renderOrder = 1;
    broken.receiveShadow = true;
    broken.name = "forge-damage"; lid.name = "forge-damage-lid"; stain.name = "forge-damage-dust";
    this.meshes = [broken, lid, stain];
    for (const m of this.meshes) { m.raycast = () => {}; m.userData.nswpNoHit = true; m.geometry.computeBoundingSphere(); this.group.add(m); }
    this.group.name = "forge-room-damage";
  }
  get mode() { return this.how; }
  set mode(how: DamageMode) { this.how = how; this.group.visible = how !== "off"; this.uniforms.dmgDepth.value.x = how === "shapes" ? 1 : 0; }

  private material(coat: CoatingShader) {
    const m = new T.MeshLambertMaterial({ side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -.5, polygonOffsetUnits: -1 }), fine = coat.fine!;
    m.customProgramCacheKey = () => "forge-damage";
    m.onBeforeCompile = (shader) => {
      coat.shade.bind(shader, undefined, "traced");
      const probe = coat.reflection;
      Object.assign(shader.uniforms, fine.uniforms, fine.close.uniforms, probe?.uniforms, this.uniforms);
      const from = "roomP=position;\n       contactP=position+normal*.32;";
      if (!shader.vertexShader.includes(from)) throw Error("The shade's place on a surface has changed.");
      shader.vertexShader = vertexPars + shader.vertexShader
        .replace(from, `roomP=position+dmgWall*max(0.,dmgLift);contactP=roomP+dmgWall*.32;${roomShares ? "fgSharePlane(position,dmgWall);" : ""}`)
        .replace("#include <begin_vertex>", `#include <begin_vertex>
          vDmgAmount=dmgDepth.x*(1.-smoothstep(dmgDepth.y,dmgDepth.z,distance((modelMatrix*vec4(position,1.)).xyz,cameraPosition)));
          transformed+=dmgWall*(dmgLift<0.?dmgLift*vDmgAmount:dmgLift);
          vDmgTone=dmgTone;vDmgRimA=dmgRimA;vDmgRimB=dmgRimB;vDmgLook=dmgLook.xyw;vDmgKind=int(dmgLook.z+.5);vDmgFace=normalMatrix*dmgWall;`);
      shader.fragmentShader = "#define FG_DAMAGE\n" + CloseUp.pars + fragmentPars + (probe ? reflectionGLSL + "\nuniform float dmgShine;\n" : "") + shader.fragmentShader
        .replace("#include <color_fragment>", "#include <color_fragment>\n" + surface)
        .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nnormal=normalize(normal-dmgSlope.x*closeA-dmgSlope.y*closeB);");
      fine.close.lean(shader);
      if (probe) shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", `
        if(dmgGloss>0.){
          vec3 v=normalize(vViewPosition);
          float edge=1.-clamp(dot(v,normal),0.,1.),mirror=dmgGloss*dmgShine*(.10+.90*edge*edge*edge*edge);
          vec3 seen=localReflection(vViewPosition,normal,.06,outgoingLight,outgoingLight);
          outgoingLight=mix(outgoingLight,seen,mirror);
          #if NUM_POINT_LIGHTS > 0
          // Only where the wall itself gets light: a lamp round the corner makes no glint.
          vec3 glint=vec3(0.);
          float lit=smoothstep(.01,.09,dot(reflectedLight.directDiffuse,vec3(.333)));
          for(int i=0;i<NUM_POINT_LIGHTS;i++){
            vec3 way=pointLights[i].position-geometryPosition;
            float away=length(way);
            vec3 half1=normalize(way/away+v);
            float shine=pow(max(0.,dot(normal,half1)),2600.);
            glint+=pointLights[i].color*(getDistanceAttenuation(away,pointLights[i].distance,pointLights[i].decay)*shine);
          }
          // Light on light runs up to white instead of being cut off there.
          outgoingLight+=(1.-min(outgoingLight,vec3(1.)))*(1.-exp(-glint*.35))*lit*dmgGloss*dmgShine;
          #endif
        }
        #include <opaque_fragment>`);
    };
    return m;
  }

  /** Dust and dirt round about: twice what is there, times this. Half is nothing. In the picture's own numbers, not in light. */
  private film(coat: CoatingShader) {
    const fine = coat.fine!;
    return new T.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false, fog: false, blending: T.CustomBlending, blendSrc: T.DstColorFactor, blendDst: T.SrcColorFactor,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6,
      uniforms: { fineSheet: fine.uniforms.fineSheet, closeSheets: fine.close.uniforms.closeSheets },
      vertexShader: "attribute vec3 tone;varying vec3 vTone,vAt;void main(){vTone=tone;vAt=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader: `uniform highp sampler2DArray fineSheet;uniform bool closeSheets;varying vec3 vTone,vAt;
void main(){
  vec3 tone=vTone-.5;
  if(closeSheets)tone*=1.+5.*(texture(fineSheet,vec3(vAt.xy+vAt.zy*vec2(1.,.3),1.)*vec3(2.3,2.3,1.)).b-.5);
  gl_FragColor=vec4(.5+tone,1.);
}`,
    });
  }
  dispose() { this.group.removeFromParent(); for (const m of this.meshes) { m.geometry.dispose(); (m.material as T.Material).dispose(); } }
}
