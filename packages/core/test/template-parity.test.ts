// scripts/template-parity.mjs: our worlds' page against the world template's, read as text (docs/backlog/
// the-template-keeps-up-with-our-worlds.md). What it reads of a page, how it compares, and that every difference
// written down says why and when.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { blank, checkExceptions, compare, heldPage, interfaceNames, kitCalls, kitImports, namesOfOurs, pageNames, templateRead } from "../../../scripts/template-parity.mjs";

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
    // The template's page names the newer entries by their file, so that an older world's tsconfig.json needn't name them.
    const byFile = 'import { keepMenu, type KeptMenu } from "../../vendor/nswp/sdk/menu-above.js";\nimport { createAsk } from "./ask.js";';
    expect([...kitImports(byFile)]).toEqual(["import.keepMenu"]);
  });

  it("reads the calls a page makes on what it imports from the kit, by name: not a comment's, another object's or a local one's", () => {
    const page = `import { arrival, portal, createLeadHand } from "nswp-sdk";\nconst place = arrival.mainPlace();\nawait portal . main(place, {});\n// arrival.atHome()\nconst s = "portal.go(";\nmy.arrival.read();\nconst portalish = { go() {} }; portalish.go();\nconst hand = createLeadHand(); hand.order([], 0);`;
    expect([...kitCalls(page)].sort()).toEqual(["arrival.mainPlace", "portal.main"]);
  });

  it("would have caught the template's missing door to the main place: no arrival.mainPlace(), no portal.main", () => {
    // Template 294 (2026-12-16): the template held arrival and portal and imported mainDoorTries, and had no Travel
    // row to the main place and no way through its door. Only the calls showed it.
    const ours = namesOfOurs(`import { arrival, portal } from "nswp-sdk";\nimport { mainDoorTries } from "nswp-sdk/home";\nconst m = arrival.mainPlace();\nif (m) void portal.main(m, {}); mainDoorTries({});\nportal.go(dest, {});`);
    const before = namesOfOurs(`import { arrival, portal } from "nswp-sdk";\nimport { mainDoorTries } from "nswp-sdk/home";\nmainDoorTries({});\nportal.go(dest, {});`);
    expect(compare(ours, before, []).missing).toEqual(["arrival.mainPlace", "portal.main"]);
    const after = namesOfOurs(`import { arrival, portal } from "nswp-sdk";\nimport { mainDoorTries } from "nswp-sdk/home";\nconst mainPlace = arrival.mainPlace();\nconst goMain = () => portal.main(mainPlace, {}); mainDoorTries({});\nportal.go(d, {});`);
    expect(compare(ours, after, []).missing).toEqual([]);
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
    expect(r).toEqual({ missing: ["d"], owed: [], due: [], excepted: ["b"], waiting: [], stale: ["c"] });
  });

  it("holds the template to what the last released kit's page had; a name new since is owed by its next vendoring, not failed", () => {
    const ours = new Set(["a", "old", "new", "written"]);
    const theirs = new Set(["a"]);
    // Our page at the last released kit had `old` and `written`; `new` came after it.
    const released = new Set(["a", "old", "written"]);
    const r = compare(ours, theirs, [{ name: "written", reason: "a reason", accepted: "2026-12-04" }], released);
    expect(r).toEqual({ missing: ["old"], owed: ["new"], due: [], excepted: ["written"], waiting: [], stale: [] });
    // The newest release has `new` already: due now, though nothing fails on it until the release after.
    expect(compare(ours, theirs, [], released, new Set(["a", "old", "written", "new"]))).toMatchObject({ missing: ["old", "written"], owed: ["new"], due: ["new"] });
    expect(compare(ours, theirs, [], released, released)).toMatchObject({ owed: ["new"], due: [] });
    // Without the last release's page (mid-release, not yet committed), everything lacking is held to, as before.
    expect(compare(ours, theirs, [], null)).toEqual({ missing: ["new", "old", "written"], owed: [], due: [], excepted: [], waiting: [], stale: [] });
  });

  // A release's cycle, in a repository of its own: the template is held to our page at the release before the one
  // committed, read from what is committed, so a cut (its version rewritten, not yet committed, as release:prepare does
  // before its gate) is judged as its step 0 was, and main is never held to what the template can't yet have.
  it("holds the template to our page at the release before the one committed, mid-cut too", () => {
    const dir = mkdtempSync(join(tmpdir(), "parity-held-"));
    const git = (...a: string[]) => execFileSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@example.invalid", ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    const write = (version: string, names: string[]) => {
      mkdirSync(join(dir, "packages/core/src"), { recursive: true });
      mkdirSync(join(dir, "sites/shared"), { recursive: true });
      writeFileSync(join(dir, "packages/core/src/constants.ts"), `export const KIT_VERSION = "${version}";\n`);
      writeFileSync(join(dir, "sites/shared/world.ts"), `export interface WorldKit {\n${names.map((n) => `  ${n}: number;\n`).join("")}}\n`);
    };
    const held = () => {
      const h = heldPage(dir);
      return h && { version: h.version, since: h.since, names: [...namesOfOurs(h.text)].sort() };
    };
    const latest = () => [...namesOfOurs(heldPage(dir)!.latest)].sort();
    try {
      git("init", "-q", "-b", "main");
      write("0.1.0", ["a"]);
      git("add", "-A");
      git("commit", "-q", "-m", "Kit 0.1.0");
      write("0.2.0", ["a", "b"]);
      git("commit", "-q", "-am", "Kit 0.2.0");
      // After 0.2.0 is released, before the template catches up: held to 0.1.0's page, so `b` is owed, not failed.
      write("0.2.0", ["a", "b", "c"]);
      git("commit", "-q", "-am", "work after 0.2.0");
      expect(held()).toEqual({ version: "0.1.0", since: "0.2.0", names: ["kit.a"] });
      // `b` came out in 0.2.0, so it is due; `c` is still to come out.
      expect(latest()).toEqual(["kit.a", "kit.b"]);
      const theirs = new Set<string>();
      const ours = new Set(["kit.a", "kit.b", "kit.c", "kit.d"]);
      expect(compare(ours, theirs, [], new Set(held()!.names))).toMatchObject({ missing: ["kit.a"], owed: ["kit.b", "kit.c", "kit.d"] });
      // The cut of 0.3.0: its version written and not committed, and a name new in it: judged as step 0 was.
      write("0.3.0", ["a", "b", "c", "d"]);
      expect(held()).toEqual({ version: "0.1.0", since: "0.2.0", names: ["kit.a"] });
      // 0.3.0 committed: now 0.2.0's names are held to, and what came since is owed.
      git("commit", "-q", "-am", "Kit 0.3.0");
      expect(held()).toEqual({ version: "0.2.0", since: "0.3.0", names: ["kit.a", "kit.b"] });
      expect(compare(ours, new Set(["kit.a"]), [], new Set(held()!.names))).toMatchObject({ missing: ["kit.b"], owed: ["kit.c", "kit.d"] });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("says which copy of the template it read, when it was fetched, and how to have a newer one", () => {
    const dir = mkdtempSync(join(tmpdir(), "parity-read-"));
    const at = (folder: string) => (...a: string[]) => execFileSync("git", ["-C", folder, "-c", "user.name=t", "-c", "user.email=t@example.invalid", ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
    const [theirs, copy] = [join(dir, "theirs"), join(dir, "copy")];
    try {
      mkdirSync(theirs);
      const main = at(theirs);
      main("init", "-q", "-b", "main");
      main("commit", "-q", "--allow-empty", "-m", "one");
      execFileSync("git", ["clone", "-q", theirs, copy], { stdio: "ignore" });
      const one = main("rev-parse", "--short=8", "HEAD");
      expect(templateRead(copy, "origin/main")!.words).toBe(`origin/main at ${one}`);
      main("commit", "-q", "--allow-empty", "-m", "two");
      // Nothing is fetched by asking: the copy's own main, still, and the way to a newer one.
      expect(templateRead(copy, "origin/main")).toEqual({ words: `origin/main at ${one}`, newer: `git -C ${copy} fetch origin` });
      at(copy)("fetch", "-q", "origin");
      const two = main("rev-parse", "--short=8", "HEAD");
      expect(templateRead(copy, "origin/main")!.words).toMatch(new RegExp(`^origin/main at ${two}, last fetched \\d{4}-\\d{2}-\\d{2} \\d{2}:\\d{2}$`));
      expect(templateRead(copy, null)!.words).toBe(`its working files, on ${one}, 1 behind its origin/main`);
      expect(templateRead(copy, "origin/none")).toBeNull();
      expect(templateRead(copy, main("rev-parse", "HEAD"))!.words).toBe(`commit ${two}`);
      // A folder that is no checkout is read as it is.
      expect(templateRead(dir, null)!.words).toBe("its working files");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("reads our own repository's held page: the release before the one this checkout has committed", () => {
    const h = heldPage(root);
    expect(h).not.toBeNull();
    const committed = /KIT_VERSION = "(\d+\.\d+\.\d+)"/.exec(execFileSync("git", ["-C", root, "show", "HEAD:packages/core/src/constants.ts"], { encoding: "utf8" }))![1];
    expect(h!.since).toBe(committed);
    expect(h!.version).not.toBe(committed);
    expect(h!.commit).toMatch(/^[0-9a-f]{8}$/);
    expect(namesOfOurs(h!.text).has("kit.scene")).toBe(true);
  });

  it("tells what is written down as owed from what was decided, and says it until the template has it", () => {
    const written = [
      { name: "ours", reason: "our worlds' own", accepted: "2026-12-02" },
      { name: "pad", reason: "Owed: the buttons", accepted: "2026-12-02", owed: true },
    ];
    expect(compare(new Set(["ours", "pad"]), new Set(), written)).toEqual({ missing: [], owed: [], due: [], excepted: ["ours", "pad"], waiting: ["pad"], stale: [] });
    expect(compare(new Set(["ours", "pad"]), new Set(["pad"]), written)).toMatchObject({ waiting: [], stale: ["pad"] });
    expect(checkExceptions(written)).toEqual([]);
    expect(checkExceptions([{ ...written[1], owed: "yes" }])).toHaveLength(1);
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
    for (const n of ["arrival.mainPlace", "portal.main", "portal.go"]) expect(kitCalls(world).has(n), n).toBe(true);
  });
});
