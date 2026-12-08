// The page of trials/organ.mjs: a made-up carol-shaped work (the Doxology's four parts as `nswp music add` writes them,
// and an organ part doubling every note the choir sings) on a stage laid out as the Cathedral's, the organ's console on
// the audience's left of the orchestra's ground. Its parts are served made, as `nswp music make` writes them: the page
// makes each WebM itself (the browser's own Opus encoder, the kit's own `webmOpus`) from plain tones of its notes, and
// answers the world's fetches for them; nothing else is fetched but the Docent's file. The renderer the kit would load
// to make a part here is at an address nothing answers: where it is asked for, the trial sees it.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { MADE_PARTS_CODEC, MADE_PARTS_FORMAT } from "@nswp/core";
import { docentFile } from "../packages/sdk/src/docent.js";
import { Choir, makeParts, type MakePartsProgress, type Performance, type StageLayout } from "../packages/sdk/src/music.js";
import { SERVED_AT_ONCE, SERVED_AT_ONCE_MOST } from "../packages/sdk/src/music-served.js";
import { webmOpus } from "../packages/cli/src/webm-opus.js";

const W = 960;
const H = 640;
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(W, H);
renderer.setPixelRatio(1);
document.body.style.margin = "0";
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x10141d);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x30281e, 1.1));
const sun = new THREE.DirectionalLight(0xffffff, 1.5);
sun.position.set(4, 9, 12);
scene.add(sun);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: 0x3a4250, roughness: 0.9 }));
floor.rotation.x = -Math.PI / 2;
scene.add(floor);
// The Cathedral's stage in its own frame (sites/cathedral/src/main.ts, STAGE): four risers 1.1 m deep and 0.3 m up
// each behind the front edge at z 0, the orchestra's ground before them to z 6.05, 14 m across.
for (let k = 0; k < 4; k++) {
  const top = 0.3 * (k + 1);
  const riser = new THREE.Mesh(new THREE.BoxGeometry(14 + k * 0.66, top, 1.1), new THREE.MeshStandardMaterial({ color: 0x2a2236, roughness: 0.85 }));
  riser.position.set(0, top / 2, -0.55 - k * 1.1);
  scene.add(riser);
}
const ground = new THREE.Mesh(new THREE.PlaneGeometry(14, 6.05), new THREE.MeshStandardMaterial({ color: 0x232a36, roughness: 0.9 }));
ground.rotation.x = -Math.PI / 2;
ground.position.set(0, 0.005, 3.025);
scene.add(ground);
const camera = new THREE.PerspectiveCamera(70, W / H, 0.05, 300);

/** The console's place, as a world gives it (`StageLayout.players`, by the organ part's id): passed in by the trial. */
const layout = (organ: string, console: { x: number; z: number; facing: number }): StageLayout => ({
  parts: { S: { row: 0, from: -4.4, to: -0.88 }, A: { row: 0, from: 0.88, to: 4.4 }, T: { row: 1, from: -3.52, to: -0.44 }, B: { row: 1, from: 0.44, to: 3.52 } },
  rows: [{ back: 0.32, up: 0.3 }, { back: 1.42, up: 0.6 }],
  conductor: { x: 0, z: 6.95 },
  audience: { x: 0, z: 30, depth: 22 },
  acoustics: { reverbSeconds: 5, wet: 0.33, heardTo: 80 },
  players: { [organ]: console },
});

/**
 * The work with an organ part beside its singers: its own, found by its sound (`church-organ`) whatever the work names
 * it, else a made-up one, `organ`, playing every note any singer sings, once. The work's other instruments are left out:
 * this is the organ's trial.
 */
