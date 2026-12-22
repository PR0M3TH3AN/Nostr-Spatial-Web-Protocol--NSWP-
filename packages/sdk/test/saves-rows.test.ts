// The way back to a save that was set aside (saves.ts, `others`), in the menu's You tab: two presses, then the world opens
// again with it.
import { describe, expect, it, vi } from "vitest";
import type { OtherSave, Saves } from "../src/saves.js";
import { addSavesControls } from "../src/ui/identity.js";
import { createControls } from "../src/ui/model.js";

const menu = (kept: OtherSave[], answer: { kept: "account" | "nowhere"; said: string } = { kept: "account", said: "Saved to your account." }) => {
  const controls = createControls({ title: "Grove" });
  const said: string[] = [];
  controls.onSay((t) => void said.push(t));
  let tell = () => {};
  const useOther = vi.fn(async () => answer);
  const reload = vi.fn();
  addSavesControls(controls, { saves: () => ({ others: () => kept, useOther, onOthers: (fn: () => void) => ((tell = fn), () => {}) }) as unknown as Saves, reload });
  const rows = () => (controls.view().sections.find((s) => s.id === "you")?.items ?? []).filter((i) => i.id.startsWith("other-save"));
  return { controls, said, useOther, reload, rows, tell: () => tell() };
};

describe("the row for another save", () => {
  it("isn't there while nothing is set aside, and comes with it", () => {
    const kept: OtherSave[] = [];
    const m = menu(kept);
    expect(m.rows()).toEqual([]);
    kept.push({ slot: "main", data: "x", at: 1_800_000_000 });
    m.tell();
    expect(m.rows().map((r) => r.label)).toEqual([expect.stringMatching(/^Use your other save, .*\d/)]);
  });

  it("asks once more before it uses it, then opens the world again", async () => {
    const m = menu([{ slot: "main", data: "x", at: 1_800_000_000 }]);
    m.controls.run("other-save-0");
    await vi.waitFor(() => expect(m.said).toHaveLength(1));
    expect(m.useOther).not.toHaveBeenCalled();
    expect(m.said.at(-1)).toMatch(/^Use the save from /);
    expect(m.rows()[0]!.label).toBe("Yes, use that save");
    m.controls.run("other-save-0");
    await vi.waitFor(() => expect(m.reload).toHaveBeenCalledTimes(1));
    expect(m.useOther).toHaveBeenCalledWith("main", 1_800_000_000);
  });

  it("says so, and opens nothing, where it couldn't be used", async () => {
    const m = menu([{ slot: "main", data: "x", at: 1_800_000_000 }], { kept: "nowhere", said: "That save isn't here any more." });
    m.controls.run("other-save-0");
    await vi.waitFor(() => expect(m.said).toHaveLength(1));
    m.controls.run("other-save-0");
    await vi.waitFor(() => expect(m.said.at(-1)).toMatch(/isn't here any more/));
    expect(m.reload).not.toHaveBeenCalled();
  });
});
