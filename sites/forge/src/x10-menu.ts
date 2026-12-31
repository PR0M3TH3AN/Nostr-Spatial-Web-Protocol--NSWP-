// The visitor gets one reproducible run. The separate diagnostic entry
// point keeps the isolated rendering probes available for regression tests.
import type {UiAction} from "nswp-sdk/ui";
import type {WorldKit} from "../../shared/world.js";
import {shareSwitch} from "./share-tests.js";
import {tourSection, type X10Tour} from "./x10-speed-tour.js";

export const graphics="x10-graphics";

export function x10Tabs(c:WorldKit["controls"]){
  c.addSection({id:tourSection,label:"Tests",icon:"vr"});
  c.addSection({id:graphics,label:"Graphics",icon:"look"});
  c.add(
    {id:"fg-open-tests",section:"travel",label:"Tests · 72 FPS benchmark",tone:"primary",icon:"vr",act:()=>c.signal("show:"+tourSection)},
    {id:"fg-open-graphics",section:"travel",label:"Graphics",icon:"look",act:()=>c.signal("show:"+graphics)},
  );
}

export function x10Tests(kit:WorldKit,tour:X10Tour,profile:()=>string,disclosure:()=>string,busy:()=>boolean):UiAction[]{
  const section=tourSection;
  const rows=tour.rows();
  const start=rows.find(a=>a.id==="fg-x10-speed")!;
  const status=rows.find(a=>a.id==="fg-x10-goes")!;
  const line=(id:string,label:UiAction["label"],hidden?:()=>boolean):UiAction=>({
    id:"fg-x10-"+id,section,kind:"line",label,hidden,act(){}
  });
  return [
    {...start,section,icon:"play",tone:()=>tour.running?"warn":"primary"},
    line("profile",profile),
    line("how","Stand still and face forward. The test moves you through nine stops. The view briefly goes dark and some effects switch off and on.",busy),
    line("setup","The test sets graphics for each stop and restores your choices afterward.",busy),
    {...status,section},
    shareSwitch(kit,"fg-costs-share",section,busy),
    ...rows.filter(a=>a.section===section),
    line("disclosure",disclosure,busy),
  ];
}
