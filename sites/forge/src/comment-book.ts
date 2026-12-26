// Where comments are kept on this device: by world, whatever version is open. Each comment has a key of its own, so a stroke
// writes one drawing and two tabs don't overwrite each other.
//
//   <account>comments:v2:<world>:<comment>        a finished one
//   <account>comments:v2:<world>:draft:<comment>  a drawing that isn't finished
//   <account>comments:v2:<world>:carried          deleted ones whose older place couldn't be changed, so they don't come back
//   <account>comments:v2:local-<id>:…             the same for a world that was never saved, with
//   <account>comments:v2:local-<id>:roots         the versions it has been, by which it is found again
//
// Before 24 December 2026 one record held up to 32 comments of one version: <account>comments:v1:<world or "local">:<root>. Those
// are read, copied, and left as they are; only what a person deletes or takes back here goes there too. Where a copy finds no room, the old one goes on being shown from its old place.
import { isHex64 } from "@nswp/core";
import { id, validId } from "./library.js";
import {
  DRAWING_ONLY, feedback, fromFeedback, limits, validComment, type Comment, type Ink, type Mark,
} from "./comments.js";

export type Store = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;
/** Room for one world. Only a new comment is ever refused for it, never one that is already there hidden. */
export const room = { saved: 200, chars: 1_000_000 };
/** What the old record could hold. */
const old = { saved: 32, chars: 240_000 };
/** The versions an unsaved world remembers. */
const TRAIL = 400;

interface Page { draft: Comment | null; saved: Comment[] }
function oldPage(raw: string, root: string, world: string | null): Page | null {
  try {
    if (raw.length > old.chars) return null;
    const page: Page = JSON.parse(raw);
    return page && Array.isArray(page.saved) && page.saved.length <= old.saved &&
      (page.draft === null || validComment(page.draft, root, world)) &&
      page.saved.every((c) => validComment(c, root, world) && !!c.text.trim()) &&
      new Set(page.saved.map((c) => c.id)).size === page.saved.length
      ? page : null;
  } catch {
    return null;
  }
}
/** Two different comments can have one id. The second gets another, always the same one. These are the ids to try, its own first. */
const OLD = /:v1:(local|[0-9a-f]{24}):([0-9a-f]{64})$/;
const idsFor = (c: Comment) => [c.id, ...[0, 20, 40].map((at) =>
  Array.from(c.id, (h, i) => (parseInt(h, 16) ^ parseInt(c.root[at + i], 16)).toString(16)).join(""))];
/** Whether somebody wrote words for it. */
const said = (c: Comment) => !!c.text.trim() && c.text !== DRAWING_ONLY;
/** Whether `a` has everything that `b` has: its strokes, and its words if there are any. */
const covers = (a: Comment, b: Comment) => {
  const marks = new Set(a.marks.map((m) => JSON.stringify(m)));
  return (!said(b) || a.text.trim() === b.text.trim()) && b.marks.every((m) => marks.has(JSON.stringify(m)));
};

/** One comment, and every place on this device that holds a copy of it. */
interface Kept { c: Comment; places: Place[] }
interface Place { key: string; /** Its id there. */ id: string; /** In an old record of many. */ page?: true; /** Unfinished there. */ drawing?: true }
/** Which comment it is in an older place. Dealing with a drawing says nothing about words written for it later. */
const mark = (p: Place, root: string) => p.id + root.slice(0, 16) + (p.drawing ? "d" : "");

export class Notebook {
  /** The world's own place, or an unsaved world's. */
  readonly shelf: string;
  /** Records that can't be read. They are left as they are. */
  unread = 0;
  private readonly base: string;
  private list: Kept[] = [];
  /** `raw`: what its own key holds. `places`: the other places that hold a copy. */
  private drawing: { c: Comment; raw: string | null; places: Place[] } | null = null;
  /** The drawing was begun or changed since this book was opened. One only found here comes back by itself. */
  touched = false;
  private chars = 0;
  private full = false;
  private undone: Comment[] = [];
  private carried = new Set<string>();
  /** The versions an unsaved world has been, or a world is known by. */
  private readonly known: Set<string>;
  /** Places of unsaved drawings with comments that stand nowhere else, by the versions those were. None of them is known as this world. */
  private readonly strays = new Map<string, string[]>();

