import type { UiAction } from "nswp-sdk/ui";
import type { Forge } from "./forge.js";
import type { Switch } from "./room-opening.js";
import { particleLightingEnabled, setParticleLighting } from "./particle-light.js";
import { softParticlesEnabled, setSoftParticles } from "./particle-contacts.js";
import { setWaterGlass, waterGlassOn } from "./water-glass-options.js";
import { plateOptions } from "./plate-options.js";
import { transmissionVisible } from "./studio-transmission.js";

// The controls and the benchmark use the same bindings. A timed visit
// changes the renderer only, never the preferences stored on the device.
export function effectGraphics(forge:Forge, section:string, busy:()=>boolean, litSmoke=false) {
  const rows:UiAction[]=[], switches:Switch[]=[];
  const {fx,blockout:b}=forge;
  const group=(id:string,label:string)=>rows.push({id:"fg-graphics-"+id,section,label,kind:"line",hidden:busy,act(){}});
  const toggle=(id:string,label:string,now:()=>boolean,set:(value:boolean,save:boolean)=>void,opens=true)=>{
    rows.push({id:"fg-graphics-"+id,section,label,hidden:busy,on:now,careful:false,act(){if(!busy())set(!now(),true);}});
    switches.push({now,opens,set:v=>set(v===true,false)});
  };
  group("light","Lighting and materials");
  toggle("spill","Light through openings",()=>fx.display.openings,v=>fx.display.openings=v);
  toggle("fire","Firelight",()=>fx.display.fire,v=>fx.display.fire=v);
  toggle("thin","Light through wax, skin and leaves",()=>transmissionVisible.value,v=>transmissionVisible.value=v);
  const contacts=b.coatings.shade.contacts;
  toggle("contacts","Contact shadows",()=>contacts.shown,v=>contacts.shown=v);
  group("water","Glass and water");
  for(const [key,label] of [
    ["reflection","Glass reflections"],["wet","Rain beads on glass"],["thick","Thick glass edges"],
    ["fracture","Cracks on glass"],["caustics","Enhanced underwater light patterns"],
  ] as const)toggle(key,label,()=>waterGlassOn(key),(on,save)=>setWaterGlass(key,on,save),key==="reflection");
  const ripples=b.water.ripples;
  if(ripples)toggle("ripples","Water ripples",()=>ripples.show,on=>ripples.show=on);
  // Fracture changes hit testing. Offer it only for levels with panes and
  // never repair an existing hole just because a timed visit started.
  rows.push({id:"fg-graphics-breakable",section,label:() => plateOptions.enabled ? "Breakable glass · Turn off and repair" : "Breakable glass · Local test",
    hidden:()=>busy() || !fx.list.some(s=>s.kind==="Glass"),on:()=>plateOptions.enabled,
    act(){if(busy())return;if(plateOptions.enabled)fx.repairGlass();plateOptions.enabled=!plateOptions.enabled;}});
  group("air","Particles and air");
  toggle("particles","Particle sprites",()=>fx.display.particles,v=>fx.display.particles=v);
  toggle("soft","Soft particle intersections",softParticlesEnabled,setSoftParticles);
  toggle("smoke","Scene lighting for smoke",particleLightingEnabled,setParticleLighting,litSmoke);
  toggle("flash","Muzzle flame",()=>fx.display.flash,v=>fx.display.flash=v);
  toggle("flash-light","Muzzle light and shadows",()=>fx.display.flashLight,v=>fx.display.flashLight=v);
  toggle("haze","Heat shimmer",()=>fx.display.haze,v=>fx.display.haze=v);
  return {rows,switches};
}
