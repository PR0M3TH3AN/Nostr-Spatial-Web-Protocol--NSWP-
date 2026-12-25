// The same console in every world, and a round being played (spec §21.3; protocol/11-the-visitors-console.md, "The
// world leads"; the orchestrator, 2026-11-30, on the owner's "all worlds should have the same HUD"): `quiet` draws
// as `full` with the keyboard the world's; the bar steps aside only while a round is played (`setPlaying`); `hidden`
// is as it was. Said in a world's description as `playing`, and drawn so by a client above.
import { describe, expect, it } from "vitest";
import { cleanMenuWorld } from "@nswp/core";
import { describeWorld } from "../src/menu-above.js";
import { createControls } from "../src/ui/model.js";

describe("a quiet world", () => {
  it("is drawn as a full one, with its bar and title, and the keyboard is the world's", () => {
    const c = createControls({ title: "The Arcade", presence: "quiet" });
    c.add({ id: "home", section: "travel", label: "Go home", hotbar: true, act: () => {} });
    const v = c.view();
    expect(v.presence).toBe("full");
    expect(v.level).toBe("quiet");
    expect(v.hotbar.map((i) => i.id)).toEqual(["home"]);
    expect(v.keys).toEqual({ menu: null, hotbar: false, chat: null });
    // A full world keeps its keys.
    expect(createControls({ title: "The Grove" }).view().keys.hotbar).toBe(true);
  });
});

describe("a round being played", () => {
  it("has the bar step aside, says so in a line, and has it back the moment the round ends", () => {
    const said: string[] = [];
    const c = createControls({ title: "The Arcade", presence: "quiet", corner: "top-right" });
    c.onSay((t) => void said.push(t));
    c.setPlaying(true);
    expect(c.presence).toBe("quiet");
    expect(c.view()).toMatchObject({ presence: "quiet", level: "quiet", playing: true });
    expect(said).toEqual(["Your menu is behind this sign, top right."]);
    c.setPlaying(true);
    expect(said).toHaveLength(1);
    c.setPlaying(false);
    expect(c.view()).toMatchObject({ presence: "full", playing: false });
  });
  it("names no place where the sign is in another corner, its own HUD's corner included", () => {
    const saidBy = (c: ReturnType<typeof createControls>) => {
      const said: string[] = [];
      c.onSay((t) => void said.push(t));
      c.setPlaying(true);
      return said;
    };
    expect(saidBy(createControls({ title: "The Arcade" }))).toEqual(["Your menu is behind this sign."]);
    const own = createControls({ title: "The Arcade", corner: "top-right" });
    own.setSkin({ hud: "own", mark: { corner: "bottom-left" } }, { drawnNow: true });
    expect(own.view().corner).toBe("bottom-left");
    expect(saidBy(own)).toEqual(["Your menu is behind this sign."]);
  });
  it("says nothing where the page asks for that: an editor is worked in, not played", () => {
    const said: string[] = [];
    const c = createControls({ title: "The Forge", corner: "top-right" });
    c.onSay((t) => void said.push(t));
    c.setPlaying(true, { say: false });
    expect(c.view()).toMatchObject({ presence: "quiet", playing: true });
    expect(said).toEqual([]);
  });
  it("leaves a hidden console hidden, and says nothing", () => {
    const said: string[] = [];
    const c = createControls({ title: "A film", presence: "hidden" });
    c.onSay((t) => void said.push(t));
    c.setPlaying(true);
    expect(c.view().presence).toBe("hidden");
    expect(said).toEqual([]);
  });
  it("is said in the world's description, and read back by a client", () => {
    const c = createControls({ title: "The Arcade", presence: "quiet" });
    const before = cleanMenuWorld(describeWorld(c.view()));
    expect(before?.level).toBe("quiet");
    expect(before?.playing).toBeUndefined();
    c.setPlaying(true);
    const during = cleanMenuWorld(describeWorld(c.view()));
    expect(during?.playing).toBe(true);
    expect(cleanMenuWorld({ ...describeWorld(c.view()), playing: "yes" })?.playing).toBeUndefined();
  });
});
