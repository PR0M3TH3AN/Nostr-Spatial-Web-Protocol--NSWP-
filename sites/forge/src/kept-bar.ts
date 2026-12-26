import { whole } from "./day-names.js";
import { PRESSES, type Press, type Said } from "./standing.js";

/** What My Worlds knows of the world on screen, for the bar, a phone and the wrist (standing.ts has the words). */
export interface Keeping {
  /** Nothing where nobody's work is on screen: a test map, or a world somebody else hosts. */
  said(): Said | undefined;
  /** False: it came too soon after the presses had changed, or while the other version is still being opened, and does nothing. */
  press(p: Press): boolean | void;
  /** Whether somebody without an account has built something and still has to hear where it is kept. Asked with every picture, so it costs next to nothing. */
  untold(): boolean;
  /** It is said now, once in this browser: the words, or nothing where they don't fit. */
  tell(): string;
}

/** So long without a stroke is a pause, in ms. */
export const PAUSE_MS = 2500;

export const keptStyle = (wide: string) => `
    .kept{justify-content:flex-start;text-align:left;gap:8px;font-size:12px;font-weight:500;color:var(--muted)}
    .kept b{color:var(--ink);font-weight:650;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .kept span{min-width:0;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .kept[data-warn] span,.said[data-warn] p{color:#ff9d8f}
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
    :host([data-explore]) .kept:not([data-warn]){display:none}
    :host([data-drawing]) .kept,:host([data-drawing]) .said{pointer-events:none}
    @media ${wide}{
      .kept,.said{position:fixed;left:156px;pointer-events:auto;border:1px solid var(--line);background:var(--panel);box-sizing:border-box;box-shadow:0 3px 10px #0002}
      .kept{top:64px;min-height:30px;padding:3px 11px;border-radius:8px;flex-wrap:wrap;row-gap:0;line-height:14px;max-width:calc(100vw - var(--side) - 180px)}
      .kept b{max-width:min(230px,100%)}
      .said{top:100px;width:300px;padding:12px;border-radius:10px;z-index:3;box-shadow:0 5px 20px #0005}
      :host([data-kept]) .options{top:102px}
      :host([data-kept]) .resume:not([hidden])~nav .options{top:146px}
    }
    @media not all and ${wide}{
      .kept,.said{width:0;min-width:100%;box-sizing:border-box;border-radius:0;border-top:1px solid var(--line)}
      .kept{display:block;min-height:44px;padding:6px 10px;white-space:normal;line-height:1.35}
      .kept b{display:block;font-size:13px}
      .kept span{white-space:normal}
      .said{padding:8px 10px 10px}
      .said div:not(.two){flex-direction:column}
      .said button{min-height:44px;font-size:14px}
    }
    @media(max-width:940px) and (max-height:440px){.kept:not([data-warn]),.said{display:none}.kept{min-height:0;padding:3px 10px}:host([data-kept=warn]){max-height:112px}}
`;

/** The name and its state in the bar, and the small card a press on it opens. */
export function keptBar(host: HTMLElement, keeping: () => Keeping | undefined, say: (words: string) => void) {
  const bar = document.createElement("button"), name = document.createElement("b"), line = document.createElement("span"),
    card = document.createElement("section"), more = document.createElement("p"), two = document.createElement("div"), presses = document.createElement("div");
  bar.type = "button";
  bar.className = "kept";
  bar.hidden = card.hidden = true;
  bar.append(name, line);
  card.className = "said";
  card.id = "kept-card";
  card.setAttribute("aria-label", "Where this world is kept");
  two.className = "two";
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
  const open = (on: boolean) => {
    card.hidden = !on || !said?.more;
    bar.setAttribute("aria-expanded", String(!card.hidden));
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
  const draw = () => {
    said = keeping()?.said();
    if (compares) {
      if (said?.two) seen = performance.now();
      else if (performance.now() - seen > 10_000) compares = false;
    }
    const now = JSON.stringify(said ?? null);
    if (now === drawn) return paint();
    drawn = now;
    bar.hidden = !said;
    if (!said) { host.removeAttribute("data-kept"); return open(false); }
    host.setAttribute("data-kept", said.warn ? "warn" : "");
    name.textContent = whole(said.name);
    line.textContent = said.line;
    more.textContent = said.more;
    bar.title = said.line ? said.name + " · " + said.line : said.name;
    for (const el of [bar, card]) el.toggleAttribute("data-warn", said.warn);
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
      b.textContent = PRESSES[p];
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
    bar, card, draw,
    /** With every picture. `busy`: a stroke is being drawn or made; `flat`: the bar is in sight, `inXR`: they are in a headset. */
    pause(busy: boolean, flat: boolean, inXR: boolean, now = performance.now()) {
      const it = keeping();
      if (busy || (!flat && !inXR) || !it?.untold()) { still = 0; return; }
      still ||= now;
      if (now - still < PAUSE_MS) return;
      still = 0;
      const words = it.tell();
      if (!words) return;
      if (inXR) return say(words);
      draw();
      open(true);
    },
  };
}
