// scripts/template-parity.mjs: our worlds' page against the world template's, read as text (docs/backlog/
// the-template-keeps-up-with-our-worlds.md). What it reads of a page, how it compares, and that every difference
// written down says why and when.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { blank, checkExceptions, compare, interfaceNames, kitImports, lastReleasedPage, namesOfOurs, pageNames } from "../../../scripts/template-parity.mjs";

const root = join(import.meta.dirname, "../../..");

describe("template:parity", () => {
  it("reads the options a page hands the kit's calls, nested ones too, and its controls calls; not a function's body", () => {
    const page = `
      const a = createXrInput({
        renderer,
        holding: () => (x ? 1 : -1),
        // sticksTaken: () => no, a comment
        stepFrom: (i) => {
          const spot = { notAKey: 1 };
          if (spot) stepTo(spot);
        },
        menu: "a { b: c } string",
        onSecond: () => void x.second(),
      });
      const p = createPresence({ scene, arrival: () => ({ places, jump: (fn) => fn() }), ...(rule === "none" ? {} : { items, itemsRule: () => rule }), heldClearOf });
      const re = /[{(]/g;
      controls.setMoving("casual");
      controls . say("x");
      const c = createConsole(controls, { renderer, ask: (o) => panels?.keyboard.ask(o) });
    `;
    expect([...pageNames(page)].sort()).toEqual(
      [
        "createXrInput.renderer",
        "createXrInput.holding",
        "createXrInput.stepFrom",
        "createXrInput.menu",
        "createXrInput.onSecond",
        "createPresence.scene",
        "createPresence.arrival",
        "createPresence.arrival.places",
        "createPresence.arrival.jump",
        "createPresence.items",
        "createPresence.itemsRule",
        "createPresence.heldClearOf",
        "createConsole.renderer",
        "createConsole.ask",
        "controls.setMoving",
        "controls.say",
      ].sort(),
    );
    // What can't hold a name is blanked, the same length.
    const text = `a("{") /* { */ // }\nconst r = /[(]/;`;
    expect(blank(text)).toHaveLength(text.length);
    expect(blank(text).replace(/[^{}()[\]]/g, "")).toBe("()");
  });

  it("reads what a page imports from the kit, by name, values only", () => {
    const page = `import { createFrameGuard, type FrameGuard, createTouchPad as pad } from "nswp-sdk/three";\nimport { keepMenu } from 'nswp-sdk/menu-above';\nimport { arrival } from "nswp-sdk";\nimport { parseItem } from "@nswp/core";\nimport * as THREE from "three";`;
    expect([...kitImports(page)].sort()).toEqual(["import.arrival", "import.createFrameGuard", "import.createTouchPad", "import.keepMenu"]);
  });

  it("reads what a page hands a world's code, by name", () => {
    const types = `export interface SceneContext {\n  scene: THREE.Scene;\n  readonly controls: Controls;\n  grabbable(o: T): void;\n  sounds?: Sounds;\n  /**\n   * not: a name\n   */\n}\n`;
    expect([...(interfaceNames(types, "SceneContext") ?? [])]).toEqual(["kit.scene", "kit.controls", "kit.grabbable", "kit.sounds"]);
    expect(interfaceNames(types, "WorldKit")).toBeNull();
  });

  it("fails only on what ours has and the template's doesn't, less what is written down; says what is no longer needed", () => {
    const ours = new Set(["a", "b", "c", "d"]);
    const theirs = new Set(["a", "c", "z"]);
    const r = compare(ours, theirs, [{ name: "b", reason: "a reason", accepted: "2026-12-02" }, { name: "c", reason: "brought across", accepted: "2026-12-01" }]);
    expect(r).toEqual({ missing: ["d"], owed: [], excepted: ["b"], stale: ["c"] });
  });

  it("holds the template to what the last released kit's page had; a name new since is owed by its next vendoring, not failed", () => {
    const ours = new Set(["a", "old", "new", "written"]);
    const theirs = new Set(["a"]);
    // Our page at the last released kit had `old` and `written`; `new` came after it.
    const released = new Set(["a", "old", "written"]);
    const r = compare(ours, theirs, [{ name: "written", reason: "a reason", accepted: "2026-12-04" }], released);
    expect(r).toEqual({ missing: ["old"], owed: ["new"], excepted: ["written"], stale: [] });
    // Without the last release's page (mid-release, not yet committed), everything lacking is held to, as before.
    expect(compare(ours, theirs, [], null)).toEqual({ missing: ["new", "old", "written"], owed: [], excepted: [], stale: [] });
  });

  it("reads our page at the last released kit: the commit that set the KIT_VERSION this checkout has", () => {
    const last = lastReleasedPage(root);
    expect(last).not.toBeNull();
    const version = /KIT_VERSION = "(\d+\.\d+\.\d+)"/.exec(readFileSync(join(root, "packages/core/src/constants.ts"), "utf8"))![1];
    expect(last!.version).toBe(version);
    expect(last!.commit).toMatch(/^[0-9a-f]{8}$/);
    // Its page is a page: WorldKit and the kit's calls are there to read.
    expect(namesOfOurs(last!.text).has("kit.scene")).toBe(true);
  });

  it("each difference written down says why and when; the repository's own list does", () => {
    expect(checkExceptions([{ name: "x", reason: "", accepted: "2026-12-02" }, { name: "y", reason: "a good reason", accepted: "today" }, { reason: "no name here" }])).toHaveLength(3);
    const list = JSON.parse(readFileSync(join(root, "scripts", "template-parity.json"), "utf8")).exceptions;
    expect(list.length).toBeGreaterThan(0);
    expect(checkExceptions(list)).toEqual([]);
    // Each once.
    expect(new Set(list.map((e: { name: string }) => e.name)).size).toBe(list.length);
  });

  it("reads our own page: the calls are there to read, and WorldKit", () => {
    const world = readFileSync(join(root, "sites", "shared", "world.ts"), "utf8");
    const names = pageNames(world);
    for (const n of ["createXrInput.holding", "createXrInput.sticksTaken", "createPresence.heldHold", "createPresence.arrival.jump", "createConsole.ask", "controls.setMoving"]) expect(names.has(n), n).toBe(true);
    expect(interfaceNames(world, "WorldKit")?.has("kit.play")).toBe(true);
    expect(kitImports(world).has("import.createFrameGuard")).toBe(true);
  });
});
