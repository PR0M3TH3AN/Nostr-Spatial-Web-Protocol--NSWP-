import * as T from "three";
import type { LocalReflection } from "./local-reflection.js";
import { Baked,readPack,type FieldPartyLevel } from "./vehicle-tour.js";
import { quality } from "./quality-trials.js";
import { nearVanBody } from "./model-detail.js";
import { vanAssets } from "./van-assets.js";
import { contact,fitContact } from "./van-contact.js";
import { grainGLSL } from "./van-paint.js";
import { surveyGlass } from "./van-glass.js";
import { comeIn } from "./come-in.js";
import type { Drawn } from "./surface-prepare.js";
import {vanDetailLimit,vanRoad,vanFit,type Van,type VanRoad} from "./van-placement.js";

type Part="near"|"far";
type Copy={root:T.Group;chassis:T.Group;inverse:T.Quaternion;road?:VanRoad;eye:T.Vector3;level:FieldPartyLevel;distance:number;
  far?:T.Mesh;card?:T.Mesh;lastView?:number;contact?:T.Mesh;placed?:Van;body?:T.Mesh;glass?:T.Mesh;sort?:GlassOrder};

// All four panes stay in one transparent draw. Only the short index list
// changes. It belongs to this copy, so two differently facing vans can sort
// the same glass independently. No changes between left and right views.
class GlassOrder {
  private key=-1;
  private readonly order=[0,1,2,3];
  private readonly centres=[new T.Vector3(.37,1.635,2.204),new T.Vector3(.966,1.614,1.419),
    new T.Vector3(-.37,1.635,2.204),new T.Vector3(-.911,1.632,1.419)];
  private readonly parts:Uint16Array[];
  constructor(private geometry:T.BufferGeometry,source:T.BufferGeometry){
    let start=0;
    this.parts=vanAssets.runs.map(count=>{
      const offset=start;start+=count;
      return (source.index!.array as Uint16Array).subarray(offset,start);
    });
  }
  update(eye:T.Vector3){
    const ids=this.order;
    ids.sort((a,b)=>eye.distanceToSquared(this.centres[b])-eye.distanceToSquared(this.centres[a]));
    const key=ids[0]*16+ids[1]*4+ids[2];
    if(this.key===key)return;
    this.key=key;
    const index=this.geometry.index!;
    let offset=0;
    for(const id of ids){index.array.set(this.parts[id],offset);offset+=this.parts[id].length;}
    index.needsUpdate=true;
  }
}

function finish(map:T.Texture){
  const paint=new T.MeshPhongMaterial({map,side:T.DoubleSide,shininess:29,specular:0x787572});
  // Alpha is linear roughness. Use the existing color lookup for highlights.
  paint.onBeforeCompile=shader=>{
    shader.vertexShader="varying vec3 vanPoint;\n"+shader.vertexShader.replace("#include <begin_vertex>",
      "#include <begin_vertex>\nvanPoint=position;");
    shader.fragmentShader=shader.fragmentShader.replace("#include <specularmap_fragment>",
      "float specularStrength = pow(1.0-diffuseColor.a,2.0);")
      .replace("void main() {","varying vec3 vanPoint;\nuniform mat4 modelMatrix;\n"+grainGLSL.replace("baseSheet","map")+"\nvoid main() {")
      .replace("#include <normal_fragment_maps>",
        "vanSurface(vanPoint,vViewPosition.z,diffuseColor,normal); diffuseColor.a=1.;");
  };
  return paint;
}

