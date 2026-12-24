/**
 * A tab of the client's own, lent to the world in its frame (protocol/02-doors.md, "A tab the client lends"): the
 * client's end. The BitAgents tab drawn in the visitor's own world's headset menu, where the client's own menu
 * can't be seen (docs/plans/agents-panel-in-every-worlds-vr.md, way 4). One copy of the tab, the client's: the world
 * is told its rows and conversation as words, and sends presses back by id.
 *
 * - Lent only when the client asks (`MenuBelow.lendTab`), and only to the page that said `here`: every page newly up
 *   in the frame has nothing lent until the client lends it again, having decided that page may have it.
 * - Said again whenever the tab changes, no oftener than eight times a second, and never twice the same.
 * - A press is acted on only for an id in what was last lent, and only as its kind allows: a button pressed with
 *   nothing typed, a field with what was typed, the conversation with a message. A line or a copy row is never a
 *   press here. Anything else is refused, and nothing is done for it.
 * - Whatever is lent, the world can read and press. A client lends only to a world it trusts as the visitor's own.
 */
import { MENU_LIMITS } from "@nswp/core";
import type { Controls } from "./model.js";

/** No oftener than this: eight times a second, as a world's own description. */
export const LEND_EVERY_MS = 125;

const LENT_KINDS = new Set(["button", "line", "field", "copy"]);

export interface LendOptions {
  /** The controls whose tab is lent. The port's own unless said. */
  from?: Controls;
  /** Whether the conversation the controls have up is this tab's, and so lent with it. Never, unless said. */
  letters?: () => boolean;
}

export interface Lending {
  /** Lend this tab, or take back what was lent (null). */
  lend(section: string | null, o?: LendOptions): void;
  /** A press from the world. True if it was acted on; false, and nothing done, if it was refused. */
  press(id: string, typed?: string): boolean;
  /** The page in the frame has gone, or another came: nothing is lent now, and nothing is said of it. */
  drop(): void;
}

type Pressable = "button" | "field" | "letters";

export function createLending(say: (word: Record<string, unknown>) => void, controls: Controls): Lending {
  let lent: { section: string; from: Controls; letters: () => boolean; stop: () => void } | null = null;
  /** What may be pressed, by id, from what was last said. */
  let pressable = new Map<string, Pressable>();
  let lastText = "";
  let lastAt = -Infinity;
  let timer: ReturnType<typeof setTimeout> | null = null;
  /**
   * The conversation's id, another for each one (`about`), and the same again for one that comes back: the world keeps
   * the two apart by it, and a message written for one is never sent to the next.
   */
  const conversations = new Map<string, number>();
  const lettersId = (section: string, about: string): string => {
    if (!conversations.has(about)) conversations.set(about, conversations.size + 1);
    return `${section}-letters-${conversations.get(about)}`;
  };
  /** Words on a message that couldn't even be tried, shown with the conversation until the next is sent. */
  let couldnt = "";

  const describe = (): Record<string, unknown> | null => {
    if (!lent) return null;
    const view = lent.from.view();
    const s = view.sections.find((x) => x.id === lent!.section);
    if (!s) return null;
    const next = new Map<string, Pressable>();
    const rows = s.items
      .filter((i) => LENT_KINDS.has(i.kind))
      .slice(0, MENU_LIMITS.rows)
      .map((i) => {
        if (i.kind === "button" || i.kind === "field") next.set(i.id, i.kind);
        return {
          id: i.id,
          label: i.label,
          kind: i.kind,
          ...(i.short && i.short !== i.label ? { short: i.short } : {}),
          ...(i.icon ? { icon: i.icon } : {}),
          ...(i.on === null ? {} : { on: i.on }),
          ...(i.tone === "normal" ? {} : { tone: i.tone }),
          ...(i.kind === "copy" ? { copy: i.copy ?? "" } : {}),
        };
      });
    const tab: Record<string, unknown> = { id: s.id, label: s.label, ...(s.icon ? { icon: s.icon } : {}), ...(s.note ? { note: s.note } : {}), rows };
    const l = view.letters;
    if (l.ready && lent.letters()) {
      const id = lettersId(s.id, lent.from.letters.about());
      next.set(id, "letters");
      tab.letters = {
        id,
        with: l.with,
        title: l.title,
        lead: l.lead,
        said: couldnt || l.said,
        suggestion: l.suggestion,
        limit: Math.min(l.limit, MENU_LIMITS.letter),
        lines: l.lines.slice(-MENU_LIMITS.letterLines).map((x) => ({ key: x.key, mine: x.mine, who: x.who, text: x.text, at: x.at, ...(x.state === "out" ? {} : { state: x.state }) })),
      };
    }
    pressable = next;
    return tab;
  };

  const sayNow = () => {
    timer = null;
    if (!lent) return;
    const tab = describe();
    const text = JSON.stringify(tab);
    if (text === lastText) return;
    lastText = text;
    lastAt = performance.now();
    say({ clientTab: tab });
  };
  const changed = () => {
    if (!lent || timer) return;
    const wait = LEND_EVERY_MS - (performance.now() - lastAt);
    if (wait <= 0) sayNow();
    else timer = setTimeout(sayNow, wait);
  };

  const stopLending = (tell: boolean) => {
    if (timer) clearTimeout(timer);
    timer = null;
    const had = !!lent;
    lent?.stop();
    lent = null;
    pressable = new Map();
    couldnt = "";
    if (had && tell && lastText !== "null") say({ clientTab: null });
    lastText = "";
    lastAt = -Infinity;
  };

  return {
    lend(section, o = {}) {
      stopLending(section === null);
      if (section === null) return;
      const from = o.from ?? controls;
      const stop = from.subscribe(changed);
      lent = { section, from, letters: o.letters ?? (() => false), stop };
      sayNow();
    },
    press(id, typed) {
      // Written for a conversation that is no longer the one up here, whether the world has been told so yet or not.
      if (lent && typed !== undefined && lent.letters() && id.startsWith(`${lent.section}-letters-`) && id !== lettersId(lent.section, lent.from.letters.about())) {
        couldnt = "Not sent: another conversation is open now.";
        changed();
        return false;
      }
      const kind = lent ? pressable.get(id) : undefined;
      if (!lent || !kind) return false;
      if (kind === "button") {
        if (typed !== undefined) return false;
        lent.from.run(id);
      } else if (kind === "field") {
        if (typed === undefined || [...typed].length > MENU_LIMITS.field) return false;
        lent.from.run(id, typed);
      } else {
        if (typed === undefined || !lent.letters()) return false;
        const letters = lent.from.letters;
        // Their press on the suggestion sends it as the client's own "Send it" does: it is then not suggested again.
        const words = typed === letters.view().suggestion ? letters.take() : letters.send(typed);
        couldnt = words ?? "";
      }
      changed();
      return true;
    },
    drop() {
      stopLending(false);
    },
  };
}