function withOrgan(perf: Performance): Performance {
  const singers = perf.parts.filter((p) => p.kind !== "instrument");
  const own = perf.parts.find((p) => p.kind === "instrument" && p.sound === "church-organ");
  if (own) return { ...perf, work: { ...perf.work, id: "made-up-carol", title: "A made-up carol" }, parts: [own, ...singers] };
  const seen = new Set<string>();
  const notes: [number, number, number][] = [];
  for (const p of singers) for (const f of p.performers) for (const n of f.notes) {
    const key = `${n[0].toFixed(3)}:${n[2]}`;
    if (seen.has(key)) continue;
    seen.add(key);
    notes.push([n[0], n[1], n[2]]);
  }
  notes.sort((a, b) => a[0] - b[0] || a[2] - b[2]);
  return { ...perf, work: { ...perf.work, id: "made-up-carol", title: "A made-up carol" }, parts: [{ id: "organ", label: "Organ", kind: "instrument", sound: "church-organ", performers: [{ id: "organ", notes, syllables: [] }] }, ...singers] };
}

/** A part made of plain tones (an organ's three ranks for the organ, one for a singer), as its notes say. */
function tones(notes: readonly (readonly [number, number, number])[], seconds: number, organ: boolean): Float32Array {
  const rate = 48000;
  const out = new Float32Array(Math.ceil(seconds * rate));
  for (const [start, len, pitch] of notes) {
    const f = 440 * 2 ** ((pitch - 69) / 12);
    const a = Math.floor(start * rate);
    const b = Math.min(out.length, Math.floor((start + len) * rate));
    for (let i = a; i < b; i++) {
      const t = (i - a) / rate;
      const env = Math.min(1, t / 0.02, (b - i) / rate / 0.03);
      const w = 2 * Math.PI * f * t;
      out[i]! += env * (organ ? 0.5 * Math.sin(w) + 0.25 * Math.sin(2 * w) + 0.12 * Math.sin(4 * w) : 0.6 * Math.sin(w));
    }
  }
  let peak = 0;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  if (peak > 0) for (let i = 0; i < out.length; i++) out[i]! *= 0.5 / peak;
  return out;
}

async function encode(samples: Float32Array): Promise<Uint8Array> {
  const rate = 48000;
  const packets: { timestamp: number; data: Uint8Array }[] = [];
  let head: Uint8Array | null = null;
  const enc = new AudioEncoder({
    output: (chunk, meta) => {
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      packets.push({ timestamp: chunk.timestamp, data });
      const d = meta?.decoderConfig?.description;
      if (d && !head) head = d instanceof ArrayBuffer ? new Uint8Array(d) : new Uint8Array((d as ArrayBufferView).buffer, (d as ArrayBufferView).byteOffset, (d as ArrayBufferView).byteLength);
    },
    error: (e) => {
      throw e;
    },
  });
  enc.configure({ codec: "opus", sampleRate: rate, numberOfChannels: 1, bitrate: 48000, opus: { application: "audio" } } as AudioEncoderConfig);
  for (let i = 0; i < samples.length; i += rate) {
    const part = samples.slice(i, Math.min(samples.length, i + rate));
    const data = new AudioData({ format: "f32-planar", sampleRate: rate, numberOfFrames: part.length, numberOfChannels: 1, timestamp: Math.round((i / rate) * 1e6), data: part });
    enc.encode(data);
    data.close();
  }
  await enc.flush();
  enc.close();
  return webmOpus({ head, channels: 1, rate, frames: samples.length, packets, writer: "trials/organ.mjs" });
}
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");

let choir: Choir | null = null;
let audio: AudioContext | null = null;
const eyes = { at: new THREE.Vector3(), forward: new THREE.Vector3() };
let last = performance.now();
let hands: { t: number; left: number[]; right: number[] }[] = [];
const frame = () => {
  const ms = performance.now();
  const dt = Math.min(0.1, (ms - last) / 1000);
  last = ms;
  camera.getWorldPosition(eyes.at);
  camera.getWorldDirection(eyes.forward);
  if (choir) {
    choir.update(dt, eyes);
    const organist = choir.performers.find((s) => s.kind === "player");
    if (organist && choir.at !== null) {
      const body = organist.figure.model.getObjectByName("docent") ?? organist.figure.model;
      const w = (h: THREE.Vector3) => body.localToWorld(h.clone()).toArray().map((v) => Math.round(v * 1000) / 1000);
      hands.push({ t: choir.at, left: w(organist.hands.left.at), right: w(organist.hands.right.at) });
      if (hands.length > 2000) hands = hands.slice(-1000);
    }
  }
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
};

