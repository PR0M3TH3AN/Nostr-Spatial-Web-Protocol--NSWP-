/**
 * The "Dev world" page of My Worlds: a way into the halls, and every door of theirs as a row (dev-list.ts), so there is
 * one list of all our test worlds and tests, to walk or to read. What a door does from inside the Forge is here too.
 */
import type { UiAction } from "nswp-sdk/ui";
import type { WorldKit } from "../../shared/world.js";
import { carry } from "./carried-test.js";
import { devWorld, doorRows, kitDoor, type DevDoor } from "./dev-list.js";
import { noteDevDoor } from "./dev-way.js";
import { openForgePage } from "./opening.js";
import { outboxRows } from "./outbox.js";
import type { TourPath } from "./quest-tour.js";
import { goesWhere, shareSwitch } from "./share-tests.js";

/** Through a door: one of our own pages by its address, with the test it starts, and another world as any door goes there. */
export function goThrough(kit: WorldKit, door: DevDoor, immersive: boolean) {
  // "Back to the dev world" is beside this door, wherever one pressed it.
  noteDevDoor(door.id);
  if (!door.to.path) return kit.takeDoor?.(kitDoor(door));
  if (door.test) carry(door.test);
  openForgePage(door.to.path as TourPath, immersive);
}

/** `go`: a door was pressed. `halls`: to the halls themselves. `back`: this page is done. */
export function devMenu(kit: WorldKit, o: { hidden(): boolean; go(door: DevDoor): void; halls(): void; back(): void }): UiAction[] {
  const section = "my-worlds", { halls, doors } = devWorld();
  const rows: UiAction[] = [
    { id: "fg-dev-halls", section, icon: "door", tone: "primary", label: "Walk through the halls", act: o.halls },
    { id: "fg-tour-back", section, icon: "previous", label: "Back to My Worlds", act: o.back },
    ...doorRows(halls, doors, o.go, () => kit.controls.add(), { section, foot: {
      // What goes where when a test ends, its switch, and results that couldn't go yet: only while there are any.
      tests: [{ id: "dev-test-goes", section, kind: "line", label: goesWhere, act() {} }, shareSwitch(kit, "dev-test-share", section), ...outboxRows(kit, "dev-test-out", section, () => false)],
    } }),
  ];
  return rows.map((row) => ({ ...row, hidden: () => o.hidden() || !!row.hidden?.() }));
}
