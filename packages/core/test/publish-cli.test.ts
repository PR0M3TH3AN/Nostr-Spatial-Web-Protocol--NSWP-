// `nswp publish` ends with which relays took a note, and names those that didn't: a world that stands on one relay is
// hard to find, and nobody should think it is out (the orchestrator, 2026-12-25). Run as a maker runs it, against
// relays of the test's own on this machine: nothing leaves it.
import { execFile, execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { WebSocketServer } from "ws";
import { finalizeEvent } from "../src/index.js";

const root = join(import.meta.dirname, "../../..");
const CLI = join(root, "packages", "cli", "dist", "nswp.mjs");
let dir = "";
const relays: WebSocketServer[] = [];
/** A relay that takes a note, refuses it, or takes it `after` so many milliseconds. */
const relay = async (o: { no?: string; after?: number } = {}) => {
  const s = new WebSocketServer({ host: "127.0.0.1", port: 0 });
  relays.push(s);
  s.on("connection", (c) => c.on("message", (raw) => {
    const [what, event] = JSON.parse(String(raw)) as [string, { id: string }];
    if (what === "EVENT") setTimeout(() => c.send(JSON.stringify(["OK", event.id, !o.no, o.no ?? ""])), o.after ?? 0);
  }));
  await new Promise((r) => s.once("listening", r));
  return `ws://127.0.0.1:${(s.address() as AddressInfo).port}`;
};
const publish = (...to: string[]) =>
  new Promise<{ code: number; out: string }>((resolve) =>
    execFile(process.execPath, [CLI, "publish", "note.json", "--relays", to.join(",")], { cwd: dir, encoding: "utf8" }, (err, out) => resolve({ code: err ? Number(err.code) : 0, out })));

beforeAll(() => {
  if (!existsSync(CLI)) execFileSync("npm", ["run", "build", "-w", "@nswp/cli"], { cwd: root, stdio: "ignore" });
  dir = mkdtempSync(join(tmpdir(), "publish-cli-"));
  writeFileSync(join(dir, "note.json"), JSON.stringify(finalizeEvent({ kind: 1, created_at: 1, tags: [], content: "A test's own." }, new Uint8Array(randomBytes(32)))));
}, 120000);
afterAll(() => {
  for (const r of relays) r.close();
  rmSync(dir, { recursive: true, force: true });
});

describe("nswp publish", () => {
  it("says on how many it stands, a slow one waited for", async () => {
    const r = await publish(await relay(), await relay({ after: 1200 }));
    expect(r.out).toContain("On 2 of 2 relays.");
    expect(r.out).not.toContain("Not on");
    expect(r.code).toBe(0);
  });
  it("names each that didn't take it, with what it said", async () => {
    const [yes, also, no] = [await relay(), await relay(), await relay({ no: "blocked: not today" })];
    const r = await publish(yes, no, also);
    expect(r.out).toContain("blocked: not today");
    expect(r.out).toContain(`On 2 of 3 relays. Not on ${no}.`);
    expect(r.out).not.toContain("the only one");
    expect(r.code).toBe(0);
  });
  it("warns where one alone has it", async () => {
    const [yes, no] = [await relay(), await relay({ no: "blocked: no" })];
    const r = await publish(no, yes);
    expect(r.out).toContain(`On 1 of 2 relays. Not on ${no}.`);
    expect(r.out).toContain(`${yes} is the only one`);
    expect(r.code).toBe(0);
  });
  it("fails where none did", async () => {
    const r = await publish(await relay({ no: "blocked: no" }));
    expect(r.out).toContain("No relay took it: nothing is published.");
    expect(r.code).toBe(1);
  });
});
