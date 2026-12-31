import * as T from "three";
import {finishMirrorFace} from "./mirror-depth.js";
import { beforeTorch } from "./torch-shines.js";
import { without } from "./light-programs.js";
import type { Blockout } from "./blockout.js";
import type { RoomBounds, RoomJob } from "./room-depth.js";

const roomPixels = 64;
function roomOutput() {
  const target = new T.WebGLCubeRenderTarget(roomPixels, {
    depthBuffer:false, minFilter:T.LinearMipmapLinearFilter, generateMipmaps:true,
  });
  target.texture.mipmapsAutoUpdate=false;
  return target;
}

// Convolve linear radiance with the GGX normal distribution at each
// roughness. The sharp level is a copy. All taps use the raw cube so
// footprints can cross a face edge.
export const roomBlur = `
  varying vec2 st;
  uniform samplerCube sourceRoom;
  uniform int faceIndex;
  uniform float widthGGX;
  void main(){
    float s=st.x,t=st.y;
    vec3 n=normalize(faceIndex==0?vec3(1.,-t,-s):faceIndex==1?vec3(-1.,-t,s):
      faceIndex==2?vec3(s,1.,t):faceIndex==3?vec3(s,-1.,-t):
      faceIndex==4?vec3(s,-t,1.):vec3(-s,-t,-1.));
    if(widthGGX==0.){gl_FragColor=textureCube(sourceRoom,n);return;}
    vec3 u=normalize(cross(abs(n.y)<.99?vec3(0.,1.,0.):vec3(1.,0.,0.),n)),v=cross(n,u);
    vec4 sum=vec4(0.);float weight=0.;
    for(int i=0;i<24;i++){
      float x=(float(i)+.5)/24., phi=float(i)*2.39996323;
      float c=sqrt((1.-x)/(1.+(widthGGX-1.)*x));
      vec3 h=c*n+sqrt(max(0.,1.-c*c))*(cos(phi)*u+sin(phi)*v);
      vec3 l=reflect(-n,h);
      float w=max(0.,dot(n,l));
      sum+=textureCube(sourceRoom,l)*w;
      weight+=w;
    }
    gl_FragColor=sum/weight;
  }`;

export function roomCaptureUniforms(){
  return {
    roomAuto:{value:false},roomJoin:{value:false},roomPrior:{value:null as T.Texture|null},roomMix:{value:1},
    roomOffsetNow:{value:new T.Vector3()},roomOffsetOld:{value:new T.Vector3()},
    roomBox:{value:new T.Vector3()},roomHalf:{value:new T.Vector3()},
    roomOldBox:{value:new T.Vector3()},roomOldHalf:{value:new T.Vector3()},
    roomTurn:{value:new T.Vector4()},
  };
}

type RoomUniforms=ReturnType<typeof roomCaptureUniforms> & {
  roomCube:{value:T.Texture|null};roomReady:{value:boolean};roomInverse:{value:T.Matrix4};
};

