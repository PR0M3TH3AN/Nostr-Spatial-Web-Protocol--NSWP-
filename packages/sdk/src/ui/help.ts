/**
 * The Help tab's own words: how to look round, move, and bring the controls up. The same wherever the menu is drawn,
 * but for whose controls they are.
 *
 * - A world that draws its own menu puts its own sentence about itself first, and then these.
 * - A world that moves its visitors the livelier way (brisk.ts) says so, and these name its keys.
 * - A client that draws the menu above a world has these as its own help. What the world says of itself is a note
 *   after them, under the world's name (protocol/02-doors.md, "The client has the menu").
 */
export function helpWords(whose: "world" | "client", brisk = false): string {
  const keys = brisk
    ? "Shift sprints, Alt walks slowly, Space jumps, and Ctrl or C crouches: jump and crouch together to climb onto things. E or F uses what is in front of you. Hold the right mouse button or Z to look closer."
    : "Shift runs and Space jumps.";
  const how =
    `Drag to look around. Walk with W, A, S, D or the up and down arrows; the left and right arrows turn you. Or point at the floor and select to step there: twice to run. ${keys} The key left of 1 brings these controls up in any world, whatever is on screen; on a touch screen, hold two fingers still. Select a doorway to see where it leads before you go.`;
  return whose === "world"
    ? `${how} These controls are this world's own: your headset's or browser's own controls always get you out.`
    : `${how} This menu is the same in every world. Home always takes you home, whatever a world does.`;
}

/**
 * Whether Help has the fault log open: its Copy row is there only then (world-log.ts, client-log.ts). How to move
 * stands aside meanwhile, so that the log has the tab's height to be read in. It left the log three lines of its own.
 */
export const helpReadsLog = (rows: readonly { id: string }[]): boolean => rows.some((r) => r.id === "log-copy");
