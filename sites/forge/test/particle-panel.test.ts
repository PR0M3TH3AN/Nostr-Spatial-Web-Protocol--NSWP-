import * as T from "three";
import { afterEach, expect, it, vi } from "vitest";
import type { UiAction } from "nswp-sdk/ui";
import type { WorldKit } from "../../shared/world.js";
import { controls, toTrack, type Range } from "../src/effect-editor.js";
import { styleOf } from "../src/effect-style.js";
import type { Forge } from "../src/forge.js";
import { readEffects, site } from "../src/fx-data.js";
import { particlePanel } from "../src/particle-panel.js";
import { fromHue, particlePages, particleTools, toHue } from "../src/particle-tool.js";
import { LocalReflection } from "../src/local-reflection.js";
import { studio, type Studio } from "../src/voxel/studio.js";
import { smallPage } from "./small-dom.js";

function setUp(inXR = false) {
  const page = smallPage(), past: Studio[] = [], rows: UiAction[] = [], camera = new T.PerspectiveCamera(70, 1.6, 0.05, 200);
  for (const [k, v] of Object.entries(page.globals)) vi.stubGlobal(k, v);
  const f = {
    group: new T.Group(), inXR, away: false, playing: false, mode: "off", panel: "terrain", editorCamera: camera, view: { landing: false },
    pen: { enabled: false }, elevation: { open: false }, wrist: { open: vi.fn(), home: vi.fn() }, closeStudio: vi.fn(), refuse: vi.fn(),
    blockout: { state: studio(), tool: null as string | null },
    fx: { probe: new LocalReflection(), draft: site("Emitter"), selected: 3, poseIndex: 0 },
    setMode(_: string, tool: string | null = null) { f.blockout.tool = tool; },
    undo: vi.fn(async () => { f.blockout.state = past.pop()!; }), redo: vi.fn(),
  };
  const kit = { scene: new T.Scene(), head: new T.Vector3(0, 1.6, 0), controls: { add: vi.fn(), say: vi.fn() } };
  const change = async (apply: (s: Studio) => void) => {
    const next = structuredClone(f.blockout.state);
    apply(next);
    if (next.paint?.effects) next.paint.effects = readEffects(next.paint.effects);
    past.push(f.blockout.state);
    f.blockout.state = next;
  };
  const tool = particleTools(f as unknown as Forge, kit as unknown as WorldKit, (a) => rows.push(a), change);
  const panel = particlePanel(tool, f as unknown as Forge);
  const root = panel.host.shadowRoot as unknown as import("./small-dom.js").Small;
  const settle = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); panel.update(); };
  return { page, past, rows, f, kit, tool, panel, root, settle, run: (id: string, v?: string) => rows.find((r) => r.id === "fg-particle-" + id)!.act(v) };
}
afterEach(() => vi.unstubAllGlobals());

afterEach(() => { vi.restoreAllMocks(); });
it("opens over the world with fire in it, and gives the world back", async () => {
  const { f, kit, tool, panel, root, settle } = setUp();
  panel.update();
  expect(panel.host.hidden).toBe(true);
  (f as unknown as Forge).openParticles!();
  await settle();
  expect(panel.host.hidden).toBe(false);
  expect(root.find("Name of the effect").value).toBe("Fire");
  expect(root.find("Fire", "button").getAttribute("aria-pressed")).toBe("true");
  expect(tool.frame(1 / 60)).toBe(true);
  expect(f.group.visible).toBe(false);
  expect(tool.view.root.parent).toBe(kit.scene);
  expect(tool.view.batch.live).toBeGreaterThan(50);
  root.find("Done").press();
  panel.update();
  expect(panel.host.hidden).toBe(true);
  expect(f.group.visible).toBe(true);
  expect(tool.view.root.parent).toBeNull();
  expect(tool.frame(1 / 60)).toBe(false);
});

