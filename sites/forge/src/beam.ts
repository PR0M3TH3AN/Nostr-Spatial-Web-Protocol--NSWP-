// A beam one can see in the air, with dust in it. Three kinds: a spotlight's round cone, a tube light, which shines from its
// whole length as a wedge, and a shaft, the light that falls through a window.
//
// It is one see-through volume, added to the picture. For each pixel the shader works out where the eye's ray enters and
// leaves the volume and how much light lies between, so there is no shell to see, nothing pops when somebody walks in, and
// it ends softly at the walls of its room. Nothing is read back from the picture, which a headset is slow at. It costs what
// it covers: a beam that fills the view is the expensive one, and `steps` is what each of its pixels costs.
//
// Things in the room hide a beam behind them. A thing inside one doesn't cut it: the light in the air goes on to the wall.
import * as T from "three";
import { maskTexture, type Mask } from "./light-masks.js";
import { quality as trials } from "./quality-trials.js";
import { questBudget } from "./quest-budget.js";

/** Beams are on a layer of their own, which the visitor's camera has to be given. A shadow map or a reflection that draws the whole scene in one material doesn't see them. */
export const LIGHT_LAYER = 12;
export const qualities = ["full", "light", "off"] as const;
/** `light` is the cheaper version: one look into the beam for each pixel, without the mask, and a third of the dust. */
export type Quality = (typeof qualities)[number];
const STEPS = { full: 7, light: 1 } as const;
export const DUST = { full: 900, light: 300 } as const;

/** Metres, in the model's own space. `from`: where the light comes from (the lens, or the middle of the window). `along`: where it goes. */
export type BeamShape =
  | { kind: "cone"; from: T.Vector3; along: T.Vector3; up?: T.Vector3; /** Radius of the lens. */ lens: number; /** Half the angle, radians. */ angle: number; length: number }
  /** A tube light: a fluorescent tube, a strip, a slot. `half` runs from its middle to one end. `angle`: how far it opens to each side, and `ends`: past its ends. */
  | { kind: "tube"; from: T.Vector3; along: T.Vector3; half: T.Vector3; /** Half its thickness. */ thick: number; angle: number; ends: number; length: number }
  | { kind: "shaft"; from: T.Vector3; along: T.Vector3; /** Half the window, across and up. */ across: T.Vector3; up: T.Vector3; length: number };
export type BeamLook = {
  color: number;
  /** How bright the air is where the light is strongest. */
  air: number;
  /** How bright a speck is. */
  dust: number;
  /** 0: a hard edge. 1: soft from the middle on. */
  soft: number;
  mask: Mask;
};

