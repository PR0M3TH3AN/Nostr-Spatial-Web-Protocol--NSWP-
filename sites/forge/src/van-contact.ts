import * as T from "three";
import type {VanRoad} from "./van-placement.js";

// Static contact shading with a denser patch under each tire. Vertex alpha
// keeps this pass free of texture reads and shadow targets.
export function contact(){
  const geometry=new T.PlaneGeometry(3.36,5.76,14,24).rotateX(-Math.PI/2);
  const p=geometry.getAttribute("position"),rgba=[];
  for(let i=0;i<p.count;i++){
    const x=Math.abs(p.getX(i)),z=Math.abs(p.getZ(i));
    const box=Math.hypot(Math.max(0,x-.72)/.86,Math.max(0,z-1.88)/.96);
    const shade=.57*(1-T.MathUtils.smoothstep(box,0,1));
    const tire=.36*Math.exp(-(((x-.72)/.23)**2+((z-1.33)/.31)**2));
    rgba.push(.014,.011,.008,Math.min(.9,shade+tire));
  }
  geometry.setAttribute("color",new T.Float32BufferAttribute(rgba,4));
  return geometry;
}

export function fitContact(g:T.BufferGeometry,road:VanRoad,y:number){
  const [a,b,d,e]=road?road.feet.map(h=>(h-y)/1000):[0,0,0,0];
  const p=g.getAttribute("position");
  for(let i=0;i<p.count;i++){
    const u=.5+p.getX(i)/1.44,w=.5+p.getZ(i)/2.66;
    p.setY(i,.012+((1-u)*a+u*b)*(1-w)+((1-u)*d+u*e)*w);
  }
  p.needsUpdate=true;
  g.boundingSphere=null;
}
