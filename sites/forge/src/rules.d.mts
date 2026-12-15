import type { Group } from "three";
export type Agent = { order(s: string): void; update(dt: number, player: { x: number; z: number; eyes: number }): void };
export function startAgent(
  host: {
    room: object;
    body: Group;
    tier: "npc" | "companion";
    idle: false;
    canStand: (x: number, z: number) => boolean;
    say: (line:string) => void;
  },
  role: string,
): Agent;
