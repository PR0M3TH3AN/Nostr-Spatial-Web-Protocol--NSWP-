import { describe, expect, it, vi } from "vitest";
import { SESSION_LIMITS } from "@nswp/core";
import { createControls } from "../src/ui/model.js";
import { addSessionsControls } from "../src/sessions-tab.js";
import type { Session, Sessions, SessionsState } from "../src/sessions.js";

/** The Sessions tab (sessions-tab.ts), drawn from a stand-in for the relay's reading: what it lists, and the panel it puts up. */
const KEY = "b".repeat(64);
const standIn = (o: { state?: SessionsState; sessions?: Session[] } = {}) => {
  let state = o.state ?? "ready";
  const watchers = new Set<() => void>();
  const s: Sessions & { set(next: SessionsState): void; sessionsNow: Session[] } = {
    url: "wss://192.168.1.20:4300/sessions-relay",
    sessionsNow: o.sessions ?? [],
    state: () => state,
    sessions: () => s.sessionsNow,
    thread: () => [{ id: "c".repeat(64), from: KEY, to: ["d".repeat(64)], text: "Done: the door is wider.", at: 100 }],
    send: vi.fn(async () => ({ ok: true, said: "" })),
    seen: vi.fn(),
    onChange: (fn) => (watchers.add(fn), () => watchers.delete(fn)),
    start: vi.fn(),
    stop: vi.fn(),
    set(next) {
      state = next;
      for (const fn of watchers) fn();
    },
  };
  return s;
};
const tab = (controls: ReturnType<typeof createControls>) => controls.view().sections.find((x) => x.id === "sessions");

describe("the Sessions tab", () => {
  it("lists each session by name and branch, with what is new, and puts its thread up at a session's length", async () => {
    const controls = createControls({ title: "The Grove" });
    const s = standIn({ sessions: [{ key: KEY, name: "grove-door", folder: "/home/owner/worlds/grove", branch: "wider-door", at: 100, unread: 2 }] });
    addSessionsControls(controls, { sessions: s, pubkey: () => "d".repeat(64) });
    expect(s.start).toHaveBeenCalledTimes(1);
    const items = tab(controls)!.items;
    expect(items.map((i) => i.label)).toEqual(["grove-door (wider-door), 2 new"]);
    expect(controls.run(items[0]!.id)).toBe(true);
    await new Promise((ok) => setTimeout(ok, 0));
    const letters = controls.view().letters;
    expect(letters.ready).toBe(true);
    expect(letters.title).toBe("grove-door, a session");
    expect(letters.limit).toBe(SESSION_LIMITS.chars);
    expect(letters.lead).toContain("/home/owner/worlds/grove on wider-door");
    expect(letters.lines.map((l) => [l.who, l.text, l.mine])).toEqual([["grove-door", "Done: the door is wider.", false]]);
    // What is written goes to that session, whole, up to a session's length.
    expect(controls.letters.send("x".repeat(3000))).toBeNull();
    expect(s.send).toHaveBeenCalledWith(KEY, "x".repeat(3000));
  });

  it("says why there is nothing: signed out, or the signer wouldn't sign in to this relay", async () => {
    const out = createControls({ title: "The Grove" });
    const s1 = standIn();
    addSessionsControls(out, { sessions: s1, pubkey: () => null });
    expect(tab(out)!.note).toContain("Sign in");
    expect(s1.start).not.toHaveBeenCalled();
    const refused = createControls({ title: "The Grove" });
    const s2 = standIn({ state: "refused" });
    addSessionsControls(refused, { sessions: s2, pubkey: () => "d".repeat(64) });
    expect(tab(refused)!.note).toContain("sessions relay on BitLogin's own page");
    expect(tab(refused)!.items.map((i) => i.short)).toEqual(["Again"]);
  });
});
