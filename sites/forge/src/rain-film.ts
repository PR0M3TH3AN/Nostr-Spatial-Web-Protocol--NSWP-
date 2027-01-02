import {mirrorOn,rainInputs,rainMirrorPars,rainMirrorLight} from "./mirror-light.js";
import * as T from "three";

// A 32 m patch in recipe space, snapped to whole cells so moving either
// eye never slides a puddle. The overhead pass sees the highest triangle,
// including bridges, sculpted overhangs and the rock above a cave.
const size = 384, width = 32, step = .2;
const nearest = { minFilter: T.NearestFilter, magFilter: T.NearestFilter, generateMipmaps: false };
const heights = `
vec2 packRoof(float z){
  float n=floor(clamp(z,0.,1.)*65535.+.5);
  return vec2(floor(n/256.),mod(n,256.))/255.;
}
float roofY(vec2 rg){return 512.-dot(rg,vec2(256.,1.))*(768.*255./65535.);}
`;

// The lamps near by, drawn out toward the eye as wet ground does it. It stands at the end of the shader, where the lamps are known.
export const wetLampsGLSL = (lit: boolean) => lit ? `
vec3 wetLamps(vec3 ray,vec3 reflected,float still){
  vec3 sum=vec3(0.);
  #if NUM_POINT_LIGHTS > 0
  float flatOut=length(reflected.xz);
  vec3 eye=(airFromWorld*vec4(cameraPosition,1.)).xyz;
  if(flatOut>.02)for(int i=0;i<NUM_POINT_LIGHTS;i++){
    vec3 color=pointLights[i].color;
    float reach=pointLights[i].distance;
    if(color.r+color.g+color.b<=0.)continue;
    vec3 away=mat3(airFromWorld)*(pointLights[i].position*mat3(viewMatrix))-ray;
    float far=length(away),level=length(away.xz);
    // A lamp is seen mirrored from farther off than it lights the ground.
    float seen=reach>0.?1.-smoothstep(reach*1.2,reach*3.,far):1.;
    if(seen<=0. || level<.01)continue;
    // A lamp in a house would shine through its wall. A lantern's own cap is no roof.
    vec3 at=eye+ray+away;
    vec2 uv=.5+(at.xz-rainPatch.xy)*vec2(1.,-1.)/${width}.;
    if(all(lessThan(abs(uv-.5),vec2(.5))) && roofY(textureLod(rainMap,uv,0.).rg)>at.y+.6)continue;
    float side=dot(reflected.xz,away.xz)/(flatOut*level),rise=reflected.y-away.y/far;
    sum+=min(color,vec3(4.))*seen*pow(max(side,0.),mix(60.,260.,still))*exp(-rise*rise*mix(5.,16.,still));
  }
  #endif
  return sum;
}
` : `
vec3 wetLamps(vec3 ray,vec3 reflected,float still){return vec3(0.);}
`;

// Each falling streak uses the same column as the wet finish. Test its
// lower tip once per vertex, before billboarding, identically for both eyes.
export const dropGLSL = heights + `
uniform sampler2D dropCover;
uniform vec3 dropPatch;
bool dropUnderCover(vec3 point,float ground,float streak){
  if(dropPatch.z<.5)return false;
  vec2 uv=.5+(point.xz-dropPatch.xy)*vec2(1.,-1.)/${width}.;
  if(any(greaterThan(abs(uv-.5),vec2(.5))))return true;
  return point.y+ground-.7*streak<roofY(textureLod(dropCover,uv,0.).rg);
}
`;

