// "Your look" in the menu (look-editor.ts; docs/plans/docent-figure.md, phase 3, slice 4): the choices, kept only
// through the page's own store at "Keep this look", and put back with "Back". The preview's drawing is a trial's
// (trials/look-editor.mjs): here nothing is drawn.
import { generatedLook, type Look } from "@nswp/core";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { addLookEditor } from "../src/look-editor.js";
import { createControls } from "../src/ui/model.js";

const setUp = (o: { model?: THREE.Object3D | null } = {}) => {
  const controls = createControls({ title: "A world" });
  let kept: Look = { ...generatedLook("look editor test"), color: "#1c2530" };
  const saved: Look[] = [];
  const said: string[] = [];
  controls.onSay((t) => void said.push(t));
  const editor = addLookEditor(controls, { look: () => kept, save: (look) => void (saved.push(look), (kept = look)), ...(o.model !== undefined ? { model: () => o.model! } : {}) });
  const rows = () => controls.view().sections.find((s) => s.id === "your-look")!.items;
  const labels = () => rows().map((i) => i.label);
  /** A press, as the menu makes one: it runs a moment later. */
  const press = async (id: string, typed?: string) => {
    expect(controls.run(id, typed), id).toBe(true);
    for (let i = 0; i < 3; i++) await new Promise((ok) => setTimeout(ok, 0));
  };
  return { controls, editor, saved, said, rows, labels, press, kept: () => kept };
};

describe("Your look", () => {
  it("lists what can be chosen, each with what it is now, and the body others see", () => {
    const t = setUp();
    expect(t.labels().map((l) => l.split(":")[0])).toEqual(["Body", "Shell", "Trim", "Glow", "Finish", "On top", "Eye", "Chest"]);
    expect(t.labels()).toEqual(expect.arrayContaining(["Body: The Docent", "Shell: Ink", "Eye: Your picture", "Chest: Your banner"]));
    expect(t.controls.view().sections.find((s) => s.id === "your-look")!.label).toBe("Your look");
    expect(t.editor.preview.info()).toEqual({ drawn: 0, held: false });
  });

  it("shows a change at once and keeps nothing until Keep this look; Back puts it as it was", async () => {
    const t = setUp();
    await t.press("your-look-part-color");
    expect(t.labels()).toContain("Teal");
    await t.press("your-look-color-1e6b6b");
    expect(t.saved).toEqual([]);
    expect(t.labels()).toEqual(expect.arrayContaining(["Keep this look", "Back"]));
    await t.press("your-look-done");
    expect(t.labels()).toContain("Shell: Teal");
    // Back: as it was, and nothing kept.
    await t.press("your-look-back");
    expect(t.labels()).toContain("Shell: Ink");
    expect(t.labels()).not.toContain("Keep this look");
    // Chosen again, and kept: through the page's store, once.
    await t.press("your-look-part-light");
    await t.press("your-look-light-3fd2ff");
    await t.press("your-look-keep");
    expect(t.saved).toHaveLength(1);
    expect(t.saved[0]!.light).toBe("#3fd2ff");
    expect(t.kept().light).toBe("#3fd2ff");
    expect(t.said.at(-1)).toBe("Kept. Others see you so from now on.");
    expect(t.labels()).not.toContain("Keep this look");
  });

  it("takes an emoji for the eye or the chest, picked or typed, and refuses anything that isn't one", async () => {
    const t = setUp();
    await t.press("your-look-part-eye");
    await t.press("your-look-eye-emoji-4");
    await t.press("your-look-done");
    expect(t.labels()).toContain("Eye: 🦊");
    await t.press("your-look-part-chest");
    await t.press("your-look-chest-type", "🎮");
    expect(t.labels()).toContain("🎮");
    await t.press("your-look-chest-type", "two words");
    expect(t.said.at(-1)).toBe("Only one emoji goes there.");
    await t.press("your-look-keep");
    expect([t.saved[0]!.eye, t.saved[0]!.chest]).toEqual(["🦊", "🎮"]);
  });

  it("says Your own model where this world draws one of theirs", () => {
    const t = setUp({ model: new THREE.Group() });
    expect(t.labels()[0]).toBe("Body: Your own model");
  });
});
