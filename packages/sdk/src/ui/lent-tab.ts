/**
 * A tab the client lends this world (protocol/02-doors.md, "A tab the client lends"): the world's end. The client's
 * own tab (BitAgents), drawn in this world's own menu where the client's can't be seen: in a headset, the
 * console on the forearm. Rows and their conversation come down as words; a press goes up by the client's id, and
 * the client acts on it. Nothing of it is kept here, and it is never described back upward.
 */
import type { MenuClientTab } from "@nswp/core";
import { controlsOf, type Controls, type UiAction } from "./model.js";

/** Before the id of every tab and row lent by the client: so nothing lent can stand for a world's own, or the kit's. */
export const LENT = "lent:";

/** A conversation that comes up this soon after their press on one of the tab's rows is what they pressed for. */
const OPENS_WITHIN_MS = 5000;

/** Which of the client's tabs each controls has on loan now. */
const lentNow = new WeakMap<Controls, string>();

/** Whether the client has lent these controls its tab `id` now: a row of the world's own menu for the same thing steps aside for it. */
export const tabLent = (controls: Controls, id: string): boolean => lentNow.get(controlsOf(controls)) === id;

/** For each controls, which of the client's tabs isn't wanted here now, since the menu's own opens all of it. */
const asideFor = new WeakMap<Controls, (id: string) => boolean>();

/** Leave a lent tab out while `aside` says so (ui/app-tabs.ts): the same thing never stands in the menu twice. */
export function leaveLentOut(controls: Controls, aside: (id: string) => boolean): void {
  asideFor.set(controlsOf(controls), aside);
}

export interface LentTab {
  /** What the client lent now, or null for nothing. */
  take(tab: MenuClientTab | null): void;
}

export function createLentTab(controls: Controls, say: (word: Record<string, unknown>) => void): LentTab {
  let tab: MenuClientTab | null = null;
  let section = "";
  let rows: string[] = [];
  /** The conversation the client lent, while it is the one up here. */
  let letters: string | null = null;

  /** When a row of the tab was last pressed here, by the visitor. */
  let pressedAt = -Infinity;

  const up = (id: string, typed?: string) => say({ tabPress: id, ...(typed === undefined ? {} : { typed }) });

  const putAway = () => {
    for (const id of rows) controls.remove(id);
    rows = [];
    if (letters !== null) {
      letters = null;
      controls.letters.detach();
    }
  };

  return {
    take(next) {
      if (!next || asideFor.get(controlsOf(controls))?.(next.id)) {
        tab = null;
        lentNow.delete(controlsOf(controls));
        putAway();
        // The tab's name stays with the controls, but with no rows and no note it isn't drawn.
        return;
      }
      const sectionNow = `${LENT}${next.id}`;
      if (sectionNow !== section) putAway();
      section = sectionNow;
      tab = next;
      lentNow.set(controlsOf(controls), next.id);
      for (const id of rows) controls.remove(id);
      controls.addSection({ id: section, label: next.label, ...(next.icon ? { icon: next.icon as never } : {}), note: () => (tab && `${LENT}${tab.id}` === section ? (tab.note ?? "") : "") });
      rows = next.rows.map((r) => `${LENT}${r.id}`);
      controls.add(
        ...next.rows.map(
          (r): UiAction => ({
            id: `${LENT}${r.id}`,
            section,
            label: r.label,
            ...(r.short ? { short: r.short } : {}),
            ...(r.icon ? { icon: r.icon as never } : {}),
            kind: r.kind as UiAction["kind"],
            ...(r.on === undefined ? {} : { on: () => r.on === true }),
            ...(r.tone ? { tone: r.tone } : {}),
            ...(r.kind === "copy" ? { copy: r.copy ?? "" } : {}),
            // A line is read, and a copy row is copied here: neither goes up. A field goes up with what was typed.
            act: (typed?: string) => {
              if (r.kind !== "button" && !(r.kind === "field" && typed !== undefined)) return;
              pressedAt = Date.now();
              if (r.kind === "button") up(r.id);
              else up(r.id, typed);
            },
          }),
        ),
      );
      const l = next.letters;
      if (!l) {
        if (letters !== null) (letters = null), controls.letters.detach();
        return;
      }
      // Another id is another conversation. A client from before 24 December 2026 gives every one the same: its name tells.
      const which = l.id.endsWith("-letters") ? `${l.id} ${l.with}` : l.id;
      if (letters === which) return void controls.letters.touch();
      const first = letters === null;
      letters = which;
      const now = () => tab?.letters;
      controls.letters.attach({
        with: () => now()?.with ?? "",
        key: `lent ${which}`,
        lines: () => (now()?.lines ?? []).map((x) => ({ key: x.key, mine: x.mine, who: x.who, text: x.text, at: x.at, ...(x.state ? { state: x.state } : {}) })),
        ordered: true,
        limit: l.limit,
        title: (name) => now()?.title || name,
        lead: () => now()?.lead ?? "",
        said: () => now()?.said ?? "",
        suggestion: () => now()?.suggestion ?? "",
        // Sent up as words; the client sends it, and its next words show it on its way, or gone.
        send: async (text) => {
          const id = letters === which ? now()?.id : undefined;
          if (!id) return { ok: false, said: "That conversation has gone." };
          up(id, text);
          return { ok: true, said: "" };
        },
      });
      // The client turned to another by itself: a panel that is up shows it, and one they put away stays away.
      if (first || Date.now() - pressedAt < OPENS_WITHIN_MS) controls.signal("open:letters");
    },
  };
}
