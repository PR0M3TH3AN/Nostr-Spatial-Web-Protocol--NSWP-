import { wetGLSL, wetLampsGLSL, type RainFilm } from "./rain-film.js";
import * as T from "three";

// All directions here are in recipe space. The same coefficients light the
// scene, the dome, and the reflection. No sampler or intermediate image.
export const horizonGLSL = `
uniform vec3 airBase, airSun, airBreak;
uniform vec2 airShower; // approach and drift
uniform vec4 airAxes;   // solar bearing and the opening under the shelf
uniform vec4 airLayer;  // strength, extinction / m, map half width, scale height / range
uniform vec4 airBed;    // valley enabled, horizontal scale, low point, phase
uniform vec3 airEye;
vec3 forgeHorizon(vec3 d){
  vec2 bearing=d.xz*inversesqrt(max(1.e-6,dot(d.xz,d.xz)));
  float toward=dot(bearing,airAxes.xy);
  float sun=max(0.,toward);
  vec3 radiance=airBase+airSun*(sun*sun+.19*toward);
  if(airShower.x>0.){
    float along=dot(bearing,airAxes.zw);
    float across=dot(bearing,vec2(airAxes.w,-airAxes.z));
    float sweep=across+.42*d.y+airShower.y;
    float curtains=.095*sin(16.*sweep)+.062*sin(39.*sweep+along);
    float gap=max(0.,along-.24*d.y*across);
    gap*=gap; gap*=gap; gap*=gap; gap*=gap;
    radiance*=1.+airShower.x*curtains;
    radiance+=airBreak*gap*gap*(.92+.56*curtains);
  }
  return max(radiance,vec3(0.));
}
// Slant path through a shallow layer. Above a valley the longest path
// points down into it. The free atmosphere remains above the low mist.
vec3 forgeSkyAir(vec3 sky,vec3 d){
  if(airLayer.x<=0.)return sky;
  float height=max(0.,airEye.y-airBed.z-2.)*airBed.x;
  float upward=max(0.,d.y);
  float slope=upward*(1.+.46*height)/airLayer.w;
  float veil=airLayer.x/(1.+slope*slope);
  return mix(sky,forgeHorizon(d),veil);
}
`;

const mist = `float forgeMist(vec3 p){
  vec2 q=clamp((p.xz-airCentre)*airBed.y+.5,0.,1.)*3.;
  vec4 x=max(1.-abs(q.x-vec4(0.,1.,2.,3.)),0.);
  vec4 z=max(1.-abs(q.y-vec4(0.,1.,2.,3.)),0.);
  float floorY=mix(airBed.z,dot(z,airHeights*x),.48);
  return 1.-smoothstep(.15,3.8,p.y-floorY+.26*sin(.15*p.x+.087*p.z+airBed.w));
}
`;
const vertex = `
uniform mat4 airFromWorld,airHeights;
uniform vec4 rainPatch;
uniform vec4 airLayer;
uniform vec2 airCentre;
uniform vec4 airBed;
uniform vec3 airEye;
varying vec4 vForgePath;
`+mist+`void forgePath(vec3 worldDelta){
  if(airLayer.x<=0. && rainPatch.w<.5){vForgePath=vec4(0.);return;}
  vec3 ray=mat3(airFromWorld)*worldDelta;
  float mist=0.;
  if(airBed.x>0.)mist=forgeMist(airEye)+2.*forgeMist(airEye+.5*ray)+forgeMist(airEye+ray);
  vForgePath=vec4(ray,mist);
}
`;
export const surfaceGLSL = horizonGLSL+`
varying vec4 vForgePath;
vec3 forgeSurfaceAir(vec3 surface){
  if(airLayer.x<=0.)return surface;
  vec3 ray=vForgePath.xyz;
  float lengthM=max(.001,length(ray));
  float extinction=airLayer.y*lengthM;
  float trans=exp(-extinction*extinction-.013*vForgePath.w*lengthM);
  if(airLayer.z>0.){
    vec2 point=airEye.xz+ray.xz;
    // Round the inside of a map corner. The smooth maximum can only
    // shorten the remaining distance, so both edges stay fully hidden.
    vec2 room=abs(point);
    float radius=min(26.,lengthM);
    float bend=max(0.,1.-abs(room.x-room.y)/radius);
    float left=airLayer.z-.25*radius*bend*bend-max(room.x,room.y);
    // A visitor near a boundary can still see the grass at their feet.
    float reach=min(min(26.,.68*airLayer.z),.86*lengthM);
    trans*=1.-airLayer.x*(1.-smoothstep(1.75,max(3.,reach),left));
  }
  return mix(forgeHorizon(ray/lengthM),surface,trans);
}
`;
/**
 * The same air for what stands in the water's picture. That picture is seen from the eye's own image under the water, so the
 * straight line from there to a thing is as long as the whole way: from the eye to the water, and on to the thing. The water
 * itself then lies in the air of the first part (`forgeSurfaceAir`). Here is the rest, so that both together are the whole.
 */
