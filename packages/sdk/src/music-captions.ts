/**
 * THE WORDS BEING SUNG, ON THE VISITOR'S SCREEN (NSWP-18, "The words on screen"; the owner of the archive the first works came from: "when the player is near the music being sung, can we
 * have the lyrics being sung shown and followed along on the players screen. Have it fade in and out based on how far
 * they are from the music. Like dynamic captions.").
 *
 * Read from the performance, nothing else: a singer's syllables (their words, when each is sung, where a word and a
 * phrase end) make lines of words, a line a phrase. At a moment the line being sung is shown, each word as it is: sung
 * already, being sung (filled as its syllables go by), or to come. A line comes up a moment before it is sung and stays
 * a moment after. How strongly it shows goes by how far the visitor is from the singers: fully near, fading out
 * further off, gone where they would hardly hear them.
 *
 * In a headset no page is seen over the world, and every flat function works there too, so there
 * the same line is drawn in the scene: a panel low in the view, a little way ahead, following the head gently and
 * fading with distance as on the screen (`InSceneCaption`).
 *
 * The visitor's own switch, "Words of what is sung" (`sound.words`), turns them off: `Captions.setOff(true)` hides them
 * at once and keeps them hidden until it is turned on again. A world may not show them where the visitor turned them off.
 *
 * Any world with a performance and a place for its singers can show them. The pure part (`captionLines`, `captionAt`,
 * `captionStrength`) is tested; `Captions` only draws it, in the page over the world or in the scene.
 */
import * as THREE from "three";
import type { Performance, Performer } from "./music-performance.js";

export interface CaptionWord {
  text: string;
  /** When each of its syllables is sung (seconds into the performance). */
  syllables: { start: number; end: number }[];
  start: number;
  end: number;
}

export interface CaptionLine {
  words: CaptionWord[];
  start: number;
  end: number;
}

/** Seconds a line comes up before it is sung, and stays after. */
export const LEAD_IN = 0.8;
export const LINGER = 1.2;

/**
 * Which singer's words to show: the part a world names, else the first singing part with words (in a hymn every part
 * sings the same words; where they differ, the melody's are the ones to follow).
 */
export function captionedPerformer(p: Performance, part?: string): Performer | null {
  const parts = p.parts.filter((x) => x.kind === "singer" && (part === undefined || x.id === part));
  for (const x of parts) for (const f of x.performers) if (f.syllables.length) return f;
  return null;
}

/**
 * A syllable that only holds the one before it on a further note: the archive's works write one for each held note of
 * a melisma, `~`. It adds no letters; the syllable it holds lasts until it ends ("Emman~~uel" was on screen).
 */
export const HELD_SYLLABLE = "~";

/** A performer's words, line by line: syllables joined into words, words into lines at each phrase's end. */
export function captionLines(f: Performer): CaptionLine[] {
  const lines: CaptionLine[] = [];
  let words: CaptionWord[] = [];
  let word: CaptionWord | null = null;
  const endLine = () => {
    if (word) words.push(word);
    word = null;
    if (words.length) lines.push({ words, start: words[0].start, end: words[words.length - 1].end });
    words = [];
  };
  for (const s of f.syllables) {
    if (s.text.trim() === HELD_SYLLABLE) {
      // The word it holds: the one being read, else the last one read, on this line or the line just ended. With
      // nothing before it, it is left out.
      const line = !word && !words.length ? lines.at(-1) : undefined;
      const on = word ?? words.at(-1) ?? line?.words.at(-1);
      if (on) {
        on.end = Math.max(on.end, s.end);
        const last = on.syllables.at(-1);
        if (last) last.end = Math.max(last.end, s.end);
        if (line) line.end = Math.max(line.end, s.end);
      }
      if (s.wordEnd && word) {
        words.push(word);
        word = null;
      }
      if (s.phraseEnd) endLine();
      continue;
    }
    if (!word) word = { text: "", syllables: [], start: s.start, end: s.end };
    word.text += s.text;
    word.syllables.push({ start: s.start, end: s.end });
    word.end = s.end;
    if (s.wordEnd) {
      words.push(word);
      word = null;
    }
    if (s.phraseEnd) endLine();
  }
  endLine();
  return lines;
}

export type WordState = "sung" | "now" | "coming";

export interface CaptionNow {
  line: CaptionLine;
  /** Each word as it is now, and how far through it the singing is (0 to 1). */
  words: { text: string; state: WordState; through: number }[];
}

