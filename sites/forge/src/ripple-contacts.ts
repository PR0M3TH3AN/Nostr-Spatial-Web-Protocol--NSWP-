// Positions in recipe metres. Times are fractional 60 Hz ticks. Keep the
// last integrated sample separate from the two endpoints of a render frame.
/** Pushes the water up at a place, or down with a strength below zero. Both in metres. */
export type Stir=(x:number,z:number,radius:number,strength:number)=>void;
/** Something came into the water, left it or went a step along in it. How hard: 0 to 1. */
export type Touch="in"|"out"|"along";
type Touched=(id:unknown,x:number,z:number,y:number,how:Touch,force:number)=>void;
type Point={x:number;y:number;z:number;time:number};
// A hand held still is never quite still, and tracking adds its own noise.
const sway=.01;
// Metres from one step to the next: legs, or a hand drawn along.
const stride=(width:number)=>Math.max(.2,width*1.4);
// Match the six steps allowed after a slow frame.
export const maxTicks=6;
type Track={
  from:Point;to:Point;last:Point;
  // Where it last stirred the water, and whether it has left there since.
  mark:Point;moved:boolean;
  // Where it threw its last whole ring.
  ring:Point;
  width:number;height:number;mass:number;
  level:(x:number,z:number)=>number;
};
/** How much water something moves: a hand 1, legs and a heavy crate about 1.2. */
const heft=(mass:number)=>.8+.35*Math.min(1.6,.45+Math.sqrt(Math.max(0,mass))*.12);
export class RippleContacts {
  private tracks=new Map<unknown,Track>();
  clear(){this.tracks.clear();}
  sample(id:unknown,time:number,x:number,y:number,z:number,width:number,height:number,mass:number,level:Track["level"]){
    const track=this.tracks.get(id);
    const at={x,y,z,time};
    if(!track || time-track.to.time>maxTicks+1e-6 || Math.hypot(x-track.to.x,z-track.to.z)>1.5){
      this.tracks.set(id,{from:at,to:at,last:at,mark:at,ring:at,moved:false,width,height,mass,level});
    }else{
      if(time>track.to.time)track.from=track.to;
      Object.assign(track,{to:at,width,height,mass});
    }
  }
  tick(t:number,emit:Stir,touched?:Touched){
    for(const [id,track] of this.tracks){
      const {last,from,to,width,height,mass,level}=track;
      if(t-to.time>maxTicks+1e-6){this.tracks.delete(id);continue;}
      if(t<=last.time || t>to.time+1e-7)continue;
      const a=Math.min(1,Math.max(0,(t-from.time)/(to.time-from.time||1)));
      const x=from.x+(to.x-from.x)*a,y=from.y+(to.y-from.y)*a,z=from.z+(to.z-from.z)*a;
      const speed=Math.hypot(x-last.x,y-last.y,z-last.z)*60/(t-last.time);
      const before=last.y,down=(before-y)*60/(t-last.time);
      const {mark}=track;
      track.last={x,y,z,time:t};
      track.moved||=Math.hypot(x-mark.x,y-mark.y,z-mark.z)>=sway;
      if(speed<.055||!track.moved)continue;
      const h=level(x,z);
      if(Math.min(before,y)>h || Math.max(before,y)+height<h || !Number.isFinite(h))continue;
      // Plunges make a single pressure pulse even if the entire object
      // passed the surface in one tick. Only lateral motion trails a wake.
      const dips=before>h && y<=h;
      const lifts=!dips && ((before<=h && y>h)||(before+height<h && y+height>=h));
      const dx=to.x-from.x,dz=to.z-from.z,lateral=Math.hypot(dx,dz)*60/(to.time-from.time||1);
      const steps=lateral>=.055&&Math.hypot(x-track.ring.x,z-track.ring.z)>=stride(width);
      // What floats or is held at the surface rises and sinks in it.
      const heaves=Math.abs(down)>=.08 && Math.abs(down)<1.2 && t%6===0;
      const trails=lateral>=.055 && t%3===0;
      if(!dips && !lifts && !steps && !heaves && !trails)continue;
      if(dips||lifts||steps)track.ring=track.last;
      track.mark=track.last;
      track.moved=false;
      const much=heft(mass),radius=Math.min(.5,Math.max(.14,.05+width*.45)),narrow=Math.min(.3,Math.max(.11,.04+width*.25));
      if(dips){
        // It presses the water down. A slap does so harder and wider than a tap.
        const fall=Math.max(down,speed*.5);
        emit(x,z,Math.min(.5,radius*(1+.2*Math.min(3,fall))),-Math.min(.11,much*(.035+.05*fall)));
        touched?.(id,x,z,h,"in",Math.min(1,fall/3));
      }else if(lifts){
        // It draws the water up with it.
        const rise=Math.min(2,Math.abs(down));
        emit(x,z,radius,Math.min(.06,much*(.02+.025*rise)));
        touched?.(id,x,z,h,"out",rise/3);
      }else{
        if(heaves)emit(x,z,radius,-.02*much*down);
        if(steps){
          // Each step throws a ring of its own, narrow, with a hollow behind it: many fine crests
          // in the trail instead of one broad band. The wake between them stays low.
          const push=.033*Math.min(1.3,Math.sqrt(lateral)),back=1.3*narrow/(Math.hypot(dx,dz)||1);
          emit(x,z,narrow,push);
          emit(x-dx*back,z-dz*back,narrow,-.8*push);
          touched?.(id,x,z,h,"along",Math.min(1,lateral/4));
        }else if(trails){
          // Heaped up ahead and hollow behind. From a metre a second on, as fast
          // as the rings themselves, the heaps add up to a bow wave with two arms.
          const wake=.35*Math.min(.02,much*(.004+.006*lateral)),ahead=narrow/Math.hypot(dx,dz);
          emit(x+dx*ahead,z+dz*ahead,narrow*.9,wake);
          emit(x-dx*ahead,z-dz*ahead,narrow*.9,-.8*wake);
        }
      }
    }
  }
}
