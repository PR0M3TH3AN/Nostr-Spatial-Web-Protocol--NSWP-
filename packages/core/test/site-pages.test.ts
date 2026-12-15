import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, cpSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
// @ts-expect-error a plain script, with no types of its own
import { copySitePages, pinnedHashes } from "../../../scripts/site-pages.mjs";

/**
 * A site's own static pages (sites/<name>/pages/; scripts/site-pages.mjs), served as they are. The first is the
 * Workshop's gpu-check, copied from BitBrowser so a headset can run it on an https page without adb. These hold
 * that its files are the ones its README pins, and that a build carries them at /gpu-check/ and nothing else. The
 * second is the Workshop's meter check (the owner's Quest check 86), ours, so pinned by nothing.
 */
const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const pages = join(root, "sites", "workshop", "pages");
const files = ["index.html", "check.js", "stats.mjs"];
const meterFiles = ["index.html", "check.js"];
const sha = (path: string) => createHash("sha256").update(readFileSync(path)).digest("hex");
const scratch = mkdtempSync(join(tmpdir(), "nswp-site-pages-"));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

describe("the Workshop's gpu-check page", () => {
  it("is the three files its README pins, by sha256", () => {
    const pins = pinnedHashes(join(pages, "gpu-check"));
    expect(Object.keys(pins).sort()).toEqual([...files].sort());
    for (const f of files) expect(sha(join(pages, "gpu-check", f)), f).toBe(pins[f]);
  });

  it("is copied into a build at gpu-check/, unchanged, without its README", () => {
    const out = join(scratch, "dist");
    expect(copySitePages(pages, out).sort()).toEqual([...files.map((f) => `gpu-check/${f}`), ...meterFiles.map((f) => `meter-check/${f}`)].sort());
    for (const f of files) expect(sha(join(out, "gpu-check", f)), f).toBe(sha(join(pages, "gpu-check", f)));
    expect(existsSync(join(out, "gpu-check", "README.md"))).toBe(false);
  });

  it("reaches nothing and runs only its own scripts", () => {
    const html = readFileSync(join(pages, "gpu-check", "index.html"), "utf8");
    expect(html).toContain("connect-src 'none'");
    expect(html).toContain("script-src 'self'");
    expect(html).not.toMatch(/<script(?![^>]*\bsrc=)[^>]*>/);
    expect(html).not.toMatch(/\b(src|href)=["']?(https?:)?\/\//);
  });

  it("the meter check runs only its own scripts and reaches https addresses only", () => {
    const html = readFileSync(join(pages, "meter-check", "index.html"), "utf8");
    expect(html).toContain("connect-src https:;");
    expect(html).toContain("script-src 'self'");
    expect(html).not.toMatch(/<script(?![^>]*\bsrc=)[^>]*>/);
    expect(html).not.toMatch(/\b(src|href)=["']?(https?:)?\/\//);
    expect(Object.keys(pinnedHashes(join(pages, "meter-check")))).toEqual([]);
    expect(existsSync(join(scratch, "dist", "meter-check", "README.md"))).toBe(false);
  });

  it("a file that isn't the one pinned is refused", () => {
    const copy = join(scratch, "tampered");
    cpSync(pages, copy, { recursive: true });
    writeFileSync(join(copy, "gpu-check", "check.js"), "// changed\n");
    expect(() => copySitePages(copy, join(scratch, "out2"))).toThrow(/not the file its README pins/);
  });

  it("a site with no pages folder copies nothing", () => {
    expect(copySitePages(join(scratch, "none"), join(scratch, "out3"))).toEqual([]);
  });

  // The Workshop's real build, when one is here (npm run build:sites, or sites/workshop/dist from a release).
  const built = join(root, "sites", "workshop", "dist");
  it.runIf(existsSync(join(built, "index.html")))("the Workshop's built dist has them", () => {
    for (const f of files) expect(sha(join(built, "gpu-check", f)), f).toBe(sha(join(pages, "gpu-check", f)));
  });
});
