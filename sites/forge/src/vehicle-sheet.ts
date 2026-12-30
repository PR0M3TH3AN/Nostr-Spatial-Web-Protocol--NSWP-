import {buffers,frame,clamp,type Skin} from "./vehicle-skin.js";
export function unwrap(skins:Skin[],side:number,margin=0){
  const pad=side>=1024?6:2;
  for(let density=side/3500;density>.001;density*=.96){
    let left=0,top=0,line=0;
    const tiles=skins.map((s,i)=>({s,i,w:Math.max(2,Math.ceil(s.across*density)),h:Math.max(2,Math.ceil(s.along*density)),x:0,y:0,pad}));
    tiles.sort((a,b)=>b.h-a.h);
    for(const t of tiles){
      if(left+t.w+2*pad>side){left=0;top+=line;line=0;}
      t.x=left+pad;t.y=top+pad;
      left+=t.w+pad*2;line=Math.max(line,t.h+pad*2);
    }
    if(top+line<=side-margin&&tiles.every(t=>t.x+t.w+pad<=side))return tiles.sort((a,b)=>a.i-b.i);
  }
  throw Error("Too many separate pieces for one sheet");
}
type Tiles=ReturnType<typeof unwrap>;
export function form(tiles:Tiles,side:number,tier:number){
  const p:number[]=[],n:number[]=[],uv:number[]=[],index:number[]=[];
  for(const {s,x,y,w,h} of tiles){
    const a=s.x[tier],b=s.y[tier];
    if(!a||!b)continue;
    for(let j=0;j<=b;j++)for(let i=0;i<=a;i++){
      const k=p.length/3,u=i/a,v=j/b;
      p.push(...s.at(u,v).map(x=>x*.001));
      n.push(...frame(s.at,u,v).n);
      uv.push((x+.5+(w-1)*u)/side,(y+.5+(h-1)*v)/side);
      if(i&&j){
        index.push(k-a-2,k-a-1,k);
        if(!s.kind.startsWith("paint"))index.push(k-a-2,k,k-1);
      }
    }
  }
  return buffers(p,n,uv,index);
}

import {add,sub,mul,dot,unit,cross,type V} from "./mesh/core.js";
import {lerp} from "./vehicle-skin.js";
import {patina,type Wear} from "./vehicle-wear.js";

