import { describe, expect, it } from "vitest";
import { addFollowingControls } from "../src/following.js";
import { describeWorld } from "../src/menu-above.js";
import { createProfiles } from "../src/profiles.js";
import { createControls } from "../src/ui/model.js";
import type { FollowingHand } from "../src/following.js";

const me = "a".repeat(64);
const them = "b".repeat(64);

/** The tab with a list that comes when the test says so, or doesn't. */
function tab(let_ = true) {
  const state = { me: me as string | null, allowed: let_, list: null as string[] | null };
  const looks: ((list: string[] | null) => void)[] = [];
  const told = new Set<() => void>();
  const people = {
    follows: () => state.list,
    isFollowing: () => null,
    load: () =>
      new Promise<string[] | null>((done) =>
        looks.push((list) => {
          state.list = list;
          done(list);
        }),
      ),
    follow: async () => ({ ok: true, said: "" }),
    unfollow: async () => ({ ok: true, said: "" }),
    onChange: (fn: () => void) => (told.add(fn), () => void told.delete(fn)),
  };
  const controls = createControls({ title: "A world" });
  const follows = {
    people,
    pubkey: () => state.me,
    allowed: () => state.allowed,
    ask: (then: () => void) => ((state.allowed = true), then(), "Asking."),
  } as unknown as FollowingHand;
  const profiles = createProfiles({ storage: null, query: async (relays) => ({ events: [], relays: Object.fromEntries(relays.map((r) => [r, "eose" as const])) }) });
  const following = addFollowingControls(controls, { follows, profiles });
  const own = () => controls.view().sections.find((s) => s.id === "following");
  /** What the menu of the visitor's client is told of the tab, above this world. */
  const above = () => (describeWorld(controls.view()).sections as { id: string; rows: { label: string }[] }[]).find((s) => s.id === "following");
  const rows = () => (own()?.items ?? []).map((i) => i.id);
  return { state, looks, controls, following, own, above, rows, change: () => told.forEach((fn) => fn()) };
}
const settle = () => new Promise((r) => setTimeout(r, 0));

describe("the Following tab while the list is looked for", () => {
  it("is there from the first look, also in the menu of the visitor's client", () => {
    const t = tab();
    expect(t.looks.length).toBe(1);
    expect(t.above()?.rows.map((r) => r.label)).toEqual(["Getting your list…"]);
    // Said once, not in the note and again in the row.
    expect(t.own()?.note).toBe("");
    expect(t.own()?.items[0]).toMatchObject({ id: "following-looking", kind: "line" });
  });

  it("stays from the yes until the list has come", async () => {
    const t = tab(false);
    expect(t.rows()).toEqual(["following-let"]);
    t.controls.run("following-let");
    await settle();
    t.following.refresh();
    expect(t.above()?.rows.length).toBe(1);
    expect(t.rows()).toEqual(["following-looking"]);
    for (const done of t.looks.splice(0)) done([them]);
    await settle();
    expect(t.rows()).toContain(`following-${them.slice(0, 16)}`);
    expect(t.rows()).not.toContain("following-looking");
  });

  it("doesn't say it couldn't be looked for while it still is", async () => {
    const t = tab();
    t.change();
    await settle();
    expect(t.rows()).toEqual(["following-looking"]);
    expect(t.looks.length).toBe(1);
    t.looks.splice(0)[0]!(null);
    await settle();
    expect(t.rows()).toEqual(["following-again"]);
    expect(t.own()?.items[0]?.label).toBe("Look again");
    expect(t.own()?.note).toBe("Your list couldn't be read just now.");
    t.controls.run("following-again");
    await settle();
    expect(t.rows()).toEqual(["following-looking"]);
    expect(t.looks.length).toBe(1);
  });

  it("an answer for the account before doesn't end the look for this one", async () => {
    const t = tab();
    t.state.me = "c".repeat(64);
    t.following.refresh();
    expect(t.looks.length).toBe(2);
    t.looks[0]!(null);
    await settle();
    expect(t.rows()).toEqual(["following-looking"]);
    t.looks[1]!([]);
    await settle();
    expect(t.rows()).toEqual(["following-key"]);
  });
});
