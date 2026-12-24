/**
 * The Bridge, whole: a relay on this machine, throwaway keys, and a real
 * terminal. What matters most is who it turns away.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { randomBytes } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { RTCPeerConnection, type RTCDataChannel } from "werift";
import { bridgeTopic, buildWorldGrant, decodeNpub, encodeNpub, buildBridgeGrant, buildBridgeSignal, buildRoomPass, finalizeEvent, getPublicKey, grantCode, openBridgeSignal, type NostrEvent } from "@nswp/core";
import { createBridge, lastingTerminal, type AskAbout, type Bridge, type BridgeOptions } from "../src/bridge.js";
import { commandEars, wav, whisperEars } from "../src/ears.js";
import { describeRunning } from "../src/index.js";
import { Tail } from "../src/tail.js";
import { endTmux } from "../src/tmux.js";
import { startRelay, type TestRelay } from "./relay.js";

const key = () => Uint8Array.from(randomBytes(32));
const OWNER = key();
const BRIDGE = key();
const owner = getPublicKey(OWNER);
const theBridge = getPublicKey(BRIDGE);
const bridgeKey = theBridge;

let relay: TestRelay;
let bridge: Bridge;
const asked: AskAbout[] = [];
const log: string[] = [];
let answer = true;

interface Attempt {
  waited: boolean;
  refused?: string;
  grant: NostrEvent;
  channel?: RTCDataChannel;
  /** Everything the terminal has written so far. */
  text(): string;
  frames: Record<string, unknown>[];
  type(s: string): void;
  until(what: RegExp | ((a: Attempt) => boolean), ms?: number): Promise<void>;
  close(): Promise<void>;
}

/** Ask the Bridge for a terminal the way a home does. `signer` signs the grant; `make` may build something else to send as one. */
async function attempt(o: { signer?: Uint8Array; session?: Uint8Array; make?: (session: string) => NostrEvent; send?: NostrEvent; size?: [number, number]; to?: string; on?: string; keep?: boolean; back?: string } = {}): Promise<Attempt> {
  const bridgeKey = o.to ?? theBridge;
  const sessionKey = o.session ?? key();
  const session = getPublicKey(sessionKey);
  const grant = o.send ?? o.make?.(session) ?? finalizeEvent(buildBridgeGrant({ session, bridge: bridgeKey }), o.signer ?? OWNER);
  const pc = new RTCPeerConnection({ iceServers: [], iceUseDefaultStunServer: false });
  const channel = pc.createDataChannel("term");
  let out = "";
  const a: Attempt = {
    ...({ pc } as object),
    waited: false,
    grant,
    text: () => out,
    frames: [],
    type: (s) => channel.send(Buffer.from(s)),
    async until(what, ms = 15000) {
      const ok = () => (typeof what === "function" ? what(a) : what.test(out));
      const end = Date.now() + ms;
      while (!ok()) {
        if (Date.now() > end) throw new Error(`waited ${ms} ms for ${what}; the terminal has written: ${JSON.stringify(out.slice(-400))}`);
        await new Promise((r) => setTimeout(r, 25));
      }
    },
    async close() {
      ws.close();
      await pc.close();
    },
  };
  channel.onMessage.subscribe((data) => {
    if (typeof data === "string") a.frames.push(JSON.parse(data) as Record<string, unknown>);
    else out += data.toString("utf8");
  });
  await pc.setLocalDescription(await pc.createOffer());
  if (pc.iceGatheringState !== "complete") await pc.iceGatheringStateChange.watch((s) => s === "complete", 5000);

  const open = buildBridgeSignal(bridgeKey, sessionKey, bridgeKey, { t: "open", grant, sdp: pc.localDescription!.sdp, ...(o.back ? { back: o.back } : {}) });
  const ws = new WebSocket(o.on ?? relay.url);
  await new Promise((r) => (ws.onopen = r));
  const settled = new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("the Bridge never answered")), 8000);
    ws.onmessage = (msg) => {
      const data = JSON.parse(String(msg.data)) as unknown[];
      if (data[0] !== "EVENT") return;
      const note = openBridgeSignal(data[2], sessionKey, bridgeKey);
      // Only the Bridge, and only about this request.
      if (!note || note.from !== bridgeKey || note.re !== open.id) return;
      if (note.message.t === "wait") a.waited = true;
      if (note.message.t === "refused") {
        a.refused = note.message.why;
        clearTimeout(timer);
        resolve();
      }
      if (note.message.t === "answer") {
        clearTimeout(timer);
        void pc.setRemoteDescription({ type: "answer", sdp: note.message.sdp }).then(async () => {
          if (channel.readyState !== "open") await channel.stateChanged.watch((s) => s === "open", 8000);
          a.channel = channel;
          channel.send(JSON.stringify({ t: "size", cols: o.size?.[0] ?? 90, rows: o.size?.[1] ?? 28, ...(o.keep ? { keep: true } : {}) }));
          resolve();
        }, reject);
      }
    };
  });
  ws.send(JSON.stringify(["REQ", "home", { kinds: [27301], "#x": [bridgeTopic(bridgeKey)], "#p": [session] }]));
  ws.send(JSON.stringify(["EVENT", open]));
  await settled;
  return a;
}

const idle = async () => {
  const end = Date.now() + 8000;
  while (bridge.state().busy !== "no" && Date.now() < end) await new Promise((r) => setTimeout(r, 25));
  expect(bridge.state().busy).toBe("no");
};

beforeAll(async () => {
  relay = await startRelay();
  bridge = createBridge({
    key: BRIDGE,
    owner,
    relays: [relay.url],
    command: ["/bin/sh"],
    iceServers: [],
    strangerReplyMs: 0,
    name: "the test computer",
    log: (line) => log.push(line),
    ask(about) {
      asked.push(about);
      return Promise.resolve(answer);
    },
  });
  bridge.start();
  const end = Date.now() + 5000;
  while (!bridge.state().relays && Date.now() < end) await new Promise((r) => setTimeout(r, 20));
});

afterAll(async () => {
  await bridge.stop();
  await relay.close();
});

