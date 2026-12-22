// A short debug log that stays on the device. Standalone: no imports, no
// network, no text from outside. An app names every event and field up front, so
// a value that isn't a number or a listed word can't be stored by mistake.
// Logging never throws: a broken log must not break the app.

/** A whole number up to a limit; one listed word; or any of up to 30 listed words. */
export type Field = number | readonly string[] | { any: readonly string[] };
export type Events = Readonly<Record<string, Readonly<Record<string, Field>>>>;
export type Schema<E extends Events = Events> = {
  app: string;
  /** What can make a frame late. Marked as it happens, read back with the frame. */
  causes: readonly string[];
  events: E;
};
type Value<F> = F extends readonly (infer W)[]
  ? W
  : F extends { any: readonly (infer W)[] }
    ? readonly W[]
    : number;
type Values<F> = { [K in keyof F]?: Value<F[K]> };

/** Every browser that can be named, and the words a person sees. */
export const browsers = {
  "quest-browser": "Quest Browser",
  bitbrowser: "BitBrowser",
  chrome: "Chrome",
  brave: "Brave",
  edge: "Edge",
  firefox: "Firefox",
  safari: "Safari",
  other: "Another browser",
} as const;
export const devices = {
  quest_3s: "Quest 3S",
  quest_3: "Quest 3",
  quest_pro: "Quest Pro",
  quest_2: "Quest 2",
  phone: "Phone",
  desktop: "Desktop",
  unspecified: "Device not given",
} as const;
export type Browser = keyof typeof browsers;
export type Device = keyof typeof devices;
/** What a test or a log ran in. The same block goes in every report a person sends. */
export type Ran = {
  browser: Browser;
  /** One to four numbers with dots. A browser that says more is cut to four. */
  browserVersion: string | null;
  /** The main number of Chromium, Gecko or WebKit. */
  engineVersion: number | null;
  /** BitBrowser only: its build as its feed names it, which starts with its date. */
  browserBuild: string | null;
  device: Device;
  /** Whether the browser said which device, or the person did. */
  deviceFrom: "browser" | "person" | null;
  /** The headset's own software version. */
  os: string | null;
  /** The kit's version. */
  kit: string | null;
  /** The day it ran, UTC. Never a time. */
  day: string;
};
export const heats = [
  "none",
  "light",
  "moderate",
  "severe",
  "critical",
] as const;
type Heat = (typeof heats)[number];
/** How hard the headset is working now. Only BitBrowser can tell, so a page never
 * guesses: anything it wasn't told is null. */
export type Reading = {
  /** Percent. */
  gpuPct: number | null;
  cpuPct: number | null;
  gpuMHz: number | null;
  /** Hundredths of a millisecond. */
  gpuMs: number | null;
  /** All of the browser's processes together. */
  ramUsedMiB: number | null;
  /** What the headset has left. */
  ramFreeMiB: number | null;
  heat: Heat | null;
  /** The headset slowed its chip down to cool off. */
  slowed: boolean | null;
  /** Percent, in tens. */
  battery: number | null;
  charging: boolean | null;
  /** Frames shown twice, and frames missed, from the headset's compositor. */
  stale: number | null;
  dropped: number | null;
};
/** The same for a whole test, from one-second readings. A pair is the middle and
 * the highest, so the hardest second and never the slowest frame. The clock's
 * pair is the lowest and the middle: a falling clock is what explains a slow run. */
