/**
 * The client above has a window of its own lying over this world (BitPortal's "Your computers"), and asks for the
 * mouse to be left free for it: `mouse: "free"` in its word about the screen (protocol/02-doors.md, "The mouse left
 * free").
 *
 * It isn't the sign-in panel (`clientPanelOpen`), which stops the world: here the world goes on beside the window. A
 * visitor who moves the intense way at a desk moves the casual way for as long as it lasts, and what they chose is not
 * written over. It can only free the mouse, never take it, and is believed only from a client this page believes.
 */
import { clientMouse, onClientMouseWord } from "./client-frame.js";
import { clientBelieved } from "./index.js";

/** Whether the client above asks for the mouse to be left free just now. */
export const clientFreesMouse = (): boolean => {
  const word = clientMouse();
  return word.free && clientBelieved(word.origin);
};

/** Be told when that changes. Returns how to stop. */
export function onClientFreesMouse(fn: (free: boolean) => void): () => void {
  let was = clientFreesMouse();
  return onClientMouseWord(() => {
    const now = clientFreesMouse();
    if (now === was) return;
    was = now;
    fn(now);
  });
}
