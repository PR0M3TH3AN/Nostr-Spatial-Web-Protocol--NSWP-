import {add,cross,unit,mul,sub,dot,type V} from "./mesh/core.js";
import {buffers,clamp,tau,mix} from "./vehicle-skin.js";
import {field} from "./vehicle-wear.js";
export const glassChoices=["Clean","Dusty","Rain","Cracked","Broken"] as const;
export type Glass={look:typeof glassChoices[number],point:[number,number],seed:number,tempered:boolean,wiper:boolean};
export const windscreen:Glass={look:"Cracked",point:[.62,.58],seed:312,tempered:false,wiper:true};
export type Pane={origin:V,right:V,up:V,thickness:number};
export function cabPanes(){
  const panes:Pane[]=[];
  for(const s of [1,-1]){
    panes.push({origin:[.05*s,1.316,2.244],right:[.64*s,0,0],up:[0,.64,-.08],thickness:.007});
    panes.push({origin:[s*.911,1.315,1.944],right:[s===1?.11:0,s===1?-.037:0,-1.05],up:[0,.635,0],thickness:.005});
  }
  return panes;
}
const side=512;
// RG is tangent perturbation. B is scatter, A is gloss loss. Zero A is air.
export function fracture({look,point:[x,y],seed,tempered,wiper}:Glass){
  const map=new Uint8Array(side*side*4),noise=field(seed);
  const broken=look==="Broken",cracked=broken||look==="Cracked";
  const radius=(a:number)=>.102+.03*Math.cos(a*7)+.014*Math.sin(a*17+seed)+.009*Math.cos(37*a);
  for(let i=0;i<side;i++)for(let j=0;j<side;j++){
    const u=i/side,v=j/side,k=4*(i+side*j);
    const a=u-x,b=v-y,r=Math.sqrt(a*a+b*b),gap=r-radius(Math.atan2(b,a));
    const grit=noise(i*.73,j*.73),cloud=noise(u*7,v*7);
    const arc=Math.hypot(u-.81,v+.09);
    const swipe=wiper&&arc>.23&&arc<.93&&u<.92?.19+.36*noise(arc*135,0):1;
    let dust=look==="Clean"?.02:swipe*(.41*cloud+.22*grit+.15*noise(u*83,v*4)+.29*clamp(1-10*Math.min(u,v,1-u,1-v)));
    const dx=u-.16,dy=v-.37;
    if(dx*dx*2+dy*dy<.004&&look!=="Clean")dust+=.15*(1+Math.sin(1150*Math.hypot(dx,dy*.75)));
    const m=i/13,n=j/13;
    const s=m%1-.18-.61*noise(Math.floor(m),Math.floor(n)),t=n%1-.2-.6*noise(Math.floor(n),Math.floor(m));
    const drop=s*s+t*t*.67;
    let nx=0,ny=0;
    if(look!=="Clean"&&drop<.025){
      if(look==="Rain"){nx=s*4;ny=t*3;dust=.06;}
      else if(drop>.017)dust+=.24;
    }
    if(cracked&&r<.031+grit*.008){dust=.88;nx=grit-.5;ny=cloud-.5;}
    if(broken&&gap<0)continue;
    if(broken&&gap<.008){nx=grit-.5;ny=grit-.65;dust=.79;}
    if(tempered&&cracked){
      const ex=(i+4*noise(u*34,v*34))%11,ey=(j+6*noise(v*44,u*44))%13;
      if(ex<1||ey<1){nx=grit-.6;ny=.5-grit;dust=.85;}
    }
    map[k]=128+122*nx;map[k+1]=128+122*ny;map[k+2]=clamp(dust)*255;map[k+3]=Math.max(1,clamp(.055+dust*.94)*255);
  }
  function line(a:number,b:number,c:number,d:number,width:number){
    const len=Math.hypot(c-a,d-b)||1,steps=1+Math.ceil(side*len*1.4);
    for(let i=0;i<=steps;i++){
      const u=mix(a,c,i/steps)*side,v=mix(b,d,i/steps)*side;
      for(let m=Math.floor(u)-1;m<=u+1;m++)for(let n=Math.floor(v)-1;n<=v+1;n++){
        const k=4*(n*side+m);
        if(m<0||m>=side||n<0||n>=side||!map[k+3])continue;
        const w=clamp(width-Math.hypot(m-u,n-v));
        if(!w)continue;
        const sign=(m-u)*(d-b)>(n-v)*(c-a)?1:-1;
        map[k]=127+sign*109*w*(d-b)/len;map[k+1]=127-sign*109*w*(c-a)/len;
        map[k+2]=mix(map[k+2],255,w);map[k+3]=mix(map[k+3],29,w);
      }
    }
  }
  if(cracked&&!tempered){
    let prev:number[][]=[];
    for(let j=0;j<=19;j++){
      const id=j%19,theta=tau*(id+noise(id,9)*.71)/19,ray=[[x,y]];
      for(let i=1;i<=18;i++){
        const t=theta+.127*(noise(i,id)-.5),r=(i+.56*noise(id,i+12))**1.29*.012;
        const [a,b]=ray[i-1],u=x+r*Math.cos(t),v=y+r*Math.sin(t);
        ray.push([u,v]);
        if(i<7+12*noise(id,2))line(a,b,u,v,1.28-.04*i);
        if(prev[i]&&i<10&&noise(i,id+40)>.27+i*.044)line(u,v,prev[i][0],prev[i][1],1.02);
        if(i>5&&i<7+12*noise(id,2)&&noise(id,i)>.79)line(a,b,u+.022,v+.041,.89);
      }
      prev=ray;
    }
  }
  return {map,radius};
}
export function glazing(panes:Pane[],g:Glass){
  const {map,radius}=fracture(g),p:number[]=[],n:number[]=[],uv:number[]=[],index:number[]=[];
  const spans=panes.map(({origin,right,up,thickness},id)=>{
    const begin=index.length,N=unit(cross(right,up)),[x,y]=g.point;
    function point(u:number,v:number,z=0){
      const sag=id===0&&!g.tempered&&g.look==="Broken"?clamp(1-Math.hypot(u-x,v-y)*2.5):0;
      return add(add(origin,mul(right,u)),add(mul(up,v-.035*sag),mul(N,z-.018*sag)));
    }
    function vert(a:V,b:V,u:number,v:number){p.push(...a);n.push(...b);uv.push(u,v);}
    const steps=id===0&&g.look==="Broken"?20:1;
    for(let j=0;j<=steps;j++)for(let i=0;i<=steps;i++){
      const k=p.length/3,u=i/steps,v=j/steps;
      vert(point(u,v),N,u+id*2,v);
      if(i&&j)index.push(k-steps-2,k-steps-1,k,k-steps-2,k,k-1);
    }
    if(!id&&g.look==="Broken"){
      for(let i=0;i<120;i++){
        const k=p.length/3;
        for(const t of [tau*i/120,tau*(i+1)/120]){
          const u=x+Math.cos(t)*radius(t),v=y+Math.sin(t)*radius(t);
          const inward=unit(add(mul(right,-Math.cos(t)),mul(up,-Math.sin(t))));
          vert(point(u,v),inward,-1,0);vert(point(u,v,-thickness),inward,-1,0);
        }
        index.push(k,k+1,k+2,k+2,k+1,k+3);
        if(i%7===0&&Math.cos(i+g.seed)>.14){
          const a=tau*i/120,b=a+.025+.04*Math.cos(i)**2,r=g.tempered?.017:.046*Math.sin(i)**2;
          vert(point(x+radius(a)*Math.cos(a),y+radius(a)*Math.sin(a)),N,-1,0);
          vert(point(x+radius(b)*Math.cos(b),y+radius(b)*Math.sin(b)),N,-1,0);
          vert(point(x+(.1-r)*Math.cos(a),y+(.1-r)*Math.sin(a),-.024),N,-1,0);
          index.push(k+4,k+5,k+6);
        }
      }
    }
    return {center:point(.5,.5),begin,end:index.length};
  });
  return {geo:buffers(p,n,uv,index),map,spans};
}
export function sorted(glass:ReturnType<typeof glazing>,eye:V,out:Uint32Array){
  const distance=(v:V)=>dot(sub(v,eye),sub(v,eye));
  let offset=0;
  for(const {center,begin,end} of glass.spans.slice().sort((a,b)=>distance(b.center)-distance(a.center))){
    out.set(glass.geo.index.subarray(begin,end),offset);offset+=end-begin;
  }
}
