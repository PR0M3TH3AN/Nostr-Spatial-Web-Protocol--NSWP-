import { describe, expect, it } from "vitest";
import { BAR_FIRST, barInOrder, createControls } from "../src/ui/model.js";

// One order for the bar in every world and under every client (docs/backlog/one-dart-gun-everywhere.md): the place's own
// leading keys (the main place, Home, Join), then what is in the hand does (Fire, Reload), then the rest. The owner saw
// Fire on 1 in The Gallery and Home on 1 in Cyberspace.
describe("the bar's one order", () => {
  const world = (held: boolean) => {
    const c = createControls({ title: "A world" });
    // Added in the order a world's page adds them: the hand's first, as item-controls does when a thing is taken up.
    if (held) {
      c.add({ id: "item-use", section: "bag", label: "Fire", hotbar: true, lead: true, act: () => {} });
      c.add({ id: "item-second", section: "bag", label: "Reload", hotbar: true, lead: true, act: () => {} });
    }
    c.add({ id: "room-join", section: "room", label: "Join the room", short: "Join", hotbar: true, act: () => {} });
    c.add({ id: "vr", section: "view", label: "Enter VR", hotbar: true, act: () => {} });
    c.add({ id: "home", section: "travel", label: "Go home", short: "Home", hotbar: true, act: () => {} });
    c.add({ id: "main", section: "travel", label: "Go to Cyberspace", short: "Cyberspace", hotbar: true, act: () => {} });
    c.add({ id: "kept-thing", section: "bag", label: "The dart blaster", kept: true, act: () => {} });
    return c.view().hotbar.map((i) => [i.id, i.key]);
  };

  it("leads with the main place, Home and Join, then the hand's keys, then the rest, then what is kept", () => {
    expect(world(true)).toEqual([["main", "1"], ["home", "2"], ["room-join", "3"], ["item-use", "4"], ["item-second", "5"], ["vr", "6"], ["kept-thing", "7"]]);
  });

  it("is the same with nothing in hand, the hand's keys simply absent", () => {
    expect(world(false)).toEqual([["main", "1"], ["home", "2"], ["room-join", "3"], ["vr", "4"], ["kept-thing", "5"]]);
  });

  it("keeps the leading keys in their own order whatever order they were added in, and a led key never leads them", () => {
    expect(BAR_FIRST).toEqual(["main", "home", "go-home", "room-join", "room-mic"]);
    const keys = [{ id: "x" }, { id: "room-join" }, { id: "item-use", lead: true }, { id: "home" }, { id: "main", lead: true }];
    expect(barInOrder(keys).map((k) => k.id)).toEqual(["home", "room-join", "item-use", "main", "x"]);
  });

  it("puts the microphone beside Leave while the visitor is in the room, ahead of the hand's keys", () => {
    const keys = [{ id: "item-use", lead: true }, { id: "room-mic" }, { id: "room-join" }, { id: "home" }];
    expect(barInOrder(keys).map((k) => k.id)).toEqual(["home", "room-join", "room-mic", "item-use"]);
  });
});
