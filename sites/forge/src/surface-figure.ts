import type * as T from "three";
import { fabricGLSL, fibreNoiseGLSL } from "./surface-fabric.js";
import { nearFade } from "./near-reach.js";

// Call last on ChrSkin's colour pass. Keep its palette, joint blend,
// chrFinish and vertex colours. The depth pass needs no surface work.
export function figureDetail(shader:T.WebGLProgramParametersWithUniforms,range:T.IUniform<T.Vector2>, sample=true){
  shader.uniforms.figureRange=range;
  shader.vertexShader=`
    attribute float chrSurfaceId;
    flat out int surfaceId;
    varying vec3 restPoint;
  `+shader.vertexShader.replace("#include <begin_vertex>",`
    #include <begin_vertex>
    surfaceId=int(chrSurfaceId+.5);
    restPoint=position;
  `);
  shader.fragmentShader=shader.fragmentShader.replace("#include <lights_phong_pars_fragment>",`
    #include <lights_phong_pars_fragment>
    flat in int surfaceId;
    varying vec3 restPoint;
    uniform vec2 figureRange;
    ${sample ? fabricGLSL : fibreNoiseGLSL}
    vec3 skinTransmission=vec3(0.);
    void figureDirect(const in IncidentLight light,const in vec3 p,const in vec3 n,
      const in vec3 v,const in vec3 cn,const in BlinnPhongMaterial mat,inout ReflectedLight reflected){
      RE_Direct_BlinnPhong(light,p,n,v,cn,mat,reflected);
      float behind=max(0.,-dot(v,light.direction))*max(0.,-dot(n,light.direction));
      reflected.directDiffuse+=light.color*skinTransmission*behind;
    }
    #undef RE_Direct
    #define RE_Direct figureDirect
  `).replace("#include <lights_fragment_begin>",`
    float closeUp=${nearFade("figureRange","length(vViewPosition)")};
    float footprint=length(fwidth(restPoint));
    ${sample ? "float bend=length(fwidth(normal))/max(.0001,footprint);" : ""}
    if(closeUp>0. && surfaceId>=1 && surfaceId<=${sample ? 7 : 3}){
      float rim=1.-saturate(dot(normal,normalize(vViewPosition)));
      rim*=rim;
      if(surfaceId<=3){
        float pores=fibreNoise(restPoint*510.)*(1.-smoothstep(.0007,.002,footprint));
        material.diffuseColor*=1.+.07*pores*closeUp;
        material.specularStrength*=1.+.32*pores*closeUp;
        // Figure vertices carry colour and a finish, no thickness field.
        float glow=surfaceId==1 ? .055 : (surfaceId==2 ? .037 : .022);
        skinTransmission=vec3(1.,.25,.09)*closeUp*glow*(.025+rim);
      }${sample ? `else{
        vec3 fibre=fabric(surfaceId,restPoint,footprint)*closeUp;
        if(surfaceId==6)fibre*=threadFade(length(vViewPosition));
        if(surfaceId==4 && bend>12.){
          float fold=1.-smoothstep(0.,.095,abs(fibreNoise(restPoint*85.)));
          fibre.x-=.12*fold*closeUp*smoothstep(12.,45.,bend);
        }
        material.diffuseColor*=max(.32,1.+fibre.x+rim*fibre.z);
        material.specularStrength*=1.+3.*fibre.y;
        material.specularShininess*=1.+2.*fibre.y;
      }` : ""}
    }
    #include <lights_fragment_begin>
  `);
}