// RG holds the depth, B the damp film and A the free water. Every edge
// transfers the same quantity out of its high cell and into its low one.
// Clamp each export to 1/4 of the source so four neighbours can't overdraw.
export const drainGLSL = heights + `
uniform sampler2D rainDepth, rainLast;
uniform vec2 rainShift;
uniform vec3 rainInput; // rate, initial wetness, first step
vec4 previous(vec2 uv){
  vec2 old=uv+rainShift;
  vec2 rg=packRoof(texture2D(rainDepth,uv).r);
  float y=roofY(rg);
  vec4 last=texture2D(rainLast,old);
  bool fresh=rainInput.z>0. || any(greaterThan(abs(old-.5),vec2(.5)));
  vec2 prior=abs(roofY(last.rg)-y)>.06 ? vec2(0.) : last.ba;
  return vec4(y,0.,fresh?vec2(rainInput.y,0.):prior);
}
float transfer(vec4 a,vec4 b){
  float head=(a.x-b.x)*8.+a.a-b.a;
  return clamp(head*.17,-b.a*.24,a.a*.24);
}
void main(){
  vec2 cell=1./vec2(textureSize(rainDepth,0));
  vec2 uv=gl_FragCoord.xy*cell;
  vec4 c=previous(uv);
  vec4 east=previous(uv+vec2(cell.x,0.)),west=previous(uv-vec2(cell.x,0.));
  vec4 north=previous(uv+vec2(0.,cell.y)),south=previous(uv-vec2(0.,cell.y));
  float outflow=transfer(c,east)+transfer(c,west)+transfer(c,north)+transfer(c,south);
  // Fast drainage on a grade limits standing water even in sustained rain.
  float fall=c.x-min(min(east.x,west.x),min(north.x,south.x));
  float drainage=.083*smoothstep(.008,.035,fall)*c.a;
  float rain=rainInput.x;
  float film=clamp(c.b+rain*.18-.009,0.,1.);
  float pool=clamp(c.a-outflow+.044*rain*film-.008-drainage,0.,1.);
  if(c.x< -255.)pool=0.;
  gl_FragColor=vec4(packRoof((512.-c.x)/768.),max(film,pool),pool);
}`;

function solid(m:T.Material){
  return m.visible && (m.name==="forge-glazing" ||
    (m.depthWrite && m.depthTest && !m.transparent && !(m instanceof T.ShaderMaterial) &&
     !m.alphaTest && !("fog" in m && !m.fog)));
}

// The film keeps flowing at its usual rate. Once per second compare the
// same roof inputs that would otherwise have been drawn again from above.
type Roof = {
  mesh: T.Mesh;
  seen: number;
  position?: T.BufferAttribute | T.InterleavedBufferAttribute;
  index?: T.BufferAttribute | null;
  positionVersion?: number;
  indexVersion?: number;
  instances?: number;
  start?: number;
  count?: number;
};

class Catchment {
  private depth = new T.WebGLRenderTarget(size, size, { ...nearest, depthTexture: new T.DepthTexture(size, size, T.UnsignedIntType) });
  private read = new T.WebGLRenderTarget(size, size, { ...nearest, depthBuffer: false });
  private write = this.read.clone();
  private camera = new T.OrthographicCamera(-width/2,width/2,width/2,-width/2,0,768);
  private cover = new T.Scene();
  private solid = new T.MeshBasicMaterial({ colorWrite: false, side: T.DoubleSide });
  private proxies = new WeakMap<T.Mesh,Roof>();
  private transform = new T.Matrix4();
  private visit = 0;
  private roofs = -1;
  private renderer?: T.WebGLRenderer;
  private restored = () => { this.fresh = true; };
  private inverse = new T.Matrix4();
  private integration = new T.Scene();
  private inputs = {
    rainDepth: { value: this.depth.depthTexture }, rainLast: { value: this.read.texture },
    rainShift: { value: new T.Vector2() }, rainInput: { value: new T.Vector3() },
  };
  private quad = new T.Mesh(new T.PlaneGeometry(2,2), new T.ShaderMaterial({
    depthWrite:false, depthTest:false, uniforms:this.inputs,
    vertexShader:"void main(){ gl_Position=vec4(position.xy,0.,1.); }", fragmentShader:drainGLSL,
  }));
  private age = 0;
  private localEye = new T.Vector3();
  private refresh = Infinity;
  private revision = "";
  private fresh = true;
  x = 0;
  z = 0;
  get texture() { return this.read.texture; }

  constructor(){
    this.camera.rotation.x=-Math.PI/2;
    this.cover.matrixWorldAutoUpdate=false;
    this.quad.frustumCulled=false;
    this.integration.add(this.quad);
  }

