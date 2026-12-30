// The Studio round its view at a desk: File, modes and View along the top of
// it, tools on the left, the object list and properties on the right. In a
// headset and on a small screen the wrist and the sheet stay as they were.
// studio-layout.ts says what is shown. This file only draws and presses.
import type { UiItemView } from "nswp-sdk/ui";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import { desktop, frame } from "./panel-layout.js";
import { REPLACE_KEPT, type Workbench } from "./studio-bench.js";
import { shapeIcon, studioIcons } from "./studio-icons.js";
import { layout, ONLY_BOXES, type Layout, type Tool } from "./studio-layout.js";
import { heldPress, pressable } from "./held-press.js";
import { keepsKeys } from "./list-keys.js";
import { studioPanel, studioStyle } from "./studio-panel.js";
import { nest, rename, rows, type Row } from "./studio-tree.js";
import { toolStroke } from "./tool-icons.js";

export const style = `
${frame}
:host{position:fixed;inset:0;z-index:9;pointer-events:none;color:#f0f0f0;font:500 13px/1.4 system-ui,sans-serif;user-select:none;
  --shelf:176px;--gap:12px}
:host([hidden]),[hidden]{display:none!important}
.bar,.shelf,.side section{position:fixed;pointer-events:auto;box-sizing:border-box;background:#202020;border:1px solid #484848;border-radius:10px;box-shadow:0 3px 10px #0002}
button{font:inherit;color:inherit;background:none;border:1px solid transparent;border-radius:6px;cursor:pointer;text-align:left}
button:hover{background:#3a3a3a}
button:focus-visible,summary:focus-visible,input:focus-visible,[role=treeitem]:focus-visible{outline:2px solid #fff;outline-offset:-2px}
svg{width:17px;height:17px;flex:none}
.bar{top:var(--below);left:calc(var(--edge) + var(--shelf) + var(--gap));display:flex;gap:2px;padding:4px;align-items:center}
.bar button{min-height:30px;padding:0 10px}
.bar i{width:1px;height:20px;background:#484848;margin:0 6px}
.bar [aria-pressed=true]{background:#eee;color:#181818;font-weight:600}
.bar button[aria-disabled=true]{color:#8a8a8a;cursor:default;background:none}
.menu{max-height:calc(100vh - 110px);overflow:auto;position:fixed;pointer-events:auto;z-index:3;min-width:236px;padding:6px;background:#202020;border:1px solid #555;border-radius:8px;box-shadow:0 8px 24px #0006}
.menu button{display:block;width:100%;min-height:32px;padding:4px 10px}
.menu hr{border:0;border-top:1px solid #414141;margin:6px 4px}
.shelf{top:var(--below);left:var(--edge);width:var(--shelf);max-height:calc(100dvh - var(--below) - var(--edge));overflow-y:auto;padding:4px 8px 10px;scrollbar-width:thin;scrollbar-color:#666 transparent}
h2{margin:0;padding:12px 6px 6px;font:600 12px/1.3 system-ui;color:#bdbdbd}
.shelf button{display:flex;align-items:center;gap:10px;width:100%;min-height:32px;padding:0 6px}
.tiles{display:grid;grid-template-columns:repeat(4,1fr);gap:3px}
.shelf .tiles button{justify-content:center;min-height:36px;padding:0}
.tiles svg{width:21px;height:21px}
.shelf button[aria-disabled=true]{color:#8a8a8a;cursor:default;background:none}
.shelf kbd{margin-left:auto;white-space:nowrap;font:500 11px system-ui;color:#999}
.side section{right:var(--edge);width:var(--side)}
.list{top:var(--below);display:flex;flex-direction:column;max-height:38dvh}
.list [role=tree]{overflow-y:auto;padding:0 6px 8px;scrollbar-width:thin;scrollbar-color:#666 transparent}
[role=treeitem]{display:flex;align-items:center;gap:8px;min-height:28px;padding-right:8px;border-radius:5px;cursor:pointer;white-space:nowrap}
[role=treeitem] span{overflow:hidden;text-overflow:ellipsis}
[role=treeitem] small{display:block;font-size:11px;line-height:14px;opacity:.75;overflow:hidden;text-overflow:ellipsis}
[role=treeitem]:has(small){min-height:42px}
[role=treeitem]:hover{background:#333}
[role=treeitem][data-inside]{background:#2f3a39}
[role=treeitem][aria-selected=true]{background:#62fff2;color:#112626;font-weight:600}
[role=treeitem][data-drop]{box-shadow:inset 0 0 0 2px #62fff2}
[role=treeitem] b{width:14px;text-align:center;font-weight:400;color:#aaa;flex:none}
[role=treeitem] input{flex:1;min-width:0}
.props{overflow-y:auto;scrollbar-width:thin;scrollbar-color:#666 transparent;padding-bottom:4px}
.props header{padding:12px 14px 10px}
.props strong{display:block;font-weight:650;font-size:14px}
.props small{color:#bdbdbd;font-variant-numeric:tabular-nums}
details{border-top:1px solid #3c3c3c}
summary{padding:9px 14px;cursor:pointer;list-style:none;display:flex;align-items:center;gap:8px}
summary::-webkit-details-marker{display:none}
summary::before{content:"";border:solid #aaa;border-width:0 1.5px 1.5px 0;padding:2.5px;transform:rotate(-45deg);margin-right:3px}
details[open]>summary::before{transform:rotate(45deg)}
summary:hover{background:#2b2b2b}
.rows{padding:2px 14px 12px}
.rows>button{display:block;width:100%;min-height:32px;background:#303030;margin:4px 0;padding:5px 10px}
.rows>button:hover{background:#404040}
.rows>button[aria-pressed=true]{background:#62fff2;color:#112626;font-weight:600}
.rows p{margin:6px 0;color:#c4c4c4;font-size:12px;overflow-wrap:anywhere}
.rows .studio-number{flex-wrap:nowrap;margin:4px 0}
.rows .studio-number button,.rows .studio-number input[type=range]{display:none}
.rows .studio-number input[type=number]{width:9ch;min-height:30px;background:#171717;color:inherit;border:1px solid #555;border-radius:5px}
.rows .studio-number small{width:auto;min-width:2em}
input[type=text]{font:inherit;color:inherit;background:#171717;border:1px solid #555;border-radius:5px;padding:5px 8px;box-sizing:border-box}
.rows>input[type=text]{width:100%;min-height:32px;user-select:text}
.rows>label{display:block;margin:6px 0 3px;color:#c4c4c4;font-size:12px}
.rows>input[type=color]{width:100%;height:32px;padding:2px;background:none;border:1px solid #555;border-radius:5px}
`;

