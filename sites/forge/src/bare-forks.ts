import {Vector3 as V} from "three";
import type {Growth} from "./growth.js";
import {stream} from "./bare-sprays.js";

export type Axis={line:V[];radius:number[];level:number;parent:number;t:number;stub:boolean;id:number};
export function along(line:V[],t:number){
  const at=Math.max(0,Math.min(1,t))*(line.length-1),i=Math.floor(at);
  return line[i].clone().lerp(line[Math.min(i+1,line.length-1)],at-i);
}

// A winter leader continues through successive forks. One child follows
// its parent's direction, the other turns out from a slightly lower bud.
// The same joints survive in the cheaper meshes, all the way to the tip.
export function leaders(axes:Axis[],f:Growth,h:number){
  const tree=axes[0],rand=stream(f.seed??359);
  const native=axes.filter(a=>a.parent===0&&a.level===1&&!a.stub);
  if(!tree||!native.length||f.sketch)return axes;
  const keep=axes.filter(a=>!a.id||a.parent<0||a.stub);
  const wide=(f.lean??0)>30||f.model===2;
  const straight=f.model===7;
  const kinks=.061+(f.gnarled??0)*.00085;
  const order=Math.min(7,Math.max(4,(f.divisions??4)+2));
  let id=axes.reduce((n,a)=>Math.max(n,a.id),0);
  function fork(parent:Axis,t:number,d:V,length:number,r:number,level:number,turn:number){
    const at=along(parent.line,t),line=[at],radius=[r],steps=level===1?8:level<4?4:2;
    const p=at.clone();
    for(let j=1;j<=steps;j++){
      // Young shoots turn back towards the light after leaving a fork.
      const u=j/steps;
      const dir=d.clone().addScaledVector(new V(rand()-.5,rand()-.5,rand()-.5),kinks*5);
      dir.y+=u*(straight?.48:.25);
      line.push(p.addScaledVector(dir.normalize(),length/steps).clone());
      radius.push(r*(1-.35*u));
    }
    const a={line,radius,id:++id,parent:parent.id,level,t,stub:false};
    keep.push(a);
    if(level>=order)return;
    const angle=turn+1.5+rand()*1.8;
    const offset=new V(Math.cos(angle),.05,Math.sin(angle));
    const v=d.clone().lerp(new V(0,1,0),straight?.38:wide?.29:.21);
    const leader=v.clone().addScaledVector(offset,-.12-rand()*.27).normalize();
    const lateral=v.clone().addScaledVector(offset,.46+rand()*.63).normalize();
    // Let the second and third orders carry the outline. A shortened
    // leader leaves an empty tier just below the tip of the trunk.
    const gain=level<3&&!straight?.09:0;
    fork(a,1,leader,length*(.63+gain+rand()*.15),r*.68,level+1,angle);
    fork(a,.52+.47*rand(),lateral,length*(.55+gain+rand()*.22),r*.55,level+1,angle+2);
    if(level<3&&rand()<.75){
      const side=v.clone().addScaledVector(new V(-offset.z,.13,offset.x),.82).normalize();
      fork(a,.32+.38*rand(),side,length*.53,r*.47,level+1,angle-1);
    }
  }
  const count=Math.min(native.length,Math.max(2,Math.round((f.limbs??12)*.42)),6);
  const first=(f.startAt??38)/100;
  const phase=Math.atan2(native[0].line.at(-1)!.z,native[0].line.at(-1)!.x);
  for(let i=0;i<count;i++){
    const source=native[Math.floor(i*native.length/count)];
    const dir=source.line.at(-1)!.clone().sub(source.line[0]);
    const t=first+(.8-first)*(i+rand()*.32)/count,angle=phase+i*2.4;
    const d=new V(Math.cos(angle),0,Math.sin(angle)).lerp(dir.setY(0).normalize(),.29).normalize();
    const lift=(f.lift??92)/100;
    d.y=(straight?1.6:wide?.82:.94)*lift*(.84+rand()*.45)+.45*i/count;
    const len=h*(1-t)*(.304+rand()*.066)+h*(straight?.022:.036);
    const radius=tree.radius[Math.floor(t*(tree.radius.length-1))]*(.45+rand()*.23);
    fork(tree,t,d.normalize(),len,radius,1,angle);
  }
  // Side shoots overlap the leaders below. Keep the narrow poplar spire.
  for(let j=0;j<(straight?3:5);j++){
    const a=phase+j*2.4;
    const t=straight?.8+j*.066:.69+j*.052;
    const length=straight?.094-.018*j:.119-.016*j;
    fork(tree,t,new V(Math.cos(a),straight?1.4:1,Math.sin(a)).normalize(),h*length,
      tree.radius[0]*(.124-(straight?.027:.017)*j),3,a);
  }
  if(f.aspan||f.bspan||f.cspan){
    for(const axis of native.slice(-[f.aspan,f.bspan,f.cspan].filter(Boolean).length)){
      // This limb used to taper to a bud. It now supports a live fork.
      axis.radius=axis.radius.map((r,i)=>Math.max(r,axis.radius[0]*(.76-.33*i/(axis.radius.length-1))));
      keep.push(axis);
      const v=axis.line.at(-1)!.clone().sub(axis.line[0]).normalize();
      fork(axis,1,v.setY(.78).normalize(),h*.12,axis.radius[0]*.41,2,phase);
      fork(axis,.57,new V(.16,1,-.32).normalize(),h*.121,axis.radius[0]*.32,3,phase+2);
    }
  }
  return keep;
}

// Divide the existing crown between two co-dominant stems. Every daughter
// follows the displacement of its parent, including the final buds. This
// spends a single additional axis regardless of the number of forks.
export function divideStem(axes:Axis[],amount:number,seed:number,h:number){
  const trunk=axes[0];
  if(!trunk||!amount)return;
  const up=new V(0,1,0),angle=seed*2.4,across=new V(Math.cos(angle),0,Math.sin(angle));
  const offset=(t:number)=>across.clone().multiplyScalar(
    h*amount*.001*(.82*t+.17*Math.sin(4*t)+.04*Math.sin(13*t)));
  const second:Axis={id:1+axes.reduce((m,a)=>Math.max(m,a.id),0),parent:0,level:1,t:0,stub:false,
    line:trunk.line.map((p,i)=>{
      const t=i/(trunk.line.length-1);
      return p.clone().add(offset(t)).addScaledVector(up,-t*t*h*.078);
    }),radius:trunk.radius.map(r=>r*.71)};
  trunk.line=trunk.line.map((p,i)=>p.clone().sub(offset(i/(trunk.line.length-1))));
  trunk.radius=trunk.radius.map(r=>r*.81);
  const shifts=new Map<number,V>();
  for(const a of axes.slice(1)){
    let shift=shifts.get(a.parent);
    if(a.parent===0&&!a.stub){
      const other=a.line.at(-1)!.clone().sub(a.line[0]).dot(across)>0;
      shift=along(other?second.line:trunk.line,a.t).sub(a.line[0]);
      if(other)a.parent=second.id;
    }
    if(shift){
      for(const p of a.line)p.add(shift);
      shifts.set(a.id,shift);
    }
  }
  axes.splice(1,0,second);
}
