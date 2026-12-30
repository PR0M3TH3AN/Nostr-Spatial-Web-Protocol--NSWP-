import { closeKinds, groundSide as n } from "./ground-kinds.js";

const area=n*n, tau=2*Math.PI;
const texel=(x:number,y:number)=>(y&(n-1))*n+(x&(n-1));
const unit=(t:number)=>Math.min(1,Math.max(0,t));
const byte=(v:number)=>Math.round(unit(v)*255);
const smooth=(t:number)=>t*t*(3-2*t);
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;

// Work in texels on a torus. Even a pebble or a root that crosses two
// edges is one object. Compute slopes only after the whole bed is built.
export function groundTiles() {
  let seed=17183;
  const rand=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  const field=Float32Array.from({length:area},()=>rand()-.5);
  function noise(x:number,y:number,size:number){
    x/=size;y/=size;
    const i=Math.floor(x),j=Math.floor(y),s=smooth(x-i),t=smooth(y-j),mask=n/size-1;
    const at=(a:number,b:number)=>field[(a&mask)+n*(b&mask)]!;
    return mix(mix(at(i,j),at(i+1,j),s),mix(at(i,j+1),at(i+1,j+1),s),t);
  }
  const out=new Uint8Array(area*closeKinds.length*4);
  const height=new Float32Array(area),tone=new Float32Array(area);
  for(const [layer,kind] of closeKinds.entries()){
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const i=texel(x,y),grit=field[i]!,fine=noise(x,y,4),middle=noise(x,y,16),broad=noise(x,y,64);
      if(kind.name==="pebbles"){
        height[i]=.10+.09*fine+.095*grit+.08*middle;
        tone[i]=.25+.20*grit+.18*fine+.08*middle;
      }else if(kind.name==="sand"){
        // Long shallow windward faces, short lee faces. Ripples divide
        // where the smaller train crosses a broad tongue of level sand.
        const wave=tau*(y*11+x*2)/n+2.6*broad+1.8*noise(x,y,128)+.24*middle;
        const cross=tau*(y*8-x*2)/n+2*noise(y+27,x,64);
        const dune=smooth(unit(.66+1.7*noise(x+71,y,128)+.42*broad));
        const crest=(Math.sin(wave)-.27*Math.sin(2*wave))*.185*dune
          +.070*Math.sin(cross)*(1-dune)+.105*broad;
        const glint=grit>.46?.13:0;
        height[i]=.50+crest+.105*grit+.08*fine+.08*middle;
        tone[i]=.49+.26*crest+.23*grit+.08*fine+.07*middle+glint;
      }else if(kind.name==="rock"){
        // Fractured, tilted slabs. The two nearest cuts give a bevel
        // distance even where the joint changes direction.
        const u=(x+7*middle+2*fine+24*broad)/64,v=(y+8*noise(y,x,32)+3*noise(y,x,8))/64;
        let a=10,b=10,chip=0,pitch=0,along=0;
        for(let j=Math.floor(v)-2;j<=Math.floor(v)+2;j++)for(let k=Math.floor(u)-2;k<=Math.floor(u)+2;k++){
          const key=(j&7)*n+(k&7),dx=u-k-.5-1.04*field[key]!,dy=v-j-.5-.91*field[key+9]!;
          // Thin slabs among broad ones. A weighted cut can eliminate
          // a small cell altogether, without an outline around its centre.
          const d=.72*dx*dx+1.34*dy*dy+.41*dx*dy+.82*field[key+69]!;
          if(d<a){
            b=a;a=d;chip=field[key+22]!;
            pitch=.36*(dx*field[key+38]!+dy*field[key+54]!);
            along=.34*dx+dy;
          }else if(d<b)b=d;
        }
        const lip=smooth(unit((b-a)*4.4)),flake=noise(x+2*y,y,8);
        // Short fractures within the rock. Some lose a thin triangular
        // corner to the same bedding plane instead of cracking through.
        const fault=along+.65*chip+.18*middle+.054*fine;
        const chipped=unit(.36+chip+.55*broad+.62*middle);
        const split=(1-smooth(unit(Math.abs(fault)*13)))*chipped;
        const step=unit(.5+fault*19)*chipped;
        height[i]=.20+.50*lip+.31*chip+pitch+.105*middle+.047*fine+.075*flake+.026*grit-.30*split-.17*step;
        tone[i]=.27+.25*lip+.32*chip+.13*flake+.10*middle+.11*grit-.16*split-.06*step;
      }else{
        const clump=unit(.46+1.3*middle+.64*broad+.72*fine);
        const sprout=noise(y+30,x,2);
        height[i]=.22+.51*clump+.21*sprout+.09*grit;
        tone[i]=.27+.39*clump+.28*sprout+.22*grit;
      }
    }
    if(kind.name==="pebbles"){
      // Set the largest stones first, then pack the openings with chips.
      for(const [count,min,span] of [[550,9,9],[2400,4,6],[6500,1.6,3]] as const){
        for(let k=0;k<count;k++){
          const x=rand()*n,y=rand()*n,a=min+span*rand(),b=a*(.52+.46*rand());
          const angle=rand()*tau,c=Math.cos(angle),s=Math.sin(angle);
          if(height[texel(Math.floor(x),Math.floor(y))]!>.25)continue;
          const top=.19+Math.min(.8,a*.046)*(.78+.34*rand()),albedo=.40+.35*rand(),skew=.33*(rand()-.5);
          const r=Math.ceil(a*1.14);
          for(let j=-r;j<=r;j++)for(let k=-r;k<=r;k++){
            const i=texel(Math.floor(x)+k,Math.floor(y)+j);
            const u=(k*c+j*s)/a,v=(j*c-k*s)/b;
            const d=u*u*(1+skew*v)+v*v*(1+skew*u)+.09*noise(x+k,y+j,4);
            if(d>=1)continue;
            const face=Math.sqrt(1-d),h=.08+(top-.08)*face+.018*field[i]!;
            if(h<=height[i]!)continue;
            height[i]=h;
            tone[i]=albedo-.20*(1-face)+.052*field[i]!+.045*noise(x+k,y+j,4);
          }
        }
      }
    }
    if(kind.name==="moss"){
      for(let k=0;k<1300;k++){
        let x=n*rand(),y=n*rand(),a=rand()*tau;
        const len=5+rand()*34;
        for(let j=0;j<len;j++){
          a+=.4*(rand()-.5);x+=.7*Math.cos(a);y+=.7*Math.sin(a);
          const i=texel(Math.floor(x),Math.floor(y));
          height[i]=Math.max(height[i]!,.38+.17*(1-j/len));
          tone[i]=mix(tone[i]!,.67,.48);
        }
      }
    }
    const factor=kind.depth*n/(kind.span*2);
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const i=texel(x,y),p=(layer*area+i)*4;
      out[p]=byte(height[i]!);
      out[p+1]=byte(.5+.25*factor*(height[texel(x+1,y)]!-height[texel(x-1,y)]!));
      out[p+2]=byte(.5+.25*factor*(height[texel(x,y+1)]!-height[texel(x,y-1)]!));
      out[p+3]=byte(tone[i]!);
    }
  }
  return out;
}
