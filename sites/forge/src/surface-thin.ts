import { nearFade } from "./near-reach.js";
import * as T from "three";

// Millimetres of material at each vertex. The curve is shared by every
// profile. Depth, tint and edge wrap all use the same single sample.
export const thinProfiles = {
  candle: {colour:0xffa642, distance:9, thickness:1, wrap:0, strength:.68},
  hand:   {colour:0xff8955, distance:7.4, thickness:1, wrap:.38, strength:.43},
  leaf:   {colour:0xb4ed44, distance:.31, thickness:1, wrap:0, strength:.38},
};
export type ThinExample = keyof typeof thinProfiles;
export function falloffTable(){
  const data=new Uint8Array(64);
  for(let i=0;i<data.length;i++)data[i]=Math.round(255*Math.exp(-8*i/63));
  const map=new T.DataTexture(data,64,1,T.RedFormat);
  map.magFilter=map.minFilter=T.LinearFilter;
  map.needsUpdate=true;
  return map;
}

// Shared by the live light loop and the tour's isolated comparison lamp.
export function thinBack(profile:typeof thinProfiles[ThinExample]) {
  return `
      // Soft wrap onto the silhouette, only from a source behind the hand.
      float back=max(0.,-dot(n,light.direction));
      ${profile.wrap ? `
        float rim=1.-saturate(dot(n,v));
        back=max(back,${profile.wrap}*rim*rim*smoothstep(0.,.15,back))*max(0.,-dot(v,light.direction));
      ` : ""}`;
}

export function thinPass(profile:typeof thinProfiles[ThinExample]) {
  return `
      float depth=clamp(thinDepth*thinScale*.125,0.,1.);
      float pass=textureLod(thinCurve,vec2((.5+63.*depth)/64.,.5),0.).r;
      ${profile.wrap ? "pass*=.10+.90*smoothstep(.10,.34,pass);" : ""}`;
}

export function thinLight(shader:T.WebGLProgramParametersWithUniforms, table:T.DataTexture,
  profile:typeof thinProfiles[ThinExample], range:T.IUniform<T.Vector2>) {
  const {colour,distance,thickness,strength}=profile;
  Object.assign(shader.uniforms,{
    thinCurve:{value:table},thinTint:{value:new T.Color(colour).multiplyScalar(strength)},
    thinScale:{value:thickness/Math.max(.01,distance)},thinRange:range,
  });
  shader.vertexShader="attribute float depthMM; varying float thinDepth;\n"+shader.vertexShader.replace(
    "#include <begin_vertex>","#include <begin_vertex>\nthinDepth=depthMM;");
  shader.fragmentShader=shader.fragmentShader.replace("#include <lights_lambert_pars_fragment>",`
    #include <lights_lambert_pars_fragment>
    varying float thinDepth;
    uniform sampler2D thinCurve;
    uniform vec3 thinTint;
    uniform float thinScale;
    uniform vec2 thinRange;
    vec3 lightBehind=vec3(0.);
    void throughDirect(const in IncidentLight light,const in vec3 p,const in vec3 n,
      const in vec3 v,const in vec3 cn,const in LambertMaterial mat,inout ReflectedLight reflected){
      RE_Direct_Lambert(light,p,n,v,cn,mat,reflected);
      ${thinBack(profile)}
      lightBehind+=light.color*back;
    }
    #undef RE_Direct
    #define RE_Direct throughDirect
  `).replace("#include <lights_fragment_end>",`
    #include <lights_fragment_end>
    float nearLight=${nearFade("thinRange","length(vViewPosition)")};
    if(nearLight>0.){
      ${thinPass(profile)}
      reflectedLight.directDiffuse+=lightBehind*thinTint*(RECIPROCAL_PI*pass*nearLight);
    }
  `);
}
