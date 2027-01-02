import { afterEach, expect, it, vi } from "vitest";
import type { Forge } from "../src/forge.js";
import { Contacts } from "../src/contact.js";
import { effectGraphics } from "../src/graphics-effects.js";
import { roomGraphics } from "../src/x10-graphics.js";
import { closeCheaper, type CloseStop } from "../src/close-room-stop.js";
import type { AtmosphereStop } from "../src/room-atmosphere-stop.js";
import { eveningCheaper } from "../src/room-atmosphere.js";
import { RoomOpening } from "../src/room-opening.js";
import { waterGlassOn } from "../src/water-glass-options.js";

afterEach(()=>vi.unstubAllGlobals());

it("borrows the engine effects for tests, then restores the visitor's choices without writing preferences",()=>{
  const setItem=vi.fn();
  vi.stubGlobal("localStorage",{setItem});
  const fx={display:{fire:true,haze:true,flash:true,flashLight:true,openings:true,particles:true},list:[]};
  const b={water:{ripples:{show:true}},coatings:{shade:{contacts:new Contacts()}}};
  let busy=false;
  const {rows,switches}=effectGraphics({fx,blockout:b} as unknown as Forge,"graphics",()=>busy);
  const toggles=rows.filter(row=>row.on&&!row.hidden!());
  expect(toggles.length).toBe(switches.length);
  expect(waterGlassOn("reflection")).toBe(true);
  const values=()=>toggles.map(r=>r.on!());
  const initial=values();
  for(const row of toggles)row.act();
  const choices=values();
  expect(choices).toEqual(initial.map(v=>!v));
  setItem.mockClear();
  busy=true;
  const run=new RoomOpening(()=>switches);
  run.lend(true);
  expect(values()).toEqual(initial);
  for(const row of toggles){expect(row.hidden!()).toBe(true);row.act();}
  expect(run.holds()).toBe(true);
  run.lend(false);
  expect(values()).toEqual(choices);
  expect(setItem).not.toHaveBeenCalled();
  busy=false;
  for(const row of toggles)row.act();
});

it("gives the guard room a wet floor by default and independent off settings for its lights, walls and dust",()=>{
  const close={on:true,setup:{...closeCheaper}} as CloseStop;
  const mood={on:true,setup:{...eveningCheaper}} as AtmosphereStop;
  const rows=roomGraphics(close,mood,"graphics",()=>false);
  expect(rows.every(r=>r.section==="graphics")).toBe(true);
  const press=(name:string)=>rows.find(r=>r.id==="fg-x10-"+name)!.act();
  expect(close.setup.mirror).toBe("full");
  press("wet");expect(close.setup.mirror).toBe("light");
  press("wet");expect(close.setup.mirror).toBe("off");
  press("wall-depth");press("wall-grain");press("wall-relief");
  press("dust");press("spot");press("window");press("tube");
  expect(mood.setup).toMatchObject({dust:"off",spot:"off",window:"off",tube:"off"});
  expect(close.setup).toMatchObject({depth:false,relief:false,grain:false});
  press("wet");expect(close.setup.mirror).toBe("full");
});
