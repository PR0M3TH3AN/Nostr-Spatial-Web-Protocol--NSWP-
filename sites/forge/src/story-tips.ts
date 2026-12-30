import type * as T from "three";
import type { WorldKit } from "../../shared/world.js";

/** What the kit says to somebody who begins to play, and to somebody who has a headset on for the first time. */
export const tips = ["Playing: your controls are behind the mark.", "Look at your wrist, as at a watch, or turn a hand palm up, to find your menu."] as const;
const tip = (words: string) => (tips as readonly string[]).includes(words);
/** Seconds that a tip stays up at most: one that was said longer ago has been read. */
const stays = 6;

/** While characters talk their words are the only ones at the foot of the view. A tip that would stand there comes after them. */
export class StoryTips {
  private readonly told = new Map<string, number>();
  private readonly waiting = new Set<string>();
  private last = "";
  private clock = 0;
  private on = false;
  private away?: T.Object3D;
  constructor(private readonly kit: Pick<WorldKit, "controls" | "scene">, private readonly wanted: (words: string) => boolean) {
    kit.controls.onSay?.((words) => {
      this.last = words;
      if (!tip(words)) return;
      this.told.set(words, this.clock);
      if (this.on) this.waiting.add(words);
    });
  }
  update(dt: number, talking: boolean) {
    this.clock += dt;
    if (talking !== this.on) {
      this.on = talking;
      // The screen's own lines (game.ts).
      document.querySelector?.("nswp-hud")?.toggleAttribute("data-forge-talking", talking);
      if (talking) { for (const [words, at] of this.told) if (this.clock - at < stays) this.waiting.add(words); }
      else {
        const all = [...this.waiting];
        this.waiting.clear();
        for (const words of all) if (this.wanted(words)) this.kit.controls.say(words);
      }
    }
    // In a headset one line hangs low ahead, the newest. Its owner turns it on and off for each picture, so it is taken out of every layer.
    const hide = talking && tip(this.last);
    if (hide === !!this.away) return;
    if (hide) { this.away = this.kit.scene.getObjectByName("nswp-said"); this.away?.layers.disableAll(); }
    else { this.away!.layers.set(0); this.away = undefined; }
  }
}