const rms = (b: AudioBuffer, c: number) => {
  const d = b.getChannelData(c);
  let s = 0;
  for (let i = 0; i < d.length; i++) s += d[i]! * d[i]!;
  return Math.sqrt(s / Math.max(1, d.length));
};
/**
 * How much sooner the left ear hears it than the right, in ms (the lag of the right channel that best matches the left,
 * over ±1 ms): what places a low sound, whose two ears' levels hardly differ.
 */
const leftSooner = (b: AudioBuffer) => {
  const [l, r] = [b.getChannelData(0), b.getChannelData(1)];
  let best = 0;
  let most = -Infinity;
  for (let lag = -48; lag <= 48; lag++) {
    let sum = 0;
    for (let i = 48; i < l.length - 48; i += 2) sum += l[i]! * r[i + lag]!;
    if (sum > most) [most, best] = [sum, lag];
  }
  return Math.round((best / 48) * 1000) / 1000;
};
const dB = (v: number) => Math.round(20 * Math.log10(Math.max(v, 1e-9)) * 10) / 10;

declare global {
  interface Window {
    organ: {
      setUp(o: { performance: Performance; console: { x: number; z: number; facing: number } }): Promise<{ organ: string; organists: string[]; singers: string[]; players: string[]; asked: string[]; order: string[]; timeline: string[]; round: number; progress: MakePartsProgress | null; failed: string | null }>;
      play(from: number): void;
      view(x: number, y: number, z: number, lx: number, ly: number, lz: number, fov?: number): void;
      seated(): { sitting: boolean; seat: number | null; hips: number; bodyFloor: number; bench: boolean };
      hands(): typeof hands;
      heard(at: number[], from: number): Promise<Record<"organ" | "choir", { left: number; right: number; leftSoonerMs: number }>>;
    };
  }
}

const parts = new Map<string, Float32Array>();
let work: Performance | null = null;
let stage: StageLayout | null = null;

