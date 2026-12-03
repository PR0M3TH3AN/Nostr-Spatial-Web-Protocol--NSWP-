// "Your look" in the menu (look-editor.ts; docs/plans/docent-figure.md, phase 3, slice 4): the choices, kept only
// through the page's own store at "Keep this look", and put back with "Back". The preview's drawing is a trial's
// (trials/look-editor.mjs): here nothing is drawn.
import { generatedLook, type Look } from "@nswp/core";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import type { XrConsole } from "../src/console.js";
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
    expect(t.editor.preview.info()).toEqual({ drawn: 0, held: false, hat: "" });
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

  it("never puts a row in above the others: a press after the first colour lands where the one before did", async () => {
    // BitPortal's live look, kit 0.117.0: "Keep this look" went in above the swatches at the first pick, and the next
    // press, aimed at a swatch, kept the look instead. Keep and Back come after everything else.
    for (const own of [false, true]) {
      const controls = createControls({ title: "A world" });
      // A guest's own colour, none of the list's ("Your own"), and one of the list's.
      const kept: Look = { ...generatedLook("look editor rows"), color: own ? "#123456" : "#1c2530" };
      addLookEditor(controls, { look: () => kept, save: () => {} });
      const ids = () => controls.view().sections.find((s) => s.id === "your-look")!.items.map((i) => i.id);
      const press = async (id: string) => {
        expect(controls.run(id), id).toBe(true);
        for (let i = 0; i < 3; i++) await new Promise((ok) => setTimeout(ok, 0));
      };
      const parts = ids();
      await press("your-look-part-color");
      const before = ids();
      expect(before.includes("your-look-color-123456"), "Your own is offered where their colour is none of the list's").toBe(own);
      await press("your-look-color-8a3f1f");
      const after = ids();
      // Every row that was there is where it was; Keep and Back are after them all.
      expect(after.slice(0, before.length)).toEqual(before);
      expect(after.slice(before.length)).toEqual(["your-look-keep", "your-look-back"]);
      // Their own colour is still offered, where it was: picking Rust doesn't take it away.
      await press(own ? "your-look-color-123456" : "your-look-color-1e6b6b");
      expect(ids().slice(0, before.length)).toEqual(before);
      // The list of parts, the same: Keep and Back after the parts.
      await press("your-look-done");
      expect(ids().slice(0, parts.length)).toEqual(parts);
    }
  });

  it("asks for the Docent's file before the card first wants it: at once when the menu comes up", async () => {
    const { docentFileNow, resetDocentFiles } = await import("../src/docent.js");
    resetDocentFiles();
    const t = setUp();
    expect(docentFileNow()).toBeUndefined();
    t.controls.signal("menuOpen");
    // Asked: here, with no file to fetch, it comes back as none, which is how it is known it was asked.
    for (let i = 0; i < 50 && docentFileNow() === undefined; i++) await new Promise((ok) => setTimeout(ok, 10));
    expect(docentFileNow()).toBeNull();
    resetDocentFiles();
  });

  it("says Your own model where this world draws one of theirs", () => {
    const t = setUp({ model: new THREE.Group() });
    expect(t.labels()[0]).toBe("Body: Your own model");
  });

  it("in a headset stands their body half a metre past the menu's left edge, facing them, only while Your look is open there", async () => {
    const own = new THREE.Group();
    const t = setUp({ model: own });
    const { LOOK_BESIDE_GAP } = await import("../src/look-editor.js");
    // The menu floating 1.05 m in front of eyes at 1.6 m, turned to them (+Z toward the eyes), as the console stands it.
    const menu = { open: true, section: "your-look", group: new THREE.Group() };
    menu.group.position.set(0, 1.42, -1.05);
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(0, 1.6, 0);
    camera.updateMatrixWorld();
    const step = () => t.editor.beside.update(1 / 60, menu as unknown as XrConsole, camera, 0);
    step();
    const at = t.editor.beside.info();
    expect(at.standing).toBe(true);
    expect(at.body).toBe("model");
    expect(own.parent).toBe(t.editor.beside.group);
    // To the visitor's left (away from the chat panel), on the floor, a little past the menu: 0.5 m beyond its edge.
    expect(at.at[0]).toBeCloseTo(-(0.5 + LOOK_BESIDE_GAP), 5);
    expect(at.at[1]).toBe(0);
    expect(at.at[2]).toBeCloseTo(-1.2, 5);
    // Facing them: its front, −Z, turned to their eyes.
    const facing = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(0, at.facing, 0));
    const toEyes = new THREE.Vector3(-at.at[0], 0, -at.at[2]).normalize();
    expect(facing.dot(toEyes)).toBeGreaterThan(0.999);
    // Another section, or the menu put away: gone.
    menu.section = "travel";
    step();
    expect(t.editor.beside.info().standing).toBe(false);
    expect(t.editor.beside.group.visible).toBe(false);
    expect(own.parent).toBeNull();
    menu.section = "your-look";
    step();
    expect(t.editor.beside.info().standing).toBe(true);
    menu.open = false;
    step();
    expect(t.editor.beside.info().standing).toBe(false);
  });

  it("draws no small view on the card in a headset, where their whole body stands beside the menu instead", () => {
    const t = setUp();
    t.controls.signal("menuOpen");
    t.controls.setMoving("headset");
    const card = t.controls.view().sections.find((s) => s.id === "your-look")!.card!;
    expect(card.draw).toBeUndefined();
    expect(t.editor.preview.info().drawn).toBe(0);
  });

  it("tries a hat for sale on the preview, wears nothing until it is bought, and wears it once it is", async () => {
    // docs/plans/selling-a-paid-item-and-skin.md, step 2: a paid hat in "Your look". Its price on its row; a press tries it
    // on their own preview only; "Buy" is their sign-in address's panel; bought, it is worn through the page's own wear.
    const controls = createControls({ title: "A world" });
    const kept: Look = generatedLook("paid hat test");
    let wearing = "";
    let theirs = false;
    let buyWorks = false;
    const worn: string[] = [];
    const bought: string[] = [];
    const CROWN = `37303:${"a".repeat(64)}:crown`;
    const said: string[] = [];
    controls.onSay((t) => void said.push(t));
    const editor = addLookEditor(controls, {
      look: () => kept,
      save: () => {},
      hats: () => ({
        list: [{ item: CROWN, title: "Crown", ...(theirs ? {} : { price: "1,000 sats" }) }],
        wearing,
        // As the Bag's wear does: a paid hat that isn't theirs is refused.
        wear: async (item) => (item && !theirs ? { ok: false, said: "Buy it first." } : (worn.push(item), (wearing = item), { ok: true, said: "On." })),
        buy: async (item) => (bought.push(item), buyWorks ? ((theirs = true), { ok: true, said: "Crown is yours, in every world." }) : { ok: false, said: "Not bought: nothing was charged for Crown." }),
        modelOf: async () => null,
      }),
    });
    const labels = () => controls.view().sections.find((s) => s.id === "your-look")!.items.map((i) => i.label);
    const press = async (id: string) => {
      expect(controls.run(id), id).toBe(true);
      for (let i = 0; i < 3; i++) await new Promise((ok) => setTimeout(ok, 0));
    };
    await press("your-look-part-hat");
    expect(labels()).toContain("Crown · 1,000 sats");
    expect(labels()).not.toContain("Buy Crown · 1,000 sats");
    // Tried on: on their preview only. Nothing is worn, and "Buy" is offered.
    await press("your-look-hat-0");
    expect(worn).toEqual([]);
    expect(said.at(-1)).toBe("Trying Crown on: only you see it. Buy it to wear it, 1,000 sats.");
    expect(labels()).toContain("Buy Crown · 1,000 sats");
    expect(editor.preview.info().hat).toBe("");
    // A purchase that fails wears nothing.
    await press("your-look-hat-buy");
    expect([bought, worn, said.at(-1)]).toEqual([[CROWN], [], "Not bought: nothing was charged for Crown."]);
    // Bought: worn, and the row is the hat's plain name.
    buyWorks = true;
    await press("your-look-hat-buy");
    expect([worn, wearing, said.at(-1)]).toEqual([[CROWN], CROWN, "Crown is yours, in every world. You're wearing it."]);
    expect(labels()).toContain("Crown");
    expect(labels()).not.toContain("Buy Crown · 1,000 sats");
  });

  it("says where a paid hat of theirs is seen by nobody else, while they don't show what they bought", async () => {
    // paying-for-things.md decision 14: "Show what I bought" off, their paid hat is worn for them alone.
    const controls = createControls({ title: "A world" });
    const said: string[] = [];
    controls.onSay((t) => void said.push(t));
    const CROWN = `37303:${"a".repeat(64)}:crown`;
    const CAP = `37303:${"a".repeat(64)}:cap`;
    let wearing = "";
    let shows = false;
    addLookEditor(controls, {
      look: () => generatedLook("unseen"),
      save: () => {},
      hats: () => ({ list: [{ item: CROWN, title: "Crown", bought: true }, { item: CAP, title: "Cap" }], wearing, showsBought: shows, wear: async (item) => ((wearing = item), { ok: true, said: `You are wearing ${item === CROWN ? "Crown" : "Cap"}.` }) }),
    });
    const labels = () => controls.view().sections.find((s) => s.id === "your-look")!.items.map((i) => i.label);
    const run = async (id: string) => (controls.run(id), await new Promise((ok) => setTimeout(ok, 0)));
    await run("your-look-part-hat");
    expect(labels()).toContain("Crown · only you see it");
    expect(labels()).toContain("Cap");
    expect(labels()).toContain('"Show what I bought" is off: nobody here sees a paid hat on you. Turn it on in your Bag.');
    await run("your-look-hat-0");
    expect(said.at(-1)).toBe('You are wearing Crown. Only you see it: "Show what I bought" is off, in your Bag.');
    await run("your-look-done");
    expect(labels()).toContain("Hat: Crown, only you see it");
    // Showing what they bought: named as any hat, and nothing more is said.
    shows = true;
    await run("your-look-part-hat");
    expect(labels()).toContain("Crown");
    expect(labels().some((l) => /only you see it|Show what I bought/.test(l ?? ""))).toBe(false);
  });

  it("takes a tried hat off the preview when its choices are left, and shows it in the Hat row while it is on", async () => {
    const controls = createControls({ title: "A world" });
    const CROWN = `37303:${"a".repeat(64)}:crown`;
    addLookEditor(controls, { look: () => generatedLook("try off"), save: () => {}, hats: () => ({ list: [{ item: CROWN, title: "Crown", price: "1,000 sats" }], wearing: "", wear: async () => ({ ok: false, said: "" }), buy: async () => ({ ok: false, said: "" }) }) });
    const labels = () => controls.view().sections.find((s) => s.id === "your-look")!.items.map((i) => i.label);
    const run = async (id: string) => (controls.run(id), await new Promise((ok) => setTimeout(ok, 0)));
    await run("your-look-part-hat");
    await run("your-look-hat-0");
    await run("your-look-done");
    expect(labels()).toContain("Hat: None");
    await run("your-look-part-hat");
    await run("your-look-hat-0");
    controls.signal("menuClose");
    await run("your-look-done");
    expect(labels()).toContain("Hat: None");
  });

  it("lists their hats in a Hat row after On top: one press wears one, another takes it off, and nothing is kept in the look", async () => {
    const controls = createControls({ title: "A world" });
    const kept: Look = generatedLook("hat test");
    const saved: Look[] = [];
    let wearing = "";
    const asked: string[] = [];
    const list = [
      { item: `37303:${"a".repeat(64)}:party`, title: "Party hat" },
      { item: `37303:${"a".repeat(64)}:crown`, title: "Crown" },
    ];
    const said: string[] = [];
    controls.onSay((t) => void said.push(t));
    addLookEditor(controls, {
      look: () => kept,
      save: (look) => void saved.push(look),
      hats: () => ({ list, wearing, wear: async (item) => (asked.push(item), (wearing = item), { ok: true, said: item ? "On." : "Off." }) }),
    });
    const labels = () => controls.view().sections.find((s) => s.id === "your-look")!.items.map((i) => i.label);
    const press = async (id: string) => {
      expect(controls.run(id), id).toBe(true);
      for (let i = 0; i < 3; i++) await new Promise((ok) => setTimeout(ok, 0));
    };
    const parts = labels().map((l) => l.split(":")[0]);
    expect(parts.indexOf("Hat")).toBe(parts.indexOf("On top") + 1);
    expect(labels()).toContain("Hat: None");
    await press("your-look-part-hat");
    expect(labels()).toEqual(expect.arrayContaining(["Party hat", "Crown", "No hat", "Done"]));
    await press("your-look-hat-1");
    expect([wearing, said.at(-1)]).toEqual([list[1]!.item, "On."]);
    // The one worn, pressed again: off.
    await press("your-look-hat-1");
    expect(wearing).toBe("");
    await press("your-look-hat-0");
    await press("your-look-hat-none");
    expect(asked).toEqual([list[1]!.item, "", list[0]!.item, ""]);
    await press("your-look-hat-0");
    await press("your-look-done");
    expect(labels()).toContain("Hat: Party hat");
    // A hat is worn, not part of the look: nothing to keep, nothing saved.
    expect(labels()).not.toContain("Keep this look");
    expect(saved).toEqual([]);
  });

  it("says so where no hat in their bag can be worn here, and has no Hat row where hats aren't worn at all", async () => {
    const withNone = createControls({ title: "A world" });
    addLookEditor(withNone, { look: () => generatedLook("x"), save: () => {}, hats: () => ({ list: [], wearing: "", wear: async () => ({ ok: true, said: "" }) }) });
    expect(withNone.run("your-look-part-hat")).toBe(true);
    for (let i = 0; i < 3; i++) await new Promise((ok) => setTimeout(ok, 0));
    expect(withNone.view().sections.find((s) => s.id === "your-look")!.items.map((i) => i.label)).toContain("No hat in your bag can be worn here.");
    const without = createControls({ title: "A world" });
    addLookEditor(without, { look: () => generatedLook("x"), save: () => {}, hats: () => null });
    expect(without.view().sections.find((s) => s.id === "your-look")!.items.map((i) => i.label).some((l) => l.startsWith("Hat:"))).toBe(false);
  });

  it("offers hats given to everyone after theirs, faint, and one press wears one (and the page's wear puts it in the bag)", async () => {
    const controls = createControls({ title: "A world" });
    const crown = { item: `37303:${"a".repeat(64)}:crown`, title: "Crown" };
    const party = { item: `37303:${"a".repeat(64)}:party`, title: "Party hat" };
    let list = [crown];
    let wearing = "";
    addLookEditor(controls, {
      look: () => generatedLook("x"),
      save: () => {},
      // The page's wear puts an offered one in the bag: after it, it is theirs.
      hats: () => ({ list, offered: [crown, party], wearing, wear: async (item) => ((wearing = item), item && !list.some((x) => x.item === item) && (list = [...list, { item, title: item.endsWith("party") ? "Party hat" : "?" }]), { ok: true, said: "On." }) }),
    });
    const rows = () => controls.view().sections.find((s) => s.id === "your-look")!.items;
    const press = async (id: string) => {
      expect(controls.run(id), id).toBe(true);
      for (let i = 0; i < 3; i++) await new Promise((ok) => setTimeout(ok, 0));
    };
    await press("your-look-part-hat");
    // Theirs first; the offered one they already have is listed once.
    expect(rows().map((i) => i.label)).toEqual(expect.arrayContaining(["Crown", "Party hat", "No hat", "Done"]));
    expect(rows().filter((i) => i.label === "Crown")).toHaveLength(1);
    expect(rows().find((i) => i.id === "your-look-hat-offered-0")!.label).toBe("Party hat");
    expect(rows().find((i) => i.id === "your-look-hat-offered-0")!.faint).toBe(true);
    await press("your-look-hat-offered-0");
    expect(wearing).toBe(party.item);
    // Now in their bag: listed as theirs, not faint.
    expect(rows().find((i) => i.label === "Party hat")!.id).toBe("your-look-hat-1");
    await press("your-look-done");
    expect(rows().map((i) => i.label)).toContain("Hat: Party hat");
  });
});

