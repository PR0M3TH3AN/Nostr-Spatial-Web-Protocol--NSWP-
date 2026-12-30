import * as T from "three";
import type { Outline } from "./agent-plan.js";

// One unlit line batch for the entire plan. World coordinates under the
// editor group, so table scale and head motion need no per-frame updates.
export function outline(group:T.Group,boxes:Outline[]) {
  const xyz:number[]=[],colors:number[]=[],ends:number[]=[];
  for(const b of boxes){
    const angle=b.turn*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
    const tint=new T.Color(b.shape==="fire"||b.shape==="lamp"?0xffcf68:b.shape==="plant"?0xb6ff8e:0x85ffef);
    const vertex=(x:number,y:number,z:number)=>{
      xyz.push(b.x+x*c-z*s,b.y+.024+y,b.z+x*s+z*c);
      colors.push(tint.r,tint.g,tint.b);
    };
    const w=b.w/2,d=b.d/2,h=b.h;
    if(b.shape==="box"){
      for(const side of [-1,1]){
        for(const y of [0,h]){
          vertex(-w,y,side*d);vertex(w,y,side*d);
          vertex(side*w,y,-d);vertex(side*w,y,d);
        }
        for(const end of [-1,1]){vertex(side*w,0,end*d);vertex(side*w,h,end*d);}
      }
    }else{
      for(let i=0;i<16;i++){
        const a=i*Math.PI/8,x=w*Math.cos(a),z=d*Math.sin(a);
        vertex(x,0,z);vertex(w*Math.cos(a+Math.PI/8),0,d*Math.sin(a+Math.PI/8));
        if(i%4===0){
          vertex(x,0,z);vertex(0,h,0);
          if(b.shape==="lamp"){vertex(x,0,z);vertex(0,-h,0);}
        }
      }
    }
    ends.push(xyz.length/3);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute("position",new T.Float32BufferAttribute(xyz,3));
  geometry.setAttribute("color",new T.Float32BufferAttribute(colors,3));
  const lines=new T.LineSegments(geometry,new T.LineBasicMaterial({vertexColors:true,toneMapped:false,depthWrite:false}));
  lines.name="forge-plan";
  lines.raycast=()=>{};
  group.add(lines);
  return {
    show(on:boolean){lines.visible=on;},
    through(n:number){const first=ends[n-1]??0;geometry.setDrawRange(first,xyz.length/3-first);},
    dispose(){lines.removeFromParent();geometry.dispose();lines.material.dispose();}
  };
}
