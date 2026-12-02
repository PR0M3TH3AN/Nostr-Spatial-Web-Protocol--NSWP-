// docs/making-an-item.md is a guide for strangers (docs/backlog/guides-for-items-and-games.md): held to the kit here,
// so it can't go stale without the gate saying so. Its worked example is the kit's own dart blaster, its limits are
// the core's, and it never hands anyone a key or a publishing step without saying what it does.
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { buildItem, ITEM_LIMITS, MODEL_BUDGET, parseItem, ROUNDS_LIMITS, SEND_FLIGHT_LIMITS, type ItemInput } from "../src/index.js";
import { ITEM_ASKS, ITEM_EVENTS, SCRIPT_LIMITS } from "../src/play.js";

const root = join(import.meta.dirname, "../../..");
const guide = join(root, "docs", "making-an-item.md");
const text = readFileSync(guide, "utf8");
const items = JSON.parse(readFileSync(join(root, "sites", "items", "items.json"), "utf8")) as (ItemInput & Record<string, unknown>)[];
const blaster = items.find((i) => i.d === "dart-blaster")!;
const models = join(root, "sites", "items", "models");
const block = (lang: string) => [...text.matchAll(new RegExp("```" + lang + "\\n([\\s\\S]*?)```", "g"))].map((m) => m[1]!);
const hashOf = (file: string) => createHash("sha256").update(readFileSync(file)).digest("hex");

describe("docs/making-an-item.md", () => {
  it("points only at files that exist", () => {
    const links = [...text.matchAll(/\]\(([^)#\s]+)(?:#[^)]*)?\)/g)].map((m) => m[1]!).filter((l) => !/^[a-z]+:/.test(l));
    expect(links.length).toBeGreaterThan(3);
    for (const link of links) expect(existsSync(resolve(dirname(guide), link)), link).toBe(true);
  });

  it("has no key in it, gives one command a block, and says publishing is public and for good", () => {
    expect(text).not.toMatch(/\b[0-9a-f]{64}\b/);
    expect(text).not.toMatch(/nsec1[0-9a-z]+/);
    for (const b of block("bash")) expect(b.trim().split("\n"), b).toHaveLength(1);
    expect(text).toMatch(/publishes to public relays,\s+for good/);
  });

  it("its worked example is the dart blaster's own words, and its script is the blaster's script", () => {
    const words = JSON.parse(block("json")[0]!) as Record<string, unknown>;
    for (const [key, value] of Object.entries(words)) expect(blaster[key], key).toEqual(value);
    const script = blaster.script as { sha256: string };
    const file = join(models, `${script.sha256}.js`);
    const code = readFileSync(file, "utf8").split("\n").filter((l) => !l.startsWith("//")).join("\n").trim();
    expect(block("js")[0]!.trim()).toBe(code);
    // And what the words say of the dart is what the blaster sends.
    const dart = (blaster.sends as Record<string, unknown>[])[0]!;
    expect([dart.name, dart.speed, dart.stick, dart.trail]).toEqual(["dart", 40, 3, 0.22]);
  });

  it("every file of the example is there, with the hash it is named by; the core builds it and reads it back", () => {
    const files = [blaster.model, blaster.script, ...Object.values(blaster.sounds ?? {}), ...((blaster.sends as { model: unknown }[]) ?? []).map((s) => s.model)] as { url: string; sha256: string }[];
    for (const f of files) {
      const on = join(models, f.url.slice(f.url.lastIndexOf("/") + 1));
      expect(existsSync(on), f.url).toBe(true);
      expect(hashOf(on), f.url).toBe(f.sha256);
    }
    const made = buildItem({ ...blaster, now: 1 });
    expect(made).not.toBeNull();
    const read = parseItem({ ...made!, pubkey: "0".repeat(64), id: "0".repeat(64), sig: "0".repeat(128) });
    expect(read?.d).toBe("dart-blaster");
  });

  it("its limits are the core's", () => {
    const most: Record<string, number> = {
      title: ITEM_LIMITS.title,
      summary: ITEM_LIMITS.summary,
      size: ITEM_LIMITS.metres,
      colliders: ITEM_LIMITS.colliders,
      sounds: ITEM_LIMITS.sounds,
      sends: ITEM_LIMITS.sends,
      speed: SEND_FLIGHT_LIMITS.speed,
      trail: ITEM_LIMITS.trail,
      rounds: ROUNDS_LIMITS.count,
      clips: ITEM_LIMITS.clips,
      tints: ITEM_LIMITS.tints,
      grips: ITEM_LIMITS.grips,
    };
    const rows = [...text.matchAll(/^\| `([a-z]+)` \| .+ \| ([\d.]+) \|$/gm)].map((m) => [m[1]!, Number(m[2])] as const);
    expect(rows.map(([w]) => w).sort()).toEqual(Object.keys(most).sort());
    for (const [word, n] of rows) expect(n, word).toBe(most[word]);
    expect(text).toContain(`${MODEL_BUDGET.bytes.toLocaleString("en")} bytes`);
    expect(text).toContain(`${MODEL_BUDGET.triangles.toLocaleString("en")} triangles, ${MODEL_BUDGET.meshes} meshes, ${MODEL_BUDGET.materials}`);
    expect(text).toContain(`${MODEL_BUDGET.texture} px`);
    // The script's asks and what it is told are the core's, every one named.
    for (const ask of Object.keys(ITEM_ASKS)) expect(text).toContain(`\`${ask}\``);
    for (const event of ITEM_EVENTS) expect(text).toContain(`\`${event}\``);
    expect(text).toContain(`${SCRIPT_LIMITS.bytes.toLocaleString("en")} bytes`);
    expect(text).toContain(`${SCRIPT_LIMITS.silentMs / 1000} s`);
  });
});