it("shows a drag at once and saves it as one step when it is let go", async () => {
  const { f, past, tool, root, settle } = setUp();
  tool.open();
  await settle();
  const rate = controls.find((c) => c.id === "rate") as Range, slide = root.all.find((c) => c.id === "fx-rate")!;
  expect(slide.value).toBe(String(toTrack(rate, 192)));
  for (const n of [250, 300, 380]) { slide.value = String(toTrack(rate, n)); slide.press("oninput"); }
  expect(tool.editor.current.rate).toBeGreaterThan(370);
  expect(past).toHaveLength(0);
  slide.press("onchange");
  await settle();
  expect(past).toHaveLength(1);
  expect(f.blockout.state.paint!.effects!.recipes!.Fire!.rate).toBeGreaterThan(370);
  root.find("Back to the original").press();
  await settle();
  expect(f.blockout.state.paint?.effects?.recipes).toBeUndefined();
});

it("builds an effect of one's own, names it and takes it to the world", async () => {
  const { f, kit, tool, root, settle } = setUp();
  tool.open();
  await settle();
  root.find("New effect").press();
  await settle();
  const name = root.find("Name of the effect");
  expect(name.disabled).toBe(false);
  name.value = "Blue embers"; name.press("onchange");
  await settle();
  const ink = root.all.find((c) => c.id === "fx-tint")!;
  ink.value = "#3366ff"; ink.press("onchange");
  await settle();
  root.find("Star", "button").press();
  await settle();
  root.find("Add a layer").press();
  await settle();
  expect(tool.editor.mine[0]).toMatchObject({ name: "Blue embers", tint: 0x3366ff, look: "Star", also: [{ title: "Layer 2" }] });
  await root.find("Paint a patch").press();
  await settle();
  expect(tool.shown).toBe(false);
  expect(f.blockout.tool).toBe("effect");
  expect(f.fx.draft).toMatchObject({ kind: "Paint", own: tool.editor.mine[0].id });
  expect(f.fx.selected).toBe(-1);
  expect(kit.controls.say).toHaveBeenCalledWith("Drag over the ground or a wall to paint Blue embers.");
});

it("puts a ready-made effect in the world only when it is used", async () => {
  // Its number is drawn by chance. Here the lowest free one, which is the hardest case.
  vi.spyOn(Math, "random").mockReturnValue(0);
  const { f, tool, root, settle } = setUp();
  tool.open();
  await settle();
  root.find("Portal", "button").press();
  await settle();
  expect(root.find("Name of the effect").value).toBe("Portal");
  expect(f.blockout.state.paint?.effects?.own).toBeUndefined();
  await root.find("Place in the world").press();
  await settle();
  expect(f.blockout.state.paint!.effects!.own).toHaveLength(1);
  expect(f.fx.draft).toMatchObject({ kind: "Emitter", own: 1 });
});

it("keeps the world's keys quiet, undoes with the usual ones and closes with Escape", async () => {
  const { f, page, tool, settle } = setUp();
  tool.open();
  await settle();
  expect(page.key({ key: "Delete" })).toBe(true);
  expect(page.key({ key: "b" })).toBe(true);
  expect(page.key({ key: "z", code: "KeyZ", ctrlKey: true })).toBe(true);
  expect(f.undo).toHaveBeenCalledOnce();
  page.key({ key: "Escape" });
  expect(tool.shown).toBe(false);
  expect(page.key({ key: "Delete" })).toBe(false);
});

it("lets any other tool have the world back", async () => {
  const { f, tool, settle } = setUp();
  tool.open();
  await settle();
  f.blockout.tool = "wall";
  expect(tool.frame(1 / 60)).toBe(false);
  expect(f.group.visible).toBe(true);
});

