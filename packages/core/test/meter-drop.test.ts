import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
// @ts-expect-error a plain script, with no types of its own
import { meterDrop, METER_DROP_MOST, METER_DROP_PATH, meterInbox, meterLines } from "../../../scripts/meter-drop.mjs";

/**
 * The local server's meter drop (scripts/meter-drop.mjs, wired into scripts/serve-local.mjs): an https address on the
 * laptop that a world may reach, where its plain-http drop page is not (a world's content rules allow https only).
 * It saves NSWP-METER lines and nothing else, answers a browser's local-network question, and refuses the rest.
 */
describe("the meter drop", () => {
  const inbox = mkdtempSync(join(tmpdir(), "meter-inbox-"));
  let server: Server;
  let base = "";
  beforeAll(async () => {
    server = createServer((req, res) => meterDrop(req, res, { inbox, now: () => new Date("2026-12-15T02:03:04Z") }));
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}${METER_DROP_PATH}`;
  });
  afterAll(() => {
    server.close();
    rmSync(inbox, { recursive: true, force: true });
  });
  const saved = () => readdirSync(inbox).sort();

  it("is at its own well-known path, with its own inbox outside every repository", () => {
    expect(METER_DROP_PATH).toBe("/.well-known/nswp-meter");
    expect(meterInbox({ NSWP_METER_INBOX: "/x/y" })).toBe("/x/y");
    expect(meterInbox({})).toMatch(/\.local\/state\/nswp\/meter-inbox$/);
  });

  it("takes only meter lines, each whole", () => {
    expect(meterLines('NSWP-METER {"run":"a"}\n\nNSWP-METER-CHECK {"way":"flat, no press"}\n')).toEqual(['NSWP-METER {"run":"a"}', 'NSWP-METER-CHECK {"way":"flat, no press"}']);
    for (const bad of ["", "hello", 'NSWP-METER {"run":', 'NSWP-METER ["a"]', 'NSWP-METER {"a":1}\nrm -rf', 'XNSWP-METER {"a":1}']) expect(meterLines(bad)).toBeNull();
  });

  it("answers the browser's question first, for any page, the local network included", async () => {
    const r = await fetch(base, { method: "OPTIONS", headers: { origin: "https://cathedral.bitblocks.network", "access-control-request-method": "POST", "access-control-request-private-network": "true" } });
    expect(r.status).toBe(204);
    expect(r.headers.get("access-control-allow-origin")).toBe("*");
    expect(r.headers.get("access-control-allow-private-network")).toBe("true");
    expect(r.headers.get("access-control-allow-methods")).toContain("POST");
  });

  it("saves a report as a file of its own, and says so", async () => {
    const before = saved().length;
    const r = await fetch(base, { method: "POST", body: 'NSWP-METER {"run":"0123456789abcdef","label":"The Cathedral"}' });
    expect(r.status).toBe(200);
    expect(r.headers.get("access-control-allow-origin")).toBe("*");
    const { saved: name, lines } = (await r.json()) as { saved: string; lines: number };
    expect(lines).toBe(1);
    expect(name).toMatch(/^20261215-020304-[0-9a-f]{1,6}-meter\.txt$/);
    expect(saved()).toHaveLength(before + 1);
    expect(readFileSync(join(inbox, name), "utf8")).toBe('NSWP-METER {"run":"0123456789abcdef","label":"The Cathedral"}\n');
  });

  it("refuses anything else, and saves nothing", async () => {
    const before = saved();
    expect((await fetch(base, { method: "POST", body: "<script>hi</script>" })).status).toBe(400);
    expect((await fetch(base, { method: "POST", body: "" })).status).toBe(400);
    expect((await fetch(base)).status).toBe(405);
    const big = `NSWP-METER {"pad":"${"x".repeat(METER_DROP_MOST)}"}`;
    const r = await fetch(base, { method: "POST", body: big }).catch(() => null);
    if (r) expect(r.status).toBe(413);
    expect(saved()).toEqual(before);
  });
});
