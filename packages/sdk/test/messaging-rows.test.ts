/** The Messages tab's conversation rows (messaging.ts), drawn from a stand-in for the visitor's messages. */
import { describe, expect, it, vi } from "vitest";
import type { Message } from "@nswp/core";
import { createControls } from "../src/ui/model.js";
import { addMessagingControls } from "../src/messaging.js";
import type { Conversation, Messages } from "../src/messages.js";
import type { Profiles } from "../src/profiles.js";

const ME = "d".repeat(64);
const JUNIPER = "a".repeat(64);
const ROOK = "b".repeat(64);
const said = (from: string, text: string, at: number): Message => ({ id: `${from.slice(0, 4)}${at}`.padEnd(64, "0"), from, to: [from === ME ? JUNIPER : ME], text, at });

const standIn = (conversations: Conversation[]): Messages => ({
  state: () => "ready",
  inbox: () => ["wss://relay.example"],
  offered: () => [],
  load: vi.fn(async () => {}),
  setUp: vi.fn(async () => ({ ok: true, said: "" })),
  conversations: () => conversations,
  thread: (peer) => conversations.filter((c) => c.with === peer).map((c) => c.last),
  send: vi.fn(async () => ({ ok: true, said: "" })),
  seen: vi.fn(),
  unread: () => conversations.reduce((n, c) => n + c.unread, 0),
  onChange: () => () => {},
  onNew: () => () => {},
});
const profiles = { get: (pubkey: string) => (pubkey === JUNIPER ? { name: "Juniper" } : pubkey === ROOK ? { name: "Rook" } : null), fetch: vi.fn(async () => {}), onChange: () => () => {} } as unknown as Profiles;

describe("the Messages tab's conversations", () => {
  it("are rows, not switches: none says Off, and the one that is up says open", async () => {
    const controls = createControls({ title: "The Grove" });
    const m = standIn([
      { with: JUNIPER, last: said(JUNIPER, "See you by the lanterns.", 100), unread: 2, known: true },
      { with: ROOK, last: said(ROOK, "Thanks!", 90), unread: 0, known: true },
    ]);
    addMessagingControls(controls, { hand: { messages: m, pubkey: () => ME, allowed: () => true, ask: () => "" }, profiles, everyMs: 0 });
    const rows = () => controls.view().sections.find((s) => s.id === "messages")!.items.filter((i) => i.id.startsWith("messages-") && i.id !== "messages-look");
    // Drawn as switches, both drawings wrote "Off" beside a person's name (ui/hud.ts, menu-drawing.ts).
    expect(rows().map((r) => [r.label, r.on])).toEqual([
      ["Juniper, 2 new", null],
      ["Rook", null],
    ]);
    expect(controls.run(rows()[0]!.id)).toBe(true);
    await new Promise((ok) => setTimeout(ok, 0));
    expect(controls.view().letters.ready).toBe(true);
    expect(rows().map((r) => [r.label, r.on])).toEqual([
      ["Juniper, 2 new, open", null],
      ["Rook", null],
    ]);
  });
});
