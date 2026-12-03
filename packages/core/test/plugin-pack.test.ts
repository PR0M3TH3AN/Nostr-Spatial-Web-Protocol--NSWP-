// The kit's plugin as a Tessera release carries it (scripts/plugin-pack.mjs; docs/plans/kit-plugin-cut.md, PR 2): the
// same files always make the same bytes, whatever their times on disk; tar reads it back whole, plugin.json at its
// root; the gate's own list stays out; and a long path still fits.
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { afterAll, describe, expect, it } from "vitest";
// @ts-expect-error: a script of the repository's, in plain JavaScript.
import { packPlugin, pluginEntries } from "../../../scripts/plugin-pack.mjs";

const work = mkdtempSync(join(tmpdir(), "plugin-pack-"));
afterAll(() => rmSync(work, { recursive: true, force: true }));
const plugin = (name: string, files: Record<string, string>) => {
  const dir = join(work, name);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(dir, path, ".."), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  return dir;
};
const LONG = `skills/${"a-rather-long-skill-name-".repeat(4)}x/${"and-a-long-file-name-".repeat(3)}SKILL.md`;
const files = { "plugin.json": '{ "name": "bitportal-kit", "version": "0.116.0" }\n', "README.md": "# A plugin\n", "skills/start/SKILL.md": "---\nname: start\n---\nStart.\n", "skills/b/SKILL.md": "B.\n", "names-not-kit.json": '{ "names": [] }\n', [LONG]: "Long.\n" };

describe("the plugin's archive", () => {
  it("is the same bytes from the same files, whatever their times on disk", () => {
    const a = plugin("a", files);
    const first = packPlugin(a);
    for (const f of Object.keys(files)) utimesSync(join(a, f), new Date(2001, 1, 1), new Date(2001, 1, 1));
    const again = packPlugin(a);
    expect(again.bytes.equals(first.bytes)).toBe(true);
    expect(again.sha256).toBe(first.sha256);
    expect(first.version).toBe("0.116.0");
    // Made elsewhere from the same files (another folder): the same.
    expect(packPlugin(plugin("b", files)).sha256).toBe(first.sha256);
    // Its gzip names no file, no time and no system.
    expect([...first.bytes.subarray(3, 10)]).toEqual([0, 0, 0, 0, 0, 2, 255]);
    // A changed word is a changed archive.
    writeFileSync(join(a, "skills/b/SKILL.md"), "B!\n");
    expect(packPlugin(a).sha256).not.toBe(first.sha256);
  });

  it("is read back whole by tar, plugin.json at its root, in sorted order, with no owner or time; the gate's list left out", () => {
    const dir = plugin("c", files);
    const packed = packPlugin(dir);
    const file = join(work, "c.tar.gz");
    writeFileSync(file, packed.bytes);
    const listed = spawnSync("tar", ["-tzvf", file], { encoding: "utf8" });
    expect(listed.status).toBe(0);
    const names = spawnSync("tar", ["-tzf", file], { encoding: "utf8" }).stdout.trim().split("\n");
    expect(names[0]).toBe("README.md");
    expect(names).toContain("plugin.json");
    expect(names).toContain(LONG);
    expect(names).not.toContain("names-not-kit.json");
    expect(names).toEqual([...names].sort());
    for (const line of listed.stdout.trim().split("\n")) expect(line, line).toMatch(/^(-rw-r--r--|drwxr-xr-x) 0\/0 /);
    const out = join(work, "c-out");
    mkdirSync(out);
    expect(spawnSync("tar", ["-xzf", file, "-C", out]).status).toBe(0);
    for (const f of Object.keys(files).filter((f) => f !== "names-not-kit.json")) expect(readFileSync(join(out, f), "utf8")).toBe(files[f as keyof typeof files]);
    // Whole records of tar's usual size.
    expect(gunzipSync(packed.bytes).length % 10240).toBe(0);
    expect(pluginEntries(dir).filter((e: { folder: boolean }) => !e.folder).map((e: { path: string }) => e.path)).toEqual(packed.files);
  });

  it("refuses a folder that isn't a plugin, and a version that isn't a number", () => {
    expect(() => packPlugin(plugin("d", { "README.md": "x\n" }))).toThrow(/no plugin.json/);
    expect(() => packPlugin(plugin("e", { "plugin.json": '{ "version": "next" }\n' }))).toThrow(/"version" must be a number/);
  });
});
