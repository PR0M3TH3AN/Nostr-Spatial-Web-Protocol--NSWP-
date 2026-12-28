// A press just beside the map. In a headset the hand is often still coming down onto the map when the trigger goes in. A
// line then begins where the ray first lands, as long as the trigger is held and the press is fresh. The hint that it was
// pointing at the sky waits until it is sure that it never lands.

/** How long after the press a line may still begin, in ms. */
export const LATE_MS = 1000;

export class LatePress {
  private readonly since: (number | undefined)[] = [undefined, undefined];

  /** This hand pressed and pointed at nothing. */
  miss(hand: number, now: number): void { this.since[hand] = now; }

  waits(hand: number): boolean { return this.since[hand] !== undefined; }

  /** Each frame while it waits: the line begins now, or it never came to the map, or neither yet. */
  look(hand: number, held: boolean, lands: boolean, now: number): "begin" | "missed" | undefined {
    const since = this.since[hand];
    if (since === undefined) return undefined;
    const fresh = now - since < LATE_MS;
    if (held && fresh && !lands) return undefined;
    this.drop(hand);
    return held && fresh ? "begin" : "missed";
  }

  /** A menu, a grab or another hand came between: this press is nothing any more, and nothing is said. */
  drop(hand?: number): void {
    if (hand === undefined) this.since.fill(undefined);
    else this.since[hand] = undefined;
  }
}
