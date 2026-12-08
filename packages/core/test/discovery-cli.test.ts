// `nswp sign-world` announces a world found only through doors (protocol/01-worlds.md, "Found only through doors"), and
// says back what it is and isn't. Run as a maker runs it, in a folder of its own, with a key made for the test.
// Nothing is published.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { discoveryOf, parseWorldEvent } from "../src/index.js";

const root = join(import.meta.dirname, "../../..");
const CLI = join(root, "packages", "cli", "dist", "nswp.mjs");
let dir = "";
const nswp = (...args: string[]) => spawnSync(process.execPath, [CLI, ...args], { cwd: dir, encoding: "utf8" });
const said = (r: { stdout: string; stderr: string }) => `${r.stdout}${r.stderr}`;
const world = { d: "chapter-2", title: "Chapter Two", url: "https://two.example/", previews: [{ url: "https://two.example/pano.webp", type: "pano", sha256: "a".repeat(64) }] };

beforeAll(() => {
  if (!existsSync(CLI)) execFileSync("npm", ["run", "build", "-w", "@nswp/cli"], { cwd: root, stdio: "ignore" });
  dir = mkdtempSync(join(tmpdir(), "discovery-cli-"));
  expect(nswp("keygen", "k.key").status).toBe(0);
}, 120000);
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("nswp sign-world, for a world found only through doors", () => {
  it("writes the tag, and says it is the maker's wish and not secrecy", () => {
    writeFileSync(join(dir, "doors.json"), JSON.stringify({ ...world, discovery: "doors" }));
    const r = nswp("sign-world", "doors.json", "--key-file", "k.key", "--out", "doors.event.json");
    expect(r.status, said(r)).toBe(0);
    expect(r.stdout).toMatch(/chapter-2 is found only through doors/);
    expect(r.stdout).toMatch(/not secrecy/);
    const event = JSON.parse(readFileSync(join(dir, "doors.event.json"), "utf8"));
    expect(event.tags).toContainEqual(["discovery", "doors"]);
    const read = parseWorldEvent(event, { requireSigned: true });
    expect(read.ok && discoveryOf(read.value)).toBe("doors");
  });

  it("says nothing of it for a world found everywhere", () => {
    writeFileSync(join(dir, "open.json"), JSON.stringify(world));
    const r = nswp("sign-world", "open.json", "--key-file", "k.key", "--out", "open.event.json");
    expect(r.status, said(r)).toBe(0);
    expect(said(r)).not.toMatch(/found only through doors/);
    const event = JSON.parse(readFileSync(join(dir, "open.event.json"), "utf8"));
    expect(event.tags.some((t: string[]) => t[0] === "discovery")).toBe(false);
  });
});
