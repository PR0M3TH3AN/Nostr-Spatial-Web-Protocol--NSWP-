import * as T from "three";
import type { FineWalls } from "./surface-detail.js";

// Metres per projected UV in Studio's project(). Stock uses a separate
// end-grain strip above .75. Preserve its own cross section there.
const stock = {
  Oak:    [.83, .45, 0, .81],
  Walnut: [.83, .45, 0, .69],
  Steel:  [.95, .95, 2, .75],
  Cloth:  [.108, .108, 3, .76],
} as const;

export function studioDetail(owner:FineWalls, material:T.MeshStandardMaterial, finish:string) {
  if(!Object.hasOwn(stock,finish))return;
  const projection={value:new T.Vector4(...stock[finish as keyof typeof stock])};
  const compile=material.onBeforeCompile, key=material.customProgramCacheKey;
  const base=key.call(material);
  material.customProgramCacheKey=function(){
    return (key===T.Material.prototype.customProgramCacheKey ? base : key.call(this))+(owner.active(this)?"-studio-fine":"");
  };
  material.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer);
    const {fineSheet,fineRange,fineStrength}=owner.uniforms;
    Object.assign(shader.uniforms,{fineSheet,fineRange,fineStrength,stockScale:projection});
    if(!owner.active(this))return;
    shader.vertexShader="varying vec2 stockUV;\n"+shader.vertexShader.replace(
      "#include <begin_vertex>","#include <begin_vertex>\nstockUV=uv;");
    shader.fragmentShader=`
      varying vec2 stockUV;
      uniform highp sampler2DArray fineSheet;
      uniform vec2 fineRange;
      uniform float fineStrength;
      uniform vec4 stockScale;
    `+shader.fragmentShader.replace("#include <normal_fragment_maps>",`
      #include <normal_fragment_maps>
      vec2 metres=stockUV*stockScale.xy;
      vec2 dx=dFdx(metres),dy=dFdy(metres);
      vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);
      float weight=(1.-smoothstep(.65,fineRange.x,length(vViewPosition)))*fineRange.y;
      if(weight>0. && (stockScale.z>0. || stockUV.y<.75)){
        vec4 texel=textureGrad(fineSheet,vec3(metres*2.,stockScale.z),dx*2.,dy*2.);
        vec4 fibre=(texel-128./255.)*(255./127.)*weight*stockScale.w*fineStrength;
        diffuseColor.rgb*=max(.22,1.+fibre.b*.62);
        roughnessFactor=clamp(roughnessFactor-fibre.a*.25,.18,1.);
        vec3 rx=cross(sy,normal),ry=cross(normal,sx);
        float det=dot(sx,rx);
        vec3 grad=dot(fibre.rg,dx)*rx+dot(fibre.rg,dy)*ry;
        normal=normalize(normal-.5*sign(det)*grad/max(abs(det),1.e-10));
      }
    `);
  };
  return ()=>{
    material.onBeforeCompile=compile;
    material.customProgramCacheKey=key;
  };
}
