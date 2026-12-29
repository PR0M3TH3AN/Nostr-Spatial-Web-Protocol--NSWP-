import * as T from "three";
import type { WorldKit } from "../../shared/world.js";
import { chrHeight, chrLevelCards, chrRadius, type ChrAnchor } from "./character-level-data.js";
import type { Forge } from "./forge.js";
import { radioFor } from "./ranger-radio.js";
import { playable, speakerOf } from "./story-data.js";
import { earshot, StoryPlay } from "./story-play.js";
import type { StoryVoice } from "./story-voice.js";
import type { StoryWords } from "./story-words.js";
import { sceneCues, WorldPlay, type Point } from "./world-play.js";

type Shown = { words: StoryWords; voice: StoryVoice; here: PannerNode };
/** The scenes of a world while it is played: who stands and looks where, what is read and heard here, and whom one can press. */
export class StoryShow {
  private story?: StoryPlay;
  private play?: WorldPlay;
  private cast: ChrAnchor[] = [];
  private names = new Map<number, string>();
  private speakers = new Map<number, ReturnType<typeof speakerOf>>();
  private eyes: [string, Point][] = [];
  private look = 0;
  private bodies: T.Mesh[] = [];
  private shown?: Shown;
  /** Seconds until the words and voices are asked for again when they didn't come. */
  private pause = 0;
  private coming = false;
  private readonly forward = new T.Vector3();
  constructor(private readonly kit: WorldKit, private readonly f: Forge) {
    f.mechanics.placed = () => this.start();
    // Whoever decides sees a switch turn on by itself. The others say it when they did it.
    f.displays.signals.onSwitch((channel) => { if (f.displays.signals.steady(channel)) f.mechanics.play?.switched(channel); });
  }
  private start() {
    const studio = this.f.recipe().studio, scenes = studio ? playable(studio) : [];
    this.end();
    if (!studio || !scenes.length) return;
    this.cast = studio.cast ?? [];
    this.speakers = new Map((studio.speakers ?? []).flatMap((v) => { const s = speakerOf(v); return s ? [[s.id, s] as const] : []; }));
    this.names = new Map(this.cast.map((a) => [a.id, this.speakers.get(a.id)?.name ?? chrLevelCards.find((c) => c.who === a.who)!.title]));
    const at = (id: number) => (this.f.cast?.followed(id) ? "with" as const : this.where(id)), others = () => this.eyes;
    this.meet();
    this.story = new StoryPlay(scenes, studio.speakers, (id) => this.where(id), others, (id) => this.cast.some((a) => a.id === id && a.mode === "follow"));
    this.play = new WorldPlay(sceneCues(studio, at), this.story, (channel) => this.f.displays.signals.active(channel), others);
    this.bodies = [...new Set(scenes.map((s) => s.at))].map((id) => this.body(this.cast.find((a) => a.id === id)!));
    this.f.displays.greet(this.bodies);
    return this.play;
  }
  private end() {
    if (this.bodies.length) this.f.displays.greet([]);
    for (const b of this.bodies) { b.removeFromParent(); b.geometry.dispose(); (b.material as T.Material).dispose(); }
    this.bodies = [];
    this.story = this.play = undefined;
    this.shown?.words.hide();
    this.shown?.voice.stop();
  }
  /** Its feet. Until it is drawn: where it was put. */
  private where(id: number): Point | undefined {
    const at = this.f.cast?.where(id);
    if (at) return at;
    const a = this.cast.find((v) => v.id === id);
    return a && { x: a.x / 1000, y: a.y / 1000, z: a.z / 1000 };
  }
  private tall(id: number) {
    const a = this.cast.find((v) => v.id === id);
    return a ? chrHeight(a) : 0;
  }
  private meet() {
    const p = new T.Vector3();
    this.eyes = this.kit.others().map(({ who, head }) => { const { x, y, z } = this.f.group.worldToLocal(p.fromArray(head)); return [who, { x, y, z }]; });
  }
  /** What one presses to hear somebody again, or to have them speak at all. */
  private body(a: ChrAnchor) {
    const h = chrHeight(a), r = Math.min(h / 2, Math.max(0.2, chrRadius(a)));
    const m = new T.Mesh(new T.CapsuleGeometry(r, Math.max(0.01, h - 2 * r), 2, 8), new T.MeshBasicMaterial({ visible: false }));
    m.name = "Forge person to press";
    m.visible = false;
    m.userData = { id: a.id, tall: h, person: "Talk to " + this.names.get(a.id), use: () => { const i = this.next(a.id); if (i !== undefined) this.play?.press(i); } };
    this.f.group.add(m);
    return m;
  }
  /** Of all that begin at somebody: the one that was played least. */
  private next(id: number) {
    const { story, play } = this;
    if (!story || !play) return;
    let best: number | undefined;
    story.scenes.forEach((s, i) => { if (s.at === id && play.pressable(i) && (best === undefined || play.count(i) < play.count(best))) best = i; });
    return best;
  }
  private async load() {
    this.coming = true;
    try {
      const [{ StoryWords }, { StoryVoice }] = await Promise.all([import("./story-words.js"), import("./story-voice.js")]);
      const { context, voices } = this.kit.audio, here = context.createPanner(), nowhere = context.createGain();
      Object.assign(here, { panningModel: "equalpower", refDistance: 1.8 });
      here.connect(voices);
      this.shown = { words: new StoryWords(this.f.group), here,
        voice: new StoryVoice(radioFor(this.kit, this.f).lent, { here, nowhere }, (id) => this.speakers.get(id)?.voice) };
    } catch { this.pause = 10; } finally { this.coming = false; }
  }
  /** After the mechanics of a picture, before the characters are drawn. */
  update(dt: number, eye: T.Vector3, camera: T.Camera | null, inside: boolean) {
    const { f, story, play } = this;
    if (f.cast && !f.cast.scenes) f.cast.scenes = { part: (id) => this.part(id), stood: (id) => this.still.get(id) ?? 0 };
    if (!story || !play || f.mechanics.play !== play) {
      if (story && !f.playing) this.end();
      return;
    }
    if (!this.shown && !this.coming && (this.pause -= dt) <= 0) void this.load();
    if ((this.look -= dt) <= 0) { this.look = 0.25; this.meet(); }
    for (const { id } of this.cast) this.still.set(id, story.stood(id));
    for (const b of this.bodies) {
      const p = this.where(b.userData.id);
      b.visible = !!p && this.next(b.userData.id) !== undefined;
      if (p) b.position.set(p.x, p.y + b.userData.tall / 2, p.z);
    }
    if (!this.shown) return;
    const { words, voice, here } = this.shown, s = story.heard(eye), at = s && this.where(s.line.by);
    if (s && at) {
      const top = at.y + this.tall(s.line.by), world = f.group.localToWorld(new T.Vector3(at.x, top - 0.1, at.z));
      camera?.getWorldDirection(this.forward);
      words.show(this.names.get(s.line.by)!, s.line.text, { x: at.x, y: top, z: at.z }, { eye, forward: this.forward, inside }, dt);
      here.positionX.value = world.x; here.positionY.value = world.y; here.positionZ.value = world.z;
    } else words.hide();
    // A talk somebody opened themselves goes first.
    if (f.displays.talking()) return;
    voice.say(s, s ? play.count(s.scene) : 0, s && story.scenes[s.scene]!.lines[s.index + 1]);
    if (!s) {
      const near = (id: number) => { const p = this.where(id); return !!p && Math.hypot(p.x - eye.x, p.z - eye.z) <= earshot; };
      const first = story.scenes.find((x, i) => !play.count(i) && near(x.at))?.lines[0];
      if (first && this.kit.audio.canSpeak() && this.kit.audio.context.state === "running") voice.prepare(first.by, first.text);
    }
  }
  /** Kept when the play is over, so that nobody who walks around jumps then. */
  private readonly still = new Map<number, number>();
  private part(id: number) {
    const { story } = this;
    if (!story?.busy(id)) return;
    const to = story.looks(id, this.f.localEye);
    if (typeof to !== "number") return { look: to };
    const at = this.where(to);
    return { look: at && { x: at.x, y: at.y + this.tall(to) * 0.92, z: at.z } };
  }
}
