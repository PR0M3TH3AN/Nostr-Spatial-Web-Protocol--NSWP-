import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { headersOf, read, rulesFor, stage } from "../../../scripts/cloudflare-site.mjs";
import sound from "../../../scripts/cloudflare-sound.js";
import { sendSite } from "../../../scripts/send-site.mjs";

const vercel = {
  headers: [
    { source: "/(.*)", headers: [{ key: "Content-Security-Policy", value: "default-src 'self'" }, { key: "Permissions-Policy", value: "microphone=(self)" }, { key: "Cache-Control", value: "no-cache" }] },
    { source: "/items/(.*)\\.ogg", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
  ],
  redirects: [{ source: "/(.*)", has: [{ type: "host", value: "old.example" }], destination: "https://new.example/$1", permanent: false }],
};
const site = (rules: object = vercel) => {
  const dist = mkdtempSync(join(tmpdir(), "cf-test-"));
  mkdirSync(join(dist, "items"));
  for (const [f, text] of Object.entries({ "index.html": "<p>", "app.js": "1", "items/a.ogg": "0123456789", "vercel.json": JSON.stringify(rules) })) writeFileSync(join(dist, f), text);
  return dist;
};

describe("a site of ours on Cloudflare", () => {
  it("gives every file the headers it had", () => {
    const wanted = Object.fromEntries(["/", "/app.js", "/items/a.ogg", "/items/b.ogg"].map((p) => [p, headersOf(vercel, p)]));
    const rules = rulesFor(wanted);
    for (const [p, h] of Object.entries(wanted)) expect(read(rules, p)).toEqual(h);
    expect(read(rules, "/items/a.ogg")["Cache-Control"]).toContain("immutable");
  });
  it("takes a header away where a file never had it", () => {
    const wanted = { "/a.html": { A: "1", B: "2" }, "/b.html": { A: "1", B: "2" }, "/box.html": { A: "1" } };
    expect(read(rulesFor(wanted), "/box.html")).toEqual({ A: "1" });
  });
  it("names old addresses that need a home, and leaves vercel.json out", () => {
    const out = mkdtempSync(join(tmpdir(), "cf-out-"));
    expect(stage(site(), out, "x", "x.example").hosts).toEqual(["old.example"]);
    expect(() => readFileSync(join(out, "site/vercel.json"))).toThrow();
    expect(readFileSync(join(out, "wrangler.jsonc"), "utf8")).toContain('"run_worker_first"');
  });
  it("stops at a rule it doesn't know", () => {
    expect(() => stage(site({ ...vercel, rewrites: [] }), mkdtempSync(join(tmpdir(), "cf-out-")), "x", "x.example")).toThrow(/rewrites/);
  });
  it("answers with the piece of a sound that was asked for", async () => {
    const env = { ASSETS: { fetch: async () => new Response("0123456789", { headers: { ETag: '"e"' } }) } };
    const ask = (Range?: string, more = {}) => sound.fetch(new Request("https://x.example/a.ogg", { headers: { ...(Range ? { Range } : {}), ...more } }), env);
    for (const [range, status, text] of [["bytes=2-4", 206, "234"], ["bytes=-3", 206, "789"], ["bytes=8-", 206, "89"], ["bytes=5-99", 206, "56789"], ["bytes=99-", 416, ""]] as const) {
      const got = await ask(range);
      expect([got.status, await got.text()]).toEqual([status, text]);
    }
    expect((await ask()).status).toBe(200);
    expect((await ask("bytes=2-4", { "If-Range": '"other"' })).status).toBe(200);
  });
  it("is sent to Cloudflare only when it lives there", () => {
    const calls: string[] = [], run = ((c: string, a: string[]) => { calls.push([c, ...a].join(" ")); return ""; }) as never;
    const old = { prebuild: () => mkdtempSync(join(tmpdir(), "cf-old-")), deployPrebuilt: () => { calls.push("vercel"); return "u"; } } as never;
    sendSite(site(), { cloudflare: "x", url: "https://x.example/", projectId: "p" }, "o", { run, vercel: old });
    sendSite(site(), { url: "https://y.example/", projectId: "p" }, "o", { run, vercel: old });
    expect(calls).toEqual([expect.stringMatching(/^npx --yes wrangler@[\d.]+ deploy$/), "vercel"]);
  });
});
