// The world in the frame (trials/pages/echo-check/world.html): it joins the room and plays the laptop's voice. Handed
// (`#mode=handed`), it is a sandboxed frame with no microphone of its own: the page above hands it the sound, sample by
// sample, and it sends that as its microphone, as a world would under the planned design (docs/plans: the microphone
// is the client's). Its own (`#mode=own`), it opens the microphone itself, as every world does today.
import { meet, VOICE } from "./shared.js";

const hash = new URLSearchParams(location.hash.slice(1));
const code = hash.get("code") ?? "";
const mode = hash.get("mode") === "own" ? "own" : "handed";
const tell = (words: string) => parent.postMessage({ echo: "world", words }, "*");

async function handed(): Promise<MediaStreamTrack> {
  const port = await new Promise<MessagePort>((ok) => {
    addEventListener("message", (e) => {
      if (e.source === parent && e.data?.echo === "port" && e.ports[0]) ok(e.ports[0]);
    });
    parent.postMessage({ echo: "ready" }, "*");
  });
  const track = new MediaStreamTrackGenerator({ kind: "audio" });
  const writer = track.writable.getWriter();
  port.onmessage = (m) => {
    const d = m.data as { rate: number; frames: number; channels: number; t: number; pcm: Float32Array };
    void writer.write(new AudioData({ format: "f32-planar", sampleRate: d.rate, numberOfFrames: d.frames, numberOfChannels: d.channels, timestamp: d.t, data: d.pcm })).catch(() => {});
  };
  return track;
}

(async () => {
  const mic = mode === "own" ? (await navigator.mediaDevices.getUserMedia({ audio: VOICE })).getAudioTracks()[0]! : await handed();
  tell(mode === "own" ? "The world opened the microphone itself." : "The world has the sound handed to it, and no microphone of its own.");
  await meet(code, mic, tell);
})().catch((err) => tell(`The world couldn't join: ${err instanceof Error ? err.message : String(err)}`));
