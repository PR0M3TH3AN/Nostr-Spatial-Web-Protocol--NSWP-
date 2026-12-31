/**
 * The "Dev Worlds" page of My Worlds: a way into the halls, and every door of theirs as a row (dev-list.ts), so there is
 * one list of all our test worlds and tests, to walk or to read. What a door does from inside the Forge is here too.
 */
import type { UiAction } from "nswp-sdk/ui";
import type { WorldKit } from "../../shared/world.js";
import { throughLevel } from "./level-link.js";
import { carry } from "./carried-test.js";
import { devWorld, doorRows, hasDevWorld, kitDoor, type DevDoor } from "./dev-list.js";
import { backToForge, DEV_WORLD, noteDevDoor } from "./dev-way.js";
import { openForgePage } from "./opening.js";
import { outboxRows } from "./outbox.js";
import type { TourPath } from "./quest-tour.js";
import { testNotes } from "./share-tests.js";

/** Through a door: one of our own pages by its address, with the test it starts, and another world as any door goes there. */
export function goThrough(kit: WorldKit, door: DevDoor, immersive: boolean) {
  // "Back to Dev Worlds" is beside this door, wherever one pressed it.
  noteDevDoor(door.id);
  if (!door.to.path) return kit.takeDoor?.(kitDoor(door));
  if (door.test) carry(door.test);
  const path=door.resolved?door.to.path:throughLevel(door.to.path,line=>kit.controls.say(line));
  if(path)openForgePage(path as TourPath,immersive);
}

/** Out of a page of the Forge that is only visited: beside the door it was reached by, and to what was open. */
export function waysOut(go: (path: typeof DEV_WORLD | ReturnType<typeof backToForge>) => void, home = backToForge): UiAction[] {
  return [
    ...(hasDevWorld() ? [{ id: "back-to-dev", section: "travel", icon: "door", label: "Back to Dev Worlds", act: () => go(DEV_WORLD) } satisfies UiAction] : []),
    { id: "back-to-forge", section: "travel", icon: "raise", label: "Back to Forge", act: () => go(home()) },
  ];
}

/** `tests`: rows of their own for the hall of tests. `go`: a door was pressed. `halls`: to the halls themselves. `back`: this page is done. */
export function devMenu(kit: WorldKit, o: { tests?: UiAction[]; hidden(): boolean; go(door: DevDoor): void; halls(): void; back(): void }): UiAction[] {
  const section = "my-worlds", { halls, doors } = devWorld();
  const rows: UiAction[] = [
    { id: "fg-dev-halls", section, icon: "door", tone: "primary", label: "Walk through the halls", act: o.halls },
    { id: "fg-tour-back", section, icon: "previous", label: "Back to My Worlds", act: o.back },
    ...doorRows(halls, doors, o.go, () => kit.controls.add(), { section,
      // What goes where when a test ends, and its switch; at the end, results that couldn't go yet, only while there are any.
      head: { tests: [...testNotes(kit, section), ...o.tests ?? []] }, foot: { tests: outboxRows(kit, "dev-test-out", section, () => false) } }),
  ];
  return rows.map((row) => ({ ...row, hidden: () => o.hidden() || !!row.hidden?.() }));
}
