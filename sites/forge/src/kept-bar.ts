import { addViewCover } from "nswp-sdk/three";
import { whole } from "./day-names.js";
import { MAKE_YOURS, pressWords, quick, SAVING, type Press, type Said, type Where } from "./standing.js";

/** What My Worlds knows of the world on screen, for the bar, a phone and the wrist (standing.ts has the words). */
export interface Keeping {
  /** Nothing where nobody's work is on screen: a test map, or a world somebody else hosts. */
  said(): Said | undefined;
  /** False: it came too soon after the presses had changed, or while the other version is still being opened, and does nothing. */
  press(p: Press): boolean | void;
  /** Whether something still has to be said by itself: to a guest where it is kept, or that saving asks or needs them. Asked with every picture, so it costs next to nothing. */
  untold(): boolean;
  /** It is said now: the words, or nothing where they don't fit. The line on a flat screen has the presses beside it. */
  tell(): string;
  /** The small picture of the world on screen, where there is one already. */
  picture(): HTMLCanvasElement | null;
  /** How far the save of one of their worlds is, from 0 to 1, while one is being saved. */
  part(): number | undefined;
}

const line = (d: string) => '<svg viewBox="0 0 18 16" width="18" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + "</svg>";
const CLOUD = '<path d="M5.6 12.6a3.2 3.2 0 0 1-.4-6.3A4.4 4.4 0 0 1 13.6 7a2.9 2.9 0 0 1-.3 5.6"/>';
const SCREEN = line('<rect x="2.5" y="2.5" width="13" height="8.6" rx="1.3"/><path d="M6.2 13.6h5.6"/>');
/** A screen: only here. A cloud with an arrow: on its way. A cloud with a tick: in the account. A mark in a circle: something to look at. */
export const SIGNS: Record<Where, string> = {
  here: SCREEN,
  changed: SCREEN,
  look: line('<circle cx="9" cy="8" r="6"/><path d="M9 4.9v3.7M9 11v.1"/>'),
  going: line(CLOUD + '<path d="M9.4 14V8.6M7.3 10.6l2.1-2 2.1 2"/>'),
  there: line(CLOUD + '<path d="M7 11l1.9 1.9 3.3-3.7"/>'),
};
export const placeColors = `
    [data-where=here] .place{color:#f3bd62}[data-where=there] .place{color:#93d6a1}[data-where=going] .place,[data-where=changed] .place,[data-where=look] .place{color:#e6e6e6}
    .place svg{flex:none;vertical-align:-3px;margin-right:5px}
    .part{height:5px;border-radius:3px;background:#5c5c5c;overflow:hidden}.part i{display:block;height:100%;width:0;background:#f0f0f0;transition:width .35s ease-out}`;
/** The bar of a save. It says how far it is to somebody who can't see it, too. */
export function partBar(says: string) {
  const el = document.createElement("div"), fill = document.createElement("i");
  el.className = "part";
  el.setAttribute("role", "progressbar");
  el.setAttribute("aria-label", says);
  el.append(fill);
  return { el, set(part: number) { const now = Math.round(part * 100); fill.style.width = now + "%"; el.setAttribute("aria-valuenow", String(now)); } };
}

/** So long without a stroke is a pause, in ms. And so long the line that is told once stays there. */
export const PAUSE_MS = 2500, TOLD_MS = 20_000;

