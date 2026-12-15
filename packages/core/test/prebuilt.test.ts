import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { headersKept } from "../../../scripts/prebuilt.mjs";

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
