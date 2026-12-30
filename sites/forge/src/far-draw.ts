import * as T from "three";
import { ChrSkin } from "./character-skin.js";
import { vanViews, farThreshold, farSamples, farWidth, farHeight, type FarBody, type FarBook, type FarFrame, type FarVan } from "./far-sheet.js";

// Same complementary coverage as planting.ts. A temporary stencil mask
// keeps this out of the skin shader entirely. No mask draw at either end.
const farVertex = `
attribute vec4 farPlace, farSize, farMotion;
attribute vec3 farTint;
attribute vec3 vanFit;
uniform vec3 farEye;
varying vec3 cardUV;
flat varying vec4 sheetData, localData;
varying vec3 cardTint;
flat varying vec3 neighbor;
vec3 cardVertex(){
  vec2 dir=normalize(farEye.xz-farPlace.xz);
  float angle=atan(dir.x,dir.y)-farPlace.w;
  bool van=farMotion.w==9.;
  float side=van?farMotion.z:mod(floor(angle*1.273239545+.5),8.);
  float view=farPlace.w+side*(van?6.283185307/${vanViews}.:.7853981634);
  float advance=van?0.:sin(angle)*farMotion.z/(8.*farSize.x);
  neighbor=vanFit;
  float x=position.x*(1.+2.*abs(advance));
  float height=farSize.z+(position.y+.5)*farSize.y;
  // Measure from the floor, independent of transparent tile padding.
  // Keep at least the first seven centimetres anchored for short legs.
  cardUV=vec3(x+.5,position.y+.5,height/max(1.,farSize.y));
  sheetData=vec4(farMotion.w,side,farSize.w,farMotion.y);
  localData=vec4(cos(view),sin(view),advance,farMotion.x);
  cardTint=farTint;
  float offset=x*farSize.x+(van?farMotion.x:0.);
  return farPlace.xyz + vec3(dir.y*offset,height,-dir.x*offset);
}
`;
const farFragment = `
uniform sampler2D farPaint,farFace;
uniform float farMark;
varying vec3 cardUV;
flat varying vec4 sheetData, localData;
varying vec3 cardTint;
flat varying vec3 neighbor;
// Decode two bytes of gamma-encoded colour plus one byte of view normal.
void farRead(vec2 xy,float w,inout vec4 rgb,inout vec4 n){
  vec2 uv=(xy+.5)/vec2(${farWidth}.,${farHeight}.);
  vec2 bytes=floor(texture2D(farPaint,uv).rg*255.+.5);
  float code=bytes.x+256.*bytes.y;
  if(code<.5) return;
  vec3 c=mod(floor(code/vec3(1024.,32.,1.)),32.);
  rgb+=vec4(pow(c/31.,vec3(2.2)),1.)*w;
  float b=floor(texture2D(farFace,uv).r*255.+.5);
  vec2 disc=vec2(mod(b,16.),floor(b/16.))/7.5-1.;
  float d=min(1.,dot(disc,disc));
  n+=vec4(disc*sqrt(2.-d),1.-d,step(32768.,code))*w;
}
vec2 vanBase(float side){
  return vec2(mod(side,8.)*192.,3072.+floor(side/8.)*96.);
}
void readTile(vec2 p,vec2 size,vec2 base,out vec4 rgb,out vec4 n){
  vec2 pixel=clamp(p*size-.5,vec2(0.),size-1.001);
  vec2 i=base+floor(pixel), f=fract(pixel);
  rgb=vec4(0.);n=vec4(0.);
  farRead(i,(1.-f.x)*(1.-f.y),rgb,n);
  farRead(i+vec2(1.,0.),f.x*(1.-f.y),rgb,n);
  farRead(i+vec2(0.,1.),(1.-f.x)*f.y,rgb,n);
  farRead(i+1.,f.x*f.y,rgb,n);
}
void farSample(out vec3 albedo,out vec3 facing,out float glow){
  if(${farThreshold}>=sheetData.w) discard;
  float phase=localData.w;
  // Hold a whole exposure. Compensate root travel at the ground and
  // taper it off above the ankle so the shoulders move continuously.
  float sampleAt=floor(phase+.5);
  // Keep the tile address and step flat across both triangles.
  float slot=sheetData.x;
  float width=sheetData.z;
  vec2 size=vec2(width,slot==9.?96.:8192./width);
  float cell=sheetData.y*8.+mod(sampleAt,8.);
  vec2 base=slot==9.?vanBase(sheetData.y):
    vec2(mod(slot,3.)*512.+mod(cell*width,512.),floor(slot/3.)*1024.+floor(cell*width/512.)*size.y);
  vec2 p=cardUV.xy;
  p.x+=(sampleAt-phase)*localData.z*(1.-smoothstep(.073,.353,cardUV.z));
  if(any(lessThan(p,vec2(0.)))||any(greaterThan(p,vec2(1.)))) discard;
  vec4 rgb,n;
  readTile(p,size,base,rgb,n);
  if(slot==9. && neighbor.z!=0.){
    float turn=sign(neighbor.z);
    float side=mod(sheetData.y+turn,${vanViews}.);
    vec4 other,m;
    p.x=(p.x-.5)*neighbor.x+neighbor.y+.5;
    readTile(p,size,vanBase(side),other,m);
    float a=turn*6.283185307/${vanViews}.;
    m.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*m.xz;
    rgb=mix(rgb,other,abs(neighbor.z));
    n=mix(n,m,abs(neighbor.z));
  }
  if(rgb.a<.38) discard;
  albedo=mix(rgb.rgb/rgb.a*cardTint,vec3(.02,.85,.68),farMark*.78);
  vec2 cs=localData.xy;
  vec3 worldN=vec3(cs.x*n.x+cs.y*n.z,n.y,cs.x*n.z-cs.y*n.x);
  facing=normalize(mat3(viewMatrix)*worldN);
  glow=n.w/rgb.a*.72+farMark*.25;
}
`;

