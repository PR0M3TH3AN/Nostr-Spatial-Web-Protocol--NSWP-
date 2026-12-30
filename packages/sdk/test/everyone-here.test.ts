// "Join everyone here" (room-controls.ts, `room-everyone`): the way from a private room, or an invitation to one, to the
// open room of the place, for good. Leaving alone keeps the invitation. The presence and the menu are the real ones; the
// room's TURN servers are the stand-in that decides how long a join takes.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { createPresence, type Presence } from "../src/presence.js";
import { addRoomControls } from "../src/room-controls.js";
import { RoomSession } from "../src/room.js";
import { createControls, type Controls } from "../src/ui/model.js";

const FRIENDS = "friends-1";
let fails = false;
let p: Presence;
let c: Controls;
let kit: ReturnType<typeof addRoomControls>;
let said: string[] = [];
let joins: (string | null)[] = [];
let here: { origin: string; href: string; pathname: string; search: string; hash: string; hostname: string };

beforeEach(() => {
  vi.useFakeTimers();
  [fails, said, joins] = [false, [], []];
  here = { origin: "https://world.example", href: "", pathname: "/hall/", search: "?day=1", hash: "", hostname: "world.example" };
  vi.stubGlobal("location", here);
  vi.stubGlobal("history", { state: null, replaceState: (_s: unknown, _t: string, to: string) => void (here.hash = new URL(to, here.origin).hash, here.href = new URL(to, here.origin).href) });
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("removeEventListener", () => {});
  vi.stubGlobal("fetch", undefined);
  vi.stubGlobal("RTCPeerConnection", class {});
  vi.stubGlobal("WebSocket", class { close() {} });
  vi.spyOn(THREE.AudioContext, "getContext").mockReturnValue({ state: "running", resume: async () => {}, createGain: () => ({ connect() {} }) } as unknown as AudioContext);
  vi.spyOn(RoomSession.prototype, "askForIce").mockImplementation(() => new Promise<void>((done, no) => void setTimeout(() => (fails ? no(new Error("no way in")) : done()), 1000)));
});
afterEach(() => {
  p.leave();
  kit = undefined as never;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/** Somebody arrives at the world by an address with this behind its `#`. */
const arrive = (hash: string, arriveAs: "asked" | "seen" | "offline" = "asked") => {
  here.hash = hash;
  c = createControls({ title: "A world" });
  c.onSay((t, more) => said.push(more ? `${t} | ${more}` : t));
  p = createPresence({
    scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), rig: new THREE.Group(),
    renderer: { xr: { isPresenting: false, getSession: () => null } }, controllers: [], onChange: () => kit?.refresh(),
  } as unknown as Parameters<typeof createPresence>[0]);
  const join = p.join;
  p.join = (name, o) => (joins.push(name), join(name, o));
  kit = addRoomControls(c, p, { arrive: arriveAs });
};
const rows = () => c.view().sections.find((s) => s.id === "room")!.items.map((i) => i.id);
const row = () => c.view().sections.find((s) => s.id === "room")!.items.find((i) => i.id === "room-everyone");
const press = async (id: string, ms = 1500) => {
  c.run(id);
  await vi.advanceTimersByTimeAsync(ms);
};

describe("Join everyone here", () => {
  it("stands directly beside Join, for somebody asked to a private room, and never on the bar", async () => {
    arrive(`#room=${FRIENDS}`);
    expect(rows().indexOf("room-everyone")).toBe(rows().indexOf("room-join") + 1);
    expect(row()!.label).toBe("Join everyone here");
    await press("room-join");
    expect([p.session?.name, p.roomPrivate]).toEqual([FRIENDS, true]);
    expect(rows().indexOf("room-everyone")).toBe(rows().indexOf("room-join") + 1);
    expect(c.view().hotbar.map((i) => i.id)).not.toContain("room-everyone");
  });

  it("isn't there in the open room, nor where nobody is ever joined", async () => {
    arrive("");
    expect(row()).toBeUndefined();
    await press("room-join");
    expect(p.session).not.toBeNull();
    expect(row()).toBeUndefined();
    p.leave();
    arrive(`#room=${FRIENDS}`, "offline");
    expect(row()).toBeUndefined();
  });

  it("takes them to the open room, the private one out of the address and forgotten: Leave and Join mean the open one", async () => {
    arrive(`#at=stage&room=${FRIENDS}`);
    await press("room-join");
    await press("room-everyone");
    expect([p.session?.name, p.roomPrivate]).toEqual(["lobby", false]);
    expect(here.href).toBe("https://world.example/hall/?day=1#at=stage");
    expect(said.at(-1)).toBe("You're with everyone here now | Others here can see you.");
    expect(row()).toBeUndefined();
    await press("room-join");
    expect(p.session).toBeNull();
    await press("room-join");
    expect(joins).toEqual([FRIENDS, null, null]);
    expect(p.session?.name).toBe("lobby");
  });

  it("is there for somebody who hasn't joined, and for a private room they made here", async () => {
    arrive(`#room=${FRIENDS}`);
    await press("room-everyone");
    expect([joins, p.session?.name, here.hash]).toEqual([[null], "lobby", ""]);
    await press("room-invite");
    expect(p.roomPrivate).toBe(true);
    expect(here.hash).toMatch(/^#room=/);
    await press("room-everyone");
    expect([p.session?.name, p.roomPrivate, here.hash]).toEqual(["lobby", false, ""]);
  });

  it("leaves Leave as it was: the invitation holds, and Join goes back to it", async () => {
    arrive(`#room=${FRIENDS}`);
    await press("room-join");
    await press("room-join");
    expect([p.session, here.hash]).toEqual([null, `#room=${FRIENDS}`]);
    expect(row()).toBeDefined();
    await press("room-join");
    expect(joins).toEqual([FRIENDS, FRIENDS]);
  });

  it("turns their microphone off first, and says so: what was said among friends isn't carried to everyone", async () => {
    arrive(`#room=${FRIENDS}`);
    await press("room-join");
    let on = true;
    await p.setMicrophone({ kind: "audio", stop: () => void (on = false) } as unknown as MediaStreamTrack);
    expect(p.micOn).toBe(true);
    c.run("room-everyone");
    await vi.advanceTimersByTimeAsync(10);
    expect([p.micOn, on, p.session]).toEqual([false, false, null]);
    await vi.advanceTimersByTimeAsync(1500);
    expect([p.micOn, p.session?.name]).toEqual([false, "lobby"]);
    expect(said.at(-1)).toBe("You're with everyone here now | Others here can see you. Your microphone is off: Mic, beside Leave, turns it on.");
  });

  it("keeps its place, faint, while they are on the way, and joins once however often it is pressed", async () => {
    arrive(`#room=${FRIENDS}`);
    await press("room-everyone", 500);
    expect(row()).toMatchObject({ faint: true });
    await press("room-everyone", 100);
    expect(said.at(-1)).toBe("Still joining the room.");
    await vi.advanceTimersByTimeAsync(1500);
    expect(joins).toEqual([null]);
    expect(p.session?.name).toBe("lobby");
  });

  it("says so where the open room can't be joined, and Join still means that one", async () => {
    arrive(`#room=${FRIENDS}`);
    await press("room-join");
    fails = true;
    await press("room-everyone");
    expect(said.at(-1)).toBe("Couldn't join: no way in");
    expect([p.session, here.hash]).toEqual([null, ""]);
    fails = false;
    await press("room-join");
    expect(p.session?.name).toBe("lobby");
  });
});
