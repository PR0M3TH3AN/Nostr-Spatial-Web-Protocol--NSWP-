import type * as T from "three";

// The existing Lambert light loop already handles shadowing, attenuation,
// indoor sunlight and which lamps are worth sampling. Extend its direct-light
// callback only on a chosen face, with no second light list or texture fetch.
export type Response = "lacquer" | "brush";
export function dressShader(shader:T.WebGLProgramParametersWithUniforms,mode:Response) {
  const brush=mode==="brush";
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
      float ratio=1.+2.2*dressValues.w;
      float q=nh*nh+(ht*ht*ratio+hb*hb/ratio)/a2;
      float distribution=RECIPROCAL_PI/(a2*q*q);
  ` : `
      float q=nh*nh*(a2-1.)+1.;
      float distribution=RECIPROCAL_PI*a2/(q*q);
  `;
  const lacquer=brush ? "" : `
      // In stereo use the single narrower lobe selected before the light
      // loop. Desktop gets a dielectric top layer over the rough base.
      if(dressBudget.x<.5 && dressValues.w>0.){
        float coatF=(.04+.96*edge)*dressValues.w;
        float cq=1.-.994*nh*nh;
        float coatD=RECIPROCAL_PI*.006/(cq*cq);
        spec=spec*(1.-coatF)+vec3(coatF*coatD*.25/max(.05,vh*vh));
      }
  `;
  shader.fragmentShader=shader.fragmentShader.replace("#include <lights_lambert_pars_fragment>",`
    #include <lights_lambert_pars_fragment>
    uniform vec4 dressSize, dressValues;
    uniform vec2 dressBudget;
    varying vec3 dressPosition;
    ${brush ? "varying vec3 dressTangent;" : ""}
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
  `).replace("#include <normal_fragment_maps>",`
    vec3 originalN=normal, coarseN=normal;
    bool targetWall=abs(dressPosition.z)<.0015 &&
      all(greaterThanEqual(dressPosition.xy,vec2(0.))) &&
      all(lessThanEqual(dressPosition.xy,dressSize.xz));
    dressMix=targetWall ? (1.-smoothstep(2.,5.,length(vViewPosition)))*dressBudget.y : 0.;
    #include <normal_fragment_maps>
  `).replace("#include <lights_lambert_fragment>",`
    if(dressMix>0.){
      dressNormal=normalize(mix(originalN,normal,dressValues.z));
      normal=normalize(mix(coarseN,dressNormal,dressMix));
      // Keep the authored roughness variation, including maps.
      dressRough=dressValues.y+(finishLight.w>.5 ? .25*(finishLight.x-.68) : 0.);
      ${brush ? "" : "dressRough=mix(dressRough,.27,dressBudget.x*dressValues.w);"}
      dressRough=clamp(dressRough,dressBudget.x>.5 ? .32 : .23,1.);
      float metal=dressValues.x;
      vec3 base=${brush ? "vec3(.53,.58,.62)*(.65+dot(diffuseColor.rgb,vec3(.38,.75,.12)))" : "diffuseColor.rgb*vec3(1.19,.87,.59)"};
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