  // Share geometry and instance buffers, without borrowing the visitor's
  // camera, visibility filters, callbacks, scene children or material hooks.
  private capture(model:T.Group, renderer:T.WebGLRenderer, x:number,z:number, dirty:boolean) {
    const visit=++this.visit;
    model.updateWorldMatrix(true,true);
    this.inverse.copy(model.matrixWorld).invert();
    this.camera.position.set(x,512,z);
    const objects=this.cover.children;
    model.traverseVisible(o=>{
      if(!(o instanceof T.Mesh) || o.name==="forge-terrain-batch" || o.name==="forge-grass")return;
      if(!(Array.isArray(o.material)?o.material.some(solid):solid(o.material)))return;
      if(o instanceof T.InstancedMesh && !o.count)return;
      let roof=this.proxies.get(o);
      if(!roof){
        const mesh=o instanceof T.InstancedMesh ? new T.InstancedMesh(o.geometry,this.solid,0) : new T.Mesh(o.geometry,this.solid);
        this.proxies.set(o,roof={ mesh, seen:-1 });
      }
      const { mesh:copy }=roof;
      const g=o.geometry, position=g.getAttribute("position"), index=g.index;
      const version=position instanceof T.InterleavedBufferAttribute ? position.data.version : position?.version;
      this.transform.multiplyMatrices(this.inverse,o.matrixWorld);
      // Detect a replacement even if the number of visible roofs didn't change.
      // Keep the old capture cadence for deformed or procedural geometry.
      dirty ||= roof.seen!==visit-1 || copy.geometry!==g || !copy.matrixWorld.equals(this.transform)
        || roof.position!==position || roof.positionVersion!==version || roof.index!==index || roof.indexVersion!==index?.version
        || roof.start!==g.drawRange.start || roof.count!==g.drawRange.count
        || !!g.morphAttributes.position || o instanceof T.SkinnedMesh || g instanceof T.InstancedBufferGeometry;
      roof.seen=visit;
      roof.position=position;
      roof.positionVersion=version;
      roof.index=index;
      roof.indexVersion=index?.version;
      roof.start=g.drawRange.start;
      roof.count=g.drawRange.count;
      copy.geometry=g;
      copy.matrixWorld.copy(this.transform);
      // A shape that changes form needs its own amounts here too, and three.js gives a mesh of many none. Without them it
      // stops at the first one, and the rain on everything with it.
      const forms=o.geometry.morphAttributes.position;
      if(forms)copy.morphTargetInfluences=o.morphTargetInfluences??forms.map(()=>0);
      if(copy instanceof T.InstancedMesh && o instanceof T.InstancedMesh){
        dirty ||= copy.instanceMatrix!==o.instanceMatrix || copy.count!==o.count
          || roof.instances!==o.instanceMatrix.version || !!o.morphTexture;
        roof.instances=o.instanceMatrix.version;
        copy.instanceMatrix=o.instanceMatrix;
        copy.count=o.count;
        copy.morphTexture=o.morphTexture;
        copy.boundingSphere=o.boundingSphere;
        copy.frustumCulled=!!o.boundingSphere;
      }
      objects.push(copy);
    });
    if(!dirty && this.roofs===objects.length)return;
    this.roofs=objects.length;
    renderer.setRenderTarget(this.depth);
    renderer.clear();
    renderer.render(this.cover,this.camera);
  }

  advance(renderer:T.WebGLRenderer,model:T.Group,dt:number,eye:T.Vector3,rate:number,film:number,revision:string){
    if(this.renderer!==renderer){
      this.renderer?.domElement?.removeEventListener("webglcontextrestored",this.restored);
      this.renderer=renderer;
      renderer.domElement?.addEventListener("webglcontextrestored",this.restored);
      this.fresh=true;
    }
    this.refresh+=dt;
    this.age+=dt;
    // A stream of terrain edits can invalidate cover on every frame.
    // Sample the latest revision on the next tick without adding extra rain.
    if(!this.fresh && this.age<step)return;
    const local=model.worldToLocal(this.localEye.copy(eye));
    const x=Math.round(local.x/2)*2,z=Math.round(local.z/2)*2;
    const target=renderer.getRenderTarget(),face=renderer.getActiveCubeFace(),level=renderer.getActiveMipmapLevel();
    const xr=renderer.xr.enabled,shadow=renderer.shadowMap.enabled;
    try{
      renderer.xr.enabled=renderer.shadowMap.enabled=false;
      const changed=this.fresh || this.revision!==revision || this.x!==x || this.z!==z;
      if(this.refresh>=1 || changed){
        this.capture(model,renderer,x,z,changed);
        this.refresh=0;
        this.revision=revision;
      }
      this.inputs.rainShift.value.set((x-this.x)/width,(this.z-z)/width);
      this.inputs.rainInput.value.set(rate,film,+this.fresh);
      this.inputs.rainLast.value=this.read.texture;
      renderer.setRenderTarget(this.write);
      renderer.render(this.integration,this.camera);
      const old=this.read;
      this.read=this.write;
      this.write=old;
      this.x=x;
      this.z=z;
      this.age=this.fresh ? 0 : this.age%step;
      this.fresh=false;
    }finally{
      this.cover.children.length=0;
      try{renderer.setRenderTarget(target,face,level);}
      finally{
        renderer.xr.enabled=xr;
        renderer.shadowMap.enabled=shadow;
      }
    }
  }

