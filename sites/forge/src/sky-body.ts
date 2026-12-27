import * as T from "three";

// One hemisphere shared by both eyes. March only the current 16 rows of
// this small map. R = light, G = optical coverage, B = height, A = rim.
export const bakeCloud = `
uniform sampler2D sourceSky;
uniform vec3 lightAxis;
uniform vec4 sheetFrame;
uniform float threshold, levels;
varying vec2 st;
void main(){
  float azimuth=(st.x-.5)*6.2831853;
  float angle=st.y*1.5707963;
  vec2 slope=vec2(cos(azimuth),sin(azimuth))*min(8.4,cos(angle)/max(.01,sin(angle)));
  vec2 uv=sheetFrame.xy+slope*sheetFrame.zw;
  vec2 towards=lightAxis.xz*sheetFrame.zw*.13/(max(0.,lightAxis.y)+.34);
  float body=0., top=0., light=0., silver=0.;
  // A broad, level base. Each successive layer can only reach as high
  // as its local moisture allows. An offset light sample shades its lee.
  for(int j=0;j<8;j++){
    if(float(j)>=levels) break;
    float z=(float(j)+.5)/levels;
    vec2 p=uv+slope*sheetFrame.zw*(.53*z)+vec2(.017,.011)*z;
    vec2 t=textureLod(sourceSky,p,.72).rg;
    float fluff=textureLod(sourceSky,p*2.46+z*.08,.55).r;
    float water=.82*t.r+.18*fluff+.11*(t.g-.5);
    float limit=threshold-.016+.26*z*z-.052*sin(5.*z);
    float mass=smoothstep(limit-.05,limit+.07,water);
    float above=textureLod(sourceSky,p+towards,1.6).r;
    float exposed=smoothstep(-.05,.15,water-above+.07*z);
    float take=(1.-body)*mass*(levels<6.?.78:.64);
    light+=take*(.085+.73*z+.68*exposed);
    top+=take*z;
    silver+=take*exposed*(1.-mass);
    body+=take;
  }
  gl_FragColor=vec4(light/max(.01,body),body,top/max(.01,body),silver);
}`;

function sheet() {
  const t = new T.WebGLRenderTarget(256,128,{ depthBuffer:false, stencilBuffer:false,
    wrapS:T.RepeatWrapping, wrapT:T.ClampToEdgeWrapping, generateMipmaps:false });
  t.scissorTest = true;
  return t;
}

