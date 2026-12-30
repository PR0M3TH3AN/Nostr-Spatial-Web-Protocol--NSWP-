import * as T from "three";
import { farThreshold, type FarFrame } from "./far-sheet.js";
import { layersPerModel, layout, stillViews, walkViews } from "./far-layout.js";

// ViewInstances moves forgeFade with its matrix during frustum compaction.
// Each geometry is private to that batch. Keep the existing finish hooks
// and program keys, including the room-light binding.
export function fadeGeometry(g: T.BufferGeometry, capacity: number) {
  const attr = new T.InstancedBufferAttribute(new Float32Array(capacity), 1).setUsage(T.DynamicDrawUsage);
  g.setAttribute("forgeFade", attr);
  return attr;
}
export function fadeMaterial(material: T.Material) {
  const previous = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + "-far-mix";
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    shader.vertexShader = "attribute float forgeFade; flat varying float farAmount;\n" +
      shader.vertexShader.replace("void main() {", "void main() {\n farAmount=forgeFade;");
    shader.fragmentShader = "flat varying float farAmount;\n" +
      shader.fragmentShader.replace("void main() {", `void main() {
        if(farAmount>0. && ${farThreshold}<farAmount) discard;`);
  };
  material.needsUpdate = true;
}

// The center eye selects ONE bearing and frame for both eyes. Local
// positions stay local even if the entire landscape is moved or scaled.
const vertex = (width:number,height:number) => `
attribute vec4 farPlace, farSize, farMotion;
uniform vec3 farEye;
varying vec3 farUV;
flat varying vec4 farTile, farTurn;
flat varying vec2 farMixTint;
vec3 farVertex(){
  vec2 dir=normalize(farEye.xz-farPlace.xz);
  #ifdef FAR_SHADOW
    // Project the silhouette seen by the light, independent of eye motion.
    vec2 light=vec2(modelViewMatrix[0].z,modelViewMatrix[2].z);
    if(dot(light,light)>.0001) dir=normalize(light);
  #endif
  float bearing=atan(dir.x,dir.y)-farPlace.w;
  float views=farMotion.z==0.?${stillViews}.:${walkViews}.;
  float side=mod(floor(bearing*views/6.283185307+.5),views);
  float view=farPlace.w+side*6.283185307/views;
  float advance=sin(bearing)*farMotion.z/(8.*farSize.x);
  float x=position.x*(1.+abs(advance));
  float height=farSize.z+(position.y+.5)*farSize.y;
  float frame=floor(farMotion.x+.5);
  float stepAt=mod(frame,8.);
  float w=farSize.w;
  float layer=farMotion.w*8.;
  if(farMotion.z==0.) {
    farTile=vec4(mod(side,2.)*w,0.,w,w);
    layer+=floor(side*.5);
  } else {
    vec2 page=vec2(${width}.,${height}.);
    float h=page.x*page.y/(8.*w);
    farTile=vec4(mod(stepAt*w,page.x),floor(stepAt*w/page.x)*h,w,h);
    layer+=side;
  }
  farTurn=vec4(cos(view),sin(view),layer,(frame-farMotion.x)*advance);
  farMixTint=vec2(farMotion.y,farTint);
  farUV=vec3(x+.5,position.y+.5,height/max(1.,farSize.y));
  return farPlace.xyz+vec3(dir.y*x*farSize.x,height,-dir.x*x*farSize.x);
}`;
const fragment = `
uniform highp sampler2DArray farPages;
varying vec3 farUV;
flat varying vec4 farTile, farTurn;
flat varying vec2 farMixTint;
void farPixel(ivec2 at,float weight,inout vec4 rgb,inout vec4 norm){
  vec4 ink=texelFetch(farPages,ivec3(at,int(farTurn.z)),0);
  float w=weight*ink.a;
  vec3 bytes=floor(ink.rgb*255.+.5);
  float code=bytes.x+bytes.y*256.;
  vec3 c=mod(floor(code/vec3(1024.,32.,1.)),32.)/31.;
  vec2 disc=vec2(mod(bytes.z,16.),floor(bytes.z/16.))/7.5-1.;
  float d=min(1.,dot(disc,disc));
  rgb+=vec4(pow(c,vec3(2.2)),1.)*w;
  norm+=vec4(disc*sqrt(2.-d),1.-d,step(32768.,code))*w;
}
float farCoverage;
void farSample(out vec3 paint,out vec3 facing,out float glow){
  if(${farThreshold}>=farMixTint.x) discard;
  vec2 uv=farUV.xy;
  uv.x+=farTurn.w*(1.-smoothstep(.073,.353,farUV.z));
  if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.)))) discard;
  vec2 p=clamp(uv*farTile.zw-.5,vec2(0.),farTile.zw-1.001);
  ivec2 i=ivec2(farTile.xy+floor(p));
  vec2 f=fract(p);
  vec4 rgb=vec4(0.), n=vec4(0.);
  farPixel(i,(1.-f.x)*(1.-f.y),rgb,n);
  farPixel(i+ivec2(1,0),f.x*(1.-f.y),rgb,n);
  farPixel(i+ivec2(0,1),(1.-f.x)*f.y,rgb,n);
  farPixel(i+ivec2(1,1),f.x*f.y,rgb,n);
  // Coverage-weighted interpolation keeps empty texels from darkening
  // the silhouette. Never sample a bordering tile, even on the loop seam.
  if(rgb.a<.16) discard;
  farCoverage=smoothstep(.08,.82,rgb.a);
  paint=rgb.rgb*(farMixTint.y/rgb.a);
  vec2 cs=farTurn.xy;
  vec3 localN=vec3(cs.x*n.x+cs.y*n.z,n.y,cs.x*n.z-cs.y*n.x);
  facing=normalize(normalMatrix*localN);
  glow=n.w/rgb.a*.72;
}`;