export type Load = Omit<Reading, "gpuPct" | "cpuPct" | "gpuMHz" | "gpuMs"> & {
  /** How many one-second readings it comes from. */
  seconds: number;
  gpuPct: [number, number] | null;
  cpuPct: [number, number] | null;
  gpuMHz: [lowest: number, middle: number] | null;
  gpuMs: [number, number] | null;
};
const PAIRS = ["gpuPct", "cpuPct", "gpuMHz", "gpuMs"];
const LOAD = {
  gpuPct: 100,
  cpuPct: 100,
  gpuMHz: 2000,
  gpuMs: 60000,
  ramUsedMiB: 65536,
  ramFreeMiB: 65536,
  heat: heats,
  slowed: 1,
  battery: 100,
  charging: 1,
  stale: 100000,
  dropped: 100000,
} as const;
const LOADS = Object.entries(LOAD) as [keyof Reading, number | typeof heats][];
/** [tenths of a second ago, times, event, …fields in order]. Null is unknown. */
export type EventRow = [
  number,
  number,
  string,
  ...(number | string | string[] | null)[],
];
/** [tenths of a second ago, frames, slow, worst ms, causes, level, draws, triangles] */
export type SecondRow = [
  number,
  number,
  number,
  number,
  string[],
  number | null,
  number | null,
  number | null,
];
/** [tenths of a second ago, …a Reading's values in order] */
export type LoadRow = [number, ...(number | string | boolean | null)[]];
export type Report = {
  v: 2;
  app: string;
  build: string | null;
  /** Null when the app didn't say. Such a log can be read but never sent. */
  ran: Ran | null;
  events: EventRow[];
  seconds: SecondRow[];
  load: LoadRow[];
};

const MAX_FIELDS = 8;
const EVENT_ROWS = 256;
const EVENT_SIZE = 3 + MAX_FIELDS; // time, times, event, fields
const SECOND_ROWS = 600;
const SECOND_SIZE = 8;
const LOAD_ROWS = 60;
const LOAD_SIZE = 1 + LOADS.length;
const LOAD_EVERY_MS = 9_500; // Asked every ten seconds, give or take a late timer.
const KEEP_MS = 600_000;
const AWAY_MS = 10_000; // A longer gap is a hidden page or a headset put down.
const MAX_BYTES = 8192;
const LIMIT = 0x7fffffff;
const NAME = /^[a-z][a-z0-9]*(?:[-_][a-z0-9]+)*$/;

const whole = (n: unknown, max: number) =>
  typeof n === "number" && n >= 0 ? Math.min(Math.round(n), max) : -1;
/** Two leading digits: enough to debug with, too coarse to recognise a world by. */
export const about = (n: number) => {
  const unit = 10 ** Math.max(0, Math.floor(Math.log10(n || 1)) - 1);
  return Math.round(n / unit) * unit;
};
const listed = (mask: number, words: readonly string[]) =>
  words.filter((_, i) => mask & (1 << i));

const VERSION = /^\d{1,5}(?:\.\d{1,5}){0,3}$/;
const DAY = /^20\d\d-\d\d-\d\d$/;
const BUILD = /^(20\d\d-\d\d-\d\d)(?:[a-z]{1,2}|-[a-z]{1,12})?$/;
const isDay = (s: unknown): s is string => {
  if (typeof s !== "string" || !DAY.test(s)) return false;
  const t = Date.parse(s);
  return t > 0 && new Date(t).toISOString().slice(0, 10) === s;
};
const isVersion = (s: unknown) =>
  s === null || (typeof s === "string" && VERSION.test(s));
const has = (names: object, s: unknown) =>
  typeof s === "string" && Object.hasOwn(names, s);
const keys = (o: unknown, names: string) =>
  !!o &&
  typeof o === "object" &&
  !Array.isArray(o) &&
  Object.keys(o).join() === names;

/** Exactly the listed names, in order, or false. The one check for every report. */
export function checkRan(r: unknown): r is Ran {
  const o = r as Ran;
  return (
    keys(
      r,
      "browser,browserVersion,engineVersion,browserBuild,device,deviceFrom,os,kit,day",
    ) &&
    has(browsers, o.browser) &&
    isVersion(o.browserVersion) &&
    (o.engineVersion === null ||
      (isWhole(o.engineVersion, 999) && o.engineVersion > 0)) &&
    (o.browserBuild === null ||
      (o.browser === "bitbrowser" &&
        typeof o.browserBuild === "string" &&
        isDay(BUILD.exec(o.browserBuild)?.[1]))) &&
    has(devices, o.device) &&
    (o.device === "unspecified"
      ? o.deviceFrom === null
      : o.deviceFrom === "browser" || o.deviceFrom === "person") &&
    isVersion(o.os) &&
    isVersion(o.kit) &&
    isDay(o.day)
  );
}
/** Only BitBrowser, on a headset, can know how hard the headset is working. */
export const canTellLoad = (r: Ran | null) =>
  r?.browser === "bitbrowser" && r.device.startsWith("quest");

