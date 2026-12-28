/**
 * "Messages", in the menu every world has: the visitor's private messages, and a conversation with one person
 * on a panel of its own (protocol/14-people-and-messages.md).
 *
 * The tab lists who they have been writing with, people they would expect first and requests from anyone else
 * apart. Choosing someone puts the conversation up in the panel the room's chat is in: at the side of a flat
 * screen, and beside the menu in a headset (console-sheet.ts), where it is written to with the headset's keyboard.
 *
 * Nothing is asked of a relay about the visitor until they have let this place handle their messages. Until then
 * the tab has one control, which asks them.
 */
import { shortNpub } from "@nswp/core";
import type { Messages } from "./messages.js";
import type { Panels } from "./panels.js";
import type { Profiles } from "./profiles.js";
import type { Controls, UiAction } from "./ui/model.js";
import { guestHere, signInFirst, signInHere } from "./ui/sign-in-here.js";

/** What sends and reads private messages for the visitor (three.ts gives a world's; a visitor's own client gives its own). */
export interface MessagingHand {
  messages: Messages;
  /** The visitor's key here, or null: a guest has no messages. */
  pubkey(): string | null;
  /** Whether the visitor has let this place send and read their private messages. */
  allowed(): boolean;
  /** From a press: have the visitor asked. Returns what to say meanwhile; `then` is run once they have allowed it. */
  ask(then: () => void): string;
}

export interface MessagingOptions {
  hand: MessagingHand;
  profiles: Profiles;
  /** No longer used: a conversation is in the panel the room's chat is in, in a headset too. Kept so callers needn't change. */
  panels?: Panels | null;
  /** No longer used, as `panels`. */
  presenting?: () => boolean;
  /** How often new messages are looked for while this place has been let, in milliseconds. 0 for never. */
  everyMs?: number;
}

export interface Messaging {
  refresh(): void;
  /** Put the conversation with someone up, asking the visitor first where this place hasn't been let. */
  write(pubkey: string): void;
}