export const roomProjection = `
  ${without("noMirrors","const bool roomAuto=false,roomJoin=false;","uniform bool roomAuto,roomJoin;")}  uniform vec3 roomOffsetNow,roomOffsetOld;
  ${beforeTorch("uniform samplerCube roomPrior;")}
  uniform float roomMix;
  uniform vec3 roomBox,roomHalf,roomOldBox,roomOldHalf;
  uniform vec4 roomTurn;
  vec4 roomProject(vec3 p,vec3 ray,vec3 centre,vec3 extent,vec2 turn){
    mat2 axes=mat2(turn.x,-turn.y,turn.y,turn.x);
    vec3 o=p-centre;
    o.xz=axes*o.xz;
    vec3 gap=extent-abs(o);
    float within=min(gap.y,min(gap.x,gap.z));
    o=clamp(o,-extent+.001,extent-.001);
    ray.xz=axes*ray.xz;
    vec3 t=(extent-sign(ray)*o)/max(abs(ray),vec3(.00001));
    vec3 hit=o+ray*min(t.x,min(t.y,t.z));
    hit.xz=hit.xz*axes;
    return vec4(hit,smoothstep(-.14,.14,within));
  }
  // Reconstruct the first surface seen by the probe. Keep it only if
  // the reflected ray could see it too. The alpha of distant sky is 1.
  vec3 roomVisible(vec4 sampleAt,vec3 lookup,vec3 toProbe,vec3 ray,vec3 fallback){
    vec3 span=abs(lookup);
    float expected=max(span.x,max(span.y,span.z));
    float depth=4.*sampleAt.a/max(.001,1.-sampleAt.a);
    if(depth>=expected-.24)return sampleAt.rgb;
    vec3 point=toProbe+lookup*(depth/expected);
    float along=max(0.,dot(point,ray))/max(.000001,dot(ray,ray));
    vec3 miss=point-ray*along;
    float weight=smoothstep(.24,.55,expected-depth)*smoothstep(.12,.42,length(miss));
    return mix(sampleAt.rgb,fallback,weight);
  }
  vec3 roomSample(vec3 p,vec3 ray,float lod,vec3 sky,vec3 fallback){
    vec4 here=roomProject(p,ray,roomBox,roomHalf,roomTurn.xy);
    vec3 a=sky;
    if(here.w>0.){
      vec3 lookup=here.xyz-roomOffsetNow;
      a=roomVisible(textureLod(roomCube,lookup,lod),lookup,roomBox+roomOffsetNow-p,ray,fallback);
    }
    if(roomMix>=1. && (!roomJoin || here.w>=1.))return mix(sky,a,here.w);
    ${beforeTorch("if(roomOldHalf.y<=0.)")}
    return mix(sky,a,here.w*roomMix);
    ${beforeTorch(`
    vec4 old=roomProject(p,ray,roomOldBox,roomOldHalf,roomTurn.zw);
    vec3 b=sky;
    if(old.w>0.){
      vec3 lookup=old.xyz-roomOffsetOld;
      b=roomVisible(textureLod(roomPrior,lookup,lod),lookup,roomOldBox+roomOffsetOld-p,ray,fallback);
    }
    vec3 goal=mix(sky,a,here.w);
    if(roomJoin){
      float sum=here.w+old.w;
      goal=mix(sky,(a*here.w+b*old.w)/max(sum,.0001),min(1.,sum));
    }
    return mix(mix(sky,b,old.w),goal,roomMix);`)}
  }`;

