import { EventEmitter } from "node:events";
import { afterEach, expect, it, vi } from "vitest";
// @ts-expect-error a trial's own plain script
import { SEALED, allLeadHere, sealContext, sealedSockets } from "../../../trials/lib.mjs";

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

it("where every address leads here, a real name's frames are listed and stop nothing", async () => {
  expect(await speaks("wss://relay.example/", true)).toEqual([]);
  expect([[...sealedSockets.refused], [...sealedSockets.here]]).toEqual([[], ["wss://relay.example"]]);
});
