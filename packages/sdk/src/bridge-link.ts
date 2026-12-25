/**
 * The home's end of the Bridge (browser/bridge.md): ask one computer for a
 * terminal, on its owner's say-so.
 *
 * A throwaway session key is made for the one connection. The owner's signer
 * signs a grant for it. The request goes to the Bridge as an encrypted note
 * through relays, and the terminal itself runs over a direct connection.
 * Nothing here holds the owner's key, and nothing a relay carries can be read.
 */
import {
  BRIDGE_GRANT_KIND,
  BRIDGE_LIMITS,
  bridgeTopic,
  buildBridgeGrant,
  buildBridgeSignal,
  cleanSize,
  getPublicKey,
  grantCode,
  isPublicKey,
  openBridgeSignal,
  parseBridgeControl,
  parseSpeechControl,
  ROOM_SIGNAL_KIND,
  verifyEvent,
  type EventTemplate,
  type KeptTerminal,
  type NostrEvent,
} from "@nswp/core";

export type BridgeStatus =
  /** The owner's signer is being asked for a grant. */
  | { at: "signing" }
  /** The request is out. `code` is what the computer will show if it asks. */
  | { at: "finding"; code: string }
  /** Someone at the computer is being asked. */
  | { at: "asking"; code: string }
  | { at: "connecting" }
  /** The computer said yes, and programs of theirs run on there without a page. `take` one up, or open another. */
  | { at: "kept"; list: KeptTerminal[] }
  /** `speech` says whether that computer will turn what is said into text. `again`: it is a program taken up again. */
  | { at: "open"; name: string; speech: boolean; again?: true; keptSec?: number }
  /** The program ended. */
  | { at: "ended"; code: number }
  /** It never opened, or stopped. `why` can be shown as it is. `keptSec`: what was running goes on for that long. */
  | { at: "closed"; why: string; keptSec?: number };

export interface BridgeLinkOptions {
  /** The Bridge's public key, as 64 hex characters. */
  bridge: string;
  relays: string[];
  /** The owner's signer, in their home. It is asked for one thing: the grant. */
  sign?(template: EventTemplate): Promise<NostrEvent>;
  /** The owner's public key, so a grant signed by anyone else is never sent. */
  owner?: string;
  /**
   * Or, in a world the owner is building: the world grant their home signed
   * for this world, and the throwaway key it names. There is no signer in a
   * world, and this is used as it is for every connection until it expires.
   */
  held?: { grant: NostrEvent; sessionKey: Uint8Array };
  cols: number;
  rows: number;
  /** What `onBack` gave the last time, to take up the program that was running then. */
  back?: string;
  /**
   * What takes this program up again, for `back`: new each time, and null once there is nothing to come back to. Keep
   * it for this tab and this account alone, never in a log, a link or a report, and forget it when they sign out.
   */
  onBack?(back: string | null): void;
  onStatus(status: BridgeStatus): void;
  /** What the terminal wrote. `past`: before this page was there, so it is only to be shown, and nothing in it answered. */
  onData(bytes: Uint8Array, past: boolean): void;
  iceServers?: RTCIceServer[];
  /** How long to wait for the computer to answer at all. */
  answerMs?: number;
}

export interface BridgeLink {
  readonly status: BridgeStatus;
  /** Keys typed. Nothing is sent until the terminal is open. */
  send(bytes: string | Uint8Array): void;
  resize(cols: number, rows: number): void;
  /**
   * Send what a microphone heard (16-bit samples, 16,000 a second, one
   * channel) to the computer, and get the words back. It goes over this
   * connection and nowhere else. Rejects, with words for the visitor, where
   * the computer doesn't listen or couldn't make it out.
   */
  transcribe(pcm: Int16Array, lang: string): Promise<string>;
  /** Where the status is `kept`: take up the one at this place, or 0 for another. */
  take(place: number): void;
  /** Put it away by the person's own press: its program is ended now. */
  close(): void;
  /** Hang up because the page goes. The computer keeps the program for a while. */
  leave(): void;
}

const DEFAULT_ICE: RTCIceServer[] = [{ urls: ["stun:stun.cloudflare.com:3478", "stun:stun.l.google.com:19302"] }];
const encoder = new TextEncoder();
/** Something that went wrong, in words meant for the visitor. */
class Said extends Error {}