  dispose(){
    this.renderer?.domElement?.removeEventListener("webglcontextrestored",this.restored);
    this.depth.dispose();
    this.read.dispose();
    this.write.dispose();
    this.solid.dispose();
    this.quad.material.dispose();
    this.quad.geometry.dispose();
  }
}

export class RainFilm {
  readonly mirror=mirrorOn?rainInputs():undefined;
  readonly uniforms = {
    ...this.mirror,
    rainMap: { value: null as T.Texture|null }, rainPatch: { value: new T.Vector4() },
    rainSky: { value: new T.Color() }, rainSun: { value: new T.Vector3() },
  };
  private map?:Catchment;
  private seconds=0;
  private remaining=0;
  private wet=0;
  private failed=false;
  get enabled(){return !!this.uniforms.rainMap.value;}
  /** How wet what stands in the rain is by now, 0 to 1. */
  get damp(){return this.enabled?this.wet:0;}
  constructor(private model:T.Group){}
  // Keep the actual world's wetness separate from the comparison stop.
  private held?:{map?:Catchment;seconds:number;remaining:number;wet:number;patch:T.Vector4};
  preview(kind?:string){
    if(kind && !this.held){
      this.held={map:this.map,seconds:this.seconds,remaining:this.remaining,wet:this.wet,patch:this.uniforms.rainPatch.value.clone()};
      this.map=undefined;
      this.clear();
    }
    if(kind!=="Rain")this.clear();
    if(!kind && this.held){
      const h=this.held;
      this.map=h.map;
      this.seconds=h.seconds;
      this.remaining=h.remaining;
      this.wet=h.wet;
      this.uniforms.rainPatch.value.copy(h.patch);
      this.uniforms.rainMap.value=this.map?.texture??null;
      this.held=undefined;
    }
  }
  reset(){
    this.held?.map?.dispose();
    this.held=undefined;
    this.clear();
  }
  private clear(){
    this.map?.dispose();
    this.map=undefined;
    this.remaining=this.wet=this.seconds=0;
    this.uniforms.rainMap.value=null;
    this.uniforms.rainPatch.value.set(0,0,0,0);
  }
  update(renderer:T.WebGLRenderer|undefined,dt:number,eye:T.Vector3,rate:number,motion:boolean,revision:string){
    if(!renderer || !this.model.visible || this.failed || (!rate && !this.map))return;
    const elapsed=Math.min(.25,Math.max(0,dt));
    if(rate)this.remaining=30;
    else if((this.remaining-=elapsed)<=0)return this.clear();
    this.wet=T.MathUtils.clamp(this.wet+elapsed*(rate*.9-.045),0,1);
    if(motion)this.seconds+=elapsed;
    try{
      const map=this.map??=new Catchment();
      map.advance(renderer,this.model,elapsed,eye,rate,this.wet,revision);
      this.uniforms.rainMap.value=map.texture;
      this.uniforms.rainPatch.value.set(map.x,map.z,this.seconds,1+rate);
    }catch(error){
      this.failed=true;
      this.clear();
      console.warn("Rain surface preview unavailable",error);
    }
  }
}

