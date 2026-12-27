import { coatControls } from "./surface-controls.js";
import * as T from "three";
import { ends, type Side } from "./voxel/skins.js";
import { hosts, type Host } from "./voxel/openings.js";
import type { Block } from "./voxel/studio.js";
import { SurfacePreparation } from "./surface-prepare.js";
import { dressShader, type Response } from "./surface-response.js";

export const presets = {
  brush:{metal:92,rough:38,bump:45,brush:75,angle:0,coat:0},
  leather:{metal:0,rough:48,bump:56,brush:0,angle:0,coat:0},
  linen:{metal:0,rough:81,bump:39,brush:0,angle:0,coat:0},
  lacquer:{metal:0,rough:56,bump:42,brush:0,angle:0,coat:83},
};
type Choice = {
  room:Block; wall:Host; side:Side; kind:Response; values:typeof presets.brush;
};

// One temporary face for the four-light trial. Preview and undo never touch
// the immutable studio or the builder's history. Drop them on world change.
export class SurfaceCoats {
  readonly controls=coatControls;
  readonly prepare=new SurfacePreparation();
  private current?:Choice;
  private pending?:Choice;
  private kept?:Choice;
  private previous?:Choice;
  private trying=false;
  private users=new Map<T.Material,boolean>();
  private readonly uniforms={
    dressLine:{value:new T.Vector4()},dressSize:{value:new T.Vector4()},
    dressValues:{value:new T.Vector4()},dressAngle:{value:new T.Vector2()},
    dressBudget:{value:new T.Vector2(0,1)},
  };
  get preview(){return this.current;}
  get preparing(){return !!this.pending;}
  get editing(){return this.trying;}
  get accepted(){return !!this.kept;}

  register(m:T.Material,traced:boolean){this.users.set(m,traced);}
  budget(xr:boolean,pressure:number){this.uniforms.dressBudget.value.set(+xr,1-pressure);}
  private mode(m:T.Material){
    const face=this.prepare.warming(m) ? this.pending : this.current;
    return this.users.get(this.prepare.source(m))===!!face?.room.sketch ? face?.kind : undefined;
  }
  key(m:T.Material){
    const mode=this.mode(m);
    return mode ? "-"+mode : "";
  }
  bind(m:T.Material,shader:T.WebGLProgramParametersWithUniforms){
    Object.assign(shader.uniforms,this.uniforms);
    const mode=this.mode(m);
    if(mode)dressShader(shader,mode);
  }
  private show(choice?:Choice){
    for(const [m,traced] of this.users){
      const old=traced===!!this.current?.room.sketch ? this.current?.kind : undefined;
      const next=traced===!!choice?.room.sketch ? choice?.kind : undefined;
      if(old!==next)m.needsUpdate=true;
    }
    this.current=choice;
    if(choice){
      const {room,wall,side,kind,values:v}=choice;
      const [[x,z],[endX,endZ]]=ends(room,wall,side);
      const span=Math.hypot(endX-x,endZ-z);
      this.uniforms.dressLine.value.set(x/1000,z/1000,(endX-x)/span,(endZ-z)/span);
      this.uniforms.dressSize.value.set(span/1000,room.y/1000,room.h/1000,0);
      this.uniforms.dressValues.value.set(v.metal/100,v.rough/100,v.bump/100,(kind==="brush"?v.brush:v.coat)/100);
      const radians=v.angle*Math.PI/180;
      this.uniforms.dressAngle.value.set(Math.cos(radians),Math.sin(radians));
    }
  }
  async tryOn(room:Block,wall:Host,side:Side,kind:Response){
    if(room.type!=="room" || !hosts(room).includes(wall) || room.gone?.includes(wall)
      || (side!=="in" && side!=="out"))throw Error("Point at one side of a wall.");
    if(!Object.hasOwn(presets,kind))throw Error("Choose a finish.");
    const choice={room,wall,side,kind,values:{...presets[kind]}};
    this.pending=choice;
    const publish=()=>{
      this.pending=undefined;
      this.trying=true;
      this.show(choice);
    };
    if(!this.prepare.available || (kind===this.current?.kind && !!room.sketch===!!this.current.room.sketch))return publish();
    try {
      await this.prepare.stage(null,()=>this.pending===choice,publish,m=>this.users.get(m)===!!room.sketch);
    } finally {
      if(this.pending===choice)this.pending=undefined;
    }
  }
  adjust(key:keyof Choice["values"],value:number){
    if(!this.current || !this.trying || this.pending)throw Error("Try a finish first.");
    if(!Object.hasOwn(presets.brush,key)||!Number.isInteger(value)||value<0||value>(key==="angle"?179:100))
      throw Error("Choose a value on the slider.");
    this.current.values[key]=value;
    this.show(this.current);
  }
  back(){this.pending=undefined;this.trying=false;this.show(this.kept);}
  keep(){
    if(!this.trying || this.pending)return;
    this.previous=this.kept;
    this.kept=this.current;
    this.trying=false;
  }
  undo(){
    if(this.trying || this.pending)return this.back();
    this.kept=this.previous;
    this.previous=undefined;
    this.show(this.kept);
  }
  clear(){
    this.kept=this.previous=undefined;
    this.back();
  }
}
