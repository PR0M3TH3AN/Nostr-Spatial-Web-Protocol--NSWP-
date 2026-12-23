// An opaque silhouette for dense, distant batches. Geometry is shared per
// growth recipe. Nothing needs to face the camera or update between eyes.
import * as T from "three";
import {skeleton} from "./oak.js";
import {oakStyle,type Growth} from "./growth.js";

export function canopy(kind:"oak"|"pine",form:Growth={},miniature=false):T.BufferGeometry {
  const V=T.Vector3, tau=Math.PI*2;
  const positions:number[]=[], colors:number[]=[], flex:number[]=[], indices:number[]=[];
  const oak=kind==="oak", style=oak?oakStyle(form):0;
  const height=(form.height??100)/100, spread=(form.spread??100)/100, lean=(form.lean??0)/100;
  const hue=(form.hue??0)/360, twist=(form.twist??0)*Math.PI/180;
  const density=form.density??4, seed=form.seed??359;
  const bark=new T.Color([oak?0x996347:0x55483c,0x935d42,0x784238,0x977863][style]);
  function point(p:T.Vector3,color:T.Color,shade:number) {
    const y=p.y*height;
    positions.push(p.x*spread+Math.max(0,y)*lean,y,p.z*spread);
    colors.push(color.r*shade,color.g*shade,color.b*shade);
    // Match the sway of the source template even for very tall specimens.
    const t=style?Math.max(0,p.y/5):Math.max(0,Math.min(1,y/4.8));
    flex.push(t*t*(style?.38:.52),0);
    return positions.length/3-1;
  }
  const ring=(p:T.Vector3,r:number,a:number)=>new V(p.x+r*Math.cos(a),p.y,p.z+r*Math.sin(a));
  function join(lower:number,upper:number,n:number) {
    for(let i=0;i<n;i++){
      const j=(i+1)%n;
      indices.push(lower+i,upper+i,lower+j,lower+j,upper+i,upper+j);
    }
  }
  function cap(start:number,n:number,tip:number,top:boolean) {
    for(let i=0;i<n;i++){
      const a=start+i,b=start+(i+1)%n;
      indices.push(tip,top?b:a,top?a:b);
    }
  }
  const tree=style?skeleton(form):undefined;
  const trunk=tree?.limbs[0].path;
  const bare=oak&&form.crown===0;
  const foot=new V(0,style?-.26:-.3,0), head=trunk?.[5]??new V(oak?.04:0,oak?2.85:2.4,oak?.02:0);
  for(let i=0;i<3;i++)point(ring(foot,style?.4:oak?.26:.17,i*tau/3),bark,.6);
  for(let i=0;i<3;i++)point(ring(head,style?.22:oak?.13:.07,i*tau/3),bark,.96);
  join(0,3,3);
  if(!oak){
    // Separate tier undersides preserve the characteristic sawtooth outline.
    const tiers=Math.min(miniature?2:4,density), sides=miniature?4:5;
    for(let i=0;i<tiers;i++) {
      const t=i/(tiers-1), y=1.2+2.85*t*(miniature?.62:1), up=miniature?2.35:1.3;
      // As wide as the layers of the full tree are there, on average.
      const wide=1.2*(1-Math.max(0,y-1.25)/4.1)**.78+.1;
      const color=new T.Color(0x3a4a2d).lerp(new T.Color(0x5b6a3c),t).offsetHSL(hue,0,0);
      const bottom=point(new V(0,y+.2,0),color,.45);
      for(let j=0;j<sides;j++) {
        const angle=j*tau/sides+1.83*i+twist+seed*.017;
        const length=wide*(1+.12*Math.sin(angle*3+seed));
        point(ring(new V(0,y+.1*Math.sin(3*angle),0),length,angle),color,.7+.1*Math.cos(angle));
      }
      const top=point(new V(0,y+up,0),color,1.1);
      cap(bottom+1,sides,bottom,false);
      cap(bottom+1,sides,top,true);
    }
  } else {
    if(tree && trunk && (!miniature || bare)) {
      // Save triangles for visible forks on leafless trees. Root each
      // simplified limb on the proxy trunk, even for a very crooked oak.
      const tip=trunk.at(-1)!;
      cap(3,3,point(tip,bark,1),true);
      const forks=tree.limbs.filter(b=>b.depth===1);
      for(const limb of forks.slice(0,bare?forks.length:2)){
        const a=limb.path[0], b=limb.path.at(-1)!;
        const start=a.y<head.y?foot.clone().lerp(head,(a.y-foot.y)/(head.y-foot.y)):
          head.clone().lerp(tip,(a.y-head.y)/(tip.y-head.y));
        const dir=b.clone().sub(start).normalize();
        const across=new V(dir.z,0,-dir.x).normalize(), up=new V().crossVectors(across,dir);
        const radius=limb.widths[0];
        for(let j=0;j<3;j++){
          const p=start.clone().addScaledVector(across,radius*Math.cos(j*tau/3)).addScaledVector(up,radius*Math.sin(j*tau/3));
          point(p,bark,.86);
        }
        const end=point(b,bark,1);
        cap(end-3,3,end,true);
      }
    }
    if(!bare){
      // Use the same seeded branch centres as the normal far oak. Project
      // their extents onto eight directions in each of two staggered rings.
      const clusters=tree?tree.tips.map(group=>group.reduce((sum,p)=>sum.add(p),new V()).multiplyScalar(1/group.length)):
        Array.from({length:density},(_,i)=>ring(new V(0,2.86+.24*Math.sin(i+seed),0),.89,tau*i/density+.2+twist*i*.23));
      const leaf=new T.Color([0x8da849,0x8bb946,0x74bb64,0x80aa49][style]).offsetHSL(hue,0,0);
      if(style<2){
        // A faceted tree stays one down to the far distance: branches that stand together share a lump of leaves. Four at most, or two
        // for the classic oak, which stays within 48 triangles.
        const lumps:T.Vector3[][]=[...clusters,...(style?[]:[new V(0,3.74,0)])].map(c=>[c]);
        const middle=(l:T.Vector3[])=>l.reduce((sum,p)=>sum.add(p),new V()).multiplyScalar(1/l.length);
        while(lumps.length>(style?4:2)){
          let best=Infinity,into=0,from=1;
          for(let i=0;i<lumps.length;i++)for(let j=i+1;j<lumps.length;j++){
            const d=middle(lumps[i]).distanceTo(middle(lumps[j]))*(lumps[i].length+lumps[j].length);
            if(d<best){best=d;into=i;from=j;}
          }
          lumps[into].push(...lumps.splice(from,1)[0]);
        }
        const high=(l:T.Vector3[])=>Math.max(...l.map(p=>p.y));
        lumps.sort((a,b)=>high(a)-high(b));
        const r=(style?1.02*(form.crown??100)/100*(.64+.09*density):1.02), sides=5;
        for(const [i,l] of lumps.entries()){
          const c=middle(l), top=high(l)+r/1.02, bottom=Math.min(...l.map(p=>p.y))-.7*r, tall=top-bottom;
          // As wide as its branches reach in each direction, and a little uneven.
          const rim=(k:number,y:number,wide:number,light:number)=>{
            for(let j=0;j<sides;j++){
              const a=(j+k+.37*i)*tau/sides, x=Math.cos(a), z=Math.sin(a);
              const reach=Math.max(...l.map(p=>(p.x-c.x)*x+(p.z-c.z)*z))+r*(1.08+.07*Math.sin(5*a+i));
              point(new V(c.x+x*reach*wide,bottom+tall*y+.06*r*Math.sin(3*a+i),c.z+z*reach*wide),leaf,light*(1+.08*Math.sin(2*a+i)));
            }
          };
          const shade=.92+.12*Math.sin(i*2.4+seed), under=point(new V(c.x,bottom,c.z),leaf,.42*shade);
          rim(0,.36,1.04,.72*shade);
          const round=!miniature;
          if(round)rim(.5,.72,.82,1.02*shade);
          const tip=point(new V(c.x+.08,top,c.z),leaf,1.24*shade);
          cap(under+1,sides,under,false);
          if(round)join(under+1,under+1+sides,sides);
          cap(under+(round?1+sides:1),sides,tip,true);
        }
      }else{
      const radius=style?1.25*(form.crown??100)/100*(.64+.09*density):1.08;
      const peak=clusters.reduce((a,b)=>a.y>b.y?a:b);
      const high=style?peak.y+.8*radius:4.74;
      const low=Math.min(...clusters.map(c=>c.y))-.74*radius;
      const mid=(high+low)/2;
      const bottom=point(new V(head.x,low,head.z),leaf,.42);
      for(let layer=0;layer<(miniature?1:2);layer++)for(let i=0;i<8;i++){
        const a=(i+.5*layer)*tau/8;
        let best=-Infinity, y=mid;
        for(const p of clusters){
          const miss=layer?Math.max(0,mid-p.y):Math.max(0,p.y-mid);
          const reach=p.x*Math.cos(a)+p.z*Math.sin(a)+.87*radius-.58*miss;
          if(reach>best){best=reach;y=p.y;}
        }
        const t=miniature?.5:layer?.71:.28;
        const h=low+(high-low)*t+.32*(y-mid);
        const length=Math.max(.2,best)*(layer?.87:1);
        point(ring(new V(0,h,0),length,a),leaf,(miniature?.84:layer?1.05:.63)+.1*Math.sin(3*a+seed));
      }
      const top=point(new V(style?peak.x:0,high,style?peak.z:0),leaf,1.36);
      cap(bottom+1,8,bottom,false);
      if(!miniature)join(bottom+1,bottom+9,8);
      cap(bottom+(miniature?1:9),8,top,true);
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute("position",new T.Float32BufferAttribute(positions,3));
  g.setAttribute("color",new T.Float32BufferAttribute(colors,3));
  g.setAttribute("forgeFlex",new T.Float32BufferAttribute(flex,2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
