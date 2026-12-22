// A builder's own world served by the kit's local server (scripts/served-sites.mjs, scripts/serve-local.mjs;
// docs/backlog/serve-your-own-world-locally.md): which sites are served and why one is refused, and the server itself
// on 127.0.0.1 over plain http, never --lan or --https, so that no certificate is made and nothing leaves this machine.
import { spawn, type ChildProcess } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { get } from "node:http";
import { createServer, type AddressInfo } from "node:net";
import { LOCAL_BUILD_PATH } from "../src/local.js";
// @ts-expect-error: a script of the repository's, in plain JavaScript.
import { realOrigin, servedSites, worldTitle } from "../../../scripts/served-sites.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const work = mkdtempSync(join(tmpdir(), "serve-local-test-"));
afterAll(() => rmSync(work, { recursive: true, force: true }));
/** A built world as the template lays one out: `dist/` with what is given in it, and `world.json` beside it. */
const world = (name: string, o: { settings?: unknown; page?: boolean; rules?: boolean } = {}) => {
  const dir = join(work, name);
  mkdirSync(join(dir, "dist"), { recursive: true });
  if (o.settings !== undefined) writeFileSync(join(dir, "world.json"), JSON.stringify(o.settings));
  if (o.page !== false) writeFileSync(join(dir, "dist", "index.html"), "<!doctype html><title>Mine</title><p>My world</p>\n");
  if (o.rules !== false) writeFileSync(join(dir, "dist", "vercel.json"), JSON.stringify({ headers: [{ source: "/(.*)", headers: [{ key: "Content-Security-Policy", value: "default-src 'self'" }, { key: "X-Trial", value: "its-own-rules" }] }] }));
  return join(dir, "dist");
};

describe("which sites the local server serves", () => {
  it("serves a builder's own world alone, by its title and its real address, from either shape of world.json", () => {
    const mine = world("mine", { settings: { world: { d: "mine", title: "My world", url: "https://mine.world/" } } });
    const site = world("site", { settings: { title: "A site", url: "https://a-site.world/path" } });
    const { sites, refused } = servedSites(["--lan", "--site", mine, `--site=${site}`], root);
    expect(refused).toEqual([]);
    expect(sites).toEqual([
      ["My world", mine, "yours", "https://mine.world"],
      ["A site", site, "yours", "https://a-site.world"],
    ]);
    // With --all, ours after theirs; with none, ours alone, as before.
    const all = servedSites(["--site", mine, "--all"], root).sites;
    expect(all[0]).toEqual(["My world", mine, "yours", "https://mine.world"]);
    expect(all.map((s: unknown[]) => s[0])).toContain("The Grove");
    const ours = servedSites([], root).sites;
    expect(ours[0]![0]).toBe("BitPortal");
    expect(ours.map((s: unknown[]) => s[0])).not.toContain("My world");
  });

  it("refuses a folder with no page, no content rules of its own, or nothing at all, and says why", () => {
    const noPage = world("no-page", { page: false });
    const noRules = world("no-rules", { rules: false });
    const { refused } = servedSites(["--site", noPage, "--site", noRules, "--site", join(work, "nowhere"), "--site"], root);
    expect(refused).toHaveLength(4);
    expect(refused[0]).toMatch(/no index.html in it/);
    expect(refused[1]).toMatch(/no vercel.json in it, so no content rules of its own/);
    expect(refused[2]).toMatch(/no such folder/);
    expect(refused[3]).toMatch(/--site needs a folder after it/);
  });

  it("reads a world's address and title, and follows none that is an example or not https", () => {
    const at = (settings: unknown) => {
      const file = join(work, `w-${Math.random().toString(36).slice(2)}.json`);
      writeFileSync(file, JSON.stringify(settings));
      return file;
    };
    expect(realOrigin(at({ world: { url: "https://example.com/" } }))).toBe("");
    expect(realOrigin(at({ url: "http://plain.world/" }))).toBe("");
    expect(realOrigin(join(work, "missing.json"))).toBe("");
    expect(worldTitle(at({ world: { title: "  Hers  " } }), "x")).toBe("Hers");
    expect(worldTitle(join(work, "missing.json"), "the folder")).toBe("the folder");
  });
});

