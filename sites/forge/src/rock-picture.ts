import { Color, Vector3 } from "three";
import { type Shape } from "./rock-shape.js";

// A palette tile is an orthographic view of the actual faces. Keep the same
// camera and light for all six. No extra GL context in the wrist menu.
export function rockPicture(shape: Shape, tint: number) {
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=192;
  const g=canvas.getContext("2d")!;
  const points: Vector3[]=[];
  const up=new Vector3(1,0,0),side=new Vector3(0,1,0);
  let radius=0,lo=Infinity,hi=-Infinity;
  for(let i=0;i<shape.xyz.length;i+=3) {
    const p=new Vector3().fromArray(shape.xyz,i);
    p.y=Math.max(-.03,p.y);
    p.applyAxisAngle(side,.36).applyAxisAngle(up,.29);
    radius=Math.max(radius,Math.abs(p.x));
    lo=Math.min(lo,p.y);
    hi=Math.max(hi,p.y);
    points.push(p);
  }
  const scale=Math.min(83/radius,164/(hi-lo));
  g.fillStyle="#252f35";
  g.fillRect(0,0,192,192);
  g.translate(96,96+scale*(lo+hi)/2);
  g.scale(scale,-scale);
  g.fillStyle="#101921";
  g.beginPath();g.ellipse(0,lo*.66,radius,.16,0,0,Math.PI*2);g.fill();
  const faces=[], light=new Vector3(-.55,.81,.45).normalize();
  for(let i=0;i<shape.indices.length;i+=3) {
    const [a,b,c]=shape.indices.slice(i,i+3), p=points[a],q=points[b],r=points[c];
    const normal=q.clone().sub(p).cross(r.clone().sub(p)).normalize();
    if(normal.z<=0)continue;
    const value=(shape.shade[a]+shape.shade[b]+shape.shade[c])/3;
    const color=new Color(tint).multiplyScalar(value*(.42+1.45*Math.max(0,normal.dot(light))));
    faces.push({p,q,r,z:p.z+q.z+r.z,color:color.getStyle()});
  }
  g.lineWidth=.6/scale;
  for(const {p,q,r,color} of faces.sort((a,b)=>a.z-b.z)){
    g.beginPath();g.moveTo(p.x,p.y);g.lineTo(q.x,q.y);g.lineTo(r.x,r.y);g.closePath();
    g.fillStyle=g.strokeStyle=color;
    g.fill();g.stroke();
  }
  return canvas;
}