export const keptStyle = (wide: string) => `${placeColors}
    .where{box-sizing:border-box;overflow:hidden}.where[hidden]{display:none}
    .where .in{display:flex;align-items:center;gap:6px}
    .kept{flex:1;min-width:0;display:flex;flex-direction:row;align-items:center;justify-content:flex-start;white-space:normal;text-align:left;gap:10px;font-size:13px;font-weight:500;color:var(--muted);background:none;height:auto}
    .kept canvas{flex:none;width:38px;height:38px;border-radius:7px}.kept canvas[hidden]{display:none}
    .kept .t{min-width:0;display:block}
    .kept b{display:block;color:var(--ink);font-size:15px;line-height:1.25;font-weight:650;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .kept span.place{display:block;min-width:0;line-height:1.35}
    .kept small{display:block;font-size:12px;line-height:1.35;opacity:.72}
    .where .now{flex:none;white-space:nowrap;margin-right:8px;background:#eee;color:#181818;font-weight:650;font-size:13px;padding:0 13px;min-height:32px;border-radius:7px}
    .where .now:hover{background:#fff;color:#181818}
    .where>.part{margin:5px 12px 11px}
    @media(hover:none){.kept:hover{background:none;border-color:transparent}}
    .where .also{margin:0;padding:6px 11px 9px;border-top:1px solid var(--line);font-size:12px;line-height:1.35;color:var(--ink)}
    .where .also .part{margin-top:5px}.where [hidden]{display:none}
    .kept[data-warn] .place,.said[data-warn] p{color:#ff9d8f}
    .said p{margin:0;font-size:13px;line-height:1.4;color:var(--ink);text-wrap:pretty}
    .said div{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
    .said div:empty{display:none}
    .said button{background:#343434;padding:0 12px;border-radius:7px;font-size:13px}
    .said .two{flex-wrap:nowrap}
    .said .two button{flex:1;min-width:0;display:block;padding:0 0 7px;text-align:left;background:none;color:var(--ink);font-weight:400;font-size:12px;line-height:1.3;white-space:normal;height:auto}
    .said .two canvas{display:block;width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:7px;background:#222;margin-bottom:6px;box-sizing:border-box}
    .said .two button:first-child canvas{outline:2px solid #eee;outline-offset:-2px}
    .said .two b{display:block;font-weight:650}
    .said div:not(.two) button:first-child{background:#eee;color:#181818;font-weight:650}
    :host([data-explore]) .where:not([data-warn]){display:none}
    :host([data-drawing]) .where,:host([data-drawing]) .said{pointer-events:none}
    /* Told once: over the hint at the bottom, where no tool stands. */
    .told{position:fixed;bottom:72px;left:50%;transform:translateX(-50%);z-index:2;display:flex;align-items:center;gap:8px;pointer-events:auto;box-sizing:border-box;width:max-content;max-width:calc(100vw - 24px);
      padding:6px 6px 6px 13px;font-size:13px;line-height:1.35;color:var(--ink);border:1px solid var(--line);border-radius:10px;background:var(--panel);box-shadow:0 3px 10px #0003}
    .told[hidden],:host([data-studio]) .told,:host([data-explore]) .told{display:none}
    .told span{margin-right:4px}
    .told button{flex:none;white-space:nowrap;background:#343434;padding:0 12px;border-radius:7px;font-size:13px}
    /* It says where the world is, and no more: no color and no button until something has to be done. */
    .kept .place{color:var(--muted)}
    @media ${wide}{
      .where{flex:0 1 auto;min-width:170px;max-width:420px;margin-right:4px}
      .kept{min-height:36px;padding:2px 9px 2px 7px;gap:0;border-radius:7px}
      .kept canvas,.kept small{display:none}
      .kept b{font-size:12.5px;line-height:16px;font-weight:600}
      .kept span.place{font-size:11px;line-height:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#a9a9a9}
      .kept .place svg{width:13px;height:11px;vertical-align:-1px;margin-right:4px}
      .where .now{min-height:28px;font-size:12px;padding:0 10px;margin:0}
      .where>.part{height:2px;margin:0 9px 1px 7px}
      .where .also{display:none}
      .said{position:fixed;left:var(--name-left,var(--beside));top:calc(var(--below) - 4px);width:300px;padding:12px;border-radius:10px;z-index:3;
        pointer-events:auto;border:1px solid var(--line);background:var(--panel);box-sizing:border-box;box-shadow:0 5px 20px #0005}
    }
    @media not all and ${wide}{
      .where,.said{width:0;min-width:100%;box-sizing:border-box;border-radius:0;border-top:1px solid var(--line)}
      .kept{min-height:50px;padding:6px 10px;white-space:normal}
      .where .now{min-height:44px;font-size:14px}
      .said{padding:8px 10px 10px}
      .said div:not(.two){flex-direction:column}
      .said button{min-height:44px;font-size:14px}
      .told{bottom:88px;flex-wrap:wrap;padding:10px}
      .told span{flex:1 0 100%}
      .told button{flex:1;min-height:44px;font-size:14px}
    }
    @media(max-width:940px) and (max-height:440px){.where:not([data-warn]),.said{display:none}.kept{min-height:0;padding:3px 10px}.kept canvas{display:none}:host([data-kept=warn]){max-height:112px}}
`;