function farAttribute(n: number) {
  return new T.InstancedBufferAttribute(new Float32Array(101 * n), n).setUsage(T.DynamicDrawUsage);
}
// Fit both exposures to the exact horizontal support of the original mesh.
// The van is asymmetric, so match the midpoint as well as the span.
function support(position:Float32Array, angle:number) {
  const c=Math.cos(angle),s=Math.sin(angle);
  let lo=Infinity,hi=-Infinity;
  for(let i=0;i<position.length;i+=3){
    const x=c*position[i]-s*position[i+2];
    lo=Math.min(lo,x);
    hi=Math.max(hi,x);
  }
  return {center:(lo+hi)/2,width:hi-lo};
}
export class FarCards {
  readonly group = new T.Group();
  readonly paint;
  readonly face;
  readonly eye = { value: new T.Vector3() };
  readonly mark = { value: 0 };
  readonly geometry = new T.InstancedBufferGeometry();
  readonly mesh;
  readonly mask;
  readonly places = farAttribute(4);
  readonly sizes = farAttribute(4);
  readonly motion = farAttribute(4);
  readonly fit = farAttribute(3);
  readonly tint = farAttribute(3);
  fading = false;

  constructor(book: FarBook) {
    this.paint = new T.DataTexture(book.paint, farWidth, farHeight, T.RGFormat);
    this.face = new T.DataTexture(book.face, farWidth, farHeight, T.RedFormat);
    this.paint.needsUpdate = this.face.needsUpdate = true;
    const g = this.geometry;
    g.setAttribute("position", new T.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    g.setAttribute("normal", new T.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute("farPlace", this.places);
    g.setAttribute("farSize", this.sizes);
    g.setAttribute("farMotion", this.motion);
    g.setAttribute("farTint", this.tint);
    g.setAttribute("vanFit", this.fit);
    g.instanceCount = 0;
    const material = new T.MeshPhongMaterial({ specular: 0x111111, shininess: 10 });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, {
        farEye: this.eye,
        farPaint: { value: this.paint },
        farFace: { value: this.face },
        farMark: this.mark,
      });
      shader.vertexShader =
        farVertex + shader.vertexShader.replace("#include <begin_vertex>", "vec3 transformed=cardVertex();");
      shader.fragmentShader =
        farFragment +
        shader.fragmentShader
          .replace(
            "#include <color_fragment>",
            `
          vec3 paint,face; float glow;
          farSample(paint,face,glow);
          diffuseColor.rgb=paint;
          totalEmissiveRadiance+=paint*glow;`,
          )
          .replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal=face;");
    };
    this.mesh = new T.Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.mask = new T.Mesh(
      g,
      new T.ShaderMaterial({
        colorWrite: false,
        depthWrite: false,
        depthTest: false,
        stencilWrite: true,
        stencilRef: 1,
        stencilZPass: T.ReplaceStencilOp,
        uniforms: { farEye: this.eye },
        vertexShader: farVertex + "void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(cardVertex(),1.);}",
        fragmentShader: `flat varying vec4 sheetData; void main(){
        if(sheetData.w>=1.||${farThreshold}>=sheetData.w) discard;
        gl_FragColor=vec4(0.);
      }`,
      }),
    );
    this.mask.frustumCulled = false;
    this.mask.renderOrder = -10;
    this.group.add(this.mesh, this.mask);
  }
  begin(eye: T.Vector3, mark: boolean) {
    this.eye.value.copy(eye);
    this.mark.value = Number(mark);
    this.geometry.instanceCount = 0;
    this.fading = false;
  }
  add(body: FarFrame, x: number, z: number, yaw: number, phase: number, mix: number, r = 1, g = 1, b = 1) {
    const i = this.geometry.instanceCount++;
    this.places.setXYZW(i, x, 0, z, yaw);
    let span=body.span, stride=body.stride;
    if(body.slot===9){
      const positions=(body as FarVan).position, eye=this.eye.value;
      const angle=Math.atan2(eye.x-x,eye.z-z)-yaw, step=2*Math.PI/vanViews;
      const side=Math.round(angle/step), delta=angle/step-side;
      const target=support(positions,angle), a=support(positions,side*step);
      const b=support(positions,(side+Math.sign(delta))*step);
      const scale=target.width/a.width, ratio=b.width/a.width;
      span*=scale;
      // With no gait, motion.xz carry the center correction and tile.
      phase=target.center-scale*a.center;
      stride=side & (vanViews-1);
      this.fit.setXYZ(i,ratio,(b.center-ratio*a.center)/body.span,delta);
    }
    this.sizes.setXYZW(i, span, body.tall, body.bottom, body.width);
    this.motion.setXYZW(i, phase, mix, stride, body.slot);
    this.tint.setXYZ(i, r, g, b);
    this.fading ||= mix < 1;
  }
  finish() {
    this.places.needsUpdate = this.sizes.needsUpdate = this.motion.needsUpdate = this.fit.needsUpdate = this.tint.needsUpdate = true;
    this.mask.visible = this.fading;
    this.mesh.visible = this.geometry.instanceCount > 0;
  }
  dispose() {
    this.group.removeFromParent();
    this.mesh.material.dispose();
    this.mask.material.dispose();
    this.geometry.dispose();
    this.paint.dispose();
    this.face.dispose();
  }
}

