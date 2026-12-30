/**
 * Whether the white dot in the middle of the view is wanted now, moving the intense way (fps.ts, `middleDot`). It goes
 * while something better says where they aim: the sight of what they hold, or its laser's own dot. It stays while a
 * press would use what is under it, since nothing else says that of a person's picture or a thing laid out; and while
 * a laser's dot can't be seen, so that nobody is left without a mark. That is asked last: it is a look into the world.
 */
export interface MiddleDotAsks {
  /** Aiming through the sight of what they hold. */
  sighted: boolean;
  /** Their own laser's dot is in the view, with nothing before it (`Play.laserDotSeen`). */
  laserDot: boolean;
  /** Whether F, or E, would use what is under it. */
  uses(): boolean;
}
export const middleDotWanted = (o: MiddleDotAsks): boolean => !(o.sighted || o.laserDot) || o.uses();
