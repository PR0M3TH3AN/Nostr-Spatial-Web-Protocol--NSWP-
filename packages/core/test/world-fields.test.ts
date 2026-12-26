import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildWorldEvent, worldFieldIssue, type WorldInput } from "../src/index.js";

const base = { d: "a-world", title: "A world", url: "https://a.example/" };

describe("a world's description, by its names", () => {
  it("says which name was meant, where one is written slightly wrong", () => {
    for (const [wrong, meant] of [
      ["acces", "access"], ["Access", "access"], ["by_invitation", "byInvitation"], ["by-invitation", "byInvitation"], ["discovry", "discovery"],
      ["preveiws", "previews"], ["mode", "modes"], ["itemsOnly", "items_only"], ["content-warning", "contentWarning"], ["D", "d"],
    ] as const) {
      const { [meant as "d"]: _gone, ...rest } = base;
      expect(worldFieldIssue({ ...rest, [wrong]: "x" }), wrong).toContain(`"${meant}" is`);
    }
  });

  it("passes over what is the site's own, and a name beside the one it looks like", () => {
    expect(worldFieldIssue({ ...base, entryPoints: [], sky: {}, music: {}, acoustics: {}, items_offered: [], relays: [], airlock: "" })).toBeNull();
    expect(worldFieldIssue({ ...base, status: "open", stats: {} })).toBeNull();
    for (const odd of [null, undefined, 3, "x", []]) expect(worldFieldIssue(odd)).toBeNull();
  });

  it("lets every world of ours through", () => {
    const sites = new URL("../../../sites/", import.meta.url);
    let read = 0;
    for (const e of readdirSync(sites, { withFileTypes: true })) {
      if (!e.isDirectory()) continue;
      let world: unknown;
      try {
        world = JSON.parse(readFileSync(new URL(`${e.name}/world.json`, sites), "utf8"));
      } catch {
        continue;
      }
      read++;
      expect(worldFieldIssue(world), e.name).toBeNull();
    }
    expect(read).toBeGreaterThan(8);
  });

  it("is about names an announcement really leaves out", () => {
    const tags = buildWorldEvent({ ...base, by_invitation: true, acces: `30078:${"a".repeat(64)}:day` } as WorldInput).tags.map((t) => t[0]);
    expect(tags).not.toContain("by-invitation");
    expect(tags).not.toContain("a");
  });
});
