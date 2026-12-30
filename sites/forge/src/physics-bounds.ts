// Only the locally verified recipe can widen horizontal simulation bounds.
// Four metres of spill around each playable map, including older 64 m maps.
export function physicsLimitMm(halfExtent?: number) {
  return halfExtent === 320000 || halfExtent === 160000 ? halfExtent + 4000 : 36000;
}
/** How deep a loose thing may fall and how high it may fly before it is gone, in mm. On a tall map its ground has room for both. */
export const physicsHeights = (tall = false): readonly [number, number] => tall ? [-132000, 415000] : [-12000, 55000];
/** Only the wide maps can be tall. What the others in a room send is held to that. */
export const couldBeTall = (halfExtent?: number) => halfExtent === 320000 || halfExtent === 160000;
