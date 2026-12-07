/**
 * A world's jukebox channel (`WorldKit.jukeboxChannel`; protocol/18-performances.md, "A jukebox"): the room's own
 * channel as a jukebox needs it, and nothing more of the room. One object for as long as the visitor is in the same
 * room, made again only when the room changes, so a world can hand it to `Jukebox.setChannel` when it is a different
 * object and never each frame (setChannel listens to the room afresh, a few seconds, each time it is given one).
 */
import { roomJukeboxChannel, type JukeboxChannel } from "nswp-sdk/music";

/** The room as the jukebox's channel needs it: the kit's `RoomSession`. */
export type JukeboxRoom = Parameters<typeof roomJukeboxChannel>[0];

/** Reads `session()` each time it is asked: the same channel for the same room, a new one for a new room, null out of one. */
export function keptJukeboxChannel(session: () => JukeboxRoom | null): () => JukeboxChannel | null {
  let kept: { room: JukeboxRoom; channel: JukeboxChannel } | null = null;
  return () => {
    const room = session();
    if (!room) {
      kept = null;
      return null;
    }
    if (kept?.room !== room) kept = { room, channel: roomJukeboxChannel(room) };
    return kept.channel;
  };
}
