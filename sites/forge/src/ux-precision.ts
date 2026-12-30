export const precision = { enabled:true };

// A snap grid is local to one uninterrupted speed. On a speed change the
// last shown value is the new origin, even between coarse grid points.
export class Travel {
  private last=0;
  private offset=0;
  private fine=false;
  private shown=0;
  constructor(private readonly low=-Infinity,private readonly high=Infinity){}
  step(at:number,fine:boolean,coarse:number,small=1) {
    if(fine!==this.fine){this.offset=0;this.fine=fine;}
    this.offset+=(at-this.last)*(fine ? .1 : 1);
    this.last=at;
    const grid=fine?small:coarse;
    const jump=Math.round(this.offset/grid)*grid;
    this.offset-=jump;
    this.shown=Math.max(this.low,Math.min(this.high,this.shown+jump));
    if(this.shown===this.low && this.offset<0 || this.shown===this.high && this.offset>0)this.offset=0;
    return this.shown;
  }
}

export function precisionWords(value:number,unit:string){
  if(unit.trim()==="mm" && Math.abs(value)>=1000){value/=1000;unit=" m";}
  return String(value).replace("-","−")+unit;
}

// A squeeze used with a trigger cannot start a grab when the trigger comes
// up. Losing tracking must not synthesize a release of a held squeeze.
export class GripGuard {
  private readonly used=[false,false];
  blocks(slot:number,squeezed:boolean,editing:boolean){
    return this.used[slot]=squeezed&&(editing||this.used[slot]);
  }
}

// Only actual distances, angles and scales. Color stops and plant line
// coordinates are fractions or image pixels, with their own controls.
export const worldTransform=(id:string)=>precision.enabled &&
  /^fg-(?:fx-(?:pos-[xyz]|tip[012]|wheel2-[012]|copy-(?:x|z|liftMm)|d[xyz]|width|height|depth|yaw|turn)|skin-(?:x|y|scale|turn))$/.test(id);

export function keepWorldTarget(f:import("./forge.js").Forge){
  const b=f.blockout, recipe=f.recipe(), wall=b.wallTarget, block=b.selectedBlock;
  const fx=f.fx, effect=fx.current, pose=fx.pose, panel=f.panel;
  return ()=>panel===f.panel && recipe===f.recipe() && wall===b.wallTarget &&
    block===b.selectedBlock && effect===fx.current && pose===fx.pose;
}
