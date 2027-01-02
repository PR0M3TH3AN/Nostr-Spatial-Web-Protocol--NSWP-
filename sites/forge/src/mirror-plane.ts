import * as T from "three";
import { reflectedWindow } from "./water-windows.js";
import type {Blockout} from "./blockout.js";
import {mirrorScissor,type Bank,type BankCamera,type Disc} from "./mirror-capture.js";
import {quality} from "./quality-trials.js";
import {MirrorDensity,MirrorRows,visibleAtlas} from "./mirror-atlas.js";
import {questBudget} from "./quest-budget.js";
import type {surroundInputs} from "./mirror-light.js";

type Visible=(bank:Bank)=>boolean;
type Inputs=ReturnType<typeof surroundInputs>;

// Reflect in drawing space, where even a tilted model has level water.
// Keep the eye's asymmetric frustum. The bank shader is two sided so the
// reversal of handedness does not require reversing the winding.
// `wide` opens both sides of each eye's own frustum by the same share.
export function mirrorEye(eye:T.Camera,out:T.Camera,inverse:T.Matrix4,level:number,wide=1){
  out.matrixAutoUpdate=out.matrixWorldAutoUpdate=false;
  out.matrixWorld.makeScale(1,-1,1).setPosition(0,2*level,0).multiply(inverse).multiply(eye.matrixWorld);
  out.matrixWorldInverse.copy(out.matrixWorld).invert();
  out.projectionMatrix.makeScale(1/wide,1/wide,1).multiply(eye.projectionMatrix);
  out.projectionMatrixInverse.copy(out.projectionMatrix).invert();
}

