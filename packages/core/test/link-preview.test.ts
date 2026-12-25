import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error a build script, with no types of its own
import { LINK_PICTURE, linkPictureOf, withLinkTags } from "../../../scripts/link-preview.mjs";

const root = join(import.meta.dirname, "..", "..", "..");
const sites = JSON.parse(readFileSync(join(root, "sites", "sites.json"), "utf8"));
const PAGE = "<!doctype html>\n<html><head>\n<title>x</title>\n</head>\n<body></body></html>\n";
const world = { title: 'The "Grove"', summary: "Trees & talk <here>.", url: "https://grove.example/" };
const picture = { sha256: "a".repeat(64) };

describe("what a link to a world shows", () => {
  it("each world here has a picture of its own, the right size, under its own hash", () => {
    const seen = new Set<string>();
    for (const name of [...Object.keys(sites.worlds), "foundry"]) {
      const p = linkPictureOf(root, name);
      expect(p, name).toMatchObject(LINK_PICTURE);
      const bytes = readFileSync(join(root, "sites", "previews", `${p.sha256}.jpg`));
      expect(createHash("sha256").update(bytes).digest("hex"), name).toBe(p.sha256);
      // Big enough to be shown wide, small enough that every chat app fetches it.
      expect(bytes.length, name).toBeGreaterThan(20_000);
      expect(bytes.length, name).toBeLessThan(300_000);
      seen.add(p.sha256);
    }
    expect(seen.size).toBe(Object.keys(sites.worlds).length + 1);
    expect(readdirSync(join(root, "sites", "previews")).filter((f) => f.endsWith(".jpg")).length).toBe(seen.size);
    expect(linkPictureOf(root, "a-world-with-none")).toBeNull();
  });

  it("says the world's own title, line, address and picture, and nothing breaks out of a tag", () => {
    const html = withLinkTags(PAGE, world, picture);
    expect(html).toContain('<meta property="og:title" content="The &quot;Grove&quot;">');
    expect(html).toContain('<meta property="og:description" content="Trees &amp; talk &lt;here>.">');
    expect(html).toContain('<meta property="og:url" content="https://grove.example/">');
    expect(html).toContain(`<meta property="og:image" content="https://grove.example/previews/${"a".repeat(64)}.jpg">`);
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image">');
    expect(html.indexOf("og:title")).toBeLessThan(html.indexOf("</head>"));
    // Once is enough, and a page that says its own is left alone.
    expect(withLinkTags(html, world, picture)).toBe(html);
  });

  it("gives no picture where there is a content warning, where it is for adults, or where none is taken", () => {
    for (const [w, p] of [[{ ...world, contentWarning: "" }, picture], [{ ...world, audience: "adult" }, picture], [world, null]]) {
      const html = withLinkTags(PAGE, w, p);
      expect(html).not.toContain("og:image");
      expect(html).toContain('<meta name="twitter:card" content="summary">');
      expect(html).toContain("og:title");
    }
  });

  it("a built world's page and picture agree", () => {
    for (const name of Object.keys(sites.worlds)) {
      const dist = join(root, "sites", name, "dist");
      if (!existsSync(join(dist, "index.html"))) continue;
      const at = readFileSync(join(dist, "index.html"), "utf8").match(/og:image" content="([^"]+)"/)?.[1];
      // Built before there were any: nothing to hold it to.
      if (at) expect(existsSync(join(dist, new URL(at).pathname)), `${name}: ${at}`).toBe(true);
    }
  });
});
