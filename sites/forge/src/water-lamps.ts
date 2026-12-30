import * as T from "three";
import type {Blockout} from "./blockout.js";

const far=1e9;
// The two lamps that matter most to the water around the viewer. The
// water is no material of three.js, so none of its lights reach it.
export class WaterLamps {
  readonly uniforms={
    // For each: where it hangs and how strong it is, then its color and reach.
    waterLamps:{value:new T.Matrix4().set(...Array(16).fill(0) as Parameters<T.Matrix4["set"]>)},
    // Flood level for the whole map, ceiling and wall thickness for this eye.
    waterRoof:{value:new T.Vector3(far,-far,0)},
    // From where to where the room around the viewer goes. Outdoors it has no end.
    waterRoom:{value:new T.Vector4(-far,-far,far,far)},
  };
  private owner=[-1,-1];
  private gain=[0,0];
  private color=new T.Color();
  private revision=-1;
  private at=new T.Vector3(Infinity,0,0);
  private rooms:T.Box3[]=[];
  private roofs=new Map<T.Box3,number>();
  private marked?:number;
  private level?:number;
  private covered=false;
  // One bit for each quarter of a shore texel along each axis. Only the
  // flood and the building plan matter. Moving the eyes changes no bytes.
  private cover(b:Blockout,level:number){
    const {coast}=b.water,{side,data,step}=coast;
    if(coast.stillShore===undefined)return false;
    if(this.marked===coast.stillShore&&this.level===level)return this.covered;
    this.marked=coast.stillShore;this.level=level;this.covered=false;
    const end=side*4,cell=(n:number)=>Math.max(0,Math.min(end,Math.round(n*4000/step)+end/2));
    const point=new T.Vector3();
    for(const [{min,max},index] of this.roofs){
      if(level<min.y*1000||level>=max.y*1000)continue;
      const room=b.state.blocks[index]!,{inverse}=b.roomGeometry.plans[index]!;
      if(!this.covered){
        for(let i=2;i<data.length;i+=4)data[i]=data[i+1]=0;
        this.covered=true;
      }
      // The drawing bounds also include stairs and trim. Use the actual
      // footprint, testing turned rooms in their own coordinates.
      const x0=cell(room.frame?min.x:room.x/1000),z0=cell(room.frame?min.z:room.z/1000);
      const x1=cell(room.frame?max.x:(room.x+room.w)/1000),z1=cell(room.frame?max.z:(room.z+room.d)/1000);
      for(let z=z0;z<z1;z++)for(let x=x0;x<x1;x++){
        if(room.frame){
          point.set((x+.5-end/2)*step/4000,0,(z+.5-end/2)*step/4000).applyMatrix4(inverse);
          const u=point.x*1000-room.x,v=point.z*1000-room.z;
          if(u<0||u>=room.w||v<0||v>=room.d)continue;
        }
        const i=4*((x>>2)+side*(z>>2))+2+((z>>1)&1);
        data[i]|=1<<((x&3)+4*(z&1));
      }
    }
    if(this.covered)coast.roofsChanged();
    return this.covered;
  }
  private around:T.Box3[]=[];
  /** The same walls around a lamp as around the viewer: else it would shine through one. */
  private together(p:T.Vector3){
    for(const room of this.rooms)if(room.containsPoint(p)!==this.around.includes(room))return false;
    return true;
  }
  private look(b:Blockout,eye:T.Vector3){
    if(this.revision===b.structureRevision&&this.at.distanceToSquared(eye)<.01)return;
    if(this.revision!==b.structureRevision){
      this.revision=b.structureRevision;
      this.marked=undefined;
      this.roofs.clear();
      b.roomGeometry.plans.forEach((p,i)=>{
        const block=b.state.blocks[i];
        if(block?.roof&&!p.bounds.isEmpty())this.roofs.set(p.bounds,i);
      });
      this.rooms=b.roomGeometry.plans.filter((p,i)=>b.state.blocks[i]?.type==="room"&&!p.bounds.isEmpty()).map(p=>p.bounds);
    }
    this.at.copy(eye);
    this.around=this.rooms.filter(r=>r.containsPoint(eye));
    const room=this.uniforms.waterRoom.value.set(-far,-far,far,far);
    for(const {min,max} of this.around)room.set(Math.max(room.x,min.x),Math.max(room.y,min.z),Math.min(room.z,max.x),Math.min(room.w,max.z));
  }
  frame(b:Blockout,eye:T.Vector3,dt:number){
    const m=this.uniforms.waterLamps.value.elements,{owner,gain}=this,lamps=b.roomFixtures,points=b.roomPoints;
    const roof=this.uniforms.waterRoof.value.set(far,-far,0);
    if(b.water.visible){
      this.look(b,eye);
      const level=b.state.sea;
      if(level!==undefined&&b.water.rollingLevel===undefined&&this.cover(b,level)){
        roof.x=level/1000;
        for(const box of this.around){
          const index=this.roofs.get(box);
          if(index!==undefined&&level>=box.min.y*1000&&level<box.max.y*1000)
            roof.set(level/1000,box.max.y,b.state.blocks[index]!.thickness/1000);
        }
      }
    }
    if(!b.water.visible||!lamps.length){m.fill(0);owner.fill(-1);gain.fill(0);return;}
    const best=[-1,-1],score=[0,0];
    for(let i=0;i<lamps.length;i++){
      const l=lamps[i]!,p=points[i];
      if(!p?.visible||!l.power)continue;
      const d=p.position.distanceTo(eye),reach=l.range/1000;
      if(d>reach+6||!this.together(p.position))continue;
      // One that is lit already stays, unless another is clearly nearer.
      const s=l.power/(1+d*d)*(owner.includes(i)?1.3:1);
      if(s>score[0]!){score[1]=score[0]!;best[1]=best[0]!;score[0]=s;best[0]=i;}
      else if(s>score[1]!){score[1]=s;best[1]=i;}
    }
    for(let k=0;k<2;k++){
      let i=owner[k]!;
      const stays=i>=0&&best.includes(i);
      gain[k]=T.MathUtils.clamp(gain[k]!+(stays?dt:-dt)*4,0,1);
      if(!stays&&!gain[k]){
        i=owner[k]=best.find(n=>n>=0&&!owner.includes(n))??-1;
      }
      const l=lamps[i],p=points[i],o=8*k;
      if(!l||!p?.visible){owner[k]=-1;gain[k]=0;m.fill(0,o,o+8);continue;}
      this.color.setHex(l.color);
      p.position.toArray(m,o);
      m[o+3]=l.power*gain[k]!/Math.PI;
      this.color.toArray(m,o+4);
      m[o+7]=l.range/1000;
    }
  }
}

