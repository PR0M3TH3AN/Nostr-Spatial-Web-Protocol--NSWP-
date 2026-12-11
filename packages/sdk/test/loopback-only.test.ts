import { describe, expect, it } from "vitest";

/**
 * The tests' own rule (scripts/vitest-loopback-only.mjs, set up for every test by vitest.config.mjs): nothing beyond
 * this machine. Refused at once, and noted against the test that tried; this test takes its own notes back off.
 */
const guard = (globalThis as { __loopbackOnly?: { take: () => string[] } }).__loopbackOnly;

describe("a test may reach only this machine", () => {
  it("is set up for every test", () => {
    expect(guard).toBeDefined();
  });

  it("refuses a WebSocket to a relay, at once, and notes it", () => {
    expect(() => new WebSocket("wss://relay.example")).toThrow(/may reach only this machine/);
    expect(guard!.take()).toEqual(["WebSocket wss://relay.example"]);
  });

  it("refuses a fetch beyond this machine, and notes it", async () => {
    await expect(fetch("https://unlock.example/status")).rejects.toThrow(/may reach only this machine/);
    await expect(fetch(new Request("https://unlock.example/other"))).rejects.toThrow(/may reach only this machine/);
    expect(guard!.take()).toEqual(["fetch https://unlock.example/status", "fetch https://unlock.example/other"]);
  });

  it("lets this machine and addresses that ask no network through", async () => {
    // Nothing listens there: the fetch fails on its own, not on the rule.
    await expect(fetch("http://127.0.0.1:9/")).rejects.not.toThrow(/may reach only this machine/);
    await expect(fetch("data:text/plain,hi").then((r) => r.text())).resolves.toBe("hi");
    expect(guard!.take()).toEqual([]);
  });
});