/** The line to show at `t`, and each word's state; null between lines (outside a line's lead-in and linger). */
export function captionAt(lines: readonly CaptionLine[], t: number): CaptionNow | null {
  // The line being sung, else the next one coming up, else the one just sung.
  const line = lines.find((l) => t >= l.start && t < l.end) ?? lines.find((l) => t >= l.start - LEAD_IN && t < l.start) ?? [...lines].reverse().find((l) => t >= l.end && t < l.end + LINGER);
  if (!line) return null;
  return {
    line,
    words: line.words.map((w) => {
      if (t >= w.end) return { text: w.text, state: "sung" as const, through: 1 };
      if (t < w.start) return { text: w.text, state: "coming" as const, through: 0 };
      // Through it by its syllables: each syllable an equal share, filled as it is sung.
      const n = w.syllables.length;
      const i = w.syllables.findIndex((s) => t < s.end);
      const s = w.syllables[Math.max(0, i)];
      const part = s.end > s.start ? Math.min(1, Math.max(0, (t - s.start) / (s.end - s.start))) : 1;
      return { text: w.text, state: "now" as const, through: (Math.max(0, i) + part) / n };
    }),
  };
}

/**
 * How strongly the words show at a distance from the singers (metres): fully within `near`, fading to nothing at
 * `far`, eased at both ends so walking in or out is a fade, not a step.
 */
export function captionStrength(distance: number, near = 10, far = 24): number {
  if (distance <= near) return 1;
  if (distance >= far) return 0;
  const x = 1 - (distance - near) / (far - near);
  return x * x * (3 - 2 * x);
}

/**
 * The words follow the sound (the owner, 2026-12-07: "lets make sure the lyrics that play along with the music are
 * visible anywhere the music is heard and fade out with the sound"): full wherever the singers are heard well, that is
 * within the room's `heardTo` (their level −12 dB or more, `music-acoustics.ts`), and fading on the same decibel scale
 * as their voices fall to nothing at `CAPTION_GONE_DB`, where they are hardly heard at all. A choir gives its captions
 * its voices' own level where the visitor is (`Choir.update`), so the words are seen as far as the voices carry, the
 * echo's longer reach included, and never a shorter range.
 */
export const CAPTION_FULL_DB = -12;
/** Where the words are gone: the voices 36 dB below their level near, under any room's own sound. */
export const CAPTION_GONE_DB = -36;

/** How strongly the words show where the voices are heard at `level` (a gain, 1 near them), eased at both ends. */
export function captionStrengthOfLevel(level: number): number {
  if (!(level > 0)) return 0;
  const db = 20 * Math.log10(level);
  if (db >= CAPTION_FULL_DB) return 1;
  if (db <= CAPTION_GONE_DB) return 0;
  const x = (db - CAPTION_GONE_DB) / (CAPTION_FULL_DB - CAPTION_GONE_DB);
  return x * x * (3 - 2 * x);
}

/**
 * When the words let go of a place that has stopped telling them. They used to let go after half a second untold,
 * for "the place stopped, or the visitor went too far for it to be asked". But a place far off may be told only on
 * its turn, every dozen frames or so: past half a second on a device drawing under about 24 frames a second, and on
 * any world that tells its choir less often. There the words blinked on and off about once a second while the singers
 * were still heard well. Now: after a second, or twice the longest of the last eight gaps between tells (each counted
 * up to 3 s), whichever is longer. A place told every frame still lets go after a second; one told every 0.75 s keeps
 * its words. The same rule as nswp-agents' (its D312, 2026-12-11).
 */
export class ToldEvery {
  private at: number | null = null;
  private readonly gaps: number[] = [];
  /** Told at `ms` (the page's clock). */
  tell(ms: number): void {
    if (this.at !== null) {
      this.gaps.push(Math.min(3000, Math.max(0, ms - this.at)));
      if (this.gaps.length > 8) this.gaps.shift();
    }
    this.at = ms;
  }
  /** Untold long enough, at `ms`, to let go (and never told). */
  stale(ms: number): boolean {
    return this.at === null || ms - this.at > Math.max(1000, 2 * Math.max(0, ...this.gaps));
  }
}

/**
 * The captions drawn in the page, over the world: one line at a time, at the foot of the screen above the controls,
 * words sung already bright, the word being sung filling as it goes, words to come dimmer. For a screen reader, each
 * line is said once as it comes up (not every syllable), in a polite live region.
 */