  get draft(): Comment | null { return this.drawing?.c ?? null; }
  /** Newest first. */
  get saved(): Comment[] { return this.list.map((k) => k.c); }
  get canRedo() { return this.undone.length > 0; }
  get empty() { return !this.drawing && !this.list.length; }

  constructor(
    private readonly store: Store,
    private readonly prefix: string,
    /** The version that is open. It may change while the book is. */
    public root: string,
    readonly world: string | null,
    /** Versions the world's list knows, and the place of the unsaved drawing this page has shown until now. */
    from: { versions?: readonly string[]; shelf?: string } = {},
  ) {
    if (!isHex64(root) || (world !== null && !validId(world))) throw Error("No review target.");
    const all: string[] = [], mine = prefix + "comments:";
    for (let i = 0; i < store.length; i++) {
      const key = store.key(i);
      if (key?.startsWith(mine)) all.push(key);
    }
    this.known = new Set([root, ...(from.versions ?? [])]);
    // Unsaved worlds are found again by a version they have been.
    const shelves = all.flatMap((key) => {
      const shelf = /:v2:(local-[0-9a-f]{24}):roots$/.exec(key)?.[1];
      return shelf && (shelf === from.shelf || this.trail(shelf).some((r) => this.known.has(r))) ? [shelf] : [];
    }).sort();
    this.shelf = world ?? from.shelf ?? shelves[0] ?? "local-" + id();
    this.base = prefix + "comments:v2:" + this.shelf + ":";
    if (!world) for (const r of this.trail(this.shelf)) this.known.add(r);
    try { for (const s of JSON.parse(store.getItem(this.base + "carried") ?? "[]")) if (typeof s === "string") this.carried.add(s); } catch { /* at worst one deleted elsewhere shows again */ }

    const own = this.read(all, this.shelf);
    this.list = own.saved;
    this.chars = this.list.reduce((n, k) => n + JSON.stringify(k.c).length, 0);
    // Two tabs can each leave a drawing. The newest goes on; the others stand in the list.
    for (const d of own.drafts) this.carry(d.c, [d.place], true, d.apart);

    for (const shelf of shelves) {
      if (shelf === this.shelf) continue;
      const other = this.read(all, shelf);
      for (const k of other.saved) this.carry(k.c, k.places);
      for (const d of other.drafts) this.carry(d.c, [d.place], true, d.apart);
    }
    for (const key of all) {
      const at = OLD.exec(key);
      if (!at || (at[1] === "local" ? !this.known.has(at[2]) : at[1] !== world)) continue;
      const raw = store.getItem(key), page = raw === null ? null : oldPage(raw, at[2], at[1] === "local" ? null : at[1]);
      if (!page) { this.unread++; continue; }
      for (const c of page.saved) this.carry(c, [{ key, id: c.id, page: true }]);
      // A drawing goes on in the version it was begun on. From any other it is a comment without words.
      if (page.draft) this.carry(page.draft, [{ key, id: page.draft.id, page: true, drawing: true }], at[2] === root);
    }
    this.list.sort((a, b) => b.c.created - a.c.created);
    if (!this.empty) this.seen(root);

    const held = new Map<string, Set<string>>();
    for (const key of all) {
      const [, shelf, name] = /:v2:(local-[0-9a-f]{24}|[0-9a-f]{24}):(?:draft:)?([0-9a-f]{24})$/.exec(key) ?? [];
      if (name) held.set(shelf, (held.get(shelf) ?? new Set()).add(name));
    }
    for (const [shelf, names] of held)
      if (shelf.startsWith("local-") && shelf !== this.shelf && !shelves.includes(shelf) &&
        [...names].some((name) => ![...held].some(([other, theirs]) => other !== shelf && theirs.has(name)))) this.strays.set(shelf, this.trail(shelf));
  }
  /** Whether comments lie here that no world is known to have. */
  get astray() { return this.strays.size > 0; }
  /** `roots`: versions this drawing came from, as the drawings on this device show. What was said on them comes in; its old place stays. */
  cameFrom(roots: readonly string[]): boolean {
    const n = this.list.length;
    for (const [shelf, trail] of this.strays) {
      if (!trail.some((r) => roots.includes(r))) continue;
      this.strays.delete(shelf);
      for (const r of trail) this.known.add(r);
      const all = Array.from({ length: this.store.length }, (_, i) => this.store.key(i)!), other = this.read(all, shelf);
      for (const k of other.saved) this.carry(k.c, k.places);
      // Not as the drawing to go on with: they may just have begun another.
      for (const d of other.drafts) this.carry(d.c, [d.place], false, d.apart);
    }
    if (this.list.length === n) return false;
    this.list.sort((a, b) => b.c.created - a.c.created);
    this.seen(this.root);
    return true;
  }

