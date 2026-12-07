// A world's jukebox channel (sites/shared/jukebox-channel.ts, `WorldKit.jukeboxChannel`): the same object for as long as
// the room is the same, so a world gives it to `Jukebox.setChannel` only when it changes; a new one for a new room;
// null out of one.
import { describe, expect, it } from "vitest";
import { keptJukeboxChannel, type JukeboxRoom } from "../../../sites/shared/jukebox-channel.js";

const aRoom = (pubkey: string): JukeboxRoom => ({
  self: { pubkey },
  joinedSince: 1_700_000_000,
  members: [],
  tellJuke: () => {},
  on: () => () => {},
});

describe("a world's jukebox channel", () => {
  it("is the same object for the same room, asked again and again", () => {
    const room = aRoom("a".repeat(64));
    const get = keptJukeboxChannel(() => room);
    const first = get();
    expect(first).not.toBeNull();
    for (let i = 0; i < 5; i++) expect(get()).toBe(first);
    expect(first!.me()).toBe("a".repeat(64));
  });
  it("is a new one for a new room, and null out of one", () => {
    let room: JukeboxRoom | null = aRoom("a".repeat(64));
    const get = keptJukeboxChannel(() => room);
    const first = get();
    room = aRoom("b".repeat(64));
    const second = get();
    expect(second).not.toBe(first);
    expect(second!.me()).toBe("b".repeat(64));
    expect(get()).toBe(second);
    room = null;
    expect(get()).toBeNull();
    // Back in a room after none: a fresh one.
    room = aRoom("b".repeat(64));
    expect(get()).not.toBe(second);
  });
});
