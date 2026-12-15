// nswp-sdk/dialogue: talking with a world's characters (docs/backlog/dialogue-into-the-kit.md, PR 1). The format and
// its checker, the runner, the story kept per visitor, shared flags, the quest log, words matched to options, baked
// lines and the voice's hook, and the story in the kit's saves. Moved with dialogue.ts from nswp-agents (its
// test/dialogue.test.ts, released under MIT by the owner 2026-12-15), on a conversation of the kit's own.
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  checkConversation,
  DialogueRunner,
  matchOption,
  memoryStore,
  savedStories,
  type Conversation,
  type DialogueHost,
  type DialogueVoice,
  type StoryStore,
  type Turn,
} from "../src/dialogue.js";
import { createSaves } from "../src/saves.js";

/** A gardener and a well-keeper in one world, so one visitor's story runs through both. */
const GARDENER: Conversation = {
  id: "gardener",
  speaker: "Gardener",
  start: "hello",
  unmatched: "Sorry, I didn't catch that.",
  nodes: {
    hello: {
      says: [
        { when: [{ attitude: { atMost: -2 } }], text: "Oh. It's you." },
        { when: [{ flag: "water-drawn" }, { flag: "thanked", is: false }], text: "The well's running again! You did it." },
        { when: [{ saw: "picked" }], text: "Back for more apples?" },
        { text: "Good day! What brings you to the garden?" },
      ],
      options: [
        { say: "What grows here?", to: "crops" },
        { say: "These apples are wonderful.", when: [{ saw: "picked" }], once: true, do: [{ attitude: 2 }], to: "praised" },
        {
          say: "Can I help with anything?",
          when: [{ attitude: { atLeast: 2 } }, { flag: "asked-well", is: false }],
          to: "favour",
        },
        {
          say: "The well is running.",
          when: [{ flag: "water-drawn" }, { flag: "thanked", is: false }],
          do: [{ set: "thanked" }, { attitude: 3 }, { quest: "well", line: "Ask the well-keeper to draw water", done: true }],
          to: "thanks",
        },
        { say: "What a mess.", once: true, do: [{ attitude: -3 }], to: "rude" },
        { say: "Goodbye.", to: "end" },
      ],
    },
    crops: {
      says: "Apples, beans and a stubborn pumpkin. Take what you like.",
      options: [
        { say: "An apple, please.", do: [{ order: "Pick an apple" }], to: "end" },
        { say: "Some beans.", do: [{ order: "Pick the beans" }], to: "end" },
        { say: "Maybe later.", to: "hello" },
      ],
    },
    praised: { says: "Kind of you to say.", options: [{ say: "Something else...", to: "hello" }] },
    favour: {
      says: "The well-keeper hasn't drawn water in days. Would you ask her for me?",
      options: [
        {
          say: "I'll ask her.",
          do: [{ set: "asked-well" }, { quest: "well", line: "Ask the well-keeper to draw water" }],
          to: "thanks-ahead",
        },
        { say: "Not now.", to: "hello" },
      ],
    },
    "thanks-ahead": { says: "Thank you. She's by the old well, past the gate." },
    thanks: { says: "Wonderful! Take a pumpkin home." },
    rude: { says: "Charming.", options: [{ say: "Something else...", to: "hello" }] },
  },
};

const KEEPER: Conversation = {
  id: "keeper",
  speaker: "Well-keeper",
  start: "hello",
  nodes: {
    hello: {
      says: "Mind the edge, it's deep.",
      options: [
        { say: "Why is the well dry?", to: "dry" },
        {
          say: "The gardener asked you to draw water.",
          when: [{ flag: "asked-well" }, { flag: "water-drawn", is: false }],
          do: [{ set: "water-drawn" }, { order: "Draw the water" }],
          to: "drawn",
        },
        { say: "Goodbye.", to: "end" },
      ],
    },
    dry: { says: "It isn't. I'm just tired.", options: [{ say: "Something else...", to: "hello" }] },
    drawn: { says: "Fine, fine. There." },
  },
};

