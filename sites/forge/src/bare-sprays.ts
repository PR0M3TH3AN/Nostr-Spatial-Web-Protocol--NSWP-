// Each quarter of the foliage sheet gets independent coverage-preserving mips.
// All paths start at the bottom centre of a quarter, on the parent twig.
export function stream(seed:number){
  let s=seed|0;
  return ()=>((s=Math.imul(s,1664525)+1013904223|0)>>>0)/4294967296;
}
/** `vinesOnly`: into the first quarter, which no twig of a leafy tree uses. */
export function sprays(atlas:Uint8Array,n:number,seed:number,vinesOnly=false,sleeve=false){
  const side=n/2,scale=side/128;
  for(let cell=vinesOnly?3:0;cell<4;cell++){
    const r=stream(seed+cell*743),place=vinesOnly?0:cell,ox=(place%2)*side,oy=n+(place>>1)*side;
    let grey=0;
    function stroke(x:number,y:number,u:number,v:number,w:number,rust=false){
      const steps=Math.max(1,Math.ceil(Math.hypot(u-x,v-y)*scale*1.7));
      const radius=Math.max(cell===3?.34:.44,w*scale),edge=Math.ceil(radius+.55);
      for(let k=0;k<=steps;k++){
        const a=(x+(u-x)*k/steps)*scale,b=(y+(v-y)*k/steps)*scale;
        for(let j=Math.floor(b)-edge;j<=b+edge;j++)for(let i=Math.floor(a)-edge;i<=a+edge;i++){
          if(i<1||j<0||i>=side-1||j>=side-1)continue;
          const alpha=Math.round(255*Math.min(1,radius+.66-Math.hypot(a-i-.5,b-j-.5)));
          const q=((oy+j)*n+ox+i)*4;
          if(alpha<=atlas[q+3])continue;
          atlas[q]=grey?grey+5:rust?156:cell===3?170:157;
          atlas[q+1]=grey||(rust?95:cell===3?161:142);
          atlas[q+2]=grey?grey-7:rust?54:cell===3?150:148;
          atlas[q+3]=alpha;
        }
      }
    }
    if(cell===1&&sleeve){
      // Spend the alternate twig quarter on a mass of clinging runners.
      // Short loops catch on the bark. Only a few cords hang free.
      for(let i=0;i<42;i++){
        grey=114+Math.floor(77*r());
        let x=64+(r()-.5)*22,y=0;
        const spread=(r()-.5)*84,phase=r()*6.28,reach=i%7?30+r()*58:94+r()*30;
        const width=i%6?.63:1.5;
        for(let k=1;k<=26;k++){
          const t=k/26,sag=Math.sin(t*Math.PI);
          const a=64+spread*Math.sin(t*2.4)+sag*(9*Math.sin(9*t+phase)+3*Math.cos(21*t+phase));
          const b=t*reach+sag*5*Math.sin(12*t+phase);
          stroke(x,y,a,b,width*(1-.56*t));
          if(r()<.035)stroke(a,b,a+6*Math.cos(phase),b+8,.56);
          x=a;y=b;
        }
      }
    }else if(cell===3){
      // Several strands share a bend where the runner catches on wood.
      // Give each a smooth path, with just two ends hanging below it.
      for(let i=0;i<9;i++){
        let x=64,y=0;
        const long=i===2||i===6,reach=long?105+r()*18:34+r()*40;
        const spread=(i-4)*9+r()*5,phase=i*.49,bend=6+r()*5;
        for(let k=1;k<=24;k++){
          const t=k/24,belly=Math.sin(Math.PI*t);
          const a=64+spread*(long?1-belly*.24:1)*t+bend*Math.sin(t*6+phase)*belly;
          const b=reach*t+(long?1:5)*Math.sin(7*t+phase)*belly;
          stroke(x,y,a,b,(i%3?.4:.69)*(1-.55*t));
          if(r()<.006)stroke(a,b,a+2,b+4,1.3,true);
          x=a;y=b;
        }
      }
    }else{
      // A narrow fan, continued out along the final woody segment.
      let x=64,y=0;
      for(let k=1;k<=7;k++){
        const a=x+6*(r()-.5)+(cell===1?2:-1),b=k*17;
        stroke(x,y,a,b,.95-.08*k);
        if(k>=2&&k<=6){
          const side=k%2?1:-1,run=10+r()*22;
          const u=x+side*run*.61,v=y+23+r()*11;
          stroke(x,y,u,v,.54);
          stroke(u,v,u+side*run*.39,v+15+r()*15,.34);
          if(k===3||k===5)stroke(u,v,u+side,v+.6,.86);
          if(k%2===cell%2)stroke(u,v,u-side*6,v+15,.33);
          if(cell===2){
            stroke(u,v,u+side*5,v+9,3.6,true);
            stroke(x,y,x-side*6,y+5,2.6,true);
          }
        }
        x=a;y=b;
      }
    }
  }
}
