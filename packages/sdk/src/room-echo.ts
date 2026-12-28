/**
 * The room a world's sounds are heard in (core `acoustics.ts`): one bus that everything of the place passes through on
 * its way out, its cues, its music and the voices of the people in it, with the world's echo added where it has one.
 *
 *   input ─┬─ dry ─────────────────────────────────┬─ output
 *          └─ predelay ─ echo ─ dull ─ wet ─ (on) ──┘
 *
 * The echo is the room's made answer to a clap played through a convolver ("room"), or, more cheaply, four delays
 * that feed each other ("network": each into itself and, through one shared sum at minus a half, into all four, a
 * Householder mixing that keeps their energy). Without a reverb the bus is a plain wire: nothing
 * else is made, and nothing costs anything. The visitor's own levels are set before it, and "Room echo" off takes the
 * echo away whatever the world says.
 */
import { roomImpulse, roomImpulseFor, type Reverb } from "@nswp/core";

export interface RoomBus {
  /** Where the place's sounds go in. */
  readonly input: GainNode;
  /** What comes out: the sound, and the room's echo of it. */
  readonly output: GainNode;
  /** The room's echo now, or null for a dry room. */
  readonly reverb: Reverb | null;
  /** Make the room answer this way, or not at all (null). The echo already ringing fades out first. */
  set(reverb: Reverb | null): void;
  /** The same, with `turn` awaited between its pieces: a tenth of a second's work and more on a slow device. */
  setInTurns(reverb: Reverb | null, turn: () => Promise<void>): Promise<void>;
  /** The visitor's "Room echo": off takes the echo away, whatever the world says. */
  setHeard(on: boolean): void;
  readonly heard: boolean;
  dispose(): void;
}

/** A low pass flat to its corner, in the decibels Web Audio reads a low pass's Q in. */
const BUTTERWORTH_DB = -3.0103;

/** The four delays of the cheaper network, in seconds: far enough apart that none lines up with another. */
const NETWORK_DELAYS = [0.0297, 0.0371, 0.0411, 0.0437] as const;

export function createRoomBus(ctx: BaseAudioContext, reverb: Reverb | null = null): RoomBus {
  const input = ctx.createGain();
  const output = ctx.createGain();
  const dry = ctx.createGain();
  input.connect(dry).connect(output);
  /** What is made for the echo now: taken apart and let go when it changes. */
  let made: { nodes: AudioNode[]; wet: GainNode } | null = null;
  let now: Reverb | null = null;
  let heard = true;

  const wetLevel = () => (now && heard ? now.wet : 0);

  const build = (r: Reverb, answer?: [Float32Array, Float32Array]): { nodes: AudioNode[]; wet: GainNode } => {
    const pre = ctx.createDelay(1);
    pre.delayTime.value = r.predelay;
    const dull = ctx.createBiquadFilter();
    dull.type = "lowpass";
    dull.frequency.value = r.tone;
    // A low pass's Q is in decibels here: -3.01 is flat to the corner (Butterworth), with no peak above it.
    dull.Q.value = BUTTERWORTH_DB;
    const wet = ctx.createGain();
    wet.gain.value = 0;
    const nodes: AudioNode[] = [pre, dull, wet];
    input.connect(pre);
    if (r.way === "room") {
      const echo = ctx.createConvolver();
      // Its own energy is set (`roomImpulse`): not scaled again by the browser.
      echo.normalize = false;
      const [left, right] = answer ?? roomImpulse(ctx.sampleRate, r);
      const buffer = ctx.createBuffer(2, left.length, ctx.sampleRate);
      buffer.copyToChannel(left as Float32Array<ArrayBuffer>, 0);
      buffer.copyToChannel(right as Float32Array<ArrayBuffer>, 1);
      echo.buffer = buffer;
      pre.connect(echo).connect(dull);
      nodes.push(echo);
    } else {
      // Four delays, each loop turned down so that it falls by 60 dB over `decay`, and dulled as it goes round by a
      // one-pole low pass, which never lifts any frequency: a filter with a peak (a biquad's) made the loop ring up and
      // run away (measured, trials/room-echo.mjs). Each feeds itself, and all four through one shared sum at minus a
      // half: the Householder mixing (I - 2/N), which keeps their energy. A Hadamard of sixteen gains, the same on
      // paper, ran away in Chrome at a loop gain of 0.9.
      const a = Math.exp((-2 * Math.PI * r.tone) / ctx.sampleRate);
      const shared = ctx.createGain();
      shared.gain.value = -2 / NETWORK_DELAYS.length;
      nodes.push(shared);
      const lines = NETWORK_DELAYS.map((d) => {
        const delay = ctx.createDelay(0.1);
        delay.delayTime.value = d;
        const back = ctx.createGain();
        back.gain.value = Math.pow(10, (-3 * d) / r.decay);
        const damp = ctx.createIIRFilter([1 - a], [1, -a]);
        pre.connect(delay);
        delay.connect(damp).connect(back);
        back.connect(delay);
        back.connect(shared);
        nodes.push(delay, back, damp);
        return { delay, back };
      });
      for (const l of lines) shared.connect(l.delay);
      // Heard from all four, a quarter each, so the network is no louder than the room's way.
      const sum = ctx.createGain();
      sum.gain.value = 0.25;
      for (const l of lines) l.back.connect(sum);
      sum.connect(dull);
      nodes.push(sum);
    }
    dull.connect(wet).connect(output);
    return { nodes, wet };
  };

  const takeApart = (m: { nodes: AudioNode[]; wet: GainNode }) => {
    for (const n of m.nodes) {
      try {
        n.disconnect();
      } catch {
        /* already apart */
      }
    }
    try {
      input.disconnect(m.nodes[0]!);
    } catch {
      /* already apart */
    }
  };

  const fadeTo = (m: { wet: GainNode }, level: number) => {
    const t = ctx.currentTime;
    m.wet.gain.cancelScheduledValues(t);
    m.wet.gain.setTargetAtTime(level, t, 0.15);
  };

  const put = (r: Reverb | null, answer?: [Float32Array, Float32Array]) => {
    const old = made;
    now = r;
    made = r ? build(r, answer) : null;
    if (made) fadeTo(made, wetLevel());
    // What was ringing fades out, then is taken apart.
    if (old) {
      fadeTo(old, 0);
      setTimeout(() => takeApart(old), 1000);
    }
  };
  /** Which asking is the latest: one overtaken while its turn was awaited is dropped. */
  let asked = 0;

  const bus: RoomBus = {
    input,
    output,
    get reverb() {
      return now;
    },
    get heard() {
      return heard;
    },
    set(r) {
      asked++;
      put(r);
    },
    async setInTurns(r, turn) {
      const mine = ++asked;
      let answer: [Float32Array, Float32Array] | undefined;
      if (r?.way === "room") {
        await turn();
        const left = roomImpulseFor(0, ctx.sampleRate, r);
        await turn();
        answer = [left, roomImpulseFor(1, ctx.sampleRate, r)];
      }
      await turn();
      // The browser readies the echo as it is given the answer, in one piece: a convolver for each ear took twice as long.
      if (mine === asked) put(r, answer);
    },
    setHeard(on) {
      heard = on;
      if (made) fadeTo(made, wetLevel());
    },
    dispose() {
      asked++;
      if (made) takeApart(made);
      made = null;
      input.disconnect();
      dry.disconnect();
      output.disconnect();
    },
  };
  if (reverb) bus.set(reverb);
  return bus;
}
