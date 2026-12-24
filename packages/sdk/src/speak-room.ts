/**
 * The microphone a room hears a visitor through, and the moments it doesn't: while they speak to the keyboard
 * (speech.ts, `Voice.room`). Hushed, the microphone stays the room's and sends silence, so nothing is agreed anew with
 * anyone, and it is heard again at once. One taken up meanwhile is hushed as well.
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
  let hushed = false;
  return {
    track: () => track,
    take(next) {
      track = next;
      if (track) track.enabled = !hushed;
    },
    hush(on) {
      hushed = on;
      if (track) track.enabled = !on;
    },
  };
}
