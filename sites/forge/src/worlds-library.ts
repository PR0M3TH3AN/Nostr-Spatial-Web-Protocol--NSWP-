import { near } from "./device.js";
import { localPrefix, title, type Entry } from "./library.js";

// The label on this device is independent of the name in a revision,
// on another device or on a public door.
export function libraryNames(owner:()=>string|null) {
  const at=(row:Pick<Entry,"world">)=>localPrefix(owner())+"label:"+row.world;
  const name=(row:Pick<Entry,"world"|"name">)=>title(near.getItem(at(row))??"")||row.name;
  return {name,rename(row:Entry,value:string){
    const label=title(value);
    if(!label || label===row.name)near.removeItem(at(row));
    else near.setItem(at(row),label);
  }};
}

export const exampleRow=(id:string)=>/^fg-(tests?$|test-|pump-house|ferry|region640|bellwater|split-falls|oak-grove|woodland-dive)/.test(id);

// Both presentations fold the same actions. Keep their original IDs and
// visibility predicates so references to an individual tool still work.
export function moreOrder(id:string){
  if(id==="fg-atlas-open")return 1;
  if(id==="fg-reference")return 2;
  if(id==="fg-door")return 3;
  if(/^fg-(district|atlas-)/.test(id))return 4;
  if(/^fg-(visitors|policy-)/.test(id))return 5;
  if(id==="fg-refresh")return 6;
  if(id==="fg-download")return 7;
  if(id==="fg-import")return 8;
  if(id==="fg-size-check")return 9;
  if(/^fg-saving(-what|-safe|-go|-no)?$/.test(id))return 10;
  return exampleRow(id)?11:0;
}
