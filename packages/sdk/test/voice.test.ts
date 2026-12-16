// The kit's voice (nswp-sdk/voice; docs/backlog/dialogue-into-the-kit.md, PR 4): its lines in parts, its mood words,
// a voice for each character by name, and a talk that is heard as well as shown. The engine itself, on its own files,
// is voice-files.test.ts's; a line heard from a world's speakers is trials/voice.mjs's.
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { memoryStore, type Conversation } from "../src/dialogue.js";
import { addTalk, talkHeardFrom, type TalkVoice } from "../src/talk.js";
import { createControls } from "../src/ui/model.js";
import { agentVoice, colorOf, createVoice, LOOKS, moodDials, partsOf, QUICK, voiceByName, voiceFrom, type LineSpeaker, type VoiceLook } from "../src/voice.js";

/** A speaker that keeps what it was asked, and answers as told. */
function fakeSpeaker(heard = true) {
  const lines: { text: string; look: VoiceLook; where?: { pan: number; gain: number } }[] = [];
  const ahead: { texts: readonly string[]; look: VoiceLook }[] = [];
  let stops = 0;
  const speaker: LineSpeaker = {
    async line(text, look, where, on) {
      lines.push({ text, look, ...(where ? { where } : {}) });
      if (heard) on?.started?.();
      return heard;
    },
    ahead: (texts, look) => void ahead.push({ texts, look }),
    stop: () => void stops++,
  };
  return { speaker, lines, ahead, stops: () => stops };
}

describe("a line in parts", () => {
  it("is its sentences, a scrap joined to the one before, none over the most", () => {
    expect(partsOf("Hello there. I'm the guide. Ok.")).toEqual(["Hello there.", "I'm the guide. Ok."]);
    const long = "This path has five stops, and at each one you learn something new, about looking, moving, doors, and the page between places.";
    for (const p of partsOf(long)) expect(p.length).toBeLessThanOrEqual(90);
    expect(partsOf(long).join(" ")).toBe(long);
    expect(partsOf("   ")).toEqual([]);
  });
  it("begins a long first sentence at its first clause, so the first sound comes sooner", () => {
    const first = "Welcome to the Tour, the first minute on the spatial web for everyone.";
    expect(first.length).toBeGreaterThan(QUICK.over);
    expect(partsOf(first)[0]).toBe("Welcome to the Tour,");
  });
});

describe("the mood words", () => {
  it("take listed cues and emoji out of what is said, and drop a cue no one chose", () => {
    const c = colorOf("[whispers] Over here 👋. [explosion] Quick!");
    expect(c.words).toBe("Over here. Quick!");
    expect(c.cues).toEqual(["whispers"]);
    expect(c.faces).toEqual(["👋"]);
  });
  it("shade a voice modestly", () => {
    expect(moodDials(["whispers"]).volume).toBeLessThan(1);
    const all = moodDials(["excited", "surprised", "shouting", "giggles"]);
    expect(all.rate).toBeLessThanOrEqual(1.35);
    expect(all.pitch).toBeLessThanOrEqual(1.3);
    expect(all.volume).toBeLessThanOrEqual(1.5);
  });
});

describe("a voice for each character", () => {
  it("is drawn from the name, the same every time and unlike a neighbour's; or given", () => {
    expect(voiceByName("Guide")).toEqual(voiceByName("Guide"));
    expect(voiceByName("Guide")).not.toEqual(voiceByName("Gardener"));
    expect(voiceFrom("Guide", "woman")).toEqual(LOOKS.woman);
    expect(voiceFrom("Guide", { pitch: 150 }).pitch).toBe(150);
  });

  it("says the words alone, in its voice shaded by the cues, and counts what it couldn't say", async () => {
    const f = fakeSpeaker();
    const fellBack: string[] = [];
    const v = agentVoice(f.speaker, { fallback: (_who, text) => fellBack.push(text) });
    expect(await v.say("Guide", "Hello. 👋")).toBe(true);
    expect(f.lines[0]).toMatchObject({ text: "Hello.", look: v.voiceOf("Guide") });
    await v.say("Guide", "[whispers] Over here.", { pan: 0.5, gain: 1 });
    expect(f.lines[1].text).toBe("Over here.");
    expect(f.lines[1].look.name).toBe(v.voiceOf("Guide").name);
    expect(f.lines[1].where!.gain).toBeLessThan(1);
    // Nothing to say but a cue: nothing is asked of the speaker, and it is the fallback's.
    expect(await v.say("Guide", "[laughs]")).toBe(false);
    expect(f.lines).toHaveLength(2);
    expect(fellBack).toEqual(["[laughs]"]);
    expect(v.stats()).toMatchObject({ said: 2, fellBack: 1 });
  });

  it("makes what may come next ahead, in the voice each will be said in; hush stops what is said", () => {
    const f = fakeSpeaker();
    const v = agentVoice(f.speaker);
    v.expect("Guide", ["Here you are.", "[excited] Look up!", "  "]);
    expect(f.ahead.map((a) => a.texts)).toEqual([["Here you are."], ["Look up!"]]);
    expect(f.ahead[1].look.pitch).toBeGreaterThan(v.voiceOf("Guide").pitch);
    v.hush();
    expect(f.stops()).toBe(1);
  });

  it("where a browser has no Web Audio (or no engine), nothing is heard and every line goes to the fallback", async () => {
    const fellBack: string[] = [];
    const v = createVoice({ keep: false, fallback: (_who, text) => fellBack.push(text) });
    expect(await v.say("Guide", "Hello.")).toBe(false);
    expect(fellBack).toEqual(["Hello."]);
    expect(v.status()).toMatchObject({ played: 0, sound: "none" });
    await v.dispose();
  });
});

