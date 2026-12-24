import { describe, expect, it } from "vitest";
import { createChatBox, readersOf } from "../src/ui/chat-box.js";
import { createControls } from "../src/ui/model.js";

/** The chat panel's one box: what is typed waits with whoever would have read it, and goes to nobody else. */
const panel = () => {
  const controls = createControls({ title: "A world" });
  let typist: string | null = "me";
  const box = createChatBox(() => typist, controls);
  let field = "";
  return {
    controls,
    box,
    signIn: (key: string | null) => void (typist = key),
    type: (words: string) => void (field = words),
    to: (side: "room" | "feed" | "letters") => (field = box.turn(readersOf(controls, side), field)),
    letters: (key?: string, name = "Ada") => controls.letters.attach({ with: name, ...(key ? { key } : {}), lines: () => [], send: async () => ({ ok: true, said: "" }) }),
    feed: () => controls.feed.attach({ who: "Me", marked: "", send: async () => ({ ok: true, said: "" }), load: async () => [] } as never),
  };
};

describe("the chat panel's box", () => {
  it("gives each side its own words", () => {
    const p = panel();
    p.controls.chat.attach(() => null);
    p.feed();
    p.letters("ada");
    p.to("letters");
    p.type("only for you");
    expect(p.to("feed")).toBe("");
    p.type("for everyone");
    expect(p.to("room")).toBe("");
    expect(p.to("letters")).toBe("only for you");
    expect(p.to("feed")).toBe("for everyone");
    // Emptied by a sending: it isn't back the next time.
    p.type("");
    p.to("room");
    expect(p.to("feed")).toBe("");
  });

  it("tells two people of one name apart, and has the words again for the one they were for", () => {
    const p = panel();
    p.letters("one");
    p.to("letters");
    p.type("for the first");
    p.letters("two");
    expect(p.to("letters")).toBe("");
    p.controls.letters.detach();
    p.to("room");
    p.letters("one");
    expect(p.to("letters")).toBe("for the first");
  });

  it("forgets the words for a conversation that doesn't say which it is, for a feed that went and for a room that was left", () => {
    const p = panel();
    p.letters();
    p.to("letters");
    p.type("a");
    p.letters();
    expect(p.to("letters")).toBe("");
    p.feed();
    p.to("feed");
    p.type("b");
    p.feed();
    expect(p.to("feed")).toBe("");
    p.controls.chat.attach(() => null);
    p.to("room");
    p.type("c");
    p.controls.chat.detach();
    p.controls.chat.attach(() => null);
    expect(p.to("room")).toBe("");
  });

  it("forgets all of it as somebody signs in or out", () => {
    const p = panel();
    p.letters("ada");
    p.to("letters");
    p.type("mine");
    p.to("room");
    expect(p.box.anotherTypist()).toBe(false);
    p.signIn(null);
    expect(p.box.anotherTypist()).toBe(true);
    expect(p.box.anotherTypist()).toBe(false);
    expect(p.to("letters")).toBe("");
  });
});