export class PlaneMirror {
  private target=new T.WebGLRenderTarget(1,1,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});
  private size=new T.Vector2();
  private density=new MirrorDensity();
  private scale=.38;
  private resizes=0;
  private rows=visibleAtlas?new MirrorRows():undefined;
  private eyes=[new T.PerspectiveCamera(),new T.PerspectiveCamera()];
  private restore?:()=>void;
  private work?:(view:T.Camera)=>void;
  private active?:Bank;
  private frusta=[new T.Frustum(),new T.Frustum()];
  private visible:Visible=bank=>{
    const area=bank.surface!,level=bank.y-.09;
    for(let i=0;i<this.count;i++){
      const intersects=(a:Disc)=>this.frusta[i].planes.every(({normal:n,constant:d})=>
        n.x*a.x+n.y*level+n.z*a.z+d+a.radius*Math.hypot(n.x,n.z)+.24*Math.abs(n.y)>=0);
      if(intersects(area)&&(!area.reach||area.reach.some(intersects)))return true;
    }
    return false;
  };
  private vp=[new T.Matrix4(),new T.Matrix4()];
  private cached?:Bank;
  private previousReuse=false;
  private held?:Bank;
  private until=0;
  private windows?:T.Box2[];
  reused=false;
  skips=0;
  unseen=0;
  // Trial only. Leave the production path alone outside a timed comparison.
  measure?: "reference"|"culled"|"smaller";

  // Waves bend the last rays at the rim past what the eye itself sees.
  // The picture grows with it, so every texel stays as fine as before.
  wide=1.12;
  private arriving=true;
  arrive(){this.arriving=true;}
  private fade=0;
  private switching=false;
  enabled=true;
  inside?:()=>import("./room-view.js").RoomView|undefined;
  flooded=true;
  /** Errors in a row, and when it may try again. A minute without one, and earlier ones no longer count. */
  private errors=0;
  private again=0;
  /** Three more tries didn't help either: it stays off until somebody asks for it once more (`renew`). */
  get broken(){return this.errors>3;}
  renew(){this.errors=this.again=0;}
  // What this picture of the water took. Three.js counts only the main one.
  calls=0;
  triangles=0;
  frames=0;
  count=0;
  ms=0;
  observe?:(begin:boolean)=>void;
  /** Called before the mirror draws, for whoever times the whole picture. */
  starts?:(r:T.WebGLRenderer,eye:T.Camera)=>void;
  constructor(private u:Inputs){
    this.target.texture.name="Forge water mirror";
  }
  get status(){
    const {width,height}=this.target;
    let pixels=0;
    for(let w=width,h=height;;w=Math.max(1,w>>1),h=Math.max(1,h>>1)){
      pixels+=w*h;
      if(w===1&&h===1)break;
    }
    return {width,height,scale:this.scale,resizes:this.resizes,fullHeight:this.target.viewport.w,reused:this.reused,skips:this.skips,unseen:this.unseen,bytes:(width*height+pixels)*4,share:this.fade,water:this.active?.surface?.id,eyes:this.count,calls:this.calls,frames:this.frames,ms:this.ms};
  }
  // A change of bank camera on the same lake isn't a change of water.
  // There is only one target, so a real change happens in one picture:
  // the old water goes down to half its reflection, the new one takes it
  // over there and comes up. At no moment does neither show anything.
  select(places:Bank[],eye:T.Vector3,dt:number,visible?:Visible){
    let next:Bank|undefined,nearest=12,aside=false;
    // The water that has the reflection counts as nearer, or a head that sways between two of them changes it all the time.
    const held=this.arriving?undefined:this.active?.surface!.id;
    for(const bank of places){
      const surface=bank.surface;
      if(!surface||eye.y<=bank.y-.09)continue;
      const edge=Math.max(0,Math.hypot(bank.x-eye.x,bank.z-eye.z)-bank.radius);
      const mine=surface.id===held,distance=Math.hypot(edge,eye.y-bank.y)-(mine?.5:0);
      if(distance>=(mine?12:nearest))continue;
      if(visible&&!visible(bank)){aside||=mine;continue;}
      if(distance<nearest){nearest=distance;next=bank;}
    }
    // The water in the first picture of a place has its reflection in that picture.
    if(this.arriving){
      this.arriving=false;
      if(next){this.active=next;this.fade=1;this.switching=false;}
    }
    // The eye only looks elsewhere. Its water is as it was when it looks back.
    if(!next&&aside)return undefined;
    const step=Math.min(.05,dt);
    if(this.active&&!next){
      this.fade=Math.max(0,this.fade-step*2);
      if(this.fade<1e-6){this.fade=0;this.active=undefined;}
    }else if(next){
      const other=!!this.active&&this.active.surface!.id!==next.surface!.id;
      // Nobody sees the old one go where it is out of view.
      if(other&&aside)this.fade=Math.min(this.fade,.5);
      if(other&&this.fade>.5+1e-6)this.fade=Math.max(.5,this.fade-step*4);
      else{
        this.active=next;
        if(other)this.switching=true;
        else this.fade=Math.min(1,this.fade+step*(this.switching?4:2));
        if(this.fade>1-1e-6){this.fade=1;this.switching=false;}
      }
    }
    this.u.bankPlaneBlend.value.set(this.fade,this.active?.surface?.id===-1?2:this.active?.surface?.river?1:0);
    return this.active;
  }
  clear(){
    if(!this.u.bankPlaneArea.value.w)this.cached=undefined;
    this.reused=false;
    this.u.bankPlaneArea.value.w=0;
    this.work=undefined;
    this.calls=this.triangles=this.count=0;
  }
  /** Gives the picture's memory back. The next water gets a new one. */
  release(){
    this.clear();
    this.held=this.cached=this.active=undefined;this.fade=0;
    this.target.setSize(1,1);this.target.dispose();this.u.bankPlane.value=null;
  }
  dispose(){
    this.release();
    this.restore?.();this.restore=undefined;
  }
  // At scene.onBeforeRender Three has just installed the current XR
  // matrices. A one-shot job cannot be replayed by a second render.
  schedule(r:T.WebGLRenderer,choose:Bank|((visible:Visible)=>Bank|undefined),camera:BankCamera,b:Blockout,model:T.Group,ground:Iterable<T.Mesh>,recipe?:import("./voxel/recipe.js").Recipe,prepare?:(bank:Bank)=>void){
    if(!this.restore){
      let root:T.Object3D=model;
      while(root.parent)root=root.parent;
      if(!(root instanceof T.Scene))return;
      const scene=root,prior=scene.onBeforeRender,self=this;
      const hook:typeof prior=function(this:T.Scene,...args){
        const [renderer,,eye]=args;
        // Before the viewer's visibility pass hides tiles behind the eye.
        if(renderer===r&&self.work&&self.enabled&&
            (r.xr.isPresenting?eye===r.xr.getCamera():!r.getRenderTarget())){
          const draw=self.work;
          self.work=undefined;
          self.starts?.(r,eye);
          draw(eye);
        }
        prior.apply(this,args);
      };
      scene.onBeforeRender=hook;
      this.restore=()=>{if(scene.onBeforeRender===hook)scene.onBeforeRender=prior;};
    }
    if(this.broken||performance.now()<this.again)return;
    this.work=view=>{
      const start=performance.now();
      let drawing=false;
      try{
        const u=this.u;
        const eyes=view instanceof T.ArrayCamera?view.cameras:[view];
        this.count=Math.min(2,eyes.length);
        if(!this.count)return;
        // Test flat water against each actual eye before choosing the
        // nearest pool, so a nearer pond behind us cannot win the camera.
        for(let i=0;i<this.count;i++){
          const vp=this.vp[i].multiplyMatrices(eyes[i].projectionMatrix,eyes[i].matrixWorldInverse).multiply(model.matrixWorld);
          this.frusta[i].setFromProjectionMatrix(vp);
        }
        const bank=typeof choose==="function"?choose(this.visible):choose;
        if(!bank||!this.visible(bank)){this.unseen++;this.cached=undefined;this.count=0;return;}
        const area=bank.surface!;
        // Keep selection and fades live. On the first glimpse through an opening
        // take a new picture, even if the camera has barely moved.
        let water=area.id===-2 && this.measure!=="reference" ? this.inside?.()?.mirrorWindows(model,eyes,b,bank,recipe) : undefined;
        if(water){
          if(water.pieces.some(p=>p.length)){
            this.held=bank;this.until=start+100;
          }else if(this.held===bank && start<this.until){
            water=undefined; // Briefly keep drawing across an edge.
          }else{
            this.unseen++;this.cached=undefined;this.count=0;return;
          }
        }
        prepare?.(bank);
        const viewport=(eyes[0] as T.PerspectiveCamera).viewport;
        r.getDrawingBufferSize(this.size);
        const xr=r.xr.isPresenting;
        const smaller=xr&&(!this.measure||this.measure==="smaller");
        const mode=smaller&&!this.measure?quality.water:0;
        const level=bank.y-.09;
        u.bankInverse.value.copy(model.matrixWorld).invert();
        for(let i=0;i<this.count;i++){
          const cam=this.eyes[i];
          mirrorEye(eyes[i],cam,u.bankInverse.value,level,this.wide);
          this.vp[i].multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
        }
        const reflected=this.eyes.slice(0,this.count);
        // Align the atlas seam through all three filtered levels.
        const dimension=(pixels:number)=>smaller?Math.max(8,8*Math.round(this.scale*this.wide*pixels/8)):Math.max(1,Math.floor(this.wide*pixels/2));
        const width=viewport?.z||this.size.x/this.count,height=viewport?.w||this.size.y;
        this.scale=smaller?(mode===2?.27:mode===1?.32:.38):.5;
        let w=dimension(width),h=dimension(height);
        const bounds=()=>water?.pieces.map((p,i)=>reflectedWindow(p,water!.rise,this.vp[i],this.eyes[i],w,h));
        let windows=bounds();
        if(mode){
          const cover=mirrorScissor(reflected,w*this.count,h,bank.y-.091,windows);
          const scale=this.density.choose(bank,mode,cover?cover.z*cover.w/(w*this.count*h):1,
            (b.state?.paint?.finishes?.water?.rough??46)/100);
          if(scale!==this.scale){
            this.scale=scale;w=dimension(width);h=dimension(height);
            windows=bounds(); // Recalculate the texel guard for the smaller map.
          }
        }
        // No reliable revision covers moving casters, foliage and lighting
        // together. Keep their response live even with stationary eyes.
        let reuse=xr&&!mode&&!this.measure&&!this.previousReuse&&bank===this.cached&&
          this.target.width===w*this.count&&this.target.viewport.w===h&&u.bankStereo.value===(this.count>1);
        for(let i=0;reuse&&i<this.count;i++){
          const prior=u.bankPlaneVP.value[i].elements;
          for(let j=0;j<16;j++)if(Math.abs(this.vp[i].elements[j]-prior[j])>.00025){reuse=false;break;}
        }
        // A door can open while both cameras stand still.
        if(reuse && this.windows && (!windows || windows.some((box,i)=>!box.isEmpty() &&
          (!this.windows![i] || this.windows![i].isEmpty() || !this.windows![i].containsBox(box)))))reuse=false;
        this.previousReuse=this.reused=reuse;
        if(reuse){
          // Keep the exact projection and both eye positions from the photo.
          u.bankPlaneArea.value.set(area.x,level,area.z,area.radius);
          this.skips++;
          return;
        }
        this.observe?.(true);drawing=true;
        const cull=this.measure!=="reference";
        const rows=this.rows&&xr&&!this.measure&&(mode||questBudget)?this.rows:undefined;
        const clip=rows?mirrorScissor(reflected,w*this.count,h,bank.y-.091,windows):undefined;
        const atlas=rows?.fit(h,clip);
        if(this.target.width!==w*this.count||this.target.height!==(atlas?.height??h))this.resizes++;
        this.target.setSize(w*this.count,atlas?.height??h);
        if(visibleAtlas){
          const start=atlas?.start??0;
          this.target.viewport.set(0,start?-start:0,w*this.count,h);
          u.bankPlaneCrop.value.set(this.wide,start,h);
          if(clip)clip.y-=start;
        }
        u.bankPlaneWide.value=this.wide;
        for(let i=0;i<this.count;i++){
          u.bankPlaneVP.value[i].copy(this.vp[i]);
          u.bankPlaneEyes.value[i].setFromMatrixPosition(eyes[i].matrixWorld);
        }
        const omit=cull?this.inside?.()?.mirrorObjects?.(reflected,b,level,recipe):undefined;
        const keep=cull&&this.flooded&&area.id===-2?
          (views:T.Frustum[])=>this.inside?.()?.floodedLand?.(reflected,b,level,views):undefined;
        ({calls:this.calls,triangles:this.triangles}=camera.plane(r,this.target,reflected,bank,b,model,ground,cull,windows,omit,keep,clip));
        this.windows=windows;
        this.cached=bank;
        this.frames++;
        u.bankPlane.value=this.target.texture;
        u.bankPlaneArea.value.set(area.x,level,area.z,area.radius);
        u.bankStereo.value=this.count>1;
        if(this.errors&&start>this.again+60000)this.errors=0;
      }catch(error){
        this.errors++;this.again=performance.now()+4000;
        // It comes back as it does for somebody who walks up to the water.
        this.clear();this.cached=undefined;this.fade=0;
        console.warn(this.broken?"Water mirror camera unavailable":"Water mirror camera failed, trying again",error);
      }finally{
        this.ms=performance.now()-start;
        if(drawing)this.observe?.(false);
      }
    };
  }
}