export const mirrorAirVertex = `
uniform vec4 airLayer,airBed;
uniform vec2 airCentre;
uniform mat4 airHeights;
uniform vec3 airEye;
uniform float waterLevel;
varying vec4 vForgeWay;
${mist}void forgeWay(vec3 p,vec3 below){
  vec3 way=p-below;
  float mist=0.;
  if(airBed.x>0.){
    vec3 at=mix(below,p,clamp((waterLevel-below.y)/max(.001,way.y),0.,1.));
    mist=forgeMist(at)+2.*forgeMist(.5*(at+p))+forgeMist(p);
  }
  vForgeWay=vec4(way,mist);
}
`;
export const mirrorAirGLSL = horizonGLSL+`
uniform float waterLevel;
uniform vec4 plainAir; // the haze of a world without one air: its color on the screen, and how thick it is
varying vec4 vForgeWay;
float forgeEdge(vec2 point,float lengthM){
  vec2 room=abs(point);
  float radius=min(26.,lengthM);
  float bend=max(0.,1.-abs(room.x-room.y)/radius);
  float left=airLayer.z-.25*radius*bend*bend-max(room.x,room.y);
  float reach=min(min(26.,.68*airLayer.z),.86*lengthM);
  return 1.-airLayer.x*(1.-smoothstep(1.75,max(3.,reach),left));
}
vec3 forgeMirrorAir(vec3 thing){
  vec3 way=vForgeWay.xyz;
  float whole=max(.001,length(way));
  if(airLayer.x<=0.){
    float thick=plainAir.w*whole;
    if(thick<=0.)return thing;
    // In the screen's colors, as Three.js lays it over the things themselves.
    vec3 shown=mix(plainAir.rgb,sRGBTransferOETF(vec4(thing,1.)).rgb,exp(-thick*thick));
    return sRGBTransferEOTF(vec4(shown,1.)).rgb;
  }
  float share=clamp((airEye.y-waterLevel)/max(.001,way.y),0.,1.);
  float first=share*whole;
  float trans=exp(-airLayer.y*airLayer.y*(whole*whole-first*first)-.013*vForgeWay.w*(whole-first));
  if(airLayer.z>0.)trans*=min(1.,forgeEdge(airEye.xz+way.xz,whole)/max(.001,forgeEdge(airEye.xz+share*way.xz,max(.001,first))));
  return mix(forgeHorizon(way/whole),thing,trans);
}
`;
const tone="#include <tonemapping_fragment>", fog="#include <fog_fragment>", project="#include <project_vertex>";