function talker(conv: Conversation, store: StoryStore, visitor = "ana", more: Partial<DialogueHost> = {}) {
  const said: string[] = [];
  const orders: string[] = [];
  const runner = new DialogueRunner(conv, {
    world: "garden",
    visitor,
    store,
    say: (t) => said.push(t),
    order: (w) => orders.push(w),
    ...more,
  });
  return { runner, said, orders };
}
/** Picks the option whose words begin so. */
const pick = (r: DialogueRunner, t: Turn | null, start: string): Turn | null => {
  const o = t!.options.find((x) => x.say.startsWith(start));
  expect(o, `an option "${start}" in ${JSON.stringify(t!.options.map((x) => x.say))}`).toBeTruthy();
  return r.choose(o!.index);
};
const says = (t: Turn | null) => t?.options.map((o) => o.say) ?? [];

/** The kit's saves on a device of their own: no signer, so nothing leaves it. */
function deviceSaves() {
  const kept = new Map<string, string>();
  const storage = {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
    removeItem: (k: string) => void kept.delete(k),
  };
  const saves = createSaves({ storage, signer: null });
  let writes = 0;
  return {
    kept,
    get writes() {
      return writes;
    },
    load: saves.load,
    save: (data: string, slot?: string) => {
      writes++;
      return saves.save(data, slot);
    },
  };
}

describe("nswp-sdk/dialogue: the format and its checker", () => {
  it("passes a good conversation, and names what is wrong with a broken one", () => {
    expect(checkConversation(GARDENER)).toEqual([]);
    expect(checkConversation(KEEPER)).toEqual([]);
    const wrong = checkConversation({
      id: "Bad",
      speaker: "x",
      start: "nowhere",
      nodes: {
        a: { says: [{ when: [{ flag: "f" }], text: "only sometimes" }], options: [{ say: "go", to: "missing" }] },
        b: { says: "never reached", options: [{ say: "hidden", when: [{ flag: "f" }], to: "end" }] },
        c: { says: "x", do: [{ play: "no-such-scene" }, { teleport: true }] },
      },
    });
    for (const bit of [
      "id:",
      "start:",
      'point "a" says: its last line needs no condition',
      'point "a" option 1 to:',
      'point "b": every option could be hidden',
      'point "b": nothing leads to it',
      'point "c" do[0] play:',
      'point "c" do[1]:',
    ])
      expect(wrong.some((w) => w.startsWith(bit)), bit).toBe(true);
    expect(checkConversation(null)).toEqual(["not an object"]);
    expect(checkConversation({ id: "a", speaker: "b", start: "c" })).toContain("nodes: at least one point");
  });

  it("checks a state condition against the world's things, and a scene against the host's", () => {
    const c: Conversation = {
      id: "lamp",
      speaker: "Lamp",
      start: "a",
      nodes: {
        a: {
          says: "Click.",
          options: [
            { say: "On?", when: [{ state: { thing: "lamp", key: "on", is: "yes" } }], do: [{ play: "glow" }], to: "end" },
            { say: "Off.", to: "end" },
          ],
        },
      },
    };
    expect(checkConversation(c, { things: ["lamp"], scenes: ["glow"] })).toEqual([]);
    expect(checkConversation(c, { things: ["chair"], scenes: [] }).sort()).toEqual([
      'point "a" option 1 do[0] play: "glow" is not a scene the host gave',
      'point "a" option 1 when[0] state: "lamp" is not a thing here',
    ]);
  });
});

