// The echo check's shared part (trials/pages/echo-check/): a room the Quest and the laptop meet in, by a code, on the
// kit's own rooms (nswp-sdk `room`, public relays, peer to peer), and the voices in it played.
import { room, type RoomSession } from "nswp-sdk";

/** The address the room's topic is made from: no page is there, it only names where these two meet. */
export const ECHO_WORLD = "https://echo-check.bitblocks.test/";

/** Into the room by its code, with a microphone track (or none), every other member's voice played here. */
export async function meet(code: string, mic: MediaStreamTrack | null, tell: (words: string) => void): Promise<RoomSession> {
  const session = await room.join({ name: `echo-${code}`, world: ECHO_WORLD });
  await session.setMicrophone(mic);
  const playing = new Map<string, HTMLAudioElement>();
  session.on("audio", (member, stream) => {
    const was = playing.get(member.pubkey);
    if (was) was.srcObject = null;
    const el = new Audio();
    el.srcObject = stream;
    void el.play().catch(() => tell("The browser didn't let the voices play: press anywhere on this page."));
    playing.set(member.pubkey, el);
  });
  const count = () => tell(session.members.length === 0 ? "In the room, waiting for the other device." : `In the room with ${session.members.length} other${session.members.length === 1 ? "" : "s"}.`);
  session.on("member", count);
  session.on("leave", count);
  session.on("status", count);
  count();
  return session;
}

/** How loud a track is now, from 0 to 1, for a meter. */
export function meter(track: MediaStreamTrack, show: (level: number) => void): () => void {
  const ctx = new AudioContext();
  const an = ctx.createAnalyser();
  ctx.createMediaStreamSource(new MediaStream([track])).connect(an);
  const d = new Float32Array(an.fftSize);
  const id = setInterval(() => {
    an.getFloatTimeDomainData(d);
    let s = 0;
    for (const x of d) s += x * x;
    show(Math.min(1, Math.sqrt(s / d.length) * 4));
  }, 100);
  return () => {
    clearInterval(id);
    void ctx.close();
  };
}

/** What the microphone is asked for: as a real client and a world ask for it, the browser's echo canceller on. */
export const VOICE: MediaTrackConstraints = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
