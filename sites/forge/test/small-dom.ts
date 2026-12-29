/** Just enough of a page to press the buttons of a panel in a test: a tree, attributes and handlers. It lays nothing out. */
type Handler = ((e: unknown) => unknown) | null;
export class Small {
  [key: string]: unknown;
  children: Small[] = [];
  parent?: Small;
  attributes = new Map<string, string>();
  dataset: Record<string, string> = {};
  style = { setProperty: (k: string, v: string) => { (this.style as Record<string, unknown>)[k] = v; } };
  hidden = false;
  disabled = false;
  value = "";
  words = "";
  shadowRoot?: Small;
  activeElement: Small | null = null;
  listeners = new Map<string, Handler[]>();
  constructor(public tag: string) {}
  append(...it: (Small | string)[]) {
    for (const one of it) { const el = one instanceof Small ? one : Object.assign(new Small("#text"), { words: String(one) }); el.remove(); el.parent = this; this.children.push(el); }
  }
  prepend(it: Small) { this.append(it); this.children.unshift(this.children.pop()!); }
  replaceChildren(...it: (Small | string)[]) { for (const c of [...this.children]) c.remove(); this.append(...it); }
  remove() { if (this.parent) this.parent.children.splice(this.parent.children.indexOf(this), 1); this.parent = undefined; }
  get textContent(): string { return this.words + this.children.map((c) => c.textContent).join(""); }
  set textContent(v: string) { this.children = []; this.words = v; }
  setAttribute(k: string, v: string) { this.attributes.set(k, v); }
  getAttribute(k: string) { return this.attributes.get(k) ?? null; }
  hasAttribute(k: string) { return this.attributes.has(k); }
  toggleAttribute(k: string, on: boolean) { if (on) this.attributes.set(k, ""); else this.attributes.delete(k); }
  classList = { add: (c: string) => { this.className = ((this.className as string | undefined) ?? "") + " " + c; } };
  get all(): Small[] { return this.children.flatMap((c) => [c, ...c.all]); }
  querySelector(q: string) {
    const m = /^\[([\w-]+)="(.*)"\]$/.exec(q);
    return this.all.find((c) => (m ? c.getAttribute(m[1]) === m[2] : c.tag === q)) ?? null;
  }
  closest() { return null; }
  attachShadow() { return (this.shadowRoot = new Small("#shadow")); }
  addEventListener(k: string, act: Handler) { this.listeners.set(k, [...(this.listeners.get(k) ?? []), act]); }
  getBoundingClientRect() { return { left: 0, top: 0, width: 800, height: 600 }; }
  focus() {} blur() {} select() {} scrollIntoView() {} setPointerCapture() {}
  get valueAsNumber() { return Number(this.value); }
  /** The one with these words on it, or this label. */
  find(words: string, tag?: string) {
    const it = this.all.findLast((c) => c.tag !== "#text" && (!tag || c.tag === tag) && !c.hidden && (c.getAttribute("aria-label") === words || c.textContent === words));
    if (!it) throw Error("Nothing on the page says “" + words + "”");
    return it;
  }
  press(k = "onclick", e: object = {}) { return (this[k] as Handler)?.({ composedPath: () => [this], ...e }); }
}
export function smallPage() {
  const heard = new Map<string, ((e: object) => void)[]>(), body = new Small("body");
  return {
    body,
    globals: {
      document: { body, createElement: (tag: string) => new Small(tag), createElementNS: (_: string, tag: string) => new Small(tag) },
      Option: class extends Small { constructor(words: string, value: string) { super("option"); this.words = words; this.value = value; } },
      HTMLInputElement: class extends Small {}, ResizeObserver: class { observe() {} disconnect() {} }, innerWidth: 1600, innerHeight: 1000,
      matchMedia: (media: string) => ({ media, matches: true, addEventListener() {} }),
      addEventListener: (k: string, act: (e: object) => void) => { heard.set(k, [...(heard.get(k) ?? []), act]); },
    },
    key(e: { key: string; code?: string; ctrlKey?: boolean; shiftKey?: boolean }) {
      let stopped = false;
      const event = { code: e.key, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...e, composedPath: () => [body], preventDefault() {}, stopImmediatePropagation() { stopped = true; } };
      for (const act of heard.get("keydown") ?? []) act(event);
      return stopped;
    },
  };
}
