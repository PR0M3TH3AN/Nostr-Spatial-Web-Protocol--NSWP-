import {putModel} from "./studio-assets.js";
import {lantern} from "./studio-model.js";
import { newRanger, stationActor } from "./ranger.js";
import { gamePiece, type GameLayout, type GameView } from "nswp-sdk/ui";
import { defaults } from "./signs.js";
import type { Studio } from "./voxel/studio.js";

export function woodlandLayout(): GameLayout {
  return {
    schema: "game-layout/1",
    pieces: [
      { ...gamePiece("health"), segments: true },
      gamePiece("stamina"),
      gamePiece("other"),
      {
        ...gamePiece("menu"),
        label: "Field journal",
        rows: [
          { label: "My supplies", action: "inventory" },
          { label: "Find the station", action: "map" },
          { label: "Refill air", action: "refill" },
          { label: "Toggle trail marker", action: "signal", channel: 2 },
        ],
      },
      { ...gamePiece("craft"), style: "honey" },
      gamePiece("inventory"),
      gamePiece("map"),
      { ...gamePiece("toolbar"), label: "Bag items", slot: "bottom right" },
    ],
  };
}
export function woodlandDive(studio: Studio) {
  const pond = studio.marks?.find((m) => m.kind === "pond");
  if (!pond) throw Error("Woodland pond unavailable.");
  pond.depth = 2600;
  studio.ranger = { ...newRanger(), actor: { ...stationActor("addecaf00103", "addecaf00101"), trail: 2 } };
  studio.dive = 1;
  const lamp=lantern();
  studio.models=putModel(undefined,lamp,{x:790,y:1600,z:2060,yaw:25,scale:125});
  studio.models=putModel(studio.models,lamp,{x:-1600,y:1500,z:1870,yaw:325,scale:100});
  studio.game = woodlandLayout();
  studio.signs = [
    {
      ...defaults,
      id: "addecaf00101",
      x: 125,
      y: 2630,
      z: 2060,
      width: 890,
      soil: true,
      text: "Refill air · 1 filter",
      next: "Air station · 1 filter",
      action: "start",
      style: "Glass",
    },
    {
      ...defaults,
      id: "addecaf00102",
      x: -1040,
      y: 2270,
      z: 1870,
      width: 910,
      soil: true,
      text: "Woodland trail",
      next: "← Ridge · Pond ↑",
      action: "none",
      channel: 2,
      style: "Glass",
    },
  ];
}
export type Request = { id: string; recipe: "air-refill"; station: string; revision: number };
type Result = { ok: boolean; message: string };
/** One actor per local play session. The surface restores breathing, not the tank. */
export class Expedition {
  air = 100;
  stamina = 100;
  health = 100;
  filters = 3;
  revision = 0;
  diving = false;
  private recent = new Map<string, Result>();
  advance(seconds: number, submerged: boolean, moving: boolean, heat = 0) {
    this.diving = submerged;
    this.stamina = Math.max(0, Math.min(100, this.stamina + seconds * (moving ? -3 : 9)));
    const breathless = submerged ? Math.max(0, seconds - this.air / 2.5) : 0;
    if (submerged) this.air = Math.max(0, this.air - seconds * 2.5);
    this.health = Math.max(
      0,
      Math.min(100, this.health + (heat > 0 ? -heat * seconds : submerged ? -6 * breathless : 5 * seconds)),
    );
  }
  reason(near: boolean) {
    return !near
      ? "Move within 3 m of an air station"
      : this.diving
        ? "Surface to refill"
        : this.air >= 100
          ? "Tank full"
          : this.filters < 1
            ? "No filters left"
            : "";
  }
  restoreTank(air: number, filters: number) {
    this.air = air;
    this.filters = filters;
    this.revision++;
    this.recent.clear();
  }
  request(req: Request, nearby: string | undefined): Result {
    const previous = this.recent.get(req.id);
    if (previous) return previous;
    const reason =
      req.recipe !== "air-refill" || req.revision !== this.revision
        ? "Refresh supplies"
        : this.reason(!!nearby && nearby === req.station);
    if (!reason) {
      this.filters--;
      this.air = 100;
      this.revision++;
    }
    const result = { ok: !reason, message: reason || "Air refilled · " + this.filters + " filters left" };
    if (this.recent.size >= 32) this.recent.delete(this.recent.keys().next().value!);
    this.recent.set(req.id, result);
    return result;
  }
  read(value: Parameters<GameView["read"]>[0], enabled: boolean) {
    switch (value) {
      case "oxygen":
        return enabled ? { current: this.air, maximum: 100 } : undefined;
      case "stamina":
        return { current: this.stamina, maximum: 100 };
      case "health":
        return enabled ? { current: this.health, maximum: 100 } : undefined;
      case "filters":
        return enabled ? { current: this.filters, maximum: 3 } : undefined;
    }
  }
}
