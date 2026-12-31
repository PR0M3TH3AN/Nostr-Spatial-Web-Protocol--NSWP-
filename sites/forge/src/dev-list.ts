/**
 * Every door of the dev world, as the build wrote them down (dev-doors.mjs), and as one menu: by hall, and by name for
 * whoever would rather not walk. The dev world's Travel tab and the "Dev Worlds" page of My Worlds both draw these rows.
 */
import { destination, observeDoor, sources } from "./level-link.js";
import type { HallDoor } from "nswp-sdk/three";
import type { UiAction } from "nswp-sdk/ui";
import type { Test } from "./carried-test.js";

export interface DevDoor {
  id: string; hall: string; name: string; line: string;
  to: { path?: string; url?: string; naddr?: string; entryPoint?: string };
  /** The test that begins by itself behind this door (carried-test.ts). */
  test?: Test;
  resolved?: boolean;
  picture?: string; soft?: string;
}
export interface DevHall { id: string; name: string; color: string }
declare const __devWorld: { halls: DevHall[]; doors: DevDoor[] } | null;
/** Nothing in a build without the tour, whose stops most doors lead to. */
export const devWorld = () => (typeof __devWorld === "undefined" ? null : __devWorld) ?? { halls: [], doors: [] };

/** Whether this build has the page: no way leads there where it hasn't. */
export const hasDevWorld = () => devWorld().halls.length > 0;

/** A door as the kit's halls and its way out know it. */
export function kitDoor(d: DevDoor): HallDoor {
  const { path, ...away } = d.to, picture = (sha: string) => ({ url: new URL("/previews/" + sha + ".webp", location.origin).href, sha256: sha });
  return {
    label: d.name, why: d.line, pictureNow: true, destination: path ? { url: new URL(path, location.origin).href } : away,
    ...(d.picture ? { picture: picture(d.picture) } : {}), ...(d.soft ? { soft: picture(d.soft) } : {}),
  };
}

const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").replace(/[’']/g, "").toLowerCase();

/** The doors that have every word that was typed, in their name, their line or their hall's name. */
export function found(halls: readonly DevHall[], doors: readonly DevDoor[], typed: string): DevDoor[] {
  const words = plain(typed).split(/\s+/).filter(Boolean);
  return doors.filter((d) => {
    const said = plain([d.name, d.line, halls.find((h) => h.id === d.hall)?.name].join(" "));
    return words.every((w) => said.includes(w));
  });
}

/**
 * `head`: rows right under a hall's name, in sight before any door of it is pressed; while something is searched for, as
 * long as a door that starts a test is among what was found. `foot`: rows at its end, which step aside for a search.
 * `here`: the door one has gone through.
 */
export function doorRows(halls: readonly DevHall[], doors: readonly DevDoor[], go: (door: DevDoor) => void, redraw: () => void,
  { section = "travel", head = {}, foot = {}, here }: { section?: string; head?: Record<string, UiAction[]>; foot?: Record<string, UiAction[]>; here?: string } = {}): UiAction[] {
  for(const d of doors)if(d.to.path&&sources.has(d.to.path))observeDoor(d.to.path,redraw);
  let typed = "", shown = new Set(doors);
  const look = (text: string) => {
    typed = text.trim().slice(0, 60);
    shown = new Set(found(halls, doors, typed));
    redraw();
  };
  return [
    { id: "dev-find", section, kind: "field", holds: () => typed, icon: "look", fits: "plain", does: "Find", about: "doors", label: "Find a door", act: (text) => look(text ?? "") },
    { id: "dev-all", section, icon: "list", label: () => "Show all " + doors.length + " doors", hidden: () => !typed, act: () => look("") },
    { id: "dev-none", section, kind: "line", label: () => "No door has “" + typed + "” in its name or line.", hidden: () => !typed || shown.size > 0, act() {} },
    ...halls.flatMap((hall): UiAction[] => {
      const own = doors.filter((d) => d.hall === hall.id);
      return [
        { id: "dev-hall-" + hall.id, section, kind: "line", label: () => hall.name + " · " + own.filter((d) => shown.has(d)).length, hidden: () => !own.some((d) => shown.has(d)), act() {} },
        ...(head[hall.id] ?? []).map((row): UiAction => ({ ...row, hidden: () => !own.some((d) => shown.has(d) && (!typed || d.test)) || !!row.hidden?.() })),
        ...own.flatMap((door): UiAction[] => {
          const path=door.to.path, linked=!!path&&sources.has(path);
          const row:UiAction={id:"dev-door-"+door.id,section,icon:"door",label:door.name,short:door.name,
            detail:linked?()=>destination(path)?.line??door.line:door.line, careful:false,
            ...(door.id===here?{on:()=>true}:{}),hidden:()=>!shown.has(door),act:()=>go(door)};
          if(!linked)return [row];
          let offset=0;
          const copies=()=>destination(path)?.copies??[];
          const at=(i:number)=>{const list=copies();return list[(offset<list.length?offset:0)+i];};
          return [row,...[0,1,2].map((i):UiAction=>({
            id:"dev-copy-"+door.id+"-"+i,section,icon:"door",label:()=>at(i)?.label??"",
            hidden:()=>!shown.has(door)||!at(i),act(){
              const copy=at(i);
              if(copy)go({...door,to:{path:copy.open()},resolved:true});
            },
          })),{id:"dev-more-"+door.id,section,label:"More copies",hidden:()=>!shown.has(door)||copies().length<=3,
            act(){offset=offset+3<copies().length?offset+3:0;redraw();}},
            {id:"dev-original-"+door.id,section,icon:"door",label:"Open the original",
            hidden:()=>!shown.has(door)||!destination(path),act:()=>go({...door,resolved:true})}];
        }),
        ...(foot[hall.id] ?? []).map((row): UiAction => ({ ...row, hidden: () => !!typed || !!row.hidden?.() })),
      ];
    }),
  ];
}
