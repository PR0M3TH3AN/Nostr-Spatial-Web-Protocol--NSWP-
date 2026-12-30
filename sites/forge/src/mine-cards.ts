import { Color, Vector3 } from "three";
import type { Forge } from "./forge.js";
import { type Mine, type ModelShelf, snapshot } from "./my-models.js";
import { bodyBounds } from "./studio-bounds.js";
import { Parts } from "./studio-mesh.js";
import { noRoom } from "./library-models.js";
import type { Card } from "./library-list.js";
import { checkPlacement, type Asset } from "./studio-assets.js";

export function mineCard(card:Mine,models:Asset[]|undefined,half:number):Card {
  const {model,name,rev}=card;
  const {w,h,d}=bodyBounds(model,100);
  const size=[w,h,d].map(n=>Number((n/1000).toFixed(3))).join(" × ")+" m";
  let why=noRoom(models,model,half),editLimit=false;
  try{checkPlacement(model);}catch{editLimit=true;why="This model needs a larger Studio to place it.";}
  return {id:"mine-"+rev,title:name,tags:"model",action:"",section:"Mine",mine:card,size,why,editLimit,
    piece:{id:"mine-"+rev,title:name,tags:"",scale:100,picture:rev,load:()=>structuredClone(model)}};
}

// A static orthographic picture made from the actual Studio meshes. No second
// WebGL context. The Library holds canvases for just the visible page.
export function modelPicture(card:Mine){
  const canvas=document.createElement("canvas");
  canvas.width=320;canvas.height=240;
  const g=canvas.getContext("2d")!,parts=new Parts();
  const triangles:{p:Vector3[];color:string;z:number;alpha:number}[]=[];
  const sun=new Vector3(-.4,.8,.55).normalize();
  let left=Infinity,right=-Infinity,top=-Infinity,bottom=Infinity;
  try{
    parts.draw(card.model);
    for(const m of parts.meshes){
      const geom=m.geometry,pos=geom.attributes.position,ix=geom.index;
      const points=Array.from({length:pos.count},(_,i)=>new Vector3().fromBufferAttribute(pos,i).applyMatrix4(m.matrix)
        .applyAxisAngle(up,-.58).applyAxisAngle(side,.32));
      for(const v of points){
        left=Math.min(left,v.x);right=Math.max(right,v.x);top=Math.max(top,v.y);bottom=Math.min(bottom,v.y);
      }
      for(let i=0;i<(ix?.count??points.length);i+=3){
        const p=[i,i+1,i+2].map(j=>points[ix?ix.getX(j):j]),[a,b,c]=p;
        const n=b.clone().sub(a).cross(c.clone().sub(a)).normalize();
        if(n.z<=0)continue;
        const color=new Color().copy(m.material.color).multiplyScalar(.44+.76*Math.max(0,n.dot(sun))).add(m.material.emissive);
        triangles.push({p,color:color.getStyle(),z:a.z+b.z+c.z,alpha:m.material.opacity});
      }
    }
    const scale=Math.min(284/(right-left),204/(top-bottom));
    g.translate(160,120);g.scale(scale,-scale);g.translate(-(right+left)/2,-(top+bottom)/2);
    g.lineWidth=.65/scale;
    for(const {p,color,alpha} of triangles.sort((a,b)=>a.z-b.z)){
      g.fillStyle=g.strokeStyle=color;g.globalAlpha=alpha;
      g.beginPath();for(const v of p)g.lineTo(v.x,v.y);
      g.closePath();g.fill();g.stroke();
    }
  }finally{parts.dispose();}
  return canvas;
}
const up=new Vector3(0,1,0),side=new Vector3(1,0,0);
const edits=new WeakSet<Function>();
const restored=new WeakMap<ModelShelf,Map<string,Mine>>();
export const canUndoMine=(f:Forge)=>!!f.lastLocal && edits.has(f.lastLocal);
export async function editMine(f:Forge,shelf:ModelShelf,before?:Mine,after?:Mine){
  if(f.team?.active||f.transitioning||f.playing)throw Error("Finish editing or leave the shared session first.");
  const session=f.gameSession;
  await shelf.change(before,after);
  if(session!==f.gameSession||!shelf.current)return;
  const heads=restored.get(shelf)??new Map<string,Mine>();
  restored.set(shelf,heads);
  function visit(redo:boolean){
    const out=redo?before:after,back=redo?after:before;
    const prior=out&&(heads.get(out.rev)??out),next=back&&snapshot(back.model,back.name,undefined,back.at);
    if(back&&next)heads.set(back.rev,next);
    if(out)heads.delete(out.rev);
    void shelf.change(prior,next).catch(e=>f.warning(e.message));
  }
  edits.add(visit);
  f.localStep(visit);
  f.refreshActions();
}