export class RoomCapture {
  private raw=new T.WebGLCubeRenderTarget(roomPixels,{minFilter:T.LinearFilter,generateMipmaps:false});
  private output=roomOutput();
  private live?:T.WebGLCubeRenderTarget;
  private camera=new T.CubeCamera(.035,65,this.raw);
  private scene=new T.Scene();
  private sky=new T.Color();
  private sun=new T.DirectionalLight();
  private fill=new T.HemisphereLight();
  private lamps:T.PointLight[]=[];
  private previous=new T.Matrix4();
  private filter=new T.Scene();
  private screen=new T.Camera();
  private quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:{sourceRoom:{value:this.raw.texture},faceIndex:{value:0},widthGGX:{value:0}},
    vertexShader:"varying vec2 st; void main(){st=position.xy; gl_Position=vec4(st,0.,1.);}",
    fragmentShader:roomBlur,depthTest:false,depthWrite:false,
  }));
  private cursor=0;
  private request?:RoomJob;
  published?:RoomJob;
  error=false;
  constructor(private uniforms:RoomUniforms){
    this.camera.coordinateSystem=T.WebGLCoordinateSystem;
    this.camera.updateCoordinateSystem();
    this.quad.frustumCulled=false;
    this.filter.add(this.quad);
    this.scene.matrixWorldAutoUpdate=false;
    this.scene.background=this.sky;
    this.scene.add(this.sun,this.fill);
  }
  dispose(){
    this.raw.dispose();this.output.dispose();this.live?.dispose();
    this.quad.geometry.dispose();this.quad.material.dispose();
    this.uniforms.roomPrior.value=null;
    this.uniforms.roomJoin.value=this.uniforms.roomAuto.value=false;
    this.uniforms.roomMix.value=1;
  }
  private lights(b:Blockout,scale:number){
    this.sky.copy(b.water.sky);
    const {roomSun:s,roomFill:f}=b;
    this.fill.color.copy(f.color);this.fill.groundColor.copy(f.groundColor);
    this.fill.intensity=f.intensity;this.fill.position.copy(f.position);
    this.sun.color.copy(s.color);this.sun.intensity=s.intensity;
    this.sun.position.copy(s.position);this.sun.target.position.copy(s.target.position);
    this.sun.updateMatrixWorld();this.sun.target.updateMatrixWorld();this.fill.updateMatrixWorld();
    for(let i=b.roomLamps.length;i<this.lamps.length;i++)this.lamps[i].intensity=0;
    b.roomLamps.forEach((src,i)=>{
      if(!this.lamps[i])this.scene.add(this.lamps[i]=new T.PointLight());
      const lamp=this.lamps[i];
      lamp.position.copy(src.position);lamp.color.copy(src.color);
      lamp.distance=src.distance/scale;lamp.decay=src.decay;
      lamp.intensity=src.visible?src.intensity/(scale*scale):0;
      lamp.updateMatrixWorld();
    });
  }
  private publish(box:RoomBounds){
    const u=this.uniforms;
    u.roomJoin.value=!!this.published && this.published.host!==this.request?.host;
    u.roomOffsetOld.value.copy(u.roomOffsetNow.value);
    u.roomOldBox.value.copy(u.roomBox.value);
    if(this.live)u.roomOldHalf.value.copy(u.roomHalf.value);
    else u.roomOldHalf.value.setScalar(0);
    u.roomBox.value.fromArray(box.centre);
    u.roomHalf.value.fromArray(box.half);
    u.roomOffsetNow.value.subVectors(this.camera.position,u.roomBox.value);
    u.roomTurn.value.set(box.cos,box.sin,u.roomTurn.value.x,u.roomTurn.value.y);
    u.roomPrior.value=this.live?.texture??null;
    u.roomMix.value=0;
    const next=this.live??roomOutput();
    this.live=this.output;this.output=next;
    u.roomCube.value=this.live.texture;
    this.published=this.request;
    this.cursor=0;
  }
  step(renderer:T.WebGLRenderer,b:Blockout,model:T.Group,job:RoomJob|undefined,dt:number,objects:()=>T.Object3D[]){
    const u=this.uniforms;
    model.updateWorldMatrix(true,false);
    u.roomInverse.value.copy(model.matrixWorld).invert();
    u.roomMix.value=Math.min(1,u.roomMix.value+dt*(u.roomOldHalf.value.y?5:2));
    if(this.error || !job?.interior || job===this.published || u.roomMix.value<1)return;
    if(job!==this.request){
      this.request=job;this.cursor=0;
      this.camera.position.fromArray(job.captureAt??job.interior.centre);
      this.camera.updateMatrixWorld();
    }
    const target=renderer.getRenderTarget(),face=renderer.getActiveCubeFace(),level=renderer.getActiveMipmapLevel();
    const xr=renderer.xr.enabled,shadow=renderer.shadowMap.enabled,ready=u.roomReady.value;
    const {fgRoomCapture,fgRoomInverse,fgRoomFade}=b.coatings.shade.rooms.uniforms;
    const inverse=fgRoomInverse.value,fade=fgRoomFade.value;
    this.previous.copy(inverse);
    const borrowed:T.Object3D[]=[];
    try {
      renderer.xr.enabled=renderer.shadowMap.enabled=false;
      u.roomReady.value=u.roomAuto.value=false;
      if(this.cursor<6){
        fgRoomCapture.value=true;
        fgRoomFade.value=1;
        this.lights(b,model.scale.x);
        inverse.identity();
        for(const m of objects()){
          if(!m.visible)continue;
          if(m.matrixAutoUpdate)m.updateMatrix();
          m.matrixWorld.copy(m.matrix);
          borrowed.push(m);this.scene.children.push(m);
        }
        renderer.setRenderTarget(this.raw,this.cursor);
        renderer.clear();
        renderer.render(this.scene,this.camera.children[this.cursor++] as T.Camera);
        finishMirrorFace(renderer,this.raw,this.cursor-1);
      }else{
        // This target can now be reused. The displayed cube stays live.
        u.roomJoin.value=false;
        u.roomPrior.value=null;
        const uniforms=this.quad.material.uniforms;
        // Three small faces per tick. Finish all levels before swapping.
        for(let i=0;i<3;i++){
          const side=this.cursor%6,mip=Math.floor(this.cursor/6)-1,size=roomPixels>>mip;
          uniforms.faceIndex.value=side;
          uniforms.widthGGX.value=(mip/6)**4;
          this.output.viewport.set(0,0,size,size);
          renderer.setRenderTarget(this.output,side,mip);
          renderer.render(this.filter,this.screen);
          this.cursor++;
        }
        if(this.cursor===48)this.publish(job.interior);
      }
    }catch{
      this.error=true;
    }finally{
      this.scene.children.length-=borrowed.length;
      for(const m of borrowed)m.updateMatrixWorld(true);
      fgRoomCapture.value=false;
      fgRoomFade.value=fade;
      inverse.copy(this.previous);
      u.roomReady.value=ready;
      u.roomAuto.value=!!this.live;
      renderer.setRenderTarget(target,face,level);
      renderer.xr.enabled=xr;renderer.shadowMap.enabled=shadow;
    }
  }
}