function isReading(name: keyof Reading, v: unknown) {
  if (v === null) return true;
  if (name === "heat") return heats.includes(v as Heat);
  if (name === "slowed" || name === "charging") return typeof v === "boolean";
  return (
    isWhole(v, LOAD[name]) &&
    (name !== "battery" || v % 10 === 0) &&
    (name !== "gpuMs" || v > 0) // The headset says 0 when it doesn't know.
  );
}
/** How hard the headset worked in a whole test, or null where nothing could tell. */
export function checkLoad(l: unknown, ran: Ran): l is Load | null {
  if (l === null) return true;
  const o = l as Load;
  return (
    canTellLoad(ran) &&
    keys(l, "seconds," + LOADS.map(([name]) => name).join()) &&
    isWhole(o.seconds, 600) &&
    o.seconds > 1 &&
    LOADS.some(([name]) => o[name] !== null) &&
    LOADS.every(([name]) => {
      const v: unknown = o[name];
      if (v === null || !PAIRS.includes(name)) return isReading(name, v);
      return (
        Array.isArray(v) &&
        v.length === 2 &&
        v.every((n) => n !== null && isReading(name, n)) &&
        v[0] <= v[1]
      );
    })
  );
}

/** "BitBrowser 1.9 (2026-12-21-engine)", or "Browser not recorded". */
export const browserName = (r: Ran | null | undefined) =>
  r
    ? browsers[r.browser] +
      (r.browserVersion ? " " + r.browserVersion : "") +
      (r.browserBuild ? ` (${r.browserBuild})` : "")
    : "Browser not recorded";
/** Why there are no figures from the headset, or nothing when none are expected. */
export const noLoad = (r: Ran | null | undefined) =>
  r?.browser === "quest-browser"
    ? "The Quest's own browser doesn't tell pages how hard the headset is working"
    : canTellLoad(r ?? null)
      ? "No figures for how hard the headset was working: BitBrowser gave none, or the app didn't ask"
      : "";
/** One plain phrase for each figure that is known. */
export function loadWords(l: Load | Reading): string[] {
  const both = (v: number | [number, number], unit: string, by = 1) =>
    Array.isArray(v)
      ? `${v[0] / by}${unit}, ${v[1] / by}${unit} in the highest second`
      : v / by + unit;
  return [
    l.gpuPct === null ? "" : "graphics chip " + both(l.gpuPct, "%"),
    l.cpuPct === null ? "" : "processor " + both(l.cpuPct, "%"),
    l.gpuMHz === null
      ? ""
      : Array.isArray(l.gpuMHz)
        ? `graphics clock ${l.gpuMHz[1]} MHz, ${l.gpuMHz[0]} MHz at its lowest`
        : `graphics clock ${l.gpuMHz} MHz`,
    l.gpuMs === null ? "" : "graphics time " + both(l.gpuMs, " ms", 100),
    l.ramUsedMiB === null ? "" : `browser's memory ${l.ramUsedMiB} MiB`,
    l.ramFreeMiB === null ? "" : `memory free ${l.ramFreeMiB} MiB`,
    l.heat === null ? "" : `heat ${l.heat}`,
    l.slowed === null
      ? ""
      : l.slowed
        ? "slowed down to cool"
        : "not slowed by heat",
    l.battery === null ? "" : `battery ${l.battery}%`,
    l.charging === null ? "" : l.charging ? "charging" : "not charging",
    l.stale === null ? "" : `${l.stale} frames shown twice`,
    l.dropped === null ? "" : `${l.dropped} frames missed`,
  ].filter(Boolean);
}

/** Refuses a list of names that could carry anything but fixed words. */
export function checkSchema({ app, causes, events }: Schema) {
  const words = (list: readonly string[]) => {
    if (!list.length || new Set(list).size !== list.length)
      throw Error("Empty or repeated words");
    for (const w of list)
      if (!NAME.test(w)) throw Error("Not a fixed name: " + w);
  };
  words([app]);
  if (causes.length > 30) throw Error("Too many causes");
  if (causes.length) words(causes);
  words(Object.keys(events));
  for (const fields of Object.values(events)) {
    const names = Object.keys(fields);
    if (names.length > MAX_FIELDS) throw Error("Too many fields");
    if (names.length) words(names);
    for (const f of Object.values(fields)) {
      if (typeof f === "number") {
        if (!Number.isSafeInteger(f) || f < 1 || f > LIMIT)
          throw Error("Bad limit");
      } else if ("any" in f) {
        if (f.any.length > 30) throw Error("Too many words");
        words(f.any);
      } else words(f);
    }
  }
}

