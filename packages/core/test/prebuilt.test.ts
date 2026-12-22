import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEPLOY_WAITS, deployedAs, deployPrebuilt, filesKept, headersKept } from "../../../scripts/prebuilt.mjs";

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

describe("a deploy whose command never comes back (2026-12-22, Arcade)", () => {
  /** A stand-in for the `vercel` command, first on the PATH: what `deploy` does, and what the list then says. Nothing real is asked. */
  let work = "";
  const path = process.env.PATH;
  const stand = (o: { deploy: "hangs" | "answers" | "fails"; lists?: object[] }) => {
    writeFileSync(join(work, "plan.json"), JSON.stringify(o));
    writeFileSync(
      join(work, "bin", "vercel"),
      `#!${process.execPath}
const { appendFileSync, readFileSync, writeFileSync } = require("node:fs");
const { spawn } = require("node:child_process");
const at = ${JSON.stringify(work)};
const plan = JSON.parse(readFileSync(at + "/plan.json", "utf8"));
const args = process.argv.slice(2);
appendFileSync(at + "/asked", JSON.stringify(args) + "\\n");
if (args[0] === "deploy") {
  writeFileSync(at + "/mark", args[args.indexOf("--meta") + 1].split("=")[1]);
  if (plan.deploy === "answers") console.log("https://mine-abc.vercel.app");
  else if (plan.deploy === "fails") { console.error("Error: not allowed"); process.exit(3); }
  else {
    console.error("Uploading");
    // Deaf to a polite stop, and with a child that holds its pipes, as a stuck command may be.
    process.on("SIGTERM", () => {});
    writeFileSync(at + "/child", String(spawn("sleep", ["20"], { stdio: "inherit" }).pid));
    setInterval(() => {}, 1000);
  }
} else {
  const n = readFileSync(at + "/asked", "utf8").trim().split("\\n").filter((l) => l.startsWith('["api"')).length;
  const one = plan.lists[Math.min(n, plan.lists.length) - 1];
  const mark = one.theirs ? "another" : readFileSync(at + "/mark", "utf8");
  console.log(JSON.stringify({ deployments: one.none ? [] : [{ url: "mine-abc.vercel.app", readyState: "READY", readySubstate: "PROMOTED", ...one, meta: { nswpDeploy: mark } }] }));
}
`,
      { mode: 0o755 },
    );
  };
  const asked = () => readFileSync(join(work, "asked"), "utf8").trim().split("\n").map((l) => JSON.parse(l) as string[]);
  const waits = { command: 1500, asks: 3, ask: 10_000, between: 50 };
  beforeEach(() => {
    work = mkdtempSync(join(tmpdir(), "nswp-deploy-"));
    mkdirSync(join(work, "bin"));
    mkdirSync(join(work, "stage", ".vercel"), { recursive: true });
    writeFileSync(join(work, "stage", ".vercel", "project.json"), JSON.stringify({ orgId: "team_x", projectId: "prj_x" }));
    process.env.PATH = `${join(work, "bin")}:${path}`;
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    process.env.PATH = path;
    vi.restoreAllMocks();
    if (existsSync(join(work, "child"))) {
      try {
        process.kill(Number(readFileSync(join(work, "child"), "utf8")));
      } catch {
        /* gone already */
      }
    }
    rmSync(work, { recursive: true, force: true });
  });
  const deploy = (o = {}) => deployPrebuilt(join(work, "stage"), { waits, ...o });

  it("takes the command's own answer when it comes, and asks Vercel nothing more", () => {
    stand({ deploy: "answers" });
    expect(deploy()).toBe("https://mine-abc.vercel.app");
    expect(asked().map((a) => a[0])).toEqual(["deploy"]);
    expect(asked()[0]).toEqual(expect.arrayContaining(["--prebuilt", "--prod", "--yes", "--meta"]));
  });
  it("fails at once, as before, where the command itself fails", () => {
    stand({ deploy: "fails" });
    expect(() => deploy()).toThrow(/not allowed/);
    expect(asked()).toHaveLength(1);
  });
  it("goes on when the command hangs and Vercel says this deployment is live, once it is promoted", () => {
    stand({ deploy: "hangs", lists: [{ readySubstate: "STAGED" }, {}] });
    expect(deploy()).toBe("https://mine-abc.vercel.app");
    expect(asked().map((a) => a[0])).toEqual(["deploy", "api", "api"]);
    expect(asked()[1]![1]).toBe("/v6/deployments?projectId=prj_x&teamId=team_x&target=production&limit=1");
    expect(console.warn).toHaveBeenCalledOnce();
  }, 30_000);
  it("fails when the newest deployment is another's, however new and live, or there is none", () => {
    stand({ deploy: "hangs", lists: [{ none: true }, { theirs: true }] });
    expect(() => deploy()).toThrow(/hadn't come back after 2 s, and it isn't live: the project's newest deployment on Vercel isn't this one\.\nUploading/);
    expect(asked()).toHaveLength(1 + waits.asks);
  }, 30_000);
  it("asks no more once Vercel says it failed", () => {
    stand({ deploy: "hangs", lists: [{ readyState: "ERROR" }] });
    expect(() => deploy()).toThrow(/Vercel says it is ERROR/);
    expect(asked()).toHaveLength(2);
  }, 30_000);
  it("reads the list: production needs PROMOTED, a preview only READY, and an odd answer is never a yes", () => {
    const one = { url: "x.vercel.app", readyState: "READY", meta: { nswpDeploy: "m" } };
    expect(deployedAs({ deployments: [one] }, "m")).toEqual({ why: "Vercel says it is READY but not PROMOTED" });
    expect(deployedAs({ deployments: [one] }, "m", { prod: false })).toEqual({ url: "https://x.vercel.app" });
    expect(deployedAs({ deployments: [{ ...one, readyState: "BUILDING" }] }, "m").why).toMatch(/still BUILDING/);
    for (const odd of [null, {}, { deployments: null }, { error: { code: "forbidden" } }]) expect(deployedAs(odd, "m").url).toBeUndefined();
  });
  it("waits 100 s for the command before it asks", () => {
    expect(DEPLOY_WAITS.command).toBe(100_000);
  });
});
