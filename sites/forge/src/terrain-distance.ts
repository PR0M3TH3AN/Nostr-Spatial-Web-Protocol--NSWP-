// The lookup is a function of the two inputs to a layer's slope mask,
// not a top-down map. A cliff, a cave and the ground above it therefore
// use their own interpolated normals, noise, paint and exposure.
import * as T from "three";
import { LAYER_FLOATS } from "./terrain-rules.js";

const intervals=256,side=intervals+1;
const clamp=(v:number)=>Math.min(1,Math.max(0,v));
const smooth=(v:number)=>v*v*(3-2*v);

// One channel per non-base layer. Height still comes from the fragment,
// so an upper snow line follows the actual terrain even during edits.
function signature(d:Float32Array){
  const n=d[0];
  if(n<3||n>5)return;
  let key=String(n);
  for(let i=0;i<n-1;i++){
    const j=4+i*LAYER_FLOATS;
    if(d[j+7]>0||i>0&&(d[j+4]>-1e4||d[j+5]<1e4))return;
    const lo=d[j],hi=d[j+1],fade=.5/d[j+2];
    // A fade spans twice its angle. Its narrowest projection onto the
    // table is at the end nearest horizontal, where dUp/dAngle is
    // smallest. Noise tilts the edge along the second lookup axis.
    // Require six samples across the fade and avoid overlapping ramps.
    const angle=lo>-1e4?lo:hi, rad=Math.PI/180;
    if(fade<4 || hi-lo<2*fade)return;
    if(angle<1e4){
      const across=intervals*fade*rad*Math.sin((angle-fade)*rad)/Math.hypot(1,d[j+11]);
      if(angle<fade+4 || across<6)return;
    }
    key+=":"+[lo,hi,d[j+2],d[j+11]].join(",");
  }
  return key;
}

function fill(bytes:Uint8Array,d:Float32Array){
  // Same ranges as the shader. The source noise in [0,1] puts both
  // fleck and wide edge noise inside [-1,1].
  bytes.fill(255); // an earlier base layer covers every row below it
  for(let i=0;i<d[0]-1;i++){
    const j=4+i*LAYER_FLOATS;
    const lo=d[j],hi=d[j+1],scale=d[j+2],breakup=d[j+11];
    for(let y=0;y<side;y++){
      const edge=y*(2/intervals)-1;
      const first=edge*breakup-1;
      for(let x=0;x<side;x++){
        const up=first+x*(2/intervals),a=Math.min(Math.abs(up),1);
        const deg=Math.sqrt(1-a)*(89.9962+a*(-12.1533+a*(4.2548-1.0731*a)));
        const angle=up<0?180-deg:deg;
        const mask=smooth(clamp(Math.min(angle-lo,hi-angle)*scale+.5));
        bytes[4*(y*side+x)+i]=Math.round(255*mask);
      }
    }
  }
}

export class TerrainDistance {
  private texture?:T.DataTexture;
  private key?:string;
  active?:T.DataTexture;
  set(block?:Float32Array){
    const key=block&&signature(block);
    this.active=undefined;
    if(!key||!block)return;
    if(!this.texture){
      const texture=this.texture=new T.DataTexture(new Uint8Array(4*side*side),side,side);
      texture.magFilter=texture.minFilter=T.LinearFilter;
      texture.generateMipmaps=false;
    }
    if(this.key!==key){
      fill(this.texture.image.data as Uint8Array,block);
      this.texture.needsUpdate=true;
      this.key=key;
    }
    this.active=this.texture;
  }
  dispose(){
    this.texture?.dispose();
    this.texture=this.key=this.active=undefined;
  }
}

// The same material colors and grain terms as the live stack. Constant
// offsets avoid dynamic UBO reads. Packed rows beyond a short list are
// zero and a weight of one at the base makes their contribution zero.
const color=(i:number)=>{
  const at=1+i*LAYER_FLOATS/4;
  return `forgeLand[${at+2}].rgb*(forgeLand[${at+5}].x+dot(noiseA,forgeLand[${at+3}])+dot(noiseB,forgeLand[${at+4}])+forgeLand[${at+5}].w*bed.r)`;
};

// The table holds slope weights only. Coverage and top height still
// vary with live patch noise, world height and the current palette.
export const cachedMasks=`
        vec2 maskUV=(vec2(vUp,edgeNoise)*${intervals/2}.+${intervals/2+.5})/${side}.;
        vec4 masks=textureLod(forgeBakeIndex,maskUV,0.);
        // Preserve sharp patch edges and coverage edits in full precision.
        vec4 coverage=vec4(forgeLand[1].w,forgeLand[7].w,forgeLand[13].w,forgeLand[19].w);
        masks*=clamp((coverage-patches)*5.+coverage,0.,1.);
        vec4 heights=forgeLand[2];
        if(heights.x>-1e4||heights.y<1e4){
          float noise=edgeNoise*forgeLand[3].w;
          float h=clamp(min(p.y+noise*(8.+2./heights.z)-heights.x,heights.y-p.y-noise*(8.+2./heights.z))*heights.z+.5,0.,1.);
          masks.x*=h*(h*(3.-2.*h));
        }
`;

export function distantStack(stack:string,maskTrial=0){
  return `
      // All texture derivatives and the region sample precede this
      // per-fragment choice. Keep the full rule inside every painted
      // region and fade back before the original .004 share cutoff.
      float distant=forgeDistant&&!coatOn&&closeUp==0.?
        smoothstep(${maskTrial===1?"32.,48.":"22.,34."},length(vViewPosition))*(1.-smoothstep(0.,.004,landW)):0.;
      if(distant<1.){
        ${stack}
      }
      if(distant>0.){
${cachedMasks}
        vec3 farColor=${color(4)};
        farColor=mix(farColor,${color(3)},masks.w);
        farColor=mix(farColor,${color(2)},masks.z);
        farColor=mix(farColor,${color(1)},masks.y);
        farColor=mix(farColor,${color(0)},masks.x);
        oGround=mix(oGround,farColor*(1.-landW),distant);
      }`;
}