  private trail(shelf: string): string[] {
    try {
      const roots = JSON.parse(this.store.getItem(this.prefix + "comments:v2:" + shelf + ":roots") ?? "[]");
      return Array.isArray(roots) ? roots.filter(isHex64) : [];
    } catch {
      return [];
    }
  }
  /** Whether this world has been that version. */
  was(root: string | null) { return !!root && this.known.has(root); }
  /** An unsaved world is now this version: its comments are found again by it. */
  seen(root: string) {
    this.root = root;
    this.remember(root);
  }
  /** Its comments are found by this version, too, whichever stands on screen. */
  remember(root: string) {
    this.known.add(root);
    if (this.world) return;
    const key = this.base + "roots", before = this.trail(this.shelf);
    if (before.at(-1) === root) return;
    try {
      this.store.setItem(key, JSON.stringify([...before.filter((r) => r !== root), root].slice(-TRAIL)));
    } catch { /* The comments are kept. In a full browser they are only found from the versions known before. */ }
  }

  private read(all: string[], shelf: string) {
    const base = this.prefix + "comments:v2:" + shelf + ":", saved: Kept[] = [], drafts: { c: Comment; place: Place; apart: boolean }[] = [];
    for (const key of all) {
      if (!key.startsWith(base)) continue;
      const at = /^(draft:)?([0-9a-f]{24})$/.exec(key.slice(base.length));
      if (!at) continue;
      const raw = this.store.getItem(key), c = raw === null ? null : this.one(raw, at[2]);
      if (!c || (!at[1] && !c.text.trim())) this.unread++;
      else if (at[1]) drafts.push({ c, place: { key, id: c.id, drawing: true }, apart: false });
      else saved.push({ c, places: [{ key, id: c.id }] });
    }
    // Cut off while a drawing became a comment: the comment counts. A drawing with more strokes than that stands apart.
    for (const { c, places } of saved) {
      const i = drafts.findIndex((d) => d.c.id === c.id);
      if (i < 0) continue;
      if (covers(c, drafts[i].c)) places.push(drafts.splice(i, 1)[0].place);
      else drafts[i].apart = true;
    }
    saved.sort((a, b) => b.c.created - a.c.created);
    drafts.sort((a, b) => b.c.created - a.c.created || a.c.id.localeCompare(b.c.id));
    return { saved, drafts };
  }
  /** One record. A comment from before the world was saved has no world of its own. */
  private one(raw: string, name: string): Comment | null {
    try {
      const c: Comment = JSON.parse(raw);
      return raw.length <= limits.chars && c?.id === name && isHex64(c.root) &&
        (validComment(c, c.root, null) || (this.world !== null && validComment(c, c.root, this.world))) ? c : null;
    } catch {
      return null;
    }
  }