// A level owns one pair of packs. Bodies and all textures are shared. A copy
// owns its four card corners (for independent view selection) and pane order.
export class VanLine {
  readonly copies:Copy[]=[];
  private packs:Partial<Record<Part,Baked>>={};
  private pending:Partial<Record<Part,AbortController>>={};
  private retry:Partial<Record<Part,{after:number;delay:number}>>={};
  private overview=false;
  private readonly glassEye=new T.Vector3();
  constructor(private parent:T.Group,private probe:LocalReflection,private warn:(message:string)=>void,
    private soil?:(x:number,z:number)=>number,private readonly drawnBy?:()=>Drawn|undefined){}
  private refit=false;
  setGround(sample:(x:number,z:number)=>number){
    this.soil=sample;
    this.refit=true;
  }
  private attach(c:Copy,part:Part,pack:Baked){
    if(part==="far"){
      c.far=new T.Mesh(pack.geometry[0],pack.materials[0]);
      c.card=new T.Mesh(new T.PlaneGeometry(5.6,5.6),pack.materials[1]);
      c.card.position.y=1.16;
      c.lastView=-1;
      c.chassis.add(c.far);
      c.root.add(c.card);
    }else{
      c.body=new T.Mesh(pack.geometry[0],pack.materials[0]);
      c.glass=new T.Mesh(pack.geometry[2].clone(),pack.materials[1]);
      c.sort=new GlassOrder(c.glass.geometry,pack.geometry[2]);
      c.contact=new T.Mesh(contact(),pack.materials[2]);
      c.contact.renderOrder=-1;
      fitContact(c.contact.geometry,c.road,c.placed!.y);
      c.chassis.add(c.body,c.glass);
      c.root.add(c.contact);
    }
  }
  private detach(c:Copy,part:Part){
    if(part==="far"){
      c.card?.geometry.dispose();c.card?.removeFromParent();c.far?.removeFromParent();
      c.card=c.far=undefined;
    }else{
      c.glass?.geometry.dispose();c.glass?.removeFromParent();c.body?.removeFromParent();
      c.contact?.geometry.dispose();c.contact?.removeFromParent();
      c.body=c.glass=c.sort=c.contact=undefined;
    }
  }
  private release(part:Part){
    this.pending[part]?.abort();
    delete this.pending[part];
    delete this.retry[part];
    if(!this.packs[part])return;
    for(const c of this.copies)this.detach(c,part);
    this.packs[part]!.dispose();delete this.packs[part];
  }
  private request(part:Part){
    if(this.packs[part]||this.pending[part])return;
    const retry=this.retry[part];
    if(retry&&Date.now()<retry.after)return;
    void this.load(part,retry?.delay);
  }
  private async load(part:Part,lastDelay?:number){
    const ctl=this.pending[part]=new AbortController(),pack=new Baked();
    try{
      const dir=new URL("./survey-van/",document.baseURI);
      if(dir.origin!==location.origin)throw Error("Local files only.");
      // Bound the stream in active time independently of the retry clock.
      const signal=AbortSignal.any([ctl.signal,AbortSignal.timeout(15000)]);
      const spec=vanAssets[part],bytes=await readPack(dir,spec,signal);
      signal.throwIfAborted();
      pack.read(part,bytes,spec);
      if(part==="far"){
        pack.materials.push(new T.MeshLambertMaterial({map:pack.textures[0],side:T.DoubleSide}),
          new T.MeshLambertMaterial({map:pack.textures[1],alphaTest:.38}));
      }else pack.materials.push(finish(pack.textures[0]),surveyGlass(this.probe),
        new T.MeshBasicMaterial({transparent:true,depthWrite:false,vertexColors:true,polygonOffset:true,polygonOffsetFactor:-1}));
      const view=this.drawnBy?.();
      if(view){
        // Its paint alone is over twenty megabytes, and nobody is to wait for that in the picture that shows it.
        const [a,b,c]=pack.materials,own=part==="far"?new T.PlaneGeometry(5.6,5.6):contact();
        try{
          await comeIn(view,[new T.Mesh(pack.geometry[0],a),new T.Mesh(part==="far"?own:pack.geometry[2],b),...(c?[new T.Mesh(own,c)]:[])],()=>!ctl.signal.aborted);
        }catch{/* said in the picture that shows it */}
        finally{own.dispose();}
        ctl.signal.throwIfAborted();
      }
      for(const c of this.copies)this.attach(c,part,pack);
      this.packs[part]=pack;
      for(const c of this.copies)this.show(c);
      delete this.retry[part];
    }catch{
      pack.dispose();
      if(this.pending[part]===ctl){
        // A small level may never cross the release distance. Retry only
        // while wanted, with one warning per outage and no wake-up timer.
        const delay=lastDelay?Math.min(60000,lastDelay*2):2000;
        this.retry[part]={delay,after:Date.now()+delay};
        if(!lastDelay)this.warn(part==="far"?"Couldn’t load the survey van.":"Couldn’t load the van’s close-up detail.");
      }
    }finally{
      ctl.abort();
      if(this.pending[part]===ctl)delete this.pending[part];
    }
  }
  private show(c:Copy){
    const d=c.distance,last=c.level;
    c.root.visible=!!c.far&&(this.overview||d<(last==="hidden"?68:72));
    if(!c.root.visible){c.level="hidden";return;}
    const card=!this.overview&&d>(last==="card"?34:38);
    const detailed=c.body&&d<((last==="near"||last==="middle")?vanDetailLimit:15);
    const near=detailed&&nearVanBody(d,last==="near",quality.models);
    c.level=card?"card":near?"near":detailed?"middle":"far";
    c.far!.visible=c.level==="far";
    c.card!.visible=card;
    if(card){
      const angle=Math.atan2(c.eye.x,c.eye.z),i=(8+Math.round(angle*4/Math.PI))%8;
      c.card!.rotation.y=angle;
      if(i!==c.lastView){
        const uv=c.card!.geometry.getAttribute("uv");
        for(let j=0;j<4;j++)uv.setXY(j,(i%4+j%2)/4,(Math.floor(i/4)+(j<2?1:0))/2);
        uv.needsUpdate=true;c.lastView=i;
      }
    }
    if(c.body&&c.glass){
      c.body.visible=c.glass.visible=c.contact!.visible=!!detailed;
      if(detailed){
        c.body.geometry=this.packs.near!.geometry[near?0:1];
        c.sort!.update(this.glassEye.copy(c.eye).applyQuaternion(c.inverse));
      }
    }
  }
  update(vans:readonly Van[]|undefined,eye:T.Vector3,overview=false){
    this.overview=overview;
    if(!vans?.length){if(this.copies.length)this.dispose();return;}
    while(this.copies.length>vans.length){
      const c=this.copies.pop()!;
      this.detach(c,"near");this.detach(c,"far");c.root.removeFromParent();
    }
    let distance=Infinity;
    for(let i=0;i<vans.length;i++){
      const v=vans[i];
      let c=this.copies[i];
      if(!c){
        c={root:new T.Group(),chassis:new T.Group(),inverse:new T.Quaternion(),eye:new T.Vector3(),level:"hidden",distance:Infinity};
        c.root.add(c.chassis);
        c.root.name="Field Party 07";
        this.parent.add(c.root);this.copies.push(c);
      }
      if(c.placed!==v||this.refit){
        const fresh=!c.placed;
        c.placed=v;
        c.root.position.set(v.x*.001,v.y*.001,v.z*.001);
        c.root.rotation.y=v.yaw*Math.PI/180;
        const road=this.soil&&vanRoad(v,this.soil);
        c.road=vanFit(v,road);
        c.chassis.rotation.set(c.road?.pitch??0,0,c.road?.roll??0);
        c.inverse.copy(c.chassis.quaternion).invert();
        if(c.contact)fitContact(c.contact.geometry,c.road,v.y);
        if(fresh&&this.packs.far)this.attach(c,"far",this.packs.far);
        if(fresh&&this.packs.near)this.attach(c,"near",this.packs.near);
      }
      c.eye.copy(eye).sub(c.root.position).applyAxisAngle(T.Object3D.DEFAULT_UP,-c.root.rotation.y);
      c.distance=Math.hypot(c.eye.x,c.eye.y-1.16,c.eye.z);
      distance=Math.min(distance,c.distance);
      this.show(c);
    }
    this.refit=false;
    if(distance>40&&(this.pending.near||this.packs.near||this.retry.near))this.release("near");
    if(!overview&&distance>82&&(this.pending.far||this.packs.far||this.retry.far))this.release("far");
    if(overview||distance<74)this.request("far");
    if(distance<23&&this.packs.far)this.request("near");
  }
  dispose(){
    this.release("near");this.release("far");
    for(const c of this.copies)c.root.removeFromParent();
    this.copies.length=0;
  }
}
