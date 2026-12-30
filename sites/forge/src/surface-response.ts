import type * as T from "three";
import { fabricGLSL, figureMaterials } from "./surface-fabric.js";
import { nearFade } from "./near-reach.js";

// The existing Lambert light loop already handles shadowing, attenuation,
// indoor sunlight and which lamps are worth sampling. Extend its direct-light
// callback only on a chosen face, with no second light list or texture fetch.
export type Response = "lacquer" | "brush" | "leather" | "linen";
export function dressShader(shader:T.WebGLProgramParametersWithUniforms,mode:Response) {
  const brush=mode==="brush", fine=shader.fragmentShader.includes("fineWeight");
  const cloth=mode==="leather" ? 4 : mode==="linen" ? 6 : 0;
  const colour=brush ? "vec3(.53,.58,.62)*(.65+dot(diffuseColor.rgb,vec3(.38,.75,.12)))" :
    cloth ? `vec3(${figureMaterials[cloth].rgb.join(",")})/255.*(1.+dressFibre.x)` :
    "diffuseColor.rgb*vec3(1.19,.87,.59)";
  shader.vertexShader=`
    uniform vec4 dressLine, dressSize;
    varying vec3 dressPosition;
    ${brush ? "uniform vec2 dressAngle; varying vec3 dressTangent;" : ""}
  `+shader.vertexShader.replace("#include <project_vertex>",`
    #ifdef USE_INSTANCING
      vec3 dressPoint=surfaceP;
      vec3 dressN=faceN;
    #else
      vec3 dressPoint=position;
      vec3 dressN=normal;
    #endif
    vec2 alongWall=dressLine.zw;
    vec2 fromWall=dressPoint.xz-dressLine.xy;
    vec2 wallN=vec2(-alongWall.y,alongWall.x);
    dressPosition=vec3(dot(fromWall,alongWall),dressPoint.y-dressSize.y,
      dot(dressN.xz,wallN)>.99 ? dot(fromWall,wallN) : 100.);
    ${brush ? `dressTangent=normalize(mat3(modelViewMatrix)*
      vec3(alongWall.x*dressAngle.x,dressAngle.y,alongWall.y*dressAngle.x));` : ""}
    #include <project_vertex>
  `);
  const response=brush ? `
      // Anisotropic GGX, with the broad direction across the brush strokes.
      vec3 t=normalize(dressTangent-n*dot(n,dressTangent));
      vec3 b=cross(n,t);
      float ht=dot(h,t),hb=dot(h,b);
      float ratio=1.+(2.2+brushStretch)*dressValues.w;
      float q=nh*nh+(ht*ht*ratio+hb*hb/ratio)/a2;
      float distribution=RECIPROCAL_PI/(a2*q*q);
  ` : `
      float q=nh*nh*(a2-1.)+1.;
      float distribution=RECIPROCAL_PI*a2/(q*q);
  `;
  const lacquer=mode!=="lacquer" ? "" : `
      // In stereo use the single narrower lobe selected before the light
      // loop. Desktop gets a dielectric top layer over the rough base.
      if(dressBudget.x<.5 && dressValues.w>0.){
        float coatF=(.04+.96*edge)*dressValues.w;
        float cq=1.-.994*nh*nh;
        float coatD=RECIPROCAL_PI*.006/(cq*cq);
        spec=spec*(1.-coatF)+vec3(coatF*coatD*.25/max(.05,vh*vh));
      }
  `;
  const scratches=brush && fine ? `
    // Pitch across the brushing in wall metres, independent of the boards.
    float across=dot(dressPosition.xy,vec2(-dressAngle.y,dressAngle.x))*640.;
    float coverage=1.-smoothstep(.33,1.,fwidth(across));
    if(targetWall){
      float tooth=fract(floor(across)*.1031);
      tooth*=tooth+33.33;
      tooth=fract(tooth*(tooth+tooth));
      float line=1.-smoothstep(.06,.28,abs(fract(across)-.5));
      float gain=${nearFade("fineRange","length(vViewPosition)")}*fineStrength;
      brushStretch=gain*(.55+coverage*(line-.34)*(.4+1.2*tooth));
    }
  ` : "";
  const fabric=cloth && fine ? `
    float pixel=length(fwidth(dressPosition.xy));
    if(targetWall && dressMix>0.){
      float gain=${nearFade("fineRange","length(vViewPosition)")}*fineStrength;
      ${cloth===6 ? "gain*=threadFade(length(vViewPosition));" : ""}
      if(gain>0.){
        dressFibre=fabric(${cloth},vec3(dressPosition.xy,0.),pixel)*gain;
        ${cloth===4 ? `
          vec2 inset=min(dressPosition.xy,dressSize.xz-dressPosition.xy);
          float edge=min(inset.x,inset.y);
          float rub=1.-smoothstep(.002,.017,edge);
          float fold=1.-smoothstep(0.,.002+pixel,abs(edge-.009));
          dressFibre.xy+=gain*vec2(.17*rub-.09*fold,.07*rub);
        ` : ""}
      }
    }
    vec2 relief=vec2(dFdx(dressFibre.x),dFdy(dressFibre.x))*.0008/max(.0002,pixel);
    vec3 fibreGrad=normalize(dFdx(-vViewPosition))*relief.x+normalize(dFdy(-vViewPosition))*relief.y;
  ` : "";
  shader.fragmentShader=(brush || cloth ? "#define FG_OVERLAY\n" : "")+shader.fragmentShader.replace("#include <lights_lambert_pars_fragment>",`
    #include <lights_lambert_pars_fragment>
    uniform vec4 dressSize, dressValues;
    uniform vec2 dressBudget;
    varying vec3 dressPosition;
    ${brush ? "uniform vec2 dressAngle; varying vec3 dressTangent; float brushStretch=0.;" : ""}
    ${cloth && fine ? fabricGLSL : ""}
    float dressMix, dressRough;
    vec3 dressF0, dressNormal;
    void wallDirect(const in IncidentLight light,const in vec3 p,const in vec3 diffuseN,
      const in vec3 v,const in vec3 cn,const in LambertMaterial mat,inout ReflectedLight reflected){
      RE_Direct_Lambert(light,p,diffuseN,v,cn,mat,reflected);
      if(dressMix<=0.)return;
      vec3 n=dressNormal;
      float nl=saturate(dot(n,light.direction));
      if(nl<=0.)return;
      vec3 h=normalize(light.direction+v);
      float nh=saturate(dot(n,h)),nv=max(.025,dot(n,v)),vh=saturate(dot(v,h));
      float a=dressRough*dressRough,a2=a*a;
      ${response}
      float k=(dressRough+1.)*(dressRough+1.)*.125;
      float visibility=.25/(mix(nl,1.,k)*mix(nv,1.,k));
      float f=1.-vh,edge=f*f*f*f*f;
      vec3 spec=mix(dressF0,vec3(1.),edge)*distribution*visibility;
      ${lacquer}
      reflected.directSpecular+=light.color*(nl*dressMix)*spec;
    }
    #undef RE_Direct
    #define RE_Direct wallDirect
  `).replace("#include <color_fragment>",`
    #include <color_fragment>
    bool targetWall=abs(dressPosition.z)<.0015 &&
      all(greaterThanEqual(dressPosition.xy,vec2(0.))) &&
      all(lessThanEqual(dressPosition.xy,dressSize.xz));
    dressMix=targetWall ? (1.-smoothstep(2.,5.,length(vViewPosition)))*dressBudget.y : 0.;
    ${scratches}
    ${cloth ? "vec3 dressFibre=vec3(0.);" : ""}
    ${fabric}
  `).replace("#include <normal_fragment_maps>",`
    vec3 originalN=normal, coarseN=normal;
    #include <normal_fragment_maps>
  `).replace("#include <lights_lambert_fragment>",`
    if(dressMix>0.){
      ${cloth && fine ? "normal=normalize(normal-fibreGrad);" : ""}
      dressNormal=normalize(mix(originalN,normal,dressValues.z));
      normal=normalize(mix(coarseN,dressNormal,dressMix));
      // Keep the authored roughness variation, including maps.
      dressRough=dressValues.y${cloth ? "" : "+(finishLight.w>.5 ? .25*(finishLight.x-.68) : 0.)"};
      ${cloth ? "dressRough-=dressFibre.y;" : brush ? "" : "dressRough=mix(dressRough,.27,dressBudget.x*dressValues.w);"}
      dressRough=clamp(dressRough,dressBudget.x>.5 ? .32 : .23,1.);
      float metal=dressValues.x;
      vec3 base=${colour};
      ${cloth ? "base*=1.+dressFibre.z*pow(1.-saturate(dot(dressNormal,normalize(vViewPosition))),2.);" : ""}
      dressF0=mix(vec3(.04),base,metal);
      diffuseColor.rgb=mix(diffuseColor.rgb,base*(1.-metal)*.96,dressMix);
      finishLight.yz*=1.-dressMix;
      if(dressMix>=1.)finishLight.w=0.;
    }
    #include <lights_lambert_fragment>
  `).replace("#include <opaque_fragment>",`
    if(dressMix>0.){
      // Reuse the room's existing reflection, falling back to the coat sky.
      vec3 env=${shader.fragmentShader.includes("vec3 localReflection(")
        ? "localReflection(vViewPosition,dressNormal,dressRough,coatSky)" : "coatSky"};
      outgoingLight+=reflectedLight.directSpecular*mix(.35,1.,openness)
        +dressMix*env*dressF0*(1.-.75*dressRough)*(.05+.31*openness*bounce);
    }
    #include <opaque_fragment>
  `);
}
