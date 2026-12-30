import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
// @ts-expect-error a plain script, with no types of its own
import { CARD, LINKS, jpegSize, linkCard } from "../../../scripts/link-card.mjs";

/** What a chat shows when somebody pastes a world's address (sites/links, scripts/link-card.mjs). */
const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const cards = JSON.parse(readFileSync(join(LINKS, "links.json"), "utf8")) as Record<string, { title: string; line: string; picture: string }>;
const sites = JSON.parse(readFileSync(join(root, "sites", "sites.json"), "utf8")) as { worlds: Record<string, { url: string }>; elsewhere: Record<string, { url: string }> };
const scratch = mkdtempSync(join(tmpdir(), "nswp-site-links-"));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

describe("what a chat shows for a world's address", () => {
  it("every world here has its words, short enough to be shown whole", () => {
    for (const name of Object.keys(sites.worlds)) expect(Object.keys(cards), name).toContain(name);
    for (const [name, c] of Object.entries(cards)) {
      expect(c.title.length, `${name}'s title`).toBeLessThanOrEqual(65);
      expect(c.line.length, `${name}'s line`).toBeLessThanOrEqual(160);
      expect(c.picture.length, `${name}'s picture, in words`).toBeGreaterThan(10);
    }
  });

  it("every one has its picture: 1200x630, light enough to load at once", () => {
    for (const name of Object.keys(cards)) {
      const bytes = readFileSync(join(LINKS, `${name}.jpg`));
      expect(jpegSize(bytes), name).toEqual({ width: CARD.width, height: CARD.height });
      expect(bytes.length, name).toBeLessThanOrEqual(CARD.bytes);
    }
  });

  it("the page names the picture by its whole address, and the build serves that file", () => {
    for (const name of Object.keys(cards)) {
      const url = (sites.worlds[name] ?? sites.elsewhere[name])!.url;
      const tags = linkCard(name, url, scratch) as string;
      const picture = /property="og:image" content="([^"]+)"/.exec(tags)?.[1] ?? "";
      expect(picture.startsWith(url), name).toBe(true);
      expect(existsSync(join(scratch, picture.slice(url.length))), name).toBe(true);
      expect(tags).toContain('name="twitter:card" content="summary_large_image"');
    }
    expect(readdirSync(scratch).length).toBe(Object.keys(cards).length);
  });

  it("a site links.json doesn't name gets no tags", () => {
    expect(linkCard("airlock", "https://example.com/", scratch)).toBe("");
  });
});