describe("nswp-sdk/dialogue: the runner", () => {
  it("a quest across the level: picked, praised, trusted; asked of the keeper, who draws water by an order; thanked, the quest done", () => {
    const store = memoryStore();
    const g = talker(GARDENER, store);
    let t: Turn | null = g.runner.open();
    expect(t.says).toBe("Good day! What brings you to the garden?");
    expect(says(t)).not.toContain("Can I help with anything?");
    expect(says(t)).not.toContain("These apples are wonderful.");
    expect(pick(g.runner, t, "Goodbye.")).toBeNull();
    // The world saw them pick an apple: the topic opens.
    g.runner.note("picked");
    t = g.runner.open();
    expect(t.says).toBe("Back for more apples?");
    t = pick(g.runner, t, "These apples");
    expect(g.runner.attitude).toBe(2);
    t = pick(g.runner, t, "Something else");
    // Once said, it is not offered again.
    expect(says(t)).not.toContain("These apples are wonderful.");
    t = pick(g.runner, t, "Can I help");
    t = pick(g.runner, t, "I'll ask her");
    expect(t!.ended).toBe(true);
    expect(g.runner.at).toBeNull();
    expect(g.runner.quest).toEqual([{ id: "well", line: "Ask the well-keeper to draw water", done: false, from: "Gardener" }]);
    // The keeper, in the same world, sees the same story.
    const k = talker(KEEPER, store);
    expect(pick(k.runner, k.runner.open(), "The gardener asked")!.ended).toBe(true);
    expect(k.orders).toEqual(["Draw the water"]);
    // Back in the garden.
    t = g.runner.open();
    expect(t.says).toBe("The well's running again! You did it.");
    expect(pick(g.runner, t, "The well is running")!.ended).toBe(true);
    expect(g.runner.quest[0]!.done).toBe(true);
    expect(g.runner.attitude).toBe(5);
    expect(says(g.runner.open())).not.toContain("The well is running.");
  });

  it("rude, it greets coldly and asks no favour; attitude stays within -10 to 10", () => {
    const g = talker(GARDENER, memoryStore());
    let t: Turn | null = pick(g.runner, g.runner.open(), "What a mess");
    expect(t!.says).toBe("Charming.");
    expect(g.runner.attitude).toBe(-3);
    t = pick(g.runner, t, "Something else");
    expect(t!.says).toBe("Oh. It's you.");
    expect(says(t)).not.toContain("Can I help with anything?");
    const low: Conversation = {
      id: "low",
      speaker: "x",
      start: "a",
      nodes: { a: { says: "Hm.", options: [{ say: "Boo.", do: [{ attitude: -10 }], to: "a" }, { say: "Bye.", to: "end" }] } },
    };
    const r = talker(low, memoryStore());
    let u: Turn | null = r.runner.open();
    for (let i = 0; i < 3; i++) u = pick(r.runner, u, "Boo.");
    expect(r.runner.attitude).toBe(-10);
  });

  it("a world is a level: the story is there when the visitor comes back, and theirs alone; a shared flag is everyone's", () => {
    const store = memoryStore();
    const a = talker(GARDENER, store, "ana");
    a.runner.note("picked");
    let t: Turn | null = pick(a.runner, a.runner.open(), "These apples");
    t = pick(a.runner, t, "Something else");
    t = pick(a.runner, t, "Can I help");
    pick(a.runner, t, "I'll ask her");
    // A new visit makes a new runner from the save.
    const back = talker(GARDENER, store, "ana");
    expect(back.runner.attitude).toBe(2);
    expect(back.runner.quest.map((q) => q.id)).toEqual(["well"]);
    expect(says(back.runner.open())).not.toContain("These apples are wonderful.");
    // Another visitor has a story of their own.
    const ben = talker(GARDENER, store, "ben");
    expect(ben.runner.attitude).toBe(0);
    expect(ben.runner.quest).toEqual([]);
    // A flag the maker marks shared is the world's, for everyone.
    const bell: Conversation = {
      id: "bell",
      speaker: "Bell",
      start: "a",
      nodes: {
        a: {
          says: [{ when: [{ flag: "rung" }], text: "Still humming." }, { text: "A bell." }],
          options: [{ say: "Ring it.", do: [{ set: "rung", shared: true }], to: "end" }, { say: "Leave it.", to: "end" }],
        },
      },
    };
    const ring = talker(bell, store, "ana");
    pick(ring.runner, ring.runner.open(), "Ring it.");
    expect(store.loadShared("garden")).toEqual({ rung: true });
    expect(store.load("garden", "ben")?.flags ?? {}).toEqual({});
    expect(talker(bell, store, "ben").runner.open().says).toBe("Still humming.");
  });

  it("a visitor's own words are matched to the options shown, with no model; words it can't place change nothing", () => {
    const opts = ["A tea, please.", "A coffee, please.", "Some juice.", "Maybe later."];
    expect(matchOption("I'd like a tea", opts)).toBe(0);
    expect(matchOption("coffee!", opts)).toBe(1);
    expect(matchOption("juice please", opts)).toBe(2);
    expect(matchOption("hmm", opts)).toBeNull();
    // Two as good as each other: not clear.
    expect(matchOption("please", ["A tea, please.", "A coffee, please."])).toBeNull();
    const g = talker(GARDENER, memoryStore());
    g.runner.open();
    let t = g.runner.answer("what grows");
    expect(t!.point).toBe("crops");
    const before = g.runner.saved;
    t = g.runner.answer("the weather is nice");
    expect(t!.point).toBe("crops");
    expect(g.said.at(-1)).toBe("Sorry, I didn't catch that.");
    expect(g.runner.saved).toEqual(before);
    expect(g.runner.answer("an apple please")).toBeNull();
    expect(g.orders).toEqual(["Pick an apple"]);
    // Not talking: nothing to answer, nothing to choose.
    expect(g.runner.answer("hello")).toBeNull();
    expect(g.runner.choose(0)).toBeNull();
  });

  it("walking away ends it where it is, and keeps what was done", () => {
    const store = memoryStore();
    const g = talker(GARDENER, store);
    const t = pick(g.runner, g.runner.open(), "What a mess");
    expect(t!.point).toBe("rude");
    g.runner.leave();
    expect(g.runner.at).toBeNull();
    expect(talker(GARDENER, store).runner.attitude).toBe(-3);
  });

  it("what a visitor brings from other worlds: an item carried or an achievement from a world it takes; claimed holds, granted never until the kit can sign", () => {
    const letter = "37303:npub1example:letter";
    const courier: Conversation = {
      id: "courier",
      speaker: "Courier",
      start: "a",
      takesFrom: ["arcade.example"],
      nodes: {
        a: {
          says: "Anything for me?",
          options: [
            { say: "This letter is for you.", when: [{ carries: letter }], to: "end" },
            { say: "The Arcade made me a champion.", when: [{ achievement: "champion", from: "arcade.example" }], to: "end" },
            {
              say: "Signed and sealed.",
              when: [{ achievement: "champion", from: "arcade.example", grade: "granted" }],
              to: "end",
            },
            { say: "Nothing.", to: "end" },
          ],
        },
      },
    };
    expect(checkConversation(courier)).toEqual([]);
    const r = talker(courier, memoryStore(), "ana", {
      carries: (c) => (c === letter ? "claimed" : null),
      achievement: (id, from) => (id === "champion" && from === "arcade.example" ? "claimed" : null),
    });
    expect(says(r.runner.open())).toEqual(["This letter is for you.", "The Arcade made me a champion.", "Nothing."]);
    const wrong = checkConversation({
      ...courier,
      nodes: {
        a: {
          says: "x",
          options: [
            { say: "y", when: [{ achievement: "champion", from: "elsewhere" }, { carries: letter, grade: "sworn" }], to: "end" },
            { say: "z", to: "end" },
          ],
        },
      },
    });
    expect(wrong.some((w) => w.includes('from "elsewhere"'))).toBe(true);
    expect(wrong.some((w) => w.includes('grade: "claimed" or "granted"'))).toBe(true);
  });

  it("baked lines are said in place of the authored ones, and the host is told what may be said next", () => {
    const told: string[][] = [];
    const g = talker(GARDENER, memoryStore(), "ana", {
      baked: { "hello/3": "Well hello! Come to see the garden?", "crops/0": "Apples, beans, a pumpkin. Help yourself." },
      expect: (lines) => told.push(lines),
    });
    const t = g.runner.open();
    expect(t.says).toBe("Well hello! Come to see the garden?");
    expect(g.said).toEqual(["Well hello! Come to see the garden?"]);
    // One line for each point an answer shown leads to, baked where there is one.
    expect(told[0]).toContain("Apples, beans, a pumpkin. Help yourself.");
    expect(told[0]).toContain("Charming.");
  });

  it("a voice says lines in character; slow or failing, the authored line is said; free words go to it only where the matcher can't place them", async () => {
    const asked: string[] = [];
    const voice: DialogueVoice = {
      line: async ({ authored }) => (authored.startsWith("Apples") ? new Promise(() => {}) : `~${authored}~`),
      match: async ({ said }) => (asked.push(said), said === "fruit from a tree" ? 0 : null),
      chat: async () => "Lovely weather.",
    };
    const g = talker(GARDENER, memoryStore(), "ana", { voice, voiceMs: 30 });
    g.runner.open();
    await new Promise((r) => setTimeout(r, 5));
    expect(g.said).toEqual(["~Good day! What brings you to the garden?~"]);
    // The free matcher places these: the voice isn't asked.
    let t = await g.runner.answerFreely("what grows");
    expect(t!.point).toBe("crops");
    expect(asked).toEqual([]);
    await new Promise((r) => setTimeout(r, 60));
    // The voice never answered: said as written, after voiceMs.
    expect(g.said.at(-1)).toBe("Apples, beans and a stubborn pumpkin. Take what you like.");
    // Words that mean none: a reply in character, and nothing changes.
    t = await g.runner.answerFreely("nice day");
    expect(t!.point).toBe("crops");
    expect(g.said.at(-1)).toBe("Lovely weather.");
    expect(await g.runner.answerFreely("fruit from a tree")).toBeNull();
    expect(g.orders).toEqual(["Pick an apple"]);
  });
});

