import { defaultEntrance } from "./entities.js";
import type { LayerTools } from "./layers-seeds.js";
import { riverNetwork } from "./landscape-rivers.js";
import { newLandscape, type LandscapeSettings } from "./new-landscape.js";
import { prepareCover } from "./region-cover.js";
import { blendReach } from "./voxel/basins.js";
import { normalize, type Recipe } from "./voxel/recipe.js";
import { studio, type Mark } from "./voxel/studio.js";

// The entrance has already been chosen on the first map. Leave its
// eight standing places and their footings untouched by the new bank.
function clearOfEntrance(mark:Mark, x:number, z:number, base:number) {
  const reach=mark.radius+blendReach(mark,base)+3300;
  return mark.points.every(([u,v],i)=>{
    const [a,b]=mark.points[Math.max(0,i-1)]!;
    const dx=u-a,dz=v-b;
    const t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1)));
    return Math.hypot(x-a-t*dx,z-b-t*dz)>reach;
  });
}

// New world worker only. Keep Preview and Create on the same answer.
// A separate press places editable water and individual plants just once.
export function startLayers(tools: LayerTools, ...settings: LandscapeSettings) {
  const [seed, side, kind, relief, roughness, options] = settings;
  const base = newLandscape(seed, side, kind, relief, roughness,
    options && {...options,rivers:false,vegetation:false});
  let placed: Recipe | undefined;
  return {
    base,
    label: options?.rivers ? options.vegetation ? "Place rivers and woods" : "Place rivers"
      : options?.vegetation ? "Place woods" : undefined,
    place() {
      if (placed) return placed;
      if (!options?.rivers && !options?.vegetation) return base;
      const s = {...(base.studio ?? studio())};
      const entrance = s.entities?.[0] ?? defaultEntrance;
      if (options.rivers) {
        const marks = riverNetwork(base)
          .filter(m=>clearOfEntrance(m,entrance.x,entrance.z,base.terrain.baseMm)).map(tools.beginMark);
        if (marks.length) s.marks = marks;
      }
      if (options.vegetation) {
        // Use the same brush as a hand-sown wood. Store the accepted rows,
        // never the temporary brush or the rejected candidates.
        const half = base.boundsMm[3], radius = Math.min(14000, Math.round(half/4));
        const [count,budget] = side === 64 ? [4,140] : side === 320 ? [18,1100] : [36,2200];
        const woods: Mark[] = [];
        for (let i=0; i<count; i++) {
          const pick = () => Math.round((tools.draw()/0xffffffff*2-1)*(half-radius));
          const x = pick(), z = pick();
          woods.push({kind:"forest", radius, points:[[x,z,0]], scale:100,
            sow:{v:1,seed:tools.draw(),plants:[["oak",52],["pine",30],["fern",18],["grass",22]]}});
        }
        const proposal = {...base,studio:{...s,marks:[...(s.marks??[]),...woods]}};
        const candidates = prepareCover(proposal).plants.filter(p =>
          Math.hypot(p.x-entrance.x,p.z-entrance.z)>3300);
        // Keep the same placement budgets as the New world panel. Thin
        // across the whole proposal instead of dropping the last woods.
        const plants = candidates.length<=budget ? candidates : Array.from({length:budget},
          (_,i)=>candidates[Math.floor(i*candidates.length/budget)]!);
        if (plants.length) s.plants = plants;
      }
      placed = normalize({...base,studio:s});
      return placed;
    },
  };
}