export class FarSurface {
  readonly texture;
  readonly bytes;
  readonly mesh;
  private eye = new T.Vector3();
  private place;
  private size;
  private motion;
  private tint;
  constructor(walking: boolean, slots: number, capacity: number) {
    const spec = layout(walking);
    this.bytes = new Uint8Array(spec.bytes*slots);
    this.texture = new T.DataArrayTexture(this.bytes, spec.width, spec.height, slots*layersPerModel);
    const g = new T.InstancedBufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute([-.5,-.5,0, .5,-.5,0, .5,.5,0, -.5,.5,0],3));
    g.setAttribute("normal", new T.Float32BufferAttribute([0,0,1, 0,0,1, 0,0,1, 0,0,1],3));
    g.setIndex([0,1,2,0,2,3]);
    const attr = (name: string, n: number) => {
      const a = new T.InstancedBufferAttribute(new Float32Array(capacity*n),n).setUsage(T.DynamicDrawUsage);
      g.setAttribute(name,a);
      return a;
    };
    this.place=attr("farPlace",4);
    this.size=attr("farSize",4);
    this.motion=attr("farMotion",4);
    this.tint=attr("farTint",1);
    g.instanceCount=0;
    const material = new T.MeshPhongMaterial({specular:0x111111,shininess:10,alphaToCoverage:true});
    material.customProgramCacheKey=()=> "far-pages-"+spec.width;
    material.onBeforeCompile = (shader) => {
      shader.uniforms.farPages={value:this.texture};
      shader.uniforms.farEye={value:this.eye};
      shader.vertexShader="attribute float farTint;\n"+
        vertex(spec.width,spec.height)+"\n"+
        shader.vertexShader.replace("#include <begin_vertex>","vec3 transformed=farVertex();");
      shader.fragmentShader="uniform mat3 normalMatrix;\n"+fragment+"\n"+shader.fragmentShader
        .replace("#include <color_fragment>",`
          vec3 dye,faceN; float glow;
          farSample(dye,faceN,glow);
          diffuseColor=vec4(dye,farCoverage);
          totalEmissiveRadiance+=dye*glow;`)
        .replace("#include <normal_fragment_begin>","#include <normal_fragment_begin>\nnormal=faceN;");
    };
    this.mesh = new T.Mesh(g,material);
    if (walking) {
      this.mesh.receiveShadow=this.mesh.castShadow=true;
      material.shadowSide=T.DoubleSide;
      const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});
      depth.customProgramCacheKey=()=> "far-depth-"+spec.width;
      depth.onBeforeCompile=shader=>{
        shader.uniforms.farPages={value:this.texture};
        shader.uniforms.farEye={value:this.eye};
        shader.vertexShader="#define FAR_SHADOW\nattribute float farTint;\n"+
          vertex(spec.width,spec.height)+"\n"+
          shader.vertexShader.replace("#include <begin_vertex>","vec3 transformed=farVertex();");
        shader.fragmentShader="uniform mat3 normalMatrix;\n"+fragment+"\n"+shader.fragmentShader
          .replace("#include <clipping_planes_fragment>",`#include <clipping_planes_fragment>
            vec3 dye,faceN; float glow;
            farSample(dye,faceN,glow);
            if(farCoverage<.5) discard;`);
      };
      this.mesh.customDepthMaterial=depth;
    }
    this.mesh.name=walking ? "far-walks" : "far-models";
    this.mesh.visible=false;
    this.mesh.frustumCulled=false;
  }
  begin(eye: {x:number;y:number;z:number}) {
    this.eye.copy(eye);
    this.mesh.geometry.instanceCount=0;
  }
  add(f: FarFrame, p:{x:number;y:number;z:number}, yaw:number, phase:number, mix:number, scale=1, tint=1) {
    const i=this.mesh.geometry.instanceCount++;
    this.place.setXYZW(i,p.x,p.y,p.z,yaw);
    this.size.setXYZW(i,f.span*scale,f.tall*scale,f.bottom*scale,f.width);
    this.motion.setXYZW(i,phase,mix,f.stride*scale,f.slot);
    this.tint.setX(i,tint);
  }
  finish() {
    const count=this.mesh.geometry.instanceCount;
    // With zero instances the renderer can warm the next layer at no
    // raster cost. Don't defer every upload to the first distant view.
    this.mesh.visible=!!count || !!this.texture.layerUpdates.size;
    if (!count) return;
    for(const a of [this.place,this.size,this.motion,this.tint]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0,count*a.itemSize);
      a.needsUpdate=true;
    }
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.customDepthMaterial?.dispose();
    this.texture.dispose();
  }
}
