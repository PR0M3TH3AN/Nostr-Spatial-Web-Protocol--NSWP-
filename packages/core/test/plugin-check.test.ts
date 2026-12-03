// The kit's plugin held to the kit (scripts/plugin-check.mjs; docs/plans/kit-plugin-cut.md): every shape of name a
// skill can use, found where the kit has it and said where it hasn't, and what is prose or the builder's own left
// alone. A made-up kit and made-up skills here; the gate's step runs it on the real ones.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error: a script of the repository's, in plain JavaScript.
import { checkSkill, exportsOf, judge, membersOf, readSkill } from "../../../scripts/plugin-check.mjs";

const names = {
  cli: new Set(["check", "make-item", "sign-item", "publish"]),
  npm: { template: new Set(["check", "sign", "announce"]), nswp: new Set(["gate", "release:prepare"]) },
  ctx: new Set(["controls", "addPortal", "grabbable"]),
  entries: new Map([
    ["@nswp/core", new Set(["KIT_VERSION", "encodeLook"])],
    ["nswp-sdk/three", new Set(["createDoorHall", "addLookEditor"])],
  ]),
  plumbing: new Set(["startWorld"]),
  engine: new Set(["frame", "docent", "KIT"]),
  godot: new Set(["frame", "kit", "place"]),
  classes: new Set(["Nswp", "NswpPeople"]),
  env: new Set(["NSWP_TEMPLATE"]),
  templateFiles: ["package.json", "world.json", "src/plumbing/types.ts", "src/scenes/home.ts", "vendor/nswp/nswp-cli.js"],
  nswpHas: (path: string) => ["docs/making-an-item.md", "engines/nswp-engine.js", "plugins/bitportal-kit/skills/start-a-world/SKILL.md"].includes(path),
  fields: { world: new Set(["d", "title", "url", "items"]), item: new Set(["d", "size", "behaviors", "fits"]), list: new Set(["d", "title", "worlds"]), manifest: new Set(["schema", "worlds"]), placement: new Set(["type", "position", "args"]) },
};
const ok = (t: string, kit = "") => expect(judge(t, names, kit), t).toBe(true);
const bad = (t: string, words: RegExp, kit = "") => expect(judge(t, names, kit), t).toMatch(words);
const prose = (t: string) => expect(judge(t, names), t).toBeNull();

describe("a name a skill uses, held to the kit", () => {
  it("knows each shape of the kit's names, and says which isn't the kit's", () => {
    ok("nswp make-item");
    ok("nswp sign-item --host https://x/");
    bad("nswp sign-items", /no such command of the kit's nswp tool/);
    ok("npm run sign");
    ok("npm run gate");
    bad("npm run gate", /template's package.json/, "template");
    ok("ctx.addPortal(destination)");
    bad("ctx.addDoor()", /not a member of the template's scene context/);
    ok("NSWP.docent()");
    bad("NSWP.figures", /not an export of the engine script/);
    ok("Nswp.place");
    bad("Nswp.placeAll", /not in the Godot add-on's Nswp/);
    ok("NswpPeople");
    bad("NswpCrowd", /no such class/);
    ok("nswp-sdk/three");
    bad("nswp-sdk/four", /no such entry/);
    ok("startWorld()");
    bad("startGame()", /not an export/);
    ok("createDoorHall");
    bad("createDoorHalls", /not an export/);
    ok("KIT_VERSION");
    ok("NSWP_TEMPLATE");
    bad("KIT_NUMBER", /not an export of the kit, nor a setting/);
    ok("vendor/nswp/nswp-cli.js");
    bad("vendor/nswp/nswp-tool.js", /no such file or folder in the template/);
    ok("docs/making-an-item.md");
    bad("docs/making-a-door.md", /no such file or folder in NSWP/);
    ok("skills/start-a-world/SKILL.md");
    ok("world.json");
  });

  it("leaves prose, placeholders, a browser's words and the builder's own files alone", () => {
    for (const t of ["use", "things", "d", "naddr1...", "<the public key>", "[x, y, z]", "window.open()", "location.href = ...", "moving()", "teleport()", "addons/nswp/", "sdk/index.js", "dist/", "signed/world.event.json", "Access-Control-Allow-Origin: *"]) prose(t);
    // A scene of their own is checked only for its folder.
    ok("src/scenes/my-game.ts");
    expect(judge("src/scenes/my-game.ts", { ...names, templateFiles: ["package.json"] })).toMatch(/no such folder/);
  });

  it("reads a skill's front matter, spans and blocks, and holds each block's names to the kit", () => {
    const text = [
      "---",
      "name: a-skill",
      "kit: template",
      "---",
      "Run `npm run sign`, then `nswp publish`, and read `docs/making-an-item.md`.",
      "",
      "```sh",
      "npm run check && npx nswp sign-world world.json",
      "```",
      "",
      "```ts",
      'import { createDoorHall, createDoorHalls } from "nswp-sdk/three";',
      'import { startWorld } from "./plumbing/boot.js";',
      "ctx.grabbable(mesh); ctx.useHalls(hall);",
      "```",
      "",
      "```json",
      '{ "d": "my-world", "title": "Mine", "url": "https://x/", "item": "allowed" }',
      "```",
    ].join("\n");
    expect(readSkill(text).front).toEqual({ name: "a-skill", kit: "template" });
    const found = checkSkill(text, names);
    expect(found.map((f: { name: string }) => f.name)).toEqual(["npx nswp sign-world", "createDoorHalls", "ctx.useHalls", '"item"']);
    expect(found.find((f: { name: string }) => f.name === '"item"').why).toMatch(/not a field of a world's words \(WorldInput\)/);
    expect(found.checked).toBeGreaterThanOrEqual(10);
  });

  it("reads the kit's exports and an interface's members from its sources, following export … from", () => {
    const dir = mkdtempSync(join(tmpdir(), "plugin-check-"));
    try {
      writeFileSync(join(dir, "a.ts"), 'export function made() {}\nexport const KIT = 1;\nexport interface Shape { x: number }\nexport { b as c, type D } from "./b.js";\nexport * from "./e.js";\n// export function hidden() {}\nconst s = "export function inString() {}";\n');
      writeFileSync(join(dir, "e.ts"), "export class Deep {}\nexport type Kind = 'a';\n");
      expect([...exportsOf(join(dir, "a.ts"))].sort()).toEqual(["D", "Deep", "KIT", "Kind", "Shape", "c", "made"]);
      const types = 'export interface SceneContext {\n  /** The scene. `ctx.scene` */\n  scene: Scene;\n  addPortal(to: Destination | { coordinate: string }, opts?: Options): Gate;\n  readonly rig: Group;\n  "items-only"?: string[];\n  play: { say(x: string): void; held: number };\n}\n';
      expect([...membersOf(types, "SceneContext")].sort()).toEqual(["addPortal", "items-only", "play", "rig", "scene"]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