/** What the beam, its dust and its patch on the walls all know. */
export class BeamLight {
  /** From the model's space into the beam's: across, up, and metres along. For a cone, metres from where its sides would meet. */
  readonly into = new T.Matrix4();
  readonly outOf = new T.Matrix4();
  /** Along the beam: where it starts and ends. A cone's spread for each metre, or 0 for a shaft. */
  readonly start: number; readonly end: number; readonly spread: number;
  /** How wide a tube's or a window's light is: across at its start and for each metre, then up. */
  readonly wide = new T.Vector4(1, 0, 1, 0);
  readonly uniforms: Record<string, T.IUniform>;
  constructor(readonly shape: BeamShape, readonly look: BeamLook, /** The inside of the room it shines in. */ readonly room: T.Box3) {
    const z = shape.along.clone().normalize();
    if (shape.kind === "cone") {
      this.spread = Math.tan(shape.angle);
      this.start = shape.lens / this.spread;
      this.end = this.start + shape.length;
      const x = new T.Vector3().crossVectors(shape.up ?? (Math.abs(z.y) > .95 ? new T.Vector3(0, 0, 1) : new T.Vector3(0, 1, 0)), z).normalize();
      this.outOf.makeBasis(x, new T.Vector3().crossVectors(z, x), z).setPosition(shape.from.clone().addScaledVector(z, -this.start));
    } else if (shape.kind === "tube") {
      this.spread = 0; this.start = 0; this.end = shape.length;
      const x = shape.half.clone().normalize();
      this.wide.set(shape.half.length(), Math.tan(shape.ends), shape.thick, Math.tan(shape.angle));
      this.outOf.makeBasis(x, new T.Vector3().crossVectors(z, x).normalize(), z).setPosition(shape.from);
    } else {
      this.spread = 0; this.start = 0; this.end = shape.length;
      this.outOf.makeBasis(shape.across, shape.up, z).setPosition(shape.from);
    }
    this.into.copy(this.outOf).invert();
    this.uniforms = {
      beamInto: { value: this.into },
      beamSpan: { value: new T.Vector4(this.start, this.end, this.spread, look.soft) },
      beamWide: { value: this.wide },
      // A tube's light thins out on its way, but not as quickly as a spotlight's.
      beamThin: { value: shape.kind === "tube" ? 1 : 0 },
      beamColor: { value: new T.Color(look.color).convertLinearToSRGB() },
      beamGain: { value: 1 },
      beamMask: { value: maskTexture(look.mask) },
      // Where the mask has been moved to, for leaves in the wind.
      beamSway: { value: new T.Vector2() },
      beamLow: { value: room.min }, beamHigh: { value: room.max },
    };
  }
  /** How far along the light has gone at a point, and how far off its middle: 1 is the edge. */
  at(p: T.Vector3, out = new T.Vector3()) {
    out.copy(p).applyMatrix4(this.into);
    if (this.spread) { const r = Math.max(1e-4, out.z * this.spread); out.x /= r; out.y /= r; }
    else { const w = this.wide, z = Math.max(0, out.z); out.x /= w.x + z * w.y; out.y /= w.z + z * w.w; }
    return out;
  }
  /** Whether `p` is in the beam or within `margin` metres of it. */
  near(p: T.Vector3, margin: number) {
    const q = this.at(p, scratch);
    if (q.z < this.start - margin || q.z > this.end + margin) return false;
    if (this.spread) return Math.hypot(q.x, q.y) < 1 + margin / Math.max(.05, q.z * this.spread * Math.cos(Math.atan(this.spread)));
    const e = this.outOf.elements, w = this.wide, z = Math.max(0, q.z), room = margin * 1.5;
    return Math.abs(q.x) < 1 + room / (Math.hypot(e[0]!, e[1]!, e[2]!) * (w.x + z * w.y)) && Math.abs(q.y) < 1 + room / (Math.hypot(e[4]!, e[5]!, e[6]!) * (w.z + z * w.w));
  }
}
const scratch = new T.Vector3(), scratch2 = new T.Vector3();

/** How much light goes through a place in the beam. Shared by the air, the dust and the patch where it lands. */
const airPars = `
uniform mat4 beamInto;
uniform vec4 beamSpan,beamWide;
uniform vec3 beamColor;
uniform float beamGain,beamThin;
uniform sampler2D beamMask;
uniform vec2 beamSway;
uniform vec3 beamLow,beamHigh;
// Across and up from -1 to 1, and metres along.
const int CONE=0,TUBE=1,SHAFT=2;
vec3 beamPlace(vec3 q,int kind){
  if(kind==CONE)q.xy/=max(1e-4,q.z*beamSpan.z);
  else ${questBudget?"if(kind==TUBE) ":""}q.xy/=beamWide.xz+beamWide.yw*max(0.,q.z);
  return q;
}
float beamEdge(vec3 q,int kind){
  if(kind==CONE)return 1.-smoothstep(1.-beamSpan.w,1.,length(q.xy));
  // Brightest right under the tube and nothing at the sides, while its ends stay much as bright as its middle.
  if(kind==TUBE){
    float side=1.-min(1.,q.y*q.y);
    return side*side*(1.-smoothstep(1.-beamSpan.w,1.,abs(q.x)));
  }
  // A window's light blurs with every metre.
  vec2 e=1.-smoothstep(vec2(1.-min(.9,beamSpan.w*(.12+.5*q.z))),vec2(1.),abs(q.xy));
  return e.x*e.y;
}
// The same light on a circle that grows, and air that lets a little less of it through with every metre.
float beamReach(float z,int kind){
  float near=kind==CONE ? pow(beamSpan.x/max(z,beamSpan.x),.85) : kind==TUBE ? .5/(.5+z) : exp(-.28*z);
  return near*(1.-smoothstep(mix(beamSpan.x,beamSpan.y,.55),beamSpan.y,z));
}
float beamMasked(vec3 q,float blur){
  return textureLod(beamMask,(q.xy+beamSway)*.5+.5,blur).r;
}
`;