/**
 * What lamps do to water: the light that falls on it, their glint on every slope, and from where most of it comes.
 * `ringShade` is how much lighter or darker a ring makes the water, between -1 and 1. Along the water its slopes show it,
 * and looking down its crests and hollows, in any light.
 */
export const waterLampsGLSL=`
uniform mat4 waterLamps;
uniform vec4 waterRoom;
bool lampRoom(vec2 at){return all(greaterThan(at,waterRoom.xy))&&all(lessThan(at,waterRoom.zw));}
float lampFalls(float d2,float reach){
  float near=clamp(1.-d2*d2/pow(max(.1,reach),4.),0.,1.);
  return near*near/max(.04,d2);
}
void lampsOnWater(vec3 at,vec3 r,float gloss,out vec3 lit,out vec3 glint,out vec2 toward){
  lit=vec3(0.);glint=vec3(0.);toward=vec2(0.);
  if(waterLamps[0].w+waterLamps[2].w<=0.||!lampRoom(at.xz))return;
  for(int i=0;i<4;i+=2){
    vec3 to=waterLamps[i].xyz-at;
    float d2=dot(to,to),power=waterLamps[i].w*lampFalls(d2,waterLamps[i+1].w);
    if(power<=0.||to.y<=0.)continue;
    to*=inversesqrt(d2);
    vec3 e=waterLamps[i+1].rgb*power;
    lit+=e*to.y;
    toward+=to.xz*min(1.,power*6.);
    // Never white by being strong: it keeps the lamp's color.
    e*=8.;
    glint+=e*(min(1.,1.1/max(.001,max(e.r,max(e.g,e.b))))*pow(max(0.,dot(r,to)),gloss));
  }
}
float ringShade(vec4 rings,vec3 v,vec2 toward,float pixels){
  float down=smoothstep(.55,.95,v.y);
  float lit=dot(rings.xy,toward*.5-v.xz*(1.-.5*down)/max(.2,length(v.xz)))-.15*length(rings.xy)+rings.w*.035*down;
  lit*=1.-smoothstep(.04,.16,pixels);
  // Graded from crest to hollow, so that it looks round and not painted on.
  return .5*lit*inversesqrt(lit*lit+.0025);
}
// How much of what lies above shows in the bright side: a third at most, or it turns to milk.
float ringShine(float lit){return min(.35,.7*max(0.,lit));}
// Both sides are the water's own color, darker and brighter. The bright one has a little of what it mirrors there: with more
// of a blue sky it looked painted.
vec3 ringLight(vec3 color,vec3 above,float lit){
  color*=1.+lit*(lit>0.?.9:1.3);
  return mix(color,max(above,color),.5*ringShine(lit));
}
`;
