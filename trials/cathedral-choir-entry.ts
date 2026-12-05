// The page half of trials/cathedral-choir.mjs: twelve of the kit's stand-in voices (nswp-sdk/music) singing a held
// chord from where the Cathedral marks its twelve singers, through the kit's own room bus with the hall's echo, heard
// from a pew, rendered offline. Nothing is fetched and nothing is heard.
import { cleanAcoustics, type Reverb } from "@nswp/core";
import { createRoomBus } from "../packages/sdk/src/room-echo.js";
import { StandInVoice, formantsOf, midiHz } from "../packages/sdk/src/music-stand-in-voice.js";
import type { Acoustics } from "../packages/sdk/src/music-acoustics.js";
import world from "../sites/cathedral/world.json";

const RATE = 48_000;
/** The hall's own numbers for its stage, as agreed with the agents session (D234). */
const HALL: Acoustics = { reverbSeconds: 5, wet: 0.33, heardTo: 80 };
/** The twelve marks on the Cathedral's first two risers: [x, mouth height, z], a singer's mouth 1.5 m over the riser. */
const SINGERS: [number, number, number][] = [...[0, 1, 2, 3, 4, 5].map((i) => [-4.4 + i * 1.76, 1.8, -24.9] as [number, number, number]), ...[0, 1, 2, 3, 4, 5].map((i) => [-4.4 + i * 1.76, 2.1, -26.0] as [number, number, number])];
/** A held chord, a part to each three singers: sopranos and altos in front, tenors and basses behind. */
const PITCH = [67, 67, 67, 64, 64, 64, 60, 60, 60, 48, 48, 48];
const SING = { from: 0.5, to: 3.5 };

/** The rendered sound's level, in dB, over a stretch of seconds: both ears' mean square. */
function level(buf: AudioBuffer, from: number, to: number): number {
  let sum = 0;
  let n = 0;
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const d = buf.getChannelData(c);
    for (let i = Math.floor(from * RATE); i < Math.min(d.length, Math.floor(to * RATE)); i++) {
      sum += d[i]! * d[i]!;
      n++;
    }
  }
  return 10 * Math.log10(Math.max(sum / Math.max(n, 1), 1e-20));
}

/** The choir heard from (x, z), seated, facing the stage: in a room with this echo (or none), the voices carrying as `echo` says. */
async function heard(at: [number, number], reverb: Reverb | null, echo: boolean): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, Math.round((SING.to + 6) * RATE), RATE);
  const bus = createRoomBus(ctx, reverb);
  bus.output.connect(ctx.destination);
  const l = ctx.listener;
  l.positionX.value = at[0];
  l.positionY.value = 1.15;
  l.positionZ.value = at[1];
  l.forwardX.value = 0;
  l.forwardY.value = 0;
  l.forwardZ.value = -1;
  l.upX.value = 0;
  l.upY.value = 1;
  l.upZ.value = 0;
  // As Choir.start does: with the world's echo on, the voices carry twice as far.
  const carry: Acoustics = echo ? { ...HALL, heardTo: HALL.heardTo * 2 } : HALL;
  SINGERS.forEach(([x, y, z], i) => {
    const v = new StandInVoice(ctx, bus.input, { room: carry });
    v.at(x, y, z);
    v.play([{ start: SING.from, end: SING.to, hz: midiHz(PITCH[i]!), formants: formantsOf("a", 1) }], 0);
  });
  return ctx.startRendering();
}

(async () => {
  const nave = cleanAcoustics(world.acoustics).reverb;
  if (!nave) throw new Error("the Cathedral declares no echo");
  const pews: Record<string, [number, number]> = { "front pew": [-3.5, -6], "back pew": [-3.5, 16] };
  const out: Record<string, unknown> = { nave, hall: HALL };
  for (const [pew, at] of Object.entries(pews)) {
    for (const echo of [false, true]) {
      const dry = await heard(at, null, echo);
      const wet = await heard(at, nave, echo);
      const direct = level(dry, SING.from + 0.5, SING.to - 0.2);
      const total = level(wet, SING.from + 0.5, SING.to - 0.2);
      // What the hall adds while they sing: the energy beyond the direct sound.
      const hallDb = 10 * Math.log10(Math.max(10 ** (total / 10) - 10 ** (direct / 10), 1e-20));
      out[`${pew}, echo ${echo ? "on" : "off"}`] = {
        metres: Math.round(Math.hypot(at[0], at[1] + 25.45) * 10) / 10,
        direct: Math.round(direct * 10) / 10,
        withTheHall: Math.round(total * 10) / 10,
        theHallAlone: Math.round(hallDb * 10) / 10,
        // How much louder the hall is than the voices at this pew (positive: more hall than voice).
        hallOverVoice: Math.round((hallDb - direct) * 10) / 10,
        // After they stop: a second and three seconds on, against while they sang.
        oneSecondAfter: Math.round((level(wet, SING.to + 0.8, SING.to + 1.2) - total) * 10) / 10,
        threeSecondsAfter: Math.round((level(wet, SING.to + 2.8, SING.to + 3.2) - total) * 10) / 10,
      };
    }
  }
  (window as unknown as { __cathedralChoir: unknown }).__cathedralChoir = out;
})();