// Dust and wall patches sample just once.
export const beamPars = airPars + `
int beamKind(){return beamSpan.z>0.?CONE:beamThin>0.?TUBE:SHAFT;}
vec3 beamPlace(vec3 q){return beamPlace(q,beamKind());}
float beamEdge(vec3 q){return beamEdge(q,beamKind());}
float beamReach(float z){return beamReach(z,beamKind());}
`;

const wholeQuad = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0];
const off = () => {};
function aside<M extends T.Mesh>(mesh: M, name: string, order: number) {
  mesh.name = name;
  mesh.layers.set(LIGHT_LAYER);
  mesh.renderOrder = order;
  mesh.raycast = off;
  mesh.userData.nswpNoHit = true;
  return mesh;
}
// Laid over the picture as light on a photograph: the brighter the wall behind, the less is added, so nothing burns out white.
const added = { transparent: true, depthWrite: false, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneMinusDstColorFactor, blendDst: T.OneFactor, toneMapped: false, fog: false } as const;

/** The volume's outside, with room for the straight sides of a round beam. */
function hull(light: BeamLight) {
  const { start, end, spread } = light, n = spread ? 20 : 4, points: number[] = [], index: number[] = [];
  for (const z of [start, end]) for (let i = 0; i < n; i++) {
    const a = ((i + .5) / n) * 2 * Math.PI, r = (spread ? z * spread : 1) / Math.cos(Math.PI / n), w = light.wide;
    points.push(...scratch2.set(r * Math.cos(a) * (w.x + z * w.y), r * Math.sin(a) * (w.z + z * w.w), z).applyMatrix4(light.outOf).toArray());
  }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; index.push(i, j, j + n, i, j + n, i + n); }
  for (let i = 1; i < n - 1; i++) index.push(0, i + 1, i, n, n + i, n + i + 1);
  if (light.outOf.determinant() < 0) index.reverse();
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  g.setIndex(index);
  g.computeBoundingSphere();
  return g;
}

// RoomView sees the model while the shafts live below its atmosphere group.
// Keep the registration local to this model and out of serialized userData.
export const roomBeams=new WeakMap<T.Object3D,readonly Beam[]>();