it("has every setting on the wrist too, and changes the same effect", async () => {
  const { rows, f, tool, run, settle } = setUp(true);
  tool.open();
  await settle();
  expect(f.panel).toBe("particles");
  for (const c of controls) expect(rows.some((r) => r.id.startsWith("fg-particle-set-") && r.id.endsWith("-" + c.id.replace(".", "-"))), c.id).toBe(true);
  for (const r of rows.filter((r) => /-(set|pick|layer)-/.test(r.id))) expect(particlePages.filter((p) => p.rows.test(r.id)), r.id).toHaveLength(1);
  const rate = rows.find((r) => r.id === "fg-particle-set-birth-rate")!;
  expect(rate.hidden!()).toBe(false);
  expect(rate.slider!.text!()).toBe("192");
  run("set-birth-rate", "1000");
  await settle();
  expect(tool.editor.current.rate).toBe(576);
  run("set-look-tint");
  const hue = rows.find((r) => r.id === "fg-particle-set-look-tint-ink-0")!;
  expect(hue.hidden!()).toBe(false);
  hue.act("220");
  await settle();
  expect(toHue(tool.editor.current.tint)[0]).toBe(220);
  run("done");
  expect(rate.hidden!()).toBe(true);
  expect(f.group.visible).toBe(true);
});

it("turns colors into hue, strength and brightness and back", () => {
  for (const c of [0xff8721, 0x3366ff, 0xffffff, 0x000000, 0x5ad1ff]) {
    const back = fromHue(...toHue(c));
    for (const shift of [16, 8, 0]) expect(Math.abs(((back >> shift) & 255) - ((c >> shift) & 255))).toBeLessThanOrEqual(4);
  }
});

it("stands still in the headset where it was opened, at its true size", async () => {
  const { tool, settle, kit } = setUp(true);
  tool.open("Fire");
  await settle();
  tool.frame(1 / 72);
  const at = tool.view.root.position.clone();
  expect(tool.view.root.scale.x).toBeGreaterThan(0.5);
  expect(at.distanceTo(kit.head)).toBeGreaterThan(1.4);
  kit.head.x += 0.4;
  tool.frame(1 / 72);
  expect(tool.view.root.position).toEqual(at);
  expect(styleOf(undefined, "Fire").layers).toHaveLength(3);
});

it("starts a new effect without the last one's smoke, and flies on when only a setting changes", async () => {
  const { tool, root, settle } = setUp();
  tool.open();
  await settle();
  const before = tool.view.batch.live;
  expect(before).toBeGreaterThan(50);
  await tool.editor.set("rate", 40);
  await settle();
  expect(tool.view.batch.live).toBe(before);
  root.find("New effect").press();
  await settle();
  expect(tool.view.batch.live).toBe(0);
  tool.choose(tool.choices.find((c) => c.name === "Candle")!.key);
  const candle = tool.view.batch.live;
  expect(candle).toBeGreaterThan(0);
  await tool.editor.set("speed", 900);
  await settle();
  expect(typeof tool.editor.key).toBe("number");
  expect(tool.view.batch.live).toBe(candle);
});

it("previews the five new effects and compares soft intersections without editing the world", async () => {
  const { tool, root, settle, past, run } = setUp();
  tool.open();
  await settle();
  for (const preset of ["Welding sparks", "Cooling embers", "Steam vent", "Underwater bubbles", "Drifting dust"]) {
    root.find(preset, "button").press();
    await settle();
    expect(tool.editor.name).toBe(preset);
    tool.frame(1 / 60);
    expect(tool.view.batch.live).toBeGreaterThan(0);
  }
  expect(root.textContent).toContain("KiB/frame");
  const toggle = root.find("Soft intersections", "button");
  const old = tool.soft;
  toggle.press();
  expect(tool.soft).toBe(!old);
  expect(toggle.getAttribute("aria-pressed")).toBe(String(!old));
  run("soft");
  expect(tool.soft).toBe(old);
  const lit = tool.litSmoke;
  root.find("Scene lighting for smoke","button").press();
  expect(tool.litSmoke).toBe(!lit);
  run("litSmoke");
  expect(tool.litSmoke).toBe(lit);
  expect(past).toHaveLength(0);
});
