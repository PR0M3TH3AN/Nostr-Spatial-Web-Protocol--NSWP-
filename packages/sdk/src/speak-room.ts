/**
 * The microphone a room hears a visitor through, and the moments it doesn't: while they speak to the keyboard
 * (speech.ts, `Voice.room`), or to anything else that turns speech into words. Hushed, the microphone stays the room's and
 * sends silence, so nothing is agreed anew with anyone, and it is heard again at once. One taken up meanwhile is hushed
 * as well. Where two hush it, it is heard again once both have finished.
 */
export interface RoomMic {
  /** The microphone the room has now, or null. */
  track(): MediaStreamTrack | null;
  /** Another one, or none. */
  take(track: MediaStreamTrack | null): void;
  hush(on: boolean): void;
}

export function createRoomMic(): RoomMic {
  let track: MediaStreamTrack | null = null;
  let hushedBy = 0;
  return {
    track: () => track,
    take(next) {
      track = next;
      if (track) track.enabled = !hushedBy;
    },
    hush(on) {
      hushedBy = Math.max(0, hushedBy + (on ? 1 : -1));
      if (track) track.enabled = !hushedBy;
    },
  };
}

/**
 * The room this page's visitor is in: `createPresence` says so, and every voice on the page hushes it, whichever part of a
 * world made that voice (a keyboard, a comment, a world's own button). Nobody has to remember to.
 */
let speakRoomHere: RoomMic | null = null;
export const speakRoomOfPage = (): RoomMic | null => speakRoomHere;
export function setSpeakRoomOfPage(room: RoomMic | null): void {
  speakRoomHere = room;
}