window.organ = {
  async setUp({ performance: perf, console }) {
    work = withOrgan(perf);
    const organ = work.parts[0]!;
    stage = layout(organ.id, console);
    // The world's served parts: parts.json and a WebM for each, as `nswp music make` writes them.
    const base = "/music/made-up-carol/";
    const files = new Map<string, Uint8Array>();
    const listed = [];
    for (const p of work.parts) for (const f of p.performers) {
      const bytes = await encode(tones(f.notes, work.seconds, p.kind === "instrument"));
      files.set(`${base}parts/${f.id}.webm`, bytes);
      listed.push({ singer: f.id, section: p.id, ...(p.kind === "instrument" ? { kind: "instrument" } : {}), file: `parts/${f.id}.webm`, bytes: bytes.byteLength, sha256: hex(await crypto.subtle.digest("SHA-256", bytes)), seconds: work.seconds });
    }
    const h = "0".repeat(64);
    files.set(`${base}parts.json`, new TextEncoder().encode(JSON.stringify({ format: MADE_PARTS_FORMAT, work: "made-up-carol", ...MADE_PARTS_CODEC, bitrate: 48000, from: { render: h, data: h, engine: h }, kit: "trial", parts: listed })));
    const asked: string[] = [];
    // Each part's file asked for, and each part handed on, in the order they happened.
    const timeline: string[] = [];
    const real = window.fetch.bind(window);
    window.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url, location.href).pathname;
      asked.push(path);
      const part = /\/parts\/([^/]+)\.webm$/.exec(path)?.[1];
      if (part) timeline.push(`ask ${part}`);
      const body = files.get(path);
      if (body) return new Response(body.slice(), { status: 200 });
      return real(input, init);
    }) as typeof fetch;
    if (!(await docentFile("/docent/kit/"))) throw new Error("no docent");
    choir = new Choir(work, stage, { captions: false });
    scene.add(choir.group);
    await Promise.all(choir.performers.map((s) => s.figure.ready));
    const order: string[] = [];
    let progress: MakePartsProgress | null = null;
    let failed: string | null = null;
    try {
      // The library's address answers nothing: every part is served, so it is never asked for.
      await makeParts({ library: "/music/kit/render/renderer.js", engineBase: "/music/kit/engine/", workBase: base, instruments: choir.players }, (id, samples, rate) => {
        order.push(id);
        timeline.push(`got ${id}`);
        parts.set(id, samples);
        choir!.useSamples(id, samples, rate);
      }, (p) => (progress = p));
    } catch (e) {
      failed = String(e).slice(0, 300);
    }
    requestAnimationFrame(frame);
    // The singers' first round, as `fetchServedParts` sizes it: one of every section at once.
    const singerParts = work.parts.slice(1);
    const round = Math.min(singerParts.flatMap((p) => p.performers).length, SERVED_AT_ONCE_MOST, Math.max(SERVED_AT_ONCE, singerParts.length));
    return { organ: organ.id, organists: organ.performers.map((f) => f.id), singers: singerParts.flatMap((p) => p.performers.map((f) => f.id)), players: choir.players, asked, order, timeline, round, progress, failed };
  },
  play(from) {
    audio ??= new AudioContext();
    const out = audio.createGain();
    out.gain.value = 0.02;
    out.connect(audio.destination);
    hands = [];
    choir!.start(audio, out, from);
  },
  view(x, y, z, lx, ly, lz, fov = 70) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
    camera.position.set(x, y, z);
    camera.lookAt(lx, ly, lz);
  },
  seated() {
    const s = choir!.performers.find((p) => p.kind === "player")!;
    const body = s.figure.model.getObjectByName("docent") ?? s.figure.model;
    // Its hips: the highest of its thighs' roots, where the artist's file names them.
    const ys: number[] = [];
    body.traverse((o) => {
      if ((o as THREE.Bone).isBone && /^(left|right)UpperLeg$/.test(o.name)) ys.push(o.getWorldPosition(new THREE.Vector3()).y);
    });
    const hips = ys.length ? Math.max(...ys) : NaN;
    return { sitting: s.figure.size?.sitting === true, seat: s.seat ?? null, hips: Math.round(hips * 1000) / 1000, bodyFloor: Math.round(body.getWorldPosition(new THREE.Vector3()).y * 1000) / 1000, bench: !!choir!.group.getObjectByName("seat-church-organ") };
  },
  hands: () => hands,
  // The same seconds heard at one place, once the organ alone, once the choir alone: each its own choir, the same stage.
  async heard(at, from) {
    const one = async (keep: (p: Performance["parts"][number]) => boolean) => {
      const perf: Performance = { ...work!, parts: work!.parts.filter(keep) };
      const c = new Choir(perf, stage!, { captions: false });
      for (const p of perf.parts) for (const f of p.performers) c.useSamples(f.id, parts.get(f.id)!, 48000);
      const off = new OfflineAudioContext(2, 48000 * 4, 48000);
      c.start(off, off.destination, from, { echo: false });
      c.update(0, { at: new THREE.Vector3(...at), forward: new THREE.Vector3(0, 0, -1) });
      const b = await off.startRendering();
      c.dispose();
      return { left: dB(rms(b, 0)), right: dB(rms(b, 1)), leftSoonerMs: leftSooner(b) };
    };
    return { organ: await one((p) => p.kind === "instrument"), choir: await one((p) => p.kind !== "instrument") };
  },
};
document.title = "ready";