export class CloudSheet {
  private readonly scene = new T.Scene();
  private readonly camera = new T.Camera();
  private readonly pending = new T.Vector4();
  readonly frame = new T.Vector4();
  private readonly complete = new T.Vector4();
  private readonly uniforms = {
    levels:{value:8}, sheetFrame:{value:new T.Vector4()},
    sourceSky: {value: null as T.Texture | null}, lightAxis: {value:new T.Vector3()}, threshold: {value:0}
  };
  private readonly plane = new T.Mesh(new T.PlaneGeometry(2,2), new T.ShaderMaterial({
    uniforms:this.uniforms, depthWrite:false, depthTest:false,
    vertexShader:`varying vec2 st; void main(){ st=uv; gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader:bakeCloud,
  }));
  private write = sheet();
  private read = sheet();
  private slice = 0;
  private readonly wanted = new T.Vector4();
  swaps = 0;
  draws = 0;
  constructor(tile: T.Texture) {
    this.uniforms.sourceSky.value=tile;
    this.plane.frustumCulled=false;
    this.scene.add(this.plane);
  }
  // Keep showing the last complete map through a change. Snapshot edits at
  // the first slice so dragging a slider never strands a half-painted map.
  step(renderer:T.WebGLRenderer, sun:T.Vector3, edge:number, frame:T.Vector4, small:boolean) {
    const w=this.wanted.set(sun.x,sun.y,sun.z,edge);
    if(!this.slice){
      const levels=small?5:8;
      if(this.swaps && this.complete.equals(w) && this.frame.equals(frame) && this.uniforms.levels.value===levels) return this.read.texture;
      this.uniforms.levels.value=levels;
      this.uniforms.sheetFrame.value.copy(frame);
      this.pending.copy(w);
      this.uniforms.lightAxis.value.copy(sun);
      this.uniforms.threshold.value=edge;
    }
    const target=renderer.getRenderTarget(), face=renderer.getActiveCubeFace(), level=renderer.getActiveMipmapLevel();
    const xr=renderer.xr.enabled, shadows=renderer.shadowMap.enabled, auto=renderer.autoClear;
    try {
      renderer.xr.enabled=false;
      renderer.shadowMap.enabled=false;
      renderer.autoClear=false;
      this.write.scissor.set(0,16*this.slice,256,16);
      renderer.setRenderTarget(this.write);
      renderer.render(this.scene,this.camera);
      this.draws++;
    } finally {
      renderer.setRenderTarget(target,face,level);
      renderer.autoClear=auto;
      renderer.shadowMap.enabled=shadows;
      renderer.xr.enabled=xr;
    }
    if(++this.slice===8){
      this.slice=0;
      const ready=this.write;
      this.write=this.read;
      this.read=ready;
      this.complete.copy(this.pending);
      this.frame.copy(this.uniforms.sheetFrame.value);
      this.swaps++;
    }
    return this.swaps ? this.read.texture : null;
  }
  dispose(){
    this.plane.geometry.dispose();
    this.plane.material.dispose();
    this.write.dispose();
    this.read.dispose();
  }
}

export const bodyPars = `
uniform sampler2D cloudSheet;
uniform vec4 cloudFrame;
uniform float cloudStyle;
uniform vec4 cloudView; // horizontal scale, height and eye altitude
uniform vec3 cloudHead;
uniform mat4 skyFromWorld;
`;

// A changing ray hits two different levels. Both meet the same footprint
// along the light axis. The original texture still breaks up the silhouette.
export const bodyShift = `
if(cloudStyle>0. && h>0.){
  vec3 viewer=(skyFromWorld*vec4(cameraPosition,1.)).xyz;
  vec3 delta=viewer-cloudHead;
  if(length(delta)>.45) delta=vec3(0.);
  vec2 parallax=d.xz/(h+.12)-sunDir.xz/(max(.0,sunDir.y)+.12);
  q+=cloudView.xy*(delta.xz-delta.y*d.xz/(h+.12)-cloudView.w*parallax)/cloudView.z;
}
`;

export const bodyLight = `
if(cloudStyle>0. && h>0.){
  vec2 base=q-drift;
  float top, light, scatter;
  float edgeNoise=.29*(n.r-.5)+.11*(n.g-.5);
  if(cloudStyle<1.5){
    // Reproject each ray at cloud base while the next map is in flight.
    vec2 at=(base-cloudFrame.xy)/cloudFrame.zw;
    vec2 uv=vec2(.5+atan(at.y,at.x+.000001)*.15915494,atan(1.,length(at))*.63661977);
    vec4 bank=texture2D(cloudSheet,uv);
    top=bank.b;
    light=bank.r+.36*(n.r-.5)+.26*(.5-m.r);
    scatter=bank.a;
    float outline=smoothstep(.12,.82,bank.g+2.2*edgeNoise+.43*(m.r-.5));
    alpha=max(.70*alpha,outline*smoothstep(.012,.14,h));
  }else{
    // Two live layers. The crown is lifted farther where the base is deep.
    vec2 rise=cloudView.xy*d.xz/(h+.12);
    rise*=.73/(1.+length(rise)*.83);
    vec2 cap=textureLod(skyNoise,base+rise*(.68+.47*m.r),1.5).rg;
    float sunSide=cloudStyle>2.5 ? cap.r : texture2D(skyNoise,base+.043*sunDir.xz).r;
    float upper=smoothstep(edge-.096,edge+.125,cap.r+.54*edgeNoise)*smoothstep(.018,.19,h);
    top=upper*(1.-alpha*.88);
    float thickness=smoothstep(edge-.1,edge+.16,cloud);
    float clearSun=smoothstep(-.12,.12,m.r-sunSide+.04*sunDir.y);
    light=.29+.51*clearSun-.48*thickness+.58*top+.21*(n.r-.5);
    scatter=top*.21;
    alpha=max(alpha,upper);
  }
  float rim=4.*alpha*(1.-alpha);
  vec3 under=cloudTint*vec3(.21,.28,.39);
  float sunward=pow(a,9.);
  light=clamp(light,0.,1.);
  shade=mix(under,cloudTint,light);
  shade=mix(shade,glow*(.26+.74*light),warm*.78);
  shade+=glow*(.105+.54*sunward)*(rim+.47*top+.8*scatter);
}
`;