  /**
   * Brings one in from a place that holds it, unless it stands here already or was dealt with. Words always
   * come into sight: an older Forge can finish a drawing after it was copied here.
   * `goesOn`: a drawing may be drawn on. `apart`: it has more than the comment of the same id.
   */
  private carry(c: Comment, from: Place[], goesOn = false, apart = false) {
    const ids = idsFor(c), kin = this.list.filter((k) => k.c.root === c.root && ids.includes(k.c.id));
    const drawn = this.drawing?.c.root === c.root && ids.includes(this.drawing.c.id) ? this.drawing : null;
    const there = kin.find((k) => covers(k.c, c)) ?? (drawn && covers(drawn.c, c) ? drawn : null);
    if (there) return void there.places.push(...from);
    if (!from[0].key.startsWith(this.base) && this.carried.has(mark(from[0], c.root))) return;
    // The same one with less, copied before the words were there.
    const less = said(c) && kin.find((k) => covers(c, k.c));
    if (less) {
      this.list.splice(this.list.indexOf(less), 1);
      this.chars -= JSON.stringify(less.c).length;
      return this.finished({ ...c, id: less.c.id }, [...from, ...less.places]);
    }
    if (!said(c)) {
      // Fewer strokes here than there: they were undone here.
      const same = apart ? null : kin.find((k) => k.c.id === c.id) ?? (drawn?.c.id === c.id ? drawn : null);
      if (same) return void same.places.push(...from);
      if (goesOn && !this.drawing) return this.goOn({ ...c, id: this.free(c, "draft:") ?? id() }, from);
    } else if (drawn?.c.id === c.id) {
      const place: Place = { key: this.base + "draft:" + c.id, id: c.id, drawing: true };
      const places = [...(drawn.raw === null ? [] : [place]), ...drawn.places];
      if (covers(c, drawn.c)) {
        // The drawing was finished there. Its own copy goes first, which makes room.
        this.drawing = null;
        from = [...from, ...places.filter((p) => !this.dropped(p))];
      } else {
        // It was drawn on here as well: both stay, and the comment keeps the id.
        this.goOn({ ...drawn.c, id: this.free(drawn.c, "draft:") ?? id() }, places);
      }
    }
    const name = this.free(c);
    if (name) this.finished({ ...c, id: name }, from);
    else this.unread++;
  }
  /** The first of its ids that nothing else has here, an unreadable record included. */
  private free(c: Comment, draft = "") {
    return idsFor(c).find((name) => {
      if (this.draft?.id === name || this.list.some((k) => k.c.id === name) || this.store.getItem(this.base + name) !== null) return false;
      const raw = draft && this.store.getItem(this.base + draft + name);
      return !raw || raw === JSON.stringify({ ...c, id: name });
    });
  }
  /** The drawing to go on with. Without room it is only shown, and its other places keep it. */
  private goOn(c: Comment, places: Place[]) {
    const key = this.base + "draft:" + c.id, raw = JSON.stringify(c), now = this.store.getItem(key);
    this.drawing = { c, raw: now, places: places.filter((p) => p.key !== key) };
    try {
      if (now === null) this.store.setItem(key, raw);
      this.drawing.raw = now ?? raw;
      this.drawing.places = this.drawing.places.filter((p) => !this.dropped(p));
    } catch { /* No room. */ }
  }
  /** Drops an unfinished copy of the world's own, once another place holds all of it. */
  private dropped(p: Place): boolean {
    return p.key.startsWith(this.base + "draft:") && this.takenOut(p);
  }
  /** Copies one to the world's own place. Without room it is shown from where it is. */
  private finished(c: Comment, places: Place[]) {
    const now = c.text.trim() ? c : { ...c, text: DRAWING_ONLY }, raw = JSON.stringify(now), key = this.base + now.id;
    if (!this.full && this.chars + raw.length <= room.chars) {
      try {
        this.store.setItem(key, raw);
        places = [{ key, id: now.id }, ...places.filter((p) => p.key !== key && !this.dropped(p))];
      } catch {
        this.full = true;
      }
    }
    this.chars += raw.length;
    this.list.push({ c: now, places });
  }