export function addMessagingControls(controls: Controls, opts: MessagingOptions): Messaging {
  const { hand, profiles } = opts;
  const m = hand.messages;
  let shown: string[] = [];
  /** Who the conversation that is up is with. */
  let withWhom: string | null = null;
  let requests = false;
  let wasMe: string | null = null;
  /** Their messages are being looked for because who is signed in, or what they allowed, has just become known. */
  let fetching = false;
  const nameOf = (pubkey: string) => profiles.get(pubkey)?.name || shortNpub(pubkey);
  const say = (text: string) => controls.say(text);

  /** Put the conversation with someone up, wherever this visitor reads one. */
  const open = (pubkey: string) => {
    withWhom = pubkey;
    void profiles.fetch([pubkey], { fresh: true });
    controls.letters.attach({
      with: () => nameOf(pubkey),
      key: `${hand.pubkey() ?? ""} ${pubkey}`,
      lines: () => m.thread(pubkey).map((x) => ({ key: x.id, mine: x.from !== pubkey, who: nameOf(x.from), text: x.text, at: x.at })),
      send: (text) => m.send(pubkey, text, profiles.get(pubkey)?.name ?? ""),
      seen: () => m.seen(pubkey),
    });
    controls.signal("open:letters");
    refresh();
  };

  const write = (pubkey: string): void => {
    const me = hand.pubkey();
    if (!me || guestHere(controls)) return signInFirst(controls, "Sign in to write to people.", { more: "messages", then: (asked) => (asked && !hand.allowed() ? "This place may not send or read your private messages. Write asks you again." : write(pubkey)) });
    if (pubkey === me) return;
    const go = () => void m.load().then(() => open(pubkey));
    if (hand.allowed()) return go();
    say(hand.ask(go));
  };

  const refresh = () => {
    for (const id of shown) controls.remove(id);
    shown = [];
    const me = hand.pubkey();
    if (me !== wasMe) {
      wasMe = me;
      withWhom = null;
      requests = false;
      controls.letters.detach();
    }
    const allowed = !!me && hand.allowed();
    // Who is signed in is often known a moment after the page is: their messages are looked for then, not a
    // minute later.
    if (allowed && m.state() === "off" && !fetching) {
      fetching = true;
      void m.load().finally(() => {
        fetching = false;
      });
    }
    const state = allowed ? (m.state() === "off" ? "looking" : m.state()) : "off";
    const all = allowed ? m.conversations() : [];
    const known = all.filter((c) => c.known);
    const asking = all.filter((c) => !c.known);
    const add = (...actions: UiAction[]) => {
      for (const a of actions) shown.push(a.id);
      controls.add(...actions.map((a) => ({ section: "messages", ...a })));
    };
    controls.addSection({
      id: "messages",
      label: "Messages",
      icon: "chat",
      note: () =>
        !me
          ? "Sign in to read and send private messages."
          : guestHere(controls)
            ? "Secure this account to read and send private messages."
          : !allowed
            ? "Private messages are between you and one other person. This place hasn't been let send or read yours: say so below, and your sign-in address asks you once."
            : state === "looking"
              ? "Looking for your messages."
              : state === "unreachable"
                ? "No relay could be reached to look for your messages."
                : state === "no-inbox"
                  ? "Nobody can write to you privately yet: you haven't said where messages should reach you. Say so below. It is a short public list of relays, and you can change it in any Nostr app."
                  : known.length === 0 && asking.length === 0
                    ? "No messages yet. Write to someone from Following, or from their card in People."
                    : "Only you and the other person can read a conversation. A relay is told who each message is for, and nothing more.",
    });
    // A guest of one visit has no messages: the tab isn't shown. A guest account is asked to secure it.
    if (!me) return;
    if (guestHere(controls)) return add(signInHere(controls, "messages"));
    if (!allowed) {
      add({ id: "messages-let", icon: "check", tone: "primary", label: "Let me send and read private messages here", act: () => say(hand.ask(() => void m.load().then(refresh))) });
      return;
    }
    if (state === "no-inbox") {
      const hosts = m.offered().map((r) => r.replace(/^wss:\/\//, ""));
      add({
        id: "messages-setup",
        icon: "check",
        tone: "primary",
        label: `Have messages reach me at ${hosts.join(", ")}`,
        act: async () => {
          const done = await m.setUp();
          say(done.said);
          refresh();
        },
      });
      return;
    }
    add({ id: "messages-look", icon: "turn", label: "Look for new messages", short: "Look", act: () => void m.load(true).then(refresh) });
    const row = (c: (typeof all)[number]): UiAction => ({
      // A row each, in order: the people they would expect, then, under their own heading, anyone else.
      id: `messages-${c.with.slice(0, 16)}`,
      icon: "chat",
      // No on/off state: drawn as a switch, a row said "Off" beside a person's name. The conversation that is up says
      // so in its words, as a session's row does (sessions-tab.ts).
      label: () => `${nameOf(c.with)}${c.unread ? `, ${c.unread} new` : ""}${withWhom === c.with ? ", open" : ""}`,
      act: () => open(c.with),
    });
    add(...known.slice(0, 40).map(row));
    if (asking.length) {
      add({
        id: "messages-requests",
        icon: "list",
        on: () => requests,
        label: `From people you don't follow: ${asking.length}`,
        act: () => {
          requests = !requests;
          refresh();
        },
      });
      if (requests) add(...asking.slice(0, 40).map(row));
    }
    // Names for whoever is listed.
    void profiles.fetch(all.slice(0, 60).map((c) => c.with));
  };

  let drawing = false;
  const soon = () => {
    if (drawing) return;
    drawing = true;
    queueMicrotask(() => {
      drawing = false;
      refresh();
      controls.letters.touch();
    });
  };
  m.onChange(soon);
  profiles.onChange(soon);
  // Word of a new message, from someone they would expect: said once, wherever they are looking.
  m.onNew((message) => {
    const from = message.from;
    if (from === withWhom) return;
    if (m.conversations().find((c) => c.with === from)?.known) {
      say(`${nameOf(from)} wrote to you privately. It is in Messages.`);
      controls.signal("message");
    }
  });
  const every = opts.everyMs ?? 60_000;
  if (every > 0 && typeof setInterval === "function") {
    setInterval(() => {
      if (hand.pubkey() && hand.allowed() && (typeof document === "undefined" || document.visibilityState === "visible")) void m.load();
    }, every);
  }
  if (hand.pubkey() && hand.allowed()) void m.load();
  refresh();
  return { refresh, write };
}
