import { Vector3 } from "three";
import { buildEnabled, buildMode } from "./build-mode.js";
import type { Forge } from "./forge.js";

/** What is chosen or in hand. Changing the view puts it down: call the result to pick it up again. */
export function inHand(f:Forge){
  const b=f.blockout,{pick,wallTarget,materialTarget,chosenFace,fitOpening,state}=b;
  const pen=b.penFace.bookmark(),placing=f.placing,held=f.modelInHand?.keep(),copy=b.selectedCopy&&b.copy;
  return ()=>{
    if(state!==b.state)return;
    b.pick=pick;b.wallTarget=wallTarget;b.restoreFace(materialTarget,chosenFace);
    if(pick&&b.selectedBlock)pen?.(b.selectedBlock,pick.index);
    b.fitOpening=fitOpening;f.placing=placing;held?.();
    if(copy&&!pick&&b.tool==="select")b.copy=copy;
    b.highlight();
    if(buildEnabled)buildMode(f).update();else f.refreshActions();
  };
}

/** Studio works over the map. Somebody who opened it on foot is put back there by the first frame without it, whichever way they left. */
export function fromFoot(f:Forge){
  if(!f.standing||!f.editorCamera)return;
  const look=f.editorCamera.getWorldDirection(new Vector3());
  const yaw=Math.atan2(-look.x,-look.z)*180/Math.PI,session=f.gameSession,recipe=f.recipe();
  return ()=>{
    if(f.panel==="studio"||!f.ready)return;
    f.afterStudio=undefined;
    if(!f.view.active||f.playing||f.stream||f.team?.active||f.gameSession!==session)return;
    f.toggleView(false,undefined,false,inHand(f),{yaw,back:f.recipe()===recipe?"same":"near"});
  };
}