export function openBridgeLink(o: BridgeLinkOptions): BridgeLink {
  let status: BridgeStatus = { at: "signing" };
  let over = false;
  let pc: RTCPeerConnection | null = null;
  let channel: RTCDataChannel | null = null;
  let ears: RTCDataChannel | null = null;
  let heard: { resolve(text: string): void; reject(e: Error): void; timer: ReturnType<typeof setTimeout> } | null = null;
  let keptSec: number | undefined;
  let past = 0;
  let size = cleanSize(o.cols, o.rows) ?? { cols: 80, rows: 24 };
  const sockets: WebSocket[] = [];
  const timers: ReturnType<typeof setTimeout>[] = [];
  const set = (next: BridgeStatus) => {
    status = next;
    o.onStatus(next);
  };
  const hangUp = () => {
    for (const t of timers.splice(0)) clearTimeout(t); // a timeout and an interval are stopped the same way
    for (const ws of sockets) ws.close();
    sockets.length = 0;
  };
  const end = (next: BridgeStatus, press = false) => {
    if (over) return;
    over = true;
    hangUp();
    if (next.at === "closed" && !press && status.at === "open" && keptSec) next = { ...next, keptSec };
    try {
      if (press && channel?.readyState === "open") channel.send('{"t":"end"}');
      channel?.close();
      // What was just said has to leave first.
      if (press) setTimeout(() => pc?.close(), 500);
      else pc?.close();
    } catch {
      /* already gone */
    }
    set(next);
  };

  void (async () => {
    // A throwaway key for this one connection.
    const sessionKey = o.held?.sessionKey ?? crypto.getRandomValues(new Uint8Array(32));
    const session = getPublicKey(sessionKey);
    if (!isPublicKey(o.bridge)) throw new Said("That isn't a computer's key. Forget this computer and add it again from the link its Bridge prints.");
    let grant: NostrEvent;
    if (o.held) grant = o.held.grant;
    else {
      if (!o.sign || !o.owner) throw new Said("Nothing here can ask your computer.");
      try {
        grant = await o.sign(buildBridgeGrant({ session, bridge: o.bridge }));
      } catch {
        throw new Said("Your key didn't sign the request. Check you are still signed in, then press here to try again.");
      }
      // Send only what was asked for, signed by the one who was asked.
      if (!verifyEvent(grant) || grant.pubkey !== o.owner || grant.kind !== BRIDGE_GRANT_KIND) throw new Said("Your key didn't sign the request as it was, so it wasn't sent.");
    }
    if (over) return;

    pc = new RTCPeerConnection({ iceServers: o.iceServers ?? DEFAULT_ICE });
    const ch = pc.createDataChannel("term", { ordered: true });
    channel = ch;
    ch.binaryType = "arraybuffer";
    ch.onopen = () => {
      hangUp(); // the relays have done their part
      ch.send(JSON.stringify({ t: "size", ...size, keep: true }));
      // Say "still here" every few seconds, so a computer whose home has gone doesn't keep a terminal open for nobody.
      timers.push(setInterval(() => ch.readyState === "open" && ch.send('{"t":"here"}'), 10_000));
    };
    ch.onmessage = (e) => {
      if (over) return;
      if (typeof e.data === "string") {
        const said = parseBridgeControl(e.data);
        if (said?.t === "kept") {
          o.onBack?.(null); // what this page had is not among them for it: it was asked about like any other
          set({ at: "kept", list: said.list });
        }
        if (said?.t === "ready") {
          keptSec = said.back ? said.keptSec : undefined;
          past = said.past ?? 0;
          o.onBack?.(said.back ?? null);
          set({ at: "open", name: said.name, speech: said.speech, ...(said.past === undefined ? {} : { again: true as const }), ...(keptSec ? { keptSec } : {}) });
        }
        if (said?.t === "exit") {
          o.onBack?.(null);
          end({ at: "ended", code: said.code });
        }
        return;
      }
      const bytes = new Uint8Array(e.data as ArrayBuffer);
      if (bytes.length > BRIDGE_LIMITS.frameBytes) return;
      const before = Math.min(past, bytes.length);
      past -= before;
      if (before) o.onData(before === bytes.length ? bytes : bytes.slice(0, before), true);
      if (before < bytes.length) o.onData(before ? bytes.slice(before) : bytes, false);
    };
    ch.onclose = () => end({ at: "closed", why: "The connection to your computer closed." });
    pc.onconnectionstatechange = () => {
      if (pc?.connectionState === "failed") end({ at: "closed", why: "Your computer answered, but the two couldn't connect directly. They may need to be on the same network." });
    };
    await pc.setLocalDescription(await pc.createOffer());
    if (pc.iceGatheringState !== "complete") {
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, 3000);
        pc!.addEventListener("icegatheringstatechange", () => {
          if (pc!.iceGatheringState === "complete") {
            clearTimeout(timer);
            resolve();
          }
        });
      });
    }
    if (over) return;

    const open = buildBridgeSignal(o.bridge, sessionKey, o.bridge, { t: "open", grant, sdp: pc.localDescription!.sdp, ...(o.back ? { back: o.back } : {}) });
    // The four digits: from the grant, or for a world from this very request, because its grant is used many times.
    const code = grantCode(o.held ? open.id : grant.id);
    const seen = new Set<string>();
    const onNote = (raw: unknown) => {
      const note = openBridgeSignal(raw, sessionKey, o.bridge);
      // Only the Bridge, only about this request, and each note once.
      if (!note || note.from !== o.bridge || note.re !== open.id || seen.has(note.id) || over) return;
      seen.add(note.id);
      const m = note.message;
      if (m.t === "wait") {
        if (status.at === "finding") set({ at: "asking", code });
        // Someone has a minute to say yes at the computer, and a little over.
        timers.push(setTimeout(() => status.at === "asking" && end({ at: "closed", why: "Nobody at the computer said yes." }), 75_000));
      } else if (m.t === "refused") end({ at: "closed", why: m.why || "Your computer said no." });
      else if (m.t === "answer" && pc?.signalingState === "have-local-offer") {
        set({ at: "connecting" });
        void pc.setRemoteDescription({ type: "answer", sdp: m.sdp }).catch(() => end({ at: "closed", why: "Your computer's answer couldn't be used." }));
        timers.push(setTimeout(() => status.at === "connecting" && end({ at: "closed", why: "Your computer answered, but the two couldn't connect directly. They may need to be on the same network." }), 25_000));
      }
    };
    set({ at: "finding", code });
    let reached = 0;
    for (const url of o.relays) {
      let ws: WebSocket;
      try {
        ws = new WebSocket(url);
      } catch {
        continue;
      }
      sockets.push(ws);
      ws.onopen = () => {
        reached++;
        ws.send(JSON.stringify(["REQ", "bridge", { kinds: [ROOM_SIGNAL_KIND], authors: [o.bridge], "#x": [bridgeTopic(o.bridge)], "#p": [session], since: Math.floor(Date.now() / 1000) - 5 }]));
        ws.send(JSON.stringify(["EVENT", open]));
      };
      ws.onmessage = (msg) => {
        try {
          const data = JSON.parse(String(msg.data)) as unknown[];
          if (Array.isArray(data) && data[0] === "EVENT" && data[1] === "bridge") onNote(data[2]);
        } catch {
          /* not for us */
        }
      };
    }
    timers.push(
      setTimeout(() => {
        if (status.at === "finding") end({ at: "closed", why: reached ? "Your computer didn't answer. Is the Bridge running on it?" : "No relay could be reached, so your computer couldn't be asked." });
      }, o.answerMs ?? 20_000),
    );
    // Only words written here are shown. What a library says when it fails is for a developer, not for a panel.
  })().catch((e: unknown) => end({ at: "closed", why: e instanceof Said ? e.message : "The request couldn't be made. Is this computer's key the one its Bridge printed?" }));

  return {
    get status() {
      return status;
    },
    send(bytes) {
      if (over || status.at !== "open" || channel?.readyState !== "open") return;
      const data = typeof bytes === "string" ? encoder.encode(bytes) : bytes;
      // A long paste goes in pieces no larger than a frame may be.
      for (let i = 0; i < data.length; i += 16384) channel.send(data.slice(i, i + 16384));
    },
    resize(cols, rows) {
      const next = cleanSize(cols, rows);
      if (!next) return;
      size = next;
      if (!over && channel?.readyState === "open") channel.send(JSON.stringify({ t: "size", ...size }));
    },
    transcribe(pcm, lang) {
      return new Promise<string>((resolve, reject) => {
        if (over || status.at !== "open" || !pc) return reject(new Error("The terminal isn't open."));
        if (!status.speech) return reject(new Error("Your computer isn't set to listen. Start its Bridge with --voice."));
        if (heard) return reject(new Error("Still working out the last thing you said."));
        const seconds = pcm.length / BRIDGE_LIMITS.speechRate;
        if (seconds > BRIDGE_LIMITS.speechSeconds) return reject(new Error(`That was more than ${BRIDGE_LIMITS.speechSeconds} seconds. Say it in shorter pieces.`));
        // A channel of its own beside the terminal's, opened the first time something is said.
        if (!ears) {
          ears = pc.createDataChannel("speech", { ordered: true });
          ears.onmessage = (e) => {
            const said = typeof e.data === "string" ? parseSpeechControl(e.data) : null;
            const waiting = heard;
            if (!waiting || (said?.t !== "text" && said?.t !== "sorry")) return;
            heard = null;
            clearTimeout(waiting.timer);
            if (said.t === "text") waiting.resolve(said.text);
            else waiting.reject(new Error(said.why || "Your computer couldn't make that out."));
          };
          ears.onclose = () => {
            ears = null;
            const waiting = heard;
            heard = null;
            if (waiting) {
              clearTimeout(waiting.timer);
              waiting.reject(new Error("Your computer stopped listening."));
            }
          };
        }
        const ch = ears;
        heard = { resolve, reject, timer: setTimeout(() => heard && (heard.reject(new Error("Your computer took too long over that.")), (heard = null)), 120_000) };
        const go = () => {
          ch.send(JSON.stringify({ t: "begin", lang }));
          const bytes = new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength);
          for (let i = 0; i < bytes.length; i += 16384) ch.send(bytes.slice(i, i + 16384));
          ch.send(JSON.stringify({ t: "end" }));
        };
        if (ch.readyState === "open") go();
        else ch.addEventListener("open", go, { once: true });
      });
    },
    take(place) {
      if (!over && status.at === "kept" && channel?.readyState === "open") channel.send(JSON.stringify({ t: "take", place }));
    },
    close() {
      if (!over) o.onBack?.(null);
      end({ at: "closed", why: "You closed it." }, true);
    },
    leave: () => end({ at: "closed", why: "The page was left." }),
  };
}
