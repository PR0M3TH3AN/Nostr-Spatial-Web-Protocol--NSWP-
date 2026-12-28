import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addRoomControls, joinAgain } from "../src/room-controls.js";
import type { Presence } from "../src/presence.js";
import { createControls } from "../src/ui/model.js";

/**
 * Signing in from somebody's card (Follow, pressed signed out) leaves the room and joins it again as who they are now.
 * The card they pressed on is still there after it (room-controls.ts, `backBy`). The room and the people are stand-ins.
 */
const settle = async () => {
  for (let i = 0; i < 12; i++) await Promise.resolve();
};
const any = (o: Record<string, unknown>) => new Proxy(o, { get: (t, k: string) => (k in t ? t[k] : () => null) });
const person = (name: string, c: string) => ({ pubkey: c.repeat(64), name, identity: c.repeat(64), guest: false, look: { light: "#fff" } });
const session = (self: object) => any({ self, members: [], on: () => () => {} });
const ADA = person("Ada", "a");
const BO = person("Bo", "b");

const world = (joins: () => Promise<void> = async () => {}) => {
  const c = createControls({ title: "A world" });
  const said: string[] = [];
  c.onSay((t) => said.push(t));
  let changed: () => void = () => {};
  let here = [ADA, BO];
  const self = { guest: true, name: "guest" };
  const room = {
    session: session(self) as unknown,
    people: () => (room.session ? here : []),
    blocked: () => [],
    blockedElsewhere: 0,
    drawsModels: () => false,
    isMuted: () => false,
    onPerson: () => () => {},
    onChange: (f: () => void) => ((changed = f), () => {}),
    leave: () => ((room.session = null), changed()),
    join: async () => {
      await joins();
      Object.assign(self, { guest: false, name: "Ben" });
      room.session = session(self);
      here = [];
      changed();
    },
  };
  const follows = any({ pubkey: () => "c".repeat(64), allowed: () => false, onChange: () => () => {}, people: any({ isFollowing: () => false }) });
  const kit = addRoomControls(c, any(room) as unknown as Presence, { arrive: "offline", follows: follows as never });
  const rows = () => c.view().sections.flatMap((s) => s.items);
  return { c, said, kit, follow: () => rows().find((i) => i.id === "person-follow")?.label, show: (...who: (typeof ADA)[]) => ((here = who), kit.refresh()) };
};
vi.stubGlobal("location", { origin: "https://world.example", href: "https://world.example/", search: "", pathname: "/", hash: "", hostname: "world.example" });
vi.stubGlobal("addEventListener", () => {});
vi.stubGlobal("fetch", undefined);
beforeEach(() => void vi.useFakeTimers());
afterEach(() => vi.useRealTimers());
afterAll(() => vi.unstubAllGlobals());

describe("somebody's card, after signing in from it", () => {
  const picked = (w: ReturnType<typeof world>) => {
    w.kit.refresh();
    w.c.run(`person-${"a".repeat(12)}`);
  };

  it("is there again once the room is joined as who they are, however late the others come into sight", async () => {
    const w = world();
    picked(w);
    await settle();
    expect(w.follow()).toBe("Follow Ada");
    expect(await w.kit.rejoinAsSignedIn()).toBe(true);
    expect(w.follow()).toBeUndefined();
    w.show(BO);
    expect(w.follow()).toBeUndefined();
    await vi.advanceTimersByTimeAsync(5000);
    w.show(BO, ADA);
    expect(w.follow()).toBe("Follow Ada");
    // Seen again: from then on, somebody who leaves is let go as before.
    w.show(BO);
    w.show(BO, ADA);
    expect(w.follow()).toBeUndefined();
  });

  it("doesn't come back by itself long after, nor over somebody chosen since", async () => {
    const late = world();
    picked(late);
    await settle();
    await late.kit.rejoinAsSignedIn();
    await vi.advanceTimersByTimeAsync(21_000);
    late.show(BO);
    late.show(BO, ADA);
    expect(late.follow()).toBeUndefined();

    const other = world();
    picked(other);
    await settle();
    await other.kit.rejoinAsSignedIn();
    other.show(BO);
    other.c.run(`person-${"b".repeat(12)}`);
    await settle();
    other.show(BO, ADA);
    expect(other.follow()).toBe("Follow Bo");
  });
});

describe("who the room sees now, said as it is joined again", () => {
  const steps = (over: boolean, mic = true) => {
    const said: string[] = [];
    return { said, stopWatching: () => {}, microphone: async () => mic, tell: (t: string) => void said.push(t), quiet: () => over };
  };
  const room = (micOn: boolean) => {
    const r = { session: { self: { guest: false, name: "Cara" } } as unknown, micOn, roomName: null, roomPrivate: false, leave: () => {}, join: async () => {} };
    return r as unknown as Parameters<typeof joinAgain>[0];
  };

  it("doesn't cover what came of the press they signed in for, but a microphone that is off now is said", async () => {
    const [plain, over, off] = [steps(false), steps(true), steps(true, false)];
    await joinAgain(room(false), plain);
    await joinAgain(room(false), over);
    await joinAgain(room(true), off);
    expect(plain.said).toEqual(["The room sees you as Cara now."]);
    expect(over.said).toEqual([]);
    expect(off.said[0]).toMatch(/Your microphone is off now/);
  });
});
