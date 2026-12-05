// The laptop's page (trials/pages/echo-check/talk.html): the second visitor, who talks, and listens for their own voice
// coming back from the Quest. It joins the room by the code the Quest shows, with its own microphone, and plays the
// Quest's voice; a meter shows when the Quest is heard at all.
import { meet, meter, VOICE } from "./shared.js";

const $ = (id: string) => document.getElementById(id)!;
const say = (words: string) => ($("status").textContent = words);
$("start").addEventListener("click", async () => {
  const code = ($("code") as HTMLInputElement).value.trim();
  if (!/^\d{4}$/.test(code)) return say("Type the four numbers the Quest shows.");
  ($("start") as HTMLButtonElement).disabled = true;
  try {
    const mic = (await navigator.mediaDevices.getUserMedia({ audio: VOICE })).getAudioTracks()[0]!;
    const session = await meet(code, mic, say);
    session.on("audio", (_member, stream) => {
      const heard = stream.getAudioTracks()[0];
      if (heard) meter(heard, (level) => (($("level") as HTMLMeterElement).value = level));
    });
  } catch (err) {
    say(`Couldn't start: ${err instanceof Error ? err.message : String(err)}`);
  }
});