const svgNS = "http://www.w3.org/2000/svg";
function icon(name: string) {
  const svg = document.createElementNS(svgNS, "svg"), path = document.createElementNS(svgNS, "path");
  for (const [k, v] of [["viewBox", "0 0 24 24"], ["fill", "none"], ["stroke", "currentColor"], ["stroke-width", String(toolStroke)], ["stroke-linejoin", "round"], ["stroke-linecap", "round"], ["aria-hidden", "true"]]) svg.setAttribute(k, v);
  path.setAttribute("d", studioIcons[name] ?? studioIcons.model);
  svg.append(path);
  return svg;
}
function el<K extends keyof HTMLElementTagNameMap>(tag: K, text = "", name = "") {
  const e = document.createElement(tag);
  if (text) e.textContent = text;
  if (name) e.className = name;
  return e;
}

export function studioShell(kit: WorldKit, f: Forge, bench: Workbench) {
  const c = kit.controls, wide = matchMedia(desktop);
  const host = el("aside");
  host.setAttribute("aria-label", "Studio");
  host.setAttribute("data-studio", "");
  host.hidden = true;
  const root = host.attachShadow({ mode: "open" }), css = el("style", style + studioStyle);
  const bar = el("div", "", "bar"), shelf = el("nav", "", "shelf"), side = el("div", "", "side");
  const list = el("section", "", "list"), tree = el("div"), props = el("section", "", "props"), menu = el("div", "", "menu");
  bar.setAttribute("role", "toolbar");
  shelf.setAttribute("aria-label", "Modeling tools");
  tree.setAttribute("role", "tree");
  tree.setAttribute("aria-label", "Objects");
  tree.setAttribute("aria-multiselectable", "true");
  menu.setAttribute("role", "menu");
  menu.hidden = true;
  list.append(el("h2", "Objects"), tree);
  side.append(list, props);
  root.append(css, bar, shelf, side, menu);
  document.body.append(host);
  // Its own stacking under the list, whose height follows the model.
  const place = () => { props.style.top = list.getBoundingClientRect().bottom + 12 + "px"; props.style.maxHeight = "calc(100dvh - " + (list.getBoundingClientRect().bottom + 12) + "px - 120px)"; };
  new ResizeObserver(place).observe(list, { box: "border-box" });

  const closed = new Set<string>(), open = new Set<string>();
  let dirty = true, shown: Layout | undefined, dragged: {row: Row; current: () => boolean} | undefined, renaming = "";
  const run = (id: string, value?: string, file?: File) => { closeMenu(); return c.run(id, value, file); };
  const fields = studioPanel(props, (id, value) => { c.run(id, value); }, () => { dirty = true; }, words => c.say(words));
  c.subscribe(() => { dirty = true; });

  function closeMenu() { menu.hidden = true; for (const b of bar.querySelectorAll("[aria-expanded]")) b.setAttribute("aria-expanded", "false"); }
  addEventListener("pointerdown", e => { if (!menu.hidden && !e.composedPath().some(n => n === menu || n === bar)) closeMenu(); }, true);

  // Leaving a field for a row of the list takes the field's value, and drawing the list anew then would lose the press.
  const held = heldPress(root, window, () => {}, pressable);
  root.addEventListener("pointerdown", () => { dragged = undefined; });

  /** A row that takes a file opens the computer's own chooser. */
  function press(item: UiItemView) {
    if (item.id === "fg-studio-save") {
      c.run(item.id);
      // The controls run it in a microtask. The menu stays there while the row asks whether to replace the model that is kept.
      queueMicrotask(() => {
        const row = menu.querySelector('[data-id="fg-studio-save"]');
        if (bench.replaces && row) row.textContent = REPLACE_KEPT; else closeMenu();
      });
      return;
    }
    // A thing goes out under a name: the press opens the field for it, and says why.
    if (item.id === "fg-studio-public" && bench.unnamed) {
      bench.pickRow(rows(bench.draft.model, "")[0]);
      open.add("name");
      asksName = true;
    }
    if (item.kind !== "file") return run(item.id);
    const input = el("input");
    input.type = "file";
    input.accept = item.id === "fg-studio-import" ? ".glb,model/gltf-binary" : ".json,application/json";
    input.onchange = () => { if (input.files?.[0]) run(item.id, undefined, input.files[0]); };
    closeMenu();
    input.click();
  }

  function toolButton(t: Tool, tile = false) {
    const b = el("button");
    b.type = "button";
    b.dataset.id = t.id;
    b.append(icon(t.icon));
    if (tile) b.setAttribute("aria-label", t.label); else b.append(t.label);
    if (t.key && !tile) b.append(el("kbd", t.key));
    b.title = t.item ? t.label + (t.key ? " (" + t.key + ")" : "") : t.why ?? "";
    // It stays pressable, so a press on a tool that waits says what it waits for.
    if (!t.item) b.setAttribute("aria-disabled", "true");
    b.onclick = () => t.item ? run(t.id) : t.why && c.say(t.why);
    return b;
  }

  function drawBar(l: Layout) {
    bar.replaceChildren();
    const opener = (m: Layout["menus"][number]) => {
      const b = el("button", m.title + " ▾");
      b.type = "button";
      b.setAttribute("aria-haspopup", "menu");
      b.setAttribute("aria-expanded", "false");
      b.onclick = () => {
        const again = !menu.hidden && menu.dataset.of === m.title;
        closeMenu();
        if (again) return;
        menu.dataset.of = m.title;
        menu.replaceChildren(...m.parts.flatMap((part, i) => [...(i ? [el("hr")] : []), ...part.map(t => {
          const row = el("button", t.label);
          row.type = "button";
          row.dataset.id = t.id;
          if (t.item?.on != null) {
            row.setAttribute("role","menuitemcheckbox");
            row.setAttribute("aria-checked",String(t.item.on));
            if (t.item.on) row.textContent="✓ "+t.label;
          } else row.setAttribute("role", "menuitem");
          row.onclick = () => press(t.item!);
          return row;
        })]));
        const at = b.getBoundingClientRect();
        menu.style.left = at.left + "px";
        menu.style.top = at.bottom + 8 + "px";
        menu.hidden = false;
        b.setAttribute("aria-expanded", "true");
        menu.querySelector("button")?.focus({ preventScroll: true });
      };
      return b;
    };
    bar.append(opener(l.menus[0]), el("i"));
    for (const m of l.modes) {
      const b = el("button", m.label);
      b.type = "button";
      b.dataset.id = m.id;
      // It stays pressable, like a tool that waits, and says why nothing happens.
      if (m.off) b.setAttribute("aria-disabled", "true");
      b.title = m.off ? ONLY_BOXES : m.label + " (" + m.key + ")";
      b.setAttribute("aria-pressed", String(m.on));
      b.onclick = () => m.off ? c.say(ONLY_BOXES) : run(m.id);
      bar.append(b);
    }
    bar.append(el("i"), ...l.menus.slice(1).map(opener));
  }

  function pick(row: Row, add: boolean) {
    bench.pickRow(row,add);
  }
  function drawTree(l: Layout) {
    const model = bench.draft.model, lineId = bench.draft.line;
    const current = () => bench.draft.model === model && bench.draft.line === lineId;
    const old = tree.scrollTop;
    tree.replaceChildren();
    let hiddenBelow = Infinity;
    for (const row of l.tree) {
      if (row.level > hiddenBelow) continue;
      hiddenBelow = Infinity;
      const line = el("div"), folded = closed.has(row.key);
      if (folded) hiddenBelow = row.level;
      line.setAttribute("role", "treeitem");
      line.setAttribute("aria-level", String(row.level + 1));
      line.setAttribute("aria-selected", String(row.key === l.chosen || row.kind === "part" && bench.draft.selection.extra.includes(row.members[0])));
      if (row.key !== l.chosen && bench.draft.selection.depth && row.members.every(id => l.picked.has(id))) line.dataset.inside = "";
      line.tabIndex = row.key === l.chosen ? 0 : -1;
      line.dataset.key = row.key;
      line.style.paddingLeft = 4 + row.level * 14 + "px";
      const fold = el("b", row.kind === "part" ? "" : folded ? "›" : "⌄");
      if (row.kind !== "part") {
        line.setAttribute("aria-expanded", String(!folded));
        fold.onclick = e => { e.stopPropagation(); if (folded) closed.delete(row.key); else closed.add(row.key); dirty = true; };
      }
      line.append(fold, icon(row.kind === "part" ? shapeIcon[row.part!.shape] : row.kind === "group" ? "folder" : "model"));
      if (renaming === row.key && row.kind !== "group") {
        const was = row.part?.name ?? bench.draft.name;
        const input = el("input");
        input.type = "text";
        input.value = was;
        input.maxLength = row.part ? 28 : 60;
        input.setAttribute("aria-label", row.part ? "Name of this part" : "Name of this model");
        const done = (keep: boolean) => {
          if (renaming !== row.key) return;
          renaming = "";
          dirty = true;
          if (!keep || input.value === was || lineId !== bench.draft.line) return;
          if (!row.part) return void (bench.call(input.value) && bench.update());
          if (!bench.draft.hasPart(row.part)) return;
          try {
            if (bench.draft.part.id!==row.part.id) bench.pickRow(row);
            if (bench.draft.part.id!==row.part.id) return;
            rename(bench.draft, input.value); bench.update();
          }
          catch (e) { f.warning((e as Error).message); }
        };
        input.onkeydown = e => { e.stopPropagation(); if (e.key === "Enter") done(true); if (e.key === "Escape") done(false); };
        input.onblur = () => done(true);
        line.append(input);
        queueMicrotask(() => { input.focus(); input.select(); });
      } else {
        const words = el("span", row.label), kept = row.kind === "model" ? bench.kept : "";
        if (kept) words.append(el("small", kept));
        line.append(words);
      }
      line.onclick = e => pick(row, e.ctrlKey || e.metaKey || e.shiftKey);
      line.ondblclick = () => { if (row.kind !== "group") { renaming = row.key; dirty = true; } };
      line.onkeydown = e => {
        const items = [...tree.querySelectorAll<HTMLElement>("[role=treeitem]")], at = items.indexOf(line);
        const next = e.key === "ArrowDown" ? items[at + 1] : e.key === "ArrowUp" ? items[at - 1] : undefined;
        if (next) { const to = l.tree.find(r => r.key === next.dataset.key)!; pick(to, e.shiftKey); refocus = to.key; }
        else if (e.key === "ArrowLeft" && row.kind !== "part") closed.add(row.key);
        else if (e.key === "ArrowRight") closed.delete(row.key);
        else if (e.key === "F2" && row.kind !== "group") renaming = row.key;
        else return;
        dirty = true;
        e.preventDefault();
        e.stopPropagation();
      };
      // Dropped on a group a row goes into it, on a part beside that part, on the model out to the top.
      line.draggable = row.kind !== "model" && renaming !== row.key;
      line.ondragstart = e => { dragged = {row, current}; e.dataTransfer?.setData("text/plain", row.label); };
      line.ondragend = () => { dragged = undefined; };
      line.ondragover = e => { if (dragged && dragged.row !== row) { e.preventDefault(); line.dataset.drop = ""; } };
      line.ondragleave = () => { delete line.dataset.drop; };
      line.ondrop = e => {
        e.preventDefault();
        delete line.dataset.drop;
        const from = dragged;
        dragged = undefined;
        if (!from?.current() || !current() || from.row === row) return;
        try { nest(bench.draft, from.row, row.path); bench.update(); }
        catch (error) { f.warning((error as Error).message); }
      };
      tree.append(line);
    }
    tree.scrollTop = old;
    if (refocus) { tree.querySelector<HTMLElement>('[data-key="' + refocus + '"]')?.focus({ preventScroll: true }); refocus = ""; }
  }
  let refocus = "", lastChosen = "", asksName = false;

  function drawProps(l: Layout) {
    const old = props.scrollTop;
    const field = props.querySelector<HTMLInputElement>("input[type=text]"), typed = field && field === root.activeElement && field.value !== field.defaultValue ? field.value : undefined;
    props.replaceChildren();
    const head = el("header");
    head.append(el("strong", l.title), el("small", l.size));
    props.append(head);
    const selection = bench.draft.selectionKey;
    const same = () => !host.hidden && bench.draft.selectionKey === selection;
    for (const fold of l.folds) {
      const box = el("details"), inside = el("div", "", "rows");
      box.open = open.has(fold.key) || !!fold.open && !closed.has("fold-" + fold.key);
      box.ontoggle = () => {
        if (box.open) { open.add(fold.key); closed.delete("fold-" + fold.key); }
        else { open.delete(fold.key); closed.add("fold-" + fold.key); }
      };
      box.append(el("summary", fold.title), inside);
      for (const row of fold.items) {
        if (fields.draw(row, same, inside)) continue;
        if (row.kind === "line") { inside.append(el("p", row.id === "fg-studio-mesh-tool" ? row.label.split(" · ")[1] : row.label)); continue; }
        if (row.id === "fg-studio-surface-l-color" || row.kind === "field") {
          const input = el("input"), label = el("label", row.label);
          label.htmlFor = input.id = row.id;
          input.type = row.kind === "field" ? "text" : "color";
          input.value = input.defaultValue = row.kind === "field" ? row.holds ?? "" : row.label.slice(-7);
          input.onchange = () => c.run(row.id, input.value);
          input.onkeydown = e => { e.stopPropagation(); if (e.key === "Enter") input.blur(); };
          inside.append(label, input);
          continue;
        }
        const b = el("button", row.label);
        b.type = "button";
        b.dataset.id = row.id;
        if (row.on !== null) b.setAttribute("aria-pressed", String(row.on));
        b.onclick = () => press(row);
        inside.append(b);
      }
      props.append(box);
    }
    if (typed !== undefined) { const next = props.querySelector<HTMLInputElement>("input[type=text]"); if (next) { next.value = typed; next.focus({ preventScroll: true }); } }
    props.scrollTop = old;
    const name = asksName ? props.querySelector<HTMLInputElement>('[id="fg-studio-name"]') : null;
    if (name) { asksName = false; name.focus(); name.scrollIntoView({ block: "nearest" }); }
  }

  return {
    host,
    /** Once a frame. Nothing is read or drawn while nothing changed. */
    update(active: boolean) {
      const on = active && wide.matches && !f.inXR && !kit.editorCovered?.() && !document.pointerLockElement;
      if (host.hidden === on) { host.hidden = !on; dirty = true; closeMenu(); if (!on) fields.stop(); }
      if (!on || !dirty || held() || dragged || fields.busy() || renaming && root.activeElement?.matches("input[type=text]") && tree.contains(root.activeElement)) return;
      dirty = false;
      const items = c.view().sections.find(s => s.id === "forge")?.items.filter(i => i.id.startsWith("fg-studio-")) ?? [];
      const l = shown = layout(items, bench.draft, bench.selectionSize);
      if (menu.hidden) drawBar(l);
      shelf.replaceChildren(...l.shelf.flatMap(g => {
        const tools = g.tools.map(t => toolButton(t, g.tiles));
        if (!g.tiles) return [el("h2", g.title), ...tools];
        const box = el("div", "", "tiles");
        box.append(...tools);
        return [el("h2", g.title), box];
      }));
      const list = root.activeElement?.matches("select") ? keepsKeys(root.activeElement) : undefined;
      drawTree(l);
      if (l.chosen !== lastChosen) {
        lastChosen = l.chosen;
        tree.querySelector<HTMLElement>("[aria-selected=true]")?.scrollIntoView({ block: "nearest" });
      }
      drawProps(l);
      // A list that is worked with the arrows is a new one now, and goes on.
      if (list) props.querySelector<HTMLElement>('select[data-id="' + CSS.escape(list) + '"]')?.focus({ preventScroll: true });
      place();
    },
    get layout() { return shown; },
    get menuOpen() { return !menu.hidden; },
    closeMenu,
  };
}
