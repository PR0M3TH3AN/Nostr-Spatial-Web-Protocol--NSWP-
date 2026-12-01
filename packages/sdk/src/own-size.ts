/**
 * "Drawn at my own size" (docs/plans/docent-figure.md, phase 2): the visitor's switch, and their size as their headset
 * read it, kept on this device. Nothing here measures anything or draws anything, so a client's own page can hold it.
 *
 * Their size is a measurement of their body said to a room, so it is theirs to keep back. On (as it starts, in a
 * headset), their headset reads their eye height and reach and the room is told them (`size-reader.ts`). Off, nothing
 * of it is measured, said or kept, and others see the standard Docent.
 *
 * Kept and carried:
 * - **On this device:** a world kept with no client keeps the reading under `nswp:size`, so a second visit starts at
 *   their size. Turned off, it is forgotten.
 * - **Through a door:** never on a link (the core leaves it off every link, and takes it from none). Their own client
 *   keeps it and says it to the next world in its first word, as it says the things on their bar (the setting `size`).
 */
import type { PlayerSize } from "@nswp/core";
import { arrivedSettings, reportSettings } from "./settings.js";
import type { Controls, UiAction } from "./ui/model.js";

/** Where a site keeps a visitor's size, for a world opened with no client. */
export const SIZE_KEY = "nswp:size";
/** Where a site keeps that they turned "Drawn at my own size" off. */
const OWN_SIZE_KEY = "nswp:own-size";
/** What is told to others, in one line beside the switch. */
export const OWN_SIZE_TOLD = "Others are told your eye height, your reach, and whether you are seated, so that your Docent is your size.";

let ownSizeOn: boolean | null = null;
let ownSizeKept: PlayerSize | null | undefined;
const ownSizeWatchers = new Set<() => void>();
const ownSizeTell = () => {
  for (const fn of [...ownSizeWatchers]) fn();
};
const ownSizeStore = (key: string, value: string | null) => {
  try {
    if (value === null) globalThis.localStorage?.removeItem(key);
    else globalThis.localStorage?.setItem(key, value);
  } catch {
    /* a private window: for this visit only */
  }
};
const ownSizeStored = (key: string): string | null => {
  try {
    return globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
};

/** Whether this visitor is drawn at their own size in a headset. On, unless they turned it off here or where they came from. */
export function drawnAtOwnSize(): boolean {
  if (ownSizeOn !== null) return ownSizeOn;
  const came = arrivedSettings().ownSize;
  ownSizeOn = came ?? ownSizeStored(OWN_SIZE_KEY) !== "off";
  if (came !== undefined) ownSizeStore(OWN_SIZE_KEY, came ? null : "off");
  reportSettings(
    "ownSize",
    () => (ownSizeOn === false ? { ownSize: false } : {}),
    (said) => void (typeof said.ownSize === "boolean" && said.ownSize !== ownSizeOn && setDrawnAtOwnSize(said.ownSize)),
  );
  reportSettings(
    "size",
    () => (ownSizeOn === false ? { size: "" } : keptSize() ? { size: keptSize()! } : {}),
    // Their own client says their size: from a reading in the world before, or another of its pages.
    (said) => {
      if (said.size === "") return void keepSize(null);
      if (said.size && ownSizeOn !== false) keepSize(said.size);
    },
  );
  return ownSizeOn;
}

/** Turn it on or off. Off, the size kept here is forgotten, and nothing is read or said from now on. */
export function setDrawnAtOwnSize(on: boolean): void {
  drawnAtOwnSize();
  ownSizeOn = on;
  ownSizeStore(OWN_SIZE_KEY, on ? null : "off");
  if (!on) keepSize(null);
  ownSizeTell();
}

/** The visitor's size as last read: what their client said, else what this site kept, else null. Null while it is off. */
export function keptSize(): PlayerSize | null {
  if (!drawnAtOwnSize()) return null;
  if (ownSizeKept !== undefined) return ownSizeKept;
  const came = arrivedSettings().size;
  if (came && typeof came === "object") return (ownSizeKept = came);
  try {
    const kept = JSON.parse(ownSizeStored(SIZE_KEY) ?? "null") as PlayerSize | null;
    ownSizeKept = kept && typeof kept.eye === "number" && typeof kept.reach === "number" ? { eye: kept.eye, reach: kept.reach, sitting: kept.sitting === true } : null;
  } catch {
    ownSizeKept = null;
  }
  return ownSizeKept;
}

/** Keep a reading (or forget it with null): on this device, and for the next world through the client. */
export function keepSize(next: PlayerSize | null): void {
  ownSizeKept = next;
  ownSizeStore(SIZE_KEY, next ? JSON.stringify(next) : null);
  ownSizeTell();
}

/** Called when the switch or the kept size changes. Returns how to stop. */
export function onOwnSizeChange(fn: () => void): () => void {
  ownSizeWatchers.add(fn);
  return () => void ownSizeWatchers.delete(fn);
}

/** For tests: forget the switch and the size, so they are read afresh. */
export function forgetOwnSize(): void {
  ownSizeOn = null;
  ownSizeKept = undefined;
}

/**
 * The switch, in the visitor's look tab, with the one line beside it that says what is told to others. The visitor's
 * own rows: a world never describes them to a client, which draws its own.
 */
export const sizeSwitch = (controls: Pick<Controls, "say">): UiAction[] => [
  {
    id: "look-size",
    section: "look",
    icon: "you",
    on: () => drawnAtOwnSize(),
    label: () => (drawnAtOwnSize() ? "Drawn at my own size: on" : "Drawn at my own size: off, the standard Docent"),
    short: "My size",
    act: () => {
      setDrawnAtOwnSize(!drawnAtOwnSize());
      controls.say(drawnAtOwnSize() ? `In a headset your Docent is drawn at your size. ${OWN_SIZE_TOLD}` : "Your size is not measured or told to anyone, here or in the next world: others see the standard Docent.");
    },
  },
  { id: "look-size-told", section: "look", kind: "line", icon: "you", on: () => drawnAtOwnSize(), label: OWN_SIZE_TOLD, act: () => {} },
];
