import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanMenuWorld } from "@nswp/core";

/**
 * Every tab the kit itself makes passes a client's own rule for a tab's id, so none is dropped from a client's menu
 * (BitPortal's) with its rows. Kit 0.99.0's VR way named three tabs longer than twelve letters, and a flat screen in
 * BitPortal's shell never showed them: the kit's trials read the world's own menu, so none saw it.
 *
 * This reads the kit's source for every tab it can make: a section it adds (`addSection({ id })`), a section it
 * hands out (`(): UiSection => ({ id })`), the model's own tabs, and every row's `section`, since a row naming a tab
 * nobody added makes that tab. Constants are followed to their values. Each is put to `cleanMenuWorld`, the very
 * reading a client's menu does.
 */
const src = join(dirname(fileURLToPath(import.meta.url)), "..", "src");
const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : f.endsWith(".ts") ? [join(dir, f)] : []));
const sources = files(src).map((f) => ({ file: relative(src, f).replaceAll("\\", "/"), text: readFileSync(f, "utf8") }));
const constants = new Map<string, string>();
for (const { text } of sources) for (const m of text.matchAll(/export const ([A-Z][A-Z0-9_]*) = "([^"]*)";/g)) constants.set(m[1]!, m[2]!);
const value = (quoted: string | undefined, name: string | undefined): string | null => quoted ?? (name ? (constants.get(name) ?? null) : null);

/** Every tab id the kit can make, and where. */
const found: { id: string; where: string }[] = [];
for (const { file, text } of sources) {
  const take = (re: RegExp) => {
    for (const m of text.matchAll(re)) {
      const id = value(m[1], m[2]);
      if (id !== null) found.push({ id, where: file });
    }
  };
  take(/addSection\(\{[\s\S]{0,240}?\bid:\s*(?:"([^"]+)"|([A-Z][A-Z0-9_]*))/g);
  take(/UiSection => \(\{\s*id:\s*(?:"([^"]+)"|([A-Z][A-Z0-9_]*))/g);
  take(/\bsection:\s*(?:"([^"]+)"|([A-Z][A-Z0-9_]*\b))(?!\s*[(.])/g);
  if (file === "ui/model.ts") take(/\{\s*id:\s*"([a-z][^"]*)",\s*label:\s*"[^"]+",\s*icon:\s*"/g);
}
const takes = (id: string): boolean => !!cleanMenuWorld({ sections: [{ id, label: "a tab", rows: [] }] }, { own: true })?.sections.length;
/** The kit's one-time questions on moving are never described to a client, which asks its own (menu-above.ts, `CLIENTS`). */
const askedByTheClient = async (): Promise<readonly string[]> => (await import("../src/ui/model.js")).KIT_QUESTION_TABS;

describe("every tab the kit makes", () => {
  it("is found here, the VR way's among them", () => {
    const ids = new Set(found.map((f) => f.id));
    for (const id of ["you", "room", "sound", "camera", "panels", "bl-asks", "bl-wallet", "bl-files"]) expect(ids, id).toContain(id);
    expect(ids.size).toBeGreaterThan(15);
  });

  it("passes a client's own rule for a tab's id: twelve letters at most, lowercase, from a letter", async () => {
    const never = await askedByTheClient();
    const refused = found.filter((f) => !never.includes(f.id) && !takes(f.id)).map((f) => `${f.where}: "${f.id}"`);
    expect(refused).toEqual([]);
  });
});

describe("the VR way's three tabs, in a client's menu", () => {
  const fake = {
    state: "unlocked",
    vr: ["wallet", "files", "buy", "post", "lists"],
    host: "bitlogin.network",
    panel: false,
    guest: null,
    confirming: { confirm: "ab".repeat(12), what: "pay", sats: 21, fee: 1, shown: 0 },
    onChange: () => () => {},
    onRefusedWords: () => () => {},
    walletState: async () => ({ balance: 21, mints: [] }),
    filesList: async () => [],
  };
  beforeEach(() => {
    vi.resetModules();
    const kept = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
    vi.doMock("../src/ui/identity.js", () => ({ worldSigner: () => fake }));
  });
  afterEach(() => {
    vi.doUnmock("../src/ui/identity.js");
    vi.unstubAllGlobals();
  });

  it("arrive there for a page of the client's own (BitPortal's room), when the signer's state has vr", async () => {
    const { createControls } = await import("../src/ui/model.js");
    const { addVrWayControls } = await import("../src/ui/vr-way-controls.js");
    const { describeWorld } = await import("../src/menu-above.js");
    const controls = createControls({ title: "A world" });
    controls.addSection({ id: "you", label: "You" });
    addVrWayControls(controls);
    // What the page says of itself, read as the client reads it. (Above a world, a client takes only
    // `MENU_LIMITS.ownTabs` tabs of a world's own: that is put to the orchestrator, and not settled here.)
    const read = cleanMenuWorld(describeWorld(controls.view(), {}, "", true), { own: true });
    expect(read?.sections.map((s) => s.id)).toEqual(expect.arrayContaining(["bl-asks", "bl-wallet", "bl-files"]));
  });
});
