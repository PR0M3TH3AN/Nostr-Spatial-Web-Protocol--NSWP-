import type * as T from "three";
import { fabricGLSL } from "./surface-fabric.js";

// Call last on ChrSkin's colour pass. Keep its palette, joint blend,
// chrFinish and vertex colours. The depth pass needs no surface work.
export function figureDetail(shader:T.WebGLProgramParametersWithUniforms,range:T.IUniform<T.Vector2>){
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
    ${fabricGLSL}
    vec3 skinTransmission=vec3(0.);
    void figureDirect(const in IncidentLight light,const in vec3 p,const in vec3 n,
      const in vec3 v,const in vec3 cn,const in BlinnPhongMaterial mat,inout ReflectedLight reflected){
      RE_Direct_BlinnPhong(light,p,n,v,cn,mat,reflected);
      reflected.directDiffuse+=light.color*skinTransmission*max(0.,-dot(v,light.direction));
    }
    #undef RE_Direct
    #define RE_Direct figureDirect
  `).replace("#include <lights_fragment_begin>",`
    float closeUp=(1.-smoothstep(.65,figureRange.x,length(vViewPosition)))*figureRange.y;
    float footprint=length(fwidth(restPoint));
    if(closeUp>0. && surfaceId>=1 && surfaceId<=7){
      float rim=1.-saturate(dot(normal,normalize(vViewPosition)));
      rim*=rim;
      if(surfaceId<=3){
        float pores=fibreNoise(restPoint*510.)*(1.-smoothstep(.0007,.002,footprint));
        material.diffuseColor*=1.+.07*pores*closeUp;
        material.specularStrength*=1.+.32*pores*closeUp;
        // Figure vertices carry colour and a finish, no thickness field.
        float glow=surfaceId==1 ? .055 : (surfaceId==2 ? .037 : .022);
        skinTransmission=vec3(1.,.18,.055)*closeUp*glow*(.09+rim);
      }else{
        vec3 fibre=fabric(surfaceId,restPoint,footprint)*closeUp;
        material.diffuseColor*=max(.32,1.+fibre.x+rim*fibre.z);
        material.specularStrength*=1.+3.*fibre.y;
        material.specularShininess*=1.+2.*fibre.y;
      }
    }
    #include <lights_fragment_begin>
  `);
}
