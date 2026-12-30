import type { UiAction } from "nswp-sdk/ui";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import type { Studio } from "./voxel/studio.js";
import type { greetingDraft, DraftTarget } from "./ranger-draft.js";
import type { radioFor } from "./ranger-radio.js";
import { sameAgain } from "./held-choice.js";
import { rehearse } from "./ranger-talk.js";
import {
  connectedBeats,
  editLine,
  maxLines,
  maxReplies,
  phaseNames,
  spoken,
  stationGraph,
  type Beat,
  type Phase,
  type Reply,
} from "./station-graph.js";

const phases = Object.keys(phaseNames) as Phase[];
const short = (text: string, n = 26) => (text.length > n ? text.slice(0, n - 1) + "…" : text);
const fallback = stationGraph();
const graphOf = (s: Studio) => s.ranger?.actor?.dialogue ?? fallback;
const title = (id: string) =>
  ({ hello: "Greeting", directions: "Directions", air: "Refill help", trail: "Trail", end: "End" })[id] ??
  id.replace("line-", "Line ");
type Page = "list" | "line" | "choice" | "target" | "confirm" | "try" | "play";
export function dialogueTools(
  f: Forge,
  kit: WorldKit,
  add: (action: UiAction) => void,
  change: (apply: (s: Studio) => void) => Promise<void>,
  show: () => boolean,
  draft: ReturnType<typeof greetingDraft>,
  radio: ReturnType<typeof radioFor>,
) {
  let page: Page | undefined,
    id = "hello",
    index = 0,
    phase: Phase | undefined;
  let pending: { before: string; after: Beat[]; count: number } | undefined;
  let practice: ReturnType<typeof rehearse> | undefined;
  const testSignals = new Set<number>();
  const c = kit.controls;
  const state = () => f.blockout.state;
  const actor = () => state().ranger?.actor;
  const lines = () => graphOf(state());
  const current = () => lines().find((b) => b.id === id);
  const reply = () => current()?.replies[index];
  const open = () => !!page && !!actor();
  // The reply in hand is a place in its line's list. Where it is gone, "missing" says so.
  f.openCards.push((own) => {
    const key = id, was = current()?.replies, at = index;
    return () => {
      if (!was || id !== key) return;
      index = sameAgain(was, current()?.replies, at, own);
      if (index !== at) c.add();
    };
  });
  function close() {
    page = practice = pending = phase = undefined;
    testSignals.clear();
  }
  function go(next: Page) {
    radio.stop();
    page = next;
    if (page !== "play") practice = undefined;
    c.add();
  }
  function select(key: string) {
    id = key;
    phase = undefined;
    go("line");
  }
  function button(
    key: string,
    label: UiAction["label"],
    act: UiAction["act"],
    visible: () => boolean,
    extra: Partial<UiAction> = {},
  ) {
    add({
      id: "fg-hud-talk-" + key,
      label,
      act,
      ...extra,
      hidden: () => !show() || draft.open() || !actor() || !visible(),
    });
  }
  function note(key: string, label: () => string, visible: () => boolean) {
    button(key, label, () => {}, visible, { kind: "line" });
  }
  const overview = () => page === "list";
  const line = () => page === "line" && !!current();
  const choice = () => page === "choice" && !!reply();
  const navigate = () => page === "target" && !!reply();
  const testing = () => page === "try";
  const playing = () => page === "play";
  function back() {
    if (page === "list") {
      close();
      radio.stop();
      c.add();
    } else if (page === "play") go("try");
    else if (page === "confirm" || page === "target") {
      pending = undefined;
      go("choice");
    } else if (page === "choice" && current()) go("line");
    else go("list");
  }
  button(
    "open",
    () => "Dialogue · " + lines().length + " lines",
    () => go("list"),
    () => !page,
    { tone: "primary" },
  );
  button(
    "back",
    () => {
      if (page === "line") return "‹ Dialogue  /  " + title(id);
      if (page === "choice") return "‹ " + title(id) + (index < 0 ? "" : "  /  Reply " + (index + 1));
      if (page === "target" || page === "confirm") return "‹ Reply" + (index < 0 ? "" : " " + (index + 1));
      return page === "list" ? "‹ Ranger radio" : playing() ? "‹ Rehearsal" : "‹ Dialogue";
    },
    back,
    open,
  );
  button("try", "Rehearse conversation", () => go("try"), overview, { tone: "primary" });
  note("total", () => actor()!.name + " · " + lines().length + " / " + maxLines + " lines", overview);
  for (let i = 0; i < maxLines; i++) {
    button(
      "node-" + i,
      () => {
        const b = lines()[i];
        if (!b) return "";
        return title(b.id) + " · " + short(spoken(state().ranger!.greeting, actor()!, b)) + "  ›";
      },
      () => select(lines()[i].id),
      () => overview() && !!lines()[i],
    );
  }
  note("guide", () => "Open a line, add a reply and choose where it leads.", overview);
  note(
    "missing",
    () => "This line or reply changed. Go back and select it again.",
    () => (page === "line" && !current()) || ((page === "choice" || page === "target") && !reply()),
  );
  function edit(fn: (b: Beat, s: Studio) => void) {
    return change((s) => {
      const a = s.ranger!.actor!;
      const b = (a.dialogue ??= stationGraph()).find((b) => b.id === id);
      if (!b) throw Error("Reopen the line before editing.");
      fn(b, s);
    });
  }
  const modify = (apply: (r: Reply) => void) => edit((b) => apply(b.replies[index]));
  function textTarget(): DraftTarget {
    const key = id,
      selected = phase,
      which = choice() ? index : -1;
    const author = actor()!.id;
    const read = (s: Studio) => {
      const a = s.ranger?.actor,
        b = graphOf(s).find((n) => n.id === key);
      if (!a || author !== a.id || !b) return;
      return which < 0 ? spoken(s.ranger!.greeting, a, b, selected) : b.replies[which]?.say;
    };
    const before = read(state()),
      prior = JSON.stringify(current());
    return {
      title: which < 0 ? "ranger line" : "reply",
      read,
      write(s, text) {
        const a = s.ranger!.actor!;
        const b = (a.dialogue ??= stationGraph()).find((b) => b.id === key);
        if (!b || read(s) !== before || JSON.stringify(b) !== prior)
          throw Error("Line changed. Reopen it before replacing text.");
        if (which < 0) editLine(s.ranger!, b, text, selected);
        else b.replies[which].say = text;
      },
    };
  }
  const lineText = () => spoken(state().ranger!.greeting, actor()!, current()!, phase);
  const phaseButton = (p?: Phase) =>
    button(
      "version-" + (p ?? "base"),
      p ? phaseNames[p] : "Default",
      () => {
        phase = p;
        radio.stop();
        c.add();
      },
      line,
      { on: () => phase === p },
    );
  phaseButton();
  phases.forEach(phaseButton);
  note("speech", () => actor()!.name + " · " + lineText(), line);
  note(
    "variant",
    () => (id === "trail" && phase === "marked" ? "Shared with Directions" : "Using the default line"),
    () => line() && !!phase && !current()?.variants?.[phase],
  );
  button("listen", "Listen", () => radio.say(state().ranger!, lineText(), "preview"), line);
  const write = (v?: string) => {
    if (!v) return c.say("Type or dictate a line first.");
    const target = textTarget();
    return change((s) => target.write(s, v));
  };
  button("text", "Change the line · 120 characters", write, line, { kind: "field", holds: () => lineText() ?? "" });
  button("dictate", "Dictate line…", () => draft.begin(textTarget()), line);
  button(
    "inherit",
    "Use default line",
    () =>
      edit((b) => {
        delete b.variants![phase!];
      }),
    () => line() && !!phase && !!current()?.variants?.[phase],
  );
  note(
    "incoming",
    () => {
      const from = lines().filter((b) => b.replies.some((r) => r.to === id));
      return "From · " + (from.length ? from.map((b) => title(b.id)).join(", ") : "Start");
    },
    line,
  );
  note("paths", () => "Player replies · " + current()!.replies.length + " / " + maxReplies, line);
  for (let i = 0; i < maxReplies; i++) {
    button(
      "edit-" + i,
      () => {
        const r = current()?.replies[i];
        return r ? short(r.say) + " → " + title(r.to) : "";
      },
      () => {
        index = i;
        go("choice");
      },
      () => line() && !!current()?.replies[i],
    );
  }
  button(
    "new",
    "＋ Add reply",
    async () => {
      const i = current()!.replies.length;
      await edit((b) => b.replies.push({ say: "Tell me more.", to: "end" }));
      if (current()?.replies[i]) {
        index = i;
        go("choice");
      }
    },
    () => line() && current()!.replies.length < maxReplies,
  );
  note("said", () => "Player · " + reply()!.say, choice);
  button("words", "Change the reply · 56 characters", write, choice, { kind: "field", holds: () => reply()?.say ?? "" });
  button("speak-reply", "Dictate reply…", () => draft.begin(textTarget()), choice);
  button(
    "target",
    () => "Leads to → " + title(reply()!.to),
    () => go("target"),
    choice,
    { tone: "primary" },
  );
  button(
    "jump-next",
    "Open linked line ›",
    () => select(reply()!.to),
    () => choice() && reply()!.to !== "end",
  );
  note("conditions", () => "Show this reply", choice);
  for (const p of [undefined, ...phases]) {
    button(
      "when-" + (p ?? "always"),
      p ? phaseNames[p] : "Always",
      () =>
        modify((r) => {
          if (p) r.when = p;
          else delete r.when;
          if (p !== "ready") delete r.mark;
        }),
      choice,
      { on: () => reply()?.when === p },
    );
  }
  function channel(key: "require" | "cue", title: string) {
    button(
      key,
      title,
      (v) =>
        modify((r) => {
          const n = Number(v);
          if (!Number.isInteger(n) || n < 0 || n > 16) throw Error("Choose 0 to 16.");
          if (n) r[key] = n;
          else delete r[key];
        }),
      choice,
      {
        kind: "slider",
        slider: { max: () => 16, value: () => reply()?.[key] ?? 0, text: () => String(reply()?.[key] ?? 0) },
      },
    );
  }
  channel("require", "Require signal (0 = none)");
  note("effect", () => "When chosen", choice);
  button(
    "mark",
    () => (reply()?.mark ? "Mark trail after refill" : "Also mark trail"),
    () =>
      modify((r) => {
        if (r.mark) delete r.mark;
        else {
          r.when = "ready";
          r.mark = true;
        }
      }),
    () => choice() && !!actor()?.trail,
    { on: () => !!reply()?.mark },
  );
  note(
    "need-trail",
    () => "Choose a trail sign under Ranger radio to enable this state.",
    () => choice() && (reply()?.when === "marked" || !!reply()?.mark) && !actor()?.trail,
  );
  channel("cue", "Reply event (0 = none)");
  note(
    "targets",
    () => {
      const rules = state().rules?.filter((r) => r.when === "reply" && r.cue === reply()?.cue);
      return rules?.length
        ? "Drives · " + rules.map((r) => "Signal " + r.channel + " " + r.set).join(", ")
        : "Connect event " + reply()?.cue + " under Director rules → Dialogue reply";
    },
    () => choice() && !!reply()?.cue,
  );
  const signature = (s: Studio) => JSON.stringify([s.ranger?.actor?.id, graphOf(s)]);
  async function commit(before: string, after: Beat[]) {
    await change((s) => {
      if (signature(s) !== before) throw Error("Dialogue changed. Reopen it first.");
      s.ranger!.actor!.dialogue = after;
    });
    return signature(state()) === JSON.stringify([actor()?.id, after]);
  }
  async function link(to?: string) {
    const before = signature(state()),
      graph = structuredClone(lines()),
      b = graph.find((b) => b.id === id)!;
    if (to) b.replies[index].to = to;
    else b.replies.splice(index, 1);
    const after = connectedBeats(graph);
    if (after.length < graph.length) {
      pending = { before, after, count: graph.length - after.length };
      go("confirm");
    } else if (await commit(before, after)) go(to ? "choice" : "line");
  }
  button("remove", "Delete reply", () => link(), choice, { tone: "warn" });
  button(
    "prune",
    () => "Remove " + pending?.count + " disconnected lines",
    async () => {
      const p = pending!;
      if (await commit(p.before, p.after)) {
        pending = undefined;
        go("line");
      }
    },
    () => page === "confirm" && !!pending,
    { tone: "warn" },
  );
  note(
    "prune-help",
    () => "This change leaves lines unreachable. Go back to keep them.",
    () => page === "confirm",
  );
  button(
    "link-new",
    "＋ Create linked line",
    async () => {
      const graph = structuredClone(lines()),
        before = signature(state());
      let i = 1;
      while (graph.some((b) => b.id === "line-" + i)) i++;
      const key = "line-" + i;
      graph.find((b) => b.id === id)!.replies[index].to = key;
      graph.push({ id: key, text: "What would you like to know?", replies: [{ say: "Go back.", to: id }] });
      const after = connectedBeats(graph);
      if (after.length < graph.length) {
        pending = { before, after, count: graph.length - after.length };
        go("confirm");
      } else if (await commit(before, after)) select(key);
    },
    () => navigate() && lines().length < maxLines,
    { tone: "primary" },
  );
  for (let i = 0; i < maxLines; i++)
    button(
      "link-" + i,
      () => {
        const b = lines()[i];
        return b ? title(b.id) + " · " + short(spoken(state().ranger!.greeting, actor()!, b)) : "";
      },
      () => link(lines()[i].id),
      () => navigate() && !!lines()[i],
      { on: () => reply()?.to === lines()[i]?.id },
    );
  button("link-end", "End conversation", () => link("end"), navigate);
  note("safe", () => "Private preview · No world effects. Choose a starting state.", testing);
  for (const p of ["first", ...phases] as const) {
    button(
      "start-" + p,
      p === "first" ? "First meeting" : phaseNames[p],
      () => {
        practice = rehearse(actor()!, state().ranger!.greeting, p, testSignals);
        go("play");
      },
      () => testing() && (p !== "marked" || !!actor()?.trail),
    );
  }
  for (let ch = 1; ch <= 16; ch++)
    button(
      "mock-" + ch,
      "Test signal " + ch,
      () => {
        if (!testSignals.delete(ch)) testSignals.add(ch);
        c.add();
      },
      () => testing() && lines().some((b) => b.replies.some((r) => r.require === ch)),
      { on: () => testSignals.has(ch) },
    );
  note("says", () => (practice?.turn ? actor()!.name + " · " + practice.turn.says : "End of conversation"), playing);
  note(
    "result",
    () => practice?.event ?? "",
    () => playing() && !!practice?.event,
  );
  button(
    "hear",
    "Listen",
    () => radio.say(state().ranger!, practice!.turn!.says, "preview"),
    () => playing() && !!practice?.turn,
  );
  for (let i = 0; i <= maxReplies; i++)
    button(
      "answer-" + i,
      () => practice?.turn?.options[i]?.say ?? "",
      () => {
        practice?.choose(i);
        go("play");
      },
      () => playing() && !!practice?.turn?.options[i],
    );
  button("finish", "Change starting state", () => go("try"), playing);
  return { open, close };
}
