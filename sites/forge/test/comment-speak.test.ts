/** Hold, speak, let go (comment-speak.ts), over the kit's own Speak (packages/sdk/src/speech.ts) with a listener written here. */
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createVoice } from "../../../packages/sdk/src/speech.js";
import type { HeardEnd, HeardWords, Listener } from "../../../packages/sdk/src/listen.js";
import { holdToSpeak } from "../src/comment-speak.js";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

function hold(ends: HeardEnd) {
  const words: ((w: HeardWords) => void)[] = [];
  let sound = (_s: Int16Array) => {};
  const listener: Listener = {
    name: "this headset",
    stays: "here",
    ready: async () => ({ is: "yes" }),
    start: (o) => (words.push(o.onWords), { give() {}, cancel() {}, finish: () => o.onEnd(ends) }),
  };
  const voice = createVoice({ storage: null, headset: false, browser: Promise.resolve(null), mic: async (m) => ((sound = m.onSound), { close() {} }) });
  voice.add(listener);
  const done = vi.fn();
  const say = vi.fn();
  return { voice, words, done, say, start: () => holdToSpeak(voice, { say, done }), sound: () => sound(new Int16Array(16000).fill(9000)) };
}

it("gives the words of every pause as one, once, when it is let go", async () => {
  const h = hold({ is: "done" });
  const it1 = h.start();
  await vi.advanceTimersByTimeAsync(1);
  h.sound();
  h.words[0]!({ n: 0, text: "Taller,", settled: true, upTo: 8000 });
  h.words[0]!({ n: 1, text: "please.", settled: true, upTo: 16000 });
  expect(h.done).not.toHaveBeenCalled();
  it1.letGo();
  await vi.advanceTimersByTimeAsync(1000);
  expect(h.done.mock.calls).toEqual([["Taller, please.", ""]]);
  expect(h.voice.state).toBe("idle");
});

it("ends where the words don't come, and the next hold records anew", async () => {
  const h = hold({ is: "failed", why: "broken" });
  const it1 = h.start();
  await vi.advanceTimersByTimeAsync(1);
  h.sound();
  it1.letGo();
  await vi.advanceTimersByTimeAsync(1000);
  expect(h.done.mock.calls).toEqual([["", "The words didn't come. Hold and say it again."]]);
  expect(h.voice.state).toBe("idle");
  h.start();
  expect(h.voice.state).toBe("listening");
  h.voice.cancel();
});
