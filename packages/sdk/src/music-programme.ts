/**
 * A PROGRAMME (`programme.json`, NSWP-18, "A programme"): works one after another, hosted. Two parts, both a world's to
 * use with no runtime of its own:
 *
 * - **`ProgrammeRunner`**: which works are ready (as each work's parts are made on the device) and which have been
 *   played; `next()` (the call `music.next`) begins the first ready one not yet played. It raises the director's events
 *   (NSWP-18, "The director's events"): `music.generating`, `music.ready`, `music.begun`, `music.ended`,
 *   `music.waiting`, `music.interval`, `music.finished`.
 * - **`hostProgramme(runner, { lines, intervalSec, onEvent })`**, a `ProgrammeHost`: between works it says its line
 *   ("Thank you. We will be back in a moment."), once the last words sung have gone from the screen, and begins the next after `intervalSec` real seconds; while the next
 *   isn't ready, "We will be back in a moment.", and it begins the moment one is; at the end, its last line. Its lines
 *   are shown as the words of what is sung are, in the same place and look (and drawn in the scene in a headset,
 *   `update`); they are spoken words, not singing, so they show whatever the visitor's "Words of what is sung" is set to.
 *
 *   const runner = new ProgrammeRunner(programme, { begin: (work) => choirs.get(work)!.start(ctx.audio.context, ctx.audio.music) });
 *   const host = hostProgramme(runner);
 *   host.begin();                    // the first ready work, or "We will be back in a moment."
 *   runner.progress(work, made / total);  // as each work's parts are made
 *   runner.ended();                  // when the playing work has ended
 *
 * A world with a director of its own runs its rules over the same events: `onEvent` hears every one, and an event
 * it answers `"mine"` to is the world's to take: the host then doesn't say its line for it or begin the next itself.
 */
import * as THREE from "three";
import { CAPTION_BOX, InSceneCaption, LINGER } from "./music-captions.js";

export interface Programme {
  id: string;
  title: string;
  /** The works, by id, in the order they are played; one not ready in its turn is played when it is. */
  works: readonly string[];
  /** Seconds between one work's end and the next's beginning. */
  interval?: number;
  /** Begin again after the last. */
  loop?: boolean;
  /** What the host says. */
  lines?: { interval?: string; waiting?: string; finished?: string };
}

/** The director's events of a programme, and its one call (NSWP-18). */
export const MUSIC_EVENTS = ["music.generating", "music.ready", "music.begun", "music.ended", "music.waiting", "music.interval", "music.finished"] as const;
export const MUSIC_CALLS = ["music.next"] as const;
export type MusicEventName = (typeof MUSIC_EVENTS)[number];

/** One of the director's events: `who` the work it is about, `value` the share made (0 to 100) for `music.generating`. */
export interface MusicEvent {
  name: MusicEventName;
  who?: string;
  value?: number;
}

/** What the host says when the programme says nothing of its own. */
export const HOST_LINES = { interval: "Thank you. We will be back in a moment.", waiting: "We will be back in a moment.", finished: "That is the end of our programme. Thank you for listening." } as const;

interface Entry {
  id: string;
  ready: boolean;
  played: boolean;
}

/**
 * The programme's runner. `begin(id)` is the world's: start that work's performers. `happen` hears each event (and so
 * does each `listen`er, as a host). The world tells the runner as each work's parts come ready (`progress`) and when
 * the playing work has ended (`ended`).
 */
export class ProgrammeRunner {
  private readonly entries: Entry[];
  private readonly listeners: ((e: MusicEvent) => void)[] = [];
  /** The work playing now, if any. */
  playing: string | null = null;

  /**
   * `pick`, where a world chooses what comes next itself (a jukebox, `music-jukebox.ts`): given the works ready now, in
   * the programme's order, the one to begin, or null to wait. Works are then played again as often as they are picked,
   * and the programme never finishes.
   */
  constructor(
    readonly programme: Programme,
    private readonly o: { begin(work: string): void; happen?(e: MusicEvent): void; pick?(ready: readonly string[]): string | null },
  ) {
    this.entries = programme.works.map((id) => ({ id, ready: false, played: false }));
  }

  /** Hear each event as it happens (a host does). Returns how to stop. */
  listen(fn: (e: MusicEvent) => void): () => void {
    this.listeners.push(fn);
    return () => {
      const i = this.listeners.indexOf(fn);
      if (i >= 0) this.listeners.splice(i, 1);
    };
  }

  /** Raise an event: to `happen`, then to each listener. */
  raise(e: MusicEvent): void {
    this.o.happen?.(e);
    for (const fn of [...this.listeners]) fn(e);
  }

  /** A work's parts: the share made (0 to 1). At 1 it is ready. */
  progress(work: string, share: number): void {
    const e = this.entries.find((x) => x.id === work);
    if (!e || e.ready) return;
    this.raise({ name: "music.generating", who: work, value: Math.round(share * 100) });
    if (share >= 1) {
      e.ready = true;
      this.raise({ name: "music.ready", who: work });
    }
  }

  /** The call `music.next`: begin the first work in order that is ready and not yet played. */
  next(): void {
    if (this.playing) return;
    if (this.o.pick) {
      const chosen = this.o.pick(this.entries.filter((x) => x.ready).map((x) => x.id));
      if (chosen && this.play(chosen)) return;
      this.raise({ name: "music.waiting" });
      return;
    }
    const e = this.entries.find((x) => x.ready && !x.played);
    if (e) {
      this.playing = e.id;
      e.played = true;
      this.o.begin(e.id);
      this.raise({ name: "music.begun", who: e.id });
      return;
    }
    if (this.entries.every((x) => x.played)) {
      if (this.programme.loop && this.entries.length) {
        for (const x of this.entries) x.played = false;
        return this.next();
      }
      this.raise({ name: "music.finished" });
      return;
    }
    this.raise({ name: "music.waiting" });
  }