export const rainRingsGLSL = `float rainHash(vec2 p){
  vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float rainNoise(vec2 p){
  vec2 a=floor(p),s=fract(p);
  s=s*s*(3.-2.*s);
  return mix(mix(rainHash(a),rainHash(a+vec2(1,0)),s.x),
             mix(rainHash(a+vec2(0,1)),rainHash(a+1.),s.x),s.y);
}
// One layer of drops on water. Every drop lands somewhere else in its cell than the one before it, some don't land at all, and
// the crest stays inside the cell. Two layers, turned and sized differently, leave no rows to see.
vec3 rainRings(vec2 at,float time,float rate,float salt){
  vec2 cell=floor(at);
  float seed=rainHash(cell+salt);
  float beat=time*(.9+.7*seed)+seed*31.;
  float turn=floor(beat),age=fract(beat);
  vec2 pick=vec2(rainHash(cell+turn*1.7+salt),rainHash(cell.yx+turn*2.3+salt+9.));
  float size=.09+.12*rainHash(pick*61.);
  vec2 q=fract(at)-mix(vec2(size+.03),vec2(.97-size),pick);
  float r=length(q),band=(r-size*sqrt(age))*60.;
  float lands=step(rainHash(pick*83.+turn),.25+.6*rate);
  float ring=lands*(1.-age)*(1.-age)*(1.-smoothstep(.3,1.5,abs(band)));
  return vec3(q/max(.01,r)*band,1.)*ring;
}
`;