type Sky = {horizon:T.Color; sun:T.Vector3; light:T.Vector3; clouds:number; glare:number};
export interface AirConditions {
  valley:{value:T.Vector4}; valleyBed:{value:T.Matrix4}; valleyCentre:{value:T.Vector2};
  stormLine:{value:T.Vector4}; stormFlash:{value:number};
}
export class OneAir {
  readonly uniforms={
    airBase:{value:new T.Color()},airSun:{value:new T.Color()},airBreak:{value:new T.Color()},
    airShower:{value:new T.Vector2()},airLayer:{value:new T.Vector4(0,0,0,1)},airAxes:{value:new T.Vector4()},
    airBed:{value:new T.Vector4(0,0,0,0)},airCentre:{value:new T.Vector2()},
    airHeights:{value:new T.Matrix4()},airEye:{value:new T.Vector3()},airFromWorld:{value:new T.Matrix4()},
  };
  readonly mean=new T.Color();
  private installed=new WeakSet<T.Material>();
  private watched=new WeakSet<T.Object3D>();
  constructor(private model:T.Group,dome:T.ShaderMaterial,private rain:RainFilm){
    Object.assign(dome.uniforms,this.uniforms);
    dome.fragmentShader=horizonGLSL+dome.fragmentShader.replace("gl_FragColor=vec4(c,1.);",
      "gl_FragColor=vec4(forgeSkyAir(c,d),1.);");
    dome.needsUpdate=true;
    this.watch(model);
  }
  // Precipitation lives beside the model in world coordinates.
  precipitation(scene:T.Scene){
    const add=(o:T.Object3D)=>{if(o.name==="forge-weather")this.watch(o);};
    scene.children.forEach(add);
    scene.addEventListener("childadded",({child})=>add(child));
  }
  private watch(o:T.Object3D){
    if(this.watched.has(o))return;
    this.watched.add(o);
    if(o instanceof T.Mesh){
      const air=this, before=o.onBeforeRender;
      // The ground, batched models and water parts can exchange materials
      // without adding another mesh. Inspect only what actually draws.
      o.onBeforeRender=function(r,s,c,g,m,group){
        before.call(this,r,s,c,g,m,group);
        if((air.enabled || air.rain.enabled) && !air.installed.has(m))air.receive(m,this.name);
      };
    }
    o.addEventListener("childadded",({child})=>this.watch(child));
    for(const child of o.children)this.watch(child);
  }
  get enabled(){return this.uniforms.airLayer.value.x>0;}
  before(){if(this.enabled || this.rain.enabled)this.uniforms.airFromWorld.value.copy(this.model.matrixWorld).invert();}
  private receive(m:T.Material,name:string){
    this.installed.add(m);
    const custom=m instanceof T.ShaderMaterial;
    if(custom && m.name==="forge-glazing")name=m.name;
    if(custom && !["forge-glazing","forge-water","forge-ocean","forge-sea","forge-ribbons","forge-spray","forge-weather"].includes(name))return;
    if(!custom && !("fog" in m && m.fog))return;
    const prepare=m.onBeforeCompile, key=m.customProgramCacheKey;
    m.customProgramCacheKey=()=>(key===T.Material.prototype.customProgramCacheKey?prepare.toString():key.call(m))+"/one-air";
    m.onBeforeCompile=(shader,renderer)=>{
      prepare.call(m,shader,renderer);
      this.bind(shader,custom?name:"",m.customProgramCacheKey().startsWith("weather-natural-"));
    };
    m.needsUpdate=true;
  }
  bind(s:T.WebGLProgramParametersWithUniforms,name="",soil=false){
    let v=s.vertexShader,f=s.fragmentShader;
    if(f.includes("vec3 forgeSurfaceAir(")||!f.includes(tone))return;
    if(!name){
      if(!v.includes(project)||!f.includes(fog))return;
      v=v.replace(project,project+"\n forgePath(mvPosition.xyz*mat3(viewMatrix));");
      // Keep the original distance haze exactly when the weather clears.
      f=f.replace(fog,"if(airLayer.x<=0.){\n"+fog+"\n}");
    }else if(name==="forge-glazing"){
      v=v.replace("vEye=-pos.xyz;", "vEye=-pos.xyz; forgePath(pos.xyz*mat3(viewMatrix));");
    }else if(name==="forge-weather"){
      v=v.replace("gl_Position=projectionMatrix*view;", "forgePath(view.xyz*mat3(viewMatrix)); gl_Position=projectionMatrix*view;");
    }else if(name==="forge-ribbons"){
      v=v.replace("gl_Position = projectionMatrix", "forgePath((modelMatrix*vec4(position,1.)).xyz-cameraPosition); gl_Position = projectionMatrix");
    }else if(name==="forge-spray"){
      v=v.replace("gl_Position = projectionMatrix*eye;", "forgePath(eye.xyz*mat3(viewMatrix)); gl_Position = projectionMatrix*eye;");
    }else{
      v=v.replace("gl_Position=projectionMatrix*(viewMatrix*world);", "forgePath(world.xyz-cameraPosition); gl_Position=projectionMatrix*(viewMatrix*world);");
      f=f.replace("vec3 light=ambientTint;","sky=forgeSkyAir(sky,r); vec3 light=ambientTint;")
        .replace("vec3 bed=vec3(.11,.12,.1)*light;","vec3 bed=forgeSurfaceAir(vec3(.11,.12,.1)*light);");
    }
    if(!v.includes("forgePath("))return;
    Object.assign(s.uniforms,this.uniforms);
    s.vertexShader=vertex+v;
    // Apply the wet finish in linear light, before the shared horizon and tone mapping.
    // Water, sky and particles keep their own shaders.
    let finish="";
    const receiver=!name || name==="forge-glazing";
    if(receiver){
      Object.assign(s.uniforms,this.rain.uniforms);
      const rough=name==="forge-glazing" ? "optics.z" : f.includes("vec4 finishLight") ? "(finishLight.w>.5?finishLight.x:.65)" :
        f.includes("#include <roughnessmap_fragment>") ? "roughnessFactor" : ".65";
      const pane=name==="forge-glazing" ? "pattern.x>=0." : "false";
      finish="gl_FragColor.rgb=wetSurface(gl_FragColor.rgb,vForgePath.xyz,"+rough+","+(soil?"1.":"0.")+","+pane+");\n";
    }else s.uniforms.rainPatch=this.rain.uniforms.rainPatch;
    const share=receiver&&this.rain.mirror&&f.includes("uniform samplerCube roomCube,bankA;");
    if(name==="forge-water"||name==="forge-ocean")finish="if(!roof)";
    s.fragmentShader=surfaceGLSL+(share?"\n#define FG_WET_SURROUND\n":"")+(receiver?wetGLSL:"")+f.replace(tone,finish+"gl_FragColor.rgb=forgeSurfaceAir(gl_FragColor.rgb);\n"+tone)+
      (receiver?wetLampsGLSL(!name && f.includes("#include <lights_pars_begin>")):"");
  }
  update(s:Sky,eye:T.Vector3,extent:number,density:number,air?:AirConditions){
    const u=this.uniforms, line=air?.stormLine.value;
    const dist=line?.w?line.z-eye.x*line.x-eye.z*line.y:-100;
    const smooth=T.MathUtils.smoothstep;
    const front=smooth(dist,-54,-5)*(1-smooth(dist,113,174));
    const rain=smooth(dist,12,53);
    const mist=air?.valley.value.x??0;
    // Fade the front's contribution, never the match at the horizon.
    const strength=+(density>0 || !!line?.w || !!mist);
    u.airBed.value.set(0,0,0,0);
    if(!strength){this.clear();return;}
    if(air && mist){
      u.airBed.value.copy(air.valley.value);
      u.airHeights.value.copy(air.valleyBed.value);
      u.airCentre.value.copy(air.valleyCentre.value);
    }
    u.airEye.value.copy(eye);
    u.airShower.value.set(front,-.002*dist);
    const width=(.082+Math.min(.34,2.9*density)+.105*mist)*(1-front)+.052*front;
    u.airLayer.value.set(strength,Math.max(density,front*(.014+.019*rain)),extent,width);
    const h=Math.max(.001,Math.hypot(s.sun.x,s.sun.z)), x=line?.x??0,z=line?.y??0;
    // Face into the wind. The break is 0.24 across, as on the rolled lip.
    u.airAxes.value.set(s.sun.x/h,s.sun.z/h,-.97077*x-.24*z,-.97077*z+.24*x);
    const lit=s.light.x, glow=s.light.y;
    const base=u.airBase.value, sun=u.airSun.value, gap=u.airBreak.value;
    const light=.055+.945*lit, wet=front*light, flash=air?.stormFlash.value??0;
    base.copy(s.horizon).multiplyScalar((1-front)*(.75-.14*glow));
    base.r+=wet*(.39-.135*rain)+flash*.21;
    base.g+=wet*(.39-.125*rain)+flash*.25;
    base.b+=wet*(.35-.075*rain)+flash*.32;
    sun.setRGB(1,.71-.25*glow,.35-.22*glow)
      .multiplyScalar((1-front)*s.glare*lit*(.34+.5*glow)*(1-.53*s.clouds));
    gap.setRGB(.61,.44,.215).multiplyScalar(wet);
    // Angular mean of the two broad lobes for hemispheric illumination.
    this.mean.setRGB(base.r+.25*sun.r+.064*gap.r,base.g+.25*sun.g+.064*gap.g,base.b+.25*sun.b+.064*gap.b);
  }
  clear(){this.uniforms.airLayer.value.set(0,0,0,1);this.uniforms.airBed.value.x=0;}
}