describe("the owner", () => {
  it("opens a terminal, runs a command, and sees it end", async () => {
    const before = asked.length;
    const a = await attempt();
    expect(a.refused).toBeUndefined();
    expect(a.waited).toBe(true);
    // The person at the computer was asked, about this request, with the code the panel shows.
    expect(asked.slice(before)).toEqual([{ code: grantCode(a.grant.id), session: a.grant.tags[0]![1], open: 0, kept: 0, again: false, replaces: false }]);
    await a.until((x) => x.frames.some((f) => f.t === "ready"));
    expect(a.frames.find((f) => f.t === "ready")).toEqual({ t: "ready", name: "the test computer", speech: false });
    a.type("echo made-$((40 + 2))\n");
    await a.until(/made-42/);
    a.type("stty size\n");
    await a.until(/28 90/);
    a.channel!.send(JSON.stringify({ t: "size", cols: 120, rows: 40 }));
    a.type("stty size\n");
    await a.until(/40 120/);
    a.type("exit 3\n");
    await a.until((x) => x.frames.some((f) => f.t === "exit"));
    expect(a.frames.find((f) => f.t === "exit")).toEqual({ t: "exit", code: 3 });
    await a.close();
    await idle();
    expect(log.some((l) => l.startsWith("Terminal 1 open"))).toBe(true);
    expect(log.some((l) => l.startsWith("Terminal 1 closed"))).toBe(true);
  }, 30000);

  it("is turned away when nobody at the computer says yes", async () => {
    answer = false;
    const opened = bridge.state().opened;
    const a = await attempt();
    answer = true;
    expect(a.waited).toBe(true);
    expect(a.refused).toMatch(/Nobody at the computer/);
    expect(bridge.state().opened).toBe(opened);
    await a.close();
    await idle();
  }, 20000);

  it("has a few terminals at once, each its own, and each found again by its place", async () => {
    const other = await startRelay();
    const questions: AskAbout[] = [];
    const said: string[] = [];
    // What a lasting terminal is told: which of the few places it has.
    const b = createBridge({ key: key(), owner, relays: [other.url], iceServers: [], maxSessions: 2, command: (slot) => ["/bin/sh", "-c", `echo place-${slot}; exec /bin/sh`], log: (l) => said.push(l), ask: (q) => (questions.push(q), Promise.resolve(true)) });
    b.start();
    while (!b.state().relays) await new Promise((r) => setTimeout(r, 20));
    const go = () => attempt({ to: b.pubkey, on: other.url, make: (session) => finalizeEvent(buildBridgeGrant({ session, bridge: b.pubkey }), OWNER) });
    const pidOf = async (a: Attempt) => {
      a.type("echo pid-$$\n");
      await a.until(/pid-(\d+)/);
      return Number(/pid-(\d+)/.exec(a.text())![1]);
    };
    const alive = (pid: number) => {
      try {
        process.kill(pid, 0);
        return true;
      } catch {
        return false;
      }
    };
    const gone = async (pid: number) => {
      const end = Date.now() + 6000;
      while (alive(pid) && Date.now() < end) await new Promise((r) => setTimeout(r, 50));
      return !alive(pid);
    };

    const first = await go();
    await first.until(/place-1/);
    const second = await go();
    await second.until(/place-2/);
    expect(questions.map((q) => [q.open, q.replaces])).toEqual([[0, false], [1, false]]);
    expect(b.state().sessions).toBe(2);
    const [one, two] = [await pidOf(first), await pidOf(second)];
    expect(one).not.toBe(two);

    // As many as may be are open. A third, once allowed, takes the place of the one quiet longest: the first.
    await new Promise((r) => setTimeout(r, 300));
    second.type("echo still-here\n");
    await second.until(/still-here/);
    const third = await go();
    expect(third.refused).toBeUndefined();
    expect(questions.at(-1)).toMatchObject({ open: 2, replaces: true });
    await third.until(/place-1/); // the place that came free
    expect(await gone(one)).toBe(true);
    expect(alive(two)).toBe(true);
    expect(b.state().sessions).toBe(2);
    expect(said.some((l) => /Terminal 1 closed.*another was opened in its place/.test(l))).toBe(true);

    // Putting one away frees its place, and its program is hung up on.
    const three = await pidOf(third);
    await third.close();
    expect(await gone(three)).toBe(true);
    const again = await go();
    await again.until(/place-1/);
    expect(questions.at(-1)).toMatchObject({ open: 1, replaces: false });
    await Promise.all([first.close(), second.close(), again.close()]);
    await b.stop();
    await other.close();
  }, 60000);

  it("is not kept out by a question still waiting for its answer", async () => {
    let let_in: (yes: boolean) => void = () => {};
    const other = await startRelay();
    const b = createBridge({ key: key(), owner, relays: [other.url], command: ["/bin/sh"], iceServers: [], ask: () => new Promise((r) => (let_in = r)) });
    b.start();
    while (!b.state().relays) await new Promise((r) => setTimeout(r, 20));
    const make = (session: string) => finalizeEvent(buildBridgeGrant({ session, bridge: b.pubkey }), OWNER);
    const first = attempt({ to: b.pubkey, on: other.url, make });
    while (b.state().busy !== "asking") await new Promise((r) => setTimeout(r, 20));
    const second = await attempt({ to: b.pubkey, on: other.url, make });
    expect(second.refused).toMatch(/already answering/);
    let_in(false);
    expect((await first).refused).toMatch(/Nobody at the computer/);
    await (await first).close();
    await second.close();
    await b.stop();
    await other.close();
  }, 30000);

  it("is hung up on when its home goes quiet", async () => {
    const other = await startRelay();
    const said: string[] = [];
    const b = createBridge({ key: key(), owner, relays: [other.url], command: ["/bin/sh"], iceServers: [], quietMs: 1500, log: (l) => said.push(l), ask: () => Promise.resolve(true) });
    b.start();
    while (!b.state().relays) await new Promise((r) => setTimeout(r, 20));
    const a = await attempt({ to: b.pubkey, on: other.url, make: (session) => finalizeEvent(buildBridgeGrant({ session, bridge: b.pubkey }), OWNER) });
    await a.until((x) => x.frames.some((f) => f.t === "ready"));
    // The connection is still up, and nothing is said on it: a page that froze, a headset in a drawer.
    const end = Date.now() + 12000;
    while (b.state().busy !== "no" && Date.now() < end) await new Promise((r) => setTimeout(r, 100));
    expect(b.state().busy).toBe("no");
    expect(said.some((l) => /the home went quiet/.test(l))).toBe(true);
    await a.close();
    await b.stop();
    await other.close();
  }, 30000);
});

