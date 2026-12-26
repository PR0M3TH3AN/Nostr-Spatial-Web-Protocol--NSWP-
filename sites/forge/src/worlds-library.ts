import { near } from "./device.js";
import { localPrefix, title, type Entry } from "./library.js";

// The label on this device is independent of the name in a revision,
// on another device, on a public door or in a delete confirmation.
export function libraryNames(owner:()=>string|null) {
  const at=(row:Entry)=>localPrefix(owner())+"label:"+row.world;
  const name=(row:Entry)=>title(near.getItem(at(row))??"")||row.name;
  return {name,rename(row:Entry,value:string){
    const label=title(value);
    if(!label || label===row.name)near.removeItem(at(row));
    else near.setItem(at(row),label);
  }};
}

export const exampleRow=(id:string)=>/^fg-(tests?$|test-|pump-house|ferry|region640|bellwater|split-falls|oak-grove|woodland-dive)/.test(id);
