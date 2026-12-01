/**
 * A visitor's size, as a headset reads it (docs/plans/docent-figure.md, phase 2): what the Docent others see is
 * fitted to. The person's own measurements, never a file's factors, so each figure fits itself to them.
 */
export interface PlayerSize {
  /** The height of their eyes above the floor, standing, in metres. */
  eye: number;
  /** How far their wrist reaches from their shoulder, in metres. */
  reach: number;
  /** Seated: in a world's seat, or taken as seated in their own room. */
  sitting: boolean;
}
