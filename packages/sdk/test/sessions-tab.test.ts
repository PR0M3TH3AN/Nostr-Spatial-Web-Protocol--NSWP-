import { describe, expect, it, vi } from "vitest";
import { SESSION_LIMITS } from "@nswp/core";
import { createControls } from "../src/ui/model.js";
import { addSessionsControls } from "../src/sessions-tab.js";
import type { Session, Sessions, SessionsState } from "../src/sessions.js";

/** The Sessions tab (sessions-tab.ts), drawn from a stand-in for the relay's reading: what it lists, and the panel it puts up. */
const KEY = "b".repeat(64);
const ME = "d".repeat(64);
const NOW = 10_000;
let thread: import("@nswp/core").Message[] = [];
const line = (id: string, from: string, at: number, text: string, replyTo?: string) => ({ id: id.repeat(64), from, to: [from === KEY ? ME : KEY], text, at, ...(replyTo ? { replyTo: replyTo.repeat(64) } : {}) });
const standIn = (o: { state?: SessionsState; sessions?: Session[] } = {}) => {
  let state = o.state ?? "ready";
  const watchers = new Set<() => void>();
  const s: Sessions & { set(next: SessionsState): void; sessionsNow: Session[] } = {
    url: "wss://192.168.1.20:4300/sessions-relay",
    sessionsNow: o.sessions ?? [],
    state: () => state,
    sessions: () => s.sessionsNow,
    thread: () => thread,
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
    // He asked two things; it answered the second, then the first.
    thread = [line("a", ME, NOW - 60, "Make the door wider."), line("b", ME, NOW - 50, "And lighter."), line("c", KEY, NOW - 40, "Lighter: done.", "b"), line("e", KEY, NOW - 30, "Done: the door is wider.", "a")];
    const s = standIn({ sessions: [{ key: KEY, name: "grove-door", folder: "/home/owner/worlds/grove", branch: "wider-door", started: NOW - 300, at: NOW - 30, unread: 2 }] });
    addSessionsControls(controls, { sessions: s, pubkey: () => ME, now: () => NOW * 1000 });
    expect(s.start).toHaveBeenCalledTimes(1);
    const items = tab(controls)!.items;
    expect(items.map((i) => i.label)).toEqual(["grove-door (wider-door), started 5 min ago, 2 new"]);
    expect(controls.run(items[0]!.id)).toBe(true);
    await new Promise((ok) => setTimeout(ok, 0));
    const letters = controls.view().letters;
    expect(letters.ready).toBe(true);
    // The row isn't a switch (drawn "Off", it read as the session being off): the open thread says so in its words.
    const row = tab(controls)!.items[0]!;
    expect(row.on).toBeNull();
    expect(row.label).toBe("grove-door (wider-door), started 5 min ago, 2 new, open");
    expect(letters.title).toBe("grove-door, a session");
    expect(letters.limit).toBe(SESSION_LIMITS.chars);
    expect(letters.lead).toContain("/home/owner/worlds/grove on wider-door");
    expect(letters.lead).toContain("Last started 5 min ago.");
    expect(letters.lead).not.toContain("Not answered");
    // Each reply under what it answers.
    expect(letters.lines.map((l) => [l.who, l.text, l.mine])).toEqual([
      ["You", "Make the door wider.", true],
      ["grove-door", "Done: the door is wider.", false],
      ["You", "And lighter.", true],
      ["grove-door", "Lighter: done.", false],
    ]);
    // What is written goes to that session, whole, up to a session's length.
    expect(controls.letters.send("x".repeat(3000))).toBeNull();
    expect(s.send).toHaveBeenCalledWith(KEY, "x".repeat(3000));
  });

  it("says when his last message hasn't been answered after a few minutes, and draws again when one crosses that", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      let now = NOW;
      thread = [line("a", ME, NOW - 100, "Are you there?")];
      const controls = createControls({ title: "The Grove" });
      const s = standIn({ sessions: [{ key: KEY, name: "grove-door", folder: "/w", branch: "", started: NOW - 400, at: NOW - 100, unread: 0 }] });
      addSessionsControls(controls, { sessions: s, pubkey: () => ME, now: () => now * 1000 });
      expect(tab(controls)!.items[0]!.label).toBe("grove-door, started 6 min ago");
      const told = vi.fn();
      controls.subscribe(told);
      now = NOW + 79;
      await vi.advanceTimersByTimeAsync(79_000);
      expect(told).not.toHaveBeenCalled();
      now = NOW + 100;
      await vi.advanceTimersByTimeAsync(2_000);
      // The panel and the menu are told to draw again at the moment it crosses, with nothing else happening.
      expect(told).toHaveBeenCalled();
      expect(tab(controls)!.items[0]!.label).toBe("grove-door, started 8 min ago, not answered yet");
      expect(controls.run(tab(controls)!.items[0]!.id)).toBe(true);
      await vi.advanceTimersByTimeAsync(0);
      expect(controls.view().letters.lead).toContain("Not answered yet: is the session past its first prompt?");
    } finally {
      vi.useRealTimers();
    }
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