export class Beam {
  readonly bounds:T.Box3;
  private dustQuality:Quality="full";
  private readonly retained={value:new T.Vector2(300,0)};
  readonly group = new T.Group();
  readonly air: T.Mesh<T.BufferGeometry, T.ShaderMaterial>;
  readonly dust: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>;
  private readonly time = { value: 0 };
  private readonly lines = { value: 1 };
  private quality: Quality = "full";
  constructor(readonly light: BeamLight) {
    this.group.name = "forge-beam";
    const air = new T.ShaderMaterial({
      ...added,
      defines: { STEPS: STEPS.full },
      uniforms: { ...light.uniforms, airGain: { value: light.look.air }, clock: this.time },
      vertexShader: `varying vec3 spot;varying vec3 eye;
${questBudget?"uniform mat4 beamInto; flat out vec3 beamOrigin;":""}
void main(){
  spot=position;
  // The eye that this picture is for, in the model's space.
  eye=(inverse(modelViewMatrix)*vec4(0.,0.,0.,1.)).xyz;
  ${questBudget?"beamOrigin=(beamInto*vec4(eye,1.)).xyz;":""}
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`,
      fragmentShader: airPars + `
varying vec3 spot;varying vec3 eye;
${questBudget?"flat in vec3 beamOrigin;":""}
uniform float airGain,clock;
// One uniform branch per ray. Constant arguments let the compiler specialize
// the sample loop for each shape without adding shader programs.
float beamSum(vec3 o,vec3 d,float t0,float part,int kind){
  float sum=0.;
  for(int i=0;i<STEPS;i++){
    vec3 q=beamPlace(o+d*(t0+(float(i)+.5)*part),kind);
    float light=beamEdge(q,kind)*beamReach(q.z,kind);
    #if STEPS > 1
    // The mask is looked at softly: few looks into a sharp one would show as slices.
    light*=beamMasked(q,2.2);
    #endif
    sum+=light;
  }
  return sum;
}
void main(){
  vec3 ray=normalize(spot-eye);
  // Metres along the ray stay metres in the beam, even through a window's slanted shape.
  vec3 o=${questBudget?"beamOrigin":"(beamInto*vec4(eye,1.)).xyz"},d=mat3(beamInto)*ray;
  // The room's walls, floor and ceiling.
  vec3 turn=1./(ray+vec3(1e-6)),a=(beamLow-eye)*turn,b=(beamHigh-eye)*turn,lo=min(a,b),hi=max(a,b);
  float t0=max(.04,max(lo.x,max(lo.y,lo.z))),t1=min(hi.x,min(hi.y,hi.z));
  // Its two ends.
  float along=abs(d.z)<1e-5?1e-5:d.z;
  float e0=(beamSpan.x-o.z)/along,e1=(beamSpan.y-o.z)/along;
  t0=max(t0,min(e0,e1));t1=min(t1,max(e0,e1));
  if(beamSpan.z>0.){
    float k=beamSpan.z*beamSpan.z;
    float A=dot(d.xy,d.xy)-k*d.z*d.z,B=dot(o.xy,d.xy)-k*o.z*d.z,C=dot(o.xy,o.xy)-k*o.z*o.z;
    float D=B*B-A*C;
    if(abs(A)<1e-6)A=1e-6;
    if(D<=0.){if(A>0.)t1=-1.;}
    else{
      float s=sqrt(D),r0=(-B-s)/A,r1=(-B+s)/A,first=min(r0,r1),last=max(r0,r1);
      if(A>0.){t0=max(t0,first);t1=min(t1,last);}
      else if(d.z>0.)t0=max(t0,last);
      else t1=min(t1,first);
    }
  }else{
    // Four flat sides, which may open outwards.
    vec4 slope=vec4(d.xy,-d.xy)-beamWide.ywyw*d.z,over=vec4(o.xy,-o.xy)-beamWide.xzxz-beamWide.ywyw*o.z;
    ${questBudget?`// Intersect all four sides without four divergent branches.
    vec4 s=mix(slope,vec4(1e-6),lessThan(abs(slope),vec4(1e-6)));
    vec4 t=-over/s;
    bvec4 exitSide=greaterThan(s,vec4(0.));
    vec4 first=mix(t,vec4(t0),exitSide),last=mix(vec4(t1),t,exitSide);
    t0=max(t0,max(max(first.x,first.y),max(first.z,first.w)));
    t1=min(t1,min(min(last.x,last.y),min(last.z,last.w)));`:`
    for(int i=0;i<4;i++){
      float s=abs(slope[i])<1e-6?1e-6:slope[i],t=-over[i]/s;
      if(s>0.)t1=min(t1,t);else t0=max(t0,t);
    }`}
  }
  float width=t1-t0;
  if(width<=0.){gl_FragColor=vec4(0.);return;}
  float part=width/float(STEPS),sum;
  if(beamSpan.z>0.)sum=beamSum(o,d,t0,part,CONE);
  else if(beamThin>0.)sum=beamSum(o,d,t0,part,TUBE);
  else sum=beamSum(o,d,t0,part,SHAFT);
  #if STEPS == 1
  // One look in the middle sees the brightest part. The rest of the way is dimmer.
  sum*=.5;
  #endif
  // Outside the lit part of the hull the additive colour and its dither are both zero.
  if(sum==0.){gl_FragColor=vec4(0.,0.,0.,1.);return;}
  // Slow drifts of thicker air, three waves and no texture.
  vec3 m=eye+ray*(t0+.5*width);
  float drift=1.+.13*sin(m.x*2.3+m.y*1.1+clock*.21)+.11*sin(m.z*3.1-m.y*2.7-clock*.17)+.07*sin(m.x*5.3-m.z*4.1+clock*.31);
  // Dust throws light forwards: looking towards the lamp it is brighter.
  float facing=.5-.5*d.z/length(d);
  float shine=.74+.5*facing*facing*facing;
  vec3 c=beamColor*(1.-exp(-airGain*beamGain*shine*drift*sum*part));
  // Half a step of the screen's own, so that a dark room shows no bands.
  float grain=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
  gl_FragColor=vec4(max(vec3(0.),c+grain/255.*step(.0005,c.r+c.g+c.b)),1.);
}`,
    });
    this.air = aside(new T.Mesh(hull(light), air), "forge-beam-air", 5);
    this.bounds=new T.Box3().setFromBufferAttribute(this.air.geometry.getAttribute("position") as T.BufferAttribute).intersect(light.room);
    this.dust = this.specks();
    this.group.add(this.air, this.dust);
  }

