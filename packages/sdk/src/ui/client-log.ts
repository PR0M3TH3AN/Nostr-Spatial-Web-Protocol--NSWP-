/**
 * One fault log in Help, where a client draws the menu above a world (protocol/02-doors.md, "The fault log").
 *
 * The rows are the client's own, so that a press on them is one its page saw, whoever's world is in the frame. Read
 * opens the world's log too; its lines stand under the world's name, and the client's under them, under the client's.
 * Copy takes both. The switch and Clear cover both. At a desk and on a phone nothing of the client's goes to the world.
 */
import type { MenuWorld } from "@nswp/core";
import { CLIENT_LOG_LINES, clientLogShown, type ClientLogPart } from "../log-lines.js";
import type { Controls, UiView } from "./model.js";

/** A client's own fault log, given to `portBelow` (`log`). */
export interface ClientLog {
  /** Whose lines these are, as their heading: "BitPortal". */
  name: string;
  on(): boolean;
  /** The visitor's switch. Off is also the end of everything kept: this page's, the one before it, the last door's. */
  setOn(on: boolean): void;
  /** Forget everything kept, and go on. */
  clear(): void;
  /**
   * The reports as they are now: this page, the page before it, the last door. `shared` where they go to a world's
   * page to be drawn in a headset: leave out what is only for the client's own page.
   */
  parts(shared: boolean): ClientLogPart[];
  /**
   * Whether a place is the client's own site. Only such a place is given the reports in a headset, and only from one
   * are the switch and Clear taken there. Left out, none is.
   */
  ours?(origin: string): boolean;
}

/** The rows of a world's that this client draws instead. An older kit's world keeps its switch: it can't hear ours. */
const INSTEAD = ["log-read", "log-copy", "log-clear", "log-on"];

export interface ClientLogRows {
  /** The view with the world's own rows for its log left out, and the client's lines last in Help. */
  lay(view: UiView, world: MenuWorld | null): UiView;
  /** The visitor's switch, from a world this client takes it from. */
  setOn(on: boolean): void;
  /** Another page is in the frame: the log is closed. */
  close(): void;
}

export function clientLogRows(controls: Controls, log: ClientLog, now: { world(): MenuWorld | null; worldsId: string; say(word: Record<string, unknown>): void }): ClientLogRows {
  let read: { lines: string[]; copy: string } | null = null;
  /** What is open for reading. Off is closed, whoever turned it off: another tab of the client's may have. */
  const reading = () => (log.on() ? read : (read = null));
  const rowOf = (world: MenuWorld | null, id: string) => world?.sections.find((s) => s.id === "help")?.rows.find((r) => r.id === id);
  /** The world's log, open or closed with this one. Its Read is a press like any other, and turns it round. */
  const worldTo = (open: boolean) => {
    const world = now.world();
    if (!rowOf(world, "log-read")) return;
    if ((world!.log?.open ?? !!rowOf(world, "log-copy")) !== open) now.say({ press: "log-read" });
  };
  const set = (on: boolean) => {
    log.setOn(on);
    read = null;
    controls.add();
  };
  controls.add(
    {
      id: "log-read",
      section: "help",
      label: () => (reading() ? "Close the fault log" : "Read the fault log"),
      hidden: () => !log.on(),
      act: () => {
        read = reading() ? null : clientLogShown(log.name, log.parts(false));
        worldTo(!!read);
        controls.add();
      },
    },
    { id: "log-copy", section: "help", kind: "copy", label: "Copy the fault log", copy: () => [rowOf(now.world(), "log-copy")?.copy, reading()?.copy].filter(Boolean).join("\n\n"), hidden: () => !reading(), act: () => {} },
    ...Array.from({ length: CLIENT_LOG_LINES }, (_, i) => ({
      id: `log-line-${i}`,
      section: "help",
      kind: "line" as const,
      label: () => reading()?.lines[i]?.slice(0, 120) ?? "",
      hidden: () => !reading()?.lines[i],
      act: () => {},
    })),
    {
      id: "log-clear",
      section: "help",
      label: "Clear the fault log",
      hidden: () => !reading(),
      act: () => {
        log.clear();
        worldTo(false);
        // It carries nothing, so any world may hear it. A world takes it only from a client it names.
        now.say({ log: "clear" });
        read = null;
        controls.add();
        controls.say("The fault log is empty now.");
      },
    },
    {
      id: "log-on",
      section: "help",
      label: "Keep a fault log",
      on: () => log.on(),
      act: () => {
        const on = !log.on();
        // A world of this kit closes its log at the setting. An older one is told as it was opened.
        if (!on && !now.world()?.log) worldTo(false);
        set(on);
        controls.say(on ? "What loads, what is late and what fails is noted on this device. Nothing is sent." : "The fault log is off, and what it held is gone.");
      },
    },
  );
  return {
    lay(view, world) {
      const instead = new Set(INSTEAD.filter((id) => id !== "log-on" || world?.log).map((id) => now.worldsId + id));
      return {
        ...view,
        sections: view.sections.map((s) => {
          if (s.id !== "help") return s;
          // Nor its lines while this log is closed: one read in a headset is still open there after the session.
          const rows = s.items.filter((i) => !instead.has(i.id) && (reading() || !i.id.startsWith(`${now.worldsId}log-line-`)));
          const mine = (id: string) => id.startsWith("log-line-");
          return { ...s, items: [...rows.filter((i) => !mine(i.id)), ...rows.filter((i) => mine(i.id)).map((i) => ({ ...i, from: log.name }))] };
        }),
      };
    },
    setOn: set,
    close: () => void (read = null),
  };
}