const GUIDE: Conversation = {
  id: "guide",
  speaker: "Guide",
  start: "hello",
  nodes: {
    hello: { says: "[happy] Welcome!", options: [{ say: "Where am I?", to: "where" }, { say: "Bye.", to: "end" }] },
    where: { says: "In the kit's own world.", options: [{ say: "Thanks.", to: "hello" }] },
  },
};

function talker(voice?: TalkVoice | Promise<TalkVoice>) {
  const controls = createControls({ title: "A world" });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, 1.5, 0.05, 100);
  camera.position.set(0, 1.6, 0);
  scene.add(camera);
  // The character, 1.5 m ahead and a little to the right.
  const who = new THREE.Group();
  who.position.set(0.6, 0, -1.5);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.8, 0.4), new THREE.MeshBasicMaterial());
  body.position.y = 0.9;
  who.add(body);
  scene.add(who);
  scene.updateMatrixWorld(true);
  const shown: string[] = [];
  const talk = addTalk(controls, {
    who,
    name: "Guide",
    conversation: GUIDE,
    host: { world: "kit", visitor: "me", store: memoryStore(), say: (t) => shown.push(t) },
    camera,
    parent: scene,
    presenting: () => false,
    ...(voice ? { voice } : {}),
  });
  return { controls, who, camera, talk, shown };
}

/** A voice that keeps what a talk asked of it. */
function fakeVoice() {
  const said: { who: string; text: string; where?: { pan: number; gain: number } }[] = [];
  const expected: { who: string; lines: readonly string[] }[] = [];
  let hushes = 0;
  const voice: TalkVoice = {
    async say(who, text, where) {
      said.push({ who, text, ...(where ? { where } : {}) });
      return true;
    },
    expect: (who, lines) => void expected.push({ who, lines }),
    hush: () => void hushes++,
  };
  return { voice, said, expected, hushes: () => hushes };
}

describe("a talk with a voice", () => {
  it("is heard as it is shown, from where they stand, the next lines made ahead; closing hushes it", async () => {
    const v = fakeVoice();
    const w = talker(Promise.resolve(v.voice));
    await Promise.resolve();
    await Promise.resolve();
    w.controls.meanOn("use", w.who);
    expect(w.talk.isOpen).toBe(true);
    expect(w.shown).toEqual(["[happy] Welcome!"]);
    // The line as written: the voice takes its cue out itself, and is shaded by it.
    expect(v.said).toHaveLength(1);
    expect(v.said[0]).toMatchObject({ who: "Guide", text: "[happy] Welcome!" });
    // A little to the right of where the visitor faces.
    expect(v.said[0].where!.pan).toBeGreaterThan(0.2);
    expect(v.said[0].where!.gain).toBe(1);
    expect(v.expected).toEqual([{ who: "Guide", lines: ["In the kit's own world."] }]);
    const before = v.hushes();
    w.talk.close();
    expect(v.hushes()).toBe(before + 1);
  });

  it("before the voice is here, lines are only shown; with none, as ever", async () => {
    let arrive: (v: TalkVoice) => void = () => {};
    const v = fakeVoice();
    const w = talker(new Promise<TalkVoice>((done) => (arrive = done)));
    await Promise.resolve();
    w.controls.meanOn("use", w.who);
    expect(w.shown).toHaveLength(1);
    expect(v.said).toHaveLength(0);
    arrive(v.voice);
    const plain = talker();
    await Promise.resolve();
    plain.controls.meanOn("use", plain.who);
    expect(plain.shown).toEqual(["[happy] Welcome!"]);
  });

  it("hears a character by the side they stand on", () => {
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(0, 1.6, 0);
    camera.updateMatrixWorld(true);
    const who = new THREE.Object3D();
    who.position.set(2, 0, 0);
    who.updateMatrixWorld(true);
    expect(talkHeardFrom(camera, who).pan).toBe(1);
    who.position.set(-2, 0, 0);
    who.updateMatrixWorld(true);
    expect(talkHeardFrom(camera, who).pan).toBe(-1);
    who.position.set(0, 0, -2);
    who.updateMatrixWorld(true);
    expect(Math.abs(talkHeardFrom(camera, who).pan)).toBeLessThan(1e-9);
    // Turned round, the sides change.
    camera.rotation.y = Math.PI;
    camera.updateMatrixWorld(true);
    who.position.set(2, 0, 0);
    who.updateMatrixWorld(true);
    expect(talkHeardFrom(camera, who).pan).toBe(-1);
  });
});