describe("the local server, serving a builder's own world (this machine only, plain http)", () => {
  /** The server on a port the system gives it (PORT=0), once it says it is serving; one that ends first is a failure in its own words. */
  const serve = (site: string, env: Record<string, string> = {}) => {
    const child = spawn(process.execPath, [...(env.EARLY ? ["--import", env.EARLY] : []), join(root, "scripts", "serve-local.mjs"), "--site", site], { env: { ...process.env, PORT: "0", ...env }, stdio: ["ignore", "pipe", "pipe"] });
    const s = { child: child as ChildProcess, out: "", err: "", port: 0, serving: Promise.resolve(), ended: new Promise<number | null>((ok) => child.on("close", ok)) };
    child.stderr.on("data", (b) => (s.err += String(b)));
    s.serving = new Promise<void>((ok, no) => {
      child.stdout.on("data", (b) => {
        s.out += String(b);
        if (!s.out.includes("Serving to this machine only")) return;
        s.port = Number(/http:\/\/localhost:(\d+)\//.exec(s.out)?.[1]);
        ok();
      });
      void s.ended.then((code) => no(new Error(`the local server ended (${code}); it said:\n${s.out}${s.err}`)));
    });
    s.serving.catch(() => {});
    return s;
  };

  it("serves its page under its own build's rules, maps its real address here, and stops nothing it shouldn't", async () => {
    const s = serve(world("served", { settings: { world: { title: "My world", url: "https://mine.world/" } } }));
    try {
      await s.serving;
      const { port } = s;
      expect(s.out).toContain(`My world`);
      expect(port).toBeGreaterThan(0);
      // Only theirs: none of ours.
      expect(s.out).not.toContain("The Grove");
      const page = await fetch(`http://127.0.0.1:${port}/`);
      expect(page.status).toBe(200);
      expect(await page.text()).toContain("My world");
      // Its own build's rules, as its host would send them.
      expect(page.headers.get("x-trial")).toBe("its-own-rules");
      expect(page.headers.get("content-security-policy")).toContain("default-src 'self'");
      // Its real address leads here.
      const map = await (await fetch(`http://127.0.0.1:${port}/.well-known/nswp-local.json`)).json();
      expect(map).toEqual({ "https://mine.world": `http://127.0.0.1:${port}` });
      expect((await fetch(`http://127.0.0.1:${port}/not-here.js`)).status).toBe(404);
      // world.json beside the folder is not in it, and isn't served.
      expect((await fetch(`http://127.0.0.1:${port}/world.json`)).status).toBe(404);
    } finally {
      s.child.kill();
    }
  }, 30_000);

  it("says when the world's build changes, once a build, to a page listening at LOCAL_BUILD_PATH", async () => {
    const mine = world("rebuilt", { settings: { world: { title: "Rebuilt", url: "https://rebuilt.world/" } } });
    const s = serve(mine);
    let heard = "";
    let failed = "";
    let req: ReturnType<typeof get> | null = null;
    try {
      await s.serving;
      req = get(`http://127.0.0.1:${s.port}${LOCAL_BUILD_PATH}`, (res) => {
        expect(res.headers["content-type"]).toContain("text/event-stream");
        res.on("data", (b) => (heard += String(b)));
      });
      req.on("error", (err) => (failed = String(err)));
      for (let i = 0; i < 50 && !failed && !heard.includes("watching"); i++) await new Promise((ok) => setTimeout(ok, 100));
      expect(heard, `${failed}\n${s.out}${s.err}`).toContain(": watching this site's build");
      // Nothing changes: nothing is said.
      await new Promise((ok) => setTimeout(ok, 1200));
      expect(heard).not.toContain("event: built");
      // A build writes the page again: said once, when it has settled.
      writeFileSync(join(mine, "index.html"), "<!doctype html><title>Mine</title><p>My world, rebuilt</p>\n");
      for (let i = 0; i < 60 && !heard.includes("event: built"); i++) await new Promise((ok) => setTimeout(ok, 100));
      await new Promise((ok) => setTimeout(ok, 1500));
      expect(heard.split("event: built").length - 1).toBe(1);
    } finally {
      req?.destroy();
      s.child.kill();
    }
  }, 30_000);

  it("says it is serving only once it is, however late the port opens", async () => {
    // Its `listen` held back a second: what was printed as `listen` was called would be out long before the port is.
    const late = join(work, "late.mjs");
    writeFileSync(late, `import net from "node:net";\nconst real = net.Server.prototype.listen;\nnet.Server.prototype.listen = function (...a) { setTimeout(() => (process.stderr.write("opening"), real.apply(this, a)), 1000); return this; };\n`);
    const s = serve(world("late"), { EARLY: late });
    let before: boolean | null = null;
    s.child.stderr!.on("data", (b) => {
      if (String(b).includes("opening")) before = s.out === "";
    });
    try {
      await s.serving;
      expect((await fetch(`http://127.0.0.1:${s.port}/`)).status).toBe(200);
      expect(before).toBe(true);
    } finally {
      s.child.kill();
    }
  }, 30_000);

  it("says in one sentence that a port is taken, names it, and ends with nothing served", async () => {
    const holder = createServer();
    await new Promise<void>((ok) => holder.listen(0, "127.0.0.1", ok));
    const { port } = holder.address() as AddressInfo;
    try {
      const s = serve(world("taken"), { PORT: String(port) });
      expect(await s.ended).toBe(1);
      expect(s.err.trim().split("\n")).toHaveLength(1);
      expect(s.err).toContain(`Nothing is being served: port ${port} is already in use on this machine`);
      expect(s.out).toBe("");
    } finally {
      holder.close();
    }
  }, 30_000);

  it("starts nothing where a world can't be served as its own build says", async () => {
    const s = serve(world("refused", { rules: false }));
    expect(await s.ended).toBe(1);
    expect(s.err).toContain("Nothing was started");
    expect(s.err).toContain("no vercel.json in it");
  }, 30_000);
});
