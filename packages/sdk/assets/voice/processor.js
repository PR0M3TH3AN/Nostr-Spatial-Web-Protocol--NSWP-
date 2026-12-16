// The kit's voice on the audio thread: packages/sdk/src/voice/chimera-worklet.ts with CHIMERA's wire code
// (MIT, CHIMERA-LICENSE.txt beside this file). Built by scripts/voice-worklet.mjs; not edited by hand.
var GESTURE_RECORD = 272;
var CONTROL_KEYS = [
  "jaw",
  "tbX",
  "tbY",
  "ttX",
  "ttY",
  "ttCurl",
  "root",
  "lipAp",
  "lipProt",
  "lipWidth",
  "labiodental",
  "velum",
  "larynx",
  "epilarynx",
  "ventricular",
  "lateral",
  "dorsum",
  "abduction",
  "closure",
  "breath",
  "f0",
  "vibrato"
];
var KEY_INDEX = Object.fromEntries(CONTROL_KEYS.map((k, i) => [k, i]));
var LABEL_CAP = 24;
function utf8(s) {
  const out = [];
  for (const ch of s) {
    const c = ch.codePointAt(0);
    if (c < 128) out.push(c);
    else if (c < 2048) out.push(192 | c >> 6, 128 | c & 63);
    else if (c < 65536) out.push(224 | c >> 12, 128 | c >> 6 & 63, 128 | c & 63);
    else out.push(240 | c >> 18, 128 | c >> 12 & 63, 128 | c >> 6 & 63, 128 | c & 63);
  }
  return out;
}
function writeGestures(buf, at, gestures, max) {
  const n = Math.min(gestures.length, max);
  const dv = new DataView(buf, at, n * GESTURE_RECORD);
  const bytes = new Uint8Array(buf, at, n * GESTURE_RECORD);
  for (let i = 0; i < n; i++) {
    const g = gestures[i];
    const o = i * GESTURE_RECORD;
    const head = [g.t0, g.t1, g.rampIn, g.rampOut, g.strength, g.speed ?? NaN, g.releaseHold ?? NaN, g.tag ?? NaN];
    for (let j = 0; j < 8; j++) dv.setFloat64(o + j * 8, head[j], true);
    for (let k = 0; k < CONTROL_KEYS.length; k++) dv.setFloat64(o + 64 + k * 8, NaN, true);
    for (const [key, value] of Object.entries(g.targets)) {
      const k = KEY_INDEX[key];
      if (k !== void 0 && value !== void 0) dv.setFloat64(o + 64 + k * 8, value, true);
    }
    if (g.label === void 0) bytes[o + 240] = 255;
    else {
      let b = utf8(g.label);
      if (b.length > LABEL_CAP) {
        let n2 = LABEL_CAP;
        while (n2 > 0 && (b[n2] & 192) === 128) n2--;
        b = b.slice(0, n2);
      }
      bytes[o + 240] = b.length;
      bytes.set(b, o + 241);
    }
  }
  return n;
}

var ChimeraProcessor = class extends AudioWorkletProcessor {
  x;
  h;
  failed = false;
  blocks = 0;
  load = 0;
  constructor(options) {
    super();
    this.x = new WebAssembly.Instance(options.processorOptions.module, {}).exports;
    this.h = this.x.engine_new(sampleRate);
    this.port.onmessage = ({ data }) => {
      if (this.failed) return;
      try {
        this.handle(data);
      } catch (e) {
        this.fail(e);
      }
    };
    this.port.postMessage({ type: "ready", sampleRate });
  }
  fail(e) {
    this.failed = true;
    this.port.postMessage({
      type: "error",
      message: `engine stopped: ${String(e)}`
    });
  }
  handle(m) {
    const x = this.x, h = this.h;
    if (m.type === "body") x.engine_set_body(h, m.body.female, m.body.child);
    else if (m.type === "source") {
      const keys = [
        "f0",
        "glide",
        "pressure",
        "breathiness",
        "tension",
        "fry",
        "roughness",
        "vibratoDepth",
        "vibratoRate",
        "drift",
        "voiced",
        "brightness"
      ];
      const values = new Float64Array(
        x.memory.buffer,
        x.engine_values(h),
        32
      ).fill(NaN);
      for (const [key, value] of Object.entries(m.values)) {
        const i = keys.indexOf(key);
        if (i >= 0)
          values[i] = typeof value === "boolean" ? +value : Number(value);
      }
      x.engine_set_source(h);
    } else if (m.type === "schedule") {
      if (!Array.isArray(m.gestures) || m.gestures.length > 4e3)
        throw new Error("Invalid CHIMERA plan");
      const n = writeGestures(
        x.memory.buffer,
        x.engine_records(h),
        m.gestures,
        4e3
      );
      const offset = x.engine_schedule(h, n, m.lead ?? 0.03, m.replace ? 1 : 0);
      this.port.postMessage({ type: "planned", id: m.id, end: m.end + offset });
    } else if (m.type === "stopSpeech") x.engine_stop_speech(h);
  }
  process(_inputs, outputs) {
    const out = outputs[0];
    if (!out?.length) return true;
    const first = out[0];
    if (this.failed) {
      for (const channel of out) channel.fill(0);
      return true;
    }
    const started = Date.now();
    try {
      const ptr = this.x.engine_render(this.h, first.length);
      first.set(new Float32Array(this.x.memory.buffer, ptr, first.length));
      this.load += 0.05 * ((Date.now() - started) / (first.length / sampleRate * 1e3) - this.load);
      if (++this.blocks % 8 === 0) {
        const ptr2 = this.x.engine_telemetry(this.h);
        const t = new Float64Array(this.x.memory.buffer, ptr2, 17);
        this.port.postMessage({
          type: "telemetry",
          load: this.load,
          t: { outRms: t[6], clock: t[10], artic: [t[16]] }
        });
      }
    } catch (e) {
      first.fill(0);
      this.fail(e);
    }
    for (let i = 1; i < out.length; i++) out[i].set(first);
    return true;
  }
};
registerProcessor("chimera", ChimeraProcessor);
