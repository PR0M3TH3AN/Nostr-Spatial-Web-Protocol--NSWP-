import * as T from "three";
import { weatherTile } from "./weathering.js";
import { forgeLighting } from "./light-lod.js";

// The chosen stone carries a coordinate frame, including across detail
// changes. No UV seam around a column, no stretching across the cap and
// no dependence on the position, turn or size of the placed specimen.
export function rockMaterial(){
  const m=new T.MeshPhongMaterial({vertexColors:true,shininess:13,specular:0x665f58});
  m.customProgramCacheKey=()=>"forge-rock-joints-v2";
  m.onBeforeCompile=shader=>{
    const fields="varying vec3 rockAt; varying vec2 rockFace;\n";
    shader.uniforms.cragTile={value:weatherTile()};
    shader.vertexShader=fields+"attribute vec3 specimenPosition; attribute float rockKind;\n"+
      shader.vertexShader.replace("#include <begin_vertex>",`#include <begin_vertex>
      rockAt=specimenPosition;
      rockFace=vec2(normal.y,rockKind);`);
    shader.fragmentShader=fields+`
      uniform sampler2D cragTile;
      vec4 rockGrain(vec3 p,vec3 w){
        return texture2D(cragTile,p.zy)*w.x+
               texture2D(cragTile,p.xz)*w.y+
               texture2D(cragTile,p.xy)*w.z;
      }
    `+shader.fragmentShader.replace("#include <lights_fragment_begin>",forgeLighting)
    .replace("#include <color_fragment>",`#include <color_fragment>
      vec3 r=rockAt;
      vec3 planeNormal=normalize(cross(dFdx(r),dFdy(r)));
      vec3 weights=planeNormal*planeNormal;
      weights=weights*weights;
      weights/=max(.001,weights.x+weights.y+weights.z);
      vec4 crust=rockGrain(r*1.13,weights);
      vec4 grit=rockGrain(r*5.77+vec3(.31,.58,.07),weights);
      float rockType=rockFace.y;
      bool desert=rockType>4.5;
      bool sheet=abs(rockType-2.)<.4;
      bool lava=abs(rockType-3.)<.4;
      // A joint cuts through every projection, with a second fault
      // terminating at it. Feather the hairline over one screen pixel.
      float warp=(crust.g-.5)*.103+(grit.r-.5)*.017;
      float cut=r.x+.37*r.z+.28*r.y+warp;
      float branch=r.z-.56*r.x+.36*r.y-warp;
      float split=abs(fract(cut*1.51+.2)-.5)/1.51;
      float crack=min(split,abs(branch-.13)+max(0.,.21-cut));
      float px=max(.0007,length(fwidth(r)));
      float hair=(1.-smoothstep(.002,.006+px*.65,crack))*
        (1.-smoothstep(.016,.06,px))*smoothstep(.25,.57,crust.r+.12*grit.g);
      float lip=smoothstep(.003,.009+px,crack)*(1.-smoothstep(.014,.024+px,crack));
      float layers=sheet?12.5:desert?7.4:3.15;
      float altitude=r.y+dot(r.xz,sheet?vec2(.08,-.35):vec2(.11,-.13))+.41*warp;
      float seam=abs(fract(altitude*layers)-.5);
      float strata=(1.-smoothstep(.013,.104,seam))*(1.-smoothstep(.18,.62,px*layers));
      float topRock=smoothstep(.14,.86,mix(rockFace.x,planeNormal.y,.64)+warp);
      float footRock=smoothstep(-.10,.22,r.y+warp);
      float broken=.57+.45*crust.r+.36*grit.g+.2*crust.a;
      diffuseColor.rgb*=broken*(1.-strata*(sheet||desert?.39:.17));
      diffuseColor.rgb*=1.-.73*hair+.12*lip*(1.-smoothstep(.012,.06,px));
      // Dust catches on warm shelves, lichen follows damp, shaded joints.
      float patchy=smoothstep(.48,.70,crust.g+.19*(grit.g-.5)+.15*hair+.18*(1.-footRock));
      vec3 dust=desert?vec3(.72,.46,.24):vec3(.56,.52,.43);
      diffuseColor.rgb=mix(diffuseColor.rgb,dust*(.68+.39*grit.r),topRock*(.12+.34*patchy)*(lava?.32:1.));
      float moss=(desert?.07:lava?.24:.73)*patchy*(.22+.78*topRock);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.115,.153,.049)*(.45+.98*grit.g),moss);
      diffuseColor.rgb*=.46+.54*footRock;`)
    .replace("#include <normal_fragment_maps>",`#include <normal_fragment_maps>
      specularStrength*=.074;
      vec3 facet=normalize(cross(dFdx(-vViewPosition),dFdy(-vViewPosition)));
      float chip=rockType>.5&&rockType<1.5?.28:lava?.89:.62;
      normal=normalize(mix(normal,facet,chip)+vec3(grit.g-.5,crust.b-.5,grit.r-.5)*.18);`);
  };
  return m;
}
