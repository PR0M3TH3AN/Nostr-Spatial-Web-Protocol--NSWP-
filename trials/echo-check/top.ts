// The Quest's page (trials/pages/echo-check/): a client page above a world in a frame. Handed: the client opens the
// microphone and hands the world its sound, the world playing the laptop's voice; so the microphone is in one page and
// the voices it must not hear back in another. Its own: the world opens the microphone and plays the voices itself, as
// today. The one question is whether the laptop hears its own voice come back.
import { VOICE } from "./shared.js";

const $ = (id: string) => document.getElementById(id)!;
const code = String(Math.floor(1000 + Math.random() * 9000));
const say = (words: string) => ($("status").textContent = words);
addEventListener("message", (e) => {
  if (e.data?.echo === "world") say(e.data.words);
});

async function start(mode: "handed" | "own"): Promise<void> {
  for (const b of document.querySelectorAll("button")) (b as HTMLButtonElement).disabled = true;
  $("code").textContent = code;
  $("shown").hidden = false;
  const frame = document.createElement("iframe");
  frame.title = "the world";
  frame.src = `world.html#code=${code}&mode=${mode}`;
  if (mode === "handed") {
    // A world of another origin, with no microphone: the sound is handed down.
    frame.setAttribute("sandbox", "allow-scripts");
    frame.allow = "autoplay";
    const stream = await navigator.mediaDevices.getUserMedia({ audio: VOICE });
    const track = stream.getAudioTracks()[0]!;
    const ready = new Promise<void>((ok) => addEventListener("message", (e) => e.source === frame.contentWindow && e.data?.echo === "ready" && ok()));
    $("world").append(frame);
    await ready;
    const ch = new MessageChannel();
    frame.contentWindow!.postMessage({ echo: "port" }, "*", [ch.port2]);
    const reader = new MediaStreamTrackProcessor({ track }).readable.getReader();
    for (;;) {
      const { value, done } = await reader.read();
      if (done || !value) break;
      const f = value.numberOfFrames;
      const c = value.numberOfChannels;
      const pcm = new Float32Array(f * c);
      for (let i = 0; i < c; i++) value.copyTo(pcm.subarray(i * f, (i + 1) * f), { planeIndex: i, format: "f32-planar" });
      ch.port1.postMessage({ rate: value.sampleRate, frames: f, channels: c, t: value.timestamp, pcm }, [pcm.buffer]);
      value.close();
    }
  } else {
    frame.allow = "microphone; autoplay";
    $("world").append(frame);
  }
}
$("handed").addEventListener("click", () => void start("handed").catch((err) => say(`Couldn't start: ${err instanceof Error ? err.message : String(err)}`)));
$("own").addEventListener("click", () => void start("own").catch((err) => say(`Couldn't start: ${err instanceof Error ? err.message : String(err)}`)));
