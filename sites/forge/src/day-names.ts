/** What a world is called until somebody gives it a name: by when it was begun, on their own clock. */
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const HOUR = 3600000;

/** "Thursday evening". A second one says the date too, "Thursday evening, 31 December", and one more that day is "Thursday evening 2, 31 December". */
export function dayName(at: number, taken: (name: string) => boolean): string {
  // Building at one in the morning still belongs to the night before.
  const hour = new Date(at).getHours(), day = new Date(hour < 5 ? at - 5 * HOUR : at);
  const name = DAYS[day.getDay()] + " " + (hour < 5 || hour >= 22 ? "night" : hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening");
  if (!taken(name)) return name;
  const date = ", " + day.getDate() + " " + MONTHS[day.getMonth()];
  if (!taken(name + date)) return name + date;
  let n = 2;
  while (taken(name + " " + n + date)) n++;
  return name + " " + n + date;
}

/** The same name for the eye: "evening 2," stays on one line. */
export const whole = (name: string) => name.replace(/ (\d+,)/, "\u00a0$1");

/** Kept beside the last drawing, which has no entry in any list before its first save. An older Forge moves on without it. */
export const begunText = (at: number, root: string, from?: From) => JSON.stringify(from ? [at, root, from] : [at, root]);
/** The saved world this drawing goes on from: which of its versions (`root`), the version a save of it would follow (`parent`), and when this was drawn. */
export type From = {
  world: string; root: string; parent: string | null; at: number;
  /** Up to which number of each author the edits after that version were on screen (`holds` in lasting-table.ts). Only where there were any. */
  knew?: Record<string, number>;
  /** It is that version with those edits, as it was opened: nobody has drawn on it. */
  opened?: true;
};
const numbers = (o: unknown): o is Record<string, number> => !!o && typeof o === "object" && !Array.isArray(o) && Object.entries(o).every(([tag, n]) => /^[0-9a-f]{8,16}$/.test(tag) && Number.isSafeInteger(n) && (n as number) >= 0);
/** That world, if it was written down for this very state of the drawing. Kept with the day in one entry, so it never belongs to another drawing. */
export function drawnFrom(text: string | null, root: string): From | undefined {
  try {
    const [, of, from] = JSON.parse(text ?? "[]") as [unknown, unknown, Partial<From> | undefined], hash = (s: unknown) => typeof s === "string" && /^[0-9a-f]{64}$/.test(s);
    if (of !== root || !from || !/^[0-9a-f]{24}$/.test(String(from.world)) || !hash(from.root) || !(from.parent === null || hash(from.parent)) || !Number.isSafeInteger(from.at) || from.at! <= 0) return;
    // Written, and not to be made out: then nobody can say what the drawing has of them, and it belongs to no version.
    if (from.knew !== undefined && !numbers(from.knew)) return;
    return { world: from.world!, root: from.root!, parent: from.parent!, at: from.at!, ...(from.knew ? { knew: from.knew } : {}), ...(from.opened === true ? { opened: true } : {}) };
  } catch {
    return undefined;
  }
}
/** When this drawing was begun, if that was written down for this very state of it. */
export function begunAt(text: string | null, root: string): number | undefined {
  try {
    const [at, of] = JSON.parse(text ?? "[]") as [unknown, unknown];
    return of === root && Number.isSafeInteger(at) && (at as number) > 0 ? (at as number) : undefined;
  } catch {
    return undefined;
  }
}

/** Writes the drawing as it is now, and with it its day and the world it goes on from. With no room for both the drawing alone is kept.
 * `edits`: the entries of the changes in it that this device doesn't have yet (stream-writer.ts). Then it is all of it or nothing. */
export async function writeDrawing(store: { getItem(key: string): string | null; write(prefix: string, entries: [string, string][]): Promise<void> }, prefix: string, root: string, text: string, begun?: number, from?: From, edits: [string, string][] = []) {
  const drawing: [string, string][] = [[prefix + root, text], [prefix + "last", root]], slot = prefix + "begun";
  // Something that changes it without a stroke, as another size, has no day yet.
  const day = begun ?? from?.at;
  if (edits.length) return store.write(prefix, [...drawing, ...(day || store.getItem(slot) ? [[slot, day ? begunText(day, root, from) : ""] as [string, string]] : []), ...edits]);
  if (!day && !store.getItem(slot)) return store.write(prefix, drawing);
  try {
    await store.write(prefix, [...drawing, [slot, day ? begunText(day, root, from) : ""]]);
  } catch {
    await store.write(prefix, drawing);
  }
}
