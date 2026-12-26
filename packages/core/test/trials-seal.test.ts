import { EventEmitter } from "node:events";
import { afterEach, expect, it, vi } from "vitest";
// @ts-expect-error a trial's own plain script
import { SEALED, allLeadHere, sealContext, sealedSockets } from "../../../trials/lib.mjs";

/** The browser a launch gives here: none is started. Set up before trials/lib.mjs wraps `launch`. */
const launched = vi.hoisted(() => ({ next: null as unknown }));
vi.mock(import("playwright-core"), async (real) => {
  const pw = await real();
  pw.chromium.launch = (async () => launched.next) as never;
  return pw;
});

/**
 * The seal every trial's browser is under (trials/lib.mjs): a socket to a real name that carries a frame stops the
 * trial, unless the launch itself leads every address there is to this machine.
 */
const HERE = "--host-resolver-rules=MAP * 127.0.0.1:41234";
afterEach(() => {
  vi.restoreAllMocks();
  sealedSockets.refused.clear();
  sealedSockets.here.clear();
});

it("only a launch that leads every address here counts as leading here", () => {
  expect(allLeadHere({ args: [HERE, "--no-proxy-server", "--mute-audio"] })).toBe(true);
  const not: Record<string, unknown> = {
    "nothing said": undefined,
    "the usual seal": { args: [...SEALED("127.0.0.1"), "--no-proxy-server"] },
    "a proxy may stand between": { args: [HERE] },
    "a proxy of the launch": { args: [HERE, "--no-proxy-server"], proxy: { server: "http://10.0.0.1:80" } },
    "a proxy in the arguments": { args: [HERE, "--no-proxy-server", "--proxy-server=10.0.0.1:80"] },
    "one name excepted": { args: [`${HERE}, EXCLUDE relay.example`, "--no-proxy-server"] },
    "a second rule after it": { args: [HERE, "--no-proxy-server", "--host-resolver-rules=MAP * 10.0.0.1:80"] },
    "another machine": { args: ["--host-resolver-rules=MAP * 10.0.0.1:80", "--no-proxy-server"] },
    "a name that begins like this machine": { args: ["--host-resolver-rules=MAP * 127.0.0.1.example:80", "--no-proxy-server"] },
    "a second rule, with one dash": { args: [HERE, "--no-proxy-server", "-host-resolver-rules=MAP * 10.0.0.1:80"] },
    "a second rule, after a space": { args: [HERE, "--no-proxy-server", " --host-rules=MAP * 10.0.0.1:80"] },
    "this machine by its name": { args: ["--host-resolver-rules=MAP * localhost:80", "--no-proxy-server"] },
    "no port": { args: ["--host-resolver-rules=MAP * 127.0.0.1", "--no-proxy-server"] },
    "switches Chrome doesn't read": { args: ["--", HERE, "--no-proxy-server"] },
    "one name only": { args: ["--host-resolver-rules=MAP relay.example 127.0.0.1:80", "--no-proxy-server"] },
  };
  for (const [name, options] of Object.entries(not)) expect(allLeadHere(options), name).toBe(false);
});

/** A page that opens a socket to `url` and sends a frame, in a context sealed so. */
const speaks = async (url: string, here?: boolean) => {
  const exit = vi.spyOn(process, "exit").mockImplementation((() => undefined) as never);
  vi.spyOn(console, "error").mockImplementation(() => {});
  const ctx = Object.assign(new EventEmitter(), { pages: () => [] });
  await sealContext(ctx, here);
  const page = new EventEmitter();
  ctx.emit("page", page);
  const socket = Object.assign(new EventEmitter(), { url: () => url });
  page.emit("websocket", socket);
  socket.emit("framesent", {});
  return exit.mock.calls.map(([code]) => code);
};

it("a frame to a real name stops the trial, and one to this machine doesn't", async () => {
  expect(await speaks("wss://relay.example/")).toEqual([3]);
  expect([...sealedSockets.refused]).toEqual(["wss://relay.example"]);
  vi.restoreAllMocks();
  expect(await speaks("ws://127.0.0.1:4000/")).toEqual([]);
});

it("where every address leads here, one in figures that isn't this machine's still stops the trial", async () => {
  for (const url of ["wss://203.0.113.7/", "ws://3405803783/", "wss://[2001:db8::7]/", "no address"]) {
    expect(await speaks(url, true), url).toEqual([3]);
    vi.restoreAllMocks();
  }
  expect(sealedSockets.here.size).toBe(0);
  expect(await speaks("ws://127.0.0.1:4000/", true)).toEqual([]);
});

/** Launched as a trial launches, through the kit's own watch, with a stand-in for the browser itself. */
it("belongs to the one browser launched so, and not to the next", async () => {
  const pw = await import("playwright-core");
  const seen: number[][] = [];
  for (const args of [[HERE, "--no-proxy-server"], SEALED(), [HERE, "--no-proxy-server"]]) {
    const exit = vi.spyOn(process, "exit").mockImplementation((() => undefined) as never);
    vi.spyOn(console, "error").mockImplementation(() => {});
    const ctx = Object.assign(new EventEmitter(), { pages: () => [] });
    const given = { args: [...args] };
    launched.next = { newContext: async () => ctx };
    // What is changed after the launch doesn't count: it is read as it is made.
    const starting = pw.chromium.launch(given);
    given.args = [HERE, "--no-proxy-server"];
    await (await starting).newContext();
    const page = new EventEmitter();
    ctx.emit("page", page);
    const socket = Object.assign(new EventEmitter(), { url: () => "wss://relay.example/" });
    page.emit("websocket", socket);
    socket.emit("framesent", {});
    seen.push(exit.mock.calls.map(([code]) => code as number));
    vi.restoreAllMocks();
  }
  expect(seen).toEqual([[], [3], []]);
});

it("where every address leads here, a real name's frames are listed and stop nothing", async () => {
  expect(await speaks("wss://relay.example/", true)).toEqual([]);
  expect([[...sealedSockets.refused], [...sealedSockets.here]]).toEqual([[], ["wss://relay.example"]]);
});