function farCutout(material: T.Material) {
  material.stencilFunc = T.NotEqualStencilFunc;
  material.stencilRef = 1;
  material.stencilWrite = true;
}

// The reference uses the cast's existing skin material and row palette.
// The extra poses are a small CPU cache for smooth reference playback.
export class FarModels {
  readonly group = new T.Group();
  readonly skins: ChrSkin[];
  readonly vehicle;
  private transform = new T.Matrix4();
  private matrices = Array.from({ length: 32 }, () => new T.Matrix4());
  draws = 0;
  triangles = 0;
  constructor(
    readonly bodies: FarBody[],
    van: FarVan,
    fade = false,
  ) {
    this.skins = bodies.map((b) => {
      const skin = new ChrSkin(b.figure, b.rig, Math.ceil(100 / bodies.length));
      if (fade) farCutout(skin.meshes[0].material);
      this.group.add(...skin.meshes);
      return skin;
    });
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.BufferAttribute(van.position, 3));
    geo.setAttribute("normal", new T.BufferAttribute(van.normal, 3));
    geo.setAttribute("uv", new T.BufferAttribute(van.uv, 2));
    geo.setIndex(new T.BufferAttribute(van.index, 1));
    const map = new T.DataTexture(van.pixels, 256, 256);
    map.colorSpace = T.SRGBColorSpace;
    map.magFilter = map.minFilter = T.LinearFilter;
    map.needsUpdate = true;
    this.vehicle = new T.Mesh(geo, new T.MeshPhongMaterial({ map, side: T.DoubleSide, specular: 0x121212 }));
    if (fade) farCutout(this.vehicle.material);
    this.group.add(this.vehicle);
  }
  begin() {
    this.vehicle.visible = false;
    for (const skin of this.skins) skin.begin();
    this.draws = this.triangles = 0;
  }
  add(body: FarFrame, x: number, z: number, yaw: number, phase: number, distance: number) {
    if (body.slot === 9) {
      this.vehicle.visible = true;
      this.vehicle.rotation.y = yaw;
      this.vehicle.position.set(x, 0, z);
      this.draws++;
      this.triangles += this.vehicle.geometry.index!.count / 3;
      return;
    }
    const b = this.bodies[body.slot],
      skin = this.skins[body.slot];
    const pos = (phase * farSamples) / 8,
      k = Math.floor(pos),
      t = pos - k;
    const width = b.rig.bones.length * 16,
      start = k * width,
      end = ((k + 1) % farSamples) * width;
    for (let j = 0; j < b.rig.bones.length; j++) {
      const a = this.matrices[j].elements;
      for (let q = 0; q < 16; q++) {
        const m = j * 16 + q;
        a[q] = b.poses[start + m] * (1 - t) + b.poses[end + m] * t;
      }
    }
    const tier = distance < 4 ? 0 : distance < 12 ? 1 : 2;
    const geo = skin.meshes[tier].geometry;
    if (!geo.instanceCount) this.draws++;
    this.triangles += geo.index!.count / 3;
    this.transform.makeRotationY(yaw).setPosition(x, 0, z);
    skin.draw(tier, this.matrices, this.transform);
  }
  finish() {
    for (const skin of this.skins) skin.finish();
  }
  dispose() {
    this.group.removeFromParent();
    for (const skin of this.skins) skin.dispose();
    this.vehicle.geometry.dispose();
    this.vehicle.material.map!.dispose();
    this.vehicle.material.dispose();
  }
}