/** The name and its state in the bar, and the small card a press on it opens. */
export function keptBar(host: HTMLElement, keeping: () => Keeping | undefined, say: (words: string) => void) {
  const box = document.createElement("div"), inner = document.createElement("div"), bar = document.createElement("button"), words = document.createElement("span"), name = document.createElement("b"), line = document.createElement("span"),
    sight = document.createElement("canvas"), now = document.createElement("button"), part = partBar(SAVING), also = document.createElement("div"), other = document.createElement("span"), its = partBar("Saving another world"), since = document.createElement("small"),
    card = document.createElement("section"), more = document.createElement("p"), two = document.createElement("div"), presses = document.createElement("div");
  bar.type = now.type = "button";
  box.className = "where";
  inner.className = "in";
  bar.className = "kept";
  words.className = "t";
  line.className = "place";
  now.className = "now";
  now.onclick = () => {
    now.blur();
    const p = said?.presses[0];
    // Both versions stand in the card, and stay there until one is chosen.
    if (p === "see-other") { look(); return open(true); }
    if (p) keeping()?.press(p);
  };
  also.className = "also";
  also.setAttribute("role", "status");
  also.append(other, its.el);
  sight.width = sight.height = 96;
  sight.setAttribute("aria-hidden", "true");
  box.hidden = card.hidden = since.hidden = sight.hidden = now.hidden = also.hidden = part.el.hidden = true;
  words.append(name, line, since);
  bar.append(sight, words);
  inner.append(bar, now);
  box.append(inner, part.el, also);
  // What opens below it stands below it, also with a second line in it.
  if (typeof ResizeObserver === "function") new ResizeObserver(() => { if (box.offsetHeight) host.style.setProperty("--kept", box.offsetHeight + "px"); }).observe(box);
  card.className = "said";
  card.id = "kept-card";
  card.setAttribute("aria-label", "Where this world is kept");
  two.className = "two";
  const told = document.createElement("div"), toldWords = document.createElement("span");
  told.className = "told";
  told.setAttribute("role", "status");
  told.hidden = true;
  // What is said at the foot of the view meanwhile stands above it.
  addViewCover(() => [told.getBoundingClientRect()], "card");
  let toldAt = 0, toldFor = "";
  card.append(more, two, presses);
  bar.setAttribute("aria-controls", card.id);
  let said: Said | undefined, drawn = "", still = 0, painted = 0;
  /**
   * They look at the other version, and the card stays there with both until they choose or close it, also while they turn the
   * map. `seen`: when two were last there. The world is opened in between, and says something else for a moment.
   */
  let compares = false, seen = 0;
  const look = () => { if (keeping()?.press("see-other") !== false) { compares = true; seen = performance.now(); } };
  /** The pictures get finer while they stand there: painted again now and then. */
  const paint = (now = performance.now()) => {
    if (card.hidden || !said?.two || now - painted < 400) return;
    painted = now;
    two.querySelectorAll("canvas").forEach((to, n) => {
      const from = said!.two![n]!.picture();
      if (!from) return;
      if (to.width !== from.width || to.height !== from.height) { to.width = from.width; to.height = from.height; }
      const g = to.getContext("2d");
      g?.clearRect(0, 0, to.width, to.height);
      g?.drawImage(from, 0, 0);
    });
  };
  /** The card has the same press, with what it is for. Never two of them. */
  // Only where work is lost or another version waits. Not having an account is no reason to be asked at every glance: the card has that press.
  const besides = () => { now.textContent = said && (said.warn || said.where === "look") ? quick(said) ?? "" : ""; now.hidden = !card.hidden || !now.textContent; };
  const open = (on: boolean) => {
    card.hidden = !on || !said?.more;
    if (!card.hidden) told.hidden = true;
    if (!card.hidden && box.getBoundingClientRect) host.style.setProperty("--name-left", Math.round(box.getBoundingClientRect().left) + "px");
    bar.setAttribute("aria-expanded", String(!card.hidden));
    besides();
    painted = 0;
    paint();
  };
  open(false);
  bar.onclick = () => { bar.blur(); compares = false; open(!!card.hidden); };
  addEventListener("pointerdown", (e) => {
    if (!card.hidden && !compares && !e.composedPath().includes(card) && !e.composedPath().includes(bar)) open(false);
  }, true);
  addEventListener("keydown", (e) => {
    if (card.hidden || e.key !== "Escape") return;
    compares = false;
    open(false);
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
  let seenPicture: HTMLCanvasElement | null = null, seenAt = 0;
  /** What moves by itself: no button is made anew for it, or a press on one would be lost. */
  const move = () => {
    const at = performance.now(), picture = said?.line ? keeping()?.picture() ?? null : null;
    part.el.hidden = said?.part === undefined;
    if (said?.part !== undefined) part.set(said.part);
    also.hidden = !said?.also;
    if (said?.also) {
      const says = "Saving " + whole(said.also.name) + " to your account";
      if (other.textContent !== says) { other.textContent = says; its.el.setAttribute("aria-label", says); }
      its.set(said.also.part);
    }
    sight.hidden = !picture;
    if (picture && (picture !== seenPicture || at - seenAt > 2000)) {
      seenPicture = picture;
      seenAt = at;
      const g = sight.getContext("2d");
      g?.clearRect(0, 0, 96, 96);
      g?.drawImage(picture, 0, 0, 96, 96);
    }
  };
  const draw = () => {
    said = keeping()?.said();
    if (compares) {
      if (said?.two) seen = performance.now();
      else if (performance.now() - seen > 10_000) compares = false;
    }
    move();
    const stands = JSON.stringify(said ? { ...said, part: undefined, also: undefined } : null);
    if (stands === drawn) return paint();
    drawn = stands;
    box.hidden = !said;
    if (!said) { host.removeAttribute("data-kept"); told.hidden = true; return open(false); }
    host.setAttribute("data-kept", said.warn ? "warn" : "");
    name.textContent = whole(said.name);
    line.innerHTML = said.where ? SIGNS[said.where] : "";
    line.append(said.line);
    since.textContent = said.since ?? "";
    since.hidden = !said.since;
    if (said.presses.slice(0, 2).join() !== toldFor) told.hidden = true;
    if (said.where) box.dataset.where = said.where; else delete box.dataset.where;
    besides();
    more.textContent = said.more;
    bar.title = said.line ? said.name + " · " + said.line : said.name;
    for (const el of [box, bar, card]) el.toggleAttribute("data-warn", said.warn);
    two.replaceChildren(...(said.two ?? []).map((side, n) => {
      const b = document.createElement("button"), label = document.createElement("b"), small = document.createElement("span");
      b.type = "button";
      label.textContent = side.label;
      small.textContent = side.small;
      b.append(document.createElement("canvas"), label, small);
      // A press on the other one's picture shows it. What is on screen is on screen.
      b.disabled = !n;
      b.onclick = () => { b.blur(); look(); };
      return b;
    }));
    painted = 0;
    paint();
    presses.replaceChildren(...said.presses.map((p) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = pressWords(p, said);
      b.onclick = () => {
        b.blur();
        if (p === "see-other") return look();
        if (keeping()?.press(p) === false) return;
        compares = false;
        open(false);
      };
      return b;
    }));
    if (compares) open(!!said.two); else if (!said.more) open(false);
  };
  return {
    box, bar, card, told, draw,
    /**
     * With every picture. `busy`: a stroke is being drawn or made; `flat`: the bar is in sight; `spoken`: they are in a headset,
     * or on a phone with a panel over the bar, and it is said instead.
     */
    pause(busy: boolean, flat: boolean, spoken: boolean, now = performance.now()) {
      const it = keeping();
      if (!told.hidden && now - toldAt > TOLD_MS) told.hidden = true;
      // The card never opens by itself: the name in the bar says where the world is. What has to be said or asked is told once.
      if (busy || (!flat && !spoken) || (flat && !card.hidden) || !it?.untold()) { still = 0; return; }
      still ||= now;
      if (now - still < PAUSE_MS) return;
      still = 0;
      const words = it.tell();
      if (!words) return;
      if (spoken) return say(words);
      const offers = it.said()?.presses.slice(0, 2) ?? [];
      toldFor = offers.join();
      // What a button says needn't stand before it as well.
      toldWords.textContent = offers.includes("sign-in") ? words.replace(" " + MAKE_YOURS, "") : words;
      told.replaceChildren(toldWords, ...offers.map((p) => {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = pressWords(p, it.said());
        b.onclick = () => { b.blur(); if (keeping()?.press(p) !== false) told.hidden = true; };
        return b;
      }));
      told.hidden = false;
      toldAt = now;
    },
  };
}
