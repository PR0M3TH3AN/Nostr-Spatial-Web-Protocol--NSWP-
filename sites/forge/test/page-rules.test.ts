// Worlds made by strangers are opened in the Forge's page. They are data: nothing in one may ever run. The page's own rules are what
// holds that if a mistake of ours ever let a world's words into the page, so they may not get wider unnoticed.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { ITEM_BOX_CSP } from "@nswp/core";
import { pageRules } from "../page-rules.mjs";

const config = JSON.parse(readFileSync(join(__dirname, "../../sites.json"), "utf8"));
const framers = [config.airlock, ...config.trustedClients].map((url: string) => new URL(url).origin);
const read = (csp: string) => {
  const lines = csp.split(";").map((line) => line.trim().split(/\s+/));
  // Of two lines for one thing a browser takes the first, so a second one would say something that doesn't hold.
  expect(new Set(lines.map(([name]) => name)).size).toBe(lines.length);
  return Object.fromEntries(lines.map(([name, ...from]) => [name, from]));
};

it.each(["page", "carried", "emptyRoom"] as const)("runs scripts and workers from its own address alone: %s", (which) => {
  const says = read(pageRules(framers)[which]);
  // WebAssembly may be made from our own files. 'unsafe-inline', 'unsafe-eval', blob:, data:, https: or another host never.
  expect(says["script-src"]).toEqual(["'self'", "'wasm-unsafe-eval'"]);
  expect(says["worker-src"]).toEqual([which === "emptyRoom" ? "'none'" : "'self'"]);
  // Either of these would be asked in script-src's place.
  expect(says).not.toHaveProperty("script-src-elem");
  expect(says).not.toHaveProperty("script-src-attr");
  // What has no line of its own, such as plug-ins and manifests. And no other address to read our file names from.
  expect(says["default-src"]).toEqual(["'self'"]);
  expect(says["base-uri"]).toEqual(["'none'"]);
  expect(says["form-action"]).toEqual(["'none'"]);
  expect(says["frame-ancestors"]).toEqual(["'self'", ...framers]);
});

it("runs a visitor's item only in the kit's locked page, which reaches nothing", () => {
  const says = read(ITEM_BOX_CSP);
  expect(says["default-src"]).toEqual(["'none'"]);
  expect(says).not.toHaveProperty("connect-src");
  expect(says["script-src"]).toEqual(["'unsafe-inline'", "blob:"]);
  expect(says["worker-src"]).toEqual(["blob:"]);
});

it("takes the page's rules from that one place", () => {
  const build = readFileSync(join(__dirname, "../build.mjs"), "utf8");
  expect(build).not.toMatch(/script-src|worker-src|default-src|unsafe-/);
  expect(build.match(/key: ?"Content-Security-Policy", ?value: ?[\w.()]+/g)).toEqual([
    'key: "Content-Security-Policy", value: rules.page', 'key:"Content-Security-Policy",value:itemBoxCsp(framers)',
  ]);
});

it("keeps the offline preview on local assets with the same script and worker policy", () => {
  const { page, preview, previewAssets } = pageRules(framers);
  const rules = read(preview);
  expect(rules["script-src"]).toEqual(read(page)["script-src"]);
  expect(rules["worker-src"]).toEqual(read(page)["worker-src"]);
  expect(rules["connect-src"]).toEqual(["'self'", "blob:"]);
  expect(rules["frame-ancestors"]).toEqual(["'none'"]);
  expect(rules["frame-src"]).toEqual(["'none'"]);
  expect(preview).toContain(previewAssets);
});
