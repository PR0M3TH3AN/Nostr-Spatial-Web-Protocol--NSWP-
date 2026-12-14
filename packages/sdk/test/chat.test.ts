import { beforeEach, describe, expect, it } from "vitest";
import { CHAT_LIMITS } from "@nswp/core";
import { chatParts, createUiChat, onChatChange, resetChat, setShowsChat, showsChat, wrapWords } from "../src/ui/chat.js";
import { createControls, STANDARD_ORDER } from "../src/ui/model.js";
import { arriveWith, currentSettings, resetSettings } from "../src/settings.js";

beforeEach(() => {
  resetSettings();
  resetChat();
});

describe("seeing what people write", () => {
  it("is on until the visitor says otherwise, and goes on with them", () => {
    expect(showsChat()).toBe(true);
    expect(currentSettings().chat).toBe(true);
  });

  it("begins as they arrived", () => {
    arriveWith({ chat: false });
    expect(showsChat()).toBe(false);
    expect(currentSettings().chat).toBe(false);
  });

  it("is theirs to turn off, and whoever draws words hears of it", () => {
    let told = 0;
    onChatChange(() => told++);
    setShowsChat(false);
    expect(showsChat()).toBe(false);
    expect(currentSettings().chat).toBe(false);
    expect(told).toBe(1);
  });
});

describe("the lines the controls hold", () => {
  const made = () => {
    let changes = 0;
    const sent: string[] = [];
    const chat = createUiChat(() => changes++);
    return { chat, sent, changes: () => changes };
  };

  it("has nowhere to write until a room is joined", () => {
    const { chat } = made();
    expect(chat.view().ready).toBe(false);
    expect(chat.send("hello")).toMatch(/join the room/);
    chat.add({ who: "Alice", text: "hello" });
    expect(chat.view().lines).toEqual([]);
  });

  it("says whether they have company in the room, as the room tells it, chat shown or not", () => {
    const chat = createUiChat(() => {});
    expect(chat.view().company).toBe(false);
    let others = 0;
    chat.attach(() => null, { company: () => others > 0 });
    expect(chat.view().company).toBe(false);
    others = 1;
    expect(chat.view().company).toBe(true);
    setShowsChat(false);
    expect(chat.view().ready).toBe(false);
    expect(chat.view().company).toBe(true);
    setShowsChat(true);
    chat.detach();
    expect(chat.view().company).toBe(false);
    // A room that says nothing of it is company, as before.
    chat.attach(() => null);
    expect(chat.view().company).toBe(true);
  });
  it("says what the visitor wrote, and passes back why it couldn't", () => {
    const { chat, sent } = made();
    let trouble: string | null = null;
    chat.attach((text) => {
      sent.push(text);
      return trouble;
    });
    expect(chat.view().ready).toBe(true);
    expect(chat.send("hello")).toBeNull();
    trouble = "Wait a moment.";
    expect(chat.send("again")).toBe("Wait a moment.");
    // Nothing to say is not said, and is nobody's trouble.
    expect(chat.send("   ")).toBeNull();
    expect(sent).toEqual(["hello", "again"]);
  });

  it("keeps lines as text, cleaned, and counts the ones not yet looked at", () => {
    const { chat, changes } = made();
    chat.attach(() => null);
    const before = changes();
    chat.add({ who: "Alice", text: "  hello\nthere  ", id: "0a1b2c3d" });
    chat.add({ who: "Me", text: "hi", mine: true });
    chat.add({ note: true, text: "Bob is here." });
    chat.add({ who: "Bob", text: "   " });
    const view = chat.view();
    expect(view.lines.map((l) => [l.who, l.text, l.mine, l.note])).toEqual([
      ["Alice", "hello there", false, false],
      ["Me", "hi", true, false],
      ["", "Bob is here.", false, true],
    ]);
    expect(new Set(view.lines.map((l) => l.key)).size).toBe(3);
    expect(view.unread).toBe(1);
    expect(changes()).toBe(before + 3);
    chat.seen();
    expect(chat.view().unread).toBe(0);
    expect(chat.view().version).toBeGreaterThan(view.version);
  });

  it("keeps no more than the limit, the newest", () => {
    const { chat } = made();
    chat.attach(() => null);
    for (let i = 0; i < CHAT_LIMITS.kept + 20; i++) chat.add({ who: "A", text: `line ${i}` });
    const lines = chat.view().lines;
    expect(lines).toHaveLength(CHAT_LIMITS.kept);
    expect(lines[lines.length - 1]!.text).toBe(`line ${CHAT_LIMITS.kept + 19}`);
  });

  it("forgets everything when the room is left", () => {
    const { chat } = made();
    chat.attach(() => null);
    chat.add({ who: "Alice", text: "hello" });
    chat.detach();
    expect(chat.view()).toMatchObject({ ready: false, lines: [], unread: 0 });
    chat.attach(() => null, { title: "Private room chat" });
    expect(chat.view()).toMatchObject({ ready: true, lines: [], title: "Private room chat" });
  });

  it("shows nothing, takes nothing and says nothing while the visitor has chat off", () => {
    const { chat, sent } = made();
    chat.attach((text) => void sent.push(text));
    chat.add({ who: "Alice", text: "before" });
    setShowsChat(false);
    expect(chat.view()).toMatchObject({ ready: false, lines: [], unread: 0 });
    chat.add({ who: "Alice", text: "while off" });
    expect(chat.send("hello")).toMatch(/join the room/);
    expect(sent).toEqual([]);
    setShowsChat(true);
    // Back on: there is somewhere to write again, and what was said meanwhile was never kept.
    expect(chat.view()).toMatchObject({ ready: true, lines: [] });
  });
});