function pack(r: Report): Report {
  const size = () => JSON.stringify(r).length;
  while (size() > MAX_BYTES && r.seconds.length + r.load.length) {
    r.seconds.length = Math.floor(r.seconds.length * 0.8);
    r.load.length = Math.floor(r.load.length * 0.8);
  }
  while (size() > MAX_BYTES)
    r.events.length = Math.floor(r.events.length * 0.8);
  return r;
}

export class DebugLog<E extends Events> {
  private readonly rows = new Int32Array(EVENT_ROWS * EVENT_SIZE);
  private readonly secs = new Int32Array(SECOND_ROWS * SECOND_SIZE);
  private written = 0;
  private seconds = 0;
  // This second so far: start, last frame, frames, slow, worst, its causes,
  // level, draws, triangles, slow limit. In place, so a frame makes no garbage.
  private readonly now = new Float64Array(10);
  /** Set false to stop all recording, for a before and after on a headset. */
  on = true;
  private marked = 0;
  private before = 0; // The last frame's causes: an upload often lands a frame late.
  private readonly names: readonly string[];
  private readonly lists: readonly (readonly [string, Field][])[];
  private readonly loads = new Int32Array(LOAD_ROWS * LOAD_SIZE);
  private loaded = 0;
  private earlier?: Report;
  private readonly schema: Schema<E>;
  private readonly about_: { ran: Ran | null; build?: string };
  private readonly clock: () => number;
  private readonly store?: Pick<Storage, "getItem" | "setItem" | "removeItem">;

  constructor(
    schema: Schema<E>,
    about: { ran: Ran | null; build?: string },
    clock: () => number = () => performance.now(),
    store?: Pick<Storage, "getItem" | "setItem" | "removeItem">,
  ) {
    this.schema = schema;
    this.about_ = about;
    this.clock = clock;
    this.store = store;
    checkSchema(schema);
    this.names = Object.keys(schema.events);
    this.lists = Object.values(schema.events).map((f) => Object.entries(f));
    this.setHz(72);
    this.earlier = this.takeEarlier();
  }

  /** A frame is slow when it takes over one and a half refreshes. */
  setHz(hz: number) {
    if (hz > 0) this.now[9] = 1500 / hz;
  }

  /** The number for a cause, looked up once and kept for `cause`. */
  causeId(name: string) {
    return this.schema.causes.indexOf(name);
  }
  /** Something heavy happened in this frame. Safe while drawing. */
  cause(id: number) {
    if (id >= 0) this.marked |= 1 << id;
  }

  /** Once a frame, after the picture is drawn. Writes numbers in place, and one row a second. */
  frame(now: number, level = -1, draws = -1, triangles = -1) {
    if (!this.on) {
      this.now[1] = 0; // The time it was off isn't a slow frame.
      return;
    }
    const s = this.now;
    const gap = now - s[1]!;
    const first = s[1] === 0;
    s[1] = now;
    if (first || !(gap >= 0 && gap < AWAY_MS)) {
      s[0] = now;
      s[2] = s[3] = s[4] = s[5] = 0;
      this.marked = this.before = 0;
      return;
    }
    s[2]!++;
    if (gap > s[9]!) s[3]!++;
    if (gap > s[4]!) {
      s[4] = gap;
      s[5] = this.marked | this.before;
    }
    this.before = this.marked;
    this.marked = 0;
    s[6] = level;
    s[7] = draws;
    s[8] = triangles;
    if (now - s[0]! < 1000) return;
    const at = (this.seconds++ % SECOND_ROWS) * SECOND_SIZE;
    this.secs[at] = now;
    this.secs[at + 1] = s[2]!;
    this.secs[at + 2] = s[3]!;
    this.secs[at + 3] = s[4]! + 0.5;
    this.secs[at + 4] = s[5]!;
    this.secs[at + 5] = level;
    this.secs[at + 6] = draws;
    this.secs[at + 7] = triangles;
    s[0] = now;
    s[2] = s[3] = s[4] = s[5] = 0;
  }