// View ray and surface point are in recipe metres. Compute the geometric
// normal before any divergent branch so even displaced or instanced meshes
// shed water downhill, independently of UV seams and painted bump maps.
export const wetGLSL = heights + rainMirrorPars + `
uniform mat4 airFromWorld;
uniform sampler2D rainMap;
uniform vec4 rainPatch; // centre x,z, motion clock, enabled + rain rate
uniform vec3 rainSky,rainSun;
vec3 wetLamps(vec3 ray,vec3 reflected,float still);
${rainRingsGLSL}vec3 wetSurface(vec3 base,vec3 ray,float rough,float soil,bool pane){
  if(rainPatch.w<.5)return base;
  vec3 dx=dFdx(ray),dy=dFdy(ray);
  vec3 n=normalize(cross(dx,dy));
  vec3 p=(airFromWorld*vec4(cameraPosition,1.)).xyz+ray;
  vec2 delta=p.xz-rainPatch.xy;
  float fade=1.-smoothstep(12.,15.5,length(delta));
  if(fade<=0. || (!pane && n.y<-.02))return base;
  // A pane shows the same film from both sides. Choose its authored face
  // for upright glass, the sky-facing side for a skylight. Keep the eye
  // normal for reflections. Opaque walls only see their own side.
  bool upright=abs(n.y)<=.02;
  vec3 face=pane && (upright ? !gl_FrontFacing : n.y<0.) ? -n : n;
  vec2 offset=face.xz*.075;
  vec2 scale=vec2(1.,-1.)/${width}.;
  vec4 water=textureLod(rainMap,.5+(delta+offset)*scale,0.);
  float roof=roofY(water.rg);
  // At a roof edge the first column can be inside the room. Check the
  // other side only on sheltered, upright glass, using the same texture.
  if(pane && upright && roof>p.y+.052){
    water=textureLod(rainMap,.5+(delta-offset)*scale,0.);
    roof=roofY(water.rg);
  }
  // A cell of the map is 8 cm wide: on a grade the ground itself stands that much higher at its far side.
  float grade=length(n.xz)/max(.25,abs(n.y));
  if(roof>p.y+.052+.1*min(grade,3.) || water.b<=0.)return base;
  float wet=water.b*fade;
  float rate=rainPatch.w-1.;
  float slope=length(n.xz);
  float levelness=1.-smoothstep(.03,.2,slope);
  float time=rainPatch.z;
  vec3 viewDir=normalize(-ray);
  float closeUp=1.-smoothstep(.008,.052,max(length(dx),length(dy)));
  // Walls and grades have no basins. Below .16 free water even
  // the lowest possible basin is outside both the pool and mud masks.
  float pool=0.,mud=0.;
  if(levelness>0. && water.a>.16){
    float basin=.62*rainNoise(p.xz*.93)+.28*rainNoise(p.xz*3.7)+.1*rainNoise(p.xz*13.);
    float margin=water.a*.48-basin*.70-.17-slope*.9;
    pool=levelness*smoothstep(-.06,.07,margin);
    mud=soil*levelness*smoothstep(.16,.4,water.a)*smoothstep(-.17,-.045,margin)*(1.-pool);
  }
  float smoothness=1.-rough;
  float sheet=0.,bead=0.;
  vec3 bump=vec3(0.);
  if(closeUp>0. && levelness>0. && rate>0.){
    // Impact rings bend what the water mirrors. On damp ground without a puddle only a trace of them is left.
    vec3 near=rainRings(p.xz*3.1,time,rate,0.);
    vec3 small=rainRings(mat2(.81,.59,-.59,.81)*p.xz*5.3,time*1.2,rate,40.);
    float seen=levelness*closeUp*mix(.12,1.,pool);
    bead=(near.z+small.z*.8)*seen;
    bump.xz+=(near.xy+small.xy*mat2(.81,.59,-.59,.81)*.8)*seen*.3;
  }
  if(closeUp>0. && slope>.03){
    // Project gravity onto the face. Elevation decreases in the direction
    // of travel. Across-slope lanes bend and widen as their supply grows.
    vec3 down=normalize(n*n.y-vec3(0.,1.,0.));
    vec3 across=normalize(vec3(face.z,0.,-face.x));
    float run=smoothstep(.03,.34,slope);
    float path=-p.y/max(.12,slope);
    float span=dot(p,across);
    float supply=smoothstep(.075,.47,water.a)*smoothstep(.32,.93,water.b);
    if(supply>0.){
      float lane=span*3.5+.14*sin(path*4.+span*9.)+.06*sin(path*11.);
      float width=.016+.125*supply;
      float offset=fract(lane)-.5;
      float channel=1.-smoothstep(width*.4,width,abs(offset));
      float wave=sin(21.*(path-time*(.32+slope*.52))+rainHash(floor(vec2(lane,0.)))*9.);
      sheet=channel*supply*run*closeUp;
      bump+=across*(sheet*offset/width*.22)+down*(wave*sheet*.045);
    }
    // Single drops run down what is smooth: glass, metal, paint, a tiled roof. Bark, needles, soil and rough timber only get dark.
    float slick=(1.-soil)*smoothstep(.22,.55,smoothness);
    if(rate>0. && slick>0.){
      vec2 fine=vec2(span*13.+.9*rainNoise(vec2(span*3.,path*.8)),path*2.7);
      float stripe=rainHash(vec2(floor(fine.x),1.));
      fine.y-=time*(.42+stripe*1.2)*(.42+slope);
      vec2 drop=fract(fine+vec2(.0,stripe*7.))-.5;
      float trail=(1.-smoothstep(.025,.112,abs(drop.x)))*smoothstep(-.45,.06,drop.y)*(1.-smoothstep(.05,.145,drop.y));
      trail*=slick*run*closeUp*step(stripe,rate*.6)*smoothstep(.04,.35,wet);
      bead+=trail;
      bump+=across*(trail*drop.x*2.)+down*(trail*.06);
    }
  }
  vec3 glossy=normalize(n+bump);
  // Water shows the ground from above and mirrors at a low angle. Never a color of its own: that reads as snow.
  float turned=1.-clamp(dot(glossy,viewDir),0.,1.);
  float water4=turned*turned*turned*turned;
  vec3 reflected=reflect(-viewDir,glossy);
  float shine=max(pool,sheet*.6);
  float mirror=clamp((.02+.05*smoothness)+shine*(.05+.9*water4)+(1.-shine)*water4*(.1+.35*smoothness)+bead*.1,0.,.93);
  float glint=pow(clamp(dot(reflected,rainSun),0.,1.),mix(28.,160.,max(smoothness,shine)));
  // What there is to mirror: a dark line of land, a lighter band over it, and clouds above.
  float up=reflected.y;
  float cloud=rainNoise(reflected.xz/max(.12,up)*1.7+time*.02);
  vec3 sky=rainSky*(mix(.24,.92,smoothstep(.02,.3,up))*mix(1.,.55+.6*cloud,smoothstep(.1,.45,up))+.6*glint+bead*.35);
  ${rainMirrorLight}vec3 damp=base*mix(.5,.74,smoothness)*(1.-.3*pool);
  damp=mix(damp,damp*vec3(.68,.48,.31),mud*.87);
  // Bare wet earth only glitters, grain by grain. Still water carries the whole lamp.
  float grain=mix(.25+1.1*rainNoise(p.xz*34.)*rainNoise(p.zx*11.),1.,shine);
  vec3 lamps=n.y>.35?wetLamps(ray,reflected,shine)*grain*mix(.015+.16*water4,.12+.8*mirror,shine):vec3(0.);
  return mix(base,mix(damp,sky,mirror)+lamps,wet);
}
`;
