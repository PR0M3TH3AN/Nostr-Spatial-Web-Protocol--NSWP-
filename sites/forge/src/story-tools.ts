import type { UiAction } from "nswp-sdk/ui";
import type { WorldKit } from "../../shared/world.js";
import { chrLevelCards, type ChrAnchor } from "./character-level-data.js";
import type { Forge } from "./forge.js";
import { lettersLeft, lineLimit, sceneFull, sceneLimit, sceneOf, personOf, starts, type Line, type Scene, type Start } from "./story-data.js";
import { storyApply, triggers, voiceName, voices, type StoryEdit, type VoiceName } from "./story-edit.js";

const whens: Record<Start, string> = { near: "Somebody comes near", press: "They are pressed", start: "Right away", signal: "Something happened" };
type Open = { page: "script" } | { page: "line"; line: number } | { page: "events" } | { page: "words"; line?: number; back?: Open };
/** What somebody has typed so far, and what there is to say about it. */
export type Typing = { most: number; note: string; full: boolean };

/** What a character says, written on its own page: the same rows at a desk, on a phone and on the wrist. */
export class StoryTools {
  private at?: Open;
  /** The character these pages were opened for. */
  private of = 0;
  /** Typed and refused, or not sent yet: it stands in the field again. */
  private draft?: string;
  private working = false;
  constructor(private readonly kit: WorldKit, private readonly f: Forge, private readonly current: () => ChrAnchor | undefined) {}
  private get studio() { return this.f.recipe().studio; }
  private get cast() { return this.studio?.cast ?? []; }
  /** Its scene. The saved form can hold several at one character; the first is written here. */
  private get scene(): Scene | undefined {
    const id = this.current()?.id;
    for (const v of this.studio?.scenes ?? []) { const s = sceneOf(v); if (s && s.at === id) return s; }
    return;
  }
  private person(id?: number) { return this.studio?.people?.map(personOf).find((s) => s?.id === id); }
  name(id: number) {
    const who = this.cast.find((a) => a.id === id)?.who;
    return this.person(id)?.name ?? chrLevelCards.find((c) => c.who === who)?.title ?? "Somebody";
  }
  private handle(id: number) { return this.f.cast!.visit.handle(id); }
  /** One of these pages is open, in place of the character's own rows. */
  get open() {
    if (this.at && this.current()?.id !== this.of) this.leave();
    return !!this.at;
  }
  leave() { this.at = this.draft = undefined; }
  private go(at?: Open) {
    this.at = at;
    this.of = this.current()?.id ?? 0;
    this.draft = undefined;
    this.kit.controls.add();
  }
  /** Why nothing can be written just now, in a sentence. */
  private get shut() {
    return this.f.team?.active ? "Lines can’t be written yet while you build together. They play for everybody, and nothing of them is lost." : undefined;
  }
  private get line(): Line | undefined {
    const at = this.at;
    return at && "line" in at ? this.scene?.lines.find((l) => l.id === at.line) : undefined;
  }
  private async apply(...steps: StoryEdit[]) {
    if (this.working || this.shut) return;
    this.working = true;
    const a = await storyApply(this.f.workshopPage(), steps).finally(() => { this.working = false; });
    if (!a.ok) this.kit.controls.say((a.error as string) ?? "Try that again.");
    this.kit.controls.add();
    return a.ok ? a : undefined;
  }
  /** While somebody types: how much more fits, before they are at the end of it. */
  typing(text: string): Typing {
    const s = this.scene, l = this.line, by = this.current()?.id ?? 0;
    // With other words its finished sound goes, and leaves its room.
    const { clip, clipMs, ...kept } = l ?? {}, line: Line = { ...(text === l?.text ? l : kept), id: l?.id ?? 999999, by: l?.by ?? by, to: l?.to ?? 999999, text }, left = s ? lettersLeft(s, line) : 120 - text.length;
    if (left <= 0 && text.length < 120) return { most: text.length, note: sceneFull, full: true };
    return { most: text.length + left, note: text.length + left < 120 ? left + (left === 1 ? " letter" : " letters") + " left in this scene" : text.length + " of 120 letters", full: false };
  }
  private async save(text?: string) {
    const at = this.at, c = this.current(), words = text?.trim() ?? "";
    if (at?.page !== "words" || !c) return;
    const s = this.scene, l = this.line;
    this.draft = words;
    const done = l ? words === l.text || await this.apply({ do: "change", scene: s!.id, line: l.id, text: words })
      : await this.apply({ do: "write", character: this.handle(c.id), text: words, ...(s ? { scene: s.id } : {}) });
    if (done) this.go(at.back);
  }
  /** `after`: the row it was let go behind, or -1 for the first place. Called with the hand on the grip of a row (story-grip.ts). */
  async drop(row: number, after: number) {
    const s = this.scene, l = s?.lines[row], rest = s?.lines.filter((v) => v !== l);
    if (!s || !l || !rest) return;
    const behind = after < 0 ? 0 : s.lines[after]!.id;
    if (behind === l.id || (s.lines[row - 1]?.id ?? 0) === behind) return;
    await this.apply({ do: "move", scene: s.id, line: l.id, after: behind });
  }
  private async step(by: -1 | 1) {
    const s = this.scene, l = this.line, i = s && l ? s.lines.indexOf(l) : -1;
    if (i >= 0) await this.drop(i, by < 0 ? i - 2 : i + 1);
  }
  private quote(l: Line) { return "“" + l.text + "”"; }
  actions(add: (a: UiAction) => void) {
    const id = (n: string) => "fg-cast-say-" + n, c = () => this.current(), scene = () => this.scene, here = () => this.name(c()?.id ?? 0);
    const main = () => !!c() && !this.open, on = (page: Open["page"]) => !!c() && this.open && this.at!.page === page;
    const row = (n: string, seen: () => boolean, a: Omit<UiAction, "id" | "hidden">) => add({ id: id(n), hidden: () => !seen(), ...a });
    const writes = () => main() && !this.shut;
    // The character's own page.
    row("shut", () => main() && !!this.shut, { kind: "line", label: () => this.shut ?? "", act() {} });
    row("new", () => writes() && !scene(), { label: "Say something", tone: "primary", act: () => {
      if ((this.studio?.scenes?.length ?? 0) >= sceneLimit) return this.kit.controls.say("This world is full: " + sceneLimit + " scenes.");
      this.go({ page: "words" });
    } });
    row("line", () => writes() && !!scene(), { label: () => { const l = scene()?.lines[0]; return l ? (l.by === c()?.id ? "" : this.name(l.by) + " ") + this.quote(l) : ""; },
      act: () => this.go({ page: "words", line: scene()!.lines[0]!.id }) });
    row("try", () => main() && !!scene() && !this.f.story.trying, { label: "Try it", act: () => { this.f.story.attempt(scene()!.id); this.kit.controls.add(); } });
    row("stop", () => !!c() && this.f.story.trying, { label: "Stop", act: () => { this.f.story.stopTrying(); this.kit.controls.add(); } });
    row("more", () => writes() && !!scene(), { label: () => { const n = scene()?.lines.length ?? 0; return n > 1 ? "All " + n + " lines" : "More lines"; }, act: () => this.go({ page: "script" }) });
    row("when", () => writes() && !!scene(), { kind: "line", label: "When", act() {} });
    for (const when of starts) row("when-" + when, () => writes() && !!scene(), { label: () => {
      const s = scene(), what = when === "signal" && s?.when === "signal" ? triggers(this.studio).find((t) => t.channel === s.channel)?.title : undefined;
      return whens[when] + (what ? " · " + what : ""); }, on: () => scene()?.when === when,
      act: async () => { if (when === "signal") this.go({ page: "events" }); else if (scene()?.when !== when) await this.apply({ do: "when", scene: scene()!.id, when }); } });
    // Also one who says nothing: a guard has a name, too.
    row("name", writes, { kind: "field", label: "Name", holds: here, does: "Rename", about: () => "name " + c()?.id,
      act: async (v) => { await this.apply({ do: "name", character: this.handle(c()!.id), name: v?.trim() === chrLevelCards.find((x) => x.who === c()!.who)!.title ? "" : (v ?? "") }); } });
    row("voice", () => writes() && !!scene(), { kind: "line", label: "Voice", act() {} });
    for (const v of Object.keys(voices) as VoiceName[]) row("voice-" + v, () => writes() && !!scene(), { label: voices[v].title, on: () => voiceName(this.person(c()?.id)?.voice) === v,
      act: async () => {
        const by = c()!.id, said = scene()?.lines.find((l) => l.by === by)?.text;
        if (await this.apply({ do: "voice", character: this.handle(by), voice: v })) this.f.story.hear(said ?? "This is how I sound.", voices[v].voice);
      } });
    // What sets it off.
    row("events-back", () => on("events"), { label: "‹ When", act: () => this.go() });
    row("events-none", () => on("events") && !triggers(this.studio).length, { kind: "line", label: "Add a push button or an area first.", act() {} });
    for (let i = 0; i < 32; i++) row("event-" + i, () => on("events") && !!triggers(this.studio)[i], { label: () => triggers(this.studio)[i]?.title ?? "",
      on: () => scene()?.when === "signal" && scene()?.channel === triggers(this.studio)[i]?.channel,
      act: async () => { const t = triggers(this.studio)[i]; if (t && await this.apply({ do: "when", scene: scene()!.id, when: "signal", channel: t.channel })) this.go(); } });
    // The words of one line.
    row("words-title", () => on("words"), { kind: "line", label: () => "What does " + this.name(this.line?.by ?? c()?.id ?? 0) + " say?", act() {} });
    row("words-room", () => on("words"), { kind: "line", label: () => { const t = this.typing(this.draft ?? this.line?.text ?? ""); return t.full ? t.note : "Up to " + t.most + " letters"; }, act() {} });
    row("words", () => on("words") && !(this.typing(this.draft ?? this.line?.text ?? "").full && !this.line && !this.draft), { kind: "field", label: "Save", does: "Save",
      holds: () => this.draft ?? this.line?.text ?? "", about: () => "line " + c()?.id + " " + (this.line?.id ?? "new"), act: (v) => this.save(v) });
    row("words-cancel", () => on("words"), { label: "Cancel", act: () => this.go(this.at?.page === "words" ? this.at.back : undefined) });
    // All of them.
    const lines = () => scene()?.lines ?? [];
    row("script-back", () => on("script"), { label: () => "‹ " + here(), act: () => this.go() });
    row("script-count", () => on("script"), { kind: "line", label: () => lines().length + " of " + lineLimit + " lines", act() {} });
    for (let i = 0; i < lineLimit; i++) row("row-" + i, () => on("script") && !!lines()[i], { label: () => { const l = lines()[i]; return l ? this.name(l.by) + " " + this.quote(l) : ""; },
      act: () => this.go({ page: "line", line: lines()[i]!.id }) });
    row("add", () => on("script"), { label: "Add a line", tone: "primary", act: () => {
      if (this.typing("").full) return this.kit.controls.say(sceneFull);
      this.go({ page: "words", back: { page: "script" } });
    } });
    row("script-try", () => on("script") && !this.f.story.trying, { label: "Try it", act: () => { this.f.story.attempt(scene()!.id); this.kit.controls.add(); } });
    // One of them.
    const one = () => on("line") && !!this.line, change = (step: { character?: number; to?: number }) => this.apply({ do: "change", scene: scene()!.id, line: this.line!.id, ...step });
    row("line-back", () => on("line"), { label: "‹ All lines", act: () => this.go({ page: "script" }) });
    row("line-words", one, { label: () => (this.line ? this.quote(this.line) : ""), act: () => this.go({ page: "words", line: this.line!.id, back: { page: "line", line: this.line!.id } }) });
    /** Nearest first, seen from whose page this is. */
    const near = () => { const o = c(); return o ? [...this.cast].sort((a, b) => Math.hypot(a.x - o.x, a.z - o.z) - Math.hypot(b.x - o.x, b.z - o.z)) : []; };
    row("by", one, { kind: "line", label: "Who says it", act() {} });
    for (let i = 0; i < 12; i++) row("by-" + i, () => one() && !!near()[i], { label: () => this.name(near()[i]?.id ?? 0), on: () => near()[i]?.id === this.line?.by, act: async () => { await change({ character: this.handle(near()[i]!.id) }); } });
    row("to", one, { kind: "line", label: "Says it to", act() {} });
    row("to-player", one, { label: "The player", on: () => this.line?.to === undefined, act: async () => { await change({ to: 0 }); } });
    for (let i = 0; i < 12; i++) row("to-" + i, () => one() && !!near()[i] && near()[i]!.id !== this.line!.by, { label: () => this.name(near()[i]?.id ?? 0), on: () => near()[i]?.id === this.line?.to, act: async () => { await change({ to: this.handle(near()[i]!.id) }); } });
    row("up", () => one() && lines().indexOf(this.line!) > 0, { label: "Move up", act: () => this.step(-1) });
    row("down", () => one() && lines().indexOf(this.line!) < lines().length - 1, { label: "Move down", act: () => this.step(1) });
    row("out", one, { label: "Take out", tone: "warn", act: async () => { const last = lines().length === 1; if (await this.apply({ do: "takeOut", scene: scene()!.id, line: this.line!.id })) this.go(last ? undefined : { page: "script" }); } });
  }
}
