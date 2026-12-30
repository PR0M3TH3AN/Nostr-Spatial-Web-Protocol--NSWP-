import {H,W,SITES,type RGB} from "../src/probe-grid.js";
import {roomPitch} from "../src/room-depth.js";
import {roomStep,roomOffset} from "../src/room-support.js";

// CPU reading of a cardinal face from the packed texture.
export function sampleRoom(data:Uint8Array,centre:RGB,p:RGB,face:number){
  const q=p.map((v,k)=>(v-centre[k])/roomPitch+((k===1?H:W)-1)/2);
  const g=q.slice();
  g[face>>1]+=(face%2?-1:1)*roomOffset/roomPitch;
  const rgb=[0,0,0];
  let total=0;
  for(let i=0;i<8;i++){
    const at=g.map((v,k)=>Math.floor(v)+((i>>k)&1));
    const site=at[0]+W*(at[1]+H*at[2]);
    const t=4*(face*SITES+site);
    if(!data[t+3])continue;
    let w=1;
    for(let k=0;k<3;k++){
      const v=(q[k]-at[k])*roomPitch;
      const a=4*(6*SITES+site)+(v<0?2:0);
      const upper=((data[a]+256*data[a+1])>>(5*k)&31)*roomStep;
      const u=Math.min(1,Math.max(0,(upper-Math.abs(v))/.05));
      w*=(1-Math.abs(g[k]-at[k]))*u*u*(3-2*u);
    }
    total+=w;
    for(let k=0;k<3;k++)rgb[k]+=w*data[t+k]/255;
  }
  const t=Math.min(1,total/.19);
  return rgb.map(v=>(v/Math.max(.01,total))**2*t*t*(3-2*t));
}
