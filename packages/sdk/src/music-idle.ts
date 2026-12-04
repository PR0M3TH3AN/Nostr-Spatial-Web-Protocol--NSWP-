/**
 * WAITING TO SING (the owner: "while they are waiting to sing, can they have an idle animation (different for
 * each) where they look relaxed and look around or at each other?"). A performer's body while there is nothing for it
 * to do: before a work begins, between works, and in a long rest within one.
 *
 * Nothing here is scripted per singer. Each one's way of waiting comes from its own seed (`idleTemper`): how often its
 * eyes move on, how restless it is, where it keeps its hands, how much it turns to its neighbours. Where it looks comes
 * from that and the time alone (`idlePose`), so every visitor's device shows the same choir doing the same thing, with
 * nothing sent between them. Two neighbours sometimes turn to each other at once (`chatting`): the pair's own seed and
 * the time say when, so each of the two finds the same answer without asking the other.
 *
 * The rig eases the head toward the gaze (D47), so a new look is a turn of the head, not a snap.
 */

/** How one performer waits: from its seed, the same on every device. */
export interface IdleTemper {
  /** Seconds between its looks moving on (2.5 to 7). */
  glance: number;
  /** How much it shifts its weight and fidgets, 0.3 to 1. */
  restless: number;
  /**
   * Where its hands rest most: clasped before it, held behind its back, or down at its sides. It does not keep them
   * there: every `handsEvery` seconds or so it chooses again (the owner: "they should choose to move their hands by their
   * sides or out in front... so they are not all doing the same thing all the time"), its favourite half the time.
   */
  hands: "front" | "behind" | "sides";
  /** Seconds between its hands moving, 8 to 22. */
  handsEvery: number;
  /** How often a look goes to a neighbour rather than the room, 0.15 to 0.55. */
  sociable: number;
  /** Its own place in time, so no two move together. */
  phase: number;
  seed: number;
}

/** A small, fast, seeded number in [0, 1): the same for the same inputs everywhere. */
export function hash01(...n: number[]): number {
  let h = 2166136261 >>> 0;
  for (const x of n) {
    h ^= Math.floor(x) >>> 0;
    h = Math.imul(h, 16777619) >>> 0;
    h ^= h >>> 13;
    h = Math.imul(h, 2246822519) >>> 0;
    h ^= h >>> 16;
  }
  return (h >>> 0) / 4294967296;
}

export function idleTemper(seed: number): IdleTemper {
  const r = (k: number) => hash01(seed, 9173, k);
  const h = r(3);
  return {
    glance: 2.5 + 4.5 * r(1),
    restless: 0.3 + 0.7 * r(2),
    hands: h < 0.5 ? "front" : h < 0.8 ? "behind" : "sides",
    sociable: 0.15 + 0.4 * r(4),
    handsEvery: 8 + 14 * r(6),
    phase: r(5),
    seed,
  };
}

/** Where its neighbours are, as a head turn (degrees, + to its left), or null where it has none on that side. */
export interface Around {
  left: number | null;
  right: number | null;
}

const HANDS: IdleTemper["hands"][] = ["front", "sides", "behind"];

/** Where its hands are at `t`: chosen again every `handsEvery` seconds, its favourite half the time. */
export function idleHandsAt(temper: IdleTemper, t: number): IdleTemper["hands"] {
  const slot = Math.floor((t + temper.phase * 53) / temper.handsEvery);
  const r = hash01(temper.seed, slot, 11);
  if (r < 0.5) return temper.hands;
  const others = HANDS.filter((h) => h !== temper.hands);
  return others[r < 0.78 ? 0 : 1];
}

/** What its body does now while it waits. */
export interface IdlePose {
  /** Where it looks (degrees; yaw + to its left, pitch + up), eased toward by the rig. */
  gaze: { yaw: number; pitch: number };
  /** Its weight shifting side to side (the chest's roll, radians). */
  sway: number;
  /** A slow, calm breath, 0 to 1. */
  breath: number;
  /** A small nod as it talks with a neighbour (radians, neck forward), else 0. */
  nod: number;
  /** Which neighbour it is turned to and talking with, if any. */
  talking: "left" | "right" | null;
  hands: IdleTemper["hands"];
}