describe("the chat in a set of controls", () => {
  it("is in every view, and has its place in the order every world shares", () => {
    const controls = createControls({ title: "A world" });
    expect(controls.view().chat).toMatchObject({ ready: false, lines: [], limit: CHAT_LIMITS.chars });
    expect(STANDARD_ORDER.indexOf("room-chat")).toBe(STANDARD_ORDER.indexOf("room-mic") + 1);
    let drawn = 0;
    controls.subscribe(() => drawn++);
    controls.chat.attach(() => null);
    controls.chat.add({ who: "Alice", text: "hello" });
    expect(drawn).toBe(2);
    expect(controls.view().chat.lines[0]!.text).toBe("hello");
  });

  it("has a key a world can change or take away, and none while a world has claimed the keys", () => {
    const controls = createControls({ title: "A world" });
    expect(controls.view().keys.chat).toBe("t");
    controls.setKeys({ chat: "Y" });
    expect(controls.view().keys.chat).toBe("y");
    controls.setKeys({ chat: "enter" as never });
    expect(controls.view().keys.chat).toBe("y");
    controls.setKeys({ chat: null });
    expect(controls.view().keys.chat).toBeNull();
    controls.setKeys({ chat: "t" });
    controls.claimInput(true);
    expect(controls.view().keys.chat).toBeNull();
  });
});

describe("fitting words into rows", () => {
  const measure = (s: string) => s.length; // one unit a character

  it("breaks between words", () => {
    expect(wrapWords("the quick brown fox jumps", measure, 10, 5)).toEqual(["the quick", "brown fox", "jumps"]);
  });

  it("breaks a word too long for a row of its own", () => {
    expect(wrapWords("a supercalifragilistic word", measure, 8, 9)).toEqual(["a", "supercal", "ifragili", "stic", "word"]);
  });

  it("ends what doesn't fit in a mark that says so, within the width", () => {
    const rows = wrapWords("one two three four five six seven", measure, 9, 2);
    expect(rows).toHaveLength(2);
    expect(rows[1]!.endsWith("…")).toBe(true);
    expect(rows[1]!.length).toBeLessThanOrEqual(9);
  });

  it("is nothing for nothing", () => {
    expect(wrapWords("", measure, 10, 3)).toEqual([]);
  });
});

describe("links in what people write (docs/backlog/vr-chat-paste-and-links.md)", () => {
  it("finds an https address, whole, and leaves the words round it as they are", () => {
    expect(chatParts("come to https://grove.bitblocks.network/ now")).toEqual([
      { text: "come to " },
      { text: "https://grove.bitblocks.network/", link: "https://grove.bitblocks.network/" },
      { text: " now" },
    ]);
    expect(chatParts("https://a.example/x?y=1#z")).toEqual([{ text: "https://a.example/x?y=1#z", link: "https://a.example/x?y=1#z" }]);
  });

  it("leaves the sentence's stop, comma or bracket off the address", () => {
    expect(chatParts("see https://a.example/.").map((p) => p.link).filter(Boolean)).toEqual(["https://a.example/"]);
    expect(chatParts("(https://a.example/page), then").map((p) => p.link).filter(Boolean)).toEqual(["https://a.example/page"]);
    // A bracket that is the address's own stays.
    expect(chatParts("https://en.example/wiki/Thing_(film)!").map((p) => p.link).filter(Boolean)).toEqual(["https://en.example/wiki/Thing_(film)"]);
  });

  it("makes no link of anything a door couldn't lead to", () => {
    for (const odd of ["http://a.example/", "javascript:alert(1)", "https://user:pw@a.example/", "ftp://a.example/", "https://"]) {
      expect(chatParts(`go ${odd}`).some((p) => p.link), odd).toBe(false);
    }
    expect(chatParts("nothing here")).toEqual([{ text: "nothing here" }]);
    expect(chatParts("")).toEqual([]);
  });

  it("takes a pressed link to the page's way through the Airlock, and nowhere until there is one", () => {
    const chat = createUiChat(() => {});
    const went: string[] = [];
    expect(chat.view().follows).toBe(false);
    chat.follow("https://grove.bitblocks.network/");
    chat.onFollow((url) => went.push(url));
    expect(chat.view().follows).toBe(true);
    chat.follow("https://grove.bitblocks.network/");
    chat.follow("javascript:alert(1)");
    expect(went).toEqual(["https://grove.bitblocks.network/"]);
    chat.onFollow(null);
    expect(chat.view().follows).toBe(false);
  });
});
