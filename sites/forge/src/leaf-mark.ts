/** How the plants' light tells a leaf from wood where nothing better is known (leaf-light.ts): wood is more red than green. */
const byColour = "smoothstep(.02, .2, (diffuseColor.g - diffuseColor.r) / max(diffuseColor.g, .001))";
/**
 * Puts a sure answer in its place: `leaf`, 1 for a leaf and 0 for wood. By colour a red or brown autumn leaf is wood, and gets neither the sun through
 * it nor the sky's softer light. Costs no picture, no uniform and nothing handed from corner to pixel.
 */
export function leafMarked(fragment: string, leaf: string) {
  if (!fragment.includes(byColour)) throw Error("The light of leaves has changed.");
  return fragment.replaceAll(byColour, leaf);
}