describe("nswp-sdk/dialogue: stories in the kit's saves", () => {
  afterEach(() => void vi.useRealTimers());

  it("keeps each world's story in one save, there for the next visit; the visitor a runner names isn't part of it", async () => {
    const saves = deviceSaves();
    const page = new EventTarget();
    const stories = await savedStories(saves, { page });
    const g = talker(GARDENER, stories, "guest-key");
    pick(g.runner, g.runner.open(), "What a mess");
    expect(await stories.flush()).toMatchObject({ kept: "device" });
    // Next visit, signed in as someone the world names differently: the save is the visitor's own all the same.
    const next = await savedStories(saves, { page });
    expect(talker(GARDENER, next, "their-account").runner.attitude).toBe(-3);
    expect(JSON.parse(JSON.parse([...saves.kept.values()][0]!).data).v).toBe(1);
    await stories.dispose();
    await next.dispose();
  });

  it("writes at most once in everyMs, the last change always; at once when the page is hidden", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const saves = deviceSaves();
    const page = new EventTarget();
    const stories = await savedStories(saves, { page, everyMs: 60_000 });
    const g = talker(GARDENER, stories);
    let t: Turn | null = g.runner.open();
    t = pick(g.runner, t, "What grows");
    t = pick(g.runner, t, "Maybe later");
    // Three points reached in one go: one write, at once.
    await vi.advanceTimersByTimeAsync(0);
    expect(saves.writes).toBe(1);
    // The next change waits for everyMs since that write.
    t = pick(g.runner, t, "What a mess");
    await vi.advanceTimersByTimeAsync(59_000);
    expect(saves.writes).toBe(1);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(saves.writes).toBe(2);
    expect(JSON.parse(JSON.parse([...saves.kept.values()][0]!).data).stories.garden.attitude).toEqual({ gardener: -3 });
    // Nothing changed: nothing written.
    expect(await stories.flush()).toBeNull();
    pick(g.runner, t, "Something else");
    page.dispatchEvent(new Event("pagehide"));
    expect(saves.writes).toBe(3);
    await stories.dispose();
    // Not listening after dispose.
    g.runner.note("picked");
    page.dispatchEvent(new Event("pagehide"));
    expect(saves.writes).toBe(3);
  });

  it("an unreadable save is a fresh start; a story too big for a save is kept for the visit, and flush says it wasn't saved", async () => {
    const saves = deviceSaves();
    await saves.save("not json", "story");
    const stories = await savedStories(saves, { page: null });
    expect(stories.load("garden", "ana")).toBeNull();
    const huge = { flags: {}, attitude: {}, saw: Array.from({ length: 4000 }, (_, i) => `seen-${i}`), visited: [], chosen: [], quest: {} };
    stories.save("garden", "ana", huge);
    expect(await stories.flush()).toMatchObject({ kept: "nowhere" });
    expect(stories.load("garden", "ana")!.saw.length).toBe(4000);
  });

  it("shared flags go where the world says, or with the visitor's own save", async () => {
    const elsewhere = memoryStore();
    const stories = await savedStories(deviceSaves(), { page: null, shared: elsewhere });
    stories.saveShared("garden", { rung: true });
    expect(elsewhere.loadShared("garden")).toEqual({ rung: true });
    expect(stories.loadShared("garden")).toEqual({ rung: true });
    const own = await savedStories(deviceSaves(), { page: null });
    own.saveShared("garden", { rung: true });
    expect(own.loadShared("garden")).toEqual({ rung: true });
  });
});