/** How a line of words looks on the visitor's screen: the captions, and a programme's host's lines too. */
export const CAPTION_BOX = {
  position: "fixed",
  left: "50%",
  bottom: "112px",
  transform: "translateX(-50%)",
  maxWidth: "min(86vw, 760px)",
  padding: "10px 18px",
  borderRadius: "12px",
  background: "rgba(8, 12, 16, 0.62)",
  color: "#f2f3f6",
  font: "600 clamp(17px, 2.4vw, 26px)/1.35 system-ui, sans-serif",
  textAlign: "center",
  letterSpacing: "0.01em",
  textShadow: "0 1px 2px rgba(0,0,0,0.6)",
  pointerEvents: "none",
  opacity: "0",
  zIndex: "5",
} satisfies Partial<CSSStyleDeclaration>;

export class Captions {
  private readonly box: HTMLDivElement;
  private readonly said: HTMLDivElement;
  private lines: CaptionLine[];
  private shown: CaptionLine | null = null;
  private spans: HTMLSpanElement[] = [];
  private strength = 0;
  /** What it is fading toward, and when it was last told (a place far off is told less often, or not at all). */
  private want = 0;
  private readonly told = new ToldEvery();
  private frame = 0;

  constructor(
    performer: Performer,
    parent: HTMLElement = document.body,
    private readonly o: {
      near?: number;
      far?: number;
      /**
       * The place's sounds, whose levels hold the visitor's "Words of what is sung" (`words`): given, the words follow it,
       * hidden while it is off and back when it is on, as the visitor sets it here or in their client's menu.
       */
      sounds?: { levels: { words: boolean }; onChange(fn: (levels: { words: boolean }) => void): () => void };
    } = {},
  ) {
    this.lines = captionLines(performer);
    this.box = document.createElement("div");
    this.box.setAttribute("aria-hidden", "true");
    Object.assign(this.box.style, CAPTION_BOX);
    this.said = document.createElement("div");
    this.said.setAttribute("aria-live", "polite");
    this.said.setAttribute("role", "status");
    Object.assign(this.said.style, { position: "fixed", width: "1px", height: "1px", overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap" });
    parent.append(this.box, this.said);
    if (o.sounds) {
      this.setOff(!o.sounds.levels.words);
      this.unfollow = o.sounds.onChange((levels) => this.setOff(!levels.words));
    }
  }
  private unfollow: (() => void) | null = null;

  /**
   * Each frame: the performance's time (null when it is not playing) and how far the visitor is from the singers. In a
   * headset, `xr`: where their head is and which way it faces, and the scene to draw the line in. `level`: how loud the
   * singers are where the visitor is (a gain, 1 near them), as a choir says it; given, the words follow it
   * (`captionStrengthOfLevel`), and `near` and `far`, where a world set them, only ever show the words further.
   */
  update(t: number | null, distance: number, xr?: { at: THREE.Vector3; forward: THREE.Vector3; root: THREE.Object3D } | null, level?: number): void {
    const now = t === null || this.off ? null : captionAt(this.lines, t);
    const byDistance = level === undefined || this.o.near !== undefined || this.o.far !== undefined ? captionStrength(distance, this.o.near, this.o.far) : 0;
    const want = now ? Math.max(byDistance, level === undefined ? 0 : captionStrengthOfLevel(level)) : 0;
    this.want = want;
    this.told.tell(performance.now());
    this.xr = xr ?? null;
    this.now = now;
    if (xr) {
      // In a headset the page's own frames may not run, and a place far off is told only now and then: the panel in
      // the scene steps the fade itself and follows the head, each frame it is drawn (`InSceneCaption`).
      if (this.frame) cancelAnimationFrame(this.frame);
      this.frame = 0;
      this.scene ??= new InSceneCaption(() => {
        this.fade(performance.now(), false);
        return { strength: this.strength, now: this.now };
      });
      this.scene.into(xr.root);
      return;
    }
    this.scene?.into(null);
    if (!this.frame && (want > 0 || this.strength > 0)) this.frame = requestAnimationFrame((ms) => this.fade(ms));
    if (!now) return;
    if (now.line !== this.shown) {
      this.shown = now.line;
      this.box.replaceChildren();
      this.spans = now.line.words.map((w, i) => {
        const s = document.createElement("span");
        s.textContent = w.text;
        this.box.append(s);
        if (i < now.line.words.length - 1) this.box.append(" ");
        return s;
      });
      // Said once, as the line comes up, where the visitor is near enough to see it.
      if (want > 0.5) this.said.textContent = now.line.words.map((w) => w.text).join(" ");
    }
    now.words.forEach((w, i) => {
      const s = this.spans[i];
      if (!s) return;
      const pct = Math.round(w.through * 100);
      // Sung: bright. Being sung: bright up to how far it is through, dim after. Coming: dim.
      s.style.color = w.state === "coming" ? "rgba(242,243,246,0.45)" : w.state === "sung" ? "#f2f3f6" : "transparent";
      s.style.backgroundImage = w.state === "now" ? `linear-gradient(90deg, #7ff5c4 ${pct}%, rgba(242,243,246,0.45) ${pct}%)` : "none";
      s.style.backgroundClip = w.state === "now" ? "text" : "";
      s.style.setProperty("-webkit-background-clip", w.state === "now" ? "text" : "");
    });
  }

  /**
   * Its own fade, each frame of the page while it shows (told only now and then by a place far off, it was once left
   * at a tenth): toward what it was last told, a quarter-second ease, and toward nothing once the place has stopped
   * telling it (`ToldEvery`: not half a second, which a far place's turns outlast on a slow device).
   */
  private last = 0;
  private xr: { at: THREE.Vector3; forward: THREE.Vector3; root: THREE.Object3D } | null = null;
  private scene: InSceneCaption | null = null;
  private now: CaptionNow | null = null;
  private fade(ms: number, loop = true): void {
    // Real time between frames (a page in the background draws only a few a second), up to half a second.
    const dt = this.last ? Math.min(0.5, (ms - this.last) / 1000) : 1 / 60;
    this.last = ms;
    const want = this.told.stale(ms) ? 0 : this.want;
    this.strength += (want - this.strength) * (1 - Math.exp(-dt / 0.25));
    if (Math.abs(this.strength - want) < 0.01) this.strength = want;
    // On the page only out of a headset; in one, the panel in the scene shows it (`update`).
    const page = this.xr ? 0 : this.strength;
    this.box.style.opacity = page.toFixed(3);
    this.box.style.visibility = page > 0 ? "visible" : "hidden";
    if (!loop) return;
    if (this.strength > 0 || want > 0) this.frame = requestAnimationFrame((m) => this.fade(m));
    else {
      this.frame = 0;
      this.last = 0;
    }
  }

  /**
   * Another work's words, from its performer (`captionedPerformer`), or none: what is shown is hidden at once, and the
   * visitor's switch (`setOff`) and the world's distances stay as they were. A choir calls it as it changes works
   * (`Choir.perform`).
   */
  follow(performer: Performer | null): void {
    this.lines = performer ? captionLines(performer) : [];
    this.shown = null;
    this.hide();
  }

  /** The visitor's switch (`sound.words`): off hides the words at once and keeps them hidden until it is on again. */
  setOff(off: boolean): void {
    this.off = off;
    if (off) this.hide();
  }
  private off = false;

  /** Hidden at once (the visitor left the place, or the world took the singers away). */
  hide(): void {
    this.strength = 0;
    this.box.style.opacity = "0";
    this.box.style.visibility = "hidden";
  }

  dispose(): void {
    this.unfollow?.();
    this.unfollow = null;
    if (this.frame) cancelAnimationFrame(this.frame);
    this.scene?.dispose();
    this.box.remove();
    this.said.remove();
  }
}

/** How far ahead of the eyes the line hangs in a headset (metres), how far below them, and how wide it is. */
export const IN_SCENE = { ahead: 1.6, below: 0.42, width: 1.3 };

/**
 * The line drawn in the scene, for a visitor in a headset: a panel low in the view, IN_SCENE.ahead metres ahead and
 * IN_SCENE.below under the eyes, turned to face them. It follows the head gently (half a second to catch up) so
 * looking about does not drag the words across the eyes, behind anything nearer (the kit's menu held up), and
 * as strong as on the screen. Its words are drawn as on the screen: sung bright, the one being sung filling, to come dim.
 */
export class InSceneCaption {
  private readonly canvas = document.createElement("canvas");
  private readonly g: CanvasRenderingContext2D;
  private readonly texture: THREE.CanvasTexture;
  private readonly material: THREE.MeshBasicMaterial;
  readonly mesh: THREE.Mesh;
  private drawn = "";
  private placed = false;
  private lastMs = 0;
  private lastFrame = -1;
  private readonly head = new THREE.Vector3();
  private readonly forward = new THREE.Vector3();

  /** `step`: the fade stepped to now, and the line to show; asked once each frame it is drawn. */
  constructor(private readonly step: () => { strength: number; now: CaptionNow | null }) {
    this.canvas.width = 1024;
    this.canvas.height = 128;
    this.g = this.canvas.getContext("2d")!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    // In its place in the world: anything nearer (the kit's own menu held up, a hand) is before it, not under it.
    this.material = new THREE.MeshBasicMaterial({ map: this.texture, transparent: true, opacity: 0, depthWrite: false });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(IN_SCENE.width, (IN_SCENE.width * 128) / 1024), this.material);
    // Drawn in its turn by distance, as the kit's own panels (1.3 m ahead) are: a menu held up is before it.
    this.mesh.visible = false;
    this.mesh.name = "captions-in-scene";
    this.mesh.frustumCulled = false;
    // Each frame it is drawn (once, not once an eye): the fade stepped, and placed from the headset's own pose, so it
    // follows the head and fades out however seldom the place it belongs to is updated.
    this.mesh.onBeforeRender = (renderer, _scene, camera) => {
      const frame = renderer.info.render.frame;
      if (frame === this.lastFrame) return;
      this.lastFrame = frame;
      const eyes = renderer.xr.isPresenting ? renderer.xr.getCamera() : camera;
      // Read from its world matrix as the renderer set it: asked for its world position, the headset's camera (which
      // has no parent) would work it out again without where the visitor stands in the world.
      this.head.setFromMatrixPosition(eyes.matrixWorld);
      this.forward.set(0, 0, -1).transformDirection(eyes.matrixWorld);
      const { strength, now } = this.step();
      this.show({ at: this.head, forward: this.forward, root: this.mesh.parent ?? this.mesh }, now, strength);
    };
  }

  /** In the scene (a headset), drawn each frame while it is: or, given null, out of it. */
  into(root: THREE.Object3D | null): void {
    if (!root) {
      this.mesh.visible = false;
      this.mesh.removeFromParent();
      this.placed = false;
      return;
    }
    if (this.mesh.parent !== root) root.add(this.mesh);
    // Kept drawn (at nothing's strength when nothing shows), so it is asked each frame and can come up again.
    this.mesh.visible = true;
  }

  /** Placed and drawn for this frame, at this strength (0: drawn at nothing, and placed afresh when it comes up). */
  private show(view: { at: THREE.Vector3; forward: THREE.Vector3; root: THREE.Object3D }, now: CaptionNow | null, strength: number): void {
    this.material.opacity = strength;
    if (strength <= 0) {
      this.placed = false;
      return;
    }
    const ms = performance.now();
    const dt = this.lastMs ? Math.min(0.5, (ms - this.lastMs) / 1000) : 0;
    this.lastMs = ms;
    // Ahead on the level (looking down at the floor does not bring the words under the feet), and below the eyes.
    const flat = new THREE.Vector3(view.forward.x, 0, view.forward.z);
    if (flat.lengthSq() < 1e-6) flat.set(0, 0, -1);
    flat.normalize();
    const want = view.at.clone().addScaledVector(flat, IN_SCENE.ahead);
    want.y = view.at.y - IN_SCENE.below;
    const local = view.root.worldToLocal(want.clone());
    if (!this.placed) this.mesh.position.copy(local);
    else this.mesh.position.lerp(local, 1 - Math.exp(-dt / 0.5));
    this.placed = true;
    this.mesh.lookAt(view.at);
    if (now) this.draw(now);
  }

  private draw(now: CaptionNow): void {
    // Redrawn only when what it shows changes (a word moving on, or a twentieth further through the one being sung).
    const key = now.words.map((w) => `${w.state[0]}${Math.round(w.through * 20)}`).join("") + now.line.start;
    if (key === this.drawn) return;
    this.drawn = key;
    const { g, canvas } = this;
    const W = canvas.width;
    const H = canvas.height;
    g.clearRect(0, 0, W, H);
    g.fillStyle = "rgba(8, 12, 16, 0.72)";
    g.beginPath();
    g.roundRect(4, 4, W - 8, H - 8, 28);
    g.fill();
    let size = 56;
    const text = now.words.map((w) => w.text).join(" ");
    g.font = `600 ${size}px system-ui, sans-serif`;
    while (g.measureText(text).width > W - 64 && size > 24) g.font = `600 ${(size -= 2)}px system-ui, sans-serif`;
    const space = g.measureText(" ").width;
    let x = (W - g.measureText(text).width) / 2;
    const y = H / 2 + size * 0.36;
    for (const w of now.words) {
      const width = g.measureText(w.text).width;
      if (w.state === "now") {
        g.fillStyle = "rgba(242,243,246,0.45)";
        g.fillText(w.text, x, y);
        g.save();
        g.beginPath();
        g.rect(x, 0, width * w.through, H);
        g.clip();
        g.fillStyle = "#7ff5c4";
        g.fillText(w.text, x, y);
        g.restore();
      } else {
        g.fillStyle = w.state === "coming" ? "rgba(242,243,246,0.45)" : "#f2f3f6";
        g.fillText(w.text, x, y);
      }
      x += width + space;
    }
    this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.texture.dispose();
  }
}