  /** Whether a work's parts are all made. */
  isReady(work: string): boolean {
    return this.entries.some((x) => x.id === work && x.ready);
  }

  /** Begin this work now, whatever the order: a work of the programme, ready, while nothing plays. Whether it began. */
  play(work: string): boolean {
    const e = this.entries.find((x) => x.id === work);
    if (this.playing || !e || !e.ready) return false;
    this.playing = e.id;
    e.played = true;
    this.o.begin(e.id);
    this.raise({ name: "music.begun", who: e.id });
    return true;
  }

  /** The playing work has ended. */
  ended(): void {
    if (!this.playing) return;
    const who = this.playing;
    this.playing = null;
    this.raise({ name: "music.ended", who });
  }

  /** What each work is: for a programme board. */
  get board(): { id: string; ready: boolean; played: boolean; playing: boolean }[] {
    return this.entries.map((e) => ({ ...e, playing: e.id === this.playing }));
  }
}

export interface ProgrammeHost {
  /** Begin the programme: the first ready work, or "We will be back in a moment." until one is. */
  begin(): void;
  /** What the host is saying now, or null. */
  readonly line: string | null;
  /**
   * In a headset, each frame, where the visitor's head is and the scene: its line is then drawn there as the words of
   * what is sung are. Out of one, null, or never called.
   */
  update(view: { at: THREE.Vector3; forward: THREE.Vector3; root: THREE.Object3D } | null): void;
  /** Stop hosting: no more lines or beginnings. */
  dispose(): void;
}

/**
 * Hosts a programme: its lines and its intervals, over the runner's events. `onEvent` hears every event first; one it
 * answers `"mine"` to is the world's to take (the host then doesn't say its line for it or begin the next itself).
 * `intervalSec`, the programme's `interval`, or 8: real seconds between one work's end and the next's beginning.
 */
export function hostProgramme(runner: ProgrammeRunner, o: { lines?: Programme["lines"]; intervalSec?: number; onEvent?: (e: MusicEvent) => "mine" | void } = {}): ProgrammeHost {
  const lines = { ...HOST_LINES, ...runner.programme.lines, ...o.lines };
  const interval = Math.max(0, o.intervalSec ?? runner.programme.interval ?? 8) * 1000;
  let waiting = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let line: string | null = null;
  let disposed = false;
  const later: ReturnType<typeof setTimeout>[] = [];
  const shown = hostLine();
  const say = (text: string | null) => {
    line = text;
    shown.say(text);
  };
  const after = (ms: number, fn: () => void) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      if (!disposed) fn();
    }, ms);
  };
  const stop = runner.listen((e) => {
    if (disposed) return;
    if (o.onEvent?.(e) === "mine") return;
    switch (e.name) {
      case "music.begun":
        waiting = false;
        say(null);
        break;
      case "music.ended": {
        // Its line once the last words sung have gone from the same place (they linger, then fade), never over them.
        const words = (LINGER + 0.4) * 1000;
        const said = setTimeout(() => !disposed && !runner.playing && say(lines.interval), Math.min(words, interval));
        later.push(said);
        after(interval, () => runner.raise({ name: "music.interval" }));
        break;
      }
      case "music.waiting":
        waiting = true;
        say(lines.waiting);
        after(interval, () => runner.raise({ name: "music.interval" }));
        break;
      case "music.interval":
        runner.next();
        break;
      case "music.ready":
        // One came ready while the host was waiting: begin it now, not at the next try.
        if (waiting && !runner.playing) {
          waiting = false;
          if (timer) clearTimeout(timer);
          timer = null;
          runner.next();
        }
        break;
      case "music.finished":
        say(lines.finished);
        break;
    }
  });
  return {
    begin() {
      if (!disposed) runner.next();
    },
    get line() {
      return line;
    },
    update(view) {
      shown.update(view);
    },
    dispose() {
      disposed = true;
      if (timer) clearTimeout(timer);
      for (const t of later) clearTimeout(t);
      stop();
      shown.dispose();
    },
  };
}

/**
 * The host's line on the visitor's screen: the captions' box, in their place and look, faded in and out; in a headset
 * the captions' panel in the scene. Its words are said once to a screen reader. Where there is no page (a test), nothing.
 */
function hostLine(): { say(text: string | null): void; update(view: { at: THREE.Vector3; forward: THREE.Vector3; root: THREE.Object3D } | null): void; dispose(): void } {
  if (typeof document === "undefined") return { say() {}, update() {}, dispose() {} };
  const box = document.createElement("div");
  box.setAttribute("role", "status");
  box.setAttribute("aria-live", "polite");
  Object.assign(box.style, CAPTION_BOX, { transition: "opacity 0.4s linear", visibility: "hidden" });
  document.body.append(box);
  let text: string | null = null;
  let xr = false;
  const scene = new InSceneCaption(() => ({
    strength: text ? 1 : 0,
    now: text ? { line: { words: [], start: 0, end: 0 }, words: text.split(" ").map((w) => ({ text: w, state: "sung" as const, through: 1 })) } : null,
  }));
  const show = () => {
    const on = !!text && !xr;
    box.style.opacity = on ? "1" : "0";
    box.style.visibility = on ? "visible" : "hidden";
  };
  return {
    say(t) {
      text = t;
      if (t) box.textContent = t;
      show();
    },
    update(view) {
      xr = !!view;
      scene.into(view ? view.root : null);
      show();
    },
    dispose() {
      box.remove();
      scene.dispose();
    },
  };
}
