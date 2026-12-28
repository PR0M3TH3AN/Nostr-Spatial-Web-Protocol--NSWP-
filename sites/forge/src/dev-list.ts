/** Every door of the dev world in the menu's Travel tab: by hall, and by name for whoever would rather not walk. */
import type { UiAction } from "nswp-sdk/ui";
import type { DevDoor, DevHall } from "./dev-halls.js";

const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").replace(/[’']/g, "").toLowerCase();

/** The doors that have every word that was typed, in their name, their line or their hall's name. */
export function found(halls: readonly DevHall[], doors: readonly DevDoor[], typed: string): DevDoor[] {
  const words = plain(typed).split(/\s+/).filter(Boolean);
  return doors.filter((d) => {
    const said = plain([d.name, d.line, halls.find((h) => h.id === d.hall)?.name].join(" "));
    return words.every((w) => said.includes(w));
  });
}

export function doorRows(halls: readonly DevHall[], doors: readonly DevDoor[], go: (door: DevDoor) => void, redraw: () => void): UiAction[] {
  let typed = "", shown = new Set(doors);
  const section = "travel";
  const look = (text: string) => {
    typed = text.trim().slice(0, 60);
    shown = new Set(found(halls, doors, typed));
    redraw();
  };
  return [
    { id: "dev-find", section, kind: "field", icon: "look", fits: "plain", does: "Find", about: "doors", label: "Find a door", holds: () => typed, act: (text) => look(text ?? "") },
    { id: "dev-all", section, icon: "list", label: () => "Show all " + doors.length + " doors", hidden: () => !typed, act: () => look("") },
    { id: "dev-none", section, kind: "line", label: () => "No door has “" + typed + "” in its name or line.", hidden: () => !typed || shown.size > 0, act() {} },
    ...halls.flatMap((hall): UiAction[] => {
      const own = doors.filter((d) => d.hall === hall.id);
      return [
        { id: "dev-hall-" + hall.id, section, kind: "line", label: () => hall.name + " · " + own.filter((d) => shown.has(d)).length, hidden: () => !own.some((d) => shown.has(d)), act() {} },
        ...own.map((door): UiAction => ({ id: "dev-door-" + door.id, section, icon: "door", label: door.name, short: door.name, detail: door.line, careful: false, hidden: () => !shown.has(door), act: () => go(door) })),
      ];
    }),
  ];
}
