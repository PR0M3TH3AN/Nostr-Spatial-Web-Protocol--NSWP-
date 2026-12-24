/**
 * "Sessions", in the menu: the owner's Claude Code sessions, each a thread with him (sessions.ts;
 * docs/backlog/build-from-inside-a-world.md, part 3). On the arm in a headset, as every tab is.
 *
 * There only where this page's own server carries his Sessions relay (`sessionsRelayHere`). The tab lists each
 * session that has announced itself, the latest to speak first: its name and branch, when it last started, what came
 * since he last looked, and whether his last message to it is still not answered after a few minutes. Choosing one
 * puts its thread up in the panel a private conversation is in (ui/letters.ts), each reply under the message it
 * answers, written to with the headset's keyboard, whose microphone key types what is said (speech.ts).
 */
import { SESSION_LIMITS } from "@nswp/core";
import { notAnswered, NOT_ANSWERED_SEC, threaded, type Sessions } from "./sessions.js";
import { ago } from "./ui/feed.js";
import type { Controls, UiAction } from "./ui/model.js";
import { guestHere, signInFirst } from "./ui/sign-in-here.js";

export interface SessionsTab {
  /** Who is signed in, or what the signer may do, has changed. */
  refresh(): void;
}

export function addSessionsControls(controls: Controls, o: { sessions: Sessions; pubkey(): string | null; now?: () => number }): SessionsTab {
  const s = o.sessions;
  const nowSec = () => Math.floor((o.now?.() ?? Date.now()) / 1000);
  const waitingOn = (key: string) => notAnswered(s.thread(key), key, nowSec());
  /** Drawn again when the next message to a session crosses the time it is said to be not answered. */
  let crossing: ReturnType<typeof setTimeout> | null = null;
  let shown: string[] = [];
  let withWhom: string | null = null;
  let wasMe: string | null = null;
  const nameOf = (key: string) => s.sessions().find((x) => x.key === key)?.name ?? "a session";

  const open = (key: string) => {
    withWhom = key;
    controls.letters.attach({
      with: () => nameOf(key),
      key: `session ${o.pubkey() ?? ""} ${key}`,
      lines: () => threaded(s.thread(key)).map((m) => ({ key: m.id, mine: m.from !== key, who: m.from === key ? nameOf(key) : "You", text: m.text, at: m.at })),
      ordered: true,
      send: (text) => s.send(key, text),
      seen: () => s.seen(key),
      limit: SESSION_LIMITS.chars,
      title: (name) => `${name}, a session`,
      lead: (name) => {
        const one = s.sessions().find((x) => x.key === key);
        const where = one ? [one.folder, one.branch ? `on ${one.branch}` : ""].filter(Boolean).join(" ") : "";
        const started = one ? ` Last started ${ago(one.started, nowSec())}.` : "";
        const waiting = waitingOn(key) !== null ? " Not answered yet: is the session past its first prompt?" : "";
        return `Your Claude Code session ${name}${where ? `, ${where}` : ""}. What is written here goes to it alone, through your own relay.${started}${waiting}`;
      },
    });
    controls.signal("open:letters");
    refresh();
  };

  const refresh = () => {
    for (const id of shown) controls.remove(id);
    shown = [];
    const me = o.pubkey();
    if (me !== wasMe) {
      wasMe = me;
      if (withWhom) controls.letters.detach();
      withWhom = null;
      if (me) s.start();
      else s.stop();
    }
    const state = s.state();
    const all = s.sessions();
    const add = (...actions: UiAction[]) => {
      for (const a of actions) shown.push(a.id);
      controls.add(...actions.map((a) => ({ section: "sessions", ...a })));
    };
    controls.addSection({
      id: "sessions",
      label: "Sessions",
      icon: "chat",
      note: () =>
        !me
          ? "Sign in to talk to your Claude Code sessions."
          : state === "connecting" || state === "signing-in"
            ? "Signing in to your sessions relay."
            : state === "refused"
              ? "Your sign-in address wouldn't sign in to this sessions relay. Set it as your sessions relay on BitLogin's own page (My account), and sign this world in."
              : state === "gone"
                ? "Your sessions relay can't be reached just now. It is tried again."
                : state !== "ready"
                  ? "Your sessions relay isn't connected."
                  : all.length === 0
                    ? "No session has said it is here yet. A Claude Code session joins once it is past its first prompt."
                    : "Your Claude Code sessions, through your own relay. Only you and each session can read what is written.",
    });
    if (!me) return add({ id: "sessions-sign-in", icon: "key", tone: "primary", label: "Sign in", act: () => signInFirst(controls, "Sign in to talk to your sessions.") });
    if (guestHere(controls)) return;
    if (state === "refused" || state === "off") add({ id: "sessions-again", icon: "turn", label: "Try your sessions relay again", short: "Again", act: () => s.start() });
    const row = (one: (typeof all)[number]): UiAction => ({
      id: `sessions-${one.key.slice(0, 16)}`, careful: false,
      icon: "chat",
      // No on/off state: drawn as a switch, a row said "Off", which read as the session being off (2026-12-11). The
      // thread that is up says so in its words.
      label: () => `${one.name}${one.branch ? ` (${one.branch})` : ""}, started ${ago(one.started, nowSec())}${one.unread ? `, ${one.unread} new` : ""}${waitingOn(one.key) !== null ? ", not answered yet" : ""}${withWhom === one.key ? ", open" : ""}`,
      act: () => open(one.key),
    });
    add(...all.slice(0, 40).map(row));
    // When the soonest message still waiting crosses NOT_ANSWERED_SEC, everything is drawn again.
    if (crossing) clearTimeout(crossing);
    crossing = null;
    let soonest = Infinity;
    for (const one of all) {
      const thread = s.thread(one.key);
      const mine = thread.filter((m) => m.from !== one.key).sort((a, b) => b.at - a.at)[0];
      if (!mine || waitingOn(one.key) !== null || thread.some((m) => m.from === one.key && (m.at >= mine.at || m.replyTo === mine.id))) continue;
      soonest = Math.min(soonest, mine.at + NOT_ANSWERED_SEC - nowSec());
    }
    if (Number.isFinite(soonest) && typeof setTimeout === "function") crossing = setTimeout(soon, Math.max(1, soonest) * 1000 + 50);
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
  // Word of a new message from a session that isn't up: said once, wherever he is looking.
  let told = new Map<string, number>();
  s.onChange(() => {
    for (const one of s.sessions()) {
      if (one.unread > (told.get(one.key) ?? 0) && one.key !== withWhom) controls.say(`${one.name} wrote to you. It is in Sessions.`);
      told.set(one.key, one.unread);
    }
    if (s.sessions().length === 0) told = new Map();
    soon();
  });
  refresh();
  return { refresh };
}
