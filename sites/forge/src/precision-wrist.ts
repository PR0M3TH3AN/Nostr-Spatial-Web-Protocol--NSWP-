import { numberGesture, scrubNumber, type StudioSlider } from "./studio-controls.js";
import { precision } from "./ux-precision.js";

type Phase = "drag" | "release" | "cancel";

// The ray owns the number until release. Moving one physical millimeter
// advances one step regardless of panel size, range or tabletop scale.
// Returning true requests the existing exact field for a tap.
export function wristNumber(slider:StudioSlider|undefined, fine:()=>boolean, current:()=>boolean, commit:(raw:string)=>void) {
  const spec=slider?.studio;
  if(!precision.enabled || !slider || !spec || spec.choices)return;
  const gesture=numberGesture(slider,commit);
  const at=scrubNumber(0,gesture.value,gesture.min,gesture.max);
  const target=spec.target?.();
  let closed=false;
  return (meters:number,phase:Phase)=>{
    if(closed)return false;
    const mm=meters*1000;
    const cancel=phase==="cancel" || !Number.isFinite(mm) || spec.target?.()!==target ||
      (phase==="release" && !current());
    // Tolerate a little normal hand tremor on the way to the number pad.
    if(!cancel && (gesture.active || Math.abs(mm)>=2)){
      gesture.move(at(mm,fine()));
      if(spec.pending!==gesture.value){
        spec.pending=gesture.value;
        spec.preview?.(gesture.value);
      }
    }
    if(!cancel && phase==="drag")return false;
    closed=true;
    const tap=!cancel && !gesture.active;
    delete spec.pending;
    if(gesture.active)spec.preview?.(null);
    gesture.finish(cancel);
    return tap;
  };
}
