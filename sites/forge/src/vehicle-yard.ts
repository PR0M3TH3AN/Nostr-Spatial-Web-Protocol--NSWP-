import {buffers,tau,type V} from "./vehicle-skin.js";
import {unit,cross,sub} from "./mesh/core.js";
export function yard(){
  const p:number[]=[],n:number[]=[],uv:number[]=[],ix:number[]=[];
  let seed=9984;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
  function leaf(a:V,b:V,c:V,d:V,hue:number,shade:number){
    const k=p.length/3,normal=unit(cross(sub(b,a),sub(c,a)));
    p.push(...a,...b,...c,...d);n.push(...normal,...normal,...normal,...normal);
    uv.push(hue,shade,hue,shade,hue,shade+.35,hue,shade+.35);ix.push(k,k+1,k+2,k,k+2,k+3);
  }
  for(let i=0;i<660;i++){
    const x=rand()*11-5.5,z=rand()*12-6;
    if(Math.abs(x)<.9&&Math.abs(z)<2.32)continue;
    const size=.07+.43*rand()**2;
    for(let j=0;j<7;j++){
      const t=rand()*tau,s=Math.sin(t),c=Math.cos(t),r=rand()*.14;
      const a=x+s*r,b=z+c*r,h=size*(.34+.87*rand()),w=.005+rand()*.015;
      const d=rand()*h*.92,k=rand()*.93+.2,fold=h*(.65-r*.8);
      const m=a+s*d*.29,l=b+c*d*.29;
      leaf([a,0,b],[a+w*c,0,b-w*s],[m+w*c,fold,l-w*s],[m,fold,l],k,.23);
      leaf([m,fold,l],[m+w*c,fold,l-w*s],[a+s*d+.001,h,b+c*d],[a+s*d,h,b+c*d],k,.55);
    }
    if(i%4===0)for(let j=0;j<6;j++){
      const t=rand()*tau,s=Math.sin(t),c=Math.cos(t),h=size*.58,l=.125+rand()*.14;
      const hue=rand()*.5+.11;
      function tip(f:number,sign:number):V{
        const width=sign*.026*Math.sin(Math.PI*f),drop=sign?.009:0;
        return [x+s*l*f+width*c,h*(Math.sin(f*2.52)+.11*f)-drop,z+c*l*f-width*s];
      }
      for(const a of [-1,1])for(let k=0;k<3;k++){
        const u=k/3,v=(k+1)/3;leaf(tip(u,0),tip(u,a),tip(v,a),tip(v,0),hue,.32+u*.4);
      }
    }
  }
  // Raft of ochre leaves gathered along the rear gutter.
  for(let i=0;i<63;i++){
    const x=.69+rand()*.155,z=-1.49+rand()*.43;
    const y=2.04+.143*(1-(x/.897)**8)+rand()*.008;
    leaf([x,y,z],[x+.022,y+.012,z-.024],[x+.041,y,z+.014],[x+.017,y+.002,z+.032],-rand(),.59);
  }
  const plane=(y:number)=>buffers([-72,y,-72,-72,y,72,72,y,72,72,y,-72],Array(4).fill([0,1,0]).flat(),Array(8).fill(0),[0,1,2,0,2,3]);
  const sky=plane(42);
  // A low horizon ring, open at the base.
  const ring=[...sky.index];
  for(let j=0;j<4;j++){const k=(j+1)%4;ring.push(j,j+4,k,k,j+4,k+4);}
  const trees:number[]=[],st:number[]=[],faces:number[]=[];
  for(let i=0;i<=48;i++){
    const t=i*tau/48,x=Math.cos(t)*19,z=Math.sin(t)*19,k=i*2;
    trees.push(x,-.4,z,x,10,z);st.push(i/48,0,i/48,1);
    if(i)faces.push(k-2,k-1,k,k,k-1,k+1);
  }
  return {trees:buffers(trees,trees,st,faces),grass:buffers(p,n,uv,ix),ground:plane(-.002),sky:buffers([...sky.p,...plane(-1).p],Array(24).fill(1),Array(16).fill(0),ring)};
}
