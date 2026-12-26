import { hillsHeight } from "./voxel/field.js";
import type { Recipe } from "./voxel/recipe.js";
import { isLow } from "./flora.js";

// A small orthographic relief model. Worker-only, with a depth buffer so
// ridgelines hide valleys, trees and the reaches behind them. The scene
// being edited, its camera and its WebGL context aren't involved.
export function model(r:Recipe, turn:number, tilt:number, size:number, steps:number) {
  const width=size,height=Math.round(size*.72),count=width*height;
  const pixels=new Uint8ClampedArray(count*4);
  const depth=new Float32Array(count).fill(-Infinity);
  const half=r.boundsMm[3],step=2*half/steps,sea=r.studio?.sea??-Infinity;
  const kind=r.terrain.map?.kind??"";
  const desert=["dunes","mesas","badlands","canyon"].includes(kind);
  const cold=["alpine","rockies","fjords"].includes(kind);
  const low=desert?[190,103,57]:kind==="volcano"?[77,91,69]:[82,131,87];
  const high=desert?[255,219,152]:cold?[245,250,255]:[214,202,165];
  const angle=turn*Math.PI/180, pitch=tilt*Math.PI/180;
  const c=Math.cos(angle),s=Math.sin(angle),u=Math.sin(pitch),v=Math.cos(pitch);
  const n=steps+1, ground=new Float64Array(n*n);
  let min=Infinity,max=-Infinity;
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const y=ground[j*n+i]=hillsHeight(r,i*step-half,j*step-half);
    min=Math.min(min,y);max=Math.max(max,y);
  }
  const floor=Math.max(min,sea),range=Math.max(max-floor,1);
  const span=2*half*(Math.abs(c)+Math.abs(s));
  const scale=Math.min(.91*width/span,.87*height/(span*u+(range+half*.1)*v));
  function project(x:number,y:number,z:number) {
    const back=x*s+z*c,h=y-floor-range*.5+half*.035;
    return {x:width/2+(x*c-z*s)*scale,y:height/2+(back*u-h*v)*scale,d:back*v+h*u};
  }
  type Point=ReturnType<typeof project>;
  function dot(k:number,d:number,red:number,green:number,blue:number) {
    if(depth[k]>d)return;
    depth[k]=d;
    pixels[k*4]=red;pixels[k*4+1]=green;pixels[k*4+2]=blue;pixels[k*4+3]=255;
  }
  function triangle(a:Point,b:Point,t:Point,red:number,green:number,blue:number){
    const dx=b.x-a.x,dy=b.y-a.y,ex=t.x-a.x,ey=t.y-a.y,det=dx*ey-dy*ex;
    if(!det)return;
    const left=Math.max(0,Math.ceil(Math.min(a.x,b.x,t.x))),right=Math.min(width-1,Math.max(a.x,b.x,t.x));
    const bottom=Math.min(height-1,Math.max(a.y,b.y,t.y));
    for(let y=Math.max(0,Math.ceil(Math.min(a.y,b.y,t.y)));y<=bottom;y++)for(let x=left;x<=right;x++){
      const p=((x-a.x)*ey-(y-a.y)*ex)/det,q=((y-a.y)*dx-(x-a.x)*dy)/det;
      if(p>=-1e-6&&q>=-1e-6&&p+q<=1.000001)dot(y*width+x,a.d+p*(b.d-a.d)+q*(t.d-a.d),red,green,blue);
    }
  }
  const vertices=Array.from(ground,(y,k)=>project(k%n*step-half,Math.max(y,sea),Math.floor(k/n)*step-half));
  for(let j=0;j<steps;j++)for(let i=0;i<steps;i++){
    const k=j*n+i,a=vertices[k],b=vertices[k+1],d=vertices[k+n],e=vertices[k+n+1];
    const y=(ground[k]+ground[k+1]+ground[k+n]+ground[k+n+1])*.25;
    const dx=(ground[k+1]+ground[k+n+1]-ground[k]-ground[k+n])/(2*step);
    const dz=(ground[k+n]+ground[k+n+1]-ground[k]-ground[k+1])/(2*step);
    const light=.64+Math.max(-.24,(.42+.57*dx+.37*dz)/Math.hypot(1,dx,dz));
    const h=Math.min(1,(y-min)/Math.max(1,max-min)),wet=Math.min(1,(sea-y)/(half*.09));
    const color=(ch:number)=>light*(low[ch]+(high[ch]-low[ch])*h);
    const [red,green,blue]=y<sea?[62-37*wet,178-87*wet,192-68*wet]:[color(0),color(1),color(2)];
    triangle(a,b,d,red,green,blue);triangle(d,b,e,red,green,blue);
    const skirt=(p:Point,q:Point,x:number,z:number,x2:number,z2:number)=>{
      const base=floor-half*.075,l=project(x,base,z),m=project(x2,base,z2);
      const tone=x===x2?52:70;
      triangle(p,q,l,tone,tone+7,tone+10);triangle(l,q,m,tone,tone+7,tone+10);
    };
    const x=i*step-half,z=j*step-half;
    if(!i)skirt(a,d,x,z,x,z+step);
    if(!j)skirt(a,b,x,z,x+step,z);
    if(i===steps-1)skirt(b,e,half,z,half,z+step);
    if(j===steps-1)skirt(d,e,x,half,x+step,half);
  }
  function disc(p:Point,radius:number,red:number,green:number,blue:number) {
    for(let y=Math.ceil(p.y-radius);y<=p.y+radius;y++)for(let x=Math.ceil(p.x-radius);x<=p.x+radius;x++)
      if(x>=0&&x<width&&y>=0&&y<height&&(x-p.x)**2+(y-p.y)**2<=radius**2)dot(y*width+x,p.d+step,red,green,blue);
  }
  for(const mark of r.studio?.marks??[]){
    let last:Point|undefined;
    for(const [x,z] of mark.points){
      const p=project(x,Math.max(hillsHeight(r,x,z),sea),z);
      const a=last??p,length=Math.max(1,Math.ceil(Math.hypot(p.x-a.x,p.y-a.y)));
      for(let j=0;j<=length;j++){
        const t=j/length;
        disc({x:a.x+t*(p.x-a.x),y:a.y+t*(p.y-a.y),d:a.d+t*(p.d-a.d)},Math.max(1,mark.radius*scale),87,190,211);
      }
      last=p;
    }
  }
  for(const plant of r.studio?.plants??[])if(!isLow(plant.kind)){
    const {x,z}=plant,p=project(x,hillsHeight(r,x,z),z),radius=Math.max(1,scale*820);
    disc({...p,y:p.y-radius},radius,29,69,52);
    disc({...p,y:p.y-2*radius},radius*.75,52,105,61);
  }
  return {width,height,pixels,min,max};
}
