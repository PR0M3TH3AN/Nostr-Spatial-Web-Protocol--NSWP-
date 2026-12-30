import type {Blockout} from "./blockout.js";
import {daylight} from "./solar.js";

export type RoomDaylightState = "idle" | "pending" | "ready" | "fallback";
type RoomHour = "morning" | "afternoon";
const roomHours = {morning: 510, afternoon: 930};

// The tour owns the viewpoint, button and transition. Keep the sun at
// equal heights on the same arc, facing the chosen window in the afternoon.
export class RoomDaylightStop {
  readonly title = "Window light";
  readonly hint = "Watch the floor by the window and the ceiling above it.";
  private state: RoomDaylightState = "idle";
  private hour: RoomHour = "morning";
  private original?: Blockout["state"];
  private prior: boolean | null = null;
  private reflect = false;
  private readonly azimuth: number;

  // Outward window bearing in model degrees, from +Z towards +X.
  constructor(private b: Blockout, bearing: number) {
    const sun = daylight(roomHours.afternoon, 0).sun;
    this.azimuth = ((bearing - Math.atan2(sun.x, sun.z) * 180 / Math.PI) % 360 + 360) % 360;
  }

  get label() {
    if(this.state === "idle") return this.title;
    if(this.state === "fallback") return "Standard lighting";
    if(this.state === "pending") return "Adjusting daylight…";
    return this.hour === "morning" ? "8:30 am" : "3:30 pm";
  }

  get action() {
    if(this.state !== "ready") return undefined;
    return this.hour === "morning" ? "Show 3:30 pm" : "Show 8:30 am";
  }

  // One press per change. Held inputs cannot queue solves.
  toggle(): RoomDaylightState {
    if(this.state === "pending" || this.state === "fallback") return this.poll();
    const b = this.b, rooms = b.coatings.shade.rooms;
    if(this.original && this.original !== b.state) return this.reset();
    if(!this.original){
      this.original = b.state;
      this.prior = rooms.testing ? rooms.enabled : null;
      this.reflect = rooms.testing && rooms.reflections;
      this.hour = "morning";
    }else this.hour = this.hour === "morning" ? "afternoon" : "morning";

    const s = b.skyState??this.original, sky = s.atmosphere;
    if(!sky || sky.space || !s.sun || !Number.isFinite(this.azimuth) ||
       !b.coatings.shade.contacts.sources.length) return this.fallback();
    this.state = "pending";
    b.atmosphere.apply({...s, azimuth:this.azimuth,
      atmosphere:{...sky, minutes:roomHours[this.hour], clouds:Math.min(12,sky.clouds)}},
      b.water.sky,b.water.sunlight);
    rooms.preview(b,true,false);
    return this.poll();
  }

  // Poll once per main frame. The normal Forge render loop advances the worker.
  poll(): RoomDaylightState {
    const b = this.b, rooms = b.coatings.shade.rooms;
    if(this.original && this.original !== b.state) return this.reset();
    if(this.state !== "pending" && this.state !== "ready") return this.state;
    // A slow device or a busy one can take many seconds, and a lost answer is asked for again. The room has plain light until then,
    // and only what can't come at all is given up.
    if(rooms.refused || (rooms.failed && !rooms.trying)) return this.fallback();
    if(this.state === "ready" || !rooms.preview(b)) return this.state;
    const job = rooms.reflectionJob;
    if(job?.interior && job.sun && (rooms.uniforms.fgRoomIndirect.value || rooms.spread())) this.state = "ready";
    return this.state;
  }

  private fallback(): RoomDaylightState {
    // The light stays asked for: with it switched off the room would stand black.
    const b = this.b;
    if(this.state !== "idle") b.atmosphere.apply(b.skyState??b.state,b.water.sky,b.water.sunlight);
    return this.state = "fallback";
  }

  // Release in-flight work before restoring any pre-existing preview.
  reset(): RoomDaylightState {
    const b = this.b, rooms = b.coatings.shade.rooms;
    if(this.original){
      rooms.preview(b,false);
      if(this.original === b.state && this.state !== "fallback")
        b.atmosphere.apply(b.skyState??b.state,b.water.sky,b.water.sunlight);
      rooms.preview(b,this.prior,this.reflect);
      this.original = undefined;
    }
    return this.state = "idle";
  }
}
