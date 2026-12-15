import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { filesKept, headersKept } from "../../../scripts/prebuilt.mjs";

/**
 * Vercel is sent only what we built (the owner, 2026-12-15): every deploy is `vercel deploy --prebuilt`, from Build
 * Output made on this machine, and that output keeps every content rule the site's vercel.json names.
 */
const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");

/** The Build Output's routes for the Grove's rules, as `vercel build` (64.5.0) wrote them on 2026-12-15, trimmed. */
const CSP = "default-src 'self'; script-src 'self'";
const RULES = {
  redirects: [{ source: "/(.*)", has: [{ type: "host", value: "nswp-world-b.vercel.app" }], destination: "https://grove.bitblocks.network/$1", permanent: false }],
  headers: [
    { source: "/((?!item-box\\.html$).*)", headers: [{ key: "Content-Security-Policy", value: CSP }, { key: "Referrer-Policy", value: "no-referrer" }] },
    { source: "/.well-known/nswp.json", headers: [{ key: "Access-Control-Allow-Origin", value: "*" }] },
  ],
};
const OUTPUT = {
  version: 3,
  routes: [
    { src: "^(?:/(.*))$", headers: { Location: "https://grove.bitblocks.network/$1" }, status: 307, has: [{ type: "host", value: "nswp-world-b.vercel.app" }] },
    { src: "^(?:/((?!item-box\\.html$).*))$", headers: { "Content-Security-Policy": CSP, "Referrer-Policy": "no-referrer" }, continue: true },
    { src: "^/\\.well-known/nswp\\.json$", headers: { "Access-Control-Allow-Origin": "*" }, continue: true },
    { handle: "error" },
  ],
};

describe("prebuilt deploys keep a site's content rules", () => {
  it("passes output that keeps every header and redirect", () => {
    expect(headersKept(RULES, OUTPUT)).toEqual([]);
  });
  it("names a header set the output lost, or changed by one value", () => {
    const lost = { ...OUTPUT, routes: OUTPUT.routes.filter((r) => !r.headers?.["Access-Control-Allow-Origin"]) };
    expect(headersKept(RULES, lost)).toEqual(["headers for /.well-known/nswp.json"]);
    const changed = { ...OUTPUT, routes: OUTPUT.routes.map((r) => (r.headers?.["Content-Security-Policy"] ? { ...r, headers: { ...r.headers, "Content-Security-Policy": "default-src *" } } : r)) };
    expect(headersKept(RULES, changed)).toEqual(["headers for /((?!item-box\\.html$).*)"]);
  });
  it("names a redirect the output lost", () => {
    expect(headersKept(RULES, { ...OUTPUT, routes: OUTPUT.routes.slice(1) })).toEqual(["redirect from /(.*)"]);
  });
  it("names anything in vercel.json it doesn't know, and knows BitPortal's routing", () => {
    expect(headersKept({ cleanUrls: true, trailingSlash: true, rewrites: [] }, { routes: [] })).toEqual([]);
    expect(headersKept({ functions: {} }, OUTPUT)[0]).toMatch(/^"functions" in vercel.json/);
  });
  it("names each file of the site's folder its Build Output doesn't carry; vercel.json and .vercel are no files of the site's", () => {
    const work = mkdtempSync(join(tmpdir(), "nswp-files-kept-"));
    try {
      const put = (path: string) => {
        mkdirSync(dirname(join(work, path)), { recursive: true });
        writeFileSync(join(work, path), "x");
      };
      for (const f of ["index.html", "favicon.svg", "items/a.glb", ".well-known/nswp.json", "vercel.json", ".vercel/project.json"]) put(`dist/${f}`);
      for (const f of ["index.html", "favicon.svg", "items/a.glb", ".well-known/nswp.json"]) put(`static/${f}`);
      const dist = join(work, "dist");
      const out = join(work, "static");
      expect(filesKept(dist, out)).toEqual([]);
      rmSync(join(out, "favicon.svg"));
      rmSync(join(out, "items", "a.glb"));
      expect(filesKept(dist, out).sort()).toEqual(["favicon.svg", join("items", "a.glb")]);
      expect(filesKept(dist, join(work, "none")).sort()).toEqual([".well-known/nswp.json", "favicon.svg", "index.html", join("items", "a.glb")].sort());
    } finally {
      rmSync(work, { recursive: true, force: true });
    }
  });
  it("no script here deploys to Vercel without --prebuilt", () => {
    const scripts = join(root, "scripts");
    const unbuilt = readdirSync(scripts)
      .filter((f) => /\.(mjs|js|ts|sh)$/.test(f))
      .filter((f) => {
        const text = readFileSync(join(scripts, f), "utf8");
        return /\["deploy"(?![^\]]*--prebuilt)/.test(text) || /vercel deploy(?! --prebuilt)(?!\b[^\n]*--prebuilt)/.test(text.replace(/^\s*\/\/.*$/gm, ""));
      });
    expect(unbuilt).toEqual([]);
  });
});