  /** What BitBrowser said about the headset, every ten seconds. Sooner is ignored,
   * and so is any figure from a browser that can't know. */
  load(reading: Partial<Reading>) {
    if (!this.on || !canTellLoad(this.about_.ran)) return;
    try {
      const now = this.clock();
      const last = ((this.loaded - 1) % LOAD_ROWS) * LOAD_SIZE;
      if (this.loaded && now - this.loads[last]! < LOAD_EVERY_MS) return;
      const row = [now];
      for (const [name] of LOADS) {
        const v = reading[name] ?? null;
        row.push(
          v === null || !isReading(name, v)
            ? -1
            : name === "heat"
              ? heats.indexOf(v as Heat)
              : Number(v),
        );
      }
      if (row.every((n, i) => !i || n < 0)) return;
      this.loads.set(row, (this.loaded++ % LOAD_ROWS) * LOAD_SIZE);
    } catch {
      /* The app goes on. */
    }
  }

  /** One thing that happened. Anything not on the list is kept as unknown. */
  add<K extends keyof E & string>(event: K, values: Values<E[K]> = {}) {
    if (!this.on) return;
    try {
      const id = this.names.indexOf(event);
      if (id < 0) return;
      const row = new Int32Array(EVENT_SIZE);
      row[0] = this.clock();
      row[1] = 1;
      row[2] = id;
      this.lists[id]!.forEach(([name, field], i) => {
        const v = (values as Record<string, unknown>)[name];
        row[3 + i] =
          typeof field === "number"
            ? whole(v, field)
            : "any" in field
              ? Array.isArray(v)
                ? field.any.reduce(
                    (m, w, b) => (v.includes(w) ? m | (1 << b) : m),
                    0,
                  )
                : -1
              : field.indexOf(v as string);
      });
      const last = ((this.written - 1) % EVENT_ROWS) * EVENT_SIZE;
      if (
        this.written &&
        row.every((n, i) => i < 2 || n === this.rows[last + i])
      ) {
        this.rows[last] = row[0]!;
        this.rows[last + 1]!++;
        return;
      }
      this.rows.set(row, (this.written++ % EVENT_ROWS) * EVENT_SIZE);
    } catch {
      /* The app goes on. */
    }
  }

  /** What is on the device now, newest first. Not for use while drawing. */
  report(): Report {
    const now = this.clock();
    const { app, causes } = this.schema;
    const events: EventRow[] = [];
    const seconds: SecondRow[] = [];
    const ago = (t: number) => Math.max(0, Math.round((now - t) / 100));
    for (
      let i = this.written - 1;
      i >= 0 && i >= this.written - EVENT_ROWS;
      i--
    ) {
      const at = (i % EVENT_ROWS) * EVENT_SIZE;
      const [t, times, id, ...cells] = this.rows.subarray(at, at + EVENT_SIZE);
      if (now - t! > KEEP_MS) break;
      events.push([
        ago(t!),
        times!,
        this.names[id!]!,
        ...this.lists[id!]!.map(([, field], c) => {
          const n = cells[c]!;
          if (n < 0) return null;
          if (typeof field === "number") return n;
          return "any" in field ? listed(n, field.any) : field[n]!;
        }),
      ]);
    }
    for (
      let i = this.seconds - 1;
      i >= 0 && i >= this.seconds - SECOND_ROWS;
      i--
    ) {
      const at = (i % SECOND_ROWS) * SECOND_SIZE;
      const [t, frames, slow, worst, mask, level, draws, triangles] =
        this.secs.subarray(at, at + SECOND_SIZE);
      if (now - t! > KEEP_MS) break;
      const known = (n: number) => (n < 0 ? null : n);
      seconds.push([
        ago(t!),
        frames!,
        slow!,
        worst!,
        listed(mask!, causes),
        known(level!),
        draws! < 0 ? null : about(draws!),
        triangles! < 0 ? null : about(triangles!),
      ]);
    }
    const load: LoadRow[] = [];
    for (let i = this.loaded - 1; i >= 0 && i >= this.loaded - LOAD_ROWS; i--) {
      const at = (i % LOAD_ROWS) * LOAD_SIZE;
      const [t, ...cells] = this.loads.subarray(at, at + LOAD_SIZE);
      if (now - t! > KEEP_MS) break;
      load.push([
        ago(t!),
        ...LOADS.map(([name], c) => {
          const n = cells[c]!;
          if (n < 0) return null;
          if (name === "heat") return heats[n]!;
          return name === "slowed" || name === "charging" ? n === 1 : n;
        }),
      ]);
    }
    const { ran, build } = this.about_;
    return {
      v: 2,
      app,
      build: /^[0-9a-f]{8}$/.test(build ?? "") ? build! : null,
      ran: checkRan(ran) ? { ...ran } : null,
      events,
      seconds,
      load,
    };
  }

