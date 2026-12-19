import { describe, expect, it } from "vitest";
import { chatAt, layChat, type Measure } from "../src/menu-drawing.js";
import { createUiLetters, type LettersOptions } from "../src/ui/letters.js";
import { createControls } from "../src/ui/model.js";

/**
 * A suggested next message in a conversation (ui/letters.ts, `suggestion` and `take`): an agent's own suggested next
 * prompt, as Claude Code and Codex show one. Drawn faded where the visitor writes; one press sends it; never sent on
 * its own; nothing drawn where there is none.
 */
const measure: Measure = (text, font) => text.length * 0.55 * Number(/ ([\d.]+)px /.exec(font)![1]);
const flush = () => new Promise((r) => setTimeout(r, 0));

const conversation = (suggest: () => string) => {
  const sent: string[] = [];
  const opts: LettersOptions = {
    with: "grove-door",
    lines: () => [],
    send: async (text) => (sent.push(text), { ok: true, said: "" }),
    suggestion: suggest,
  };
  return { sent, opts };
};

describe("a conversation's suggested next message", () => {
  it("is shown, sent with one press, and not suggested again once taken", async () => {
    let next = "Run the door trial again.";
    const { sent, opts } = conversation(() => next);
    let draws = 0;
    const letters = createUiLetters(() => draws++);
    letters.attach(opts);
    expect(letters.view().suggestion).toBe("Run the door trial again.");
    await flush();
    // Never sent on its own: drawing it, and waiting, send nothing.
    expect(sent).toEqual([]);
    expect(letters.take()).toBeNull();
    await flush();
    expect(sent).toEqual(["Run the door trial again."]);
    expect(letters.view().suggestion).toBe("");
    // The agent suggests something new after its next turn: that one is shown.
    next = "Open a PR.";
    expect(letters.view().suggestion).toBe("Open a PR.");
    expect(draws).toBeGreaterThan(0);
  });

  it("with none, nothing is drawn and a press for it does nothing", async () => {
    for (const suggest of [undefined, () => "", () => "   "]) {
      const { sent, opts } = conversation(suggest ?? (() => ""));
      if (!suggest) delete opts.suggestion;
      const letters = createUiLetters(() => {});
      letters.attach(opts);
      expect(letters.view().suggestion).toBe("");
      expect(letters.take()).toBeNull();
      await flush();
      expect(sent).toEqual([]);
    }
    const letters = createUiLetters(() => {});
    expect(letters.view().suggestion).toBe("");
    expect(letters.take()).toBeNull();
  });

  it("is cut to the conversation's length, and a suggestion that throws is none", () => {
    const { opts } = conversation(() => "x".repeat(3000));
    const letters = createUiLetters(() => {});
    letters.attach({ ...opts, limit: 2000 });
    expect(letters.view().suggestion.length).toBe(2000);
    letters.attach({
      ...opts,
      suggestion: () => {
        throw new Error("the host went away");
      },
    });
    expect(letters.view().suggestion).toBe("");
  });

  it("in the headset's panel: faded in the box, and \"Send it\" beside it sends it with one press", () => {
    const c = createControls({ title: "A world" });
    const { opts } = conversation(() => "Run the door trial again, then tell me what failed and why, in a line or two.");
    c.letters.attach(opts);
    const L = layChat(c.view(), "letters", { measure, height: 600 });
    expect(L.suggested).toBe(true);
    expect(L.send.id).toBe("chat-suggestion");
    expect(L.send.lines).toEqual(["Send it"]);
    // As much as fits on the box's line, cut where it must be.
    const shown = L.write.lines![0]!;
    expect(shown.endsWith("…")).toBe(true);
    expect("Run the door trial again, then tell me what failed and why, in a line or two.".startsWith(shown.slice(0, -1))).toBe(true);
    // The box still asks for other words; the button is the one press.
    expect(L.write.id).toBe("chat-write");
    expect(chatAt(L, L.send.x + L.send.w / 2, L.send.y + L.send.h / 2)).toBe("chat-suggestion");
    expect(chatAt(L, L.write.x + 5, L.write.y + L.write.h / 2)).toBe("chat-write");
  });

  it("in the headset's panel with none: the box and its button as ever", () => {
    const c = createControls({ title: "A world" });
    c.letters.attach(conversation(() => "").opts);
    const L = layChat(c.view(), "letters", { measure, height: 600 });
    expect(L.suggested).toBe(false);
    expect(L.send.id).toBe("chat-write");
    expect(L.send.lines).toEqual(["Send"]);
    expect(L.write.lines![0]).toMatch(/^Write to .+…, privately$/);
    // With room for the name, the box still identifies the recipient.
    const roomy = layChat(c.view(), "letters", { measure: (text, f) => measure(text, f) * 0.8, height: 600 });
    expect(roomy.write.lines).toEqual(["Write to grove-door, privately"]);
  });

  it("uses seconds for recent replies just like the flat conversation", () => {
    const c = createControls({ title: "A world" });
    const at = Math.floor(Date.now() / 1000) - 330;
    c.letters.attach({ ...conversation(() => "").opts, lines: () => [{ key: "one", mine: false, who: "Agent", text: "Done", at, state: "out" }] });
    expect(layChat(c.view(), "letters", { measure, height: 520 }).lines[0]?.small).toBe("5 min ago");
  });

  it("keeps long private thread names clear of Close and Send on a headset", () => {
    const c = createControls({ title: "A world" });
    c.chat.attach(() => null);
    c.letters.attach({ ...conversation(() => "").opts, with: "A session on the laptop " + "🎧".repeat(60) });
    const v = c.view();
    for (const feed of [false, true]) {
      const L = layChat({ ...v, feed: { ...v.feed, ready: feed } }, "letters", { measure, height: 520 });
      expect(L.tabs).toHaveLength(feed ? 3 : 2);
      const letters = L.tabs.find(t => t.id === "chat-tab:letters")!;
      expect(letters.lines![0]).toMatch(/…$/);
      for (const t of L.tabs) {
        expect(t.x + t.w).toBeLessThan(L.close.x);
        expect(chatAt(L, t.x + t.w / 2, t.y + t.h / 2)).toBe(t.id);
      }
      expect(chatAt(L, L.close.x + 1, L.close.y + 15)).toBe("chat-close");
      expect(chatAt(L, L.close.x + 15, L.close.y + 15)).toBe("chat-close");
      expect(L.write.lines![0]).toMatch(/^Write to .+…, privately$/);
      expect(measure(L.write.lines![0]!, "500 16px sans-serif")).toBeLessThanOrEqual(L.write.w - 22);
      expect(L.write.x + L.write.w).toBeLessThan(L.send.x);
    }
  });
});
