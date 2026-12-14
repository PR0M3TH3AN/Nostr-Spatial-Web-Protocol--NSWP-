/**
 * The local server carrying the owner's Sessions relay at /sessions-relay (scripts/sessions-relay.mjs, serve-local.mjs;
 * docs/backlog/build-from-inside-a-world.md, part 3, item (b)). The relay is a stand-in on 127.0.0.1 that keeps the
 * request it was carried and echoes what comes after: nothing leaves this machine.
 */
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer, connect, type AddressInfo, type Socket } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
// @ts-expect-error: a script of the repo's, in plain JavaScript
import { relayAsked, relayLists, relayTarget, SESSIONS_RELAY_PATH } from "../../../scripts/sessions-relay.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const work = mkdtempSync(join(tmpdir(), "sessions-relay-test-"));
afterAll(() => rmSync(work, { recursive: true, force: true }));

describe("which relay is carried", () => {
  it("only plain ws, on this machine or its own network", () => {
    expect(relayTarget("ws://127.0.0.1:4374")).toEqual({ host: "127.0.0.1", port: 4374, path: "/" });
    expect(relayTarget("ws://192.168.68.84:4374/relay?x=1")).toEqual({ host: "192.168.68.84", port: 4374, path: "/relay?x=1" });
    expect(relayTarget("ws://localhost:4374")).toMatchObject({ host: "localhost" });
    for (const far of ["ws://relay.example:4374", "ws://8.8.8.8:4374", "ws://127.0.0.1.example:4374", "wss://127.0.0.1:4374", "http://127.0.0.1:4374", "ws://me:pw@127.0.0.1:4374", "not an address", ""]) {
      expect(relayTarget(far), far).toHaveProperty("refused");
    }
  });

  it("from --sessions-relay, else NSWP_SESSIONS_RELAY, else none", () => {
    expect(relayAsked(["node", "s", "--sessions-relay", "ws://127.0.0.1:1"], { NSWP_SESSIONS_RELAY: "ws://127.0.0.1:2" })).toBe("ws://127.0.0.1:1");
    expect(relayAsked(["node", "s"], { NSWP_SESSIONS_RELAY: "ws://127.0.0.1:2" })).toBe("ws://127.0.0.1:2");
    expect(relayAsked(["node", "s"], {})).toBeNull();
    expect(relayAsked(["node", "s"], { NSWP_SESSIONS_RELAY: "" })).toBeNull();
  });

  it("what the relay is told: the secure pages' addresses, at every host a page can be at", () => {
    // Plain http: no page could use it (the tab is only on a secure page), so there is nothing to tell it.
    expect(relayLists({ https: false, address: null, ports: [4300] })).toBeNull();
    // --https alone: localhost and 127.0.0.1, both answered.
    expect(relayLists({ https: true, address: null, ports: [4300, 4301] })).toEqual({
      origins: "https://localhost:4300,https://127.0.0.1:4300,https://localhost:4301,https://127.0.0.1:4301",
      urls: "wss://localhost:4300/sessions-relay,wss://127.0.0.1:4300/sessions-relay,wss://localhost:4301/sessions-relay,wss://127.0.0.1:4301/sessions-relay",
    });
    // --lan --https: the one address every device uses.
    expect(relayLists({ https: true, address: "192.168.68.84", ports: [4300] })).toEqual({ origins: "https://192.168.68.84:4300", urls: "wss://192.168.68.84:4300/sessions-relay" });
  });
});