  /** The report, cut to its size limit. Events stay; the oldest seconds go first. */
  packed(): Report {
    return pack(this.report());
  }
  /** The page before this one, as a copy: checked when it was read, and cut to the
   * same limit. Its times count back from when that page closed, so describe it
   * with "before it closed". */
  previous(): Report | undefined {
    return this.earlier && pack(structuredClone(this.earlier));
  }

  /** For a person to read or copy: this page, then the one before it. */
  text() {
    const now = describe(this.report(), this.schema);
    return this.earlier
      ? `${now}\n\nThe page before this one\n${describe(this.earlier, this.schema, "before it closed")}`
      : now;
  }

  /** Keep the log for the next page, or for another page of the same site. For
   * `pagehide` and failures, never while drawing. */
  keep(store: Pick<Storage, "setItem"> | undefined = this.store) {
    try {
      store?.setItem(
        keyOf(this.schema),
        JSON.stringify({ at: Date.now(), report: this.packed() }),
      );
    } catch {
      /* Private mode or a full store: this page's log is still here. */
    }
  }
  /** Forget everything, here and in the tab. */
  clear() {
    this.written = this.seconds = this.loaded = 0;
    this.earlier = undefined;
    if (this.store) forgetKept(this.schema, this.store);
  }
  private takeEarlier() {
    if (!this.store) return;
    const kept = readKept(this.schema, this.store);
    forgetKept(this.schema, this.store); // If that fails, it's shown once more.
    return kept?.report;
  }
}

const keyOf = (schema: Schema) => "bitpulse.debug." + schema.app;
const DAY_MS = 86_400_000;
/** Remove what another page kept, for a person's own "clear". */
export function forgetKept(schema: Schema, store: Pick<Storage, "removeItem">) {
  try {
    store.removeItem(keyOf(schema));
  } catch {
    /* Nothing was kept. */
  }
}
/** What another page kept in the last day, checked, and left where it is. */
export function readKept(
  schema: Schema,
  store: Pick<Storage, "getItem">,
  now = Date.now(),
): { at: number; report: Report } | undefined {
  try {
    const kept = JSON.parse(store.getItem(keyOf(schema)) ?? "null");
    const age = now - kept?.at;
    if (age >= 0 && age < DAY_MS && checkReport(kept.report, schema))
      return { at: kept.at, report: kept.report };
  } catch {
    /* Nothing that can be read. */
  }
  return;
}

const isWhole = (n: unknown, max = LIMIT): n is number =>
  Number.isSafeInteger(n) && (n as number) >= 0 && (n as number) <= max;
const isSet = (v: unknown, words: readonly string[]) =>
  Array.isArray(v) &&
  new Set(v).size === v.length &&
  v.every((w) => words.includes(w as string));

/** Exactly the listed names and numbers in range, or false. For whoever receives
 * a report, and for what an earlier page left behind. */
