/**
 * Someone gone from a room, and where they last were (presence.ts, `onGone`): from the place they had already sent,
 * at their goodbye or when they dropped out. Nothing they say about leaving is taken, and no new word is sent.
 */
import * as THREE from "three";
import type { RoomSession } from "./room.js";

/** How recently someone's place must have been heard for it to be where they went. */
export const GONE_FRESH_MS = 3000;

/**
 * Watch one room for members going. `tell` is given who went and their head's place in the world, or null where no
 * place of theirs was heard in the last `GONE_FRESH_MS`, or `hidden()` says nobody is being drawn. Nothing is told
 * while `quitting()` (the visitor leaving the room themselves, which lets everyone go at once), nor of anyone blocked.
 */
export function goneFrom(s: RoomSession, o: { tell: (pubkey: string, at: THREE.Vector3 | null) => void; quitting?: () => boolean; hidden?: () => boolean }): void {
  const lastHeard = new Map<string, { at: THREE.Vector3; t: number }>();
  s.on("pose", (m, pose) => {
    const heard = lastHeard.get(m.pubkey);
    if (heard) {
      heard.at.fromArray(pose.head.position);
      heard.t = Date.now();
    } else lastHeard.set(m.pubkey, { at: new THREE.Vector3().fromArray(pose.head.position), t: Date.now() });
  });
  s.on("leave", (m) => {
    const heard = lastHeard.get(m.pubkey);
    lastHeard.delete(m.pubkey);
    if (o.quitting?.() || s.isBlocked(m.pubkey)) return;
    o.tell(m.pubkey, heard && !o.hidden?.() && Date.now() - heard.t <= GONE_FRESH_MS ? heard.at.clone() : null);
  });
}
