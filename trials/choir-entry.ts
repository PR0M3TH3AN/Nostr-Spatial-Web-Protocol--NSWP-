// The page of trials/choir.mjs: a choir of the kit's own Docents on a stage (nswp-sdk/music, NSWP-18), made by the
// kit's own code from a work made here by hand: eight singers, two to a part, singing a line of Thomas Ken's Doxology
// (1674, in the public domain) on made-up notes, and an organist holding chords under them. The page's own audio
// clock runs it; nothing is fetched from anywhere but the page's own site.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { docentFile } from "../packages/sdk/src/docent.js";
import { Choir, hostProgramme, ProgrammeRunner, SATB_LAYOUT, type Performance, type Performer, type ProgrammeHost, type Syllable } from "../packages/sdk/src/music.js";

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(960, 640);
renderer.setPixelRatio(1);
document.body.style.margin = "0";
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1a2230);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x30281e, 1.2));
const sun = new THREE.DirectionalLight(0xffffff, 1.6);
sun.position.set(3, 6, 4);
scene.add(sun);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: 0x3a4250, roughness: 0.9 }));
floor.rotation.x = -Math.PI / 2;
scene.add(floor);
const stage = new THREE.Mesh(new THREE.BoxGeometry(12, 0.12, 5), new THREE.MeshStandardMaterial({ color: 0x241d2e, roughness: 0.9 }));
stage.position.set(0, 0.06, -0.6);
scene.add(stage);
const camera = new THREE.PerspectiveCamera(55, 960 / 640, 0.05, 200);

const vowels = ["e", "a", "o", "u", "i", "e", "i", "o"];
function singer(id: string, seed: number, base: number, words = ["Praise", "God", "from", "whom", "all", "bless", "ings", "flow"]): Performer {
  const notes: [number, number, number][] = [];
  const syllables: Syllable[] = [];
  words.forEach((w, i) => {
    const t = 0.5 + i * 0.9;
    notes.push([t, 0.8, base + [0, 2, 4, 5, 7, 9, 7, 5][i]!]);
    syllables.push({ text: w, vowel: vowels[i]!, start: t, end: t + 0.8, wordEnd: !["bless", "crea", "be"].includes(w), phraseEnd: i === 7, stress: i % 2 ? 0 : 1 });
  });
  return { id, notes, syllables, seed };
}
const part = (id: string, label: string, base: number, seed: number, words?: string[]): Performance["parts"][number] => ({ id, label, kind: "singer", sound: label.toLowerCase(), performers: [singer(`${id}1`, seed + 1, base, words), singer(`${id}2`, seed + 2, base, words)] });
const work: Performance = {
  format: "nswp-performance/0.1",
  work: { id: "doxology-line", title: "Doxology", composer: "", credits: [{ role: "text", title: "Thomas Ken, 1674", license: "public domain" }] },
  seconds: 8,
  timeline: { beatsPerBar: 4, barStarts: [0, 3.6, 7.2], tempo: [[0, 0, 0.9]] },
  parts: [
    part("S", "Soprano", 67, 1100),
    part("A", "Alto", 62, 2100),
    part("T", "Tenor", 55, 3100),
    part("B", "Bass", 48, 4100),
    { id: "organ", label: "Organ", kind: "instrument", sound: "church-organ", performers: [{ id: "organ", notes: [0, 1.8, 3.6, 5.4].flatMap((t) => [[t, 1.8, 43], [t, 1.8, 55], [t, 1.8, 62]] as [number, number, number][]), syllables: [] }] },
  ],
};

// The second work of the programme: the Doxology's next line, the same singers, no organ.
const next = ["Praise", "Him", "all", "crea", "tures", "here", "be", "low"];
const work2: Performance = { ...work, work: { ...work.work, id: "doxology-line-2", title: "Doxology, the second line" }, parts: [part("S", "Soprano", 67, 1100, next), part("A", "Alto", 62, 2100, next), part("T", "Tenor", 55, 3100, next), part("B", "Bass", 48, 4100, next)] };

