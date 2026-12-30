import {Vector3 as V} from "three";
import {along,type Axis} from "./bare-forks.js";
import {stream} from "./bare-sprays.js";

// Lying pieces use the low layer. A top still held by its hinge stays
// part of the standing trunk, with one pivot and a single shadow.
export function fallen(source:Axis[],h:number,seed:number,pile:boolean,hinge:V|undefined,
    budget:number,tube:(line:V[],radii:number[],sides:number,tear?:boolean)=>void){
  const rand=stream(seed),coarse=budget<500;
  let left=budget;
  const count=pile?(coarse?9:22):1;
  for(let i=0;i<count;i++){
    const rows=pile?(coarse?2:4):coarse?5:12;
    const sides=pile?3:coarse?5:10;
    const cost=rows*sides*2+(pile?0:sides);
    if(left<cost)break;
    left-=cost;
    const from=source[i%source.length].line;
    const angle=pile?rand()*6.28:0,run=new V(Math.cos(angle),0,Math.sin(angle));
    const length=hinge?.57:pile?.45+rand()*.43:1;
    const r=pile?.005+rand()*.006:hinge?.019:.034;
    const rise=pile?(rand()-.43)*.29:0;
    const at=hinge?.clone()??new V(-run.x*length*.5+(pile?.19*(rand()-.5):0),pile?.03+.12*i/count-.5*rise:r,
      -run.z*length*.5+(pile?.47*(rand()-.5):0)).multiplyScalar(h);
    const line=Array.from({length:rows+1},(_,j)=>{
      const t=j/rows,offset=along(from,t).sub(from[0]);
      const p=at.clone().addScaledVector(run,h*t*length);
      p.z+=offset.x*.26;
      if(hinge)p.y=Math.max(h*r*.5,hinge.y*(1-t*1.07));
      else p.y=Math.max(.003*h,p.y+h*(t*rise+Math.sin(t*3.14)*(pile?.04:.012)+(pile?.034*(rand()-.5):0))+offset.z*.065);
      return p;
    });
    tube(line,line.map((_,j)=>h*r*(1-.61*j/rows)),sides,!pile);
    for(let j=0;j<(pile?3:9)&&left>=12;j++){
      const t=.19+rand()*.78,p=along(line,t);
      const dir=new V(rand()*1.22-.53,.08+rand()*.48,(j%2?1:-1)*(.26+rand()*.62));
      const end=p.clone().addScaledVector(dir,h*(.06+rand()*(pile?.33:.18)));
      const elbow=p.clone().lerp(end,.55).addScaledVector(run,.021*h);
      tube([p,elbow,end],[.44*r*h,.25*r*h,.08*r*h],3);
      left-=12;
    }
  }
}
