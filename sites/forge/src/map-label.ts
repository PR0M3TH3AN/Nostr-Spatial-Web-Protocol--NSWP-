import { startMeter } from "@nswp/core";

/** Forge's own example maps, by the names its tests and menus use. No other map is ever named in a log. */
export const ourMaps: Readonly<Record<string, string>> = {
  highlands: "Bellwater Pass 320 m",
  bellwater: "Bellwater 320 m test",
  bellwater640: "Bellwater 640 m",
  "palmbay640-2": "Palm Bay 640 m",
  "pump-dusk": "Pump House at dusk",
  "pump-house": "Pump House",
  ferry: "Ferry Inn 640 m",
  "split-falls": "Split Falls",
  "oak-grove": "Oak Grove",
  "woodland-dive": "Woodland Dive",
  "lantern-tarn": "Lantern Tarn 640 m",
  "fern-falls": "Fern Falls",
  "crowded-1": "Crowded map 320 m",
  bunker: "Bunker",
};
export const startMap = "Start map";
const own = "own world", most = 4;

type Log = { phase(name: string): void };
/**
 * Says which map each stretch of a visit was on, in the logs a headset's browser already keeps: the page's title, a
 * phase in the kit's meter and one console line. A visitor's own world, and any map once edited, is only "own world".
 */
export class MapLabel {
  private seen: string[] = [];
  private wait?: ReturnType<typeof setTimeout>;
  constructor(private log: Log, private build: () => string | null, private title: (text: string) => void) {}
  /** The visit's label: its maps in order, the latest few, then the build. */
  text() {
    const maps = this.seen.length > most ? ["…", ...this.seen.slice(-most)] : this.seen;
    return [maps.join(" > ") || "The Forge", "build " + (this.build() ?? "?")].join(" · ");
  }
  /** `name` is one of Forge's own maps. Without it, the world is the visitor's, unless a name follows at once: every load clears the old one first. */
  open = (name?: string) => {
    clearTimeout(this.wait);
    if (name) this.now(name);
    else this.wait = setTimeout(() => this.now(own), 1000);
  };
  private now(name: string) {
    if (this.seen.at(-1) === name) return;
    this.seen.push(name);
    const build = "build " + (this.build() ?? "?");
    this.log.phase(name);
    this.title(name + " · The Forge · " + build);
    console.info("FORGE-MAP " + name + " · " + build);
  }
}

/**
 * Before the world starts, so the kit's meter takes this label over its own. Null, and nothing changes on the page,
 * unless this browser keeps a test log or the address asks for the meter.
 */
export function mapLabel(build: () => string | null): MapLabel | null {
  let label: MapLabel | undefined;
  const meter = startMeter({ label: () => label?.text() ?? "The Forge" });
  if (!meter) return null;
  return label = new MapLabel(meter, build, (text) => { document.title = text; });
}
