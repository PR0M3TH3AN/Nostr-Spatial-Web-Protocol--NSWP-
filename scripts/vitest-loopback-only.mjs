// Every test of the kit's packages stays on this machine: a test that opens a WebSocket, or fetches, to anything but
// loopback fails (vitest.config.mjs, `setupFiles`; the Forge's own sites/forge/vitest.config.mjs too). On 2026-12-11 the owner's test machine, watching every node
// process's connections, saw packages/sdk/test/front-room.test.ts reach public relays on every run (f512.nos.lol,
// an lnvps host, Cloudflare): the owner's screen read people's names through the real relays, though the test stood
// in for every other relay use. Every `npm run gate`, on any machine, touched them. BitLogin's e2e has the same rule.
//
// Two ways a reach is caught, since the kit often takes a failed read quietly (`.catch(() => null)`):
//   - the reach itself is refused at once: the WebSocket throws, the fetch rejects, and nothing leaves the machine;
//   - the test that made it fails afterwards, naming the address, even where the code under test swallowed the error.
// A test that stands in its own WebSocket or fetch (`vi.stubGlobal`) is unaffected: its stand-in is what is called.
import { afterEach, beforeEach } from "vitest";

/** Hosts that are this machine. */
const LOOPBACK = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
/** Addresses that ask nothing of a network at all. */
const LOCAL_SCHEMES = new Set(["data:", "blob:", "file:"]);

const isLocal = (address) => {
  let url;
  try {
    url = new URL(String(address));
  } catch {
    // Not an address a socket or fetch could reach anything with (a relative path, or nonsense): their own error.
    return true;
  }
  if (LOCAL_SCHEMES.has(url.protocol)) return true;
  return LOOPBACK.has(url.hostname) || url.hostname.endsWith(".localhost") || /^127\./.test(url.hostname);
};

/** What the running test tried to reach, by address. */
let reached = [];
const refuse = (how, address) => {
  reached.push(`${how} ${address}`);
  return new Error(`A test may reach only this machine: it ${how === "fetch" ? "fetched" : "opened a WebSocket to"} ${address} (scripts/vitest-loopback-only.mjs). Hand the code a stand-in for it.`);
};

const RealSocket = globalThis.WebSocket;
if (RealSocket) {
  class LoopbackOnlySocket extends RealSocket {
    constructor(address, protocols) {
      if (!isLocal(address)) throw refuse("WebSocket", address);
      super(address, protocols);
    }
  }
  globalThis.WebSocket = LoopbackOnlySocket;
}

const realFetch = globalThis.fetch;
if (realFetch) {
  globalThis.fetch = function loopbackOnlyFetch(input, init) {
    const address = typeof input === "string" || input instanceof URL ? String(input) : input?.url;
    if (!isLocal(address)) return Promise.reject(refuse("fetch", address));
    return realFetch.call(this, input, init);
  };
}

/** For the guard's own test (packages/sdk/test/loopback-only.test.ts): what was refused so far, taken off the record. */
globalThis.__loopbackOnly = { take: () => reached.splice(0) };

beforeEach(() => {
  reached = [];
});
afterEach(() => {
  if (!reached.length) return;
  const said = [...new Set(reached)];
  reached = [];
  throw new Error(`This test tried to reach beyond this machine (refused, nothing was sent): ${said.join(", ")}. Hand the code a stand-in for it (scripts/vitest-loopback-only.mjs).`);
});
