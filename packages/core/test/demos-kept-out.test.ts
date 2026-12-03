// demos/: worlds made to try something (the block-list test world, docs/backlog/worlds-by-block-list.md) are never
// one of ours. Our sites.json names none of them: not as a world, not elsewhere, not by address.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(import.meta.dirname, "../../..");

describe("the demos", () => {
  it("are never in our sites.json", () => {
    const sites = readFileSync(join(root, "sites", "sites.json"), "utf8");
    const demos = readdirSync(join(root, "demos"), { withFileTypes: true }).filter((e) => e.isDirectory());
    expect(demos.map((e) => e.name)).toContain("block-test-world");
    for (const demo of demos) {
      const world = JSON.parse(readFileSync(join(root, "demos", demo.name, "world.json"), "utf8")).world;
      expect(sites.includes(`"${world.d}"`), `${demo.name}: its d`).toBe(false);
      expect(sites.includes(demo.name), `${demo.name}: its folder`).toBe(false);
      if (!world.url.startsWith("https://example.com")) expect(sites.includes(new URL(world.url).host), `${demo.name}: its address`).toBe(false);
    }
  });
});
