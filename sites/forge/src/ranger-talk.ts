import { checkConversation, DialogueRunner, memoryStore, type Conversation, type Option } from "nswp-sdk/dialogue";
import type { StationActor } from "./ranger.js";
import { stationGraph, spoken, type Phase, type Reply } from "./station-graph.js";

export function stationTalk(a: StationActor, greeting: string): Conversation {
  const phase = (is: string) => ({ state: { thing: "station", key: "phase", is } });
  const graph = a.dialogue ?? stationGraph();
  const conversation: Conversation = { id: "ranger-" + a.id, speaker: a.name, start: "hello", nodes: {} };
  const scenes: string[] = [];
  for (const beat of graph) {
    const basic = spoken(greeting, a, beat);
    const says = (["marked", "ready", "return"] as const).flatMap((p) => {
      const text = spoken(greeting, a, beat, p);
      return text === basic ? [] : [{ when: [phase(p)], text }];
    });
    const options: Option[] = beat.replies.map((r, i) => {
      // Keep links in the graph for validation and reattachment, but hide
      // marker actions while this station has no linked sign.
      const when = r.when ? [phase(r.mark && !a.trail ? "unlinked" : r.when)] : [];
      if (r.require) when.push({ state: { thing: "station", key: "signal-" + r.require, is: "on" } });
      const play = a.dialogue ? "answer-" + beat.id + "-" + i : r.mark ? "reveal-trail" : undefined;
      if (play) scenes.push(play);
      return { say: r.say, to: r.to, ...(when.length ? { when } : {}), ...(play ? { do: [{ play }] } : {}) };
    });
    if (options.length && options.every((o) => o.when)) options.push({ say: "Goodbye.", to: "end" });
    conversation.nodes[beat.id] = { says: says.length ? [...says, { text: basic }] : basic, options };
  }
  const errors = checkConversation(conversation, { things: ["station"], scenes });
  if (errors.length) throw Error(errors.join(", "));
  return conversation;
}

// Recheck the world on selection. An option might have been drawn before a teleport or a mode switch.
export function trailChoice(near: () => boolean, refilled: () => boolean, reveal: () => void) {
  let accepted = false;
  return {
    phase: () => (accepted ? "marked" : near() && refilled() ? "ready" : "return"),
    play(scene: string) {
      if (scene !== "reveal-trail" || accepted || !near() || !refilled()) return;
      accepted = true;
      reveal();
    },
    restore(value:boolean) { accepted = value; },
    get accepted() {
      return accepted;
    },
  };
}

// Only generated scene IDs are callable. Recheck the live station after the
// player answers, since an open menu may be older than the current signal.
export function stationHost(
  actor: StationActor,
  near: () => boolean,
  greeted: () => boolean,
  trail: ReturnType<typeof trailChoice>,
  active: (ch: number) => boolean,
  emit: (cue: number) => void,
) {
  const actions = new Map<string, Reply>();
  for (const b of actor.dialogue ?? []) b.replies.forEach((r, i) => actions.set("answer-" + b.id + "-" + i, r));
  const phase = () => (greeted() ? trail.phase() : "first");
  return {
    state(thing: string, key: string) {
      if (thing !== "station") return;
      if (key === "phase") return phase();
      if (key.startsWith("signal-")) return active(Number(key.slice(7))) ? "on" : "off";
    },
    play(scene: string) {
      if (!near()) return;
      if (actor.trail && !actor.dialogue && scene === "reveal-trail") return trail.play(scene);
      const reply = actions.get(scene);
      if (!reply || (reply.when && reply.when !== phase()) || (reply.require && !active(reply.require))) return;
      if (reply.mark) {
        if (!actor.trail || trail.accepted) return;
        trail.play("reveal-trail");
        if (!trail.accepted) return;
      }
      if (reply.cue) emit(reply.cue);
    },
  };
}

// A rehearsal uses the same runner with no reference to the scene or kit.
export function rehearse(actor: StationActor, greeting: string, start: Phase | "first", signals: ReadonlySet<number>) {
  let greeted = start !== "first",
    event = "";
  const trail = trailChoice(
    () => true,
    () => start === "ready" || (!!actor.trail && start === "marked"),
    () => {
      event = "Trail → " + actor.trail;
    },
  );
  if (start === "marked") trail.play("reveal-trail");
  const host = stationHost(
    actor,
    () => true,
    () => greeted,
    trail,
    (ch) => signals.has(ch),
    (cue) => {
      event += (event ? " · " : "") + "Reply event " + cue;
    },
  );
  const runner = new DialogueRunner(stationTalk(actor, greeting), {
    ...host,
    world: "rehearsal",
    visitor: "author",
    store: memoryStore(),
    say: () => {
      greeted = true;
    },
  });
  event = "";
  let turn: ReturnType<typeof runner.choose> = runner.open();
  return {
    get turn() {
      return turn;
    },
    get event() {
      return event;
    },
    choose(i: number) {
      event = "";
      turn = runner.choose(i);
    },
  };
}