  /** Takes one out of a place. That only makes the store smaller, so it works in a full browser. */
  private takenOut(p: Place): boolean {
    try {
      if (!p.page) { this.store.removeItem(p.key); return true; }
      const raw = this.store.getItem(p.key), at = OLD.exec(p.key)!;
      if (raw === null) return true;
      const page = oldPage(raw, at[2], at[1] === "local" ? null : at[1]);
      if (!page) return false;
      if (p.drawing ? page.draft?.id !== p.id : !page.saved.some((c) => c.id === p.id)) return true;
      this.store.setItem(p.key, JSON.stringify(p.drawing ? { draft: null, saved: page.saved }
        : { draft: page.draft, saved: page.saved.filter((c) => c.id !== p.id) }));
      return true;
    } catch {
      return false;
    }
  }
  /**
   * Takes one out of its own key and every other place. Where a place can't be changed, a note keeps it from
   * coming back. That note needs room, so it is last. Without it nothing is claimed: the places that still
   * hold it are returned, its own key among them.
   */
  private takeAway(key: string, places: Place[], root: string): Place[] {
    const own = places.find((p) => p.key === key), had = this.store.getItem(key);
    let stay = places.filter((p) => p !== own && !this.takenOut(p));
    this.store.removeItem(key);
    stay = stay.filter((p) => !this.takenOut(p));
    if (!stay.length) return [];
    const carried = new Set([...this.carried, ...stay.map((p) => mark(p, root))]);
    try {
      this.store.setItem(this.base + "carried", JSON.stringify([...carried]));
      this.carried = carried;
      return [];
    } catch {
      try {
        if (had !== null) this.store.setItem(key, had);
        return own ? [own, ...stay] : stay;
      } catch {
        return stay;
      }
    }
  }
  private write(c: Comment | null) {
    const before = this.drawing, key = this.base + "draft:" + (c ?? before!.c).id;
    if (this.store.getItem(key) !== (before && before.c.id === (c ?? before.c).id ? before.raw : null))
      throw Error("This drawing changed in another tab. Open Comments again.");
    if (c) {
      const raw = JSON.stringify(c);
      if (!validComment(c, c.root, c.world)) throw Error("This drawing can't be kept.");
      this.store.setItem(key, raw);
      this.drawing = { c, raw, places: before?.c.id === c.id ? before.places.filter((p) => !this.dropped(p)) : [] };
      this.touched = true;
      this.seen(this.root);
    } else {
      // An old copy must not bring it back.
      const left = this.takeAway(key, before!.places, before!.c.root);
      if (left.length) {
        this.drawing = { ...before!, raw: this.store.getItem(key), places: left };
        throw Error("This drawing can't be taken back: an old record of it can't be changed. It is still here.");
      }
      this.drawing = null;
      this.touched = false;
    }
  }
  append(mark: Mark, view: Comment["view"], ink: Ink, weight = 1, object?: Comment["object"]) {
    const draft = this.draft ?? {
      id: id(), root: this.root, world: this.world, created: Date.now(), view, ink, weight, text: "", marks: [],
      ...(object ? { object } : {}),
    };
    if (draft.marks.length >= limits.marks) throw Error("Save this drawing before adding more strokes.");
    this.write({ ...draft, marks: [...draft.marks, mark] });
    this.undone = [];
  }
  recolor(ink: Ink) {
    if (!this.draft) return;
    this.write({ ...this.draft, ink });
    this.undone = this.undone.map((c) => ({ ...c, ink }));
  }
  undo() {
    const d = this.draft;
    if (!d) return;
    this.write(d.marks.length === 1 ? null : { ...d, marks: d.marks.slice(0, -1) });
    this.undone.push(d);
  }
  redo() {
    const d = this.undone.at(-1);
    if (!d) return;
    this.write(d);
    this.undone.pop();
  }
  private roomFor(c: Comment) {
    if (this.list.length >= room.saved || this.chars + JSON.stringify(c).length > room.chars)
      throw Error("This world has no room for more comments. Delete one first. Nothing was lost.");
  }
  private add(c: Comment, key: string, older: Place[] = []) {
    this.chars += JSON.stringify(c).length;
    this.list.unshift({ c, places: [{ key, id: c.id }, ...older] });
  }
  save(text: string): Comment {
    const { draft } = this;
    if (!draft) throw Error("Place a pin or draw first.");
    if (!text.trim() || text.length > limits.text) throw Error("Enter 1–500 characters.");
    const c = { ...draft, text: text.trim() }, key = this.base + c.id;
    this.roomFor(c);
    if (this.store.getItem(this.base + "draft:" + c.id) !== this.drawing!.raw) throw Error("This drawing changed in another tab. Open Comments again.");
    // The comment first, then its drawing goes: cut off in between, both are there and the comment counts.
    this.store.setItem(key, JSON.stringify(c));
    this.store.removeItem(this.base + "draft:" + c.id);
    this.add(c, key, this.drawing!.places.filter((p) => !this.dropped(p)));
    this.drawing = null;
    this.touched = false;
    this.undone = [];
    return c;
  }
  /** Whether a review belongs to this world, on any of its versions. */
  takes(e: Pick<Comment, "id" | "root" | "world">) {
    return e.world === null ? (this.world === null && this.known.has(e.root)) || this.list.some((k) => k.c.id === e.id && k.c.root === e.root)
      : e.world === this.world;
  }
  import(comment: Comment) {
    const incoming = fromFeedback(feedback(comment));
    if (!this.takes(incoming)) throw Error("Open the same world before loading this review.");
    const prior = this.list.find((k) => k.c.id === incoming.id)?.c;
    if (prior) {
      if (feedback(prior) !== feedback(incoming)) throw Error("A different local comment has this ID.");
      return;
    }
    if (incoming.id === this.draft?.id) throw Error("Finish your local draft first.");
    this.roomFor(incoming);
    const key = this.base + incoming.id;
    this.store.setItem(key, JSON.stringify(incoming));
    this.add(incoming, key);
    this.seen(this.root);
  }
  /** Takes one comment off this device, its copies in older places too. Everything beside it there stays. */
  remove(comment: Comment) {
    const at = this.list.findIndex((k) => k.c.id === comment.id);
    if (at < 0) return;
    const { c, places } = this.list[at], left = this.takeAway(this.base + c.id, places, c.root);
    if (left.length) {
      this.list[at].places = left;
      throw Error("This comment can't be deleted: an old record of it can't be changed. It is still here.");
    }
    this.chars -= JSON.stringify(c).length;
    this.list.splice(at, 1);
  }
}

type Version = { root: string; date: number };
const day = (at: number) => new Date(at).toLocaleDateString(undefined, { day: "numeric", month: "short" });
/** A quiet word for a comment that wasn't made on the version that is open, or "". */
export function versionWords(c: Pick<Comment, "root">, open: string, versions: readonly Version[] = []): string {
  if (c.root === open) return "";
  const at = versions.find((v) => v.root === c.root)?.date, now = versions.find((v) => v.root === open)?.date;
  const newest = Math.max(...versions.map((v) => v.date));
  if (at === undefined) return now === undefined || now === newest ? "Made on an earlier version" : "Made on another version";
  return "Made on " + (now !== undefined && at > now ? "a later" : "an earlier") + " version · " + day(at);
}
