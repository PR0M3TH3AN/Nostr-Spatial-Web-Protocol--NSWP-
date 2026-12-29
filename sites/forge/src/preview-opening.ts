import {Mesh,PlaneGeometry,ShaderMaterial,type Scene} from "three";
import type {Forge} from "./forge.js";

// Cover the change of world in both eyes. The normal main pass keeps running
// underneath so that light collection, capture and shader preparation can finish.
export class OpeningFade {
  private start=0;
  private state:"cover"|"hold"|"waiting"|"reveal"|"legacy"|"join"|"clear"="hold";
  opacity=1;
  get settled(){return this.state==="clear";}
  get covered(){return this.state==="hold";}
  get open(){return this.state==="clear"||this.state==="legacy"&&this.opacity===0;}
  cover(now:number){
    if(this.covered)return;
    this.start=now-this.opacity*140;
    this.state="cover";
  }
  arrived(now:number){this.opacity=1;this.state="waiting";this.start=now;}
  clear(){this.opacity=0;this.state="clear";}
  // True means draw the original lighting. A late solve is handed over
  // behind a 250 ms fade each way, never mid-frame or on one eye alone.
  step(now:number,ready:boolean){
    const ms=now-this.start;
    switch(this.state){
      case "cover":
        this.opacity=Math.min(1,ms/140);
        if(this.opacity===1)this.state="hold";
        break;
      case "waiting":
        if(ready||ms>=2000){
          this.start=now;
          this.state=ready?"reveal":"legacy";
          return !ready;
        }
        break;
      case "legacy":
        this.opacity=Math.max(0,1-ms/500);
        if(ready&&this.opacity===0){this.start=now;this.state="join";}
        return true;
      case "join":
        this.opacity=Math.max(0,1-Math.abs(ms-250)/250);
        if(ms>=500)this.clear();
        return ms<250;
      case "reveal":
        this.opacity=Math.max(0,1-ms/500);
        if(this.opacity===0)this.clear();
    }
    return false;
  }
}

export type OmitLight="Daylight in rooms"|"Reflections"|"Lamp shadows"|"All off";

// Switch only the receiver for the duration of a main draw. Keep the
// completed maps resident across comparisons and out of the timed work.
export class PreviewPass {
  readonly fade=new OpeningFade();
  omit?:OmitLight;
  private readonly alpha={value:1};
  private readonly veil=new Mesh(new PlaneGeometry(2,2),new ShaderMaterial({
    uniforms:{opacity:this.alpha},depthWrite:false,depthTest:false,transparent:true,
    vertexShader:"varying float h; void main(){h=uv.y;gl_Position=vec4(position.xy,0.,1.);}",
    fragmentShader:"varying float h; uniform float opacity; void main(){gl_FragColor=vec4(mix(vec3(.17,.19,.20),vec3(.37,.40,.41),h),opacity);}"
  }));
  private changed=false;
  private day=false;
  private bounce=false;
  private light=false;
  private cube=false;
  private manual=false;
  private readonly lamps:number[]=[];
  constructor(scene:Scene){
    this.veil.frustumCulled=false;
    this.veil.renderOrder=100000;
    scene.add(this.veil);
  }
  before(f:Forge){
    const legacy=!this.fade.settled && this.fade.step(performance.now(),f.roomLight());
    this.alpha.value=this.fade.opacity;
    this.veil.visible=this.alpha.value>0;
    if(!legacy&&!this.omit)return;
    const u=f.blockout.coatings.shade.rooms.uniforms,r=f.fx.probe.uniforms;
    this.changed=true;
    this.day=u.fgRoomDay.value;
    this.bounce=u.fgRoomIndirect.value;
    this.light=u.fgRoomOn.value;
    this.cube=r.roomAuto.value;
    this.manual=r.roomReady.value;
    const all=legacy||this.omit==="All off";
    if(all)u.fgRoomOn.value=false;
    if(all||this.omit==="Daylight in rooms")u.fgRoomDay.value=u.fgRoomIndirect.value=false;
    if(all||this.omit==="Reflections")r.roomAuto.value=r.roomReady.value=false;
    if(this.omit==="Lamp shadows"){
      for(const lamp of u.fgRoomBulbs.value){this.lamps.push(lamp.w);lamp.w=0;}
    }
  }
  after(f:Forge){
    if(!this.changed)return;
    const u=f.blockout.coatings.shade.rooms.uniforms,r=f.fx.probe.uniforms;
    u.fgRoomDay.value=this.day;
    u.fgRoomIndirect.value=this.bounce;
    u.fgRoomOn.value=this.light;
    r.roomAuto.value=this.cube;
    r.roomReady.value=this.manual;
    for(let i=0;i<this.lamps.length;i++)u.fgRoomBulbs.value[i].w=this.lamps[i];
    this.lamps.length=0;
    this.changed=false;
  }
}
