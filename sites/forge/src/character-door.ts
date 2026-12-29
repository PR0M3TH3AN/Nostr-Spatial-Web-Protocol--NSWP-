import { chrWrites } from "./character-level-data.js";
import type { ChrLevel } from "./character-level.js";
import type { Forge } from "./forge.js";

/**
 * Characters come as a file of their own, only where somebody can place them or where the level has some. No world waits for it:
 * where it doesn't come, the world opens without them, and it is asked for again. `tool`: this build places them.
 */
export function chrDoor(f:Pick<Forge,"cast"|"recipe">,make:()=>Promise<ChrLevel>,tool=chrWrites,patience=4000) {
  let coming:Promise<void>|undefined,pause=0;
  const load=()=>coming??=make().then(cast=>{f.cast=cast;},()=>{pause=10;}).finally(()=>{coming=undefined;});
  return {
    /** The tool's rows are made at the start. They wait this long for it. */
    ready:async()=>{if(tool)await Promise.race([load(),new Promise<void>(done=>setTimeout(done,patience))]);},
    update(dt:number){
      if(f.cast)return f.cast.update(dt);
      pause-=dt;
      if(pause<=0&&!coming&&f.recipe().studio?.cast?.length)void load();
    },
  };
}
