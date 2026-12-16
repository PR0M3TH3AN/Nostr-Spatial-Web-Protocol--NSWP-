import { afterEach, expect, it, vi } from "vitest";
import { commentVoice, openNativeDictation } from "../src/comment-voice.js";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function setup(available = async () => "available") {
  vi.useFakeTimers();
  const sessions: Mic[] = [];
  class Mic {
    static available = available;
    start() {
      sessions.push(this);
    }
    abort = vi.fn();
    stop = vi.fn();
    onend!: () => void;
    onresult!: (event: unknown) => void;
    respond() {
      const words = Object.assign([{ transcript: "  Turn\n  left. " }], { isFinal: true });
      this.onresult({ results: [words] });
    }
  }
  vi.stubGlobal("SpeechRecognition", Mic);
  const voice = commentVoice();
  const messages = { say: vi.fn(), onText: vi.fn() };
  return { voice, sessions, ...messages, toggle: () => voice.toggle(messages) };
}

it("returns the first final line immediately, without waiting for browser end", async () => {
  const { voice, sessions, toggle, onText } = setup();
  await vi.advanceTimersByTimeAsync(0);
  toggle();
  const mic = sessions[0];
  expect(mic).toMatchObject({ processLocally: true, continuous: false });
  mic.respond();
  expect(voice.state).toBe("idle");
  expect(onText).toHaveBeenCalledWith("Turn left.");
  expect(mic.stop).toHaveBeenCalledOnce();
  expect(mic.abort).not.toHaveBeenCalled();
  mic.respond();
  mic.onend();
  expect(onText).toHaveBeenCalledOnce();
});

it("requires explicit consent even when browser capability detection hangs", async () => {
  const { voice, sessions, toggle, say } = setup(() => new Promise<string>(() => {}));
  await vi.advanceTimersByTimeAsync(1200);
  toggle();
  expect(voice.state).toBe("asking");
  expect(say).toHaveBeenCalledWith(expect.stringMatching(/may send your voice/));
  expect(sessions).toHaveLength(0);
  toggle();
  expect(sessions).toHaveLength(1);
  voice.cancel();
});

it("bounds listening and transcription, and ignores results after timeout or cancellation", async () => {
  const { voice, sessions, toggle, onText, say } = setup();
  await vi.advanceTimersByTimeAsync(0);
  toggle();
  await vi.advanceTimersByTimeAsync(15000);
  expect(sessions[0].stop).toHaveBeenCalledOnce();
  await vi.advanceTimersByTimeAsync(4000);
  expect(sessions[0].abort).toHaveBeenCalledOnce();
  expect(say).toHaveBeenCalledWith(expect.stringMatching(/No transcript/));
  expect(voice.state).toBe("idle");
  toggle();
  voice.cancel();
  expect(sessions[1].abort).toHaveBeenCalledOnce();
  toggle();
  for (const stale of sessions.slice(0, 2)) {
    stale.respond();
    stale.onend();
  }
  expect(onText).not.toHaveBeenCalled();
  expect(voice.state).toBe("listening");
  toggle();
  expect(voice.state).toBe("working");
  sessions[2].respond();
  expect(onText).toHaveBeenCalledOnce();
  expect(sessions[2].abort).not.toHaveBeenCalled();
  expect(sessions[2].stop).toHaveBeenCalledOnce();
});

it("only passes text to the original headset panel and accepts one reply from it", () => {
  vi.useFakeTimers();
  vi.stubGlobal("location", new URL("https://forge.test/"));
  const child = { postMessage: vi.fn(), close: vi.fn(), closed: false };
  const host = Object.assign(new EventTarget(), { open: vi.fn((_url: string) => child) });
  vi.stubGlobal("window", host);
  const done = vi.fn();
  vi.stubGlobal("nswp", { can: () => false });
  expect(openNativeDictation("Draft", done)).toBeNull();
  expect(host.open).not.toHaveBeenCalled();
  vi.stubGlobal("nswp", { can: (name: string) => name === "windows" });
  const cancel = openNativeDictation("Draft", done);
  const url = String(host.open.mock.calls[0][0]);
  expect(url).not.toContain("Draft");
  const id = url.split("#")[1];
  const send = (action: string, origin = location.origin, source: object = child, nonce = id) =>
    host.dispatchEvent(
      Object.assign(new Event("message"), { origin, source, data: { action, id: nonce, text: " New\nmessage " } }),
    );
  send("ready", "https://other.test");
  send("ready", location.origin, {});
  send("ready", location.origin, child, "different");
  expect(child.postMessage).not.toHaveBeenCalled();
  send("use");
  expect(done).not.toHaveBeenCalled();
  send("ready");
  expect(child.postMessage).toHaveBeenCalledWith({ action: "edit", id, text: "Draft" }, location.origin);
  send("use", "https://other.test");
  expect(done).not.toHaveBeenCalled();
  send("use");
  send("use");
  expect(done).toHaveBeenCalledWith("New message");
  expect(done).toHaveBeenCalledOnce();
  cancel?.();
  expect(child.close).toHaveBeenCalledOnce();
});
