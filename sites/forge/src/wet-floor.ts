// A film of water on a floor: darker stone, and what stands and hangs in the room lying upside down in it. The room comes
// from the picture that Forge takes of it once (room-capture.ts) and keeps. That one is 64 points wide, so a lamp in it is a
// smudge: long bulbs and lamps are worked out for each pixel instead, as a line or a point, and are as sharp as the water.
//
// It is one sheet over the floor, blended, and has four picture reads of its own at most. The floor's own shader knows nothing of it.
import { torchSpot } from "./flashlight.js";
import * as T from "three";
import type { CoatingShader } from "./coating-shader.js";
import { reflectionGLSL } from "./local-reflection.js";

export type Puddle = { at: readonly [x: number, y: number, z: number]; size: readonly [number, number]; turn?: number; seed: number };
/** A lamp to be seen in the water: from one end to the other, and as thick as this. */
export type Glow = { from: T.Vector3; to: T.Vector3; thick: number; color: T.Color; strength: number };
export const wetModes = ["full", "light", "off"] as const;
export type WetMode = (typeof wetModes)[number];
const most = 3;

export class WetFloor {
  readonly mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>;
  private readonly own = {
    wetRoom: { value: true },
    wetCount: { value: 0 },
    wetFrom: { value: Array.from({ length: most }, () => new T.Vector4()) },
    wetTo: { value: Array.from({ length: most }, () => new T.Vector4()) },
    wetColor: { value: Array.from({ length: most }, () => new T.Vector4()) },
  };
  constructor(puddles: readonly Puddle[], coat: CoatingShader) {
    const at: number[] = [], shape: number[] = [], index: number[] = [];
    puddles.forEach((p, k) => {
      const c = Math.cos(p.turn ?? 0), s = Math.sin(p.turn ?? 0);
      for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
        const u = x * p.size[0] * .62, v = z * p.size[1] * .62;
        at.push(p.at[0] + u * c + v * s, p.at[1], p.at[2] - u * s + v * c);
        shape.push(x * 1.24, z * 1.24, p.seed);
      }
      index.push(4 * k, 4 * k + 2, 4 * k + 1, 4 * k, 4 * k + 3, 4 * k + 2);
    });
    const g = new T.BufferGeometry(), fine = coat.fine!, probe = coat.reflection!;
    g.setAttribute("position", new T.Float32BufferAttribute(at, 3));
    g.setAttribute("shape", new T.Float32BufferAttribute(shape, 3));
    g.setIndex(index);
    const m = new T.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false, fog: false, premultipliedAlpha: true,
      blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8,
      uniforms: { ...probe.uniforms, ...this.own, fineSheet: fine.uniforms.fineSheet, closeSheets: fine.close.uniforms.closeSheets },
      vertexShader: `attribute vec3 shape;varying vec3 vShape,vAt,vViewPosition;varying vec3 vUp;
void main(){
  vShape=shape;vAt=position;vUp=normalMatrix*vec3(0.,1.,0.);
  vec4 mv=modelViewMatrix*vec4(position,1.);
  vViewPosition=-mv.xyz;
  gl_Position=projectionMatrix*mv;
}`,
      fragmentShader: `#include <common>
${reflectionGLSL}
varying vec3 vShape,vAt,vViewPosition,vUp;
uniform highp sampler2DArray fineSheet;
uniform bool closeSheets,wetRoom;
uniform int wetCount;
uniform vec4 wetFrom[${most}],wetTo[${most}],wetColor[${most}];
void main(){
  vec2 q=vShape.xy,p=vAt.xz;
  float edge=1.-dot(q,q);
  if(edge<-.45)discard;
  vec4 slow=closeSheets?texture(fineSheet,vec3(p*.23+vShape.z*.37,1.)):vec4(.5);
  vec4 grain=closeSheets?texture(fineSheet,vec3(p*1.9,1.)):vec4(.5);
  // The stone drinks at the edge. In the middle the water stands over it.
  float lies=edge+(slow.b-.5)*3.4+(grain.b-.5)*.5;
  float damp=smoothstep(-.12,.16,lies),water=smoothstep(.16,.34,lies);
  if(damp<=0.)discard;
  vec3 v=normalize(vViewPosition),n=normalize(vUp);
  float nv=max(0.,dot(n,v)),bent=1.-nv,mirror=.40+.60*bent*bent*bent; // Far more than water gives from above, which is a fiftieth: in a dim room nobody would see that.
  // Skin of the water: next to flat, higher where it meets the stone.
  vec2 lean=(slow.rg-.5)*.022*water+(grain.rg-.5)*mix(.35,.004,water);
  vec3 eye=(roomInverse*vec4(cameraPosition,1.)).xyz,way=normalize(vAt-eye),up=normalize(vec3(-lean.x,1.,-lean.y));
  vec3 out1=reflect(way,up);
  out1.y=abs(out1.y);
  vec3 seen=vec3(.10,.09,.075);
  if(wetRoom)seen=localReflection(vViewPosition,normalize(n+(viewMatrix*vec4(-lean.x,0.,-lean.y,0.)).xyz),mix(.55,.02,water),seen,seen);
  vec3 lamps=vec3(0.);
  float soft=mix(.16,.006,water);
  for(int i=0;i<${most};i++){
    if(i>=wetCount)break;
    // Where the ray and the bulb's axis come nearest to each other.
    vec3 a=wetFrom[i].xyz-vAt,d=wetTo[i].xyz-wetFrom[i].xyz;
    float dd=max(dot(d,d),1e-6),b=dot(out1,d),c=dot(out1,a),e=dot(d,a),k=dd-b*b;
    float t=clamp(k>1e-6?(b*c-e)/k:0.,0.,1.),s=max(0.,dot(a+d*t,out1));
    float gap=length(a+d*t-out1*s),wide=wetFrom[i].w+soft*s;
    lamps+=wetColor[i].rgb*(wetFrom[i].w/wide)*(smoothstep(wide*1.25,wide*.8,gap)+.10*exp(-gap/(wide*2.5)));
  }
  float shine=mix(.22,1.,water)*damp;
  // The picture is blended in the numbers of the screen, so that is where the mirror's share is taken.
  vec3 there=sRGBTransferOETF(vec4(min(seen,vec3(1.)),1.)).rgb*mirror+(1.-exp(-lamps*mirror*.55));
  gl_FragColor=vec4(there*shine,damp*mix(.30,.42,water)+mirror*shine*.62);
}`,
    });
    this.mesh = new T.Mesh(g, m);
    this.mesh.name = "forge-wet-floor";
    this.mesh.renderOrder = 2;
    // The round light of a held lamp on the wall ahead is seen in the water like any other.
    let spot = false;
    this.mesh.onBeforeRender = () => { const s = torchSpot.find?.(); if (s || spot) this.show(s ? [...this.lit, s] : this.lit); spot = !!s; };
    this.mesh.raycast = () => {};
    this.mesh.userData.nswpNoHit = true;
    g.computeBoundingSphere();
  }
  private lit: readonly Glow[] = [];
  private how: WetMode = "full";
  get mode() { return this.how; }
  /** `light`: only the lamps, without the room. */
  set mode(how: WetMode) { this.how = how; this.mesh.visible = how !== "off"; this.own.wetRoom.value = how === "full"; }
  /** Once a frame: a lamp may flicker, or be turned down. */
  glows(list: readonly Glow[]) { this.lit = list; this.show(list); }
  private show(list: readonly Glow[]) {
    this.own.wetCount.value = Math.min(most, list.length);
    list.slice(0, most).forEach((g, i) => {
      this.own.wetFrom.value[i]!.set(g.from.x, g.from.y, g.from.z, g.thick);
      this.own.wetTo.value[i]!.set(g.to.x, g.to.y, g.to.z, 0);
      this.own.wetColor.value[i]!.set(g.color.r * g.strength, g.color.g * g.strength, g.color.b * g.strength, 1);
    });
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
