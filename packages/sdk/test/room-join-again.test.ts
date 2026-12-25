// Signing in or out without a reload changes who the room sees: the room is left and joined again as whoever signs for
// them now (room-controls.ts, `joinAgain`; a page asks with `addRoomControls(...).rejoinAsSignedIn()`, as BitPortal
// does after its own sign-in in place). The microphone that was on comes back on.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { joinAgain, type RoomToJoinAgain } from "../src/room-controls.js";

/** A room stand-in: in `name` (null for the open room), private or not, the microphone on or off, joined as `as`. */
function room(o: { name?: string | null; private?: boolean; mic?: boolean; as?: string | null; joins?: "fail" }) {
  const order: string[] = [];
  let self: { guest: boolean; name: string } | null = { guest: true, name: "guest" };
  const r = {
    order,
    as: o.as ?? null,
    get session() {
      return (self ? { self } : null) as RoomToJoinAgain["session"];
    },
    micOn: !!o.mic,
    roomName: o.name ?? null,
    roomPrivate: !!o.private,
    leave: vi.fn(() => {
      order.push("leave");
      self = null;
      r.micOn = false;
    }),
    join: vi.fn(async (name: string | null, options?: { open?: boolean }) => {
      order.push(`join ${name ?? "open"}${options?.open ? " open" : ""}`);
      if (o.joins === "fail") throw new Error("no relays");
      self = r.as ? { guest: false, name: r.as } : { guest: true, name: "guest" };
    }),
  };
  return r;
}

function steps(micAllowed = true) {
  const order: string[] = [];
  const said: string[] = [];
  return {
    order,
    said,
    stopWatching: vi.fn(() => void order.push("stop watching")),
    microphone: vi.fn(async () => {
      order.push("microphone");
      return micAllowed;
    }),
    tell: (words: string) => void said.push(words),
  };
}

describe("joining the room again as whoever signs for them now", () => {
  it("turns the microphone back on when it was on, after joining, and says who the room sees", async () => {
    const r = room({ mic: true, as: "Ada" });
    const s = steps();
    expect(await joinAgain(r, s)).toBe(true);
    expect(s.microphone).toHaveBeenCalledTimes(1);
    expect(r.order).toEqual(["leave", "join open"]);
    expect(s.order).toEqual(["stop watching", "microphone"]);
    expect(s.said).toEqual(["The room sees you as Ada now."]);
  });

  it("lets go of what they watched and leaves before joining, and opens the microphone only once joined", async () => {
    const order: string[] = [];
    const r = room({ mic: true, as: "Ada" });
    r.leave.mockImplementation(() => void order.push("leave"));
    r.join.mockImplementation(async () => void order.push("join"));
    const s = steps();
    s.stopWatching.mockImplementation(() => void order.push("stop watching"));
    s.microphone.mockImplementation(async () => (order.push("microphone"), true));
    await joinAgain(r, s);
    expect(order).toEqual(["stop watching", "leave", "join", "microphone"]);
  });

  it("leaves the microphone off when it was off", async () => {
    const r = room({ mic: false, as: "Ada" });
    const s = steps();
    expect(await joinAgain(r, s)).toBe(true);
    expect(s.microphone).not.toHaveBeenCalled();
    expect(s.said).toEqual(["The room sees you as Ada now."]);
  });

  it("says so, one press away, when the browser doesn't give the microphone back", async () => {
    const r = room({ mic: true, as: "Ada" });
    const s = steps(false);
    expect(await joinAgain(r, s)).toBe(true);
    expect(s.said).toEqual(["The room sees you as Ada now. Your microphone is off now: the browser didn't allow it. Mic, beside Leave, turns it on."]);
  });

  it("joins the same room: a private one by its name, the open one as open", async () => {
    const priv = room({ name: "book-club", private: true });
    await joinAgain(priv, steps());
    expect(priv.join).toHaveBeenCalledWith("book-club", {});
    const lobby = room({ name: "lobby-2" });
    await joinAgain(lobby, steps());
    expect(lobby.join).toHaveBeenCalledWith("lobby-2", { open: true });
    const open = room({});
    await joinAgain(open, steps());
    expect(open.join).toHaveBeenCalledWith(null, {});
  });

  it("says a guest when signing out", async () => {
    const s = steps();
    await joinAgain(room({ as: null }), s);
    expect(s.said).toEqual(["The room sees a guest now."]);
  });

  it("says only signed-in people talk there, and asks for no microphone, when signing out of such a room", async () => {
    const s = steps(false);
    expect(await joinAgain(Object.assign(room({ mic: true, as: null }), { mayTalk: false }), s)).toBe(true);
    expect(s.microphone).not.toHaveBeenCalled();
    expect(s.said).toEqual(["The room sees a guest now. Guests can visit and look here, but not talk."]);
  });

  it("does nothing outside a room, and says plainly when joining again fails", async () => {
    const r = room({ mic: true, as: "Ada" });
    r.leave();
    r.order.length = 0;
    const s = steps();
    expect(await joinAgain(r, s)).toBe(false);
    expect(r.order).toEqual([]);
    expect(s.said).toEqual([]);
    const failing = room({ mic: true, joins: "fail" });
    const f = steps();
    expect(await joinAgain(failing, f)).toBe(false);
    expect(f.microphone).not.toHaveBeenCalled();
    expect(f.said).toEqual(["You left the room, and joining it again didn't work. Join it again from here."]);
  });

  it("is the one way the kit does it: by itself when the world's signer changes, and when a page asks", () => {
    const src = readFileSync(join(import.meta.dirname, "../src/room-controls.ts"), "utf8");
    expect(src.match(/joinAgain\(presence,/g)).toHaveLength(1);
    expect(src).toMatch(/worldSigner\(\)\.onChange\(\(\) => void asWhoTheyAre\(\)\);/);
    expect(src).toMatch(/rejoinAsSignedIn: \(\) => asWhoTheyAre\(true\),/);
  });
});
