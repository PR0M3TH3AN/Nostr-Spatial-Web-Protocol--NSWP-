/**
 * The Help tab's own words: how to look round, move, and bring the controls up. The same wherever the menu is drawn,
 * but for whose controls they are. A desk starts the intense way, so that comes first.
 *
 * - A world that draws its own menu puts its own sentence about itself first, and then these.
 * - A client that draws the menu above a world has these as its own help. What the world says of itself is a note
 *   after them, under the world's name (protocol/02-doors.md, "The client has the menu").
 */
export function helpWords(whose: "world" | "client"): string {
  const how =
    "With a mouse, move it to look round, walk with W, A, S, D, and walk into a doorway to go through it. On a touch screen, drag to look round, and tap the floor or a doorway to go there. Shift runs and Space jumps. If you would rather drag and click with a mouse, choose casual under Moving. The key left of 1 brings these controls up in any world, whatever is on screen; on a touch screen, hold two fingers still. You see where a doorway leads before you go.";
  return whose === "world"
    ? `${how} These controls are this world's own: your headset's or browser's own controls always get you out.`
    : `${how} This menu is the same in every world. Home always takes you home, whatever a world does.`;
}