describe("a program whose page went", () => {
  const WORLD = "http://127.0.0.1:5173";
  /** A Bridge of its own, and pages that know how to come back. */
  async function kept(more: Partial<BridgeOptions> = {}) {
    const other = await startRelay();
    const questions: AskAbout[] = [];
    const said: string[] = [];
    const b = createBridge({ key: key(), owner, relays: [other.url], iceServers: [], worlds: [WORLD], command: ["/bin/sh"], log: (l) => said.push(l), ask: (q) => (questions.push(q), Promise.resolve(true)), ...more });
    b.start();
    while (!b.state().relays) await new Promise((r) => setTimeout(r, 20));
    const go = (x: { back?: string; world?: string; keep?: boolean } = {}) =>
      attempt({ to: b.pubkey, on: other.url, keep: x.keep ?? true, ...(x.back ? { back: x.back } : {}), make: (session) => finalizeEvent(x.world ? buildWorldGrant({ session, bridge: b.pubkey, world: x.world }) : buildBridgeGrant({ session, bridge: b.pubkey }), OWNER) });
    const until = async (what: () => boolean, ms = 8000) => {
      const end = Date.now() + ms;
      while (!what()) {
        if (Date.now() > end) throw new Error(`waited ${ms} ms for ${what}`);
        await new Promise((r) => setTimeout(r, 20));
      }
    };
    const frame = async (a: Attempt, t: string) => {
      await a.until((x) => x.frames.some((f) => f.t === t));
      return a.frames.find((f) => f.t === t)!;
    };
    const pid = async (a: Attempt) => {
      a.type("echo pid-$$\n");
      await a.until(/pid-(\d+)/);
      return Number(/pid-(\d+)/.exec(a.text())![1]);
    };
    const alive = (n: number) => {
      try {
        process.kill(n, 0);
        return true;
      } catch {
        return false;
      }
    };
    const leave = async (a: Attempt, n = 1) => {
      await a.close();
      await until(() => b.state().kept === n);
    };
    return { b, url: other.url, questions, said, go, until, frame, pid, alive, leave, over: async () => (await b.stop(), await other.close()) };
  }

  it("runs on, and is its home's again with its last lines, without a new question, and once", async () => {
    const k = await kept();
    const a = await k.go();
    const first = await k.frame(a, "ready");
    expect(first).toMatchObject({ back: expect.stringMatching(/^[0-9a-f]{64}$/), keptSec: 1800 });
    expect(first.past).toBeUndefined();
    const pid = await k.pid(a);
    a.type("sleep 0.6; echo built-$((6 * 7))\n");
    await k.leave(a);
    expect(k.alive(pid)).toBe(true);
    await new Promise((r) => setTimeout(r, 900));

    const again = await k.go({ back: first.back as string });
    const second = await k.frame(again, "ready");
    // What was written while nobody was there, said to be past and counted.
    await again.until(/built-42/);
    expect(second.past).toBeGreaterThan(0);
    // Asked about as it was opened, not as it came back; and the computer's screen says that it did.
    expect(again.waited).toBe(false);
    expect(k.questions.map((q) => q.again)).toEqual([false]);
    expect(k.said.at(-1)).toMatch(/taken up again after .* by your home.*without asking here \(once so far\)\. Type end 1 to end it/);
    again.type("echo still-$$\n");
    await again.until(new RegExp(`still-${pid}`));
    expect(k.b.state()).toMatchObject({ sessions: 1, kept: 0, opened: 1 });

    // What brought it back is no use a second time: that page is asked about like any other, and is given nothing by itself.
    expect(second.back).not.toBe(first.back);
    await k.leave(again);
    const late = await k.go({ back: first.back as string });
    expect(late.waited).toBe(true);
    expect(k.questions).toHaveLength(2);
    expect(k.questions.at(-1)).toMatchObject({ again: false, kept: 1 });
    expect((await k.frame(late, "kept")).list).toHaveLength(1);
    expect(late.text()).toBe("");
    await late.close();
    // Neither is ever on the computer's screen.
    for (const x of [first, second]) expect(k.said.join("\n")).not.toContain(x.back);
    await k.over();
    expect(k.alive(pid)).toBe(false);
  }, 60000);

  it("is ended at once by the person's own press, or for a page that can't take it up", async () => {
    const k = await kept();
    const a = await k.go();
    const { back } = await k.frame(a, "ready");
    const one = await k.pid(a);
    a.channel!.send('{"t":"end"}');
    await k.until(() => !k.alive(one));
    expect(k.b.state().sessions).toBe(0);
    const late = await k.go({ back: back as string });
    expect(k.questions.at(-1)).toMatchObject({ again: false, kept: 0 }); // nothing is left of it
    const old = await k.go({ keep: false });
    expect(await k.frame(old, "ready")).not.toHaveProperty("back");
    const two = await k.pid(old);
    await old.close();
    await k.until(() => !k.alive(two));
    await late.close();
    await k.over();
  }, 60000);

  it("is ended when nobody comes back, or from the computer's own screen", async () => {
    const k = await kept({ keepMs: 1500 });
    const a = await k.go();
    const pid = await k.pid(a);
    await k.leave(a);
    await k.until(() => !k.alive(pid));
    expect(k.said.some((l) => /nobody came back for it/.test(l))).toBe(true);
    const b = await k.go();
    const other = await k.pid(b);
    await k.leave(b);
    const [it] = k.b.kept();
    expect(k.b.end(it!.number + 1)).toBe(false);
    expect(k.b.end(it!.number)).toBe(true);
    await k.until(() => !k.alive(other));
    await k.over();
  }, 60000);

  /** What the computer's clock says: so much later than it is, until the test is over. */
  const realNow = Date.now.bind(Date);
  const later = (ms: number) => void vi.spyOn(Date, "now").mockImplementation(() => realNow() + ms);
  afterEach(() => void vi.restoreAllMocks());
  const MIN = 60_000;

  it("is anybody else's only with a yes at the computer: another browser, a wrong or used secret, another account", async () => {
    let yes = true, asked = 0;
    const k = await kept({ ask: () => (asked++, Promise.resolve(yes)) });
    const a = await k.go();
    const { back } = await k.frame(a, "ready");
    const pid = await k.pid(a);
    await k.leave(a);
    yes = false;
    // Another browser of the owner's has no secret; a page may make one up; another account is turned away unasked.
    for (const [i, bring] of [{}, { back: "0".repeat(64) }].entries()) {
      const other = await k.go(bring);
      expect(asked).toBe(2 + i);
      expect(other.refused).toMatch(/Nobody at the computer/);
      expect(other.frames).toEqual([]);
      await other.close();
    }
    const stranger = await attempt({ to: k.b.pubkey, on: k.url, keep: true, back: back as string, signer: key() });
    expect(stranger.refused).toMatch(/answers a different key/);
    expect(asked).toBe(3);
    await stranger.close();
    // None of that took anything away: the home that had it is let in, with nobody at the computer to ask.
    const again = await k.go({ back: back as string });
    const { back: next } = await k.frame(again, "ready");
    expect(await k.pid(again)).toBe(pid);
    expect(asked).toBe(3);
    await k.leave(again);
    // What brought it back is used up, though the program waits again.
    const used = await k.go({ back: back as string });
    expect(used.refused).toMatch(/Nobody at the computer/);
    expect(asked).toBe(4);
    // And being let back in is no yes to anything else.
    const more = await k.go();
    expect(more.refused).toMatch(/Nobody at the computer/);
    expect(asked).toBe(5);
    const last = await k.go({ back: next as string });
    expect(await k.pid(last)).toBe(pid);
    await Promise.all([used, more, last].map((x) => x.close()));
    await k.over();
  }, 60000);

  it("is its home's without a question for 30 minutes, however long it is kept", async () => {
    const k = await kept({ keepMs: 3 * 60 * MIN });
    const a = await k.go();
    const { back } = await k.frame(a, "ready");
    const pid = await k.pid(a);
    await k.leave(a);
    later(29 * MIN);
    const soon = await k.go({ back: back as string });
    expect(soon.waited).toBe(false);
    const { back: next } = await k.frame(soon, "ready");
    await k.leave(soon);
    later((29 + 31) * MIN);
    const late = await k.go({ back: next as string });
    expect(late.waited).toBe(true);
    expect(k.questions.at(-1)).toMatchObject({ again: true });
    expect(await k.pid(late)).toBe(pid); // after a yes it is that program, as before
    // A clock that was set back gives nobody more time.
    const { back: third } = await k.frame(late, "ready");
    await k.leave(late);
    later((29 + 31 - 5) * MIN);
    const before = await k.go({ back: third as string });
    expect(before.waited).toBe(true);
    await before.close();
    await k.over();
  }, 60000);

  it("counts its 30 minutes from the page's last word, not from when the Bridge missed it", async () => {
    const k = await kept();
    const a = await k.go();
    const { back } = await k.frame(a, "ready");
    // The computer slept with the headset: it misses the page only as it wakes.
    later(20 * MIN);
    await k.until(() => k.b.state().kept === 1);
    later(31 * MIN);
    const late = await k.go({ back: back as string });
    expect(late.waited).toBe(true);
    expect(k.questions.at(-1)).toMatchObject({ again: true });
    await Promise.all([a.close(), late.close()]);
    await k.over();
  }, 60000);

  it("stays with a silent page that speaks again while another is being let in", async () => {
    const k = await kept();
    const a = await k.go();
    const { back } = await k.frame(a, "ready");
    const pid = await k.pid(a);
    later(26_000);
    const coming = k.go({ back: back as string });
    while (k.b.state().busy !== "connecting") await new Promise((r) => setTimeout(r, 1));
    a.type("echo awake-$$\n");
    const page = await coming;
    await page.until((x) => x.channel!.readyState === "closed");
    expect(page.waited).toBe(false);
    expect(page.frames).toEqual([]);
    await a.until(new RegExp(`awake-${pid}`));
    expect(k.b.state()).toMatchObject({ sessions: 1, kept: 0, opened: 1 });
    await Promise.all([a.close(), page.close()]);
    await k.over();
  }, 60000);

  it("is one page's when two bring its secret at the same moment, and the other's only with a yes", async () => {
    const k = await kept();
    const a = await k.go();
    const { back } = await k.frame(a, "ready");
    const pid = await k.pid(a);
    await k.leave(a);
    const both = await Promise.all([k.go({ back: back as string }), k.go({ back: back as string })]);
    const [inside, outside] = both[0]!.refused ? [both[1]!, both[0]!] : [both[0]!, both[1]!];
    expect(await k.pid(inside)).toBe(pid);
    expect(inside.waited).toBe(false);
    // The second came while the first was being let in, or after it, when the secret was used up: never in by itself.
    if (outside.refused) expect(outside.refused).toMatch(/already answering a request/);
    else expect(outside.waited).toBe(true);
    const asked = k.questions.length;
    const after = await k.go({ back: back as string });
    expect(after.waited).toBe(true);
    expect(k.questions).toHaveLength(asked + 1);
    expect(k.questions.at(-1)).toMatchObject({ again: false, kept: 0 });
    expect(await k.pid(after)).not.toBe(pid);
    expect(k.alive(pid)).toBe(true);
    await Promise.all([inside, outside, after].map((x) => x.close()));
    await k.over();
  }, 60000);

  it("isn't lost with a secret that never arrived: they are asked, and choose it from the list", async () => {
    const k = await kept();
    const a = await k.go();
    const { back } = await k.frame(a, "ready");
    const pid = await k.pid(a);
    await k.leave(a);
    // Let in, and the page loaded again before it kept the new secret: all it has is the used one.
    const cut = await k.go({ back: back as string });
    await k.until(() => k.b.state().kept === 0);
    await k.leave(cut);
    const page = await k.go({ back: back as string });
    expect(page.waited).toBe(true);
    expect((await k.frame(page, "kept")).list).toEqual([{ place: 1, gone: expect.any(Number), left: expect.any(Number) }]);
    page.channel!.send('{"t":"take","place":1}');
    const { back: next } = await k.frame(page, "ready");
    expect(await k.pid(page)).toBe(pid);
    // From there on it is let back in as before.
    await k.leave(page);
    const again = await k.go({ back: next as string });
    expect(again.waited).toBe(false);
    expect(await k.pid(again)).toBe(pid);
    await again.close();
    await k.over();
  }, 60000);

  it("says how often and when its home came back, and is ended at the computer at once, with a page or without", async () => {
    const k = await kept();
    let a = await k.go();
    let { back } = await k.frame(a, "ready");
    const pid = await k.pid(a);
    expect(k.b.running()).toEqual([{ number: 1, label: "Terminal 1", returns: [] }]);
    const from = Date.now();
    for (let i = 0; i < 2; i++) {
      await k.leave(a);
      a = await k.go({ back: back as string });
      ({ back } = await k.frame(a, "ready"));
    }
    expect(k.said.at(-1)).toMatch(/without asking here \(2 times so far\)/);
    const [it1] = k.b.running();
    expect(it1!.returns).toHaveLength(2);
    expect(it1!.returns.every((at) => at >= from && at <= Date.now())).toBe(true);
    expect(it1).not.toHaveProperty("leftMs");
    // One a page is at: ended at once, and the page is told that it is over, so it doesn't offer to come back.
    expect(k.b.end(1)).toBe(true);
    expect(await k.frame(a, "exit")).toEqual({ t: "exit", code: 0 });
    await k.until(() => !k.alive(pid));
    expect(k.b.running()).toEqual([]);
    // One without a page, and there is no way back to it.
    const other = await k.go();
    const had = await k.frame(other, "ready");
    const two = await k.pid(other);
    await k.leave(other);
    expect(k.b.running()).toEqual([{ number: 2, label: "Terminal 1", leftMs: expect.any(Number), returns: [] }]);
    expect(k.b.end(2)).toBe(true);
    await k.until(() => !k.alive(two));
    const late = await k.go({ back: had.back as string });
    expect(late.waited).toBe(true);
    expect(k.questions.at(-1)).toMatchObject({ again: false, kept: 0 });
    await Promise.all([a.close(), late.close()]);
    await k.over();
  }, 60000);

  it("is listed on the computer's screen in words", () => {
    const at = new Date(2026, 11, 23, 20, 14).getTime();
    expect(describeRunning({ number: 3, label: "Terminal 1", returns: [at - 60_000, at] })).toBe("  3  Terminal 1: its page is there. Your home came back to it 2 times without asking here, last at 20:14. Type end 3 to end it now.");
    expect(describeRunning({ number: 4, label: "Terminal 2", leftMs: 29.6 * MIN, returns: [] })).toBe("  4  Terminal 2: no page, kept for 30 min more. Type end 4 to end it now.");
  });

  it("is let back in anew after each return, until its 12 hours are over", async () => {
    const k = await kept();
    let a = await k.go();
    let { back } = await k.frame(a, "ready");
    const pid = await k.pid(a);
    for (const at of [25, 50, 75]) {
      await k.leave(a);
      later(at * MIN);
      a = await k.go({ back: back as string });
      expect(a.waited).toBe(false);
      ({ back } = await k.frame(a, "ready"));
    }
    expect(await k.pid(a)).toBe(pid);
    expect(k.questions).toHaveLength(1);
    await a.close();
    await k.over();
    const short = await kept({ maxMs: 1500 });
    const b = await short.go();
    const had = await short.frame(b, "ready");
    await short.leave(b);
    const again = await short.go({ back: had.back as string }); // coming back gives the terminal no more time
    await short.frame(again, "ready");
    await short.until(() => short.b.state().sessions === 0);
    expect(short.said.at(-1)).toMatch(/had been open as long as a session may be/);
    await again.close();
    await short.over();
  }, 60000);

  it("is asked about for a world each time, its own too", async () => {
    const k = await kept();
    const a = await k.go({ world: WORLD });
    const { back } = await k.frame(a, "ready");
    const pid = await k.pid(a);
    await k.leave(a);
    const again = await k.go({ world: WORLD, back: back as string });
    expect(again.waited).toBe(true);
    expect(k.questions.at(-1)).toMatchObject({ world: WORLD, again: true });
    expect(await k.pid(again)).toBe(pid);
    const { back: next } = await k.frame(again, "ready");
    await k.leave(again);
    // Nor does the home get a world's by bringing what the world was given.
    const home = await k.go({ back: next as string });
    expect(home.waited).toBe(true);
    expect(k.questions.at(-1)).toMatchObject({ again: false, kept: 0 });
    expect(await k.pid(home)).not.toBe(pid);
    await home.close();
    await k.over();
  }, 60000);

  it("is all a home comes back to: when it ended meanwhile, nothing opens and nothing is offered", async () => {
    const k = await kept();
    const a = await k.go(), other = await k.go();
    const { back } = await k.frame(a, "ready");
    const [one, two] = [await k.pid(a), await k.pid(other)];
    await k.leave(a);
    await k.leave(other, 2);
    const coming = k.go({ back: back as string });
    while (k.b.state().busy !== "connecting") await new Promise((r) => setTimeout(r, 1));
    expect(k.b.end(k.b.kept().find((x) => x.label === "Terminal 1")!.number)).toBe(true);
    const page = await coming;
    await page.until((x) => x.channel!.readyState === "closed");
    expect(page.waited).toBe(false);
    expect(page.frames).toEqual([]);
    expect(page.text()).toBe("");
    await k.until(() => !k.alive(one));
    expect(k.alive(two)).toBe(true);
    expect(k.b.state()).toMatchObject({ sessions: 1, kept: 1, opened: 2 });
    expect(k.said.at(-1)).toMatch(/No terminal opened: what your home came back for isn't there any more/);
    await page.close();
    await k.over();
  }, 60000);

  it("is asked about again once the Bridge was started anew, and where nothing is kept", async () => {
    const same = key();
    const k = await kept({ key: same });
    const a = await k.go();
    const { back } = await k.frame(a, "ready");
    await k.leave(a);
    await k.over();
    const anew = await kept({ key: same, keepMs: 0 });
    const page = await anew.go({ back: back as string });
    expect(page.waited).toBe(true);
    expect(anew.questions).toMatchObject([{ again: false, kept: 0 }]);
    expect(await anew.frame(page, "ready")).not.toHaveProperty("back");
    await page.close();
    await anew.over();
  }, 60000);

  it("is offered to another device of the owner's, once the computer said yes; and never to a world", async () => {
    const k = await kept();
    const a = await k.go();
    const { back } = await k.frame(a, "ready");
    const pid = await k.pid(a);
    await k.leave(a);

    // A world has its own, even with what the home was given.
    const world = await k.go({ world: WORLD, back: back as string });
    expect(world.waited).toBe(true);
    expect(k.questions.at(-1)).toMatchObject({ world: WORLD, kept: 0, again: false });
    await k.frame(world, "ready");
    expect(await k.pid(world)).not.toBe(pid);
    world.channel!.send('{"t":"take","place":1}');

    const headset = await k.go();
    expect(k.questions.at(-1)).toMatchObject({ open: 2, kept: 1 });
    expect((await k.frame(headset, "kept")).list).toEqual([{ place: 1, gone: expect.any(Number), left: expect.any(Number) }]);
    headset.channel!.send('{"t":"take","place":3}'); // none there: the list again
    await headset.until((x) => x.frames.filter((f) => f.t === "kept").length === 2);
    headset.channel!.send('{"t":"take","place":1}');
    expect((await k.frame(headset, "ready")).past).toBeGreaterThan(0);
    await headset.until(new RegExp(`pid-${pid}`));

    // Another instead of the one that waits.
    await k.leave(headset);
    const fresh = await k.go();
    await k.frame(fresh, "kept");
    fresh.channel!.send('{"t":"take","place":0}');
    expect(await k.frame(fresh, "ready")).not.toHaveProperty("past");
    expect(await k.pid(fresh)).not.toBe(pid);
    expect(k.alive(pid)).toBe(true);
    await Promise.all([world.close(), fresh.close()]);
    await k.over();
  }, 60000);

  it("gives its place up before one with a page does, the longest gone first", async () => {
    const k = await kept({ maxSessions: 3 });
    const open = async (keep = true) => {
      const a = await k.go({ keep });
      if (a.frames.some((f) => f.t === "kept") || k.b.state().kept) {
        await a.until((x) => x.frames.some((f) => f.t === "kept" || f.t === "ready"));
        if (!a.frames.some((f) => f.t === "ready")) a.channel!.send('{"t":"take","place":0}');
      }
      await k.frame(a, "ready");
      return { a, pid: await k.pid(a) };
    };
    const [one, two, three] = [await open(), await open(), await open()];
    await k.leave(two.a);
    await k.leave(three.a, 2);
    const four = await open();
    expect(k.questions.at(-1)).toMatchObject({ open: 3, kept: 2, replaces: true });
    await k.until(() => !k.alive(two.pid));
    expect([one, three, four].map((x) => k.alive(x.pid))).toEqual([true, true, true]);
    await Promise.all([one.a.close(), four.a.close()]);
    await k.over();
  }, 60000);

  it("is taken over from a page that isn't missed yet: with a yes while that one still speaks, without one once it is silent", async () => {
    const k = await kept();
    const a = await k.go();
    const { back } = await k.frame(a, "ready");
    const pid = await k.pid(a);
    const again = await k.go({ back: back as string }); // a refresh, before the old page's end is noticed
    await k.frame(again, "ready");
    again.type("echo here-$$\n");
    await again.until(new RegExp(`here-${pid}`));
    expect(again.waited).toBe(true);
    expect(k.b.state()).toMatchObject({ sessions: 1, kept: 0 });
    await a.close();
    await new Promise((r) => setTimeout(r, 300));
    expect(k.alive(pid)).toBe(true);
    // A headset that slept: its connection still counts as there, and nothing came from it for 26 seconds.
    const { back: next } = await k.frame(again, "ready");
    later(26_000);
    const woke = await k.go({ back: next as string });
    expect(woke.waited).toBe(false);
    expect(await k.pid(woke)).toBe(pid);
    expect(k.b.state()).toMatchObject({ sessions: 1, kept: 0 });
    await again.close();
    await woke.close();
    await k.over();
  }, 60000);

  it("where terminals are lasting, whoever comes has the lowest one no page is at", async () => {
    const k = await kept({ lasting: true, command: (slot, world) => ["/bin/sh", "-c", `echo "<${lastingTerminal(slot, world)}>"; exec /bin/sh`] });
    const a = await k.go();
    await a.until(/<nswp-bridge-1>/);
    await k.leave(a);
    const headset = await k.go();
    await headset.until(/<nswp-bridge-1>/);
    expect(headset.frames.some((f) => f.t === "kept")).toBe(false);
    await headset.close();
    await k.over();
  }, 60000);

  it("a lasting one is ended for good only from the computer's own screen, and it says so where that failed", async () => {
    const ended: unknown[][] = [];
    let fails = false;
    const k = await kept({ lasting: true, keepMs: 1500, endLasting: (...what) => (ended.push(what), fails ? Promise.reject(new Error("no server")) : Promise.resolve()) });
    const a = await k.go();
    await k.frame(a, "ready");
    a.channel!.send('{"t":"end"}'); // the person closed the panel
    await k.until(() => k.b.state().sessions === 0);
    const b = await k.go();
    await k.frame(b, "ready");
    await k.leave(b);
    await k.until(() => k.said.some((l) => /nobody came back for it/.test(l)));
    expect(ended).toEqual([]);
    const c = await k.go();
    await k.frame(c, "ready");
    const d = await k.go({ world: WORLD });
    await k.frame(d, "ready");
    const [home, world] = k.b.running();
    expect(k.b.end(home!.number)).toBe(true);
    expect(ended).toEqual([[1, undefined]]);
    fails = true;
    expect(k.b.end(world!.number)).toBe(true);
    expect(ended[1]).toEqual([1, WORLD]);
    await k.until(() => k.said.some((l) => l.includes(`from the world ${WORLD}, may still run on by itself: no server.`)));
    await k.over();
  }, 60000);

  // A tmux of the test's own (-L), never the one of whoever runs it.
  it.skipIf(spawnSync("tmux", ["-V"]).status !== 0)("ends that very tmux session, with what runs in it, and no other", async () => {
    const mine = ["tmux", "-L", `nswp-test-${process.pid}`, "-f", "/dev/null"];
    const tmux = (...args: string[]) => spawnSync(mine[0]!, [...mine.slice(1), ...args], { encoding: "utf8" });
    try {
      for (const name of ["nswp-bridge-1", "nswp-bridge-11"]) expect(tmux("new-session", "-d", "-s", name, "sleep 600").status).toBe(0);
      const pid = Number(tmux("list-panes", "-t", "=nswp-bridge-1:", "-F", "#{pane_pid}").stdout);
      expect(pid).toBeGreaterThan(1);
      await endTmux("nswp-bridge-1", mine);
      expect(tmux("list-sessions", "-F", "#{session_name}").stdout.trim()).toBe("nswp-bridge-11");
      await vi.waitFor(() => expect(() => process.kill(pid, 0)).toThrow(), 5000);
      await expect(endTmux("nswp-bridge-1", mine)).rejects.toThrow(/can't find session/);
      expect(tmux("list-sessions", "-F", "#{session_name}").stdout.trim()).toBe("nswp-bridge-11");
    } finally {
      tmux("kill-server");
    }
  }, 20000);
});

describe("the last lines", () => {
  it("are the last ones, cut between lines, with what is still set said first", () => {
    const tail = new Tail(1000);
    tail.add(Buffer.from("\x1b[?1049h\x1b[?2004h\x1b[?25l\x1b[?25hfirst\n"));
    for (let i = 0; i < 400; i++) tail.add(Buffer.from(`line ${i} é\n`));
    const text = tail.read().toString();
    expect(text).toMatch(/^\x1b\[\?1049h\x1b\[\?2004h\x1b\[\?25hline \d+ é\n/);
    expect(text).toMatch(/line 399 é\n$/);
    expect(text.length).toBeLessThan(2200);
    expect(text).not.toContain("first");
  });

  it("are all of it while there is little, and forget what a reset undid", () => {
    const tail = new Tail(100);
    tail.add(Buffer.from("\x1b[?1hshort"));
    expect(tail.read().toString()).toBe("\x1b[?1hshort");
    tail.add(Buffer.from(`\x1bc\n${"x\n".repeat(150)}`));
    expect(tail.read().toString()).toMatch(/^x\n/);
    tail.clear();
    expect(tail.read().length).toBe(0);
  });
});

describe("anyone else", () => {
  const nothingOpened = async (a: Attempt, opened: number, askedBefore: number) => {
    expect(a.channel).toBeUndefined();
    expect(a.waited).toBe(false);
    expect(bridge.state().opened).toBe(opened);
    // And nobody at the computer was even bothered.
    expect(asked.length).toBe(askedBefore);
    await a.close();
  };

  it("a second key is refused, however well its grant is signed", async () => {
    const [opened, n] = [bridge.state().opened, asked.length];
    const a = await attempt({ signer: key() });
    expect(a.refused).toBe("This computer answers a different key.");
    await nothingOpened(a, opened, n);
  }, 20000);

  it("the Bridge's own key is refused too", async () => {
    const [opened, n] = [bridge.state().opened, asked.length];
    const a = await attempt({ signer: BRIDGE });
    expect(a.refused).toBeDefined();
    await nothingOpened(a, opened, n);
  }, 20000);

  it("a pass the owner signed for a world opens nothing", async () => {
    const [opened, n] = [bridge.state().opened, asked.length];
    const a = await attempt({ make: (session) => finalizeEvent(buildRoomPass({ session, origin: "https://world.example", ttlSec: 300 }), OWNER) });
    expect(a.refused).toBeDefined();
    await nothingOpened(a, opened, n);
  }, 20000);

  it("a grant for another computer opens nothing", async () => {
    const [opened, n] = [bridge.state().opened, asked.length];
    const a = await attempt({ make: (session) => finalizeEvent(buildBridgeGrant({ session, bridge: getPublicKey(key()) }), OWNER) });
    expect(a.refused).toBe("That was meant for a different computer.");
    await nothingOpened(a, opened, n);
  }, 20000);

  it("an old grant opens nothing", async () => {
    const [opened, n] = [bridge.state().opened, asked.length];
    const a = await attempt({ make: (session) => finalizeEvent(buildBridgeGrant({ session, bridge: bridgeKey, createdAt: Math.floor(Date.now() / 1000) - 400 }), OWNER) });
    expect(a.refused).toMatch(/too old/);
    await nothingOpened(a, opened, n);
  }, 20000);

  it("a grant overheard and sent again opens nothing: not by another key, and not by the same one", async () => {
    const session = key();
    const first = await attempt({ session });
    expect(first.refused).toBeUndefined();
    await first.until((x) => x.frames.some((f) => f.t === "ready"));
    first.type("exit\n");
    await first.until((x) => x.frames.some((f) => f.t === "exit"));
    await first.close();
    await idle();
    const [opened, n] = [bridge.state().opened, asked.length];
    const thief = await attempt({ send: first.grant });
    expect(thief.refused).toBeDefined();
    await nothingOpened(thief, opened, n);
    const again = await attempt({ session, send: first.grant });
    expect(again.refused).toMatch(/already used/);
    await nothingOpened(again, opened, n);
  }, 40000);

  it("learns nothing from the relay but two keys talking", () => {
    const text = JSON.stringify(relay.events);
    // What a relay holds is mostly sealed text, which is letters and digits at random: a short word of letters turns
    // up in it by chance (this test looked for "stty", four letters, and failed a gate run on 2026-11-23). So
    // each thing looked for has a character that sealed text and keys never have.
    const secrets = ["made-42", "stty size", "nswp:bridge", "nswp:session", "a=candidate", "the test computer"];
    for (const secret of secrets) {
      expect(secret, `"${secret}" could turn up by chance`).toMatch(/[^A-Za-z0-9+/]/);
      expect(text, secret).not.toContain(secret);
    }
    expect(relay.events.every((e) => e.kind === 27301)).toBe(true);
  });
});

describe("how often it asks, and how often it answers", () => {
  it("asks once, then not again for as long as it was told", async () => {
    const other = await startRelay();
    const k = key();
    const questions: AskAbout[] = [];
    const b = createBridge({ key: k, owner, relays: [other.url], command: ["/bin/sh"], iceServers: [], allowForSec: 3, ask: (q) => (questions.push(q), Promise.resolve(true)) });
    b.start();
    while (!b.state().relays) await new Promise((r) => setTimeout(r, 20));
    const go = async () => {
      const a = await attempt({ to: b.pubkey, on: other.url, make: (session) => finalizeEvent(buildBridgeGrant({ session, bridge: b.pubkey }), OWNER) });
      expect(a.refused).toBeUndefined();
      await a.until((x) => x.frames.some((f) => f.t === "ready"));
      a.type("exit\n");
      await a.until((x) => x.frames.some((f) => f.t === "exit"));
      await a.close();
      while (b.state().busy !== "no") await new Promise((r) => setTimeout(r, 20));
      return a;
    };
    expect((await go()).waited).toBe(true);
    expect((await go()).waited).toBe(false); // inside the three seconds: straight in
    expect(questions.length).toBe(1);
    // Still nobody but the owner, asked or not.
    const stranger = await attempt({ to: b.pubkey, on: other.url, make: (session) => finalizeEvent(buildBridgeGrant({ session, bridge: b.pubkey }), key()) });
    expect(stranger.refused).toBe("This computer answers a different key.");
    await stranger.close();
    await new Promise((r) => setTimeout(r, 3200));
    expect((await go()).waited).toBe(true);
    expect(questions.length).toBe(2);
    await b.stop();
    await other.close();
  }, 60000);

  it("answers a stranger once, however many times they ask", async () => {
    const other = await startRelay();
    // A stranger is answered once in a while (`strangerReplyMs`, a second by default). The while is made long here,
    // so that this asks what it means to ask: six requests inside one of them get one reply. With the default, a
    // machine busy enough to take over a second about it gave a second reply, rightly, and the test failed.
    const b = createBridge({ key: key(), owner, relays: [other.url], command: ["/bin/sh"], iceServers: [], ask: () => Promise.resolve(true), strangerReplyMs: 10 * 60_000 });
    b.start();
    while (!b.state().relays) await new Promise((r) => setTimeout(r, 20));
    const stranger = key();
    const first = await attempt({ to: b.pubkey, on: other.url, signer: stranger });
    expect(first.refused).toBeDefined();
    await first.close();
    await Promise.all([1, 2, 3, 4, 5].map(() => attempt({ to: b.pubkey, on: other.url, signer: stranger }).then((a) => a.close(), () => undefined)));
    expect(b.state().refused).toBe(6);
    // Six requests, one reply: the rest got silence.
    expect(other.events.filter((e) => e.pubkey === b.pubkey).length).toBe(1);
    await b.stop();
    await other.close();
  }, 40000);

  it("answers a stranger again once the while has passed", async () => {
    const other = await startRelay();
    // No while at all: every request is past it, so each is answered. The other side of the rule above.
    const b = createBridge({ key: key(), owner, relays: [other.url], command: ["/bin/sh"], iceServers: [], ask: () => Promise.resolve(true), strangerReplyMs: 0 });
    b.start();
    while (!b.state().relays) await new Promise((r) => setTimeout(r, 20));
    const stranger = key();
    for (let i = 0; i < 3; i++) {
      const a = await attempt({ to: b.pubkey, on: other.url, signer: stranger });
      expect(a.refused).toBeDefined();
      await a.close();
    }
    expect(other.events.filter((e) => e.pubkey === b.pubkey).length).toBe(3);
    await b.stop();
    await other.close();
  }, 40000);
});

describe("the program", () => {
  it("keeps its key to itself, remembers its owner, asks on its own screen, and won't change hands quietly", async () => {
    const dir = mkdtempSync(join(tmpdir(), "nswp-bridge-test-"));
    const run = (args: string[]) => spawn("npx", ["tsx", "packages/bridge/src/index.ts", "--dir", dir, "--relays", relay.url, "--command", "echo from-the-program; exit 0", ...args], { stdio: ["pipe", "pipe", "pipe"] });
    const child = run(["--owner", encodeNpub(owner)]);
    let out = "";
    child.stdout.on("data", (d: Buffer) => (out += d.toString()));
    child.stderr.on("data", (d: Buffer) => (out += d.toString()));
    const seen = async (what: RegExp, ms = 20000) => {
      const end = Date.now() + ms;
      while (!what.test(out)) {
        if (Date.now() > end) throw new Error(`the program never said ${what}: ${out}`);
        await new Promise((r) => setTimeout(r, 30));
      }
      return what.exec(out)!;
    };
    const link = await seen(/#bridge=(npub1[a-z0-9]+)/);
    // It says whether a home can find it.
    await seen(/Listening on 1 of 1 relays/);
    const its = decodeNpub(link[1]!);
    expect(out).toContain(`Answers only    ${encodeNpub(owner)}`);
    expect(out).toContain("It asks here before a terminal opens. Your home may come back to one it had within 30 min without asking.");
    // The key file: this user only, and not the key it printed.
    expect(statSync(join(dir, "bridge.key")).mode & 0o777).toBe(0o600);
    expect(out).not.toContain(readFileSync(join(dir, "bridge.key"), "utf8").trim());

    const going = attempt({ to: its, make: (session) => finalizeEvent(buildBridgeGrant({ session, bridge: its }), OWNER) });
    const code = await seen(/The code is (\d{4})\./);
    child.stdin.write("y\n");
    const a = await going;
    expect(a.refused).toBeUndefined();
    expect(code[1]).toBe(grantCode(a.grant.id));
    await a.until(/from-the-program/);
    await a.until((x) => x.frames.some((f) => f.t === "exit"));
    await a.close();
    await seen(/Terminal 1 closed/);

    // Anything but a yes is a no.
    const no = attempt({ to: its, make: (session) => finalizeEvent(buildBridgeGrant({ session, bridge: its }), OWNER) });
    await seen(/The code is \d{4}\.[^]*The code is \d{4}\./);
    child.stdin.write("sure, why not\n");
    expect((await no).refused).toMatch(/Nobody at the computer/);
    await (await no).close();
    child.kill("SIGTERM");
    await new Promise((r) => child.on("exit", r));

    // The same folder, another owner: it says whose it is and stops.
    const second = run(["--owner", encodeNpub(getPublicKey(key()))]);
    let said = "";
    second.stderr.on("data", (d: Buffer) => (said += d.toString()));
    const status = await new Promise((r) => second.on("exit", r));
    expect(status).toBe(1);
    expect(said).toContain(`already answers ${encodeNpub(owner)}`);

    // An example run as it was written is told so, and makes no settings.
    const fresh = mkdtempSync(join(tmpdir(), "nswp-bridge-test-"));
    const example = spawn("npx", ["tsx", "packages/bridge/src/index.ts", "--dir", fresh, "--owner", "npub1\u2026"], { stdio: ["pipe", "pipe", "pipe"] });
    let told = "";
    example.stderr.on("data", (d: Buffer) => (told += d.toString()));
    expect(await new Promise((r) => example.on("exit", r))).toBe(1);
    expect(told).toContain("is the example");
    expect(readdirSync(fresh)).toEqual([]);
  }, 90000);
});

describe("speaking to it", () => {
  /** Half a second of a tone, as the page sends it: 16-bit samples, 16,000 a second. */
  const tone = (seconds = 0.5) => {
    const pcm = Buffer.alloc(Math.round(seconds * 16000) * 2);
    for (let i = 0; i < pcm.length / 2; i++) pcm.writeInt16LE(Math.round(Math.sin(i / 6) * 9000), i * 2);
    return pcm;
  };
  /** Say something on the speech channel of an open terminal's connection, and wait for what comes back. */
  const say = (a: Attempt, pcm: Buffer, lang = "en") =>
    new Promise<Record<string, unknown>>((resolve, reject) => {
      const pc = (a as unknown as { pc: RTCPeerConnection }).pc;
      const ch = pc.createDataChannel("speech");
      const timer = setTimeout(() => reject(new Error("nothing came back on the speech channel")), 15000);
      ch.onMessage.subscribe((data) => {
        clearTimeout(timer);
        resolve(JSON.parse(String(data)) as Record<string, unknown>);
      });
      ch.stateChanged.subscribe((state) => {
        if (state === "closed") {
          clearTimeout(timer);
          resolve({ t: "closed" });
        }
        if (state !== "open") return;
        ch.send(JSON.stringify({ t: "begin", lang }));
        for (let i = 0; i < pcm.length; i += 16000) ch.send(pcm.subarray(i, i + 16000));
        ch.send(JSON.stringify({ t: "end" }));
      });
    });

  it("turns what was said into words on this computer, and tells a home it can", async () => {
    const other = await startRelay();
    const heard: { bytes: number; rate: number; lang: string }[] = [];
    const b = createBridge({
      key: key(),
      owner,
      relays: [other.url],
      command: ["/bin/sh"],
      iceServers: [],
      ask: () => Promise.resolve(true),
      // What a recogniser might hand back: line breaks, and something that would be a key.
      transcribe: async (pcm, o) => (heard.push({ bytes: pcm.length, ...o }), " list the files\r\nrm -rf ~\u001b[A "),
    });
    b.start();
    while (!b.state().relays) await new Promise((r) => setTimeout(r, 20));
    const a = await attempt({ to: b.pubkey, on: other.url, make: (session) => finalizeEvent(buildBridgeGrant({ session, bridge: b.pubkey }), OWNER) });
    await a.until((x) => x.frames.some((f) => f.t === "ready"));
    expect(a.frames.find((f) => f.t === "ready")).toMatchObject({ speech: true });
    const pcm = tone(1);
    // One line, and nothing in it that presses a key: speaking types, and never runs anything.
    expect(await say(a, pcm, "en-GB")).toEqual({ t: "text", text: "list the files rm -rf ~ [A" });
    expect(heard).toEqual([{ bytes: pcm.length, rate: 16000, lang: "en-GB" }]);
    // Too short to be anything is nothing, without waking the recogniser.
    expect(await say(a, tone(0.1))).toEqual({ t: "closed" }); // a second speech channel on one connection is not opened
    expect(heard.length).toBe(1);
    await a.close();
    await b.stop();
    await other.close();
  }, 40000);

  it("doesn't listen unless it was told to", async () => {
    const a = await attempt();
    await a.until((x) => x.frames.some((f) => f.t === "ready"));
    expect(a.frames.find((f) => f.t === "ready")).toMatchObject({ speech: false });
    expect(await say(a, tone())).toEqual({ t: "closed" });
    await a.close();
    await idle();
  }, 30000);

  it("hands the sound to any command, in a file only this user can read, and deletes it", async () => {
    const seen = join(mkdtempSync(join(tmpdir(), "nswp-bridge-test-")), "seen");
    // The command is given the file's path last. It notes the file's mode and size, and says some words.
    const ears = commandEars(`sh -c 'stat -c "%a %s" "$1" > ${seen}; echo "$1" >> ${seen}; echo "lang $NSWP_VOICE_LANG"' --`);
    const pcm = tone(1);
    expect((await ears(pcm, { rate: 16000, lang: "fr" })).trim()).toBe("lang fr");
    const [facts, path] = readFileSync(seen, "utf8").trim().split("\n");
    expect(facts).toBe(`600 ${pcm.length + 44}`);
    expect(() => statSync(path!)).toThrow(); // gone, with its folder
    expect(wav(pcm, 16000).subarray(0, 4).toString()).toBe("RIFF");
    await expect(commandEars("false")(pcm, { rate: 16000, lang: "en" })).rejects.toThrow();
  });

  it("keeps Whisper loaded and asks it each time, and says plainly when there is none", async () => {
    // A stand-in for Whisper: the same few calls, no model. The real one is the owner's to try.
    const dir = mkdtempSync(join(tmpdir(), "nswp-bridge-test-"));
    writeFileSync(join(dir, "whisper.py"), ["class _M:", "    def transcribe(self, audio, **k):", "        return {'text': ' heard %d samples in %s ' % (len(audio), k.get('language'))}", "def load_model(name):", "    return _M()", ""].join("\n"));
    const was = process.env.PYTHONPATH;
    process.env.PYTHONPATH = dir;
    const ears = whisperEars({ model: "small" });
    await ears.ready;
    expect((await ears.transcribe(tone(1), { rate: 16000, lang: "de-DE" })).trim()).toBe("heard 16000 samples in de");
    expect((await ears.transcribe(tone(0.5), { rate: 16000, lang: "en" })).trim()).toBe("heard 8000 samples in en");
    ears.close();
    // A model that only knows English is told nothing else.
    const english = whisperEars({ model: "base.en" });
    await english.ready;
    expect((await english.transcribe(tone(0.5), { rate: 16000, lang: "fr" })).trim()).toBe("heard 8000 samples in en");
    english.close();
    writeFileSync(join(dir, "whisper.py"), "raise ImportError('not here')\n");
    await expect(whisperEars({ model: "small" }).ready).rejects.toThrow(/Whisper isn't installed/);
    if (was === undefined) delete process.env.PYTHONPATH;
    else process.env.PYTHONPATH = was;
  }, 40000);
});

describe("a world the owner is building", () => {
  const WORLD = "http://127.0.0.1:5173";

  it("may open a terminal when this computer was told about it, is asked about by name, and may come back", async () => {
    const other = await startRelay();
    const questions: AskAbout[] = [];
    const said: string[] = [];
    const b = createBridge({ key: key(), owner, relays: [other.url], command: ["/bin/sh"], iceServers: [], worlds: [WORLD], log: (l) => said.push(l), ask: (q) => (questions.push(q), Promise.resolve(true)) });
    b.start();
    while (!b.state().relays) await new Promise((r) => setTimeout(r, 20));
    const session = key();
    const grant = finalizeEvent(buildWorldGrant({ session: getPublicKey(session), bridge: b.pubkey, world: `${WORLD}/` }), OWNER);
    const go = () => attempt({ to: b.pubkey, on: other.url, session, send: grant });

    const first = await go();
    expect(first.refused).toBeUndefined();
    await first.until((x) => x.frames.some((f) => f.t === "ready"));
    expect(questions[0]).toMatchObject({ world: WORLD, open: 0 });
    expect(said.some((l) => l.includes(`from the world ${WORLD}`))).toBe(true);
    first.type("echo in-the-world\n");
    await first.until(/in-the-world/);
    await first.close();
    while (b.state().busy !== "no") await new Promise((r) => setTimeout(r, 20));

    // A refresh: the same grant, the same key, a new connection. The computer is asked again, with new digits.
    const again = await go();
    expect(again.refused).toBeUndefined();
    await again.until((x) => x.frames.some((f) => f.t === "ready"));
    expect(questions.length).toBe(2);
    expect(questions[1]!.code).not.toBe(questions[0]!.code);
    await again.close();
    while (b.state().busy !== "no") await new Promise((r) => setTimeout(r, 20));

    // Somebody who overheard the grant has no use for it: they don't hold the key it names.
    const thief = await attempt({ to: b.pubkey, on: other.url, send: grant });
    expect(thief.refused).toBeDefined();
    expect(thief.waited).toBe(false);
    expect(questions.length).toBe(2);
    await thief.close();
    await b.stop();
    await other.close();
  }, 60000);

  it("has lasting terminals of its own: never the home's, never another world's, and its own again", async () => {
    const other = await startRelay();
    const NEXT = "http://127.0.0.1:5174";
    const b = createBridge({ key: key(), owner, relays: [other.url], iceServers: [], worlds: [WORLD, NEXT], command: (slot, world) => ["/bin/sh", "-c", `echo "<${lastingTerminal(slot, world)}>"; exec /bin/sh`], ask: () => Promise.resolve(true) });
    b.start();
    while (!b.state().relays) await new Promise((r) => setTimeout(r, 20));
    const open = async (world?: string) => {
      const a = await attempt({ to: b.pubkey, on: other.url, make: (session) => finalizeEvent(world ? buildWorldGrant({ session, bridge: b.pubkey, world }) : buildBridgeGrant({ session, bridge: b.pubkey }), OWNER) });
      expect(a.refused).toBeUndefined();
      await a.until(/<[^<>]+>/);
      return { a, name: /<([^<>]+)>/.exec(a.text())![1]! };
    };
    const shut = async (a: Attempt, left: number) => {
      await a.close();
      while (b.state().sessions !== left) await new Promise((r) => setTimeout(r, 20));
    };
    const home = await open();
    expect(home.name).toBe("nswp-bridge-1"); // as it always was: one that was running before is still the home's
    const one = await open(WORLD);
    const two = await open(NEXT);
    const second = await open(WORLD);
    expect(new Set([home.name, one.name, two.name, second.name]).size).toBe(4);
    // The home's is put away. The world opens again, and has its own, not the one that came free.
    await shut(home.a, 3);
    await shut(one.a, 2);
    const back = await open(WORLD);
    expect(back.name).toBe(one.name);
    // The home finds its own, though others are open.
    const homeAgain = await open();
    expect(homeAgain.name).toBe(home.name);
    for (const x of [two, second, back, homeAgain]) await x.a.close();
    await b.stop();
    await other.close();
  }, 60000);

  it("has a lasting terminal's name no other world and no home can have", () => {
    const worlds = [WORLD, "https://127.0.0.1:5173", "https://a-b.example", "https://a.b.example", `https://${"long".repeat(12)}1.example`, `https://${"long".repeat(12)}2.example`, "https://1"];
    const names = worlds.map((w) => lastingTerminal(1, w));
    expect(new Set([...names, lastingTerminal(1), lastingTerminal(11)]).size).toBe(worlds.length + 2);
    for (const n of names) expect(n).toMatch(/^nswp-bridge-world-[a-z0-9-]+-[0-9a-f]{16}-1$/); // nothing tmux would change
  });

  it("opens nothing on a computer that wasn't told about it, whoever signed", async () => {
    // The main Bridge of these tests was started with no worlds at all.
    const [opened, n] = [bridge.state().opened, asked.length];
    const a = await attempt({ make: (session) => finalizeEvent(buildWorldGrant({ session, bridge: bridgeKey, world: WORLD }), OWNER) });
    expect(a.refused).toMatch(/wasn't told about this world/);
    expect(a.waited).toBe(false);
    expect(bridge.state().opened).toBe(opened);
    expect(asked.length).toBe(n);
    await a.close();

    const other = await startRelay();
    const b = createBridge({ key: key(), owner, relays: [other.url], command: ["/bin/sh"], iceServers: [], strangerReplyMs: 0, worlds: [WORLD], ask: () => Promise.resolve(true) });
    b.start();
    while (!b.state().relays) await new Promise((r) => setTimeout(r, 20));
    // Another world; and the right world, signed by somebody else.
    const elsewhere = await attempt({ to: b.pubkey, on: other.url, make: (session) => finalizeEvent(buildWorldGrant({ session, bridge: b.pubkey, world: "https://other.example" }), OWNER) });
    expect(elsewhere.refused).toMatch(/wasn't told about this world/);
    const stranger = await attempt({ to: b.pubkey, on: other.url, make: (session) => finalizeEvent(buildWorldGrant({ session, bridge: b.pubkey, world: WORLD }), key()) });
    expect(stranger.refused).toBe("This computer answers a different key.");
    expect(b.state().opened).toBe(0);
    await elsewhere.close();
    await stranger.close();
    await b.stop();
    await other.close();
  }, 40000);

  it("being let in for a while is not the home being let in, nor another world", async () => {
    const other = await startRelay();
    const questions: AskAbout[] = [];
    const b = createBridge({ key: key(), owner, relays: [other.url], command: ["/bin/sh"], iceServers: [], worlds: [WORLD, "https://second.example"], allowForSec: 600, ask: (q) => (questions.push(q), Promise.resolve(true)) });
    b.start();
    while (!b.state().relays) await new Promise((r) => setTimeout(r, 20));
    const session = key();
    const grant = finalizeEvent(buildWorldGrant({ session: getPublicKey(session), bridge: b.pubkey, world: WORLD }), OWNER);
    const done = async (a: Attempt) => {
      expect(a.refused).toBeUndefined();
      await a.until((x) => x.frames.some((f) => f.t === "ready"));
      await a.close();
      while (b.state().busy !== "no") await new Promise((r) => setTimeout(r, 20));
      return a;
    };
    expect((await done(await attempt({ to: b.pubkey, on: other.url, session, send: grant }))).waited).toBe(true);
    // The same world again, inside the ten minutes: straight in. This is the refresh that mustn't break the flow.
    expect((await done(await attempt({ to: b.pubkey, on: other.url, session, send: grant }))).waited).toBe(false);
    // The home, and another world, are each asked about for themselves.
    expect((await done(await attempt({ to: b.pubkey, on: other.url, make: (s) => finalizeEvent(buildBridgeGrant({ session: s, bridge: b.pubkey }), OWNER) }))).waited).toBe(true);
    expect((await done(await attempt({ to: b.pubkey, on: other.url, make: (s) => finalizeEvent(buildWorldGrant({ session: s, bridge: b.pubkey, world: "https://second.example" }), OWNER) }))).waited).toBe(true);
    expect(questions.map((q) => q.world)).toEqual([WORLD, undefined, "https://second.example"]);
    await b.stop();
    await other.close();
  }, 60000);
});