  private specks() {
    const { light } = this, box = this.bounds;
    const g = new T.InstancedBufferGeometry(), seeds = new Float32Array(DUST.full * 4);
    // The same dust for everybody. Consecutive specks never lie side by side.
    for (let i = 0; i < DUST.full; i++) for (let k = 0; k < 4; k++) seeds[4 * i + k] = (((i + 1) * [.8191725134, .6710436067, .5497004779, .4502995221][k]!) % 1 + 1) % 1;
    g.setAttribute("position", new T.Float32BufferAttribute(wholeQuad, 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute("seed", new T.InstancedBufferAttribute(seeds, 4));
    g.instanceCount = DUST.full;
    g.boundingSphere = box.getBoundingSphere(new T.Sphere());
    const material = new T.ShaderMaterial({
      ...added,
      uniforms: { ...light.uniforms, dustLow: { value: box.min }, dustSize: { value: box.getSize(new T.Vector3()) }, dustGain: { value: light.look.dust }, clock: this.time, lines: this.lines, retained:this.retained },
      vertexShader: beamPars + `
attribute vec4 seed;
uniform vec3 dustLow,dustSize;
uniform float dustGain,clock,lines;
${trials.dust?"uniform vec2 retained;":""}
varying vec2 corner;varying float shine;
void main(){
  corner=position.xy;
  // Sinks a centimetre or so a second, and wanders.
  vec3 turn=6.2831853*seed.wxy;
  vec3 way=vec3(.35*sin(clock*.05+turn.x),-.6-seed.w,.35*sin(clock*.043+turn.y))*.012*clock;
  vec3 p=dustLow+fract(seed.xyz+way/dustSize)*dustSize;
  p+=.05*vec3(sin(clock*(.31+.3*seed.x)+turn.x),.6*sin(clock*(.23+.3*seed.y)+turn.y),sin(clock*(.27+.3*seed.z)+turn.z));
  vec3 q=(beamInto*vec4(p,1.)).xyz;
  float light=0.;
  if(q.z>beamSpan.x && q.z<beamSpan.y && all(greaterThan(p,beamLow)) && all(lessThan(p,beamHigh))){
    q=beamPlace(q);
    light=beamEdge(q)*beamReach(q.z)*beamMasked(q,1.);
  }
  // Flakes turn over and catch the light.
  float flash=.5+.5*sin(clock*(.6+1.7*seed.w)+turn.z*3.);
  light*=.35+.9*flash*flash;
  vec4 at=modelViewMatrix*vec4(p,1.);
  float far=max(.01,-at.z);
  // One and a half to five millimetres, drawn larger than dust is, as a camera out of focus would. Never thinner than the screen can hold still: then it is dimmer instead.
  float radius=mix(.0006,.0019,seed.w*seed.w*seed.w)*2.6;
  float least=1.35*2.*far/(lines*projectionMatrix[1][1]);
  float size=max(radius,least);
  shine=dustGain*beamGain*light*min(1.,.25+radius/size)*smoothstep(.12,.4,far);
  gl_Position=projectionMatrix*at;
  gl_Position.xy+=corner*size*vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
  // Out of the light there is no speck, and nothing to draw.
  ${trials.dust?`// Retire the tail in seed order, sharing the fade and brightness across eyes.
  if(retained.x<300.){
    float fade=1.-smoothstep(retained.x-retained.y,retained.x+retained.y,float(gl_InstanceID)+.5);
    shine*=fade*(300./retained.x);
  }`:""}
  if(shine<.012)gl_Position=vec4(2.,2.,2.,1.);
}`,
      fragmentShader: `uniform vec3 beamColor;varying vec2 corner;varying float shine;
void main(){
  float r=dot(corner,corner);
  float c=shine*max(0.,1.-r);
  gl_FragColor=vec4(mix(beamColor,vec3(1.),.35)*min(1.,c),1.);
}`,
    });
    const mesh = aside(new T.Mesh(g, material), "forge-beam-dust", 6);
    mesh.onBeforeRender = (renderer, _scene, camera) => {
      const view = (camera as T.PerspectiveCamera & { viewport?: T.Vector4 }).viewport;
      const lines = view?.w || renderer.getDrawingBufferSize(size).y;
      if (this.lines.value === lines) return;
      this.lines.value = lines;
      material.uniformsNeedUpdate = true;
    };
    return mesh;
  }

  set(quality: Quality, dust = quality) {
    this.air.visible = quality !== "off";
    this.dustQuality=dust;
    this.dust.visible = dust !== "off";
    if (dust !== "off") this.dust.geometry.instanceCount = DUST[dust];
    if (quality === "off" || quality === this.quality) return;
    this.quality = quality;
    this.air.material.defines.STEPS = STEPS[quality];
    this.air.material.needsUpdate = true;
  }
  /** Once a frame. `eye` in the model's space, `gain` how bright its lamp is now, `seconds` a clock that stands still for a visitor who wants no motion, `haze` how thick the air is: how much of the shaft itself one sees. */
  frame(eye: T.Vector3, gain: number, seconds: number, haze = 1) {
    this.air.material.uniforms.airGain!.value = this.light.look.air * haze;
    // With no haze there is nothing to see of the beam but its dust and where it lands.
    if (haze <= 0) this.air.visible = false;
    this.light.uniforms.beamGain!.value = gain;
    this.time.value = seconds % 36000;
    if(trials.dust){
      // Measure to the nearest part of the beam, not the lamp behind it.
      const far=this.dustQuality==="light"?T.MathUtils.smoothstep(this.bounds.distanceToPoint(eye),3,7):0;
      const min=trials.dust===2?150:200,count=DUST.light-far*(DUST.light-min);
      const band=Math.max(.5,Math.min(9,DUST.light-count,count-min));
      this.retained.value.set(count,band);
      if(this.dustQuality==="light")this.dust.geometry.instanceCount=Math.ceil(count+band-.5);
    }
    // From inside, the far side is what there is to draw. Everything in the room then stands behind the beam's near side.
    const inside = this.light.near(eye, .16), m = this.air.material;
    m.side = inside ? T.BackSide : T.FrontSide;
    m.depthTest = !inside;
  }
  dispose() {
    this.group.removeFromParent();
    for (const m of [this.air, this.dust]) { m.geometry.dispose(); m.material.dispose(); }
  }
}
const size = new T.Vector2();
