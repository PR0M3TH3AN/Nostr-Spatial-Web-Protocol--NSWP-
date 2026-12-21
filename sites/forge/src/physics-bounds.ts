// Only the locally verified recipe can widen horizontal simulation bounds.
// Four metres of spill around each playable map, including older 64 m maps.
export function physicsLimitMm(halfExtent?: number) {
  return halfExtent === 320000 || halfExtent === 160000 ? halfExtent + 4000 : 36000;
}
