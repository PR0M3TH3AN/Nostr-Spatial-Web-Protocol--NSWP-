import * as T from "three";
import {reflectionGLSL,type LocalReflection} from "./local-reflection.js";
import type {Blockout} from "./blockout.js";
import type {Bank} from "./mirror-capture.js";

// Replace the environment contribution before ambient occlusion. Sun,
// lamps, emission, transmission and the colour of the base stay separate.
// A clear coat and the base share one direction and one read.
function indirect(physical:boolean,gear:string){
  const rough=physical?"material.roughness":gear?gear+".x":"sqrt(2./(material.specularShininess+2.))";
  const f0=physical?"mix(vec3(material.specularColor.r),diffuseColor.rgb,metalnessFactor)":
    gear?"material.specularColor*material.specularStrength":"vec3(material.specularColor.r*material.specularStrength)";
  return `
  float bankRough=${rough};
  vec3 bankN=normal;
  #ifdef USE_CLEARCOAT
    if(material.clearcoat>.0 && material.clearcoatRoughness<bankRough){
      bankN=clearcoatNormal;
      bankRough=material.clearcoatRoughness;
    }
  #endif
  if(bankRough<.60 && (bankOpen||roomReady||roomAuto)){
    vec3 bankView=normalize(vViewPosition);
    float grazing=1.-clamp(dot(bankN,bankView),0.,1.);
    vec3 response=mix(${f0},vec3(1.),grazing*grazing*grazing*grazing*grazing)*(1.-.7*${rough});
    #ifdef USE_ENVMAP
      vec3 priorSky=reflectedLight.indirectSpecular/max(vec3(.001),response);
    #else
      vec3 direction=(vec4(reflect(-bankView,bankN),0.)*viewMatrix).xyz;
      vec3 priorSky=bankSky*(.52+.48*max(0.,direction.y));
    #endif
    vec3 imageLight=localReflection(vViewPosition,bankN,bankRough,priorSky);
    reflectedLight.indirectSpecular=mix(reflectedLight.indirectSpecular,imageLight*response,1.-smoothstep(.49,.60,${rough}));
    #ifdef USE_CLEARCOAT
      clearcoatSpecularIndirect=mix(clearcoatSpecularIndirect,imageLight*(1.-.7*bankRough),
        1.-smoothstep(.49,.60,material.clearcoatRoughness));
    #endif
  }
  #include <aomap_fragment>`;
}

// Only objects attached to this Forge. The observer sees late model loads,
// replacements and skinned equipment without scanning the scene each frame.
export class SurfaceMirrors {
  private seen=new WeakSet<T.Object3D>();
  private installed=new WeakMap<T.Material,boolean>();
  private remaining=0;
  get active(){return this.remaining>0;}
  age(dt:number){this.remaining=Math.max(0,this.remaining-dt);}
  constructor(private model:T.Group,private probe:LocalReflection){
    this.watch(model);
  }
  private watch(o:T.Object3D){
    if(this.seen.has(o))return;
    this.seen.add(o);
    if(o instanceof T.Mesh){
      const self=this,before=o.onBeforeRender;
      o.onBeforeRender=function(r,s,c,g,m,group){
        before.call(this,r,s,c,g,m,group);
        const shiny=self.installed.get(m);
        if(shiny===undefined)self.receive(m,this);
        else if(shiny)self.remaining=1;
      };
    }
    o.addEventListener("childadded",({child})=>this.watch(child));
    for(const child of o.children)this.watch(child);
  }
  private receive(m:T.Material,mesh:T.Mesh){
    // A slider can bring a previously matt material into the glossy range.
    if(m instanceof T.MeshStandardMaterial && !m.roughnessMap && m.roughness>=.60 && !(m instanceof T.MeshPhysicalMaterial))return;
    this.installed.set(m,false);
    const probe=this.probe;
    if(m instanceof T.ShaderMaterial && (m.name==="forge-van-glass"||m.name==="forge-glazing")){
      if(m.name==="forge-van-glass")Object.assign(m.uniforms,probe.uniforms);
      this.installed.set(m,true);this.remaining=1;
      return;
    }
    const physical=m instanceof T.MeshStandardMaterial;
    if(!physical && !(m instanceof T.MeshPhongMaterial))return;
    const prepare=m.onBeforeCompile,key=m.customProgramCacheKey;
    this.installed.set(m,true);this.remaining=1;
    m.customProgramCacheKey=()=>(key===T.Material.prototype.customProgramCacheKey?prepare.toString():key.call(m))+"/surround";
    m.onBeforeCompile=(shader,renderer)=>{
      prepare.call(m,shader,renderer);
      if(shader.fragmentShader.includes("vec3 localReflection(")||!shader.fragmentShader.includes("#include <aomap_fragment>"))return;
      const gear=shader.fragmentShader.includes("varying vec3 chrFinish")?"chrFinish":
        shader.fragmentShader.includes("varying vec3 vCastFinish")?"vCastFinish":"";
      const size=mesh.geometry.boundingSphere?.radius;
      const scale=mesh.matrixWorld.getMaxScaleOnAxis()/Math.max(.00001,this.model.matrixWorld.getMaxScaleOnAxis());
      Object.assign(shader.uniforms,probe.uniforms,{bankSmall:{value:!!gear||size!==undefined&&size*scale<.3}});
      shader.fragmentShader=reflectionGLSL+"\n"+shader.fragmentShader.replace("#include <aomap_fragment>",indirect(physical,gear));
    };
    m.needsUpdate=true;
  }
  // An inexpensive proxy for parallax on large nearby surfaces. Bound by
  // the nearest building face crossing each cardinal ray and the real bed.
  fit(from:Bank,b:Blockout){
    const u=this.probe.outside!,lo=u.bankLow.value,hi=u.bankHigh.value;
    const {x,y,z}=from,r=Math.max(8,from.radius+1);
    const ground=b.soil?.(x*1000,z*1000);
    lo.set(x-r,Number.isFinite(ground)?Math.min(y-.1,ground!/1000):y-2,z-r);
    hi.set(x+r,y+8,z+r);
    for(const {bounds:{min,max}} of b.roomGeometry.plans){
      if(min.y>y+2||max.y<y)continue;
      if(min.x<=x&&max.x>=x&&max.x-min.x>1){
        if(min.z>z+1)hi.z=Math.min(hi.z,min.z);
        if(max.z<z-1)lo.z=Math.max(lo.z,max.z);
      }
      if(min.z<=z&&max.z>=z&&max.z-min.z>1){
        if(min.x>x+1)hi.x=Math.min(hi.x,min.x);
        if(max.x<x-1)lo.x=Math.max(lo.x,max.x);
      }
    }
  }
}
