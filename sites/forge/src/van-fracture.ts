// Offline only. Separate runs let the renderer sort four panes in one draw.
// Each quarter of U identifies a surface: windshield, side, edge, fracture.
import {add,sub,cross,mul,unit,type V} from "./mesh/core.js";
import {cabPanes,windscreen} from "./vehicle-glass.js";
import {buffers,clamp} from "./vehicle-skin.js";

export function cabGlass(){
  let seed=windscreen.seed;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  const p:number[]=[],n:number[]=[],uv:number[]=[],index:number[]=[],runs:number[]=[];
  for(const [i,pane] of cabPanes().entries()){
    const side=i%2,start=index.length;
    const {origin,right,up,thickness}=pane;
    const normal=mul(unit(cross(right,up)),i>=2?-1:1);
    const point=(x:number,y:number,z=0)=>add(origin,add(mul(right,x),add(mul(up,y),mul(normal,z))));
    function quad(kind:number,a:V,b:V,c:V,d:V,norm:V=normal){
      const k=p.length/3;
      for(const xyz of [a,b,c,d]){
        p.push(...point(...xyz));n.push(...norm);
        uv.push(.25*kind+.22*clamp(xyz[0]),clamp(xyz[1]));
      }
      index.push(k,k+1,k+2,k,k+2,k+3);
    }
    if(i!==3)quad(side,[0,0,0],[1,0,0],[1,1,0],[0,1,0]);
    else {
      // The front quarter light is trapped by the divider. Only a sloping
      // remnant survives behind it, with a real glass return along the break.
      const post=.318;
      quad(1,[0,0,0],[post,0,0],[post,1,0],[0,1,0]);
      let a=post,b=.77;
      for(let j=1;j<=80;j++){
        const t=j/80,x=post+(1-post)*t;
        const y=Math.max(.012,.72-2.5*t,.48*t-.3)+.07*random()+.025*Math.sin(j*2.7);
        quad(1,[a,0,0],[x,0,0],[x,y,0],[a,b,0]);
        const facet=unit(cross(normal,sub(point(x,y),point(a,b))));
        quad(2,[a,b,0],[x,y,0],[x,y,-thickness],[a,b,-thickness],facet);
        a=x;b=y;
      }
      for(let j=0;j<46;j++){
        const x=.35+.62*random(),y=.021+.008*random(),z=.012+.009*random();
        const w=.002+.009*random(),h=.004+.009*random();
        const l:V=[x,y,z],r:V=[x+w,y-.003,z+.002],t:V=[x+w*(.6+random()),y+h,z-.004],b:V=[x+w*random(),y+h*random(),z];
        quad(2,l,r,t,b,unit([-1,random()-.5,random()-.5]));
        quad(2,b,t,[x+w,y+h,z-.009],[x,y+h,z-.008],unit([random()-.5,1,.2]));
      }
    }
    if(i===0){
      // One strike. Each advancing tip remembers its tangent. Opposing
      // fracture faces have unequal widths and tilt in opposite directions.
      function split(x:number,y:number,angle:number,remaining:number,branch=false){
        const bend=(random()-.5)*.13;
        let fork=branch;
        while(remaining>0){
          const len=Math.min(remaining,.013+random()*.041);
          angle+=bend+(random()-.5)*.25;
          const a=Math.cos(angle),b=Math.sin(angle),u=x+a*len,v=y+b*len;
          if(u<.009||v<.009||u>.991||v>.991)break;
          for(const s of [-1,1]){
            const w=(s===1?.0023:.0011)*(branch?.58:1)*Math.min(1,remaining*16);
            const dx=-s*b*w,dy=s*a*w;
            const facet=unit(add(normal,mul([-b,a,0],s*(.22+random()*.24))));
            quad(3,[x,y,0],[u,v,0],[u+dx,v+dy,0],[x+dx,y+dy,0],facet);
          }
          remaining-=len;
          if(!fork&&remaining>.1&&random()<.048){
            split(u,v,angle+(random()<.5?-.68:.81),remaining*.43,true);
            fork=true;
          }
          x=u;y=v;
        }
      }
      const [x,y]=windscreen.point;
      for(const a of [.14,1.3,2.13,2.58,3.99,5.52])split(x,y,a,.31+random()*.45);
      for(let j=0;j<33;j++){
        const angle=random()*6.28,r=.003+.013*random();
        const dx=Math.cos(angle)*r,dy=Math.sin(angle)*r;
        quad(3,[x,y,0],[x+dx,y+dy,0],[x+dx-.002,y+dy+.001,0],
          [x-.001,y+.002,0],unit([random()-.5,random()-.5,1]));
      }
      for(let j=0;j<19;j++)split(x,y,random()*6.28,.003+random()*.026,true);
    }
    runs.push(index.length-start);
  }
  return {geo:buffers(p,n,uv,index),runs};
}
