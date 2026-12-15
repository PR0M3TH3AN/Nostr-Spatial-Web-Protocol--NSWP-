import { button, type Sign, type Signal } from "./signs.js";
import { WorldDirector } from "./world-director.js";
// Play state is local and never mutates the recipe. Subscribers can drive
// authored effects without allowing a note to name arbitrary host methods.
export class Circuits {
  private director?: WorldDirector;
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
              this.send(p.channel, p.action === "start" || (p.action !== "stop" && !this.active(p.channel)), p.id, p.action);
          },
        },
      },
    );
    this.director.begin();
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
  reset() {
    this.channels.clear();
  }
  press(p: Sign) {
    if (!button(p) || p.action === "level") return;
    this.director?.happen("press-" + p.id);
  }
  send(channel: number, on: boolean, source = "director", action: Signal["action"] = "director") {
    if (!Number.isInteger(channel) || channel < 1 || channel > 16 || typeof on !== "boolean") throw Error("Invalid signal.");
    if (on) this.channels.add(channel);
    else this.channels.delete(channel);
    for (const listen of this.listeners) listen({ channel, on, source, action });
  }
}