export function checkReport(r: unknown, schema: Schema): r is Report {
  const o = r as Report;
  return (
    !!o &&
    typeof o === "object" &&
    Object.keys(o).join() === "v,app,build,ran,events,seconds,load" &&
    o.v === 2 &&
    o.app === schema.app &&
    (o.build === null ||
      (typeof o.build === "string" && /^[0-9a-f]{8}$/.test(o.build))) &&
    (o.ran === null || checkRan(o.ran)) &&
    Array.isArray(o.events) &&
    o.events.length <= EVENT_ROWS &&
    o.events.every((row) => {
      if (!Array.isArray(row)) return false;
      const [ago, times, name, ...cells] = row;
      if (typeof name !== "string" || !Object.hasOwn(schema.events, name))
        return false;
      const fields = Object.values(schema.events[name]!);
      return (
        isWhole(ago, KEEP_MS / 100) &&
        isWhole(times) &&
        cells.length === fields.length &&
        fields.every((f, i) => {
          const v = cells[i];
          if (v === null) return true;
          if (typeof f === "number") return isWhole(v, f);
          return "any" in f ? isSet(v, f.any) : f.includes(v as string);
        })
      );
    }) &&
    Array.isArray(o.seconds) &&
    o.seconds.length <= SECOND_ROWS &&
    o.seconds.every(
      (row) =>
        Array.isArray(row) &&
        row.length === SECOND_SIZE &&
        isWhole(row[0], KEEP_MS / 100) &&
        row.slice(1, 4).every((n) => isWhole(n)) &&
        isSet(row[4], schema.causes) &&
        row.slice(5).every((n) => n === null || isWhole(n)),
    ) &&
    Array.isArray(o.load) &&
    o.load.length <= (canTellLoad(o.ran) ? LOAD_ROWS : 0) &&
    o.load.every(
      (row) =>
        Array.isArray(row) &&
        row.length === LOAD_SIZE &&
        isWhole(row[0], KEEP_MS / 100) &&
        LOADS.every(([name], i) => isReading(name, row[i + 1])),
    )
  );
}

/** Plain lines, oldest first, built only from listed names and numbers. */
export function describe(r: Report, schema: Schema, since = "ago") {
  const when = (tenths: number) => `${(tenths / 10).toFixed(1)} s ${since}`;
  const lines: [number, string][] = [];
  for (const [ago, times, name, ...cells] of r.events) {
    const parts = Object.keys(schema.events[name]!).flatMap((f, i) => {
      const v = cells[i];
      if (v === null || v === undefined) return [];
      return `${f} ${Array.isArray(v) ? v.join("+") || "none" : v}`;
    });
    const again = times > 1 ? ` ×${times}` : "";
    lines.push([ago, [name + again, ...parts].join(" · ")]);
  }
  for (const [
    ago,
    frames,
    slow,
    worst,
    causes,
    level,
    draws,
    tris,
  ] of r.seconds) {
    if (!slow) continue; // A smooth second says nothing.
    lines.push([
      ago,
      [
        `slow second · ${slow} of ${frames} frames late · worst ${worst} ms`,
        causes.length ? `with ${causes.join("+")}` : "",
        level === null ? "" : `level ${level}`,
        draws === null ? "" : `${draws} draws`,
        tris === null ? "" : `${tris} triangles`,
      ]
        .filter(Boolean)
        .join(" · "),
    ]);
  }
  for (const [ago, ...cells] of r.load)
    lines.push([
      ago,
      [
        "headset",
        ...loadWords(
          Object.fromEntries(
            LOADS.map(([name], i) => [name, cells[i]]),
          ) as Reading,
        ),
      ].join(" · "),
    ]);
  const smooth = r.seconds.filter(([, , slow]) => !slow).length;
  return [
    [
      r.app,
      `build ${r.build ?? "?"}`,
      browserName(r.ran),
      ...(r.ran
        ? [
            r.ran.engineVersion === null ? "" : `engine ${r.ran.engineVersion}`,
            devices[r.ran.device],
            r.ran.os === null ? "" : `headset software ${r.ran.os}`,
            r.ran.kit === null ? "" : `kit ${r.ran.kit}`,
            `${r.ran.day} UTC`,
          ]
        : []),
      // A page that draws no world has no seconds to count.
      r.seconds.length ? `${smooth} of ${r.seconds.length} seconds smooth` : "",
    ]
      .filter(Boolean)
      .join(" · "),
    ...(noLoad(r.ran) && !r.load.length ? [noLoad(r.ran)] : []),
    ...lines
      .reverse() // The report is newest first, and sorting keeps ties as they are.
      .sort((a, b) => b[0] - a[0])
      .map(([t, text]) => `${when(t)} · ${text}`),
  ].join("\n");
}
