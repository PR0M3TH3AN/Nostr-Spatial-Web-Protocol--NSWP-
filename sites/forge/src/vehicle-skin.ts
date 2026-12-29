// Construction surfaces in mm. A common pair of parameters registers the press
// die, the three tessellations and the sheet, including around a folded lip.
import {add,sub,mul,length,unit,cross,type V} from "./mesh/core.js";
export type {V};
export type Point=(u:number,v:number)=>V;
export type Grid=[number,number,number];
export type Skin={kind:string,at:Point,x:Grid,y:Grid,across:number,along:number};
export type BufferSet={p:Float32Array,n:Float32Array,uv:Float32Array,index:Uint32Array};
export const plain:Grid=[1,1,1], close:Grid=[1,0,0], medium:Grid=[1,1,0];
export const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
export const lerp=(a:V,b:V,t:number)=>add(a,mul(sub(b,a),t));
export const clamp=(x:number)=>Math.max(0,Math.min(1,x));
export const tau=2*Math.PI;
export function trace(points:V[]){
  const arc=[0];
  for(let i=1;i<points.length;i++)arc.push(arc[i-1]+length(sub(points[i],points[i-1])));
  return (t:number)=>{
    const s=clamp(t)*arc[arc.length-1];
    let i=1;
    while(i<arc.length-1&&arc[i]<s)i++;
    return lerp(points[i-1],points[i],(s-arc[i-1])/(arc[i]-arc[i-1]||1));
  };
}
export function frame(at:Point,u:number,v:number) {
  const a=unit(sub(at(clamp(u+.0001),v),at(clamp(u-.0001),v)));
  const b=unit(sub(at(u,clamp(v+.0001)),at(u,clamp(v-.0001))));
  return {a,b,n:unit(cross(a,b))};
}
export class Press{
  skins:Skin[]=[];
  map:(p:V)=>V=p=>p;
  skin(kind:string,x:Grid,y:Grid,f:Point){
    const transform=this.map,at:Point=(u,v)=>transform(f(u,v));
    const span=(along:boolean)=>{
      let total=0;
      for(let j=1;j<=3;j++){
        const point=(i:number)=>along?at(j/4,i/16):at(i/16,j/4);
        for(let i=1;i<=16;i++)total+=length(sub(point(i),point(i-1)));
      }
      return Math.max(1,total/3);
    };
    this.skins.push({kind,x,y,at,across:span(false),along:span(true)});
  }
  // Sweep a section about a spindle. Points are [radius, axial offset].
  turn(kind:string,c:V,axis:V,profile:number[][],steps:Grid,sections:Grid){
    const a=unit(axis),b=unit(cross(a,Math.abs(a[1])>.9?[1,0,0]:[0,1,0])),d=cross(a,b);
    const path=trace(profile.map(([r,h])=>[r,h,0]));
    this.skin(kind,steps,sections,(u,v)=>{
      const [r,h]=path(v),t=tau*u;
      return add(c,add(mul(a,h),add(mul(b,r*Math.cos(t)),mul(d,r*Math.sin(t)))));
    });
  }
  rod(kind:string,a:V,b:V,r:number,steps:Grid=[6,3,0]){
    const axis=sub(b,a);
    this.turn(kind,a,axis,[[r,0],[r,length(axis)]],steps,plain);
  }
  // Round-corner stamp. Width and height vectors span the full face.
  stamp(kind:string,c:V,w:V,h:V,r:number,depth:number,steps:Grid=[3,1,0],bow=0){
    const a=length(w)/2,b=length(h)/2,n=unit(cross(w,h));
    r=Math.min(a,b,r);
    const point=(x:number,y:number,z:number)=>{
      const dx=Math.max(0,Math.abs(x)*a-a+r),dy=Math.max(0,Math.abs(y)*b-b+r);
      const k=Math.max(0,1-r/(Math.sqrt(dx*dx+dy*dy)||1));
      return add(add(c,mul(n,z)),add(mul(w,.5*(x-Math.sign(x)*dx*k/a)),mul(h,.5*(y-Math.sign(y)*dy*k/b))));
    };
    this.skin(kind,steps,steps,(u,v)=>point(u*2-1,v*2-1,bow*16*u*v*(1-u)*(1-v)));
    if(depth)for(const s of [-1,1]){
      this.skin(kind,steps,plain,(u,v)=>point(2*u-1,s,-depth*v));
      this.skin(kind,steps,plain,(u,v)=>point(s,2*u-1,-depth*v));
    }
  }
}
export function buffers(p:number[],n:number[],uv:number[],index:number[]):BufferSet{
  return {p:new Float32Array(p),n:new Float32Array(n),uv:new Float32Array(uv),index:new Uint32Array(index)};
}
