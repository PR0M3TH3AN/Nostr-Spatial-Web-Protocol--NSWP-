import { button, type Sign, type Signal } from "./signs.js";
import { WorldDirector } from "./world-director.js";
// Play state is local and never mutates the recipe. Subscribers can drive
// authored effects without allowing a note to name arbitrary host methods.
export class Circuits {
  private director?: WorldDirector;
  private readonly volumes = new WorldDirector(
    {
      id: "forge-volumes",
      rules: ["enter", "leave", "use", "menu", "trail"].map((event) => ({
        id: "zone-" + event,
        when: event,
        do: [{ call: event }],
      })),
    },
    {
      agents: () => [],
      calls: {
        enter: () => this.emit(true),
        leave: () => this.emit(false),
        use: () => this.emit(true),
        trail: (_, event) => {
          const channel = event.value;
          if (channel !== undefined && !this.active(channel)) this.send(channel, true, "ranger");
        },
        menu: (_, event) => {
          const channel = event.value;
          if (channel !== undefined) this.send(channel, !this.active(channel), "game-menu");
        },
      },
    },
  );
  revealTrail(channel: number) {
    if (!Number.isInteger(channel) || channel < 1 || channel > 16) throw Error("Invalid channel.");
    this.volumes.happen({ name: "trail", value: channel });
  }
  toggleFromMenu(channel: number) {
    if (!Number.isInteger(channel) || channel < 1 || channel > 16) throw Error("Invalid channel.");
    this.volumes.happen({ name: "menu", value: channel });
  }
  private zone?: { id: string; channel: number };
  private emit(on: boolean) {
    if (this.zone) this.send(this.zone.channel, on, this.zone.id);
  }
  volume(p: { id: string; channel: number }, event: "enter" | "leave" | "use") {
    this.zone = p;
    try {
      this.volumes.happen(event);
    } finally {
      this.zone = undefined;
    }
  }
  configure(list: Sign[]) {
    this.director = new WorldDirector(
      {
        id: "forge-panels",
        rules: list
          .filter((p) => button(p) && p.action !== "level")
          .map((p) => ({
            id: "switch-" + p.id,
            when: "press-" + p.id,
            do: [{ call: "panel", with: { id: p.id } }],
          })),
      },
      {
        agents: () => [],
        calls: {
          panel: (args) => {
            const p = list.find((p) => p.id === args.id);
            if (p)
              this.send(
                p.channel,
                p.action === "start" || (p.action !== "stop" && !this.active(p.channel)),
                p.id,
                p.action,
              );
          },
        },
      },
    );
    this.director.begin();
  }
  readonly trace: (Signal & { reason?: string })[] = [];
  // Refused actions belong in the local playtest log only. They must never
  // notify a listener, change a channel, travel, or become room messages.
  refused(channel: number, source: string, reason: "LOCKED" | "NO TRACK") {
    if (!Number.isInteger(channel) || channel < 1 || channel > 16) return;
    this.trace.unshift({ channel, on: this.active(channel), source, action: "director", reason });
    if (this.trace.length > 16) this.trace.pop();
  }
  private channels = new Set<number>();
  private listeners = new Set<(s: Signal) => void>();
  onSignal(listener: (s: Signal) => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  active(channel: number) {
    return this.channels.has(channel);
  }
  // Room snapshots may update an authored machine level. They must not
  // invoke listeners for press, travel, sound, rewards or quest events.
  refresh?: () => void;
  reconcile(bits: number, mask: number) {
    let changed = false;
    for (let ch = 1; ch <= 16; ch++) {
      const bit = 1 << (ch - 1);
      if (!(mask & bit) || this.active(ch) === !!(bits & bit)) continue;
      if (bits & bit) this.channels.add(ch);
      else this.channels.delete(ch);
      changed = true;
    }
    if (changed) this.refresh?.();
  }
  reset() {
    this.channels.clear();
  }
  press(p: Sign) {
    if (!button(p) || p.action === "level") return;
    this.director?.happen("press-" + p.id);
  }
  send(channel: number, on: boolean, source = "director", action: Signal["action"] = "director") {
    if (!Number.isInteger(channel) || channel < 1 || channel > 16 || typeof on !== "boolean")
      throw Error("Invalid signal.");
    if (on) this.channels.add(channel);
    else this.channels.delete(channel);
    this.trace.unshift({ channel, on, source, action });
    if (this.trace.length > 16) this.trace.pop();
    for (const listen of this.listeners) listen({ channel, on, source, action });
  }
}
