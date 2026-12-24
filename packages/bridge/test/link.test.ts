/// <reference lib="dom" />
/**
 * The kit's end of the Bridge (packages/sdk/src/bridge-link.ts) with a real Bridge: a page that goes and comes back.
 * The browser's connection is stood in for by the Bridge's own library, with the few browser names the kit uses.
 */
import { afterAll, beforeAll, expect, it } from "vitest";
import { Terminal } from "@xterm/headless";
import { RTCPeerConnection, type RTCDataChannel } from "werift";
import { finalizeEvent, getPublicKey, type EventTemplate } from "@nswp/core";
import { openBridgeLink, type BridgeStatus } from "../../sdk/src/bridge-link.js";
import { answersPresentOnly } from "../../sdk/src/term-past.js";
import { createBridge, type Bridge } from "../src/bridge.js";
import { startRelay, type TestRelay } from "./relay.js";

class Channel extends EventTarget {
  binaryType = "";
  onopen?: () => void;
  onmessage?: (e: { data: unknown }) => void;
  onclose?: () => void;
  constructor(readonly ch: RTCDataChannel) {
    super();
    ch.stateChanged.subscribe((s) => (s === "open" ? this.onopen?.() : s === "closed" && this.onclose?.()));
    ch.onMessage.subscribe((d) => this.onmessage?.({ data: typeof d === "string" ? d : Uint8Array.from(d).buffer }));
  }
  get readyState() { return this.ch.readyState; }
  send(d: string | Uint8Array) { this.ch.send(typeof d === "string" ? d : Buffer.from(d)); }
  close() { this.ch.close(); }
}
class Peer extends EventTarget {
  pc = new RTCPeerConnection({ iceServers: [], iceUseDefaultStunServer: false });
  onconnectionstatechange?: () => void;
  constructor() {
    super();
    this.pc.iceGatheringStateChange.subscribe(() => this.dispatchEvent(new Event("icegatheringstatechange")));
    this.pc.connectionStateChange.subscribe(() => this.onconnectionstatechange?.());
  }
  get iceGatheringState() { return this.pc.iceGatheringState; }
  get connectionState() { return this.pc.connectionState; }
  get signalingState() { return this.pc.signalingState; }
  get localDescription() { return this.pc.localDescription; }
  createDataChannel(name: string) { return new Channel(this.pc.createDataChannel(name)); }
  createOffer() { return this.pc.createOffer(); }
  setLocalDescription(d: Awaited<ReturnType<RTCPeerConnection["createOffer"]>>) { return this.pc.setLocalDescription(d); }
  setRemoteDescription(d: { type: "answer"; sdp: string }) { return this.pc.setRemoteDescription(d); }
  close() { void this.pc.close(); }
}

const OWNER = new Uint8Array(32).fill(41), KEY = new Uint8Array(32).fill(42);
let relay: TestRelay, bridge: Bridge, questions = 0;
const was = globalThis.RTCPeerConnection;
beforeAll(async () => {
  globalThis.RTCPeerConnection = Peer as unknown as typeof globalThis.RTCPeerConnection;
  relay = await startRelay();
  bridge = createBridge({ key: KEY, owner: getPublicKey(OWNER), relays: [relay.url], iceServers: [], command: ["/bin/sh"], ask: () => (questions++, Promise.resolve(true)) });
  bridge.start();
  while (!bridge.state().relays) await new Promise((r) => setTimeout(r, 20));
});
afterAll(async () => {
  globalThis.RTCPeerConnection = was;
  await bridge.stop();
  await relay.close();
});

function page(back?: string) {
  const term = new Terminal({ cols: 90, rows: 28, allowProposedApi: true });
  const p = { statuses: [] as BridgeStatus[], backs: [] as (string | null)[], past: "", now: "", answered: [] as string[], link: null as unknown as ReturnType<typeof openBridgeLink> };
  const write = answersPresentOnly(term, (answer) => (p.answered.push(answer), p.link.send(answer)));
  p.link = openBridgeLink({
    bridge: getPublicKey(KEY), owner: getPublicKey(OWNER), relays: [relay.url], cols: 90, rows: 28,
    sign: async (t: EventTemplate) => finalizeEvent(t, OWNER),
    ...(back ? { back } : {}),
    onBack: (b) => p.backs.push(b),
    onStatus: (s) => p.statuses.push(s),
    onData(bytes, past) {
      p[past ? "past" : "now"] += Buffer.from(bytes).toString();
      write(bytes, past);
    },
  });
  return p;
}
const until = async (what: () => boolean) => {
  const end = Date.now() + 10_000;
  while (!what()) {
    if (Date.now() > end) throw new Error(`waited for ${what}`);
    await new Promise((r) => setTimeout(r, 20));
  }
};

it("comes back after the page went, is shown what was written, and answers nothing in it a second time", async () => {
  const a = page();
  await until(() => a.link.status.at === "open");
  expect(a.statuses.at(-1)).not.toHaveProperty("again");
  expect(a.link.status).toMatchObject({ keptSec: 1800 }); // so the page can tell them before a refresh
  // A program asks its terminal where the cursor is, and is answered: once, by the page that was there.
  a.link.send("printf '\\033[6n'; echo asked-$((40 + 2))\r");
  await until(() => /asked-42/.test(a.now) && a.answered.length === 1);
  a.link.leave();
  await until(() => bridge.state().kept === 1);
  expect(a.backs).toEqual([expect.stringMatching(/^[0-9a-f]{64}$/)]);

  const b = page(a.backs[0]!);
  await until(() => b.link.status.at === "open");
  expect(b.link.status).toMatchObject({ again: true });
  await until(() => /asked-42/.test(b.past));
  expect(b.past).toContain("\x1b[6n");
  await new Promise((r) => setTimeout(r, 300));
  expect(b.answered).toEqual([]);
  expect(questions).toBe(1); // it had the program: nobody at the computer is asked again, and the page doesn't say so
  expect(b.statuses.map((s) => s.at)).not.toContain("asking");
  // From here on it is a terminal like any other, its answers too.
  b.link.send("\r"); // the first answer still stands on the shell's line
  b.link.send("printf '\\033[6n'\r");
  await until(() => b.answered.length === 1);
  expect(b.backs.at(-1)).not.toBe(a.backs[0]);

  // Their own press ends it, and there is nothing to come back to.
  b.link.close();
  await until(() => bridge.state().sessions === 0);
  expect(b.backs.at(-1)).toBeNull();
}, 60000);

it("lets another page of the owner's choose, and an ended one is gone for all", async () => {
  const a = page();
  await until(() => a.link.status.at === "open");
  a.link.send("echo from-$((50 + 1))\r");
  await until(() => /from-51/.test(a.now));
  a.link.leave();
  await until(() => bridge.state().kept === 1);
  const b = page();
  await until(() => b.link.status.at === "kept");
  expect(b.link.status).toMatchObject({ list: [{ place: 1 }] });
  b.link.take(1);
  await until(() => /from-51/.test(b.past));
  b.link.leave();
  await until(() => bridge.state().kept === 1);

  expect(bridge.end(bridge.kept()[0]!.number)).toBe(true);
  const c = page(b.backs.at(-1)!);
  await until(() => c.link.status.at === "open");
  expect(c.link.status).not.toHaveProperty("again");
  expect(c.past).toBe("");
  c.link.close();
}, 60000);