/** Seconds in a pair's turn: they may talk for the first part of it. */
export const CHAT_TURN = 9;
/** Seconds of a turn they talk, when they do. */
export const CHAT_LENGTH = 4;
/** How often a pair talks in a turn, at most (scaled by how sociable the two are). */
export const CHAT_MOST = 0.45;

/**
 * Whether the two neighbours with this pair's seed are turned to each other now. Both ask with the same seed and
 * sociability and get the same answer. `attentive` (a rest within a work) keeps them from talking.
 */
export function chatting(pairSeed: number, sociable: number, t: number, attentive = false): boolean {
  if (attentive) return false;
  const off = hash01(pairSeed, 77) * CHAT_TURN;
  const turn = Math.floor((t + off) / CHAT_TURN);
  const into = t + off - turn * CHAT_TURN;
  return into < CHAT_LENGTH && hash01(pairSeed, turn) < CHAT_MOST * Math.min(1, sociable * 2);
}

/**
 * Its pose at `t` seconds while waiting. `talking` says which neighbour it is talking with now (from `chatting`, asked
 * of its pairs by whoever holds the whole choir). `attentive`: waiting within a work, looking to the room and its music,
 * not around or to its neighbours.
 */
export function idlePose(temper: IdleTemper, t: number, around: Around, talking: "left" | "right" | null = null, attentive = false): IdlePose {
  const tt = t + temper.phase * 31;
  const breath = 0.5 + 0.5 * Math.sin((2 * Math.PI * tt) / (4 + 1.5 * temper.phase));
  // Weight from one foot to the other, slowly, more for the restless; now and then a little settle.
  const sway = 0.035 * temper.restless * Math.sin((2 * Math.PI * tt) / (7 + 4 * temper.phase)) + 0.01 * temper.restless * Math.sin((2 * Math.PI * tt) / 2.3);
  if (talking && around[talking] !== null) {
    const yaw = around[talking]!;
    // Nods now and then as it listens or speaks.
    const nod = 0.05 * Math.max(0, Math.sin(2 * Math.PI * tt * 0.7)) ** 4;
    return { gaze: { yaw, pitch: -2 }, sway: sway * 0.5, breath, nod, talking, hands: idleHandsAt(temper, t) };
  }
  // Its looks, one after another: each held about `glance` seconds, the next chosen by its seed and the look's number.
  const slot = Math.floor(tt / temper.glance);
  const r = hash01(temper.seed, slot, 1);
  const side = hash01(temper.seed, slot, 2) < 0.5 ? 1 : -1;
  const how = hash01(temper.seed, slot, 3);
  const neighbour = side > 0 ? around.left : around.right;
  let gaze: { yaw: number; pitch: number };
  if (attentive) {
    // In a rest within a work: out to the room, or down to its music.
    gaze = r < 0.7 ? { yaw: side * 12 * how, pitch: 2 } : { yaw: side * 6 * how, pitch: -22 };
  } else if (r < temper.sociable && neighbour !== null) {
    gaze = { yaw: neighbour * (0.7 + 0.3 * how), pitch: -3 };
  } else if (r < temper.sociable + 0.3) {
    gaze = { yaw: side * (8 + 15 * how), pitch: 3 }; // out to whoever is there
  } else if (r < temper.sociable + 0.5) {
    gaze = { yaw: side * (35 + 40 * how), pitch: 8 + 18 * how }; // around and up, at the room
  } else if (r < temper.sociable + 0.65) {
    gaze = { yaw: side * 10 * how, pitch: -28 }; // down at its hands, or its feet
  } else {
    gaze = { yaw: side * (20 + 30 * how), pitch: -4 }; // off to one side, at nothing much
  }
  // In a rest within a work, its hands stay before it, ready.
  return { gaze, sway, breath, nod: 0, talking: null, hands: attentive ? "front" : idleHandsAt(temper, t) };
}