describe("the local server carrying it (this machine only, plain http)", () => {
  const world = () => {
    const dir = join(work, "world");
    mkdirSync(join(dir, "dist"), { recursive: true });
    writeFileSync(join(dir, "world.json"), JSON.stringify({ world: { title: "My world", url: "https://mine.world/" } }));
    writeFileSync(join(dir, "dist", "index.html"), "<!doctype html><title>Mine</title>\n");
    writeFileSync(join(dir, "dist", "vercel.json"), JSON.stringify({ headers: [{ source: "/(.*)", headers: [{ key: "Content-Security-Policy", value: "default-src 'self'" }] }] }));
    return join(dir, "dist");
  };
  /** Whether the server at this port is this test's serve-local: it answers its map, naming this test's world. */
  const answers = async (port: number) => {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/.well-known/nswp-local.json`, { signal: AbortSignal.timeout(2000) });
      return r.ok && "https://mine.world" in ((await r.json()) as object);
    } catch {
      return false;
    }
  };
  /**
   * serve-local on a random port, once it answers: "Serving to this machine only" is printed as `listen` is called,
   * before the port is open, so its words alone don't say it is ready. A busy machine can take seconds to get there,
   * so this waits on the server itself, bounded only by the test's own 30 s. A port another process holds ends the
   * child at once (EADDRINUSE): then another port, up to five. A child that ended otherwise, or never answered, is
   * a failure that says what the child said; `refusal` is for the one test that wants it to end.
   */
  const serve = async (args: string[], { refusal = false } = {}) => {
    for (let attempt = 1; ; attempt++) {
      const port = 46_000 + Math.floor(Math.random() * 900);
      const child = spawn(process.execPath, [join(root, "scripts", "serve-local.mjs"), "--site", world(), ...args], { env: { ...process.env, PORT: String(port), NSWP_SESSIONS_RELAY: "" }, stdio: ["ignore", "pipe", "pipe"] });
      let said = "";
      child.stdout.on("data", (b) => (said += String(b)));
      child.stderr.on("data", (b) => (said += String(b)));
      let ended = false;
      const exited = new Promise<number | null>((ok) => child.on("exit", (code) => ((ended = true), ok(code))));
      const s = { port, child, said: () => said, exited };
      const until = Date.now() + 25_000;
      while (!ended && Date.now() < until) {
        if (said.includes("Serving to this machine only") && (await answers(port))) break;
        await new Promise((ok) => setTimeout(ok, 50));
      }
      if (refusal) return s;
      if (!ended && (await answers(port))) return s;
      if (ended && /EADDRINUSE/.test(said) && attempt < 5) continue;
      child.kill();
      throw new Error(`serve-local on ${port} ${ended ? "ended" : "didn't answer in 25 s"}; it said:\n${said}`);
    }
  };
  /** Send a raw upgrade and gather what comes back for a moment. */
  const upgrade = (port: number, path: string, then?: (s: Socket) => void) =>
    new Promise<string>((done) => {
      let got = "";
      const s = connect(port, "127.0.0.1", () => {
        s.write(`GET ${path} HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nOrigin: http://localhost:${port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n`);
        then?.(s);
      });
      s.on("data", (b) => (got += String(b)));
      s.on("error", () => {});
      const stop = setTimeout(() => (s.destroy(), done(got)), 1500);
      s.on("close", () => (clearTimeout(stop), done(got)));
    });

  it("carries /sessions-relay to the relay, Origin as it came and Host the relay's, both ways; names it; nothing else", async () => {
    const heard: string[] = [];
    const relay = createServer((c) => {
      let first = true;
      c.on("data", (b) => {
        if (first) {
          first = false;
          heard.push(String(b));
          c.write("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\n");
        } else c.write(`echo:${String(b)}`);
      });
      c.on("error", () => {});
    });
    await new Promise<void>((ok) => relay.listen(0, "127.0.0.1", ok));
    const relayPort = (relay.address() as AddressInfo).port;
    const s = await serve(["--sessions-relay", `ws://127.0.0.1:${relayPort}/inbox`]);
    try {
      // Over plain http no page could use it, and it says so rather than give lists no page would match.
      expect(s.said()).not.toContain("NSWP_RELAY_");
      expect(s.said()).toContain("add --https for a page to use it");
      const map = await (await fetch(`http://127.0.0.1:${s.port}/.well-known/nswp-local.json`)).json();
      expect(map).toEqual({ "https://mine.world": `http://127.0.0.1:${s.port}`, sessionsRelay: "/sessions-relay" });
      const got = await upgrade(s.port, "/sessions-relay", (c) => setTimeout(() => c.write("hello"), 200));
      expect(got).toContain("101 Switching Protocols");
      expect(got).toContain("echo:hello");
      expect(heard).toHaveLength(1);
      expect(heard[0]).toMatch(/^GET \/inbox HTTP\/1\.1\r\n/);
      expect(heard[0]).toContain(`Host: 127.0.0.1:${relayPort}\r\n`);
      expect(heard[0]).not.toContain(`Host: 127.0.0.1:${s.port}`);
      expect(heard[0]).toContain(`Origin: http://localhost:${s.port}\r\n`);
      expect(heard[0]).toContain("Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n");
      // Any other path's upgrade is refused, and never reaches the relay.
      expect(await upgrade(s.port, "/somewhere-else")).toContain("404");
      expect(heard).toHaveLength(1);
    } finally {
      s.child.kill();
      relay.close();
    }
  }, 30_000);

  it("without a relay: no upgrade is carried and the map names none", async () => {
    const s = await serve([]);
    try {
      expect(await (await fetch(`http://127.0.0.1:${s.port}/.well-known/nswp-local.json`)).json()).toEqual({ "https://mine.world": `http://127.0.0.1:${s.port}` });
      expect(await upgrade(s.port, "/sessions-relay")).toContain("404");
    } finally {
      s.child.kill();
    }
  }, 30_000);

  it("a relay that isn't nearby: nothing is started, and it says why", async () => {
    const s = await serve(["--sessions-relay", "ws://relay.example:4374"], { refusal: true });
    expect(await s.exited).toBe(1);
    expect(s.said()).toContain("Nothing was started");
    expect(s.said()).toContain("relay.example is not this machine or its own network");
  }, 30_000);
});