let choir: Choir | null = null;
let choir2: Choir | null = null;
let host: ProgrammeHost | null = null;
let runner: ProgrammeRunner | null = null;
let audio: AudioContext | null = null;
const eyes = { at: new THREE.Vector3(), forward: new THREE.Vector3() };
let last = performance.now();
const frame = () => {
  const ms = performance.now();
  const dt = Math.min(0.1, (ms - last) / 1000);
  last = ms;
  camera.getWorldPosition(eyes.at);
  camera.getWorldDirection(eyes.forward);
  choir?.update(dt, eyes);
  choir2?.update(dt, eyes);
  // The playing work ended: tell the programme.
  for (const c of [choir, choir2]) if (c && c.at !== null && c.at > c.performance.seconds + 1) {
    c.stop();
    runner?.ended();
  }
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
};

declare global {
  interface Window {
    choirTrial: {
      view(x: number, y: number, z: number, lookX: number, lookY: number, lookZ: number): void;
      sing(): Promise<boolean>;
      programme(): Promise<boolean>;
      hosting(): { line: string | null; playing: string | null; shown: string | null };
      state(): { at: number | null; performers: { id: string; kind: string; face: string; head: number[]; hands: boolean }[] };
    };
  }
}

window.choirTrial = {
  view(x, y, z, lx, ly, lz) {
    camera.position.set(x, y, z);
    camera.lookAt(lx, ly, lz);
  },
  async sing() {
    if (!choir) return false;
    audio ??= new AudioContext();
    await audio.resume();
    choir.start(audio, audio.destination);
    return true;
  },
  async programme() {
    if (!choir || !choir2) return false;
    audio ??= new AudioContext();
    await audio.resume();
    const byId = new Map([[work.work.id, choir], [work2.work.id, choir2]]);
    runner = new ProgrammeRunner({ id: "trial", title: "Two lines", works: [work.work.id, work2.work.id], interval: 4 }, {
      begin: (id) => {
        for (const [k, c] of byId) c.group.visible = k === id;
        byId.get(id)!.start(audio!, audio!.destination);
      },
    });
    host = hostProgramme(runner);
    runner.progress(work.work.id, 1);
    runner.progress(work2.work.id, 1);
    host.begin();
    return true;
  },
  hosting() {
    const box = [...document.body.children].find((e) => e.getAttribute("role") === "status" && (e as HTMLElement).style.bottom === "112px" && (e as HTMLElement).style.visibility === "visible") as HTMLElement | undefined;
    return { line: host?.line ?? null, playing: runner?.playing ?? null, shown: box?.textContent ?? null };
  },
  state() {
    return {
      at: choir?.at ?? null,
      performers: (choir?.performers ?? []).map((s) => ({ id: s.performer.id, kind: s.kind, face: s.figure.showing.face, head: s.figure.head.quaternion.toArray().map((v) => +v.toFixed(3)), hands: s.figure.hands.every((h) => h.visible) })),
    };
  },
};

void (async () => {
  if (!(await docentFile("/docent/kit/"))) {
    document.title = "no docent";
    return;
  }
  choir = new Choir(work, SATB_LAYOUT, { captions: { near: 30, far: 40 } });
  choir.group.position.y = 0.12;
  scene.add(choir.group);
  // Every musician of the programme on the stage for every work: the organist waits through the second.
  choir2 = new Choir(work2, SATB_LAYOUT, { captions: { near: 30, far: 40 }, waiting: work.parts });
  choir2.group.position.y = 0.12;
  choir2.group.visible = false;
  scene.add(choir2.group);
  await Promise.all([...choir.performers, ...choir2.performers].map((s) => s.figure.ready));
  camera.position.set(0, 1.6, 7.5);
  camera.lookAt(0, 1.3, 0);
  requestAnimationFrame(frame);
  document.title = "ready";
})();