// Sample the original die more finely than the running mesh. Three pairs of
// depth fields give a cheap six-direction visibility estimate, including drip
// shadows. Work in model space so a line of rust continues across a join.
function relief(tiles:Tiles){
  const cell=23,size=256,span=size*size;
  const depths=new Int32Array(6*span);
  depths.fill(-2147483648);
  function visibility(p:V,n?:V){
    let visible=0,up=0;
    for(let a=0;a<3;a++){
      const i=128+Math.floor(p[(a+1)%3]/cell),j=128+Math.floor(p[(a+2)%3]/cell);
      for(let side=0;side<2;side++){
        const sign=side?1:-1,k=(2*a+side)*span+i+j*size,z=p[a]*sign;
        if(!n)depths[k]=Math.max(depths[k],z);
        else{
          const f=1-clamp((depths[k]-z-11)/53);
          visible+=f*(.055+.67*Math.max(0,sign*n[a])**2);
          if(a===1&&side)up=f;
        }
      }
    }
    return [visible,up];
  }
  let dense=0;
  const surfaces=tiles.map(({s})=>{
    const a=Math.max(s.x[0]*3,Math.ceil(s.across/13)),b=Math.max(s.y[0]*3,Math.ceil(s.along/13));
    const points=new Float32Array((a+1)*(b+1)*3);
    const point=(i:number):V=>[points[3*i],points[3*i+1],points[3*i+2]];
    dense+=a*b*2;
    for(let j=0;j<=b;j++)for(let i=0;i<=a;i++){
      const p=s.at(i/a,j/b);
      points.set(p,3*(i+j*(a+1)));visibility(p);
    }
    return (u:number,v:number)=>{
      const x=u*a,y=v*b,i=Math.min(a-1,Math.floor(x)),j=Math.min(b-1,Math.floor(y)),k=i+j*(a+1);
      const p=point(k),q=point(k+1),r=point(k+a+1),t=point(k+a+2);
      const pos=lerp(lerp(p,q,x-i),lerp(r,t,x-i),y-j);
      const du=sub(q,p),dv=sub(r,p),normal=unit(cross(du,dv));
      const curve=(i?Math.abs(dot(normal,unit(sub(p,point(k-1))))):0)+(j?Math.abs(dot(normal,unit(sub(p,point(k-a-1))))):0);
      // Rolled panels on the two sides share a die with opposite winding.
      // Pick the exposed side for opaque two-sided sheets.
      let [light,sky]=visibility(pos,normal);
      if(light<.65){
        const other=visibility(pos,mul(normal,-1))[0];
        if(other>light){light=other;for(let i=0;i<3;i++)normal[i]*=-1;}
      }
      return {pos,normal,du:unit(du),dv:unit(dv),curve,sky,light};
    };
  });
  return {surfaces,dense};
}
export function bake(tiles:Tiles,side:number,wear:Wear){
  const bytes=side*side*4,color=new Uint8Array(bytes),normals=new Uint8Array(bytes),finish=new Uint8Array(bytes);
  const {surfaces,dense}=relief(tiles);
  const paint=patina(wear);
  for(const {s,x,y,w,h,i,pad} of tiles){
    const sample=surfaces[i],heights=new Float32Array(w*h);
    const basis=new Float32Array(w*h*9);
    const a=s.x[0],b=s.y[0],low:V[]=[];
    for(let j=0;j<=b;j++)for(let k=0;k<=a;k++)low.push(s.at(k/a,j/b));
    for(let row=0;row<h;row++)for(let col=0;col<w;col++){
      const u=col/(w-1),v=row/(h-1),j=row*w+col,k=4*(x+col+side*(y+row));
      const {pos,normal,du,dv,curve,sky,light}=sample(u,v);
      const edge=Math.min(u*s.across,(1-u)*s.across,v*s.along,(1-v)*s.along);
      const [r,g,blue,rough,metal,ao,bump,water]=paint(s.kind,pos,normal,u,v,edge,curve,sky,light);
      const l=Math.min(a-1,Math.floor(u*a)),m=Math.min(b-1,Math.floor(v*b)),z=l+m*(a+1);
      const A=u*a-l,B=v*b-m;
      const foot=add(add(mul(low[z],1-Math.max(A,B)),mul(low[z+a+2],Math.min(A,B))),mul(low[z+(A>B?1:a+1)],Math.abs(A-B)));
      heights[j]=bump;basis.set(normal,j*9);basis.set(du,j*9+3);basis.set(dv,j*9+6);
      color[k]=255*clamp(r/255);color[k+1]=255*clamp(g/255);color[k+2]=255*clamp(blue/255);
      color[k+3]=255*clamp(.5+(dot(sub(pos,foot),normal)+bump)/64);
      normals[k+3]=255*clamp(curve*2);
      finish[k]=255*clamp(rough);finish[k+1]=255*clamp(metal);finish[k+2]=255*clamp(ao);finish[k+3]=255*clamp(water);
    }
    for(let row=0;row<h;row++)for(let col=0;col<w;col++){
      const j=row*w+col,k=4*(x+col+side*(y+row));
      const dx=(heights[col?j-1:j]-heights[col<w-1?j+1:j])*w/(2*s.across);
      const dy=(heights[row?j-w:j]-heights[row<h-1?j+w:j])*h/(2*s.along);
      const value=(k:number)=>basis[k]+basis[k+3]*dx+basis[k+6]*dy;
      const n=unit([value(9*j),value(9*j+1),value(9*j+2)]);
      for(let c=0;c<3;c++)normals[k+c]=127.5+127.5*n[c];
    }
    for(let row=-pad;row<h+pad;row++)for(let col=-pad;col<w+pad;col++){
      if(row>=0&&row<h&&col===0){col=w-1;continue;}
      const to=4*(x+col+side*(y+row)),from=4*(x+Math.max(0,Math.min(w-1,col))+side*(y+Math.max(0,Math.min(h-1,row))));
      for(const arr of [color,normals,finish])arr.copyWithin(to,from,from+4);
    }
  }
  return {maps:[color,normals,finish],dense};
}
